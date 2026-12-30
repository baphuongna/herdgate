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
 * gate-identity #02 adds the other half of the same trust: the first handshake of a room no longer pins
 * the host's key silently. The tab shows the fingerprint — the line `herdgate status` prints on the host
 * and the admin page shows — and asks the owner to compare; nothing is pinned before their word, and a
 * skipped question comes back on the next load. And the key a handshake presents is checked against the
 * one the host advertised to the gate (`e2eFp` in the roster): a relay between the gate and this tab
 * cannot present its own key without the tab saying so.
 *
 * gate-identity #04: the tab's own Noise identity stops being exportable. It used to sit in localStorage as
 * a JWK, `d` included; now the private half is a non-extractable CryptoKey in IndexedDB (the way the sign-in
 * key already lives), only the public point is in localStorage, and the old record is removed. No IndexedDB
 * means no Noise key — and so no handshake, never a return to the exportable form.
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
import { DeviceChannel, HostChannel, fingerprint, generateKeyPair } from "../plugin/server/e2e.mjs";
import { DeviceSock, type Recv } from "./util2.ts";
import { fakeIndexedDB } from "./util-idb.ts";

// `src/web/devicekey.js` is a plain browser module (no allowJs here): load it by a non-literal specifier.
const { openStore } = (await import(new URL("../src/web/devicekey.js", import.meta.url).href)) as { openStore: (indexedDB: unknown, name?: string) => Promise<unknown> };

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
  showModal() { this.open = true; }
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
  /** `idb: null` is a browser without IndexedDB; otherwise a fresh stand-in per tab unless one is given. */
  launch: (o?: { storage?: Map<string, string>; confirm?: (message: string) => boolean; idb?: unknown }) => Tab;
  /** Every op the tab put on the wire outside a handshake message. */
  plaintext: () => Payload[];
  close: () => Promise<void>;
}

/** `capabilities` is what the host says about E2E; `e2eFp` the fingerprint it advertises (both in its hello). */
async function world(capabilities?: string[], e2eFp?: string): Promise<World> {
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
    await agent.hello({ roomToken, info: { name: "Host", version: "test", ...(capabilities ? { capabilities } : {}), ...(e2eFp ? { e2eFp } : {}) } });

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

    const launch = (o: { storage?: Map<string, string>; confirm?: (message: string) => boolean; idb?: unknown } = {}) => {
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
        indexedDB: o.idb === undefined ? fakeIndexedDB() : o.idb,
        // app.js's imports, by hand (its import lines are stripped above): the Noise identity now lives in IndexedDB (gate-identity 04).
        generateKeyPair, DeviceChannel, needsRekey: () => false, openStore,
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

/** The host's half of a handshake from the room's agent socket, with `identity` (a fresh key by default):
 *  what a device sees is the channel's fingerprint and, once sealed, whatever the host sends.
 *  `toTheEnd` false stops after the host's reply — for a tab that must refuse to go on. */
async function shakeHands(w: World, identity?: { pub: Uint8Array } & Record<string, unknown>, toTheEnd = true) {
  for (let i = 0; !w.toHost.some((p) => p.op === "e2e.init" && p.e !== "mock") && i < 200; i++) await delay(20);
  const readPayload = async (op: string) => {
    for (let i = 0; i < 200; i++) {
      const hit = w.toHost.find((p) => p.op === op && p.e !== "mock");
      if (hit) { w.toHost.splice(w.toHost.indexOf(hit), 1); return hit; }
      await delay(20);
    }
    assert.fail(`the tab never sent ${op}`);
  };
  const key = identity ?? await generateKeyPair();
  const init = await readPayload("e2e.init");
  const host = new HostChannel(key as never);
  w.agent.send({ t: "frame", device: w.device.id, payload: { op: "e2e.reply", ...await host.acceptInit(init as unknown as { e: string }) } });
  if (!toTheEnd) return { host, identity: key, fp: await fingerprint(key.pub) };
  await host.acceptFinish(await readPayload("e2e.finish") as unknown as { c: string });
  w.agent.send({ t: "frame", device: w.device.id, payload: { op: "e2e.ready" } });
  const asked = await readPayload("e2e");
  assert.deepEqual(await host.recv(asked as unknown as { op: string; n: number; c: string }), { op: "view" }, "the tab asks for its view, sealed");
  return { host, identity: key, fp: await fingerprint(key.pub) };
}
const sendSealed = async (w: World, host: HostChannel, text: string) =>
  w.agent.send({ t: "frame", device: w.device.id, payload: await host.send({ op: "view", view: { summary: { herdr: text } } }) });
const pinKeyOf = (w: World) => `herdgate.e2efp.${w.roomId}`;
/** A tab that inherits a storage signs in by token first and lands on the machines list: open the room the way a person does. */
async function openRoom(w: World, tab: Tab) {
  await until(() => tab.$("room-list").children.some((node) => node.querySelector(".row").dataset.roomId === w.roomId), "the reload lists the room");
  tab.open(w.roomId);
}

test("the path that works: a host that speaks E2E completes the handshake and every frame after it is sealed", async () => {
  const w = await world(speaksE2e);
  try {
    const tab = w.launch();
    const { host, fp } = await shakeHands(w);
    await sendSealed(w, host, "sealed-view");
    await until(() => Boolean(tab.$("view").find((n) => n.textContent === "sealed-view")), "the sealed view is displayed");
    assert.match(tab.$("e2e-note").textContent, /E2E: bật/);
    assert.deepEqual(w.plaintext(), [], "not one plaintext op, from connect to view");
    assert.deepEqual(tab.asks, []);

    // gate-identity 02: the first handshake asks — with the very line `herdgate status` prints on the host.
    const dialog = tab.$("e2e-confirm");
    assert.equal(dialog.open, true, "the owner is asked to compare the fingerprint");
    assert.equal(tab.$("e2e-confirm-fp").textContent, fp, "and it is the handshake's, in the one shape");
    assert.equal(tab.storage.get(pinKeyOf(w)), undefined, "nothing is pinned before the owner's word");
    assert.match(tab.$("e2e-note").textContent, /chưa ghim/, "the status line says the key is not pinned yet");
    tab.$("e2e-confirm-pin").fire("click");
    assert.equal(dialog.open, false);
    assert.equal(tab.storage.get(pinKeyOf(w)), fp, "their word pins it");
    assert.ok(!tab.$("e2e-note").textContent.includes("chưa ghim"));
    assert.ok(tab.$("view").find((n) => n.textContent === "sealed-view"), "the view stayed up throughout");
  } finally {
    await w.close();
  }
});

test("gate-identity 02: a skipped question pins nothing and comes back on the next load; a confirmed one is never asked again", async () => {
  const w = await world(speaksE2e);
  const pinKey = `herdgate.e2efp.${w.roomId}`;
  const identity = await generateKeyPair();
  const fp = await fingerprint(identity.pub);
  try {
    const skipping = w.launch();
    await sendSealed(w, (await shakeHands(w, identity as never)).host, "sealed-view");
    await until(() => skipping.$("e2e-confirm").open, "asked once");
    skipping.$("e2e-confirm-skip").fire("click");
    assert.equal(skipping.$("e2e-confirm").open, false);
    assert.equal(skipping.storage.get(pinKey), undefined, "skipped: nothing pinned");
    assert.match(skipping.$("e2e-note").textContent, /chưa ghim/, "and the line says so");
    skipping.stop();

    const askedAgain = w.launch({ storage: skipping.storage });
    await openRoom(w, askedAgain);
    await sendSealed(w, (await shakeHands(w, identity as never)).host, "sealed-view");
    await until(() => askedAgain.$("e2e-confirm").open, "the next load asks again");
    assert.equal(askedAgain.$("e2e-confirm-fp").textContent, fp);
    askedAgain.$("e2e-confirm-pin").fire("click");
    assert.equal(askedAgain.storage.get(pinKey), fp, "confirmed: pinned");
    askedAgain.stop();

    const quiet = w.launch({ storage: askedAgain.storage });
    await openRoom(w, quiet);
    const { host } = await shakeHands(w, identity as never);
    await sendSealed(w, host, "sealed-view");
    await until(() => Boolean(quiet.$("view").find((n) => n.textContent === "sealed-view")), "the pinned room works");
    assert.equal(quiet.$("e2e-confirm").open, false, "a pinned room is not asked");
    assert.equal(quiet.$("e2e-confirm-fp").textContent, "", "and no fingerprint is put in front of the owner");

    // And when the owner does not recognise the line, the room is blocked and nothing is pinned.
    const wary = w.launch();
    await sendSealed(w, (await shakeHands(w, identity as never)).host, "sealed-view");
    await until(() => wary.$("e2e-confirm").open, "asked");
    wary.$("e2e-confirm-mismatch").fire("click");
    assert.equal(wary.$("e2e-confirm").open, false);
    assert.equal(wary.storage.get(pinKey), undefined, "a refused key pins nothing");
    assert.match(wary.$("e2e-note").textContent, /Host key changed/);
    assert.equal(wary.$("view").find((n) => n.textContent === "sealed-view"), undefined, "the view is taken down");
    assert.deepEqual(w.plaintext(), [], "not one plaintext op through all four tabs");
  } finally {
    await w.close();
  }
});

test("gate-identity 02: a key the host never advertised is refused without asking — and nothing is pinned", async () => {
  const advertised = "SHA256:" + "c".repeat(43);
  const w = await world(speaksE2e, advertised);
  try {
    const tab = w.launch();
    const { fp } = await shakeHands(w, undefined, false); // the host's reply carries a key the roster never named
    await until(() => /Host key changed/.test(tab.$("e2e-note").textContent), "the tab says the key is not the host's");
    assert.ok(!w.toHost.some((p) => p.op === "e2e.finish"), "and the tab stops right there — the handshake is never finished");
    const note = tab.$("e2e-note").textContent;
    assert.ok(note.includes(advertised) && note.includes(fp), "naming both: the one presented and the one the host advertised");
    assert.equal(tab.$("e2e-confirm").open, false, "this is not a question for the owner");
    assert.equal(tab.storage.get(`herdgate.e2efp.${w.roomId}`), undefined, "and nothing is pinned");
    // What a relay pushes afterwards, in the clear, is not shown either.
    w.agent.send({ t: "frame", device: w.device.id, payload: { op: "view", view: { summary: { herdr: "relay-view" } } } });
    await delay(150);
    assert.equal(tab.$("view").find((n) => n.textContent === "relay-view"), undefined, "no view is rendered");
    assert.deepEqual(w.plaintext(), [], "and no plaintext op leaves the tab");
  } finally {
    await w.close();
  }
});

/** What a browser upgraded from an older build still holds: the whole JWK of the old Noise identity. */
const OLD_EXPORTABLE_KEY = JSON.stringify({ jwk: { kty: "EC", crv: "P-256", x: "AAAA", y: "AAAA", d: "TOP-SECRET-PRIVATE-HALF" }, pub: "AAAA" });
const tabStorage = (w: World, extra: [string, string][] = []) =>
  new Map<string, string>([["herdgate.token", accountToken], ["herdgate.device", w.device.id], ["herdgate.deviceSecret", w.device.secret], ...extra]);

test("gate-identity 04: the Noise identity is a non-extractable key in IndexedDB — nothing in storage holds the private half, a reload handshakes with the same key", async () => {
  const w = await world(speaksE2e);
  const idb = fakeIndexedDB();
  const storage = tabStorage(w, [["herdgate.e2ekey", OLD_EXPORTABLE_KEY]]);
  try {
    const tab = w.launch({ storage, idb });
    const first = await shakeHands(w);
    await sendSealed(w, first.host, "sealed-view");
    await until(() => Boolean(tab.$("view").find((n) => n.textContent === "sealed-view")), "the sealed view is displayed");

    assert.equal(storage.has("herdgate.e2ekey"), false, "the old exportable record is gone");
    assert.ok(![...storage.values()].some((v) => v.includes("TOP-SECRET") || /"d"\s*:/.test(v)), "and no storage entry holds a private half");
    const record = idb.record("self") as { priv: { type: string; extractable: boolean; usages: string[] }; pub: string; at: string };
    assert.equal(record.priv.type, "private", "the identity lives in IndexedDB as a key object");
    assert.equal(record.priv.extractable, false, "that cannot be exported");
    assert.deepEqual([...record.priv.usages], ["deriveBits"]);
    await assert.rejects(crypto.subtle.exportKey("jwk", record.priv as unknown as Parameters<typeof crypto.subtle.exportKey>[1]), "not by this page either");
    assert.equal(storage.get("herdgate.e2epub"), record.pub, "the public point alone stays in localStorage");
    assert.match(record.pub, /^[A-Za-z0-9+/]{87}={0,2}$/, "a P-256 point, base64");

    // Reload: the same key comes back from the store — the host sees the same device fingerprint.
    const reloaded = w.launch({ storage, idb });
    await openRoom(w, reloaded);
    const second = await shakeHands(w);
    assert.equal(second.host.deviceFingerprint, first.host.deviceFingerprint, "the identity survived the reload");
    assert.equal((idb.record("self") as { at: string }).at, record.at, "and no second key was minted");
  } finally {
    await w.close();
  }
});

test("gate-identity 04: a browser without IndexedDB has no Noise identity — no handshake, no plaintext to a host that speaks E2E, and the old record goes anyway", async () => {
  const w = await world(speaksE2e);
  const storage = tabStorage(w, [["herdgate.e2ekey", OLD_EXPORTABLE_KEY]]);
  try {
    const tab = w.launch({ storage, idb: null });
    await until(() => /E2E chưa thiết lập/.test(tab.$("e2e-note").textContent), "the banner says why nothing is sent");
    await delay(200);
    assert.equal(w.toHost.filter((p) => p.op === "e2e.init").length, 0, "no handshake was started");
    assert.deepEqual(w.plaintext(), [], "and the old exportable key is not used to open the clear door");
    assert.equal(storage.has("herdgate.e2ekey"), false, "the old record is removed even here");
  } finally {
    await w.close();
  }
});
