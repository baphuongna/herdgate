/**
 * gate-identity #01, the device's half: the PWA decides when plaintext may leave the browser.
 *
 * The host closes its own door (test/host-e2e-required.test.ts); this file is about the browser, which
 * until now sent its first `view` in the clear on every unpinned room - so a relay that swallowed the
 * handshake still read everything the tab asked for, and everything that came back. The roster now
 * carries what the host said about itself (`e2e`, `e2e-required`, both forwarded by the gate from the
 * publisher's hello), and the tab's rule is:
 *
 *   host says `e2e-required`, or the room is pinned ........ never in the clear
 *   host says it speaks E2E ............................... only sealed; a host that stays silent gets a
 *                                                           banner, never a downgrade
 *   host says it has no E2E ............................... in the clear only after the owner agreed once
 *   the roster says nothing (an older gate or host) ....... as before
 *   any host answers `e2e-required` to a plaintext frame ... from then on, never in the clear
 *
 * Run against the real app.js in a bare VM, real WebCrypto, a real loopback gate. The "relay" is the
 * room's agent socket doing what a relay does: swallowing the handshake, pushing a view of its own.
 *
 *   node --test test/web-e2e-policy.test.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { setTimeout as delay } from "node:timers/promises";
import { startCloud } from "../src/cloud/gateway.ts";
import { hgFuzzy } from "../src/web/fuzzy.js";
import WebSocket from "ws";
import { DeviceChannel, HostChannel, generateKeyPair } from "../plugin/server/e2e.mjs";
import { DeviceSock, type Recv } from "./util2.ts";

const accountToken = "web-e2e-policy-owner";
const APP = readFileSync(new URL("../src/web/app.js", import.meta.url), "utf8").replace(/^import .*$/gm, "");

/** The DOM of test/web-pairing.test.ts: a node is a bag of named child nodes with handlers. */
class Element {
  hidden = true;
  value = "";
  open = false;
  className = "";
  textContent = "";
  dataset: Record<string, string> = {};
  children: Element[] = [];
  handlers = new Map<string, (event: { preventDefault(): void; target: Element }) => void>();
  nodes = new Map<string, Element>();
  get content() { return this; }
  focus() {}
  close() { this.open = false; }
  setAttribute() {}
  cloneNode() { return new Element(); }
  append(...nodes: Element[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: Element[]) { this.children = nodes; }
  find(check: (node: Element) => boolean): Element | undefined {
    if (check(this)) return this;
    for (const node of this.children) {
      const hit = node.find(check);
      if (hit) return hit;
    }
  }
  closest() { return this; }
  querySelector(id: string) {
    if (!this.nodes.has(id)) this.nodes.set(id, new Element());
    return this.nodes.get(id)!;
  }
  addEventListener(event: string, cb: (event: { preventDefault(): void; target: Element }) => void) { this.handlers.set(event, cb); }
  fire(event: string, target = this) { this.handlers.get(event)?.({ preventDefault() {}, target }); }
}

async function until(check: () => boolean, message: string) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await delay(20);
  }
  assert.fail(message);
}

/** The app's timers belong to the test (see test/web-pairing.test.ts); the ten-second E2E hold runs short here. */
function ownedTimers() {
  const live = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;
  const set = ((fn: (...args: unknown[]) => void, ms?: number, ...rest: unknown[]) => {
    const id = setTimeout(() => { live.delete(id); fn(...rest); }, ms === 10_000 ? 60 : ms);
    if (stopped) clearTimeout(id); else live.add(id);
    return id;
  }) as unknown as typeof setTimeout;
  const clear = ((id: unknown) => { live.delete(id as ReturnType<typeof setTimeout>); clearTimeout(id as ReturnType<typeof setTimeout>); }) as unknown as typeof clearTimeout;
  return { setTimeout: set, clearTimeout: clear, stop: () => { stopped = true; for (const id of live) clearTimeout(id); live.clear(); } };
}

type Payload = Record<string, unknown> & { op?: string; code?: string };
/** One copy of the app running in its own VM: its DOM, what it was asked, its storage, and how to end it. */
interface Tab {
  $: (id: string) => Element;
  asks: string[];
  storage: Map<string, string>;
  /** Open a room from the list, the way a person does after a reload (the app signs in by token first). */
  open: (roomId: string) => void;
  /** Close its sockets and cancel its timers for good - a closed socket alone makes the app redial. */
  stop: () => void;
}
interface World {
  base: string;
  roomId: string;
  device: { id: string; secret: string };
  /** The room's agent socket: what the tab sends arrives here, what it sends arrives in the tab. */
  agent: DeviceSock;
  toHost: Payload[];
  /** Every payload the tab put on the wire, in order. */
  sent: Payload[];
  launch: (o?: { storage?: Map<string, string>; confirm?: (message: string) => boolean }) => Tab;
  /** Every op the tab put on the wire outside a handshake message. */
  plaintext: () => Payload[];
  close: () => Promise<void>;
}

async function world(capabilities?: string[]): Promise<World> {
  const cloud = await startCloud({ accounts: [{ id: "a", name: "owner", token: accountToken }], log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  const ws = base.replace("http", "ws");
  const sockets: DeviceSock[] = [];
  const closeAll: (() => void)[] = [];
  try {
    const post = (path: string, body: object) => fetch(`${base}/v1/agent/${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${accountToken}` }, body: JSON.stringify(body) });
    const { code } = await (await post("code", { name: "Host" })).json() as { code: string };
    await post("approve", { code });
    const { roomToken, roomId } = await (await fetch(`${base}/v1/agent/code/${code}/status`)).json() as { roomToken: string; roomId: string };
    const agent = new DeviceSock(`${ws}/v1/agent/ws`);
    sockets.push(agent);
    await agent.hello({ roomToken, info: { name: "Host", version: "test", ...(capabilities ? { capabilities } : {}) } });

    const probe = new DeviceSock(`${ws}/v1/device/ws`);
    sockets.push(probe);
    await probe.hello({ accountToken });
    await probe.send({ t: "pair.begin", roomId, scope: "read", name: "tab" });
    const grant = await probe.expect("pair.granted") as unknown as { device: { id: string }; deviceSecret: string };
    probe.close();

    const sent: Payload[] = [];
    const toHost: Payload[] = [];
    let draining = true;
    const drained = (async () => {
      while (draining) {
        let m: Recv;
        try { m = await agent.next(200); } catch { continue; }
        if (m.t !== "frame") continue;
        toHost.push(m.payload as Payload);
        if ((m.payload as Payload).op === "e2e.init") continue; // the handshake's own messages are not data
        sent.push(m.payload as Payload);
      }
    })();
    void drained.catch(() => {});
    closeAll.push(() => { draining = false; });

    const launch = (o: { storage?: Map<string, string>; confirm?: (message: string) => boolean } = {}) => {
      const storage = o.storage ?? new Map([["herdgate.token", accountToken], ["herdgate.device", grant.device.id], ["herdgate.deviceSecret", grant.deviceSecret]]);
      // A second tab of the same device supersedes the first at the gate (the older socket is closed 1001),
      // so each tab owns its timers: `stop()` ends it for good, it never redials.
      const asks: string[] = [];
      const tabSockets: WebSocket[] = [];
      const timers = ownedTimers();
      const stop = () => { for (const s of tabSockets) s.close(); timers.stop(); };
      closeAll.push(stop);
      const doc = new Element();
      const $ = (id: string) => doc.querySelector(id);
      const row = (id: string) => $("room-list").children.find((node) => node.querySelector(".row").dataset.roomId === id);
      runInNewContext(APP, {
        hgFuzzy,
        document: Object.assign(doc, { getElementById: $, createElement: () => new Element() }), Element,
        navigator: { userAgent: "test" }, location: { origin: base },
        localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) },
        WebSocket: class extends WebSocket { constructor(url: string) { super(url); tabSockets.push(this); } },
        generateKeyPair, DeviceChannel, needsRekey: () => false,
        fetch, btoa, atob, console, setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
        ...(o.confirm ? { confirm: (message: string) => { asks.push(message); return o.confirm!(message); } } : {}),
      });
      return { $, asks, storage, open: (id: string) => row(id)?.querySelector(".rowbtn").fire("click"), stop };
    };
    return {
      base, roomId, device: { id: grant.device.id, secret: grant.deviceSecret }, agent, toHost, sent, launch,
      plaintext: () => sent.filter((p) => typeof p.op === "string" && p.op !== "e2e" && !p.op.startsWith("e2e.")),
      close: async () => { for (const f of closeAll) f(); for (const s of sockets) s.close(); await cloud.close(); },
    };
  } catch (e) {
    for (const f of closeAll) f();
    for (const s of sockets) s.close();
    await cloud.close();
    throw e;
  }
}

const speaksE2e = ["dev.herdgate.host", "e2e", "read-only"];
const noE2e = ["dev.herdgate.host", "read-only"];
const insists = ["dev.herdgate.host", "e2e", "e2e-required", "read-only"];

test("a host that speaks E2E and stays silent: nothing in the clear, the pushed view is not shown, a banner comes", async () => {
  const w = await world(speaksE2e);
  try {
    const tab = w.launch();
    await until(() => w.toHost.some((p) => p.op === "e2e.init"), "the tab starts the handshake");
    // The relay swallows it and speaks in the host's name.
    w.agent.send({ t: "frame", device: w.device.id, payload: { op: "view", view: { summary: { herdr: "relay-view" } } } });
    await until(() => /E2E chưa thiết lập/.test(tab.$("e2e-note").textContent), "the banner names the missing E2E");
    assert.match(tab.$("e2e-note").textContent, /không gửi dữ liệu/);
    await delay(400);
    assert.deepEqual(w.plaintext(), [], "not one plaintext op left the tab");
    assert.equal(tab.$("view").find((n) => n.textContent === "relay-view"), undefined, "a view in the clear is not displayed");
    assert.deepEqual(tab.asks, [], "a host that speaks E2E is not offered a downgrade");
  } finally {
    await w.close();
  }
});

test("a host with no E2E to speak of: asked once; declining sends nothing, consenting sends in the clear and is remembered", async () => {
  const w = await world(noE2e);
  try {
    const declining = w.launch({ confirm: () => false });
    await until(() => declining.asks.length === 1, "the owner is asked, once");
    assert.match(declining.asks[0], /không hỗ trợ.*E2E|E2E.*không hỗ trợ/i);
    await delay(400);
    assert.deepEqual(w.plaintext(), [], "a declined ask sends nothing in the clear");
    assert.match(declining.$("e2e-note").textContent, /E2E: không có/);
    assert.equal(declining.asks.length, 1, "not asked again while declining");
    declining.stop();

    let asks = 0;
    const consenting = w.launch({ confirm: () => { asks++; return true; } });
    await until(() => w.plaintext().some((p) => p.op === "view"), "a consented tab asks for its view in the clear");
    assert.equal(asks, 1);
    assert.match(consenting.$("e2e-note").textContent, /E2E: tắt/);
    w.agent.send({ t: "frame", device: w.device.id, payload: { op: "view", view: { summary: { herdr: "plain-view" } } } });
    await until(() => Boolean(consenting.$("view").find((n) => n.textContent === "plain-view")), "the clear view is displayed once consented");
    consenting.stop();

    // Reload with the same storage: the pairing is remembered, the owner opens the room, and the view goes
    // out at once - nobody is asked again.
    const before = w.sent.length;
    const reloaded = w.launch({ storage: consenting.storage, confirm: () => { asks++; return true; } });
    await until(() => Boolean(reloaded.$("room-list").children.length), "the reload lists the room");
    reloaded.open(w.roomId);
    await until(() => w.sent.slice(before).some((p) => p.op === "view"), "the reload sends its view without asking");
    assert.equal(asks, 1, "asked once per room, not once per load");
    assert.match(reloaded.$("e2e-note").textContent, /E2E: tắt/);
  } finally {
    await w.close();
  }
});

test("a host that insists (e2e-required): never in the clear, even with an old consent, and no ask", async () => {
  const w = await world(insists);
  try {
    // A consent stored while the host had no E2E (see the test above): the host's word wins.
    const consentGiven = new Map([["herdgate.token", accountToken], ["herdgate.device", w.device.id], ["herdgate.deviceSecret", w.device.secret], [`herdgate.e2eplain.${w.roomId}`, "1"]]);
    const tab = w.launch({ storage: consentGiven, confirm: () => true });
    await until(() => /E2E chưa thiết lập/.test(tab.$("e2e-note").textContent), "the banner comes without an ask");
    await delay(400);
    assert.deepEqual(w.plaintext(), [], "nothing in the clear");
    assert.deepEqual(tab.asks, []);
  } finally {
    await w.close();
  }
});

test("an older gate or host, one that says nothing: as before - the view goes out in the clear, nobody is asked", async () => {
  const w = await world(undefined);
  try {
    const tab = w.launch({ confirm: () => { assert.fail("nobody is asked when the roster says nothing"); return false; } });
    await until(() => w.plaintext().some((p) => p.op === "view"), "the view goes out in the clear, as it always did");
    assert.equal(tab.$("e2e-note").hidden, true, "and no E2E line is claimed either way");
  } finally {
    await w.close();
  }
});

test("a host that answers e2e-required to a plaintext frame closes the tab's clear door from then on", async () => {
  const w = await world(undefined);
  try {
    const tab = w.launch();
    await until(() => w.plaintext().some((p) => p.op === "view"), "the first view goes out in the clear");
    const before = w.plaintext().length;
    w.agent.send({ t: "frame", device: w.device.id, payload: { op: "error", code: "e2e-required", message: "no" } });
    await until(() => /E2E chưa thiết lập/.test(tab.$("e2e-note").textContent), "the tab says why it stopped");
    // The host coming back online makes the tab ask for its view again: that ask must stay held.
    w.agent.send({ t: "presence", roomId: w.roomId, online: true });
    await delay(500);
    assert.ok(w.toHost.slice(-3).some((p) => p.op === "e2e.init"), "the tab keeps trying the handshake");
    assert.equal(w.plaintext().length, before, "no plaintext op after the refusal");
  } finally {
    await w.close();
  }
});

test("the path that works: a host that speaks E2E completes the handshake and every frame after it is sealed", async () => {
  const w = await world(speaksE2e);
  try {
    const tab = w.launch();
    const readPayload = async (op: string) => {
      for (;;) {
        const hit = w.toHost.find((p) => p.op === op && p.e !== "mock");
        if (hit) { w.toHost.splice(w.toHost.indexOf(hit), 1); return hit; }
        await delay(20);
      }
    };
    const init = await readPayload("e2e.init");
    const host = new HostChannel(await generateKeyPair());
    w.agent.send({ t: "frame", device: w.device.id, payload: { op: "e2e.reply", ...await host.acceptInit(init as unknown as { e: string }) } });
    await host.acceptFinish(await readPayload("e2e.finish") as unknown as { c: string });
    w.agent.send({ t: "frame", device: w.device.id, payload: { op: "e2e.ready" } });
    const asked = await readPayload("e2e");
    assert.deepEqual(await host.recv(asked as unknown as { op: string; n: number; c: string }), { op: "view" });
    w.agent.send({ t: "frame", device: w.device.id, payload: await host.send({ op: "view", view: { summary: { herdr: "sealed-view" } } }) });
    await until(() => Boolean(tab.$("view").find((n) => n.textContent === "sealed-view")), "the sealed view is displayed");
    assert.match(tab.$("e2e-note").textContent, /E2E: bật/);
    assert.deepEqual(w.plaintext(), [], "not one plaintext op, from connect to view");
    assert.deepEqual(tab.asks, []);
  } finally {
    await w.close();
  }
});
