/**
 * Device sign-in keys through a real gate (G2-1; contract docs/specs/2026-12-06-gate-device-key/
 * G2-device-key-core.md §3a hello/attach, §3c HTTP by signature, §3e rotation and revocation, §4 laws).
 *
 * A real cloud, real device sockets (secret, key, owner), real HTTP. The rules, not the plumbing:
 *
 *   - a key is attached only by proving possession with it, on a socket already authenticated as
 *     that device; the owner's socket is not a device (device-only);
 *   - a hello by key is challenge → proof → the same hello a password gets; every refusal strikes;
 *   - a signature over HTTP is bound to (device, kid, challenge, METHOD, path) and spent once;
 *   - rotation is two connections, and a key command never takes the device's last way in;
 *   - the log names devices and kids, never a challenge, signature, password or token.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";
import { startCloud, type CloudConfig } from "../src/cloud/gateway.ts";
import { authInput, kidOf, type SignPub } from "../src/cloud/keys.ts";
import { State } from "../src/cloud/stores.ts";
import { generateVapidKeys } from "../src/cloud/vapid.ts";
import type { Recv } from "./util2.ts";

const ACCOUNT = "device-key-account-tok";
const ACCOUNT2 = "device-key-second-account-tok";
const accounts = [
  { id: "a", name: "owner", token: ACCOUNT },
  { id: "b", name: "someone else", token: ACCOUNT2 },
];
/** One client key per test-chosen address, so strikes add up the way they do behind a trusted edge. */
const PROXY = { trustedProxy: true, realIpHeader: "X-Client-Ip" } as const;
const OWNER = { authorization: `Bearer ${ACCOUNT}` };
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/test-key-endpoint";

type Key = { pub: SignPub; kid: string; sign: (fields: string[]) => Promise<string> };

/** A fresh key pair the way a browser holds it: P-256, the private half not extractable, sign-only. */
async function newKey(): Promise<Key> {
  const pair = await globalThis.crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const jwk = (await globalThis.crypto.subtle.exportKey("jwk", pair.publicKey)) as { kty: "EC"; crv: "P-256"; x: string; y: string };
  const pub: SignPub = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y };
  return {
    pub,
    kid: kidOf(pub),
    sign: async (fields) => Buffer.from(await globalThis.crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, authInput(fields))).toString("base64url"),
  };
}

/** A device-leg socket, optionally with the headers a proxy would add; promise-based receive. */
class Sock {
  readonly ws: WebSocket;
  readonly #inbox: Recv[] = [];
  readonly #waiters: ((m: Recv) => void)[] = [];
  readonly #closed: (() => void)[] = [];
  #close: { code: number; reason: string } | null = null;
  constructor(url: string, headers: Record<string, string> = {}) {
    this.ws = new WebSocket(url, { headers });
    this.ws.on("error", () => {});
    this.ws.on("message", (d) => {
      const m = JSON.parse(String(d)) as Recv;
      const w = this.#waiters.shift();
      if (w) w(m);
      else this.#inbox.push(m);
    });
    this.ws.on("close", (code, reason) => {
      this.#close = { code, reason: String(reason) };
      for (const cb of this.#closed.splice(0)) cb();
    });
  }
  async send(m: Record<string, unknown>): Promise<void> {
    await new Promise<void>((res, rej) => {
      if (this.ws.readyState === WebSocket.OPEN) return res();
      this.ws.once("open", () => res());
      this.ws.once("error", rej);
      this.ws.once("unexpected-response", (_q, res) => rej(new Error(`HTTP ${res.statusCode}`)));
    });
    this.ws.send(JSON.stringify({ v: 1, ...m }));
  }
  next(timeoutMs = 5_000): Promise<Recv> {
    const hit = this.#inbox.shift();
    if (hit) return Promise.resolve(hit);
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error("no message in time")), timeoutMs);
      const onEarlyClose = (): void => {
        clearTimeout(t);
        res({ t: "_closed" });
      };
      if (this.#close) return onEarlyClose();
      this.#closed.push(onEarlyClose);
      this.#waiters.push((m) => {
        clearTimeout(t);
        res(m);
      });
    });
  }
  async expect(t: string, timeoutMs = 5_000): Promise<Recv> {
    for (;;) {
      const m = await this.next(timeoutMs);
      if (m.t === t) return m;
    }
  }
  /** The close (code + reason) this socket got, or is about to get — the gate's answer to a bad hello. */
  closedWith(): Promise<{ code: number; reason: string }> {
    if (this.#close) return Promise.resolve(this.#close);
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error("socket did not close")), 5_000);
      this.#closed.push(() => {
        clearTimeout(t);
        res(this.#close!);
      });
    });
  }
  close(): void {
    try { this.ws.close(); } catch { /* already gone */ }
  }
}

interface Rig {
  cloud: Awaited<ReturnType<typeof startCloud>>;
  base: string;
  wsUrl: string;
  logs: string[];
  dir: string;
  /** The state file the cloud opened. */
  path: string;
  /** Set when the rig was asked for a device born with a key (`State.addDevice(..., {signKey})`). */
  born: { id: string; secret: string; roomId: string } | null;
  close(): Promise<void>;
}

/** One cloud on a fresh state file. `born` writes a key-holding device into it before the cloud opens. */
async function rig(extra: Partial<CloudConfig> = {}, born?: { pub: SignPub; kid?: string }, prepare?: (path: string) => void): Promise<Rig> {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-device-key-"));
  const path = join(dir, "state.json");
  let bornRec: Rig["born"] = null;
  if (born) {
    const state = new State(accounts, path);
    const { room: rec } = state.addRoom("a", "host");
    // `kid` defaults to the key's own; given, it is a record whose kid names another key.
    const { device, secret } = state.addDevice(rec, "phone", "read", { kid: born.kid ?? kidOf(born.pub), alg: "ES256", pub: born.pub, at: new Date().toISOString() });
    bornRec = { id: device.id, secret, roomId: rec.id };
  }
  prepare?.(path);
  const logs: string[] = [];
  const cloud = await startCloud({ accounts, ...PROXY, ...extra, statePath: path, log: (l) => logs.push(l) });
  const base = `http://127.0.0.1:${cloud.port}`;
  return {
    cloud,
    base,
    wsUrl: base.replace("http", "ws") + "/v1/device/ws",
    logs,
    dir,
    path,
    born: bornRec,
    close: async () => {
      await cloud.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

async function call(path: string, init: RequestInit & { ip?: string } = {}): Promise<{ status: number; body: any; headers: Headers }> {
  const r = await fetch(path, { ...init, headers: { ...(init.headers ?? {}), ...(init.ip ? { "X-Client-Ip": init.ip } : {}) } });
  return { status: r.status, body: (await r.json().catch(() => null)) as any, headers: r.headers };
}
/** `[status, body]` — what the routes under test are judged on. */
const sb = async (path: string, init: RequestInit & { ip?: string } = {}): Promise<[number, any]> => {
  const r = await call(path, init);
  return [r.status, r.body];
};
const owner = (method: string, body?: unknown): RequestInit => ({ method, headers: { ...OWNER, "content-type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
const overview = async (r: Rig): Promise<any> => (await call(`${r.base}/v1/admin/overview`, { method: "GET", headers: OWNER })).body;
const deviceRow = (ov: any, id: string): any => ov.devices.find((d: { id: string }) => d.id === id);
const diskState = (r: Rig): { rooms: unknown[]; devices: any[] } => JSON.parse(readFileSync(r.path, "utf8"));

/** A room, through the pairing-code route (no agent needed for `read` devices). */
async function room(r: Rig): Promise<string> {
  const code = await call(`${r.base}/v1/agent/code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "host" }) });
  const approve = await call(`${r.base}/v1/agent/approve`, owner("POST", { code: code.body.code }));
  assert.equal(approve.status, 200, "the owner approves the code");
  return approve.body.roomId as string;
}

/** A paired device, the way the PWA does it: the owner's socket asks, `read` is granted at once. */
async function pair(r: Rig, roomId: string, name = "laptop"): Promise<{ id: string; secret: string }> {
  const sock = new Sock(r.wsUrl);
  await sock.send({ t: "hello", accountToken: ACCOUNT, name: "owner" });
  assert.equal((await sock.next()).t, "hello", "the owner's hello");
  await sock.send({ t: "pair.begin", roomId, name, scope: "read" });
  const granted = await sock.expect("pair.granted");
  sock.close();
  return { id: String((granted.device as { id: string }).id), secret: String(granted.deviceSecret) };
}

async function bySecret(r: Rig, id: string, secret: string, ip?: string): Promise<{ sock: Sock; hello: Recv }> {
  const sock = new Sock(r.wsUrl, ip ? { "X-Client-Ip": ip } : {});
  await sock.send({ t: "hello", device: id, deviceSecret: secret });
  const hello = await sock.next();
  return { sock, hello };
}

/** Hello by key, step one: the challenge is in hand for the test to answer — or to mishandle. */
async function byKeyStep(r: Rig, id: string, kid: string, ip?: string, resume?: unknown): Promise<{ sock: Sock; challenge: Recv }> {
  const sock = new Sock(r.wsUrl, ip ? { "X-Client-Ip": ip } : {});
  await sock.send({ t: "hello", device: id, kid, ...(resume !== undefined ? { resume } : {}) });
  const challenge = await sock.expect("hello.challenge");
  return { sock, challenge };
}
const helloSig = (key: Key, id: string, ch: Recv): Promise<string> => key.sign(["device.hello", id, key.kid, String(ch.challengeId), String(ch.challenge)]);
async function byKey(r: Rig, id: string, key: Key, opts: { ip?: string; resume?: unknown } = {}): Promise<{ sock: Sock; hello: Recv }> {
  const { sock, challenge } = await byKeyStep(r, id, key.kid, opts.ip, opts.resume);
  await sock.send({ t: "hello.prove", challengeId: challenge.challengeId, sig: await helloSig(key, id, challenge) });
  const hello = await sock.next();
  return { sock, hello };
}

async function askChallenge(sock: Sock, kid: string): Promise<Recv> {
  await sock.send({ t: "key.challenge", kid });
  return sock.expect("key.challenge");
}
/** `key.add` on an authenticated socket. `signer` defaults to the key being added (that is the rule);
 *  `kid`/`pub`/`alg` let a test send a key object that lies. */
async function keyAdd(sock: Sock, deviceId: string, ch: Recv, key: Key, opts: { signer?: Key; kid?: string; pub?: unknown; alg?: string; name?: string; challengeId?: unknown } = {}): Promise<Recv> {
  const kid = opts.kid ?? key.kid;
  const signer = opts.signer ?? key;
  const sig = await signer.sign(["key.add", deviceId, kid, String(ch.challengeId), String(ch.challenge)]);
  await sock.send({ t: "key.add", key: { kid, alg: opts.alg ?? "ES256", pub: opts.pub ?? key.pub }, ...(opts.name !== undefined ? { name: opts.name } : {}), challengeId: opts.challengeId ?? ch.challengeId, sig });
  return sock.next();
}
async function attach(sock: Sock, deviceId: string, key: Key, name?: string): Promise<Recv> {
  return keyAdd(sock, deviceId, await askChallenge(sock, key.kid), key, { name });
}

interface HttpChallenge {
  challengeId: string;
  challenge: string;
  alg?: string;
  expiresMs?: number;
}
async function httpChallenge(r: Rig, deviceId: string, kid: string, ip = "203.0.113.5"): Promise<HttpChallenge> {
  const [status, body] = await sb(`${r.base}/v1/auth/challenge?device=${encodeURIComponent(deviceId)}&kid=${encodeURIComponent(kid)}`, { ip });
  assert.equal(status, 200, `challenge: ${JSON.stringify(body)}`);
  return body as HttpChallenge;
}
/** The three headers a signed HTTP request carries; `over` lets a test sign for another method, path or key. */
async function signed(key: Key, deviceId: string, ch: { challengeId: string; challenge: string }, method: string, path: string, over: Partial<{ method: string; path: string; signer: Key }> = {}): Promise<Record<string, string>> {
  const signer = over.signer ?? key;
  return {
    "x-herdgate-key": key.kid,
    "x-herdgate-challenge": ch.challengeId,
    "x-herdgate-signature": await signer.sign(["device.http", deviceId, key.kid, ch.challengeId, ch.challenge, over.method ?? method, over.path ?? path]),
  };
}

test("device-key §3a: a paired device attaches a key by proving possession with it; the owner's socket is not a device; the roster says so", async () => {
  const r = await rig();
  try {
    const { id, secret } = await pair(r, await room(r));
    const key = await newKey();

    const ownerSock = new Sock(r.wsUrl);
    await ownerSock.send({ t: "hello", accountToken: ACCOUNT });
    await ownerSock.next();
    await ownerSock.send({ t: "key.challenge", kid: key.kid });
    assert.equal((await ownerSock.next()).code, "device-only", "sign-in keys belong to a device, not to the owner's token");
    ownerSock.close();

    const { sock } = await bySecret(r, id, secret);
    const added = await attach(sock, id, key, "Firefox trên laptop");
    assert.equal(added.t, "key.added", JSON.stringify(added));
    assert.equal(added.kid, key.kid);
    const keysOf = (m: Recv): { kid: string; name: string; at: string }[] => m.keys as { kid: string; name: string; at: string }[];
    assert.deepEqual(keysOf(added).map((k) => k.name), ["Firefox trên laptop"], "the name is kept; the public key is not echoed back");
    assert.match(keysOf(added)[0].at, /^\d{4}-/);
    assert.ok(r.logs.includes(`device ${id} attached key ${key.kid} (Firefox trên laptop)`), "one line: the device, the kid, the name");

    const again = await attach(sock, id, key, "Firefox trên laptop");
    assert.equal(again.t, "key.added", "attaching the same key again is idempotent");
    assert.equal(keysOf(again).length, 1);

    const row = deviceRow(await overview(r), id);
    assert.deepEqual(row.signKeys.map((k: { kid: string; name: string; lastUsedAt: unknown }) => [k.kid, k.name, k.lastUsedAt]), [[key.kid, "Firefox trên laptop", null]], "listed with kid and name; not used yet");
    assert.equal(row.keyOnly, false, "it still has its password");

    const roster = await call(`${r.base}/v1/devices?room=${row.roomId}`, { method: "GET", headers: OWNER });
    assert.equal(roster.body.devices[0].signKeys[0].kid, key.kid);
    assert.equal(roster.body.devices[0].keyOnly, false);

    const rec = diskState(r).devices.find((d) => d.id === id)!;
    assert.equal(rec.signKeys?.[0]?.kid, key.kid, "written down");
    assert.deepEqual(Object.keys(rec.signKeys[0].pub).sort(), ["crv", "kty", "x", "y"], "exactly four JWK members, no d");
    sock.close();
  } finally {
    await r.close();
  }
});

test("device-key §3a: shape errors are the client's mistake — named, not struck, the challenge not spent", async () => {
  const r = await rig();
  try {
    const { id, secret } = await pair(r, await room(r));
    const key = await newKey();
    const { sock } = await bySecret(r, id, secret);
    const ch = await askChallenge(sock, key.kid);
    // A dozen shape errors — more than the five strikes that block — then the same challenge still works.
    for (let i = 0; i < 4; i += 1) {
      assert.equal((await keyAdd(sock, id, ch, key, { alg: "EdDSA" })).code, "unsupported-alg");
      assert.equal((await keyAdd(sock, id, ch, key, { pub: { ...key.pub, key_ops: ["verify"] } })).code, "bad-key", "a JWK with key_ops is not taken");
      assert.equal((await keyAdd(sock, id, ch, key, { kid: "k_000000000000" })).code, "kid-mismatch", "the kid must be the hash of the public key");
    }
    assert.deepEqual(r.logs.filter((l) => /refused|blocked/.test(l)), [], "no strike for a client's mistake");
    const added = await keyAdd(sock, id, ch, key);
    assert.equal(added.t, "key.added", "the challenge quoted by every bad attempt was never spent");
    await sock.send({ t: "ping", n: 7 });
    assert.equal((await sock.next()).n, 7, "and the socket is still in good standing");
    sock.close();
  } finally {
    await r.close();
  }
});

test("device-key §3a: the proof is by the new key itself (bad-proof, struck); an unknown or used challenge is unknown challenge (struck); three keys at most", async () => {
  const r = await rig();
  try {
    const { id, secret } = await pair(r, await room(r));
    const [a, b, c, d] = [await newKey(), await newKey(), await newKey(), await newKey()];
    const { sock } = await bySecret(r, id, secret, "203.0.113.20");
    assert.equal((await attach(sock, id, a)).t, "key.added");

    const ch = await askChallenge(sock, a.kid);
    assert.equal((await keyAdd(sock, id, ch, a, { signer: b })).code, "bad-proof", "the challenge was for kid A; B signed");
    assert.ok(r.logs.includes("refused device 203.0.113.20 bad proof"), "said in the log's own words");
    assert.equal((await keyAdd(sock, id, { challengeId: "c_0000000000000000", challenge: "x" } as unknown as Recv, c)).code, "unknown challenge", "a challenge that was never issued");
    assert.equal((await keyAdd(sock, id, await askChallenge(sock, c.kid), c)).t, "key.added", "C is in");
    const chC = await askChallenge(sock, c.kid);
    assert.equal((await keyAdd(sock, id, chC, c)).t, "key.added", "an idempotent re-add spends its challenge like any other");
    assert.equal((await keyAdd(sock, id, chC, c)).code, "unknown challenge", "the same challenge twice");

    // 3 keys max: the fourth is refused before its challenge is touched.
    assert.equal((await attach(sock, id, d)).t, "key.added", "third key");
    const e = await newKey();
    const chE = await askChallenge(sock, a.kid);
    assert.equal((await keyAdd(sock, id, chE, e)).code, "too-many-keys", "a device holds at most three keys");
    assert.equal((await keyAdd(sock, id, chE, a)).t, "key.added", "the refusal came before the challenge was spent");
    assert.equal(deviceRow(await overview(r), id).signKeys.length, 3);
    assert.ok(!r.logs.some((l) => l.startsWith("blocked")), "three strikes on this address: refused, not yet blocked");
    sock.close();
  } finally {
    await r.close();
  }
});

test("device-key §3a: a stored kid that names another key is kid-collision — nothing stored over it, nothing struck", async () => {
  // A genuine 48-bit collision cannot be made to order, and a key object whose kid is not the hash of
  // its own pub is `kid-mismatch` first. So the record is built the way a collision would leave it in
  // the file: kid = hash(other), key = this one.
  const [key, other] = [await newKey(), await newKey()];
  const r = await rig({}, { pub: key.pub, kid: other.kid });
  try {
    const born = r.born!;
    const { sock } = await bySecret(r, born.id, born.secret, "203.0.113.21");
    assert.equal((await keyAdd(sock, born.id, await askChallenge(sock, other.kid), other)).code, "kid-collision", "the record under that kid holds another key");
    assert.equal(deviceRow(await overview(r), born.id).signKeys.map((k: { kid: string }) => k.kid).join(), other.kid, "the stored record is untouched");
    assert.deepEqual(r.logs.filter((l) => /refused|blocked/.test(l)), [], "a collision is nobody's attack: no strike");
    assert.equal((await keyAdd(sock, born.id, await askChallenge(sock, key.kid), key)).t, "key.added", "the same key under its true kid is a second record — the lie stays visible to the owner");
    sock.close();
  } finally {
    await r.close();
  }
});

test("device-key §3b: hello by key — challenge, proof, the usual hello; logged by key; still a device (no pairing); resume honoured", async () => {
  const key = await newKey();
  const r = await rig({}, { pub: key.pub });
  try {
    const born = r.born!;
    const first = await byKey(r, born.id, key, { ip: "203.0.113.30" });
    assert.equal(first.hello.t, "hello", JSON.stringify(first.hello));
    assert.equal((first.hello.device as { id: string }).id, born.id);
    assert.equal(first.hello.resumed, false);
    const stream = first.hello.stream as { gen: string; seq: number };
    assert.ok(stream?.gen, "the stream head is in the hello, as for a password");
    assert.ok(r.logs.includes(`device ${born.id} (owner) connected by key ${key.kid}`), "the log names the device and the kid");
    assert.ok(!r.logs.some((l) => l.includes("device key")), "the old wording (which meant the password) is gone");

    await first.sock.send({ t: "pair.begin", roomId: born.roomId, name: "intruder", scope: "read" });
    assert.equal((await first.sock.next()).code, "owner-only", "a key gets a device in — not the owner's powers");
    await first.sock.send({ t: "ping", n: 3 });
    assert.equal((await first.sock.next()).n, 3);
    first.sock.close();

    const ov = deviceRow(await overview(r), born.id);
    assert.notEqual(ov.signKeys[0].lastUsedAt, null, "the sign-in was noted");
    assert.equal(ov.keyOnly, false, "born with a password too (4b)");

    // Resume: the position from the first hello, read from the key hello's first message.
    const again = await byKey(r, born.id, key, { ip: "203.0.113.30", resume: { room: born.roomId, gen: stream.gen, seq: stream.seq } });
    assert.equal(again.hello.resumed, true, "the resume token rode the first hello, not hello.prove");
    assert.equal((again.hello.stream as { gen: string }).gen, stream.gen);
    again.sock.close();
  } finally {
    await r.close();
  }
});

test("device-key §3b: refused hellos — unknown kid, another key's proof, an unknown challenge, a replayed proof, a message in between — each struck; five block the sixth", async () => {
  const key = await newKey();
  const r = await rig({}, { pub: key.pub });
  try {
    const born = r.born!;
    const other = await newKey();
    const ip = "203.0.113.40";
    // 1. A kid the device does not hold.
    const s1 = new Sock(r.wsUrl, { "X-Client-Ip": ip });
    await s1.send({ t: "hello", device: born.id, kid: "k_000000000000" });
    assert.deepEqual(await s1.closedWith(), { code: 4001, reason: "unknown device key" });
    // 2. The right challenge, the wrong key.
    const s2 = await byKeyStep(r, born.id, key.kid, ip);
    await s2.sock.send({ t: "hello.prove", challengeId: s2.challenge.challengeId, sig: await helloSig(other, born.id, s2.challenge) });
    assert.deepEqual(await s2.sock.closedWith(), { code: 4001, reason: "bad proof" });
    // 3. A challenge that was never issued.
    const s3 = await byKeyStep(r, born.id, key.kid, ip);
    await s3.sock.send({ t: "hello.prove", challengeId: "c_0000000000000000", sig: await key.sign(["device.hello", born.id, key.kid, "c_0000000000000000", "nope"]) });
    assert.deepEqual(await s3.sock.closedWith(), { code: 4001, reason: "unknown challenge" });
    // 4. A good proof, replayed on a fresh socket: the challenge was spent by the first time.
    const s4 = await byKeyStep(r, born.id, key.kid, ip);
    const goodSig = await helloSig(key, born.id, s4.challenge);
    await s4.sock.send({ t: "hello.prove", challengeId: s4.challenge.challengeId, sig: goodSig });
    assert.equal((await s4.sock.next()).t, "hello");
    s4.sock.close();
    const s5 = await byKeyStep(r, born.id, key.kid, ip);
    await s5.sock.send({ t: "hello.prove", challengeId: s4.challenge.challengeId, sig: goodSig });
    assert.deepEqual(await s5.sock.closedWith(), { code: 4001, reason: "unknown challenge" });
    // 5. Anything but hello.prove while a challenge is open.
    const s6 = await byKeyStep(r, born.id, key.kid, ip);
    await s6.sock.send({ t: "ping", n: 1 });
    assert.deepEqual(await s6.sock.closedWith(), { code: 4001, reason: "bad hello" });
    const refused = r.logs.filter((l) => l.startsWith(`refused device ${ip}`)).map((l) => l.split(" ").slice(3).join(" "));
    assert.deepEqual(refused, ["unknown device key", "bad proof", "unknown challenge", "unknown challenge", "bad hello"], "each refusal said once, in its own words, with the client key");
    // Each of these named a device, so since G1 (2026-12-22) the block belongs to `device@address` and
    // not to the address: the device is out, its neighbours behind the same carrier NAT are not. The
    // address-wide block is the one a hello that names nobody earns (strike-scope.test.ts).
    assert.ok(r.logs.some((l) => l.includes(`blocked ${born.id}@${ip} for 60s after 5 failed hellos`)), `the fifth strike blocks the device: ${JSON.stringify(r.logs.filter((l) => l.startsWith("blocked ")))}`);

    // 6. The blocked device: out even with the right shape now, while the address itself still upgrades.
    const seventh = new Sock(r.wsUrl, { "X-Client-Ip": ip });
    await seventh.send({ t: "hello", device: born.id, kid: key.kid });
    assert.equal((await seventh.closedWith()).reason, "blocked", "the device that earned the strikes is refused");
    // ...and another address is untouched.
    const fine = await byKey(r, born.id, key, { ip: "203.0.113.41" });
    assert.equal(fine.hello.t, "hello");
    fine.sock.close();
  } finally {
    await r.close();
  }
});

test("device-key §3b: a challenge expires (keyChallengeTtlMs); the proof that comes late is unknown challenge", async () => {
  const key = await newKey();
  const r = await rig({ keyChallengeTtlMs: 60 }, { pub: key.pub });
  try {
    const born = r.born!;
    const { sock, challenge } = await byKeyStep(r, born.id, key.kid, "203.0.113.45");
    assert.equal(challenge.expiresMs, 60, "the hello says how long it has");
    await new Promise((res) => setTimeout(res, 250));
    await sock.send({ t: "hello.prove", challengeId: challenge.challengeId, sig: await helloSig(key, born.id, challenge) });
    assert.deepEqual(await sock.closedWith(), { code: 4001, reason: "unknown challenge" });
    // A fresh one is fine: only the live are counted against the ceiling.
    const ok = await byKey(r, born.id, key, { ip: "203.0.113.45" });
    assert.equal(ok.hello.t, "hello");
    ok.sock.close();
  } finally {
    await r.close();
  }
});

test("device-key §3b: secret and kid together take the secret path; a key-only device refuses its old password and takes the key", async () => {
  const r = await rig();
  try {
    const { id, secret } = await pair(r, await room(r));
    const key = await newKey();
    const s1 = await bySecret(r, id, secret);
    assert.equal((await attach(s1.sock, id, key)).t, "key.added");
    s1.sock.close();
    // Both credentials offered: the password is checked first, and the key is not what the log says.
    const both = new Sock(r.wsUrl);
    await both.send({ t: "hello", device: id, deviceSecret: secret, kid: key.kid });
    assert.equal((await both.next()).t, "hello");
    assert.ok(r.logs.includes(`device ${id} (owner, device secret) connected`), "the wording that used to say \"device key\" for a password");
    both.close();
    // Key-only: from a fresh connection (the one that added the key may not drop the secret — §3e).
    const s2 = await bySecret(r, id, secret);
    await s2.sock.send({ t: "secret.drop" });
    assert.deepEqual(await s2.sock.next(), { t: "secret.dropped", keyOnly: true, v: 1 });
    assert.ok(r.logs.includes(`device ${id} dropped its secret (key-only)`));
    const row = deviceRow(await overview(r), id);
    assert.equal(row.keyOnly, true);
    assert.equal((await call(`${r.base}/v1/devices?room=${row.roomId}`, { method: "GET", headers: OWNER })).body.devices[0].keyOnly, true);
    s2.sock.close();

    const old = new Sock(r.wsUrl);
    await old.send({ t: "hello", device: id, deviceSecret: secret });
    assert.deepEqual(await old.closedWith(), { code: 4001, reason: "unknown device credentials" }, "the password is dead");
    const byKeyNow = await byKey(r, id, key);
    assert.equal(byKeyNow.hello.t, "hello", "the key still gets in");
    byKeyNow.sock.close();
    // And over HTTP: the dead password is no credential; the key is.
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: { "x-herdgate-secret": secret } }))[0], 401);
    const ch = await httpChallenge(r, id, key.kid);
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: await signed(key, id, ch, "GET", "/v1/device/sshkey") }))[0], 200);
    const rec = diskState(r).devices.find((d) => d.id === id)!;
    assert.equal(rec.secretHash, undefined, "the hash is gone from disk, not blanked");
    assert.equal(rec.signKeys?.length, 1);
  } finally {
    await r.close();
  }
});

test("device-key §3c: HTTP by signature on both routes — bound to method, path and key, spent once; password and owner paths unchanged", async () => {
  const r = await rig({ push: { keys: generateVapidKeys(), sub: "mailto:test@herdgate.invalid" } });
  try {
    const { id, secret } = await pair(r, await room(r));
    const [key, other] = [await newKey(), await newKey()];
    const s = await bySecret(r, id, secret);
    assert.equal((await attach(s.sock, id, key)).t, "key.added");
    s.sock.close();

    const ip = "203.0.113.50";
    const ch = await httpChallenge(r, id, key.kid, ip);
    assert.deepEqual([ch.alg, ch.challenge.length, ch.expiresMs], ["ES256", 43, 30_000]);
    const asked = await fetch(`${r.base}/v1/auth/challenge?device=${id}&kid=${key.kid}`, { headers: { "X-Client-Ip": ip } });
    assert.equal(asked.headers.get("cache-control"), "no-store", "a challenge is never cached");
    await asked.arrayBuffer();

    // GET sshkey by signature — once.
    const get = { method: "GET", headers: await signed(key, id, ch, "GET", "/v1/device/sshkey"), ip };
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, get))[0], 200);
    assert.deepEqual(await sb(`${r.base}/v1/device/sshkey?device=${id}`, get), [401, { error: "bad key proof" }], "the same three headers again: spent");
    // Spent by a bad proof as much as by a good one: the proof that quoted it right is still late.
    const chSpent = await httpChallenge(r, id, key.kid, ip);
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: await signed(key, id, chSpent, "GET", "/v1/device/sshkey", { path: "/v1/device/push" }), ip }))[0], 401, "signed for another path");
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: await signed(key, id, chSpent, "GET", "/v1/device/sshkey"), ip }))[0], 401, "one use, whatever the proof");
    // Bound to the method and the key — each refusal struck, in the log's own words.
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: await signed(key, id, await httpChallenge(r, id, key.kid, ip), "GET", "/v1/device/sshkey", { method: "POST" }), ip }))[0], 401, "signed for another method");
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: await signed(key, id, await httpChallenge(r, id, key.kid, ip), "GET", "/v1/device/sshkey", { signer: other }), ip }))[0], 401, "signed by another key");
    assert.deepEqual(r.logs.filter((l) => l.startsWith(`refused device ${ip}`)).map((l) => l.split(" ").slice(3).join(" ")), ["unknown challenge", "bad proof", "unknown challenge", "bad proof", "bad proof"], "each refusal said once, with the client key");
    // That is the fifth strike on this address: from here it is 429, whichever credential it brings.
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: { "x-herdgate-secret": secret }, ip }))[0], 429, "and the fifth blocked that client");
    const ip2 = "203.0.113.51";
    // From elsewhere a right one is a right one.
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: await signed(key, id, await httpChallenge(r, id, key.kid, ip2), "GET", "/v1/device/sshkey"), ip: ip2 }))[0], 200);

    // POST push by signature, then DELETE it the same way.
    const ch3 = await httpChallenge(r, id, key.kid, ip2);
    assert.deepEqual(await sb(`${r.base}/v1/device/push`, { method: "POST", headers: { "content-type": "application/json", ...(await signed(key, id, ch3, "POST", "/v1/device/push")) }, body: JSON.stringify({ device: id, endpoint: ENDPOINT }), ip: ip2 }), [200, { ok: true }]);
    assert.equal(deviceRow(await overview(r), id).push, true);
    const ch4 = await httpChallenge(r, id, key.kid, ip2);
    assert.equal((await sb(`${r.base}/v1/device/push`, { method: "DELETE", headers: { "content-type": "application/json", ...(await signed(key, id, ch4, "DELETE", "/v1/device/push")) }, body: JSON.stringify({ device: id }), ip: ip2 }))[0], 200);
    assert.equal(deviceRow(await overview(r), id).push, false, "the subscription is gone");

    // The two old identities, exactly as before.
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: { "x-herdgate-secret": secret }, ip: ip2 }))[0], 200, "password, in the header");
    assert.equal((await sb(`${r.base}/v1/device/push`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ device: id, deviceSecret: secret }), ip: ip2 }))[0], 200, "password, in the body");
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: { "x-herdgate-secret": "wrong", ...OWNER }, ip: ip2 }))[0], 200, "a wrong password with the owner's token is the owner's request");
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: { "x-herdgate-secret": "wrong" }, ip: ip2 }))[0], 401, "a wrong password alone is nobody");
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: OWNER, ip: ip2 }))[0], 200, "the owner alone");
    // ...and the owner of another account is not this device's owner.
    const foreign = await pair(r, deviceRow(await overview(r), id).roomId);
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${foreign.id}`, { headers: { authorization: `Bearer ${ACCOUNT2}` }, ip: ip2 }))[0], 403, "someone else's token, not their device");
    // Key headers naming a key the device does not hold: refused, not fallen through to the owner.
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${foreign.id}`, { headers: { "x-herdgate-key": key.kid, "x-herdgate-challenge": "c_x", "x-herdgate-signature": "x", ...OWNER }, ip: ip2 }))[0], 401);
  } finally {
    await r.close();
  }
});

test("device-key §3c: an unknown (device, kid) pair is 404 and struck — a known device's probes block it; an unknown device's block the address", async () => {
  const r = await rig();
  try {
    const roomId = await room(r);
    const { id } = await pair(r, roomId);
    const { id: other } = await pair(r, roomId, "other");
    const key = await newKey(); // never attached: (id, kid) is an unknown pair
    const ip = "203.0.113.61";
    for (let i = 0; i < 5; i += 1) {
      assert.deepEqual(await sb(`${r.base}/v1/auth/challenge?device=${id}&kid=${key.kid}`, { ip }), [404, { error: "no such device key" }], `probe ${i + 1}`);
    }
    assert.equal(r.logs.filter((l) => l === `refused device ${ip} unknown device key`).length, 5, "each probe refused in the log");
    assert.ok(r.logs.some((l) => l === `blocked ${id}@${ip} for 60s after 5 failed hellos`), "the fifth strike blocks the device, not the address");
    assert.equal((await sb(`${r.base}/v1/auth/challenge?device=${id}&kid=${key.kid}`, { ip }))[0], 429, "the device that earned the strikes is blocked at this address");
    assert.deepEqual(await sb(`${r.base}/v1/auth/challenge?device=${other}&kid=${key.kid}`, { ip }), [404, { error: "no such device key" }], "another device behind the same address is merely refused");
    // An unknown device names nobody: that probe chain still belongs to the address.
    const ipUnknown = "203.0.113.63";
    for (let i = 0; i < 5; i += 1) {
      assert.deepEqual(await sb(`${r.base}/v1/auth/challenge?device=d_nope&kid=${key.kid}`, { ip: ipUnknown }), [404, { error: "no such device key" }], `unknown-device probe ${i + 1}`);
    }
    assert.ok(r.logs.some((l) => l === `blocked ${ipUnknown} for 60s after 5 failed hellos`), "an unknown device blocks the address");
    assert.equal((await sb(`${r.base}/v1/auth/challenge?device=${other}&kid=${key.kid}`, { ip: ipUnknown }))[0], 429, "the address is blocked for every caller");
    assert.equal((await sb(`${r.base}/v1/auth/challenge?device=${id}&kid=${key.kid}`, { ip: "203.0.113.62" }))[0], 404, "another address: not blocked, still no such key");
    assert.equal((await sb(`${r.base}/v1/auth/challenge?device=${id}&kid=${key.kid}`, { method: "POST", ip: "203.0.113.62" }))[0], 405);
  } finally {
    await r.close();
  }
});

test("device-key §3c: a device's HTTP and key.add failures block that device at the address, not its neighbours (G1)", async () => {
  const r = await rig();
  try {
    const roomId = await room(r);
    const a = await pair(r, roomId, "phone-a");
    const b = await pair(r, roomId, "phone-b");
    const [ka, kb] = [await newKey(), await newKey()];
    const sa = await bySecret(r, a.id, a.secret);
    assert.equal((await attach(sa.sock, a.id, ka)).t, "key.added");
    sa.sock.close();
    const sb2 = await bySecret(r, b.id, b.secret);
    assert.equal((await attach(sb2.sock, b.id, kb)).t, "key.added");
    sb2.sock.close();

    // Five bad proofs by signature for A at one address: each takes a challenge and signs with the wrong key.
    const ip = "203.0.113.55";
    for (let i = 0; i < 5; i += 1) {
      const ch = await httpChallenge(r, a.id, ka.kid, ip);
      const headers = await signed(ka, a.id, ch, "GET", "/v1/device/sshkey", { signer: kb });
      assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${a.id}`, { headers, ip }))[0], 401, `bad proof ${i + 1}`);
    }
    assert.ok(r.logs.some((l) => l === `blocked ${a.id}@${ip} for 60s after 5 failed hellos`), "the fifth strike blocks the device at this address");
    assert.ok(!r.logs.some((l) => l === `blocked ${ip} for 60s after 5 failed hellos`), "the address itself is not blocked");
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${a.id}`, { headers: { "x-herdgate-secret": a.secret }, ip }))[0], 429, "the blocked device is out at this address, whatever credential it brings");
    const chB = await httpChallenge(r, b.id, kb.kid, ip);
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${b.id}`, { headers: await signed(kb, b.id, chB, "GET", "/v1/device/sshkey"), ip }))[0], 200, "a neighbour on the same address is unaffected over HTTP");
    const hb = await byKey(r, b.id, kb, { ip });
    assert.equal(hb.hello.t, "hello", "…and over the websocket leg");
    hb.sock.close();

    // A key.add failure names its device too: A's socket earns A@address, and a new hello for A is blocked there.
    const ip2 = "203.0.113.56";
    const sockA = await bySecret(r, a.id, a.secret, ip2);
    for (let i = 0; i < 5; i += 1) {
      const res = await keyAdd(sockA.sock, a.id, { challengeId: "c_0000000000000000", challenge: "x" } as unknown as Recv, ka);
      assert.equal(res.code, "unknown challenge", `key.add ${i + 1}`);
    }
    assert.ok(r.logs.some((l) => l === `blocked ${a.id}@${ip2} for 60s after 5 failed hellos`), "the key.add strikes belong to the device at that address");
    assert.ok(!r.logs.some((l) => l === `blocked ${ip2} for 60s after 5 failed hellos`), "the key.add failures do not block the address");
    const againA = new Sock(r.wsUrl, { "X-Client-Ip": ip2 });
    await againA.send({ t: "hello", device: a.id, deviceSecret: a.secret });
    assert.equal((await againA.closedWith()).reason, "blocked", "the device that earned them is out at that address");
    const fineB = await bySecret(r, b.id, b.secret, ip2);
    assert.equal(fineB.hello.t, "hello", "its neighbour behind the same address still gets in");
    fineB.sock.close();
    sockA.sock.close();

    const blocked = (await overview(r)).gate.blocked.map((x: { key: string }) => x.key);
    assert.ok(blocked.includes(`${a.id}@${ip}`) && blocked.includes(`${a.id}@${ip2}`), "the overview lists the device scopes");
    assert.ok(!blocked.includes(ip) && !blocked.includes(ip2), "no bare address was blocked by a device-named failure");
  } finally {
    await r.close();
  }
});

test("device-key §3c: a challenge is bound to its channel — HTTP's cannot finish a websocket hello, the websocket's cannot sign a request", async () => {
  const key = await newKey();
  const r = await rig({}, { pub: key.pub });
  try {
    const born = r.born!;
    // HTTP challenge, websocket proof.
    const http = await httpChallenge(r, born.id, key.kid, "203.0.113.70");
    const ws = await byKeyStep(r, born.id, key.kid, "203.0.113.71");
    await ws.sock.send({ t: "hello.prove", challengeId: http.challengeId, sig: await key.sign(["device.hello", born.id, key.kid, http.challengeId, http.challenge]) });
    assert.deepEqual(await ws.sock.closedWith(), { code: 4001, reason: "unknown challenge" });
    // Websocket challenge, HTTP request — which spends it.
    const s = await bySecret(r, born.id, born.secret);
    const ch = await askChallenge(s.sock, key.kid);
    const headers = { "x-herdgate-key": key.kid, "x-herdgate-challenge": String(ch.challengeId), "x-herdgate-signature": await key.sign(["device.http", born.id, key.kid, String(ch.challengeId), String(ch.challenge), "GET", "/v1/device/sshkey"]) };
    assert.deepEqual(await sb(`${r.base}/v1/device/sshkey?device=${born.id}`, { headers, ip: "203.0.113.72" }), [401, { error: "bad key proof" }]);
    assert.equal((await keyAdd(s.sock, born.id, ch, key)).code, "unknown challenge", "and it is gone for the socket that asked for it");
    s.sock.close();
  } finally {
    await r.close();
  }
});

test("device-key §3e: rotation is two connections, and a key command never takes the last way in", async () => {
  const r = await rig();
  try {
    const roomId = await room(r);
    const { id, secret } = await pair(r, roomId);
    const { id: bareId, secret: bareSecret } = await pair(r, roomId, "no keys");
    const key = await newKey();
    const rotate = "rotate-on-a-new-connection";

    // A device with no key cannot drop its password.
    const bare = await bySecret(r, bareId, bareSecret);
    await bare.sock.send({ t: "secret.drop" });
    assert.equal((await bare.sock.next()).code, "key-required");
    bare.sock.close();

    // The socket that added the key may neither remove one nor drop the password...
    const s1 = await bySecret(r, id, secret);
    assert.equal((await attach(s1.sock, id, key)).t, "key.added");
    await s1.sock.send({ t: "key.remove", kid: key.kid });
    assert.equal((await s1.sock.next()).code, rotate);
    await s1.sock.send({ t: "secret.drop" });
    assert.equal((await s1.sock.next()).code, rotate);
    s1.sock.close();

    // ...a new one may remove it (the password remains)...
    const s2 = await bySecret(r, id, secret);
    await s2.sock.send({ t: "key.remove", kid: "k_000000000000" });
    assert.equal((await s2.sock.next()).code, "no-such-key");
    await s2.sock.send({ t: "key.remove", kid: key.kid });
    const removed = await s2.sock.next();
    assert.deepEqual([removed.t, removed.kid, removed.keys], ["key.removed", key.kid, []]);
    assert.ok(r.logs.includes(`device ${id} removed key ${key.kid}`));
    assert.equal(deviceRow(await overview(r), id).signKeys.length, 0);
    // ...but then has no key to become key-only with.
    await s2.sock.send({ t: "secret.drop" });
    assert.equal((await s2.sock.next()).code, "key-required");
    assert.equal((await attach(s2.sock, id, key)).t, "key.added", "re-attached on this socket — which therefore cannot drop the secret either");
    await s2.sock.send({ t: "secret.drop" });
    assert.equal((await s2.sock.next()).code, rotate);
    s2.sock.close();

    // A third connection makes it key-only...
    const s3 = await bySecret(r, id, secret);
    await s3.sock.send({ t: "secret.drop" });
    assert.equal((await s3.sock.next()).t, "secret.dropped");
    await s3.sock.send({ t: "secret.drop" });
    assert.equal((await s3.sock.next()).t, "secret.dropped", "idempotent once key-only");
    // ...and from then on the last key stays, by socket...
    await s3.sock.send({ t: "key.remove", kid: key.kid });
    assert.equal((await s3.sock.next()).code, "last-credential");
    s3.sock.close();
    const s4 = await byKey(r, id, key);
    await s4.sock.send({ t: "key.remove", kid: key.kid });
    assert.equal((await s4.sock.next()).code, "last-credential");
    s4.sock.close();
    // ...and by the owner: that is what revoking is for.
    assert.deepEqual(await sb(`${r.base}/v1/device/signkey`, owner("DELETE", { device: id, kid: key.kid })), [409, { error: "last credential: revoke the device instead" }]);
    assert.equal(deviceRow(await overview(r), id).keyOnly, true);
    assert.equal(deviceRow(await overview(r), id).signKeys.length, 1);
  } finally {
    await r.close();
  }
});

test("device-key §3e: the owner forgets a key (DELETE /v1/device/signkey) — owner only, DELETE only, a real kid only; a live by-key socket stays up, but the key is no way back in", async () => {
  const r = await rig();
  try {
    const { id, secret } = await pair(r, await room(r));
    const key = await newKey();
    const s = await bySecret(r, id, secret);
    assert.equal((await attach(s.sock, id, key)).t, "key.added");
    s.sock.close();
    const url = `${r.base}/v1/device/signkey`;
    assert.equal((await sb(url, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ device: id, kid: key.kid }) }))[0], 401, "the owner's token");
    assert.equal((await sb(url, owner("POST", { device: id, kid: key.kid })))[0], 405, "DELETE only");
    assert.equal((await sb(url, owner("DELETE", { device: id, kid: "k_000000000000" })))[0], 404, "no such key");
    assert.equal((await sb(url, owner("DELETE", { device: "d_nope", kid: key.kid })))[0], 404, "no such device");
    // A socket that got in by this key stays in (the gate does not chase a live session); it cannot get back in.
    const live = await byKey(r, id, key);
    assert.equal(live.hello.t, "hello");
    assert.deepEqual(await sb(url, owner("DELETE", { device: id, kid: key.kid })), [200, { ok: true, signKeys: [] }]);
    assert.ok(r.logs.includes(`device ${id} removed key ${key.kid} by owner`));
    await live.sock.send({ t: "ping", n: 1 });
    assert.equal((await live.sock.next()).n, 1, "the live session carries on");
    live.sock.close();
    const back = new Sock(r.wsUrl);
    await back.send({ t: "hello", device: id, kid: key.kid });
    assert.deepEqual(await back.closedWith(), { code: 4001, reason: "unknown device key" });
    const row = deviceRow(await overview(r), id);
    assert.equal(row.signKeys.length, 0);
    assert.equal((await call(`${r.base}/v1/devices?room=${row.roomId}`, { method: "GET", headers: OWNER })).body.devices.find((d: { id: string }) => d.id === id).signKeys.length, 0);
    assert.equal(diskState(r).devices.find((d) => d.id === id)?.signKeys, undefined, "an empty list is not left behind on disk");
  } finally {
    await r.close();
  }
});

test("device-key §3e: revoking a device takes its keys with it — the by-key socket is kicked and the key is no way in", async () => {
  const key = await newKey();
  const r = await rig({}, { pub: key.pub });
  try {
    const born = r.born!;
    const live = await byKey(r, born.id, key);
    assert.equal(live.hello.t, "hello");
    const kicked = live.sock.closedWith();
    assert.equal((await sb(`${r.base}/v1/device/revoke`, owner("POST", { device: born.id })))[0], 200);
    assert.deepEqual(await kicked, { code: 4001, reason: "revoked" });
    const again = new Sock(r.wsUrl);
    await again.send({ t: "hello", device: born.id, kid: key.kid });
    assert.deepEqual(await again.closedWith(), { code: 4001, reason: "unknown device key" });
    assert.equal(deviceRow(await overview(r), born.id), undefined);
    assert.equal((await sb(`${r.base}/v1/auth/challenge?device=${born.id}&kid=${key.kid}`, { ip: "203.0.113.80" }))[0], 404);
    assert.equal(diskState(r).devices.length, 0, "the record, keys and all, is gone");
  } finally {
    await r.close();
  }
});

test("device-key §4.7: the log names devices and kids — never a challenge, a signature, a password or a token", async () => {
  const r = await rig({ push: { keys: generateVapidKeys(), sub: "mailto:test@herdgate.invalid" } });
  const secrets = new Set<string>([ACCOUNT, ACCOUNT2]);
  try {
    const { id, secret } = await pair(r, await room(r));
    secrets.add(secret);
    const [key, other] = [await newKey(), await newKey()];
    const s = await bySecret(r, id, secret);
    const ch = await askChallenge(s.sock, key.kid);
    secrets.add(String(ch.challenge));
    assert.equal((await keyAdd(s.sock, id, ch, key, { signer: other })).code, "bad-proof");
    const ch2 = await askChallenge(s.sock, key.kid);
    secrets.add(String(ch2.challenge));
    assert.equal((await keyAdd(s.sock, id, ch2, key)).t, "key.added");
    s.sock.close();
    const step = await byKeyStep(r, id, key.kid, "203.0.113.90");
    secrets.add(String(step.challenge.challenge));
    const sig = await helloSig(key, id, step.challenge);
    secrets.add(sig);
    await step.sock.send({ t: "hello.prove", challengeId: step.challenge.challengeId, sig });
    await step.sock.next();
    await step.sock.send({ t: "secret.drop" });
    assert.equal((await step.sock.next()).t, "secret.dropped", "a by-key socket may drop the password: it added nothing");
    step.sock.close();
    const hc = await httpChallenge(r, id, key.kid, "203.0.113.91");
    secrets.add(hc.challenge);
    const hs = await signed(key, id, hc, "GET", "/v1/device/sshkey");
    secrets.add(hs["x-herdgate-signature"]);
    await sb(`${r.base}/v1/device/sshkey?device=${id}`, { headers: hs, ip: "203.0.113.91" });
    await sb(`${r.base}/v1/device/signkey`, owner("DELETE", { device: id, kid: key.kid }));
    await sb(`${r.base}/v1/device/revoke`, owner("POST", { device: id }));

    const lines = r.logs.filter((l) => !l.startsWith("gate started"));
    assert.ok(lines.length >= 8, `the flow was logged: ${lines.length} lines`);
    for (const line of lines) {
      for (const v of secrets) assert.ok(!line.includes(v), `a secret reached the log: "${line.slice(0, 80)}…"`);
      assert.ok(!/[A-Za-z0-9_-]{43}/.test(line), `a 32-byte base64url value (a challenge) in: "${line.slice(0, 80)}"`);
    }
    assert.ok(lines.some((l) => l.includes("connected by key")), "and the lines that should be there are");
  } finally {
    await r.close();
  }
});

test("device-key §4.6: the emergency switch — deviceKeys off: a key hello is a bad hello, key.* unsupported, /v1/auth/challenge 404; passwords and tokens as before", async () => {
  const key = await newKey();
  const r = await rig({ deviceKeys: false }, { pub: key.pub });
  try {
    const born = r.born!;
    const k = new Sock(r.wsUrl);
    await k.send({ t: "hello", device: born.id, kid: key.kid });
    assert.deepEqual(await k.closedWith(), { code: 4001, reason: "bad hello" });
    const { sock, hello } = await bySecret(r, born.id, born.secret);
    assert.equal(hello.t, "hello", "the password path is untouched");
    await sock.send({ t: "key.challenge", kid: key.kid });
    assert.equal((await sock.next()).code, "unsupported");
    await sock.send({ t: "key.remove", kid: key.kid });
    assert.equal((await sock.next()).code, "unsupported");
    await sock.send({ t: "secret.drop" });
    assert.equal((await sock.next()).code, "unsupported");
    sock.close();
    const plain = await fetch(`${r.base}/v1/auth/challenge?device=${born.id}&kid=${key.kid}`, { headers: { "X-Client-Ip": "203.0.113.99" } });
    assert.equal(plain.status, 404, "the route is not there");
    // Signature headers are ignored: the request falls to the owner's token, or is nobody's.
    const fake = { challengeId: "c_x", challenge: "y" };
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${born.id}`, { headers: { ...OWNER, ...(await signed(key, born.id, fake, "GET", "/v1/device/sshkey")) }, ip: "203.0.113.98" }))[0], 200);
    assert.equal((await sb(`${r.base}/v1/device/sshkey?device=${born.id}`, { headers: await signed(key, born.id, fake, "GET", "/v1/device/sshkey"), ip: "203.0.113.98" }))[0], 401);
    const struck = r.logs.filter((l) => /refused|blocked/.test(l));
    assert.deepEqual(struck.map((l) => l.replace(/device \S+ /, "device <key> ")), ["refused device <key> bad hello"], "nothing struck but the bad hello");
  } finally {
    await r.close();
  }
});

test("device-key: a state file from before keys loads as-is (password only); the kid has a shape on the wire; any well-shaped kid gets a challenge", async () => {
  const key = await newKey();
  // The file as a pre-G2 gate would have left it: the device, no signKeys anywhere.
  const r = await rig({}, { pub: key.pub }, (path) => {
    const before = JSON.parse(readFileSync(path, "utf8")) as { devices: { signKeys?: unknown }[] };
    for (const d of before.devices) delete d.signKeys;
    writeFileSync(path, JSON.stringify(before));
  });
  try {
    const born = r.born!;
    const { sock, hello } = await bySecret(r, born.id, born.secret);
    assert.equal(hello.t, "hello", "a device from before keys still gets in");
    await sock.send({ t: "secret.drop" });
    assert.equal((await sock.next()).code, "key-required");
    await sock.send({ t: "key.challenge", kid: "not-a-kid" });
    assert.equal((await sock.next()).code, "bad-key", "the kid has a shape");
    await sock.send({ t: "key.challenge", kid: "k_0123456789ab" });
    assert.equal((await sock.next()).t, "key.challenge", "a challenge for any well-shaped kid — the add is what proves it");
    const row = deviceRow(await overview(r), born.id);
    assert.deepEqual([row.signKeys, row.keyOnly], [[], false]);
    // And the key that was born into the file is gone with the rewrite: a hello by it is refused.
    const k = new Sock(r.wsUrl);
    await k.send({ t: "hello", device: born.id, kid: key.kid });
    assert.deepEqual(await k.closedWith(), { code: 4001, reason: "unknown device key" });
    sock.close();
  } finally {
    await r.close();
  }
});

test("device-key: challenge ceilings on the wire — 8 pending per (device, asker) is busy; a closed socket's unused challenges come back", async () => {
  const r = await rig();
  try {
    const { id, secret } = await pair(r, await room(r));
    const ip = "203.0.113.100";
    const s1 = await bySecret(r, id, secret, ip);
    for (let i = 0; i < 8; i += 1) assert.equal((await askChallenge(s1.sock, "k_0123456789ab")).t, "key.challenge", `${i + 1}/8`);
    await s1.sock.send({ t: "key.challenge", kid: "k_0123456789ab" });
    assert.equal((await s1.sock.next()).code, "busy", "the ninth, unanswered, is one too many");
    s1.sock.close();
    await new Promise((res) => setTimeout(res, 50));
    const s2 = await bySecret(r, id, secret, ip);
    assert.equal((await askChallenge(s2.sock, "k_0123456789ab")).t, "key.challenge", "the closed socket's challenges went back with it");
    s2.sock.close();
  } finally {
    await r.close();
  }
});
