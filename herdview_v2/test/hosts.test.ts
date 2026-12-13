import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { HOST_QUIET_MS, Hosts, HostProvider, cloudHostId, hosts, samePane, useHost, useSession, type HostSession } from "../src/lib/client/hosts.ts";
import type { TransportHandlers, TransportStatus } from "../src/lib/client/transport.ts";
import { LIMITS, type DevicePayload, type Hello, type Rpc } from "../src/lib/protocol/hv.ts";
import { getPref, setPref } from "../src/lib/client/prefs.ts";
import { CloudDevice } from "../src/lib/client/cloudCredentials.ts";
import { savedHosts } from "../src/lib/client/cloudHosts.ts";

/*
 * Đợt 5 — the fleet. Every check runs the real `Session` behind a fake transport, so "two hosts stay
 * connected at once" is a fact about sockets and inventories, not about the registry's bookkeeping.
 */

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const inventory = (prefix: string) => ({
  panes: [{ pane_id: `${prefix}1`, workspace_id: "w", tab_id: "t" }, { pane_id: `${prefix}2`, workspace_id: "w", tab_id: "t" }],
  workspaces: [{ workspace_id: "w" }], tabs: [{ tab_id: "t", workspace_id: "w" }],
});

/** A fake transport per host: records what it is sent and answers the reads a hello starts. */
function fakeLink(scope: Hello["scope"] = "act") {
  let handlers: TransportHandlers | null = null;
  let status: TransportStatus = "idle";
  const wire: DevicePayload[] = [];
  const hello: Hello = { hv: 1, kind: "hello", scope, limits: LIMITS, backends: [{ backend: "hc", online: true }, { backend: "tui", online: true }] };
  const reply = (req: Rpc, result: unknown) => handlers?.onPayload({ hv: 1, kind: "rpc.result", id: req.id, ok: true, result });
  const setStatus = (next: TransportStatus, detail?: string) => {
    status = next;
    handlers?.onStatus(next, detail);
  };
  const link = {
    hello, wire, setStatus,
    get status() { return status; },
    rpcs: (method?: string) => wire.filter((p): p is Rpc => p.kind === "rpc" && (method === undefined || p.method === method)),
    sendHello: () => handlers?.onHello(hello),
    opener: (_url: string, _token: string | null, incoming: TransportHandlers) => {
      handlers = incoming;
      setStatus("connecting");
      return {
        get status() { return status; },
        close() { setStatus("idle"); },
        send(payload: DevicePayload) {
          if (status !== "online") return false;
          wire.push(payload);
          if (payload.kind === "rpc") {
            if (payload.method === "session.snapshot") reply(payload, inventory("p"));
            else if (payload.method === "terminal.list") reply(payload, { terminals: [] });
            else reply(payload, {});
          }
          return true;
        },
      };
    },
  };
  return link;
}

const GATE = "wss://gate.example/v1/device/ws";
const savedA = { gate: GATE, gateHost: "gate.example", deviceId: "d_a", deviceName: "laptop-tui", roomId: "r_a", scope: "act" as const };
const savedB = { gate: GATE, gateHost: "gate.example", deviceId: "d_b", deviceName: "desk-tui", roomId: "r_b", scope: "act" as const };

async function settle(fleet: Hosts): Promise<void> {
  for (let i = 0; i < 60 && fleet.pending; i++) await new Promise((resolve) => setTimeout(resolve, 25));
  await tick();
}

/** Runs a registry with fake transports; every host's inventory is two panes `tui:p1`, `tui:p2`. */
async function fleetOf(t: TestContext, options: { saved?: typeof savedA[]; offline?: boolean; now?: () => number } = {}) {
  const links = new Map<HostSession, ReturnType<typeof fakeLink>>();
  const fleet = new Hosts({ now: options.now });
  const saved = options.saved ?? [];
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true, writable: true });
  const opened: string[] = [];
  const localOpener = (url: string, token: string | null, handlers: TransportHandlers) => {
    const link = fakeLink();
    const transport = link.opener(url, token, handlers);
    links.set(fleet.local, link);
    return transport;
  };
  fleet.start({
    localUrl: "ws://local/ws", saved, offline: options.offline, localOpener,
    openCloud: (host) => {
      opened.push(host.id);
      const link = fakeLink();
      links.set(host, link);
      host.connect(GATE, null, link.opener);
      link.setStatus("online");
      link.sendHello();
    },
  });
  t.after(() => {
    fleet.dispose();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
  if (!options.offline) {
    links.get(fleet.local)!.setStatus("online");
    links.get(fleet.local)!.sendHello();
  }
  await settle(fleet);
  return { fleet, links, opened };
}

/** A memory localStorage so the per-host preference namespaces can be observed. */
function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, String(value)); },
    removeItem: (key: string) => { map.delete(key); },
    clear: () => map.clear(),
  } as Storage;
}

test("boot opens the local bridge and every saved host, all connected at once", async (t) => {
  const { fleet, opened } = await fleetOf(t, { saved: [savedA, savedB] });
  assert.equal(fleet.list.length, 3);
  assert.deepEqual(fleet.list.map((host) => host.kind), ["local", "cloud", "cloud"]);
  assert.deepEqual(opened, [cloudHostId(GATE, "d_a"), cloudHostId(GATE, "d_b")], "saved hosts open in saved order, one after another");
  for (const host of fleet.list) {
    assert.equal(host.state.status, "online", host.id);
    assert.equal(host.state.syncStatus, "ready", host.id);
    assert.equal(host.state.terminals.length, 2, `${host.id} has its own inventory`);
  }
  assert.equal(fleet.active, fleet.local, "without a remembered host the local one is on screen");
  assert.equal(fleet.list[1]!.name, "laptop-tui");
  assert.equal(fleet.list[1]!.address, "gate.example");
});

test("a host coming online or dropping is a fleet change: the fleet's listeners hear it, a plain read does not move them", async (t) => {
  // 14/12/2026: ticket 21's two-host picker read the fleet's host list through a memo keyed on the fleet version, and a
  // host's transport never moved that version: a host that connected after the page did was never listed.
  const { fleet, links } = await fleetOf(t, { saved: [savedA] });
  const paired = fleet.list[1]!;
  let heard = 0;
  const stop = fleet.listen(() => { heard += 1; });
  t.after(stop);
  const boot = fleet.version();
  links.get(paired)!.sendHello();
  await tick();
  assert.equal(fleet.version(), boot, "a hello on an already online line is not a fleet change");
  assert.equal(heard, 0);
  links.get(paired)!.setStatus("offline");
  await tick();
  assert.ok(fleet.version() > boot && heard >= 1, "a host dropping announces the fleet");
  assert.equal([...fleet.list].filter((host) => host.getState().status === "online").length, 1, "a list read from the fleet no longer counts it");
  const dropped = fleet.version();
  links.get(paired)!.setStatus("online");
  links.get(paired)!.sendHello();
  await tick();
  assert.ok(fleet.version() > dropped, "the same host coming back announces the fleet");
  assert.deepEqual(fleet.list.filter((host) => host.getState().status === "online").map((host) => host.id), [fleet.local.id, paired.id], "and the fleet's list counts it again");
});

test("a ?offline page knows its saved hosts but opens nothing", async (t) => {
  const { fleet, opened, links } = await fleetOf(t, { saved: [savedA], offline: true });
  assert.equal(opened.length,  0);
  assert.equal(fleet.local.state.status, "idle");
  assert.equal(fleet.list.length, 2);
  assert.equal(links.size, 0, "not even the local bridge is touched");
});

test("showing a pane of another host moves the screen to it without touching any connection", async (t) => {
  const { fleet, links } = await fleetOf(t, { saved: [savedA] });
  const laptop = fleet.list[1]!;
  const localBefore = fleet.local.state;
  laptop.show("tui:p1");
  assert.equal(fleet.active, laptop);
  assert.equal(laptop.state.selected, "tui:p1");
  assert.equal(getPref("s5.lastHost", ""), laptop.id, "the host on screen is remembered on this device");
  assert.equal(fleet.local.state, localBefore, "the local session's state did not change");
  assert.equal(links.get(fleet.local)!.status, "online");
  assert.equal(links.get(laptop)!.status, "online");
  // Selecting inside a host that is not on screen (Herdr's own focus, the tree) never yanks the screen.
  fleet.local.select("tui:q1");
  assert.equal(fleet.active, laptop);
});

test("the pane beside the primary one may belong to another host", async (t) => {
  const { fleet } = await fleetOf(t, { saved: [savedA] });
  const laptop = fleet.list[1]!;
  fleet.local.show("tui:p2");
  laptop.sideBySide("tui:p1");
  assert.deepEqual(fleet.secondary, { host: laptop.id, key: "tui:p1" });
  const resolved = fleet.resolve(fleet.secondary)!;
  assert.equal(resolved.host, laptop);
  assert.equal(resolved.terminal.key, "tui:p1");
  assert.equal(fleet.resolve({ host: "cloud:none", key: "tui:p1" }), null, "a host that left the fleet resolves to nothing");
  assert.equal(fleet.resolve({ host: laptop.id, key: "tui:gone" }), null);
  laptop.sideBySide(null);
  assert.equal(fleet.secondary, null);
  assert.ok(samePane({ host: "a", key: "k" }, { host: "a", key: "k" }) && !samePane({ host: "a", key: "k" }, { host: "b", key: "k" }));
});

test("each host keeps its own device-local marks and drafts", async (t) => {
  const { fleet } = await fleetOf(t, { saved: [savedA] });
  const laptop = fleet.list[1]!;
  fleet.local.prefs.toggleIn("s5.muted", "tui:p1");
  laptop.prefs.toggleIn("s5.muted", "tui:p1");
  assert.deepEqual(fleet.local.prefs.readList("s5.muted"), ["tui:p1"]);
  assert.deepEqual(laptop.prefs.readList("s5.muted"), ["tui:p1"]);
  assert.deepEqual(getPref<string[]>("s5.muted", []), ["tui:p1"], "the local host keeps the unscoped keys this device already has");
  assert.deepEqual(getPref<string[]>(`${laptop.id}:s5.muted`, []), ["tui:p1"], "a paired host's marks live under its own namespace");
  fleet.local.prefs.toggleIn("s5.muted", "tui:p1");
  assert.deepEqual(laptop.prefs.readList("s5.muted"), ["tui:p1"], "unmuting here does not unmute there");
  fleet.local.drafts.values.set("tui:p1", "half-typed");
  assert.equal(laptop.drafts.values.size, 0, "drafts are per host");
  fleet.local.prefs.rememberPane("w1", "tui:p2");
  assert.equal(laptop.prefs.rememberedPane("w1"), null);
  assert.equal(fleet.local.prefs.rememberedPane("w1"), "tui:p2");
});

test("a host saved later joins, a device forgotten leaves, a host closed on purpose stays closed", async (t) => {
  const { fleet, opened } = await fleetOf(t, { saved: [savedA] });
  const laptop = fleet.list[1]!;
  fleet.syncSaved([savedA, savedB]);
  await settle(fleet);
  assert.equal(fleet.list.length, 3);
  assert.ok(opened.includes(cloudHostId(GATE, "d_b")), "the newly saved host is opened");
  // Closing a paired host from its row: out of the fleet, and not reopened by the next sync.
  fleet.pause(laptop.id);
  assert.equal(fleet.list.length, 2);
  fleet.syncSaved([savedA, savedB]);
  for (let i = 0; i < 40 && fleet.pending; i++) await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fleet.list.length, 2, "a paused host is not reopened by a sync");
  assert.equal(fleet.isPaused(laptop.id), true);
  // Forgetting the other device (here or in another tab) takes it out of the fleet.
  fleet.syncSaved([savedA]);
  await tick();
  assert.equal(fleet.list.length, 1);
  assert.deepEqual(fleet.list.map((host) => host.kind), ["local"]);
  // Opening the paused host by hand brings it back and puts it on screen.
  const link = fakeLink();
  const back = fleet.openCloud(savedA, { opener: link.opener });
  link.setStatus("online");
  link.sendHello();
  await tick();
  assert.equal(back.state.status, "online");
  assert.equal(fleet.active, back);
  assert.equal(fleet.isPaused(back.id), false);
});

test("closing the host on screen falls back to the local one, and a dropped saved line is retried from the top", async (t) => {
  const { fleet, opened } = await fleetOf(t, { saved: [savedA] });
  const laptop = fleet.list[1]!;
  laptop.show("tui:p1");
  fleet.remove(laptop.id);
  assert.equal(fleet.active, fleet.local);
  assert.equal(fleet.list.length, 1);
  // A host whose line dropped by itself stays in the fleet; a retry is a fresh connection through
  // the app's opener (the saved device's secret is loaded there, at connect time).
  const again = fleet.openCloud(savedA, { activate: false });
  await tick();
  assert.equal(again.state.status, "idle", "without an opener the entry only exists");
  assert.equal(fleet.retry(again.id), true);
  await tick();
  assert.equal(opened.length, 2, "retry asked the app's opener again");
  assert.equal(again.state.status, "online");
  assert.equal(fleet.active, fleet.local, "a retry does not move the screen");
  assert.equal(fleet.retry("cloud:none"), false);
});

test("with no boot address (the Gateway build) the local host is not dialled until the user gives one", async (t) => {
  const fleet = new Hosts();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true, writable: true });
  t.after(() => {
    fleet.dispose();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
  const dialled: string[] = [];
  const link = fakeLink();
  const localOpener = (url: string, token: string | null, handlers: TransportHandlers) => {
    dialled.push(url);
    return link.opener(url, token, handlers);
  };
  const opened: string[] = [];
  fleet.start({ localUrl: null, saved: [savedA], localOpener, openCloud: (host) => { opened.push(host.id); } });
  await settle(fleet);
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.deepEqual(dialled, [], "boot dials no local bridge");
  assert.equal(fleet.local.state.status, "idle");
  assert.deepEqual(opened, [cloudHostId(GATE, "d_a")], "saved hosts still open");
  assert.equal(fleet.retry(fleet.local.id), false, "nothing to retry before the user gave an address");
  assert.deepEqual(dialled, []);
  // The Local Bridge form connects the local host by hand; a retry after a drop reopens that address.
  fleet.local.connect("ws://127.0.0.1:9999/ws", null, localOpener);
  fleet.local.disconnect();
  assert.equal(fleet.retry(fleet.local.id), true);
  assert.deepEqual(dialled, ["ws://127.0.0.1:9999/ws", "ws://127.0.0.1:9999/ws"]);
});

test("inside a HostProvider the hooks follow that host; outside they follow the host on screen", async (t) => {
  // The hooks bind to the app-wide registry, so this check runs it (fake transports, disposed after).
  const saved = [savedA];
  const localOpener = (url: string, token: string | null, handlers: TransportHandlers) => {
    const link = fakeLink();
    const transport = link.opener(url, token, handlers);
    queueMicrotask(() => { link.setStatus("online"); link.sendHello(); });
    return transport;
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true, writable: true });
  t.after(() => {
    hosts.dispose();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
  hosts.start({
    localUrl: "ws://local/ws", saved, localOpener,
    openCloud: (host) => {
      const link = fakeLink();
      host.connect(GATE, null, link.opener);
      link.setStatus("online");
      link.sendHello();
    },
  });
  await settle(hosts);
  const laptop = hosts.list[1]!;
  const seen: string[] = [];
  function Probe() {
    const host = useHost();
    const state = useSession();
    seen.push(`${host.id === laptop.id ? "laptop" : "local"}:${state.terminals.map((pane) => pane.key).join(",")}`);
    return createElement("span", null, host.id);
  }
  renderToString(createElement("div", null,
    createElement(Probe),
    createElement(HostProvider, { host: laptop, children: createElement(Probe) }),
  ));
  assert.equal(seen.length, 2);
  assert.match(seen[0]!, /^local:tui:p1,tui:p2$/, "unscoped: the host on screen");
  assert.match(seen[1]!, /^laptop:tui:p1,tui:p2$/, "scoped: the bound host");
  // And after a switch the unscoped hook reports the other host.
  laptop.show("tui:p1");
  renderToString(createElement(Probe));
  assert.match(seen[2]!, /^laptop:tui:p1,tui:p2$/);
});

test("the app-wide registry starts with the local host only and can be disposed between tests", (t) => {
  t.after(() => hosts.dispose());
  assert.equal(hosts.list.length, 1);
  assert.equal(hosts.active, hosts.local);
  assert.equal(hosts.secondary, null);
  hosts.setActive("cloud:none");
  assert.equal(hosts.active, hosts.local, "an unknown id is never the host on screen");
  hosts.setSecondary({ host: "cloud:none", key: "tui:p1" });
  assert.equal(hosts.secondary, null);
  setPref("s5.lastHost", "local");
});

test("without a local bridge the first host to come online takes the screen; a remembered choice is kept", async (t) => {
  // The local bridge never answers (a phone): its line stays "connecting".
  const links = new Map<HostSession, ReturnType<typeof fakeLink>>();
  const fleet = new Hosts();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true, writable: true });
  t.after(() => {
    fleet.dispose();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
  const localOpener = (url: string, token: string | null, handlers: TransportHandlers) => fakeLink().opener(url, token, handlers);
  const openCloud = (host: HostSession) => {
    const link = fakeLink();
    links.set(host, link);
    host.connect(GATE, null, link.opener);
  };
  fleet.start({ localUrl: "ws://local/ws", saved: [savedA, savedB], localOpener, openCloud });
  await settle(fleet);
  assert.equal(fleet.active, fleet.local);
  assert.equal(fleet.local.state.status, "connecting");
  links.get(fleet.list[2]!)!.setStatus("online");
  links.get(fleet.list[2]!)!.sendHello();
  await tick();
  assert.equal(fleet.active, fleet.list[2], "the host that came online first is on screen, not a line that never answers");
  links.get(fleet.list[1]!)!.setStatus("online");
  links.get(fleet.list[1]!)!.sendHello();
  await tick();
  assert.equal(fleet.active, fleet.list[2], "a second host coming online does not move the screen");
  // The user's pick is final for this page: a host that drops and returns does not take the screen back.
  fleet.list[1]!.show("tui:p1");
  links.get(fleet.list[2]!)!.setStatus("offline");
  links.get(fleet.list[2]!)!.setStatus("online");
  links.get(fleet.list[2]!)!.sendHello();
  await tick();
  assert.equal(fleet.active, fleet.list[1]);
});

test("a device saved with its host's name is named by it; an older one is named from the Gate's roster", async (t) => {
  const storage = fakeStorage();
  assert.equal(new CloudDevice(GATE, { id: "d_new", roomId: "r_a", name: "Herdview browser", roomName: "Laptop TUI", scope: "act" }, "s3cret").remember(storage), true);
  assert.equal(new CloudDevice(GATE, { id: "d_old", roomId: "r_b", name: "Herdview browser", roomName: "s3cret echo", scope: "read" }, "s3cret").remember(storage), true);
  const named = savedHosts(storage);
  assert.deepEqual(named.map((host) => [host.deviceId, host.roomName]), [["d_new", "Laptop TUI"], ["d_old", ""]], "a name that echoes the secret is not kept");
  // An entry written before the name was stored still loads, unnamed.
  const key = storage.key(0)!;
  const raw = JSON.parse(storage.getItem(key)!) as Record<string, unknown>;
  delete raw.roomName;
  storage.setItem(key, JSON.stringify(raw));
  assert.equal(savedHosts(storage)[0]!.roomName, "");

  const { fleet } = await fleetOf(t, { saved: [savedA] });
  const laptop = fleet.list[1]!;
  assert.equal(laptop.name, "laptop-tui", "without a roster the device's name stands in");
  fleet.adoptRoster([{ gate: GATE, ok: true, hosts: [{ roomId: "r_a", name: "PHUONGNB-LAPTOP-TUI" }, { roomId: "r_z", name: "Other" }] }]);
  assert.equal(laptop.name, "PHUONGNB-LAPTOP-TUI", "the roster names the room this device belongs to");
  assert.equal(laptop.identity?.deviceName, "laptop-tui", "the device is still itself");
  fleet.adoptRoster([{ gate: GATE, ok: false }]);
  fleet.adoptRoster([{ gate: GATE, ok: true, hosts: [{ roomId: "r_a", name: "Renamed later" }] }]);
  assert.equal(laptop.name, "PHUONGNB-LAPTOP-TUI", "the saved record stays the authority once a name is known");
});

test("a device paired without 'remember' is temporary by choice: a sync never takes it out, a Forget takes a saved one", async (t) => {
  const { fleet } = await fleetOf(t, { saved: [savedA] });
  const laptop = fleet.list[1]!;
  assert.equal(fleet.isSaved(laptop.id), true, "opened from its saved record at boot");
  // A second device paired in this page and not remembered (no saved record at all).
  const link = fakeLink();
  const temp = fleet.openCloud({ gate: GATE, deviceId: "d_temp", deviceName: "Herdview browser", roomName: "Desk TUI", roomId: "r_temp", scope: "read" }, { opener: link.opener, activate: false });
  link.setStatus("online");
  link.sendHello();
  await tick();
  assert.equal(fleet.isSaved(temp.id), false);
  assert.equal(temp.name, "Desk TUI");
  fleet.syncSaved([savedA]);
  await settle(fleet);
  assert.equal(fleet.list.length, 3, "the temporary host stays: nothing to forget");
  assert.equal(temp.state.status, "online", "and its line was not touched");
  // Forgetting the saved one (here or in another tab) takes exactly that host out.
  fleet.syncSaved([]);
  await settle(fleet);
  assert.deepEqual(fleet.list.map((host) => host.id), [fleet.local.id, temp.id]);
  assert.equal(fleet.isSaved(laptop.id), false);
});

test("a host that keeps trying without answering reads offline after HOST_QUIET_MS — untouched, and back the moment it answers", async (t) => {
  let now = Date.now();
  const { fleet, links } = await fleetOf(t, { now: () => now });
  const local = links.get(fleet.local)!;
  // It was online; the line drops and never answers again.
  now += 1000;
  local.setStatus("reconnecting", "1006");
  const localDetail = fleet.local.state.detail;
  assert.equal(fleet.local.state.status, "reconnecting", "a young streak is drawn as what it is");
  now += HOST_QUIET_MS - 1;
  assert.equal(fleet.local.state.status, "reconnecting", "still trying: still drawn as trying");
  now += 2;
  assert.equal(fleet.local.state.status, "offline", "quiet after the limit");
  assert.match(fleet.local.state.detail ?? "", /No local bridge answered at local — still trying/, "the line says where no answer came from, not a close code");
  assert.equal(localDetail, "1006");
  assert.equal(local.status, "reconnecting", "the transport itself was not touched: it keeps trying");
  // One object while nothing moved (a store snapshot), one per live state after a notification.
  const drawn = fleet.local.getState();
  assert.equal(fleet.local.getState(), drawn);
  local.setStatus("reconnecting");
  assert.equal(fleet.local.state.status, "offline");
  assert.notEqual(fleet.local.getState(), drawn, "the retry's own notification is a new snapshot");
  // It answers: online at once, and the next drop is a young streak again.
  now += 500;
  local.setStatus("online");
  local.sendHello();
  await settle(fleet);
  assert.equal(fleet.local.state.status, "online");
  assert.equal(fleet.local.getState(), fleet.local.getState(), "the live state is handed out as itself");
  now += 1000;
  local.setStatus("reconnecting");
  assert.equal(fleet.local.state.status, "reconnecting", "a new streak starts fresh");
  now += HOST_QUIET_MS;
  assert.equal(fleet.local.state.status, "offline");
  // An explicit close is not "trying": nothing is drawn over it.
  local.setStatus("idle");
  assert.equal(fleet.local.state.status, "idle");
  assert.doesNotMatch(fleet.local.state.detail ?? "", /still trying/, "the live detail again, not the quiet line's");
  assert.equal(localDetail, "1006", "while it was drawn as trying, the close code was still the line's detail");
});
