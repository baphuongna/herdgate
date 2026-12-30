/**
 * Pairing by phone — the PWA's two sides (spec 2026-12-06-gate-device-key §3b third hello, §3d + (a)–(k); plan G2-3b).
 *
 * All of it is app.js in a bare VM, in front of a REAL loopback gate (src/cloud/gateway.ts, the G2-3a side), with a real
 * WebSocket, Node's WebCrypto as `crypto`, and a stand-in IndexedDB that structured-clones like the real one; Node plays
 * whatever the browser under test is not:
 *   - the browser proposes (the sign-in screen's "Show the code"): Node is the phone of the room that can act, with a key;
 *   - the browser is the phone (a device with `act` and a key): Node is the browser that proposes (the third hello).
 * The harness mirrors test/web-devicekey.test.ts (the DOM stand-in, the timers the test owns), plus a tap on every socket
 * the app opens — what the app SENT is asserted, signature included — and a clock that makes a 70-second wait short.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import WebSocket, { WebSocketServer } from "ws";
import { startCloud } from "../src/cloud/gateway.ts";
import { hgFuzzy } from "../src/web/fuzzy.js";
import { DeviceSock } from "./util2.ts";

type Keyish = { extractable: boolean; usages: string[] };
type SignPub = { kty: "EC"; crv: "P-256"; x: string; y: string };
type SignInKey = { privateKey: Keyish; publicKey: Keyish; pub: SignPub; kid: string; at: string };
interface DeviceKeyModule {
  newSignInKey(): Promise<SignInKey>;
  prove(privateKey: Keyish, fields: readonly string[]): Promise<string>;
  verifyProof(pub: SignPub, fields: readonly string[], sig: string): Promise<boolean>;
  openStore(indexedDB: unknown): Promise<{ get(scope: string): Promise<unknown>; put(record: unknown): Promise<void>; clear(): Promise<void>; close(): void }>;
}
type Recv = Record<string, any>;
const web = (await import(new URL("../src/web/devicekey.js", import.meta.url).href)) as DeviceKeyModule;

const ACCOUNT = "web-pair-phone-owner-token-not-for-production";
const read = (rel: string) => readFileSync(new URL(rel, new URL("..", import.meta.url)), "utf8");
const codeOnly = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const norm = (code: string): string => code.toUpperCase().replace(/-/g, "");
const canonical = (pub: SignPub) => `EC.P-256.${pub.x}.${pub.y}`;

// ---- the gate, a room with its host, devices ----

async function gate(log: (line: string) => void, cfg: Record<string, unknown> = {}) {
  const cloud = await startCloud({ accounts: [{ id: "acct", name: "owner", token: ACCOUNT }], log, ...cfg });
  const base = `http://127.0.0.1:${cloud.port}`;
  const owner = { headers: { authorization: `Bearer ${ACCOUNT}` } };
  const get = async (path: string, init: Record<string, unknown> = {}) =>
    fetch(base + path, { ...init, headers: { ...owner.headers, ...(init.headers as object | undefined) } });
  return { cloud, base, owner, get, ws: base.replace("http", "ws") + "/v1/device/ws", agentUrl: base.replace("http", "ws") + "/v1/agent/ws" };
}
type Rig = Awaited<ReturnType<typeof gate>>;

/** A value from the VM in this realm's own objects: a cross-realm object has another `Object.prototype`,
 *  which `deepEqual` rightly refuses however alike the two look. */
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const stepped = new Map<DeviceSock, Recv[]>();
/** The next message of type `t`: what arrived earlier and was stepped over, or what arrives now. Fails fast
 *  when the gate hung up — waiting forever on a closed socket is a hang, not an answer. */
async function expect(sock: DeviceSock, t: string): Promise<Recv> {
  const held = stepped.get(sock) ?? [];
  const early = held.find((m) => m.t === t);
  if (early) {
    stepped.set(sock, held.filter((m) => m !== early));
    return early;
  }
  for (;;) {
    const m = await sock.next();
    if (m.t === t) return m;
    if (m.t === "_closed") throw new Error(`socket closed while waiting for ${t}`);
    held.push(m);
    stepped.set(sock, held);
  }
}

/** A room approved by the owner, its host online over the agent socket, saying `yes` to every `act` pairing —
 *  after `answerAfter` ms when the test wants a host that takes its time. */
async function hostedRoom(r: Rig, name = "host", answerAfterMs = 0, verdict: { ok: boolean } = { ok: true }) {
  const json = { "content-type": "application/json" };
  const code = await r.get("/v1/agent/code", { method: "POST", headers: json, body: JSON.stringify({ name }) });
  assert.equal(code.status, 200);
  const { code: id } = (await code.json()) as { code: string };
  const approve = await r.get("/v1/agent/approve", { method: "POST", headers: json, body: JSON.stringify({ code: id }) });
  assert.equal(approve.status, 200, "the owner approves the room");
  const { roomId } = (await approve.json()) as { roomId: string };
  const status = await r.get(`/v1/agent/code/${id}/status`);
  const { roomToken } = (await status.json()) as { roomToken: string };
  const agent = new DeviceSock(r.agentUrl);
  await agent.send({ t: "hello", roomToken, info: { name, version: "test" } });
  assert.equal((await expect(agent, "hello")).t, "hello");
  const asked: Recv[] = [];
  void (async () => {
    for (;;) {
      const m = await agent.next(3_600_000);
      if (m.t === "_closed") return;
      if (m.t === "pair.request") {
        asked.push(m);
        if (answerAfterMs) await delay(answerAfterMs);
        await agent.send({ t: "pair.response", requestId: m.requestId, ok: verdict.ok });
      }
    }
  })();
  return { roomId, agent, asked };
}

/** A paired device, the way the owner's PWA does it: `read` at once, `act` with the host's yes. */
async function pair(r: Rig, roomId: string, name: string, scope: "read" | "act", agent?: DeviceSock): Promise<{ id: string; secret: string }> {
  const owner = new DeviceSock(r.ws);
  try {
    assert.equal((await owner.hello({ accountToken: ACCOUNT, name: "owner" })).t, "hello");
    await owner.send({ t: "pair.begin", roomId, name, scope });
    const granted = await expect(owner, "pair.granted");
    return { id: String(granted.device.id), secret: String(granted.deviceSecret) };
  } finally {
    owner.close();
  }
}

/** A phone of the room: online by its password, `act`, holding a sign-in key — the one who may approve. */
async function phoneOf(r: Rig, roomId: string, agent: DeviceSock, name = "phone", held?: SignInKey) {
  const key = held ?? (await web.newSignInKey());
  const { id, secret } = await pair(r, roomId, name, "act", agent);
  const sock = new DeviceSock(r.ws);
  assert.equal((await sock.hello({ device: id, deviceSecret: secret, name })).t, "hello");
  await sock.send({ t: "key.challenge", kid: key.kid });
  const c = await expect(sock, "key.challenge");
  await sock.send({ t: "key.add", key: { kid: key.kid, alg: "ES256", pub: key.pub }, name, challengeId: c.challengeId, sig: await web.prove(key.privateKey, ["key.add", id, key.kid, c.challengeId, c.challenge]) });
  assert.equal((await expect(sock, "key.added")).t, "key.added");
  return { id, secret, key, sock };
}

/** The phone's approval, signed the way the contract says (§3d): the offer as the phone received it, the code as typed. */
async function approve(phone: Awaited<ReturnType<typeof phoneOf>>, offer: Recv, typed: string): Promise<Recv> {
  const code = norm(typed);
  const sig = await web.prove(phone.key.privateKey, ["pair.approve", phone.id, phone.key.kid, offer.offerId, code, offer.roomId, offer.scope, offer.name, canonical(offer.pub)]);
  await phone.sock.send({ t: "pair.approve", offerId: offer.offerId, code: typed, kid: phone.key.kid, sig });
  return expect(phone.sock, "pair.result");
}

/** A browser that proposes, from Node: the third hello (challenge, proof by the proposed key), ready to `pair.propose`. */
async function browser(r: Rig, held?: SignInKey) {
  const key = held ?? (await web.newSignInKey());
  const sock = new DeviceSock(r.ws);
  await sock.send({ t: "hello", kid: key.kid, pub: key.pub });
  const c = await expect(sock, "hello.challenge");
  await sock.send({ t: "hello.prove", challengeId: c.challengeId, sig: await web.prove(key.privateKey, ["pair.propose", key.kid, c.challengeId, c.challenge]) });
  assert.equal((await expect(sock, "hello")).proposer, true);
  return { sock, key };
}
async function propose(b: Awaited<ReturnType<typeof browser>>, roomId: string, name: string, scope: "read" | "act" = "read"): Promise<Recv> {
  await b.sock.send({ t: "pair.propose", roomId, name, scope });
  const offered = await expect(b.sock, "pair.offered");
  assert.match(String(offered.code), /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
  return offered;
}

// ---- stand-in IndexedDB (structured-clones on the way in and out, async like the real one) ----
function fakeIndexedDB() {
  const rows = new Map<unknown, unknown>();
  const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  const tx = () => {
    const t = { error: null as null | Error, oncomplete: null as null | (() => void), onerror: null, onabort: null };
    const request = (run: () => unknown) => {
      const req: { result?: unknown; onsuccess?: () => void } = {};
      queueMicrotask(() => {
        req.result = clone(run());
        req.onsuccess?.();
        t.oncomplete?.();
      });
      return req;
    };
    return Object.assign(t, {
      objectStore: () => ({
        get: (key: unknown) => request(() => rows.get(key)),
        put: (value: { scope: unknown }) => request(() => rows.set(value.scope, value)),
        clear: () => request(() => rows.clear()),
      }),
    });
  };
  const db = { createObjectStore: () => void 0, transaction: tx, close: () => void 0 };
  return {
    open: () => {
      const req: { result?: unknown; error?: unknown; onupgradeneeded?: () => void; onsuccess?: () => void } = { result: db, error: null };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
    record: (scope: unknown) => clone(rows.get(scope)),
  };
}
async function seed(idb: unknown, scope: string, key: SignInKey) {
  const store = await web.openStore(idb);
  await store.put({ scope, current: key.kid, keys: { [key.kid]: key } });
  store.close();
}

// ---- the DOM stand-in and the VM harness (the shape of test/web-devicekey.test.ts) ----
class Element {
  hidden = true;
  open = false;
  value = "";
  disabled = false;
  className = "";
  textContent = "";
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  children: Element[] = [];
  parents: Element[] = [];
  nodes = new Map<string, Element>();
  classes = new Set<string>();
  handlers = new Map<string, Array<(event?: any) => void>>();
  constructor(...classes: string[]) {
    this.classes = new Set(classes);
  }
  get content() {
    return this;
  }
  get classList() {
    return {
      add: (...cs: string[]) => cs.forEach((c) => this.classes.add(c)),
      remove: (...cs: string[]) => cs.forEach((c) => this.classes.delete(c)),
      contains: (c: string) => this.classes.has(c),
    };
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  removeAttribute(k: string) {
    delete this.attrs[k];
  }
  getAttribute(k: string) {
    return this.attrs[k] ?? null;
  }
  appendChild(child: Element) {
    this.children.push(child);
    child.parents.push(this);
    return child;
  }
  append(...nodes: Element[]) {
    nodes.forEach((n) => this.appendChild(n));
  }
  replaceChildren(...nodes: Element[]) {
    this.children.forEach((c) => (c.parents = []));
    this.children = [];
    nodes.forEach((n) => this.appendChild(n));
  }
  remove() {
    this.parents.forEach((p) => (p.children = p.children.filter((c) => c !== this)));
    this.parents = [];
  }
  cloneNode() {
    return new Element(...this.classes);
  }
  find(check: (node: Element) => boolean): Element | undefined {
    if (check(this)) return this;
    for (const node of this.children) {
      const hit = node.find(check);
      if (hit) return hit;
    }
    return undefined;
  }
  closest() {
    return this;
  }
  querySelector(selector: string): Element {
    if (!this.nodes.has(selector)) this.nodes.set(selector, new Element());
    return this.nodes.get(selector)!;
  }
  querySelectorAll(): Element[] {
    return [];
  }
  addEventListener(type: string, fn: (event?: any) => void) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]);
  }
  removeEventListener() {}
  click() {
    (this.handlers.get("click") ?? []).forEach((fn) => fn());
  }
  focus() {}
  select() {}
  close() {
    this.open = false;
  }
}
function storageOf(entries: Record<string, string>) {
  const rows = new Map(Object.entries(entries));
  return {
    rows,
    getItem: (k: string) => rows.get(k) ?? null,
    setItem: (k: string, v: string) => void rows.set(k, String(v)),
    removeItem: (k: string) => void rows.delete(k),
  };
}
type Pair = { id: string; secret: string; scope: string; kid?: string };
const pairsOf = (storage: ReturnType<typeof storageOf>) => JSON.parse(storage.getItem("herdgate.roomPairs") ?? "[]") as [string, Pair][];

async function until(what: () => boolean | Promise<boolean>, because: string, ms = 10_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await what()) return;
    await delay(20);
  }
  assert.fail(`timed out waiting for ${because}`);
}

/** app.js in a fresh context. `fastClock` divides every wait of a minute or more by a thousand — the pairing timeout —
 *  so a test can watch it fire; nothing else the app waits that long for matters here. `wire` taps each socket's sends. */
function launch(o: {
  base: string;
  storage: ReturnType<typeof storageOf>;
  sockets: WebSocket[];
  hash?: string;
  idb?: unknown;
  crypto?: boolean;
  fastClock?: boolean;
  /** The address the gate sees for this browser (a gate with `trustedProxy` reads it): the abuse ceilings key on it. */
  clientIp?: string;
  /** A stand-in for every socket the app opens (`WebSocket` in the sandbox): a gate of the test's own script. */
  socket?: unknown;
  sent: Recv[];
  toasts: string[];
}) {
  const doc = new Element();
  const body = new Element();
  const $ = (id: string) => doc.querySelector(id);
  const anchor: Record<string, any> = {};
  const source = read("src/web/app.js").replace(/^import .*$/gm, "");
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;
  const setTimer = (fn: () => void, ms?: number) => {
    if (stopped) return 0;
    const wait = o.fastClock && (ms ?? 0) >= 60_000 ? Math.max(1, Math.round(ms! / 1000)) : ms;
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, wait);
    timers.add(t);
    return t;
  };
  const clearTimer = (t: ReturnType<typeof setTimeout>) => {
    timers.delete(t);
    clearTimeout(t);
  };
  const sandbox: Record<string, unknown> = {
    hgFuzzy,
    __herdgateWebTest: anchor,
    document: Object.assign(doc, { body, getElementById: $, createElement: () => new Element() }),
    Element,
    navigator: { userAgent: "test" },
    location: { origin: o.base, hash: o.hash ?? "" },
    localStorage: o.storage,
    WebSocket: (o.socket as unknown as typeof WebSocket) ?? class extends WebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        // A browser sends no such header; a gate behind an edge sees the person's address — stand in for it.
        if (o.clientIp) super(url, { headers: { "X-Client-Ip": o.clientIp } });
        else super(url, protocols);
        o.sockets.push(this);
        const send = this.send.bind(this);
        this.send = (data: any) => {
          o.sent.push(JSON.parse(String(data)));
          return send(data);
        };
      }
    },
    generateKeyPair: async () => ({ jwk: {}, pub: new Uint8Array() }),
    DeviceChannel: class {
      ready() {
        return false;
      }
      async begin() {
        return { e: "mock" };
      }
    },
    needsRekey: () => false,
    fetch,
    btoa,
    atob,
    setTimeout: setTimer,
    clearTimeout: clearTimer,
    URL,
    newSignInKey: web.newSignInKey,
    openStore: web.openStore,
    prove: web.prove,
  };
  if (o.crypto !== false) sandbox.crypto = webcrypto;
  if (o.idb) sandbox.indexedDB = o.idb;
  // Toasts land on the body: what the person would read at the bottom of the screen.
  body.append = (el: Element) => {
    o.toasts.push(el.textContent);
  };
  runInNewContext(source, sandbox);
  return {
    $,
    anchor,
    doc,
    sandbox,
    /** No more reconnects, no timers, sockets closed — safe to close the gate after this. */
    stop: () => {
      stopped = true;
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      closeAll(o.sockets);
      o.sockets.length = 0;
    },
  };
}
function closeAll(sockets: WebSocket[]) {
  sockets.forEach((s) => {
    try {
      s.close();
    } catch {
      /* already gone */
    }
  });
}
const online = (ui: ReturnType<typeof launch>) => ui.$("status").textContent === "online";
const key = (ui: ReturnType<typeof launch>) => ui.anchor.key;

// ---------------------------------------------------------------------------------------------
// the browser proposes
// ---------------------------------------------------------------------------------------------

test("(a) no token, no pairing, a #room= deep link: \"Show the code\" makes the key at that moment and shows the code; a phone that can act approves without ever seeing it; the browser lands in the room by password, with the key", async (t) => {
  const logs: string[] = [];
  const r = await gate((l) => logs.push(l));
  const { roomId, agent } = await hostedRoom(r);
  const phone = await phoneOf(r, roomId, agent);
  const idb = fakeIndexedDB();
  const storage = storageOf({});
  const sockets: WebSocket[] = [];
  const sent: Recv[] = [];
  const toasts: string[] = [];
  const ui = launch({ base: r.base, storage, sockets, idb, hash: `#room=${roomId}`, sent, toasts });
  t.after(() => {
    ui.stop();
    phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  assert.equal(key(ui).phoneSnap().room, roomId, "the deep link fills the room box");
  assert.equal(key(ui).phoneSnap().name, "browser");
  assert.equal(idb.record(r.base), undefined, "no key in the store before the click");
  assert.equal(ui.$("signin").hidden, false, "the sign-in screen is up");
  assert.equal(ui.$("phonepair-code").hidden, true, "no code yet");

  const outcome = key(ui).phonePair({ roomId, name: "Laptop", scope: "read" });
  await until(() => key(ui).phoneSnap().codeHidden === false, "the code on the sign-in screen");
  const snap = key(ui).phoneSnap();
  assert.match(snap.code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/, "eight characters, a hyphen in the middle, big");
  assert.match(snap.left, /^Code valid for [45]:\d\d min$/, snap.left);
  assert.equal(snap.waitHidden, true, "a phone is online: no waiting line");
  assert.equal(snap.busy, true);
  assert.equal(snap.button.disabled, true);
  const made = idb.record(r.base) as { current: string; keys: Record<string, SignInKey> } | undefined;
  assert.equal(Object.keys(made?.keys ?? {}).length, 1, "the key was made on the click, not before");
  assert.equal(made!.current, Object.keys(made!.keys)[0]);

  // The wire: the third hello by that key, a proof by it, then the proposal — nothing else on that socket.
  const onProposal = sent.slice();
  assert.deepEqual(onProposal.map((m) => m.t), ["hello", "hello.prove", "pair.propose"], JSON.stringify(onProposal.map((m) => m.t)));
  assert.deepEqual(Object.keys(onProposal[0]).sort(), ["kid", "pub", "t", "v"], "the third hello carries a key, not a device, secret or token");
  assert.deepEqual(Object.keys(onProposal[0].pub).sort(), ["crv", "kty", "x", "y"]);
  assert.equal(onProposal[0].kid, made!.current);
  assert.deepEqual([onProposal[2].roomId, onProposal[2].name, onProposal[2].scope], [roomId, "Laptop", "read"]);
  // hello.prove signs the challenge it was given (the gate let the proposal through, which is the proof of that).
  assert.equal(sent.some((m) => /code/i.test(JSON.stringify(m)) && m.t !== "hello.prove"), false, "the code leaves this browser on no socket");

  // The phone hears the offer: who, which room, what rights, the browser's key — and NOT the code.
  const offer = await expect(phone.sock, "pair.offer");
  assert.equal(offer.name, "Laptop");
  assert.equal(offer.roomId, roomId);
  assert.equal(offer.roomName, "host");
  assert.equal(offer.scope, "read");
  assert.ok(!("code" in offer), "the phone is not told the code");
  assert.deepEqual(Object.keys(offer.pub).sort(), ["crv", "kty", "x", "y"]);
  assert.equal(offer.kid, made!.current);

  // Approved with the code read off the browser's screen (typed lower-case, with the hyphen, as a person might).
  const result = await approve(phone, offer, snap.code.toLowerCase());
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(plain(await outcome), { granted: true, error: null });
  await until(() => online(ui), "the room socket, in by password");
  const [savedRoom, saved] = pairsOf(storage)[0]!;
  assert.equal(savedRoom, roomId);
  assert.deepEqual(saved, { id: result.deviceId, secret: saved.secret, scope: "read", kid: made!.current }, "password + key, the key it proposed with");
  assert.equal(typeof saved.secret, "string");
  const done = key(ui).phoneSnap();
  assert.equal(done.paired, true);
  assert.equal(done.busy, false);
  assert.equal(done.signinHidden, true, "the sign-in screen is gone");
  assert.equal(done.roomHidden, false, "the room is up");
  assert.equal(done.codeHidden, true, "the code is gone with it");
  assert.equal(done.errorHidden, true);
  assert.ok(logs.some((l) => l.startsWith(`pair offer po_`) && l.includes(`room ${roomId} (Laptop, read, key ${made!.current})`)), logs.join("\n"));
  assert.ok(logs.some((l) => l.includes(`approved by device ${phone.id}`)), logs.join("\n"));
  assert.ok(!logs.some((l) => l.includes(norm(snap.code))), "the code is never logged");
  assert.ok(!JSON.stringify(storage.rows).includes(norm(snap.code)), "nor stored");

  // The device holds the key: a hello by it alone gets in.
  const byKey = new DeviceSock(r.ws);
  t.after(() => byKey.close());
  await byKey.send({ t: "hello", device: saved.id, kid: saved.kid });
  const c = await expect(byKey, "hello.challenge");
  await byKey.send({ t: "hello.prove", challengeId: c.challengeId, sig: await web.prove(made!.keys[made!.current]!.privateKey, ["device.hello", saved.id, saved.kid, c.challengeId, c.challenge]) });
    assert.equal((await expect(byKey, "hello")).device.id, saved.id);
});

test("(b) a phone says no: the reason is on the sign-in screen, nothing is saved, no room opens; \"Try again\" works", async (t) => {
  const r = await gate(() => void 0);
  const { roomId, agent } = await hostedRoom(r);
  const phone = await phoneOf(r, roomId, agent);
  const idb = fakeIndexedDB();
  const storage = storageOf({});
  const sockets: WebSocket[] = [];
  const sent: Recv[] = [];
  const ui = launch({ base: r.base, storage, sockets, idb, sent, toasts: [] });
  t.after(() => {
    ui.stop();
    phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  const first = key(ui).phonePair({ roomId, name: "Laptop", scope: "read" });
  const offer = await expect(phone.sock, "pair.offer");
  await phone.sock.send({ t: "pair.deny", offerId: offer.offerId });
  assert.deepEqual(plain(await first), { granted: false, error: "Pairing refused — denied on the phone." });
  const snap = key(ui).phoneSnap();
  assert.equal(snap.errorHidden, false);
  assert.match(snap.error, /denied on the phone/);
  assert.equal(snap.paired, false);
  assert.equal(snap.roomHidden, true, "no room opened");
  assert.equal(snap.signinHidden, false, "still on the sign-in screen");
  assert.equal(snap.codeHidden, true, "the code is gone");
  assert.deepEqual(pairsOf(storage), [], "nothing saved");
  assert.equal(snap.button.disabled, false);
  assert.equal(snap.button.text, "Try again");
  await delay(100);
  assert.equal(sockets.filter((s) => s.readyState === WebSocket.OPEN).length, 0, "the proposal socket is closed");

  // The same button, again: a fresh proposal goes through.
  const again = key(ui).phonePair({ roomId, name: "Laptop", scope: "read" });
  await until(() => key(ui).phoneSnap().codeHidden === false, "a new code");
  const offer2 = await expect(phone.sock, "pair.offer");
  assert.notEqual(offer2.offerId, offer.offerId);
  assert.equal((await approve(phone, offer2, key(ui).phoneSnap().code)).ok, true);
  assert.deepEqual(plain(await again), { granted: true, error: null });
  await until(() => online(ui), "in");
  assert.equal(pairsOf(storage).length, 1);
});

test("(c) no phone online: the screen says so (`approvers: 0`); a phone of the room that comes online later still hears the offer and lets the browser in", async (t) => {
  const logs: string[] = [];
  const r = await gate(() => void 0);
  const { roomId, agent } = await hostedRoom(r);
  const idb = fakeIndexedDB();
  const storage = storageOf({});
  const sockets: WebSocket[] = [];
  const ui = launch({ base: r.base, storage, sockets, idb, sent: [], toasts: [] });
  t.after(() => {
    ui.stop();
    agent.close();
    return r.cloud.close();
  });
  const outcome = key(ui).phonePair({ roomId, name: "Tablet", scope: "read" });
  await until(() => key(ui).phoneSnap().waitHidden === false, "the waiting line");
  const snap = key(ui).phoneSnap();
  assert.equal(snap.wait, "No phone of this room is online yet — open the app on one.");
  assert.match(snap.code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/, "the code is shown all the same");
  // The phone comes online after the proposal: the gate shows it the open offer on connect (G2-3a (c)).
  const late = await phoneOf(r, roomId, agent, "late phone");
  t.after(() => late.sock.close());
  
  const offer = await expect(late.sock, "pair.offer");
  assert.equal(offer.name, "Tablet");
  assert.equal((await approve(late, offer, snap.code)).ok, true);
  assert.deepEqual(plain(await outcome), { granted: true, error: null });
  await until(() => online(ui), "in");
  assert.equal(pairsOf(storage)[0]![1].id.length > 0, true);
});

test("(d) a room that is not there, a key that proposed too often: said on the sign-in screen, the button offers to try again, and the next fair try goes through", async (t) => {
  const logs: string[] = [];
  // Behind an edge the gate keys its ceilings on the address the edge names — the browser's, stood in for here.
  const r = await gate((l) => logs.push(l), { trustedProxy: true, realIpHeader: "X-Client-Ip", pairOfferTtlMs: 1500 }); // a short-lived code: a wrong outcome shows in seconds, not after five minutes
  const { roomId, agent } = await hostedRoom(r);
  const phone = await phoneOf(r, roomId, agent);
  const idb = fakeIndexedDB();
  const storage = storageOf({});
  const sockets: WebSocket[] = [];
  const ui = launch({ base: r.base, storage, sockets, idb, sent: [], toasts: [], clientIp: "203.0.113.9" });
  t.after(() => {
    ui.stop();
    phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  // Not a room of this gate.
  assert.deepEqual(plain(await key(ui).phonePair({ roomId: "r_nosuchroom", name: "Laptop", scope: "read" })), { granted: false, error: "That room is not on this gate — check the link." });
  let snap = key(ui).phoneSnap();
  assert.equal(snap.errorHidden, false);
  assert.equal(snap.button.text, "Try again");
  assert.equal(snap.button.disabled, false);
  assert.equal(snap.codeHidden, true);
  // Busy by its own doing: this browser's one key makes its five proposals of the ten-minute window (G2-3a (g)), each
  // turned down by the phone; the sixth is `busy` before any offer exists.
  for (let i = 0; i < 5; i++) {
    const attempt = key(ui).phonePair({ roomId, name: "Laptop", scope: "read" });
    const offer = await expect(phone.sock, "pair.offer");
    await phone.sock.send({ t: "pair.deny", offerId: offer.offerId });
    assert.deepEqual(plain(await attempt), { granted: false, error: "Pairing refused — denied on the phone." }, `proposal ${i + 1}`);
    assert.ok(logs.some((l) => l.includes(`room ${roomId} (Laptop, read, key `) && l.endsWith(" by 203.0.113.9")), `proposal ${i + 1} logged under the browser's address: ${logs.join("\n")}`);
  }
  assert.deepEqual(plain(await key(ui).phonePair({ roomId, name: "Laptop", scope: "read" })), { granted: false, error: "The gate is busy right now — try again in a minute." });
  snap = key(ui).phoneSnap();
  assert.equal(snap.button.text, "Try again");
  assert.equal(snap.busy, false);
  assert.equal(snap.codeHidden, true, "no code for a refused proposal");
  assert.equal((await phone.sock.next(300).catch(() => ({ t: "nothing" }))).t, "nothing", "the phone hears no sixth offer");
  await delay(100);
  assert.equal(sockets.filter((s) => s.readyState === WebSocket.OPEN).length, 0, "no socket left open after a refusal");
});

test("(d') a name the gate would refuse — 80 characters, or one carrying invisible format characters — is cleaned and cut before the wire: the phone sees what the gate takes, the pairing goes through", async (t) => {
  const logs: string[] = [];
  const r = await gate((l) => logs.push(l));
  const { roomId, agent } = await hostedRoom(r);
  const phone = await phoneOf(r, roomId, agent);
  const idb = fakeIndexedDB();
  const sockets: WebSocket[] = [];
  const sent: Recv[] = [];
  const ui = launch({ base: r.base, storage: storageOf({}), sockets, idb, sent, toasts: [] });
  t.after(() => {
    ui.stop();
    phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  // The gate's `cleanName`: 64 characters at most, no control or format character (a soft hyphen and a zero-width
  // space come along with text copied off a web page; a cut through an emoji leaves half of one, which is control to the gate).
  for (const [typed, taken] of [[`  ${"L".repeat(80)}  `, "L".repeat(64)], ["Lap\u00ADtop\u200B", "Laptop"], [`${"L".repeat(63)}\u{1F600}`, "L".repeat(63)]] as const) {
    const before = sent.length;
    const outcome = key(ui).phonePair({ roomId, name: typed, scope: "read" });
    await until(() => sent.slice(before).some((m) => m.t === "pair.propose"), `the proposal (${JSON.stringify(typed)})`);
    assert.equal(sent.slice(before).find((m) => m.t === "pair.propose")?.name, taken, JSON.stringify(typed));
    const offer = await expect(phone.sock, "pair.offer");
    assert.equal(offer.name, taken);
    assert.equal((await approve(phone, offer, key(ui).phoneSnap().code)).ok, true, JSON.stringify(typed));
    assert.deepEqual(plain(await outcome), { granted: true, error: null }, JSON.stringify(typed));
    assert.ok(logs.some((l) => l.includes(`room ${roomId} (${taken}, read, key `)), logs.join("\n"));
  }
  assert.equal(Object.keys((idb.record(r.base) as { keys: Record<string, unknown> }).keys).length, 1, "the key this browser already holds proposes again: no second key");
});

test("(d'') the browser asks to act: the host is asked only once a phone approves, the wait is the host's, the device made can act; a host that says no is said on the screen", async (t) => {
  const r = await gate(() => void 0);
  const verdict = { ok: true };
  const { roomId, agent, asked } = await hostedRoom(r, "host", 150, verdict);
  const phone = await phoneOf(r, roomId, agent);
  const idb = fakeIndexedDB();
  const sockets: WebSocket[] = [];
  const sent: Recv[] = [];
  const storage = storageOf({});
  const ui = launch({ base: r.base, storage, sockets, idb, sent, toasts: [] });
  t.after(() => {
    ui.stop();
    phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  // The host says yes. (`asked` already holds the phone's own `act` pairing.)
  const outcome = key(ui).phonePair({ roomId, name: "Laptop", scope: "act" });
  await until(() => key(ui).phoneSnap().codeHidden === false, "the code");
  assert.equal(sent.find((m) => m.t === "pair.propose")?.scope, "act", "the scope asked for, on the wire");
  const offer = await expect(phone.sock, "pair.offer");
  assert.equal(offer.scope, "act");
  const askedBefore = asked.length;
  assert.ok(askedBefore >= 1, "the phone's own pairing went past the host");
  const result = await approve(phone, offer, key(ui).phoneSnap().code);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(asked.slice(askedBefore).map((m) => [m.device?.name, m.scope]), [["Laptop", "act"]], "the host is asked once a phone approves, for this name and this scope");
  assert.deepEqual(plain(await outcome), { granted: true, error: null });
  const [savedRoom, saved] = pairsOf(storage)[0]!;
  assert.equal(savedRoom, roomId);
  assert.equal(saved.scope, "act");
  assert.equal(saved.id, result.deviceId);
  assert.equal(saved.kid, (idb.record(r.base) as { current: string }).current);
  // The host says no.
  verdict.ok = false;
  const outcome2 = key(ui).phonePair({ roomId, name: "Tablet", scope: "act" });
  await until(() => key(ui).phoneSnap().codeHidden === false, "the second code");
  const offer2 = await expect(phone.sock, "pair.offer");
  const askedBefore2 = asked.length;
  assert.equal((await approve(phone, offer2, key(ui).phoneSnap().code)).ok, false);
  assert.deepEqual(asked.slice(askedBefore2).map((m) => [m.device?.name, m.scope]), [["Tablet", "act"]], "asked again, for the second browser");
  assert.deepEqual(plain(await outcome2), { granted: false, error: "Pairing refused — denied on the host." });
  assert.equal(key(ui).phoneSnap().button.text, "Try again");
  assert.equal(pairsOf(storage).length, 1, "no second device saved");
});

test("(e) a gate that never answers: after the pairing timeout the screen says so and the button offers to try again", async (t) => {
  // A socket that accepts and says nothing — the gate is there and is not.
  const silent = new WebSocketServer({ port: 0 });
  await new Promise<void>((done) => silent.on("listening", done));
  const base = `http://127.0.0.1:${(silent.address() as { port: number }).port}`;
  const idb = fakeIndexedDB();
  const storage = storageOf({});
  const sockets: WebSocket[] = [];
  const ui = launch({ base, storage, sockets, idb, sent: [], toasts: [], fastClock: true });
  t.after(async () => {
    ui.stop();
    await new Promise<void>((done) => silent.close(() => done()));
  });
  const started = Date.now();
  assert.deepEqual(plain(await key(ui).phonePair({ roomId: "r_abcdef", name: "Laptop", scope: "read" })), { granted: false, error: "Pairing timed out" });
  assert.ok(Date.now() - started < 5_000, "a 70-second wait, on a fast clock");
  const snap = key(ui).phoneSnap();
  assert.equal(snap.errorHidden, false);
  assert.equal(snap.error, "Pairing timed out");
  assert.equal(snap.busy, false);
  assert.equal(snap.button.text, "Try again");
  assert.equal(snap.button.disabled, false);
  assert.equal(snap.codeHidden, true);
  await delay(100);
  assert.equal(sockets.filter((s) => s.readyState === WebSocket.OPEN).length, 0, "the proposal socket is closed");
});

test("(e') the code's life is the gate's, not the handshake's clock: an offer nobody answers outlives the 70-second cap, and ends when the gate says it expired", async (t) => {
  const r = await gate(() => void 0, { pairOfferTtlMs: 1500 });
  const { roomId, agent } = await hostedRoom(r); // no phone of the room: nobody can answer
  const idb = fakeIndexedDB();
  const sockets: WebSocket[] = [];
  const ui = launch({ base: r.base, storage: storageOf({}), sockets, idb, sent: [], toasts: [], fastClock: true });
  t.after(() => {
    ui.stop();
    agent.close();
    return r.cloud.close();
  });
  const started = Date.now();
  const outcome = key(ui).phonePair({ roomId, name: "Laptop", scope: "read" });
  await until(() => key(ui).phoneSnap().codeHidden === false, "the code");
  assert.match(key(ui).phoneSnap().wait, /No phone of this room is online yet/);
  await delay(400); // the 70-second cap, on a fast clock, is long gone
  assert.equal(key(ui).phoneSnap().busy, true, "the code is still up: the cap covers the handshake, not the offer");
  assert.match(key(ui).phoneSnap().left, /^Code valid for 0:0\d min$/, "the countdown follows the gate's expiry, minute and second");
  assert.deepEqual(plain(await outcome), { granted: false, error: "Pairing refused — offer expired." });
  assert.ok(Date.now() - started >= 1_400, "ended by the gate's own expiry (1.5 s), not before");
  assert.equal(key(ui).phoneSnap().button.text, "Try again");
  assert.equal(key(ui).phoneSnap().codeHidden, true);
});

test("(e'') approved in the last seconds for the right to act, a host that takes its time: past the code's life the screen waits for the answer instead of giving up, and the device is made", async (t) => {
  const r = await gate(() => void 0, { pairOfferTtlMs: 1200 });
  const { roomId, agent } = await hostedRoom(r, "host", 1000); // the host answers a second after it is asked
  const phone = await phoneOf(r, roomId, agent);
  const idb = fakeIndexedDB();
  const storage = storageOf({});
  const sockets: WebSocket[] = [];
  const ui = launch({ base: r.base, storage, sockets, idb, sent: [], toasts: [] });
  t.after(() => {
    ui.stop();
    phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  const outcome = key(ui).phonePair({ roomId, name: "Late", scope: "act" });
  await until(() => key(ui).phoneSnap().codeHidden === false, "the code");
  const offer = await expect(phone.sock, "pair.offer");
  await delay(700); // approved with half a second left on the code
  // The phone hears the outcome only with the host's answer, a second on: not awaited before the screen is looked at.
  const answer = approve(phone, offer, key(ui).phoneSnap().code);
  await until(() => key(ui).phoneSnap().left.startsWith("Code expired"), "past the code's life, still waiting");
  assert.equal(key(ui).phoneSnap().busy, true, "not given up");
  assert.equal((await answer).ok, true);
  assert.deepEqual(plain(await outcome), { granted: true, error: null });
  assert.equal(pairsOf(storage)[0]![1].scope, "act");
});

// ---------------------------------------------------------------------------------------------
// the browser is the phone
// ---------------------------------------------------------------------------------------------

/** The app as a phone of the room: `act`, online by password, the key attached (`kid` on the pairing, in the store). */
async function phoneApp(r: Rig, roomId: string, agent: DeviceSock, o: { withKey?: boolean } = {}) {
  const phone = await phoneOf(r, roomId, agent, "phone");
  const idb = fakeIndexedDB();
  const storage = storageOf({});
  const pair: Pair = { id: phone.id, secret: phone.secret, scope: "act" };
  if (o.withKey !== false) {
    pair.kid = phone.key.kid;
    await seed(idb, r.base, phone.key);
  }
  storage.setItem("herdgate.roomPairs", JSON.stringify([[roomId, pair]]));
  const sockets: WebSocket[] = [];
  const sent: Recv[] = [];
  const toasts: string[] = [];
  const ui = launch({ base: r.base, storage, sockets, idb, hash: `#room=${roomId}`, sent, toasts });
  await until(() => online(ui) && key(ui).snap().authed, "the phone online as the device");
  return { ui, phone, storage, sent, toasts, sockets };
}

test("(f) the phone: the dialog names the device, the room and the rights; a wrong code is signed and sent, refused, and the dialog stays; the right code pairs the browser; Deny turns it down", async (t) => {
  const logs: string[] = [];
  const r = await gate((l) => logs.push(l));
  const { roomId, agent } = await hostedRoom(r);
  const app = await phoneApp(r, roomId, agent);
  t.after(() => {
    app.ui.stop();
    app.phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  // A browser proposes.
    const b = await browser(r);
    t.after(() => b.sock.close());
    const offered = await propose(b, roomId, "Firefox trên laptop", "read");
    await until(() => key(app.ui).offerSnap().open, "the dialog");
    let snap = key(app.ui).offerSnap();
    assert.equal(snap.name, "Firefox trên laptop");
    assert.equal(snap.room, "host");
    assert.equal(snap.scope, "read");
    assert.equal(snap.code, "");
    assert.equal(snap.noKey, false);
    assert.equal(snap.approveHidden, false, "this phone holds a key: Approve is there");
    assert.equal(snap.approveDisabled, false);
    assert.equal(snap.offerId, offered.offerId);

    // Too short: said, nothing sent.
    await key(app.ui).offerType("abc");
    await key(app.ui).offerApprove();
    assert.equal(app.sent.filter((m) => m.t === "pair.approve").length, 0, "a short code is not signed");
    assert.match(key(app.ui).offerSnap().error, /8 characters/);

    // A wrong code — typed in lower case with a hyphen, upper-cased and stripped on the way out.
    await key(app.ui).offerType("zzzz-zzzz");
    assert.equal(key(app.ui).offerSnap().code, "ZZZZ-ZZZZ", "the box formats what is typed");
    const before = app.sent.length;
    await key(app.ui).offerApprove();
    const [approval] = app.sent.slice(before);
    assert.deepEqual(Object.keys(approval).sort(), ["code", "kid", "offerId", "sig", "t", "v"], "five fields and the envelope");
    assert.equal(approval.offerId, offered.offerId);
    assert.equal(approval.code, "ZZZZZZZZ", "normalised on the wire");
    assert.equal(approval.kid, app.phone.key.kid, "the key attached to THIS device");
    // The signature is the contract's record, by this device's key, over the offer AS RECEIVED (its pub included).
    assert.equal(await web.verifyProof(app.phone.key.pub, ["pair.approve", app.phone.id, app.phone.key.kid, offered.offerId, "ZZZZZZZZ", roomId, "read", "Firefox trên laptop", canonical(b.key.pub)], approval.sig), true);
    await until(() => key(app.ui).offerSnap().error !== "", "the gate's refusal");
    snap = key(app.ui).offerSnap();
    assert.match(snap.error, /not the code/);
    assert.equal(snap.open, true, "the dialog stays for another try");
    assert.equal(snap.approveDisabled, false);
    assert.equal(app.toasts.length, 0, "no toast for a mistyped code");
    // A wrong code is no strike: the gate's count for this address is untouched.
    assert.ok(!logs.some((l) => l.includes("refused device 127.0.0.1 bad proof")), logs.join("\n"));

    // The right code, as a person types it: lower case, the hyphen in the middle.
    await key(app.ui).offerType(`${offered.code.toLowerCase().slice(0, 4)}-${offered.code.toLowerCase().slice(4)}`);
    await key(app.ui).offerApprove();
    const granted = await expect(b.sock, "pair.granted");
    assert.equal(granted.device.roomId, roomId);
    assert.equal(granted.device.scope, "read");
    assert.equal(granted.key.kid, b.key.kid, "password and key");
    await until(() => app.toasts.some((s) => s === "“Firefox trên laptop” paired"), "the toast");
    assert.equal(key(app.ui).offerSnap().open, false, "the dialog is gone");
    assert.ok(logs.some((l) => l.includes(`approved by device ${app.phone.id}`)), logs.join("\n"));

    // Deny: the browser is told, nothing is created.
    const b2 = await browser(r);
    t.after(() => b2.sock.close());
    const offered2 = await propose(b2, roomId, "One more", "read");
    await until(() => key(app.ui).offerSnap().offerId === offered2.offerId, "the dialog for the second request");
    await key(app.ui).offerDeny();
    assert.deepEqual(app.sent.filter((m) => m.t === "pair.deny").map((m) => m.offerId), [offered2.offerId]);
    const denied = await expect(b2.sock, "pair.denied");
    assert.equal(denied.reason, "denied on the phone");
    assert.equal(key(app.ui).offerSnap().open, false);
    assert.equal(app.toasts.filter((s) => s.includes("paired")).length, 1, "no toast for a denial");
});

test("(f') two requests at once: one dialog at a time, the second takes the stage when the first is answered", async (t) => {
  const r = await gate(() => void 0);
  const { roomId, agent } = await hostedRoom(r);
  const app = await phoneApp(r, roomId, agent);
  const browsers = [await browser(r), await browser(r)];
  t.after(() => {
    app.ui.stop();
    browsers.forEach((b) => b.sock.close());
    app.phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  const o1 = await propose(browsers[0]!, roomId, "First", "read");
  const o2 = await propose(browsers[1]!, roomId, "Second", "read");
  await until(() => key(app.ui).offerSnap().open, "the first dialog");
  let snap = key(app.ui).offerSnap();
  assert.equal(snap.name, "First");
  assert.equal(snap.offerId, o1.offerId);
  assert.equal(snap.queued, 1, "the second waits");
  await key(app.ui).offerType(o1.code);
  await key(app.ui).offerApprove();
  assert.equal((await expect(browsers[0]!.sock, "pair.granted")).device.name, "First");
  await until(() => key(app.ui).offerSnap().offerId === o2.offerId, "the second dialog");
  snap = key(app.ui).offerSnap();
  assert.equal(snap.name, "Second");
  assert.equal(snap.code, "", "the box starts empty");
  assert.equal(snap.queued, 0);
  await key(app.ui).offerType(o2.code);
  await key(app.ui).offerApprove();
  assert.equal((await expect(browsers[1]!.sock, "pair.granted")).device.name, "Second");
});

test("(f'') Escape on the dialog is a no, not a maybe-later: the request is answered at once, the browser is told, nothing is left open", async (t) => {
  const r = await gate(() => void 0);
  const { roomId, agent } = await hostedRoom(r);
  const app = await phoneApp(r, roomId, agent);
  t.after(() => {
    app.ui.stop();
    app.phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  const b = await browser(r);
  t.after(() => b.sock.close());
  const offered = await propose(b, roomId, "Escapee", "read");
  await until(() => key(app.ui).offerSnap().open, "the dialog");
  // A verdict that is not this dialog's (another offer's id — only a confused gate would send one) changes nothing.
  const room = app.sockets.find((s) => s.readyState === WebSocket.OPEN)!;
  room.emit("message", JSON.stringify({ v: 1, t: "pair.result", offerId: "po_someother", ok: true, deviceId: "d_x" }));
  room.emit("message", JSON.stringify({ v: 1, t: "pair.refused", offerId: "po_someother", reason: "code mismatch" }));
  await delay(100);
  assert.equal(key(app.ui).offerSnap().open, true, "the dialog stays");
  assert.equal(key(app.ui).offerSnap().error, "", "nothing is said");
  assert.equal(app.toasts.length, 0, "no toast");
  const cancel = app.ui.$("offer").handlers.get("cancel") ?? [];
  assert.equal(cancel.length, 1, "the dialog listens for cancel (Escape, a tap on the backdrop)");
  let prevented = false;
  cancel[0]!({ preventDefault: () => {
    prevented = true;
  } });
  assert.equal(prevented, true, "the browser's own close is stopped: an answer goes to the gate first");
  assert.deepEqual(app.sent.filter((m) => m.t === "pair.deny").map((m) => m.offerId), [offered.offerId]);
  assert.equal((await expect(b.sock, "pair.denied")).reason, "denied on the phone");
  assert.equal(key(app.ui).offerSnap().open, false);
  assert.equal(app.toasts.filter((s) => s.includes("paired")).length, 0, "no toast for a denial");
});

test("(g) a phone with no sign-in key attached: the dialog says so, has no Approve, signs nothing — and can still deny", async (t) => {
  const r = await gate(() => void 0);
  const { roomId, agent } = await hostedRoom(r);
  const app = await phoneApp(r, roomId, agent, { withKey: false });
  t.after(() => {
    app.ui.stop();
    app.phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  assert.equal(key(app.ui).snap().keys, null, "no key in this browser's store");
  const b = await browser(r);
  t.after(() => b.sock.close());
  const offered = await propose(b, roomId, "Stranger", "read");
  await until(() => key(app.ui).offerSnap().open, "the dialog");
  const snap = key(app.ui).offerSnap();
  assert.equal(snap.noKey, true, "the dialog says this phone has no sign-in key yet");
  assert.equal(snap.approveHidden, true, "nothing to sign with, so no Approve");
  assert.equal(snap.denyDisabled, false);
  await key(app.ui).offerType(offered.code);
  await key(app.ui).offerApprove();
  await delay(100);
  assert.equal(app.sent.filter((m) => m.t === "pair.approve" || m.t === "pair.deny").length, 0, "Approve sends nothing without a key");
  assert.equal(key(app.ui).offerSnap().error, "", "and says nothing about approving — there is nothing to sign with");
  assert.equal(key(app.ui).offerSnap().open, true, "and the dialog stays, saying why");
  await key(app.ui).offerDeny();
  assert.equal((await expect(b.sock, "pair.denied")).reason, "denied on the phone");
  assert.equal(key(app.ui).offerSnap().open, false);
});

test("(h) an offer that expires: the dialog closes by itself, the toast says why, the browser is told", async (t) => {
  const r = await gate(() => void 0, { pairOfferTtlMs: 700 });
  const { roomId, agent } = await hostedRoom(r);
  const app = await phoneApp(r, roomId, agent);
  t.after(() => {
    app.ui.stop();
    app.phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  const b = await browser(r);
  t.after(() => b.sock.close());
  await propose(b, roomId, "Too slow", "read");
  await until(() => key(app.ui).offerSnap().open, "the dialog");
  assert.equal((await expect(b.sock, "pair.denied")).reason, "offer expired", "the gate ends it on its side");
  await until(() => key(app.ui).offerSnap().open === false, "the dialog to close on its own clock");
  assert.ok(app.toasts.includes("The pairing request expired."), app.toasts.join(" | "));
  assert.equal(app.sent.filter((m) => m.t === "pair.approve" || m.t === "pair.deny").length, 0, "nothing was said to the gate");
});

test("(h') approved close to the wire: the dialog outlives the offer's expiry while the host decides, and the host's answer ends it", async (t) => {
  const r = await gate(() => void 0, { pairOfferTtlMs: 1200 });
  const { roomId, agent } = await hostedRoom(r, "host", 1000); // the host takes a second
  const app = await phoneApp(r, roomId, agent);
  t.after(() => {
    app.ui.stop();
    app.phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  const b = await browser(r);
  t.after(() => b.sock.close());
  const offered = await propose(b, roomId, "Late act", "act");
  await until(() => key(app.ui).offerSnap().open, "the dialog");
  await delay(700);
  await key(app.ui).offerType(offered.code);
  await key(app.ui).offerApprove();
  await until(() => key(app.ui).offerSnap().left.startsWith("Waiting for the host"), "the wait for the host");
  await delay(700); // past the offer's own expiry (1.2 s): the gate holds an approved offer for the host's answer
  const snap = key(app.ui).offerSnap();
  assert.equal(snap.open, true, "the dialog outlives the offer while the host decides");
  assert.equal(snap.approveDisabled, true);
  assert.ok(!app.toasts.includes("The pairing request expired."), app.toasts.join(" | "));
  const granted = await expect(b.sock, "pair.granted");
  assert.equal(granted.device.scope, "act");
  await until(() => key(app.ui).offerSnap().open === false, "closed by the answer");
  assert.ok(app.toasts.includes("“Late act” paired"), app.toasts.join(" | "));
  assert.ok(!app.toasts.includes("The pairing request expired."), "no expiry toast once the answer came");
});

test("(i) a `read` device, or an offer for another room, or a malformed one: the app draws nothing and sends nothing", async (t) => {
  const r = await gate(() => void 0);
  const { roomId, agent } = await hostedRoom(r);
  // The app is a `read` device of the room (the owner's pairing, granted at once).
  const device = await pair(r, roomId, "reader", "read");
  const phone = await phoneOf(r, roomId, agent); // the approver the gate needs for a real offer; its offers are not this app's
  const idb = fakeIndexedDB();
  await seed(idb, r.base, await web.newSignInKey());
  const storage = storageOf({});
  storage.setItem("herdgate.roomPairs", JSON.stringify([[roomId, { id: device.id, secret: device.secret, scope: "read" }]]));
  const sockets: WebSocket[] = [];
  const sent: Recv[] = [];
  const ui = launch({ base: r.base, storage, sockets, idb, hash: `#room=${roomId}`, sent, toasts: [] });
  t.after(() => {
    ui.stop();
    phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  await until(() => online(ui) && key(ui).snap().authed, "the read device online");
  const room = sockets.find((s) => s.readyState === WebSocket.OPEN)!;
  const offer = (over: Record<string, unknown>) => JSON.stringify({ v: 1, t: "pair.offer", offerId: "po_00000001", roomId, roomName: "host", name: "Injected", scope: "read", kid: "k_0123456789ab", pub: phone.key.pub, expiresAt: new Date(Date.now() + 60_000).toISOString(), ...over });
  // What only an `act` device of this room should ever hear, said to a `read` device anyway.
  room.emit("message", offer({}));
  await delay(100);
  assert.equal(key(ui).offerSnap().open, false, "a read device draws no dialog");
  assert.equal(sent.filter((m) => m.t === "pair.approve" || m.t === "pair.deny").length, 0);

  // The same device, now `act` (the owner raised it: a new pairing): offers for ANOTHER room, or malformed, draw nothing.
  const act = await pair(r, roomId, "actor", "act", agent);
  const actKey = await web.newSignInKey();
  await seed(idb, r.base, actKey);
  storage.setItem("herdgate.roomPairs", JSON.stringify([[roomId, { id: act.id, secret: act.secret, scope: "act", kid: actKey.kid }]]));
  // The device must hold that key on the gate for the app to use it; attach it from Node on a socket of its own.
  const holder = new DeviceSock(r.ws);
  assert.equal((await holder.hello({ device: act.id, deviceSecret: act.secret })).t, "hello");
  await holder.send({ t: "key.challenge", kid: actKey.kid });
  const c = await expect(holder, "key.challenge");
  await holder.send({ t: "key.add", key: { kid: actKey.kid, alg: "ES256", pub: actKey.pub }, challengeId: c.challengeId, sig: await web.prove(actKey.privateKey, ["key.add", act.id, actKey.kid, c.challengeId, c.challenge]) });
  assert.equal((await expect(holder, "key.added")).t, "key.added");
  holder.close();
  ui.stop();
  const sockets2: WebSocket[] = [];
  const sent2: Recv[] = [];
  const ui2 = launch({ base: r.base, storage, sockets: sockets2, idb, hash: `#room=${roomId}`, sent: sent2, toasts: [] });
  t.after(() => ui2.stop());
  await until(() => online(ui2) && key(ui2).snap().authed, "the act device online");
  const room2 = sockets2.find((s) => s.readyState === WebSocket.OPEN)!;
  room2.emit("message", offer({ roomId: "r_otherroom" }));
  room2.emit("message", offer({ pub: { kty: "EC", crv: "P-256", x: 1 } }));
  room2.emit("message", offer({ expiresAt: new Date(Date.now() - 1000).toISOString() }));
  room2.emit("message", offer({ scope: "owner" }));
  await delay(100);
  assert.equal(key(ui2).offerSnap().open, false, "another room's offer, a malformed key, a stale offer, an odd scope: nothing");
  assert.equal(key(ui2).offerSnap().queued, 0);
  assert.equal(sent2.filter((m) => m.t === "pair.approve" || m.t === "pair.deny").length, 0);
});

// ---------------------------------------------------------------------------------------------
// static
// ---------------------------------------------------------------------------------------------

/** A gate of the test's own script, on the browser's proposal socket: it says what it is told to, including what the
 *  real gate never says. The handshake is answered for; the rest is the test's (`say`). */
class ScriptedGate {
  static OPEN = 1;
  static last: ScriptedGate | null = null;
  /** What the test adds to (or changes in) the `pair.offered` reply: a shorter life, no phone online. */
  static offer: Record<string, unknown> = {};
  readyState = 0;
  readonly listeners = new Map<string, Array<(event: Record<string, unknown>) => void>>();
  readonly sent: Recv[] = [];
  constructor() {
    ScriptedGate.last = this;
    setTimeout(() => {
      this.readyState = 1;
      this.emit("open");
    }, 0);
  }
  addEventListener(type: string, fn: (event: Record<string, unknown>) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  emit(type: string, event: Record<string, unknown> = {}) {
    (this.listeners.get(type) ?? []).forEach((fn) => fn(event));
  }
  say(message: Recv) {
    this.emit("message", { data: JSON.stringify(message) });
  }
  close() {
    this.readyState = 3;
  }
  send(data: string) {
    const m = JSON.parse(String(data)) as Recv;
    this.sent.push(m);
    const reply: Record<string, Recv> = {
      hello: { t: "hello.challenge", challengeId: "c_1", challenge: "a challenge", alg: "ES256", expiresMs: 30_000 },
      "hello.prove": { t: "hello", session: "s_1", device: null, agents: [], proposer: true },
      "pair.propose": { ...{ t: "pair.offered", offerId: "po_1", code: "ABCD2345", expiresAt: new Date(Date.now() + 300_000).toISOString(), approvers: 1 }, ...ScriptedGate.offer },
    };
    const next = reply[m.t as string];
    if (next) queueMicrotask(() => this.say(next));
  }
}

test("(k) a grant that is not this browser's — another room, another scope, another key, no password, no id, no key on it — is refused on the wire: nothing saved, no room opens, the screen says so and offers to try again; the right one is taken", async (t) => {
  const base = "http://127.0.0.1:9"; // nothing listens: only the scripted socket speaks
  const idb = fakeIndexedDB();
  const storage = storageOf({});
  const sockets: WebSocket[] = [];
  const ui = launch({ base, storage, sockets, idb, sent: [], toasts: [], socket: ScriptedGate });
  t.after(() => ui.stop());
  const roomId = "r_room";
  const good = { device: { id: "d_1", name: "Laptop", scope: "read", roomId }, deviceSecret: "s".repeat(43) };
  const kid = () => (idb.record(base) as { current: string } | undefined)?.current;
  const bad: Array<[string, (kid: string) => Recv]> = [
    ["another room", (kid) => ({ ...good, device: { ...good.device, roomId: "r_other" }, key: { kid } })],
    ["another scope", (kid) => ({ ...good, device: { ...good.device, scope: "act" }, key: { kid } })],
    ["another key", () => ({ ...good, key: { kid: "k_someoneelse" } })],
    ["no password", (kid) => ({ device: good.device, key: { kid } })],
    ["no id", (kid) => ({ ...good, device: { ...good.device, id: 7 }, key: { kid } })],
    ["no key on the grant", () => ({ ...good })],
  ];
  for (const [why, make] of bad) {
    const outcome = key(ui).phonePair({ roomId, name: "Laptop", scope: "read" });
    await until(() => key(ui).phoneSnap().codeHidden === false, `the code (${why})`);
    const gate = ScriptedGate.last!;
    gate.say({ t: "pair.granted", ...make(kid()!) });
    assert.deepEqual(plain(await outcome), { granted: false, error: "Invalid pairing reply" }, why);
    assert.equal(pairsOf(storage).length, 0, `${why}: nothing saved`);
    const snap = key(ui).phoneSnap();
    assert.equal(snap.paired, false, why);
    assert.equal(snap.signinHidden, false, `${why}: still on the sign-in screen`);
    assert.equal(snap.error, "Invalid pairing reply", why);
    assert.equal(snap.button.text, "Try again", why);
    assert.equal(snap.codeHidden, true, why);
    assert.equal(gate.readyState, 3, `${why}: the proposal socket is closed`);
  }
  // The one this browser asked for.
  const outcome = key(ui).phonePair({ roomId, name: "Laptop", scope: "read" });
  await until(() => key(ui).phoneSnap().codeHidden === false, "the code");
  ScriptedGate.last!.say({ t: "pair.granted", ...good, key: { kid: kid()! } });
  assert.deepEqual(plain(await outcome), { granted: true, error: null });
  assert.deepEqual(pairsOf(storage), [[roomId, { id: "d_1", secret: good.deviceSecret, scope: "read", kid: kid()! }]]);
  assert.equal(key(ui).phoneSnap().signinHidden, true, "off the sign-in screen, into the room");
});

test("(k') a gate that falls silent past the code's life: the screen says the code expired, waits as long as an answer could take, then gives up honestly and offers to try again", async (t) => {
  const base = "http://127.0.0.1:9";
  const idb = fakeIndexedDB();
  await seed(idb, base, await web.newSignInKey()); // a key in hand: the handshake is over in a few milliseconds
  const ui = launch({ base, storage: storageOf({}), sockets: [], idb, sent: [], toasts: [], socket: ScriptedGate, fastClock: true });
  t.after(() => {
    ScriptedGate.offer = {};
    ui.stop();
  });
  ScriptedGate.offer = { expiresAt: new Date(Date.now() + 300).toISOString(), approvers: 0 };
  const started = Date.now();
  const outcome = key(ui).phonePair({ roomId: "r_room", name: "Laptop", scope: "act" });
  await until(() => key(ui).phoneSnap().left.startsWith("Code expired"), "the code's life over, the gate silent");
  let snap = key(ui).phoneSnap();
  assert.equal(snap.busy, true, "the gate's word never came: an answer may still be on its way");
  assert.equal(snap.waitHidden, false);
  assert.deepEqual(plain(await outcome), { granted: false, error: "Pairing timed out" });
  snap = key(ui).phoneSnap();
  assert.equal(snap.busy, false);
  assert.equal(snap.button.text, "Try again");
  assert.equal(snap.codeHidden, true);
  assert.equal(snap.error, "Pairing timed out");
  assert.equal(ScriptedGate.last!.readyState, 3, "the proposal socket is closed");
  assert.ok(Date.now() - started >= 300, "no sooner than the code's expiry");
});

test("(l) the form itself: a pasted link, a typed name and a chosen scope go to the gate as they were entered; a room box that names no room is said, and nothing is opened", async (t) => {
  const r = await gate(() => void 0);
  const { roomId, agent } = await hostedRoom(r);
  const phone = await phoneOf(r, roomId, agent);
  const idb = fakeIndexedDB();
  const sockets: WebSocket[] = [];
  const sent: Recv[] = [];
  const ui = launch({ base: r.base, storage: storageOf({}), sockets, idb, sent, toasts: [] });
  t.after(() => {
    ui.stop();
    phone.sock.close();
    agent.close();
    return r.cloud.close();
  });
  const submit = ui.$("phonepair-form").handlers.get("submit") ?? [];
  assert.equal(submit.length, 1, "the form is handled");
  let prevented = 0;
  const event = { preventDefault: () => {
    prevented += 1;
  } };
  // No room in the box.
  ui.$("phonepair-room").value = "not a room!";
  submit[0]!(event);
  assert.equal(prevented, 1, "the browser's own submit (a reload) is stopped");
  assert.equal(key(ui).phoneSnap().error, "Paste the room's link (…/#room=…) or its id.");
  assert.equal(sockets.length, 0, "no socket for no room");
  // The link, a name, the right to act.
  ui.$("phonepair-room").value = `https://herdview.example/#room=${roomId}`;
  ui.$("phonepair-name").value = "  Tablet  ";
  ui.$("phonepair-scope").value = "act";
  submit[0]!(event);
  await until(() => sent.some((m) => m.t === "pair.propose"), "the proposal");
  const proposal = sent.find((m) => m.t === "pair.propose")!;
  assert.deepEqual([proposal.roomId, proposal.name, proposal.scope], [roomId, "Tablet", "act"]);
  const offer = await expect(phone.sock, "pair.offer");
  assert.equal(offer.name, "Tablet");
  assert.equal(offer.scope, "act");
  assert.equal((await approve(phone, offer, key(ui).phoneSnap().code)).ok, true);
  assert.equal(prevented, 2);
});

test("(k'') an offer reply that is not one — fewer than eight characters, no code, or a life already over — is refused before anything is shown: no code, nothing to wait for, the socket closed", async (t) => {
  const base = "http://127.0.0.1:9";
  const idb = fakeIndexedDB();
  await seed(idb, base, await web.newSignInKey());
  const ui = launch({ base, storage: storageOf({}), sockets: [], idb, sent: [], toasts: [], socket: ScriptedGate, fastClock: true });
  t.after(() => {
    ScriptedGate.offer = {};
    ui.stop();
  });
  for (const offer of [{ code: "abc" }, { code: undefined }, { expiresAt: new Date(Date.now() - 1_000).toISOString() }]) {
    // A short life by default: should the reply be taken for an offer, the attempt ends within a second, not five minutes.
    ScriptedGate.offer = { expiresAt: new Date(Date.now() + 300).toISOString(), ...offer };
    const outcome = key(ui).phonePair({ roomId: "r_room", name: "Laptop", scope: "read" });
    assert.deepEqual(plain(await outcome), { granted: false, error: "Invalid pairing reply" }, JSON.stringify(offer));
    const snap = key(ui).phoneSnap();
    assert.equal(snap.codeHidden, true, JSON.stringify(offer));
    assert.equal(snap.leftHidden, true);
    assert.equal(snap.waitHidden, true);
    assert.equal(snap.error, "Invalid pairing reply");
    assert.equal(snap.button.text, "Try again");
    assert.equal(ScriptedGate.last!.readyState, 3, JSON.stringify(offer));
  }
  assert.equal(ScriptedGate.last!.sent.filter((m) => m.t === "pair.propose").length, 1, "one proposal per connection");
});

test("(j) static: the shell moved on (VERSION), nothing renders as HTML, no code, signature or key reaches storage, a log or a URL; the token pairing form is as it was", () => {
  const app = codeOnly(read("src/web/app.js"));
  const html = read("src/web/index.html");
  assert.equal((read("src/web/app.js").match(/innerHTML/g) ?? []).length, 4, "still the four old mentions, all comments");
  assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write/.test(app));
  assert.match(read("src/web/sw.js"), /^const VERSION = "herdgate-v21";/m, "the cache moved on (no new shell file: SHELL as it was)");
  assert.match(read("src/web/sw.js"), /"\/devicekey\.js"/);
  // The pairing code: shown, signed over, never stored, logged or put in a URL.
  assert.ok(!/localStorage\.(setItem|getItem)\([^)]*\bcode\b/.test(app));
  assert.ok(!/console\.\w+\([^)]*\bcode\b/.test(app));
  assert.ok(!/[?&][a-z]*code=/i.test(app));
  assert.ok(!/\blog\w*\([^)]*\bcode\b/.test(app));
  // Nothing new on the op allowlist, no secret in a URL.
  assert.ok(!/op:\s*"[^"]*(key|sign|auth|challenge|pair|offer|code)/.test(app));
  assert.ok(!/[?&](challenge|sig|signature|deviceSecret|secret|token|accountToken|code)=/.test(app));
  // The screen and the dialog exist, with the ids the code talks to.
  for (const id of ["phonepair-form", "phonepair-room", "phonepair-name", "phonepair-scope", "phonepair-code", "phonepair-left", "phonepair-wait", "phonepair-error"]) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const id of ["offer", "offer-name", "offer-room", "offer-scope", "offer-code", "offer-error", "offer-nokey", "offer-approve", "offer-deny"]) assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(html, /<dialog id="offer"[^>]*>/);
  // The sign-in screen holds the phone form; the token form is untouched, before it.
  assert.match(html, /<form id="signin-form"[\s\S]*<form id="phonepair-form"/);
  // The token pairing form: the same handler as before (owner's socket, pair.begin, the same shape check).
  assert.match(app, /\$\("pair-form"\)\.addEventListener\("submit"[\s\S]*?sendPair\(\{ t: "pair\.begin", roomId, name, scope \}\)/);
  assert.match(app, /m\.device\?\.roomId !== roomId \|\| m\.device\.scope !== scope \|\| typeof m\.device\.id !== "string" \|\| typeof m\.deviceSecret !== "string"\) \{\n\s+return finish\("Invalid pairing reply"\);/);
  // The approval record is the contract's, field for field, and the proposal's proof binds the challenge it was given.
  assert.match(app, /prove\(key\.privateKey, \["pair\.approve", state\.deviceId, key\.kid, o\.offerId, code, o\.roomId, o\.scope, o\.name, `EC\.P-256\.\$\{o\.pub\.x\}\.\$\{o\.pub\.y\}`\]\)/);
  assert.match(app, /prove\(key\.privateKey, \["pair\.propose", key\.kid, m\.challengeId, m\.challenge\]\)/);
  assert.match(app, /show\("offer-approve", !key\)|\$\("offer-approve"\)\.hidden = !key/);
});

test("(j') the screen's words are the gate's own: every close and every failure the two tables name is one the gate gives a proposal socket, and none the gate gives is missing", () => {
  const app = codeOnly(read("src/web/app.js"));
  // The proposal's own module (its failures), and the device leg (the closes a proposal socket meets).
  const gate = read("src/cloud/pair-offers.ts") + "\n" + read("src/cloud/legs/device.ts");
  const table = (name: string): string[] => [...app.match(new RegExp(`const ${name} = new Map\\(\\[([\\s\\S]*?)\\]\\);`))![1]!.matchAll(/\["([^"]+)",/g)].map((m) => m[1]!);
  const closes = table("PHONE_CLOSE");
  const errors = table("PHONE_ERRORS");
  assert.ok(closes.length >= 6 && errors.length >= 3, `two tables, read whole (${closes.length}, ${errors.length})`);
  // Nothing invented.
  for (const reason of closes) assert.match(gate, new RegExp(`ws\\.close\\(4001,[^)]*"${reason}"`), `PHONE_CLOSE names ${reason}, which the gate never closes a socket with`);
  // The proposal socket is `p.ws` where the offer is handled, and the device socket (`sock.ws`) in the leg's own handler.
  for (const code of errors) assert.match(gate, new RegExp(`fail\\((?:p\\.|sock\\.)?ws, "${code}"`), `PHONE_ERRORS names ${code}, which the gate never fails a proposal with`);
  // Nothing missing: the gate's failures of a proposal (`bad-message` is shown with the gate's own message), and the
  // closes a proposal socket can meet — the hello's clock, the ceilings, the proof, the idle one.
  const propose = gate.slice(gate.indexOf("const propose = (p: ProposerConn"), gate.indexOf("const grantOffer = (offer: PairOffer)"));
  const codes = new Set([...propose.matchAll(/fail\(p\.ws, "([a-z-]+)"/g)].map((m) => m[1]!));
  assert.ok(codes.size >= 4, `the gate's propose(), read whole (${[...codes].join(", ")})`);
  for (const code of codes) assert.ok(errors.includes(code) || code === "bad-message", `PHONE_ERRORS is missing ${code}`);
  for (const reason of ["busy", "bad hello", "bad proof", "unknown challenge", "no proposal", "hello timeout"]) assert.ok(closes.includes(reason), `PHONE_CLOSE is missing ${reason}`);
  assert.ok(errors.includes("proposer"), "what the gate fails a proposal socket with for any other message");
  assert.ok(!closes.includes("proposer"), "`proposer` is a failure the gate sends, not a close");
});
