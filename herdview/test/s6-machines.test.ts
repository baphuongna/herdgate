/*
 * S6 unit tests: the Machines model (E01/E02/E03/E09/E11/E13) and the saved-host reader that feeds
 * it. Pure functions over fake SessionState and a fake credential storage; no socket, no React.
 *
 * The trust rule these tests exist for: a saved host is never called "Online" from a cache, and the
 * active host is only "online" when a backend answered with a *current* inventory.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_BACKEND_KEY, HIDDEN_MACHINES_KEY, HOST_CACHE_KEY, HOST_CACHE_LIMIT, MACHINE_ORDER_KEY, PANE_FILTER_KEY, RECENT_HOSTS_KEY,
  activeHealth, activeHost, activeHostKey, activeSource, cacheEntry, cacheSummary, cachedSource, cleanHostKeys, decodeCaches,
  encodeCaches, gateRowKey, hostKey, hostOf, hostRows, isCacheEntry, isHidden, mergeCache, moveRow, orderRows, readDefaultBackend,
  openablePanes, paneConfirmed, readPaneFilter, recentHosts, rememberHost, rememberOpenedHost, resolveActive, searchPanes, toggleHidden,
  transportKind, visibleRows,
  type ActiveHost, type HostCacheEntry,
} from "../src/lib/client/machines.ts";
import { getPref, setPref } from "../src/lib/client/prefs.ts";
import { LIMITS } from "../src/lib/protocol/hv.ts";
import { savedDevice, savedGates, savedHosts } from "../src/lib/client/cloudHosts.ts";
import { CloudDevice, type CredentialStorage } from "../src/lib/client/cloudCredentials.ts";
import type { SessionState } from "../src/lib/client/session.ts";
import type { Terminal } from "../src/lib/model.ts";
import { creationTargets } from "../src/components/workbench/availability.ts";

const GATE = "wss://gate.example/v1/device/ws";

function storage(): CredentialStorage & { dump(): string } {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    dump: () => [...map.values()].join("\n"),
  };
}

function terminal(key: string, label: string, extra: Partial<Terminal> = {}): Terminal {
  return { key, backend: key.startsWith("tui:") ? "tui" : "hc", id: key.split(":")[1] ?? key, label, attachable: false, status: null, ...extra };
}

function state(patch: Partial<SessionState> = {}): SessionState {
  return {
    status: "online", syncStatus: "ready", inventory: { hc: "current", tui: "current" }, detail: null,
    url: GATE, hello: { hv: 1, kind: "hello", scope: "act", backends: [{ backend: "hc", online: true }, { backend: "tui", online: false }], limits: LIMITS },
    terminals: [], tree: [], hcDocTree: [], metaByKey: {}, machines: [], workspaces: [], tabs: [], layouts: [],
    selected: null, splitKey: null, snapshotAt: null, lastEvent: null, events: [], notices: [], log: [],
    ...patch,
  } as SessionState;
}

const saved = (id: string, name: string, scope: "read" | "act" = "read") =>
  ({ gate: GATE, gateHost: "gate.example", deviceId: id, deviceName: name, roomId: `room-${id}`, scope }) as const;

const entryFor = (host: ReturnType<typeof saved>, at = 1_000): HostCacheEntry => ({
  key: hostKey(host), gate: host.gate, gateHost: host.gateHost, deviceId: host.deviceId, deviceName: host.deviceName,
  roomId: host.roomId, scope: host.scope, at, backendStates: [{ backend: "hc", online: true }],
  machines: [], panes: [{ key: "hc:t1", label: "Build", id: "t1", backend: "hc", workspace: "api", tab: "shell" }], workspaces: [],
});

test("the transport is read from the connection it would open, never from a token in the URL", () => {
  assert.equal(transportKind(null), "none");
  assert.equal(transportKind("ws://127.0.0.1:7474/ws"), "local");
  assert.equal(transportKind("wss://gate.example/v1/device/ws"), "cloud");
  assert.equal(transportKind("not a url"), "none");
  assert.equal(hostOf("ws://127.0.0.1:7474/ws?token=hidden"), "127.0.0.1:7474");
  assert.equal(hostOf(null), "this browser");
});

test("the active host names the paired device by id, and the roster key matches the saved row", () => {
  const host = saved("dev-1", "Desk PC");
  // Nothing recorded yet and one saved device on the Gate: that is the device this tab must be on.
  const active = resolveActive(state(), [host], null);
  assert.equal(active.kind, "cloud");
  assert.equal(active.scope, "act");
  assert.equal(active.roomId, "room-dev-1");
  assert.equal(active.device, "Desk PC");
  assert.equal(activeHostKey(active), hostKey(host), "the active row and the saved row are one identity");
  // A click on "Open host" records which device it was, so two devices on one Gate never collide.
  const other = saved("dev-2", "Laptop");
  rememberOpenedHost({ gate: GATE, deviceId: "dev-2", roomId: "room-dev-2", deviceName: "Laptop" });
  const opened = resolveActive(state(), [host, other]);
  assert.equal(opened.identity, "dev-2");
  assert.equal(opened.roomId, "room-dev-2");
  rememberOpenedHost({ gate: GATE, deviceId: "dev-1", roomId: "room-dev-1", deviceName: "Desk PC" });
  assert.equal(resolveActive(state(), [host, other]).identity, "dev-1");
  // A local bridge has no device identity and no room: it can never match a saved host.
  const local = activeHost(state({ url: "ws://127.0.0.1:7474/ws", hello: null }));
  assert.equal(local.kind, "local");
  assert.equal(local.identity, null);
  assert.equal(activeHostKey(local), null);
  // A temporary (unsaved) device has no saved row, so the roster does not claim a name for it.
  assert.equal(resolveActive(state(), [], null).identity, null);
  assert.equal(resolveActive(state({ url: "wss://other.example/v1/device/ws" }), [host], null).identity, null,
    "another Gate's saved device is never matched");
});

test("only a current inventory confirms a pane, so only those panes are opened or counted as waiting", () => {
  const panes = [terminal("hc:t1", "Build", { status: { state: "blocked" } as Terminal["status"] }),
    terminal("tui:p1", "Deploy", { status: { state: "blocked" } as Terminal["status"] })];
  const current = state({ inventory: { hc: "current", tui: "current" }, terminals: panes });
  assert.deepEqual(openablePanes(current, panes).map((pane) => pane.key), ["hc:t1", "tui:p1"], "current backends confirm their panes");
  assert.equal(paneConfirmed(current, panes[0]!), true);
  // A re-checking backend shows its last confirmed rows, but those rows are not opened or counted.
  const revalidating = state({ inventory: { hc: "revalidating", tui: "current" }, terminals: panes });
  assert.deepEqual(openablePanes(revalidating, panes).map((pane) => pane.key), ["tui:p1"], "a re-checking backend opens nothing");
  assert.equal(paneConfirmed(revalidating, panes[0]!), false, "and its waiting report is not a fact");
  assert.equal(paneConfirmed(revalidating, panes[1]!), true, "while the other backend's is");
  const stale = state({ inventory: { hc: "stale", tui: "offline" }, terminals: panes });
  assert.deepEqual(openablePanes(stale, panes), [], "a stale or offline backend opens nothing");
});

test("the active host is online only when a backend answered with a current inventory", () => {
  assert.equal(activeHealth(state({ inventory: { hc: "current", tui: "offline" } })), "online");
  assert.equal(activeHealth(state({ inventory: { hc: "revalidating", tui: "offline" } })), "unknown", "a re-checking read is not a live claim");
  assert.equal(activeHealth(state({ inventory: { hc: "stale", tui: "offline" } })), "unknown");
  assert.equal(activeHealth(state({ status: "reconnecting" })), "checking");
  assert.equal(activeHealth(state({ status: "offline", hello: null })), "offline");
  // A hello whose only backend is offline is offline even while the transport says online.
  assert.equal(activeHealth(state({ inventory: { hc: "offline", tui: "offline" },
    hello: { hv: 1, kind: "hello", scope: "act", backends: [{ backend: "hc", online: false }], limits: LIMITS } })), "offline");
});

test("after the connection is closed the same host is drawn once, from its saved record", () => {
  const host = saved("dev-1", "Desk PC");
  rememberOpenedHost({ gate: GATE, deviceId: "dev-1", roomId: "room-dev-1", deviceName: "Desk PC" });
  const active = resolveActive(state(), [host]);
  const rows = hostRows({ active, state: state({ status: "idle" }), saved: [host], cached: [entryFor(host)] });
  assert.deepEqual(rows.map((row) => [row.kind, row.key]), [["saved", hostKey(host)]], "one row, the saved one");
  assert.deepEqual(hostRows({ active, state: state({ status: "online" }), saved: [host], cached: [] }).map((row) => row.kind), ["active"],
    "while connected, the active row stands for it");
});

test("a saved host is never shown online from its cache", () => {
  const host = saved("dev-1", "Desk PC");
  const rows = hostRows({ active: activeHost(state({ status: "idle", url: null, hello: null })), state: state({ status: "idle", url: null, hello: null }), saved: [host], cached: [entryFor(host)] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.kind, "saved");
  assert.equal(rows[0]?.health, "unknown", "a cache is not a check");
});

test("the active host is drawn once, first, and never duplicated by its saved row", () => {
  const host = saved("dev-1", "Desk PC");
  const other = saved("dev-2", "Laptop", "act");
  rememberOpenedHost({ gate: GATE, deviceId: "dev-1", roomId: "room-dev-1", deviceName: "Desk PC" });
  const active = resolveActive(state(), [host, other]);
  const rows = hostRows({ active, state: state({ terminals: [terminal("hc:t1", "Build")] }), saved: [host, other], cached: [entryFor(host)] });
  assert.deepEqual(rows.map((row) => row.kind), ["active", "saved"]);
  assert.deepEqual(rows.map((row) => row.key), [hostKey(host), hostKey(other)]);
  assert.equal(rows[0]?.health, "online");
});

test("the cache is bounded, replaces its own key, and drops malformed rows", () => {
  const host = saved("dev-1", "Desk PC");
  const older = entryFor(host, 1);
  const newer = { ...entryFor(host, 2), deviceName: "Renamed PC" };
  const merged = mergeCache([older], newer);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.at, 2, "one row per host, the newest");
  const many = Array.from({ length: HOST_CACHE_LIMIT + 3 }, (_, i) => entryFor(saved(`dev-${i}`, `PC ${i}`), i));
  assert.equal(mergeCache(many.slice(1), many[0]!).length, HOST_CACHE_LIMIT);
  const encoded = encodeCaches(many);
  assert.equal(encoded.length, HOST_CACHE_LIMIT);
  assert.equal(decodeCaches(encoded).length, HOST_CACHE_LIMIT);
  assert.deepEqual(decodeCaches(["not json", "[]", "{}", '{"key":"x"}']), [], "a malformed row is dropped, not shown");
  assert.deepEqual(decodeCaches([JSON.stringify(entryFor(host)), JSON.stringify(entryFor(host))]).length, 1, "a duplicate key keeps the first");
});

test("a cache entry is written only for a paired device, and carries no credential", () => {
  const host = saved("dev-1", "Desk PC");
  rememberOpenedHost({ gate: GATE, deviceId: "dev-1", roomId: "room-dev-1", deviceName: "Desk PC" });
  const active = resolveActive(state(), [host]);
  const entry = cacheEntry({
    active, backends: state().hello!.backends, machines: [{ id: "m1", name: "m1" }],
    terminals: [terminal("hc:t1", "Build", { workspaceId: "w1" })], workspaces: [], meta: {}, at: 7,
  });
  assert.equal(entry?.key, hostKey(host));
  assert.equal(entry?.at, 7);
  assert.deepEqual(entry?.panes.map((pane) => [pane.key, pane.label, pane.workspace]), [["hc:t1", "Build", "w1"]]);
  assert.equal(JSON.stringify(entry).includes("secret"), false);
  // A local bridge has no device identity: nothing is cached for it.
  assert.equal(cacheEntry({ active: activeHost(state({ url: "ws://127.0.0.1:7474/ws" })), backends: [], machines: [], terminals: [], workspaces: [], meta: {} }), null);
});

test("the cache summary says when it was read and never edits the state it reports", () => {
  const host = saved("dev-1", "Desk PC");
  const now = 3_600_000 + 1_000;
  assert.match(cacheSummary(entryFor(host, 1_000), now), /^Last reported 1 h ago by this browser · hc on · 1 panes · level not checked since/);
  assert.match(cacheSummary(entryFor(host, 1_000), 1_001), /just now/);
  assert.match(cacheSummary(entryFor(host, 1_000), 61_000), /1 min ago/);
  assert.match(cacheSummary(null), /No inventory read/);
});

test("hide and reorder apply to saved hosts only, and the connected host stays visible", () => {
  const first = saved("dev-1", "Desk PC");
  const second = saved("dev-2", "Laptop");
  const active = activeHost(state({ status: "idle", url: null, hello: null }));
  const rows = hostRows({ active, state: state({ status: "idle", url: null, hello: null }), saved: [first, second], cached: [] });
  const hidden = toggleHidden(rows, [], hostKey(second));
  assert.deepEqual(hidden, [hostKey(second)]);
  assert.equal(isHidden(rows, hidden, hostKey(second)), true);
  assert.deepEqual(visibleRows(rows, hidden).map((row) => row.key), [hostKey(first)]);
  assert.deepEqual(toggleHidden(rows, hidden, hostKey(second)), [], "the same switch shows it again");
  // Reordering writes a full order and puts the moved host one place earlier.
  assert.deepEqual(moveRow(rows, [], hostKey(second), -1), [hostKey(second), hostKey(first)]);
  assert.deepEqual(moveRow(rows, [], hostKey(first), -1), [hostKey(first), hostKey(second)], "already first: unchanged");
  assert.deepEqual(orderRows(rows, [hostKey(second)]).map((row) => row.key), [hostKey(second), hostKey(first)], "a new host still appears");
  assert.deepEqual(cleanHostKeys(["a", "a", 3, "", "b"]), ["a", "b"]);
});

test("the connected host cannot be hidden, and an all-hidden list still draws one row", () => {
  const host = saved("dev-1", "Desk PC");
  rememberOpenedHost({ gate: GATE, deviceId: "dev-1", roomId: "room-dev-1", deviceName: "Desk PC" });
  const active = resolveActive(state(), [host]);
  const rows = hostRows({ active, state: state(), saved: [host], cached: [] });
  assert.deepEqual(toggleHidden(rows, [], hostKey(host)), [], "the active row is not hideable");
  assert.equal(visibleRows(rows, [hostKey(host)]).length, 1, "the connected host is always drawn");
});

test("searching panes matches host, workspace, tab, title, agent and id, and an unconfirmed pane is not openable", () => {
  const live: Terminal[] = [
    terminal("hc:t1", "Build the API", { workspaceId: "w1" }),
    terminal("hc:t2", "Release", { workspaceId: "w2" }),
  ];
  const active = activeSource({ hostKey: "gate\u0000dev-1", hostLabel: "Desk PC", terminals: live, meta: { "hc:t1": { key: "hc:t1", workspaceLabel: "api", tabLabel: "shell", agentName: "claude" } }, openable: true });
  const cached = cachedSource({ ...entryFor(saved("dev-2", "Laptop")), panes: [{ key: "tui:p1", label: "Deploy", id: "p1", backend: "tui", workspace: "ops", tab: "release", status: "blocked" }] });
  const sources = [active, cached];

  assert.deepEqual(searchPanes("", sources).length, 3, "an empty query keeps every source in order");
  assert.deepEqual(searchPanes("api", sources).map((hit) => hit.paneKey), ["hc:t1"], "a workspace match");
  assert.deepEqual(searchPanes("desk", sources).map((hit) => hit.hostKey), ["gate\u0000dev-1", "gate\u0000dev-1"], "a host match finds all of its panes");
  assert.deepEqual(searchPanes("claude", sources).map((hit) => hit.paneKey), ["hc:t1"], "an agent kind is searchable");
  assert.deepEqual(searchPanes("laptop ops", sources).map((hit) => hit.paneKey), ["tui:p1"], "words may match in any order across fields");
  // A title match outranks a field-only match.
  assert.equal(searchPanes("release", sources)[0]?.paneKey, "hc:t2");
  const hit = searchPanes("deploy", sources)[0];
  assert.equal(hit?.openable, false, "a cached pane is read-only here");
  assert.equal(hit?.waiting, true);
  assert.equal(searchPanes("nothing-matches-this", sources).length, 0);
});

test("recent hosts are most-recent-first, deduplicated and bounded", () => {
  const keys = ["a", "b", "c"];
  assert.deepEqual(rememberHost([], "a"), ["a"]);
  assert.deepEqual(rememberHost(["a"], "b"), ["b", "a"]);
  assert.deepEqual(rememberHost(["b", "a"], "a"), ["a", "b"]);
  assert.equal(rememberHost(Array.from({ length: 20 }, (_, i) => `k${i}`), "new").length, 8);
  const rows = keys.map((key) => ({ key }));
  assert.deepEqual(recentHosts(rows, ["c"]).map((row) => row.key), ["c", "a", "b"]);
  assert.deepEqual(recentHosts(rows, []).map((row) => row.key), keys);
});

test("the default backend and the TUI filter accept only their own values", () => {
  assert.equal(readDefaultBackend("hc"), "hc");
  assert.equal(readDefaultBackend("tui"), "tui");
  assert.equal(readDefaultBackend("other"), null);
  assert.equal(readDefaultBackend(null), null);
  assert.equal(readPaneFilter("tui"), "tui");
  assert.equal(readPaneFilter("hc"), "hc");
  assert.equal(readPaneFilter(undefined), "all");
  // The keys are the S6 namespace the brief names.
  assert.deepEqual(
    [DEFAULT_BACKEND_KEY, PANE_FILTER_KEY, HOST_CACHE_KEY, MACHINE_ORDER_KEY, HIDDEN_MACHINES_KEY, RECENT_HOSTS_KEY].sort(),
    ["s6.cachedHosts", "s6.defaultBackend", "s6.hiddenMachines", "s6.machineOrder", "s6.paneFilter", "s6.recentHosts"],
  );
});

test("a cache survives the preference round trip, and a pref of another type is ignored", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const box = storage();
  Object.defineProperty(globalThis, "localStorage", { value: box, configurable: true });
  try {
    const host = saved("dev-1", "Desk PC");
    setPref<string[]>(HOST_CACHE_KEY, encodeCaches([entryFor(host)]));
    assert.deepEqual(decodeCaches(getPref<string[]>(HOST_CACHE_KEY, [])).map((entry) => entry.key), [hostKey(host)]);
    setPref(HOST_CACHE_KEY, "not an array" as unknown as string[]);
    assert.deepEqual(getPref<string[]>(HOST_CACHE_KEY, []), []);
    setPref<string[]>(RECENT_HOSTS_KEY, rememberHost([], "x"));
    assert.deepEqual(getPref<string[]>(RECENT_HOSTS_KEY, []), ["x"]);
    assert.equal(box.dump().includes("secret"), false);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test("isCacheEntry rejects a row whose panes are not a list", () => {
  const host = saved("dev-1", "Desk PC");
  assert.equal(isCacheEntry(entryFor(host)), true);
  assert.equal(isCacheEntry({ ...entryFor(host), panes: "nope" }), false);
  assert.equal(isCacheEntry({ ...entryFor(host), at: Number.NaN }), false);
  assert.equal(isCacheEntry(null), false);
});

test("saved hosts come from the credential storage as metadata only, with their scope", () => {
  const box = storage();
  const desk = new CloudDevice(GATE, { id: "dev-1", roomId: "room-1", name: "Desk PC", scope: "read" }, "secret-value-one");
  const laptop = new CloudDevice(GATE, { id: "dev-2", roomId: "room-2", name: "Laptop", scope: "act" }, "secret-value-two");
  assert.equal(desk.remember(box), true);
  assert.equal(laptop.remember(box), true);
  const hosts = savedHosts(box);
  assert.deepEqual(hosts.map((host) => [host.deviceId, host.deviceName, host.roomId, host.scope, host.gateHost]),
    [["dev-1", "Desk PC", "room-1", "read", "gate.example"], ["dev-2", "Laptop", "room-2", "act", "gate.example"]]);
  assert.equal(JSON.stringify(hosts).includes("secret-value"), false, "no secret leaves the storage reader");
  assert.deepEqual(savedGates(box).map((group) => [group.gate, group.hosts.length]), [[GATE, 2]]);
  // A saved device is loaded by exact identity, for a connect; an unknown id is null.
  assert.equal(savedDevice(GATE, "dev-2", box)?.name, "Laptop");
  assert.equal(savedDevice(GATE, "dev-9", box), null);
  // A scope written before the field existed reads as the read grant it was paired at.
  box.setItem("herdview.cloud.device.v1:wss%3A%2F%2Fgate.example%2Fv1%2Fdevice%2Fws:legacy",
    JSON.stringify({ gate: GATE, id: "legacy", roomId: "room-3", name: "Old PC", secret: "secret-value-three" }));
  assert.equal(savedHosts(box).find((host) => host.deviceId === "legacy")?.scope, "read");
  assert.deepEqual(savedHosts(null), []);
});

test("E13: the saved default orders the New terminal choices without inventing one", () => {
  // `defaultFor` is mirrored here over `creationTargets`' real output, so a preferred backend the host
  // is not reporting never wins: the dialog falls back to what is actually offerable.
  const targets = (hc: boolean, tui: boolean, workspaces = 1): Array<"hc" | "tui-tab" | "tui-ws"> => {
    const host = { status: "online", hello: { backends: [{ backend: "hc" as const, online: hc }, { backend: "tui" as const, online: tui }] } };
    return creationTargets(host, workspaces) as Array<"hc" | "tui-tab" | "tui-ws">;
  };
  const pick = (list: Array<"hc" | "tui-tab" | "tui-ws">, preferred: "hc" | "tui" | null) =>
    preferred === null ? list[0] : (preferred === "hc" ? ["hc"] as const : ["tui-tab", "tui-ws"] as const).find((t) => list.includes(t)) ?? list[0];
  assert.equal(pick(targets(true, true), "hc"), "hc");
  assert.equal(pick(targets(true, true), "tui"), "tui-tab");
  assert.equal(pick(targets(true, true, 0), "tui"), "tui-ws", "no workspace: the TUI choice is a workspace");
  assert.equal(pick(targets(false, true), "hc"), "tui-tab", "a preferred but offline backend never wins");
  assert.equal(pick(targets(true, false), "tui"), "hc");
  assert.equal(pick(targets(true, true), null), "hc", "no preference keeps the existing order");
  assert.deepEqual(targets(false, false), []);
});

test("đợt 4c: with a Gate roster, rows are the hosts herdgate lists, named and checked by the Gate", () => {
  const host = saved("dev-1", "My browser", "act");
  const idle = state({ status: "idle", url: null, hello: null });
  const probe = {
    gate: GATE, ok: true as const, at: 5,
    hosts: [
      { gate: GATE, gateHost: "gate.example", roomId: "room-dev-1", name: "home-tui", online: true },
      { gate: GATE, gateHost: "gate.example", roomId: "room-other", name: "laptop-tui", online: false },
    ],
  };
  const rows = hostRows({ active: activeHost(idle), state: idle, saved: [host], cached: [], gate: [probe] });
  assert.deepEqual(rows.map((row) => [row.kind, row.label, row.health]), [
    ["saved", "home-tui", "online"],
    ["gate", "laptop-tui", "offline"],
  ], "the saved device's row takes the host's name; a host with no device here is its own row");
  assert.equal(rows[1]?.key, gateRowKey(probe.hosts[1]!));
});

test("đợt 4c: a failed Gate probe adds nothing and leaves a saved host unverified", () => {
  const host = saved("dev-1", "My browser");
  const idle = state({ status: "idle", url: null, hello: null });
  const rows = hostRows({ active: activeHost(idle), state: idle, saved: [host], cached: [], gate: [{ gate: GATE, ok: false, at: 1, error: "timeout" }] });
  assert.deepEqual(rows.map((row) => [row.kind, row.label, row.health]), [["saved", "My browser", "unknown"]]);
});
