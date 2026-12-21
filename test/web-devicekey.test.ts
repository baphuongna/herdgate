/**
 * Device sign-in key — the browser's half (spec 2026-12-06-gate-device-key §2, §3a-c, §4.5-4.8; plan G2-2).
 *
 * Node:    the pure module against the standard vector (§3.0) and against the gate's own verifier.
 * vm:      app.js in the harness of test/web-pairing.test.ts, but in front of a real loopback gate, with a real
 *          WebSocket, Node's WebCrypto as `crypto`, and a stand-in IndexedDB that structured-clones like the real one.
 * static:  the rules a reviewer would otherwise check by eye (innerHTML budget, no op:, nothing secret in a URL).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { webcrypto } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import WebSocket from "ws";
import { startCloud } from "../src/cloud/gateway.ts";
import { authInput as gateAuthInput, kidOf as gateKidOf, parseSignKey, verifyProof as gateVerify } from "../src/cloud/keys.ts";
import { hgFuzzy } from "../src/web/fuzzy.js";
import { DeviceSock } from "./util2.ts";

// `src/web/devicekey.js` is a plain browser module (no allowJs here): load it by a non-literal specifier.
type Keyish = { extractable: boolean; usages: string[]; algorithm: { name?: string } };
type SignPub = { kty: "EC"; crv: "P-256"; x: string; y: string };
type SignInKey = { privateKey: Keyish; publicKey: Keyish; pub: SignPub; kid: string; at: string };
interface KeyStore {
  get(scope: string): Promise<unknown>;
  put(record: unknown): Promise<void>;
  clear(): Promise<void>;
  close(): void;
}
interface DeviceKeyModule {
  SIGN_ALG: string;
  authInput(fields: readonly string[]): Uint8Array;
  kidOf(pub: SignPub): Promise<string>;
  prove(privateKey: Keyish, fields: readonly string[]): Promise<string>;
  verifyProof(pub: SignPub, fields: readonly string[], sig: string): Promise<boolean>;
  newSignInKey(): Promise<SignInKey>;
  signKeyPair(): Promise<{ privateKey: Keyish; publicKey: Keyish }>;
  publicJwk(publicKey: Keyish): Promise<SignPub>;
  openStore(indexedDB: unknown): Promise<KeyStore>;
}
const web = (await import(new URL("../src/web/devicekey.js", import.meta.url).href)) as DeviceKeyModule;

const ACCOUNT = "web-devicekey-owner-token-not-for-production";
const REPO = new URL("..", import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, REPO), "utf8");
const codeOnly = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

// ---- the standard vector, contract §3.0 (also test/keys.test.ts:50) ----
const V = {
  pub: { kty: "EC", crv: "P-256", x: "64Fu3Bc8rCGh6MRBoNNLibMgzKyMeWsvwWgzNfuEiKw", y: "AEFjkHrUoK-efiQ2R7MOWGenjrQmDzBiQmtCuzzM7Yg" } as const,
  priv: { kty: "EC", crv: "P-256", x: "64Fu3Bc8rCGh6MRBoNNLibMgzKyMeWsvwWgzNfuEiKw", y: "AEFjkHrUoK-efiQ2R7MOWGenjrQmDzBiQmtCuzzM7Yg", d: "-oKnfT16k4fQHsH9mFsQMXnWNYCCfpZDmzSudBk75A8" } as const,
  kid: "k_d9763cbaaaaf",
  fields: ["device.hello", "d_0a1b2c3d", "k_d9763cbaaaaf", "c_0011223344556677", "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"],
  sig: "THtbwelofk-ZfrUMN4oUaYyvalzx5jCi4_5ZvTDh4IciLfgpYCvDNcLnf8ocp8ZV4uObXv3I7scwvfIk485Tug",
};

// ---- test rig: gate, owner HTTP, device pairing ----
async function gate(log: (line: string) => void) {
  const cloud = await startCloud({ accounts: [{ id: "acct", name: "owner", token: ACCOUNT }], log });
  const base = `http://127.0.0.1:${cloud.port}`;
  const owner = { headers: { authorization: `Bearer ${ACCOUNT}` } };
  const get = async (path: string, init: Record<string, unknown> = {}) =>
    fetch(base + path, { ...init, headers: { ...owner.headers, ...(init.headers as object | undefined) } });
  return { cloud, base, owner, get, ws: base.replace("http", "ws") + "/v1/device/ws" };
}
async function room(g: Awaited<ReturnType<typeof gate>>) {
  const json = { "content-type": "application/json" };
  const code = await g.get("/v1/agent/code", { method: "POST", headers: json, body: JSON.stringify({ name: "host" }) });
  assert.equal(code.status, 200);
  const approve = await g.get("/v1/agent/approve", { method: "POST", headers: json, body: JSON.stringify({ code: ((await code.json()) as { code: string }).code }) });
  assert.equal(approve.status, 200, "the owner approves the room");
  return { roomId: ((await approve.json()) as { roomId: string }).roomId };
}
/** A paired device, the way the PWA does it: the owner's socket asks, `read` is granted at once. */
async function pairDevice(ws: string, roomId: string, name: string): Promise<{ id: string; secret: string }> {
  const owner = new DeviceSock(ws);
  assert.equal((await owner.hello({ accountToken: ACCOUNT, name: "owner" })).t, "hello");
  await owner.send({ t: "pair.begin", roomId, name, scope: "read" });
  const granted = (await owner.expect("pair.granted")) as unknown as { device: { id: string }; deviceSecret: string };
  owner.close();
  return { id: granted.device.id, secret: granted.deviceSecret };
}

// ---- stand-in IndexedDB: one store, async like the real one, structured-clone on the way in and out ----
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
  const api = {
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
  return api;
}

// ---- vm harness (the shape of test/web-pairing.test.ts) ----
// The DOM of test/web-pairing.test.ts: a node is a bag of named child nodes (any selector string),
// plus what the room list and Settings need (class list, many handlers per event, removal).
class Element {
  hidden = true;
  open = false;
  value = "";
  checked = false;
  disabled = false;
  className = "";
  textContent = "";
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  style: Record<string, string> = {};
  children: Element[] = [];
  parents: Element[] = [];
  nodes = new Map<string, Element>();
  classes = new Set<string>();
  handlers = new Map<string, Array<() => void>>();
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
      toggle: (c: string, on?: boolean) => {
        const want = on === undefined ? !this.classes.has(c) : on;
        if (want) this.classes.add(c);
        else this.classes.delete(c);
      },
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
  addEventListener(type: string, fn: () => void) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]);
  }
  removeEventListener() {}
  click() {
    (this.handlers.get("click") ?? []).forEach((fn) => fn());
  }
  focus() {}
  select() {}
  close() {}
}

async function until(what: () => boolean | Promise<boolean>, because: string, ms = 10_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await what()) return;
    await delay(20);
  }
  assert.fail(`timed out waiting for ${because}`);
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
type Pair = { id: string; secret: string; scope: string; kid?: string; keyOnly?: true };
function pairsOf(storage: ReturnType<typeof storageOf>): Pair {
  return JSON.parse(storage.getItem("herdgate.roomPairs") ?? "[]")[0][1];
}
function savePairs(storage: ReturnType<typeof storageOf>, roomId: string, pair: Pair) {
  storage.setItem("herdgate.roomPairs", JSON.stringify([[roomId, pair]]));
}

/** app.js in a fresh context, the way test/web-pairing.test.ts does it, plus what the key code needs. */
function launch(o: {
  base: string;
  storage: ReturnType<typeof storageOf>;
  sockets: WebSocket[];
  hash?: string;
  idb?: unknown;
  crypto?: boolean;
  confirm?: (message: string) => boolean;
  fetches?: string[];
  calls?: { url: string; method: string; headers: Record<string, string> }[];
}) {
  const doc = new Element();
  const $ = (id: string) => doc.querySelector(id);
  const anchor: Record<string, any> = {};
  const source = read("src/web/app.js").replace(/^import .*$/gm, "");
  // The app reconnects forever, on our timers; `stop()` ends that before the gate goes away.
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;
  const setTimer = (fn: () => void, ms?: number) => {
    if (stopped) return 0;
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
    return t;
  };
  const clearTimer = (t: ReturnType<typeof setTimeout>) => {
    timers.delete(t);
    clearTimeout(t);
  };
  const countingFetch = (url: any, init?: any) => {
    o.fetches?.push(String(url));
    o.calls?.push({ url: String(url), method: String(init?.method ?? "GET"), headers: { ...(init?.headers ?? {}) } });
    return fetch(url, init);
  };
  const sandbox: Record<string, unknown> = {
    hgFuzzy,
    __herdgateWebTest: anchor,
    document: Object.assign(doc, { getElementById: $, createElement: () => new Element() }),
    Element,
    navigator: { userAgent: "test" },
    location: { origin: o.base, hash: o.hash ?? "" },
    localStorage: o.storage,
    WebSocket: class extends WebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        o.sockets.push(this);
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
    fetch: countingFetch,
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
  if (o.confirm) sandbox.confirm = o.confirm;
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
async function seed(idb: unknown, scope: string, key: SignInKey, extra: SignInKey[] = []) {
  const store = await web.openStore(idb);
  await store.put({ scope, current: key.kid, keys: { [key.kid]: key, ...Object.fromEntries(extra.map((k) => [k.kid, k])) } });
  store.close();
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

// ---------------------------------------------------------------------------------------------
// Node: the pure module
// ---------------------------------------------------------------------------------------------

test("node: the §3.0 vector — the gate's bytes and kid; each side's proof verifies on the other", async () => {
  assert.equal(web.SIGN_ALG, "ES256");
  const input = web.authInput(V.fields);
  assert.equal(input.byteLength, 137, "length-prefixed record: 17 + 4 + Σ(4 + len)");
  assert.deepEqual([...input], [...gateAuthInput(V.fields)], "byte for byte the gate's record");
  assert.equal(await web.kidOf(V.pub), V.kid);
  assert.equal(gateKidOf(V.pub), V.kid, "the same kid rule on both sides");
  // the vector's signature verifies in the browser's code and in the gate's
  assert.equal(await web.verifyProof(V.pub, V.fields, V.sig), true);
  assert.equal(await gateVerify(V.pub, V.fields, V.sig), true);
  // the browser's prove, checked by the gate's verifier
  const privateKey = (await webcrypto.subtle.importKey("jwk", V.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"])) as Keyish;
  const sig = await web.prove(privateKey, V.fields);
  assert.notEqual(sig, V.sig, "ECDSA is randomized");
  assert.equal(await gateVerify(V.pub, V.fields, sig), true);
});

test("node: every field is its own length-prefixed run — a moved separator, a dropped field, a changed byte all fail", async () => {
  const moved = ["device.hellod", "_0a1b2c3d", ...V.fields.slice(2)];
  assert.equal(moved.join(""), V.fields.join(""), "the same text, a different framing");
  assert.equal(await web.verifyProof(V.pub, moved, V.sig), false);
  for (let i = 0; i < V.fields.length; i += 1) {
    const changed = [...V.fields];
    changed[i] = changed[i] + "x";
    assert.equal(await web.verifyProof(V.pub, changed, V.sig), false, `field ${i} is bound`);
  }
  assert.equal(await web.verifyProof(V.pub, V.fields.slice(0, -1), V.sig), false, "the count is signed");
  assert.equal(await web.verifyProof(V.pub, [...V.fields].reverse(), V.sig), false, "the order is signed");
  assert.equal(await web.verifyProof(V.pub, V.fields, V.sig.slice(0, -2) + "AA"), false);
  assert.equal(await web.verifyProof(V.pub, V.fields, "not base64url at all!"), false, "garbage is false, not a throw");
});

test("node: a fresh sign-in key is non-extractable and sign-only; its public half goes out as exactly four members", async () => {
  const key = await web.newSignInKey();
  assert.equal(key.privateKey.extractable, false);
  assert.deepEqual(key.privateKey.usages, ["sign"]);
  assert.deepEqual(key.publicKey.usages, []);
  assert.deepEqual(Object.keys(key.pub).sort(), ["crv", "kty", "x", "y"], "the four members the gate's parser accepts");
  assert.deepEqual(key.pub, await web.publicJwk(key.publicKey));
  assert.match(key.kid, /^k_[0-9a-f]{12}$/);
  assert.equal(key.kid, gateKidOf(key.pub));
  assert.match(key.at, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(Object.keys(key).sort(), ["at", "kid", "privateKey", "pub", "publicKey"], "no JWK, no `d`: the private half is a non-extractable CryptoKey");
  // what the gate makes of the two shapes
  assert.equal(parseSignKey({ kid: key.kid, alg: "ES256", pub: key.pub }).ok, true);
  const rawExport = await webcrypto.subtle.exportKey("jwk", key.publicKey as any);
  assert.equal(Object.keys(rawExport).length, 6, "a raw export carries key_ops and ext too");
  assert.equal(parseSignKey({ kid: key.kid, alg: "ES256", pub: rawExport as SignPub }).ok, false, "...which the gate refuses: hence the projection");
  // and the private half never leaves
  await assert.rejects(webcrypto.subtle.exportKey("jwk", key.privateKey as any), { name: "InvalidAccessException" });
  assert.ok(!/"d":/.test(JSON.stringify(key.pub)));
});

test("node: openStore — without IndexedDB it says so; with it the record survives a clone", async () => {
  await assert.rejects(web.openStore(undefined), /IndexedDB/);
  await assert.rejects(
    web.openStore({
      open: () => {
        const req: { onerror?: () => void; error?: unknown } = { error: new Error("disk full") };
        queueMicrotask(() => req.onerror?.());
        return req;
      },
    }),
    /disk full/,
  );
  const idb = fakeIndexedDB();
  const key = await web.newSignInKey();
  await seed(idb, "https://gate.example", key);
  const store = await web.openStore(idb);
  const record = (await store.get("https://gate.example")) as { current: string; keys: Record<string, SignInKey> };
  assert.equal(record.current, key.kid);
  const held = record.keys[key.kid];
  assert.equal(held.privateKey.extractable, false, "still non-extractable after the store's clone");
  assert.deepEqual(held.privateKey.usages, ["sign"]);
  assert.notEqual(held.privateKey, key.privateKey, "a copy, as a real store would hand back");
  const sig = await web.prove(held.privateKey, ["device.hello", "d_1", key.kid, "c_1", "ch"]);
  assert.equal(await gateVerify(key.pub, ["device.hello", "d_1", key.kid, "c_1", "ch"], sig), true);
  assert.equal(await store.get("https://other.example"), undefined, "one record per gate");
  await store.clear();
  assert.equal(await store.get("https://gate.example"), undefined);
  store.close();
});

// ---------------------------------------------------------------------------------------------
// vm: app.js in front of a real gate
// ---------------------------------------------------------------------------------------------

type Call = { url: string; method: string; headers: Record<string, string> };
type Rig = Awaited<ReturnType<typeof gate>> & {
  roomId: string;
  device: { id: string; secret: string };
  key: SignInKey;
  idb: ReturnType<typeof fakeIndexedDB>;
  storage: ReturnType<typeof storageOf>;
};
type DeviceView = { id: string; keyOnly: boolean; signKeys: { kid: string }[] };

/** A gate with one approved room, one paired device, and a key already in the browser's store. */
async function keyRig(log: (line: string) => void): Promise<Rig> {
  const g = await gate(log);
  try {
    const { roomId } = await room(g);
    const device = await pairDevice(g.ws, roomId, "laptop");
    const key = await web.newSignInKey();
    const idb = fakeIndexedDB();
    await seed(idb, g.base, key);
    const storage = storageOf({
      "herdgate.token": ACCOUNT,
      "herdgate.roomPairs": JSON.stringify([[roomId, { id: device.id, secret: device.secret, scope: "read" }]]),
    });
    return { ...g, roomId, device, key, idb, storage };
  } catch (e) {
    await g.cloud.close();
    throw e;
  }
}
/** What the owner's API says about the room's devices — the gate's truth, not the browser's. */
async function devicesOf(r: Rig): Promise<DeviceView[]> {
  const body = (await (await r.get(`/v1/devices?room=${r.roomId}`)).json()) as { devices: DeviceView[] };
  return body.devices;
}
const online = (ui: ReturnType<typeof launch>) => ui.$("status").textContent === "online";
/** An authorized_keys line for an Ed25519 key, in the SSH wire format (node:crypto exports no "ssh"). */
function sshEd25519Line(publicKey: ReturnType<typeof generateKeyPairSync>["publicKey"]): string {
  const spki = publicKey.export({ format: "der", type: "spki" }) as Buffer;
  const raw = spki.subarray(spki.length - 32); // Ed25519 SPKI: a 12-byte header, then the 32-byte key
  const u32 = (n: number) => Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
  const blob = Buffer.concat([u32(11), Buffer.from("ssh-ed25519"), u32(32), raw]);
  return `ssh-ed25519 ${blob.toString("base64")} devicekey-test`;
}

test("vm: a password hello attaches the browser's key by itself; the next load, no token and no password, signs in by it", async (t) => {
  const logs: string[] = [];
  const r = await keyRig((l) => logs.push(l));
  t.after(() => r.cloud.close()); // on a failed step too: an open gate keeps the process alive
  const sockets: WebSocket[] = [];
  const calls: Call[] = [];
  const ui = launch({ base: r.base, storage: r.storage, sockets, idb: r.idb, hash: `#room=${r.roomId}`, calls });
  try {
    await until(() => pairsOf(r.storage).kid === r.key.kid, "the key to attach itself after the password hello");
    assert.ok(online(ui));
    const snap = ui.anchor.key.snap();
    assert.equal(snap.authed, true);
    assert.deepEqual(snap.keys.kids.join(), r.key.kid);
    assert.match(snap.status, /Attached to this device\./);
    assert.equal(snap.createHidden, true, "nothing left to create");
    assert.equal(snap.rotateHidden, false);
    assert.equal(snap.onlyHidden, false, "the password is still there, so it can be dropped");
    // The gate's record agrees.
    const dev = (await devicesOf(r)).find((d) => d.id === r.device.id)!;
    assert.deepEqual(dev.signKeys.map((k) => k.kid), [r.key.kid]);
    assert.equal(dev.keyOnly, false);
    assert.ok(logs.some((l) => l.includes(`device ${r.device.id} attached key ${r.key.kid}`)), logs.join("\n"));
    // With the password a device request is the caller's own, as before: no challenge is asked.
    const before = calls.length;
    const res = await ui.anchor.key.deviceFetch(`${r.base}/v1/device/sshkey?device=${r.device.id}`, { headers: { "x-herdgate-secret": r.device.secret } }, r.device.id);
    assert.equal(res.status, 200);
    assert.deepEqual(calls.slice(before).map((c) => new URL(c.url).pathname), ["/v1/device/sshkey"]);
  } finally {
    ui.stop();
  }

  // Reload: the owner's token and the device's password are both gone; the key alone gets in.
  r.storage.removeItem("herdgate.token");
  savePairs(r.storage, r.roomId, { id: r.device.id, secret: "", scope: "read", kid: r.key.kid, keyOnly: true });
  const sockets2: WebSocket[] = [];
  const calls2: Call[] = [];
  const again = launch({ base: r.base, storage: r.storage, sockets: sockets2, idb: r.idb, calls: calls2 });
  try {
    await until(() => online(again), "sign-in by the key alone");
    assert.equal(sockets2.length, 1, "one socket, no retry");
    assert.equal(again.anchor.key.snap().paired, true);
    assert.equal(again.anchor.key.snap().authed, true);
    assert.equal(again.$("room").hidden, false, "the room this device belongs to opens");
    // Back to the machines list as a key-only device: the room is there, pairing is not on offer.
    // ("← Machines" is a click delegated to the document; the stand-in DOM does not bubble, so the
    // handler is called the way that click would.)
    for (const delegated of (again.doc as unknown as { handlers: Map<string, Array<(event: object) => void>> }).handlers.get("click") ?? []) delegated({ target: again.$("back") });
    await until(() => again.$("rooms").hidden === false, "the machines list");
    assert.equal(again.$("addmachine").hidden, true, "pairing is the owner's, not a device's");
    assert.ok(logs.includes(`device ${r.device.id} (owner) connected by key ${r.key.kid}`), logs.join("\n"));
    assert.match(again.anchor.key.snap().status, /key only/);
    assert.equal(again.anchor.key.snap().onlyHidden, true, "nothing left to drop");

    // HTTP as the device is two steps: a challenge, then the request signed over method and path.
    const path = `/v1/device/sshkey?device=${r.device.id}`;
    const before = calls2.length;
    const res = await again.anchor.key.deviceFetch(`${r.base}${path}`, { headers: {} }, r.device.id);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { keys: [] });
    const [ask, signed] = calls2.slice(before);
    assert.equal(new URL(ask.url).pathname, "/v1/auth/challenge");
    assert.equal(new URL(ask.url).searchParams.get("device"), r.device.id);
    assert.equal(new URL(ask.url).searchParams.get("kid"), r.key.kid);
    assert.equal(new URL(ask.url).searchParams.get("challenge"), null, "the challenge is a body, not a URL");
    assert.equal(signed.method, "GET");
    assert.equal(signed.headers["x-herdgate-key"], r.key.kid);
    assert.match(signed.headers["x-herdgate-challenge"], /^c_[0-9a-f]+$/);
    assert.match(signed.headers["x-herdgate-signature"], /^[A-Za-z0-9_-]{86}$/);
    assert.equal(signed.headers["x-herdgate-secret"], undefined, "no password anywhere in it");
    assert.ok(!logs.some((l) => l.includes(signed.headers["x-herdgate-signature"])), "the signature is never logged");

    // A write through the same path: an SSH public key for this device; the owner then sees it.
    const { publicKey } = generateKeyPairSync("ed25519");
    const line = sshEd25519Line(publicKey);
    const put = await again.anchor.key.deviceFetch(
      `${r.base}/v1/device/sshkey`,
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ device: r.device.id, pubkey: line }) },
      r.device.id,
    );
    assert.equal(put.status, 200, await put.text());
    const seen = (await (await r.get(path)).json()) as { keys: { b64: string }[] };
    assert.equal(seen.keys.length, 1);
    assert.equal(seen.keys[0].b64, line.split(" ")[1], "the very key that was sent");
    assert.equal(calls2.slice(before).length, 4, "two device requests, two two-steps, nothing else");

    // Bound to the method: signed for GET, sent as DELETE — refused, and said so in the gate's terms.
    const ch = (await (await fetch(`${r.base}/v1/auth/challenge?device=${r.device.id}&kid=${r.key.kid}`)).json()) as { challengeId: string; challenge: string };
    const forged = await web.prove(r.key.privateKey, ["device.http", r.device.id, r.key.kid, ch.challengeId, ch.challenge, "GET", path]);
    const refused = await fetch(`${r.base}${path}`, { method: "DELETE", headers: { "x-herdgate-key": r.key.kid, "x-herdgate-challenge": ch.challengeId, "x-herdgate-signature": forged } });
    assert.equal(refused.status, 401);
    assert.equal(((await refused.json()) as { error: string }).error, "bad key proof");
    // One use: what opened the door once does not open it again.
    const replay = await fetch(`${r.base}${path}`, { headers: { "x-herdgate-key": r.key.kid, "x-herdgate-challenge": signed.headers["x-herdgate-challenge"], "x-herdgate-signature": signed.headers["x-herdgate-signature"] } });
    assert.equal(replay.status, 401);
  } finally {
    again.stop();
  }
});

test("vm: rotating — the new key is attached on this socket, the old one leaves on the next connection and is forgotten here", async () => {
  const logs: string[] = [];
  const r = await keyRig((l) => logs.push(l));
  const sockets: WebSocket[] = [];
  const ui = launch({ base: r.base, storage: r.storage, sockets, idb: r.idb, hash: `#room=${r.roomId}` });
  try {
    await until(() => pairsOf(r.storage).kid === r.key.kid, "the first key to attach");
    await ui.anchor.key.rotate();
    let next = "";
    await until(() => {
      const s = ui.anchor.key.snap();
      next = s.keys?.current ?? "";
      return s.keys?.kids.length === 2 && next !== r.key.kid && s.pair?.kid === next;
    }, "the new key to be current and attached");
    assert.equal([...ui.anchor.key.snap().keys.kids].sort().join(), [r.key.kid, next].sort().join(), "both held until the old one is gone from the gate");
    await until(async () => (await devicesOf(r)).find((d) => d.id === r.device.id)!.signKeys.map((k) => k.kid).join() === next, "the gate to hold only the new key");
    await until(
      () => ui.anchor.key.snap().keys.kids.join() === next && pairsOf(r.storage).kid === next,
      "the store and the pairing to keep only the new key",
    );
    assert.equal((r.idb.record(r.base) as { current: string }).current, next);
    assert.ok(logs.some((l) => l.includes(`device ${r.device.id} removed key ${r.key.kid}`)), logs.join("\n"));
    assert.ok(logs.some((l) => l.includes(`device ${r.device.id} attached key ${next}`)), logs.join("\n"));
    assert.ok(online(ui), "back on a new connection");
    // The key that left is refused a hello now.
    const old = new DeviceSock(r.ws);
    assert.notEqual((await old.hello({ device: r.device.id, kid: r.key.kid })).t, "hello");
    old.close();
  } finally {
    ui.stop();
    await r.cloud.close();
  }
});

test("vm: 'Key only' — declined, nothing changes; accepted on the socket that attached the key, it waits for a new connection; then the password is dead", async () => {
  const logs: string[] = [];
  const r = await keyRig((l) => logs.push(l));
  const sockets: WebSocket[] = [];
  let answer = false;
  const asked: string[] = [];
  const ui = launch({ base: r.base, storage: r.storage, sockets, idb: r.idb, hash: `#room=${r.roomId}`, confirm: (message) => (asked.push(message), answer) });
  try {
    await until(() => pairsOf(r.storage).kid === r.key.kid, "the key to attach itself");
    ui.anchor.key.keyOnly();
    await delay(200);
    assert.equal(pairsOf(r.storage).secret, r.device.secret, "declined: the password stays");
    assert.equal(ui.anchor.key.snap().onlyHidden, false);
    answer = true;
    ui.anchor.key.keyOnly();
    await until(() => pairsOf(r.storage).keyOnly === true, "the password to be dropped on a new connection");
    assert.equal(pairsOf(r.storage).secret, "", "gone here too");
    assert.equal(pairsOf(r.storage).kid, r.key.kid, "the key stays");
    await until(() => online(ui) && ui.anchor.key.snap().authed, "back in");
    const snap = ui.anchor.key.snap();
    assert.match(snap.status, /key only: its password is gone/);
    assert.equal(snap.onlyHidden, true, "nothing left to drop");
    assert.equal(snap.paired, true, "still a way in");
    assert.equal((await devicesOf(r)).find((d) => d.id === r.device.id)!.keyOnly, true);
    // The gate refuses that password for good, and the app never sends it again.
    const pw = new DeviceSock(r.ws);
    assert.notEqual((await pw.hello({ device: r.device.id, deviceSecret: r.device.secret })).t, "hello");
    pw.close();
    // "Forget token" now says what it would cost: this device could never sign in again.
    ui.anchor.key.forgetToken();
    assert.match(asked.at(-1)!, /never sign in again/);
    assert.match(asked.at(-1)!, /Cancel keeps that door open/);
  } finally {
    ui.stop();
    await r.cloud.close();
  }
});

test("vm: where the browser cannot hold a key, Settings says why and the password still signs in", async () => {
  const r = await keyRig(() => void 0);
  const sockets: WebSocket[] = [];
  try {
    const runs = [
      { why: /no WebCrypto.*Password sign-in keeps working/, o: { crypto: false as const, idb: r.idb } },
      { why: /no IndexedDB/, o: {} },
      { why: /disk full/, o: { idb: { open: () => {
        const req: { error?: unknown; onerror?: () => void } = { error: new Error("disk full") };
        queueMicrotask(() => req.onerror?.());
        return req;
      } } } },
    ];
    for (const run of runs) {
      const before = sockets.length;
      const ui = launch({ base: r.base, storage: r.storage, sockets, hash: `#room=${r.roomId}`, ...run.o });
      await until(() => online(ui), `a password sign-in despite ${run.why}`);
      const snap = ui.anchor.key.snap();
      assert.match(snap.status, run.why);
      assert.equal(snap.createHidden, true, "no button that cannot work");
      assert.equal(snap.authed, true);
      assert.equal(sockets.length, before + 1, "one socket, no retry");
      ui.stop();
      await delay(50);
    }
  } finally {
    closeAll(sockets);
    await r.cloud.close();
  }
});

test("vm: no token, a password and an empty store — in by password; the button creates and attaches a key; 'Forget token' forgets the keys only when agreed", async () => {
  const logs: string[] = [];
  const r = await keyRig((l) => logs.push(l));
  const empty = await web.openStore(r.idb);
  await empty.clear();
  empty.close();
  r.storage.removeItem("herdgate.token");
  let answer = true;
  const sockets: WebSocket[] = [];
  const asked: string[] = [];
  const ui = launch({ base: r.base, storage: r.storage, sockets, idb: r.idb, hash: `#room=${r.roomId}`, confirm: (message) => (asked.push(message), answer) });
  try {
    await until(() => online(ui), "a password sign-in without the owner's token");
    assert.ok(logs.some((l) => l.includes(`device ${r.device.id} (owner, device secret) connected`)), logs.join("\n"));
    assert.equal(ui.anchor.key.snap().keys, null, "no key in this browser");
    assert.equal(ui.anchor.key.snap().createHidden, false, "the button offers to create one");
    // The button: a key is born (only here) and attached on the spot.
    await ui.anchor.key.create();
    await until(() => Boolean((ui.anchor.key.snap().keys?.kids.length ?? 0) === 1 && pairsOf(r.storage).kid), "the created key to attach");
    const kid = pairsOf(r.storage).kid;
    assert.equal(ui.anchor.key.snap().keys.current, kid);
    assert.equal((await devicesOf(r)).find((d) => d.id === r.device.id)!.signKeys.map((k) => k.kid).join(), kid);
    // A second click creates nothing: the current key is already attached.
    await ui.anchor.key.create();
    assert.equal(ui.anchor.key.snap().keys.kids.length, 1);
    // "Forget token", keys kept: the pairing and the token go, the key stays in the store.
    answer = false;
    ui.anchor.key.forgetToken();
    assert.equal(r.storage.getItem("herdgate.token"), null);
    await delay(50);
    assert.ok(r.idb.record(r.base), "the key stays");
    // "Forget token", keys forgotten (the default answer); with a password pairing nothing is at stake.
    answer = true;
    ui.anchor.key.forgetToken();
    assert.doesNotMatch(asked.at(-1)!, /never sign in again/);
    await until(() => r.idb.record(r.base) === undefined, "the store to forget the key");
    assert.equal(ui.anchor.key.snap().keys, null);
  } finally {
    ui.stop();
    await r.cloud.close();
  }
});

// ---------------------------------------------------------------------------------------------
test("vm: a refusal by the gate is said in Settings and hides nothing; it leaves at the next step that goes through", async (t) => {
  const logs: string[] = [];
  const r = await keyRig((l) => logs.push(l));
  let filler: DeviceSock | null = null;
  t.after(() => {
    filler?.close();
    return r.cloud.close();
  });
  const sockets: WebSocket[] = [];
  let ui: ReturnType<typeof launch> | null = null;
  try {
    // The device already holds as many sign-in keys as the gate allows, each attached the way a device does it.
    filler = new DeviceSock(r.ws);
    assert.equal((await filler.hello({ device: r.device.id, deviceSecret: r.device.secret, name: "filler" })).t, "hello");
    const others: SignInKey[] = [];
    for (let i = 0; i < 3; i++) {
      const k = await web.newSignInKey();
      await filler.send({ t: "key.challenge", kid: k.kid });
      const c = (await filler.expect("key.challenge")) as unknown as { challengeId: string; challenge: string };
      await filler.send({ t: "key.add", key: { kid: k.kid, alg: "ES256", pub: k.pub }, name: "filler", challengeId: c.challengeId, sig: await web.prove(k.privateKey, ["key.add", r.device.id, k.kid, c.challengeId, c.challenge]) });
      assert.equal((await filler.expect("key.added")).t, "key.added");
      others.push(k);
    }
    filler.close();
    const app = launch({ base: r.base, storage: r.storage, sockets, idb: r.idb, hash: `#room=${r.roomId}` });
    ui = app;
    await until(() => /did not go through: .*too-many-keys/.test(app.anchor.key.snap().status), "the refusal to be said");
    const refused = app.anchor.key.snap();
    assert.ok(refused.status.includes(`Sign-in key for this browser: ${r.key.kid}`), "the key is still described");
    assert.doesNotMatch(refused.status, /not available/, "a refusal by the gate is not a browser that cannot hold a key");
    assert.equal(refused.createHidden, false, "the button that attaches the key stays");
    assert.equal(pairsOf(r.storage).kid, undefined, "nothing was attached");
    // The owner frees a slot: the next attempt goes through, and the refusal leaves with it.
    const gone = await r.get("/v1/device/signkey", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ device: r.device.id, kid: others[0]!.kid }) });
    assert.equal(gone.status, 200, await gone.text());
    await app.anchor.key.attach();
    await until(() => pairsOf(r.storage).kid === r.key.kid, "the key to attach once there is room");
    const through = app.anchor.key.snap();
    assert.match(through.status, /Attached to this device\./);
    assert.doesNotMatch(through.status, /did not go through/);
    assert.equal(through.refusal, null);
    assert.equal(through.rotateHidden, false);
  } finally {
    ui?.stop();
  }
});

test("vm: a removal the gate answers no-such-key is done — nothing stays pending, the key leaves the store, no alarm", async () => {
  const r = await keyRig(() => void 0);
  // The browser rotated elsewhere: the pairing still names the old key, the store holds both, the new one is current —
  // and the owner has already removed the old key from the device.
  const next = await web.newSignInKey();
  await seed(r.idb, r.base, next, [r.key]);
  savePairs(r.storage, r.roomId, { id: r.device.id, secret: r.device.secret, scope: "read", kid: r.key.kid });
  const sockets: WebSocket[] = [];
  const ui = launch({ base: r.base, storage: r.storage, sockets, idb: r.idb, hash: `#room=${r.roomId}` });
  try {
    await until(() => ui.anchor.key.snap().keys?.kids.join() === next.kid, "the old key to leave the store");
    const snap = ui.anchor.key.snap();
    assert.equal(snap.pendingRemove, null, "nothing is left to ask the gate again");
    assert.equal(snap.refusal, null);
    assert.match(snap.status, /Attached to this device\./);
    assert.doesNotMatch(snap.status, /no-such-key/);
    assert.equal(snap.rotateHidden, false);
    assert.equal(pairsOf(r.storage).kid, next.kid);
    assert.equal((r.idb.record(r.base) as { current: string }).current, next.kid);
  } finally {
    ui.stop();
    await r.cloud.close();
  }
});

test("vm: a dead owner's token signs out by itself — nobody is asked about a key", async () => {
  const r = await keyRig(() => void 0);
  const sockets: WebSocket[] = [];
  const asked: string[] = [];
  const storage = storageOf({ "herdgate.token": "web-devicekey-token-the-gate-never-issued" });
  const ui = launch({ base: r.base, storage, sockets, idb: r.idb, confirm: (message) => (asked.push(message), true) });
  try {
    await until(() => storage.getItem("herdgate.token") === null, "the sign-out");
    assert.equal(ui.$("status").textContent, "signed out");
    await delay(100);
    assert.deepEqual(asked, [], "an automatic sign-out does not open a dialog");
    assert.equal(storage.getItem("herdgate.roomPairs"), null, "the pairings go, as before");
    await until(() => r.idb.record(r.base) === undefined, "the keys to go with them, unasked");
  } finally {
    ui.stop();
    await r.cloud.close();
  }
});

// static
// ---------------------------------------------------------------------------------------------

test("static: the key code keeps the rules — no innerHTML, no op:, nothing secret in a URL, a log or localStorage; the shell ships devicekey.js", () => {
  const app = codeOnly(read("src/web/app.js"));
  const dk = codeOnly(read("src/web/devicekey.js"));
  // innerHTML: the four mentions there were (all comments) and no assignment anywhere.
  assert.equal((read("src/web/app.js").match(/innerHTML/g) ?? []).length, 4);
  assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write/.test(app));
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(dk));
  // op: — the panel's allowlist gained nothing from the key work.
  assert.ok(!/op:\s*"[^"]*(key|sign|auth|challenge)/.test(app));
  // Nothing secret in a URL: the key paths add ?device= and ?kid= and nothing else.
  assert.ok(!/[?&](challenge|sig|signature|deviceSecret|secret|token|accountToken)=/.test(app));
  assert.ok(!/[?&][a-z]+=/i.test(dk), "devicekey.js builds no URL at all");
  // Nothing of the sign-in key in localStorage (it lives in IndexedDB) or in a log.
  assert.ok(!/localStorage/.test(dk), "devicekey.js never touches localStorage");
  assert.ok(!/localStorage\.(setItem|getItem)\([^)]*(state\.keys|signInKey|keyStore|\bsig\b|challenge)/.test(app));
  assert.ok(!/console\./.test(dk));
  assert.ok(!/console\.\w+\([^)]*(sig|challenge|deviceSecret|token|privateKey)/.test(app));
  // The private half never leaves: no JWK export of it, no `d` member, extractable never true.
  assert.ok(!/exportKey\(\s*["']jwk["']\s*,\s*[^)]*private/i.test(dk));
  assert.ok(!/"d"\s*:|\.d\b|extractable\s*:\s*true/.test(dk));
  // The page loads it before app.js, which takes exactly the three functions.
  assert.match(
    read("src/web/index.html"),
    /<script src="\/e2e\.js"[^>]*><\/script>\s*<script src="\/devicekey\.js" type="module"><\/script>\s*<script src="\/app\.js" type="module"><\/script>/,
  );
  for (const id of ["key-status", "key-create", "key-rotate", "key-only"]) assert.match(read("src/web/index.html"), new RegExp(`id="${id}"`), id);
  assert.match(read("src/web/app.js"), /import \{ newSignInKey, openStore, prove \} from "\/devicekey\.js";/);
  // The service worker shell and the two release-shape lists know the new file.
  assert.match(read("src/web/sw.js"), /"\/devicekey\.js"/);
  assert.match(read("test/npm-pack-boot.test.ts"), /"\/devicekey\.js"/);
  assert.match(read("test/web-admin.test.ts"), /"\/devicekey\.js"/);
  // The refusals app.js treats as "about the sign-in key" are exactly words the gate says on its key paths —
  // both ways: nothing invented here, and none of the gate's codes missing (the parser's "unsupported-alg",
  // not only the kill switch's "unsupported").
  const keyErrors = [...app.match(/const KEY_ERRORS = new Set\(\[([^\]]*)\]/)![1]!.matchAll(/"([a-z][a-z -]*)"/g)].map((m) => m[1]!);
  const gateText = read("src/cloud/legs/device.ts") + read("src/cloud/keys.ts"); // the leg says them, the parser names one
  for (const code of keyErrors) assert.ok(gateText.includes(`"${code}"`), `KEY_ERRORS names ${code}, which the gate never says`);
  for (const code of ["key-required", "last-credential", "rotate-on-a-new-connection", "kid-collision", "too-many-keys", "unsupported", "unsupported-alg", "bad-proof", "unknown challenge", "busy", "no-such-key", "bad-key", "kid-mismatch"]) {
    assert.ok(keyErrors.includes(code), `KEY_ERRORS is missing ${code}`);
  }
});
