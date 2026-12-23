/**
 * Pairing a new browser by phone (G2-3a; contract docs/specs/2026-12-06-gate-device-key/
 * G2-device-key-core.md §3b third hello, §3d and its table, laws 4/6/7) through a real gate.
 *
 * A browser that has never paired proves a key it has just made (a third hello), proposes to join a
 * room, and an `act` device of that room types the code shown on the browser's screen and approves
 * with one of its own registered keys. The rules, not the plumbing:
 *
 *   - the offer reaches exactly the room's online `act` devices, and never carries the code;
 *   - the browser is born `password+key`, told both once, and let go; it comes back on a device hello;
 *   - `act` still asks the host — a phone's approval replaces the owner's token, nothing more;
 *   - every refusal of a phone's approve/deny is a `pair.refused` with the table's reason; a bad
 *     proof strikes;
 *   - the proposer's socket is never a device connection: it may only propose (once) and ping;
 *   - the log names offers, devices and keys — never a code, signature, challenge or password.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
import { startCloud, type CloudConfig } from "../src/cloud/gateway.ts";
import { authInput, kidOf, type SignPub } from "../src/cloud/keys.ts";
import type { Recv } from "./util2.ts";

const ACCOUNT = "device-pair-phone-account-tok";
const accounts = [{ id: "a", name: "owner", token: ACCOUNT }];
/** One client key per test-chosen address, so strikes add up the way they do behind a trusted edge. */
const PROXY = { trustedProxy: true, realIpHeader: "X-Client-Ip" } as const;
const OWNER = { authorization: `Bearer ${ACCOUNT}` };
/** The browser's address in every test unless it says otherwise; `approvers` and strikes key on it. */
const BROWSER_IP = "203.0.113.9";
const PHONE_IP = "203.0.113.10";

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
  /** Messages an `expect` stepped over: kept, not lost — a later `expect` or `drain` still sees them. */
  readonly #skipped: Recv[] = [];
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
      // A socket the gate already closed never opens again: say so, do not wait.
      if (this.ws.readyState === WebSocket.CLOSING || this.ws.readyState === WebSocket.CLOSED) return rej(new Error(`send on a closed socket (${this.#close?.code} ${this.#close?.reason})`));
      this.ws.once("open", () => res());
      this.ws.once("error", rej);
      this.ws.once("unexpected-response", (_q, res) => rej(new Error(`HTTP ${res.statusCode}`)));
    });
    if (this.ws.readyState !== WebSocket.OPEN) throw new Error("the socket closed under the message");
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
  /** The next message of type `t`, from what arrived earlier or from now; other types (roster,
   *  presence, …) are stepped over but kept. */
  async expect(t: string, timeoutMs = 5_000): Promise<Recv> {
    const early = this.#skipped.findIndex((m) => m.t === t);
    if (early >= 0) return this.#skipped.splice(early, 1)[0];
    for (;;) {
      const m = await this.next(timeoutMs);
      if (m.t === t) return m;
      // A closed socket answers nothing more: waiting longer would spin.
      if (m.t === "_closed") throw new Error(`socket closed (${this.#close?.code} ${this.#close?.reason}) while waiting for ${t}`);
      this.#skipped.push(m);
    }
  }
  /** What arrived in `ms` and nothing more — for "heard nothing" checks; includes what an `expect` stepped over. */
  async drain(ms = 200): Promise<Recv[]> {
    await delay(ms);
    return [...this.#skipped.splice(0), ...this.#inbox.splice(0)];
  }
  /** The close (code + reason) this socket got, or is about to get. */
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
  /** The live config object: a test may throw the emergency switch between two messages. */
  cfg: CloudConfig;
  base: string;
  wsUrl: string;
  agentUrl: string;
  logs: string[];
  close(): Promise<void>;
}

/** One gate on a fresh state file. */
async function rig(extra: Partial<CloudConfig> = {}): Promise<Rig> {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-device-pair-phone-"));
  const logs: string[] = [];
  const cfg: CloudConfig = { accounts, ...PROXY, ...extra, statePath: join(dir, "state.json"), log: (l) => logs.push(l) };
  const cloud = await startCloud(cfg);
  const base = `http://127.0.0.1:${cloud.port}`;
  return {
    cloud,
    cfg,
    base,
    wsUrl: base.replace("http", "ws") + "/v1/device/ws",
    agentUrl: base.replace("http", "ws") + "/v1/agent/ws",
    logs,
    close: async () => {
      await cloud.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

async function call(path: string, init: RequestInit = {}): Promise<{ status: number; body: any }> {
  const r = await fetch(path, { ...init, headers: { ...(init.headers ?? {}) } });
  return { status: r.status, body: (await r.json().catch(() => null)) as any };
}
const owner = (method: string, body?: unknown): RequestInit => ({ method, headers: { ...OWNER, "content-type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
const overview = async (r: Rig): Promise<any> => (await call(`${r.base}/v1/admin/overview`, { method: "GET", headers: OWNER })).body;
const deviceRow = (ov: any, id: string): any => ov.devices.find((d: { id: string }) => d.id === id);

/** A room whose host is online: the agent socket answers pairing requests as the test tells it. */
async function hostedRoom(r: Rig, name = "host"): Promise<{ roomId: string; agent: Sock }> {
  const code = await call(`${r.base}/v1/agent/code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
  const approve = await call(`${r.base}/v1/agent/approve`, owner("POST", { code: code.body.code }));
  assert.equal(approve.status, 200, "the owner approves the code");
  const status = await call(`${r.base}/v1/agent/code/${code.body.code}/status`);
  const agent = new Sock(r.agentUrl);
  await agent.send({ t: "hello", roomToken: status.body.roomToken, info: { name, version: "test" } });
  assert.equal((await agent.next()).t, "hello", "the host's hello");
  return { roomId: approve.body.roomId as string, agent };
}
/** A room with no host: enough for `read` devices. */
async function room(r: Rig): Promise<string> {
  const code = await call(`${r.base}/v1/agent/code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "host" }) });
  const approve = await call(`${r.base}/v1/agent/approve`, owner("POST", { code: code.body.code }));
  assert.equal(approve.status, 200, "the owner approves the code");
  return approve.body.roomId as string;
}

/** A paired device, the way the PWA does it: the owner's socket asks; `read` at once, `act` with the host's yes. */
async function pair(r: Rig, roomId: string, name: string, scope: "read" | "act", agent?: Sock): Promise<{ id: string; secret: string }> {
  const sock = new Sock(r.wsUrl);
  await sock.send({ t: "hello", accountToken: ACCOUNT, name: "owner" });
  assert.equal((await sock.next()).t, "hello", "the owner's hello");
  await sock.send({ t: "pair.begin", roomId, name, scope });
  if (scope === "act") {
    assert.ok(agent, "an act pairing needs the host");
    const request = await agent.expect("pair.request");
    await agent.send({ t: "pair.response", requestId: request.requestId, ok: true });
  }
  const granted = await sock.expect("pair.granted");
  sock.close();
  return { id: String((granted.device as { id: string }).id), secret: String(granted.deviceSecret) };
}

async function bySecret(r: Rig, id: string, secret: string, ip?: string): Promise<{ sock: Sock; hello: Recv }> {
  const sock = new Sock(r.wsUrl, ip ? { "X-Client-Ip": ip } : {});
  await sock.send({ t: "hello", device: id, deviceSecret: secret });
  const hello = await sock.expect("hello");
  return { sock, hello };
}
async function byKey(r: Rig, id: string, key: Key, ip?: string): Promise<{ sock: Sock; hello: Recv }> {
  const sock = new Sock(r.wsUrl, ip ? { "X-Client-Ip": ip } : {});
  await sock.send({ t: "hello", device: id, kid: key.kid });
  const challenge = await sock.expect("hello.challenge");
  await sock.send({ t: "hello.prove", challengeId: challenge.challengeId, sig: await key.sign(["device.hello", id, key.kid, String(challenge.challengeId), String(challenge.challenge)]) });
  const hello = await sock.expect("hello");
  return { sock, hello };
}
/** `key.challenge` + `key.add` on a socket authenticated as `deviceId`: the phone gets a registered key. */
async function attach(sock: Sock, deviceId: string, key: Key, name?: string): Promise<Recv> {
  await sock.send({ t: "key.challenge", kid: key.kid });
  const ch = await sock.expect("key.challenge");
  await sock.send({ t: "key.add", key: { kid: key.kid, alg: "ES256", pub: key.pub }, ...(name ? { name } : {}), challengeId: ch.challengeId, sig: await key.sign(["key.add", deviceId, key.kid, String(ch.challengeId), String(ch.challenge)]) });
  return sock.expect("key.added");
}

/** A phone of the room, online by its password, with a registered key: the one who may approve. */
async function phoneOf(r: Rig, roomId: string, agent: Sock, name = "phone", ip = PHONE_IP): Promise<{ id: string; secret: string; key: Key; sock: Sock }> {
  const { id, secret } = await pair(r, roomId, name, "act", agent);
  const key = await newKey();
  const { sock } = await bySecret(r, id, secret, ip);
  assert.equal((await attach(sock, id, key, "phone")).t, "key.added");
  return { id, secret, key, sock };
}

// ---- the browser: the third hello, both steps ----

/** What a phone hears about an offer (`pair.offer`): everything but the code. */
interface OfferView {
  offerId: string;
  roomId: string;
  roomName: string;
  name: string;
  scope: string;
  kid: string;
  expiresAt: string;
}
const norm = (s: string): string => s.toUpperCase().replace(/-/g, "");

/** The third hello. `stopAfterChallenge` leaves step two to the test; `mangle` mishandles it. */
async function browserHello(r: Rig, key: Key, opts: { ip?: string; pub?: unknown; kid?: string; stopAfterChallenge?: boolean; mangle?: (challenge: Recv) => Promise<{ challengeId?: unknown; sig?: string }> } = {}): Promise<{ sock: Sock; reply: Recv }> {
  const sock = new Sock(r.wsUrl, { "X-Client-Ip": opts.ip ?? BROWSER_IP });
  await sock.send({ t: "hello", kid: opts.kid ?? key.kid, pub: opts.pub ?? key.pub, name: "browser" });
  const reply = await sock.next();
  if (reply.t !== "hello.challenge" || opts.stopAfterChallenge) return { sock, reply };
  const fixed = (await opts.mangle?.(reply)) ?? {};
  const challengeId = fixed.challengeId ?? reply.challengeId;
  const sig = fixed.sig ?? (await key.sign(["pair.propose", key.kid, String(reply.challengeId), String(reply.challenge)]));
  await sock.send({ t: "hello.prove", challengeId, sig });
  const proved = await sock.next();
  return { sock, reply: proved };
}
/** A proved browser with no proposal yet, on a key of its own or one the test hands it. */
async function newBrowser(r: Rig, opts: { ip?: string; key?: Key } = {}): Promise<{ sock: Sock; key: Key }> {
  const key = opts.key ?? (await newKey());
  const { sock, reply } = await browserHello(r, key, { ip: opts.ip });
  assert.equal(reply.t, "hello", JSON.stringify(reply));
  assert.equal(reply.device, null);
  assert.deepEqual(reply.agents, []);
  assert.equal(reply.proposer, true);
  return { sock, key };
}
async function propose(sock: Sock, roomId: string, name = "Firefox trên laptop", scope: "read" | "act" = "read"): Promise<Recv> {
  await sock.send({ t: "pair.propose", roomId, name, scope });
  return sock.expect("pair.offered");
}
/** What the browser is shown about its offer. */
interface Offered {
  offerId: string;
  code: string;
  approvers: number;
  expiresAt: string;
}
/** `pair.approve` as a phone sends it; `over` lets a test type another code, name another key, or sign with another key. */
async function approve(sock: Sock, phone: Key, phoneId: string, offer: { offerId: string; code: string; roomId: string; name: string; scope: string; pub: SignPub }, over: { code?: string; kid?: string; signer?: Key; name?: string } = {}): Promise<string> {
  const kid = over.kid ?? phone.kid;
  const typed = norm(over.code ?? offer.code);
  const sig = await (over.signer ?? phone).sign(["pair.approve", phoneId, kid, offer.offerId, typed, offer.roomId, offer.scope, over.name ?? offer.name, `EC.P-256.${offer.pub.x}.${offer.pub.y}`]);
  await sock.send({ t: "pair.approve", offerId: offer.offerId, code: over.code ?? offer.code, kid, sig });
  return sig;
}
/** Everything a phone needs to approve: the code it read off the browser's screen (`offered` is what the
 *  browser was told) and the offer AS THE PHONE RECEIVED IT — `pub` included, since a phone has nothing
 *  else to build its signature from. */
const approvable = (offered: Recv, toPhone: Recv): { offerId: string; code: string; roomId: string; name: string; scope: string; pub: SignPub } => ({
  offerId: String(offered.offerId),
  code: String(offered.code),
  roomId: String(toPhone.roomId),
  name: String(toPhone.name),
  scope: String(toPhone.scope),
  pub: toPhone.pub as SignPub,
});
/** The `pair.offer` for exactly this offer — a phone online for several proposals has older ones queued. */
async function offerFor(sock: Sock, offerId: string): Promise<Recv> {
  for (;;) {
    const m = await sock.expect("pair.offer");
    if (String(m.offerId) === offerId) return m;
  }
}
/** Only pairing traffic counts in a "heard nothing" check — rosters and room updates are the socket's normal diet. */
const pairTraffic = (ms: Recv[]): Recv[] => ms.filter((m) => String(m.t).startsWith("pair."));

test("pair-phone §3d: the offer reaches exactly the room's online `act` devices — not a `read` device, not another room's `act`, not the owner's socket — and never with the code", async () => {
  const r = await rig();
  try {
    const a = await hostedRoom(r, "alpha");
    const b = await hostedRoom(r, "beta");
    const reader = await pair(r, a.roomId, "reader", "read");
    const actA = await pair(r, a.roomId, "phone", "act", a.agent);
    const actB = await pair(r, b.roomId, "other phone", "act", b.agent);
    const readSock = (await bySecret(r, reader.id, reader.secret)).sock;
    const actBSock = (await bySecret(r, actB.id, actB.secret)).sock;
    // The owner's socket naming an `act` device is still the owner's socket, not that device.
    const ownerSock = new Sock(r.wsUrl);
    await ownerSock.send({ t: "hello", accountToken: ACCOUNT, device: actA.id });
    assert.equal((await ownerSock.next()).t, "hello");
    const actASock = (await bySecret(r, actA.id, actA.secret, PHONE_IP)).sock;

    const { sock: browser, key } = await newBrowser(r);
    const offered = await propose(browser, a.roomId);
    assert.equal(offered.t, "pair.offered", JSON.stringify(offered));
    const offerId = String(offered.offerId);
    const code = String(offered.code);
    assert.match(offerId, /^po_[0-9a-f]{8}$/);
    assert.match(code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/, "eight characters without lookalikes");
    assert.equal(offered.approvers, 1, "one `act` device of the room is online");
    const ttl = Date.parse(String(offered.expiresAt)) - Date.now();
    assert.ok(ttl > 290_000 && ttl <= 300_000, `five minutes: ${ttl} ms`);

    const toPhone = await actASock.expect("pair.offer");
    assert.equal(toPhone.offerId, offerId);
    assert.equal(toPhone.roomId, a.roomId);
    assert.equal(toPhone.roomName, "alpha");
    assert.equal(toPhone.name, "Firefox trên laptop");
    assert.equal(toPhone.scope, "read");
    assert.equal(toPhone.kid, key.kid, "the browser's key, so the phone's signature can bind it");
    assert.equal(toPhone.expiresAt, offered.expiresAt);
    assert.ok(!("code" in toPhone), "the phone is not told the code — it must read it off the browser's screen");
    // ...and everything the approval signature names: the browser's public key, four members, the kid its own.
    assert.deepEqual(toPhone.pub, key.pub);
    assert.deepEqual(Object.keys(toPhone.pub).sort(), ["crv", "kty", "x", "y"]);
    assert.ok(!JSON.stringify(toPhone).includes(code));

    for (const [who, sock] of [["a `read` device of the room", readSock], ["another room's `act` device", actBSock], ["the owner's socket", ownerSock]] as const) {
      assert.deepEqual(pairTraffic(await sock.drain(250)), [], `${who} hears nothing`);
    }

    // The browser's socket is a proposer's: it may ping, and propose once.
    await browser.send({ t: "ping", n: 7 });
    assert.equal((await browser.expect("pong")).n, 7);
    const before = r.logs.length;
    await browser.send({ t: "key.challenge", kid: key.kid });
    assert.equal((await browser.expect("error")).code, "proposer", "a stray message is refused");
    await browser.send({ t: "hello", accountToken: ACCOUNT });
    assert.equal((await browser.expect("error")).code, "proposer", "a second hello is just another stray message");
    await browser.send({ t: "pair.propose", roomId: a.roomId, name: "again", scope: "read" });
    assert.equal((await browser.expect("error")).code, "bad-message", "one proposal per connection");
    assert.ok(!r.logs.slice(before).some((l) => l.includes("refused")), "and none of it strikes or is logged as a refusal");
    assert.ok(r.logs.includes(`pair offer ${offerId} room ${a.roomId} (Firefox trên laptop, read, key ${key.kid}) by ${BROWSER_IP}`), "law 7: the offer line");
    assert.ok(!r.logs.some((l) => l.includes(code)), "the code is never logged");
  } finally {
    await r.close();
  }
});

test("pair-phone §3d: a phone's approval — the code typed lower-case with a hyphen — pairs the browser with a password AND its key, said once; it comes back either way", async () => {
  const r = await rig();
  try {
    const a = await hostedRoom(r);
    const phone = await phoneOf(r, a.roomId, a.agent);
    const { sock: browser, key } = await newBrowser(r);
    const offered = await propose(browser, a.roomId);
    const toPhone = await phone.sock.expect("pair.offer");
    const sig = await approve(phone.sock, phone.key, phone.id, approvable(offered, toPhone), { code: String(offered.code).toLowerCase().replace(/^(.{4})/, "$1-") });

    const granted = await browser.next();
    assert.equal(granted.t, "pair.granted", JSON.stringify(granted));
    const device = granted.device as { id: string; name: string; scope: string; roomId: string };
    assert.deepEqual({ ...device, id: device.id }, { id: device.id, name: "Firefox trên laptop", scope: "read", roomId: a.roomId });
    assert.equal((granted.key as { kid: string }).kid, key.kid, "the key it was paired by");
    const secret = String(granted.deviceSecret);
    assert.match(secret, /^[A-Za-z0-9_-]{43}$/, "a password, as every pairing gives one");
    assert.deepEqual(await browser.closedWith(), { code: 1000, reason: "paired" }, "the gate lets the proposer's socket go");

    const result = await phone.sock.expect("pair.result");
    assert.deepEqual({ offerId: result.offerId, ok: result.ok, deviceId: result.deviceId }, { offerId: offered.offerId, ok: true, deviceId: device.id });

    const row = deviceRow(await overview(r), device.id);
    assert.deepEqual(row.signKeys.map((k: { kid: string }) => k.kid), [key.kid]);
    assert.equal(row.keyOnly, false, "password + key, not key-only");
    assert.equal(row.name, "Firefox trên laptop");

    const byPw = await bySecret(r, device.id, secret);
    assert.equal((byPw.hello.device as { id: string }).id, device.id, "back by password");
    byPw.sock.close();
    const byK = await byKey(r, device.id, key);
    assert.equal((byK.hello.device as { id: string }).id, device.id, "and back by the key it proposed with");
    byK.sock.close();

    assert.ok(r.logs.includes(`pair offer ${offered.offerId} approved by device ${phone.id} → device ${device.id}`), "law 7: the approval line");
    for (const [what, value] of [["the code", String(offered.code)], ["the password", secret], ["the phone's signature", sig]] as const) {
      assert.ok(!r.logs.some((l) => l.includes(value)), `${what} is never logged`);
    }
    assert.ok(r.logs.includes(`device ${device.id} (owner, device secret) connected`));
    assert.ok(r.logs.includes(`device ${device.id} (owner) connected by key ${key.kid}`));
  } finally {
    await r.close();
  }
});

test("pair-phone §3d: `act` still asks the host — yes pairs; no, silence, or a missing host denies the browser and tells the phone", async () => {
  const r = await rig({ pairAnswerMs: 250 });
  try {
    const a = await hostedRoom(r);
    const phone = await phoneOf(r, a.roomId, a.agent);
    const attempt = async (name: string): Promise<{ browser: Sock; key: Key; offered: Recv }> => {
      const b = await newBrowser(r);
      const offered = await propose(b.sock, a.roomId, name, "act");
      return { browser: b.sock, key: b.key, offered };
    };

    // The host says yes.
    let { browser, key, offered } = await attempt("yes");
    await approve(phone.sock, phone.key, phone.id, approvable(offered, await phone.sock.expect("pair.offer")));
    const request = await a.agent.expect("pair.request");
    assert.deepEqual({ name: (request.device as { name: string }).name, scope: request.scope }, { name: "yes", scope: "act" }, "the host is asked as for the owner's pairing");
    assert.equal((await browser.drain(100)).length, 0, "nothing is granted before the host answers");
    await a.agent.send({ t: "pair.response", requestId: request.requestId, ok: true });
    const granted = await browser.expect("pair.granted");
    assert.equal((granted.device as { scope: string }).scope, "act");
    assert.equal((granted.key as { kid: string }).kid, key.kid);
    assert.equal((await browser.closedWith()).reason, "paired");
    const ok = await phone.sock.expect("pair.result");
    assert.equal(ok.ok, true);
    const yesId = String((granted.device as { id: string }).id);

    // The host says no.
    ({ browser, key, offered } = await attempt("no"));
    await approve(phone.sock, phone.key, phone.id, approvable(offered, await phone.sock.expect("pair.offer")));
    const no = await a.agent.expect("pair.request");
    await a.agent.send({ t: "pair.response", requestId: no.requestId, ok: false });
    assert.equal((await browser.expect("pair.denied")).reason, "denied on the host");
    assert.equal((await browser.closedWith()).reason, "offer ended");
    const noResult = await phone.sock.expect("pair.result");
    assert.deepEqual([noResult.ok, noResult.reason], [false, "denied on the host"]);

    // The host says nothing.
    ({ browser, key, offered } = await attempt("silent"));
    await approve(phone.sock, phone.key, phone.id, approvable(offered, await phone.sock.expect("pair.offer")));
    await a.agent.expect("pair.request");
    assert.equal((await browser.expect("pair.denied")).reason, "host did not answer");
    const silent = await phone.sock.expect("pair.result");
    assert.deepEqual([silent.ok, silent.reason], [false, "host did not answer"]);

    // There is no host.
    a.agent.close();
    await a.agent.closedWith();
    ({ browser, key, offered } = await attempt("offline"));
    await approve(phone.sock, phone.key, phone.id, approvable(offered, await phone.sock.expect("pair.offer")));
    assert.equal((await browser.expect("pair.denied")).reason, "host offline");
    const offline = await phone.sock.expect("pair.result");
    assert.deepEqual([offline.ok, offline.reason], [false, "host offline"]);

    // Only the yes made a device.
    const ov = await overview(r);
    assert.equal(ov.devices.length, 2, "the phone and the one browser");
    assert.equal(deviceRow(ov, yesId).scope, "act");
    // Each host-side outcome leaves a line without a secret.
    for (const reason of ["denied on the host", "host did not answer", "host offline"]) {
      assert.ok(r.logs.some((l) => l.startsWith("pair offer po_") && l.endsWith(`denied (${reason})`)), `a line for: ${reason}`);
    }
  } finally {
    await r.close();
  }
});

test("pair-phone §3d: the table — each refusal is a `pair.refused` with its reason, in the table's order; a bad proof strikes; `pair.propose` from an ordinary socket is `not-paired`", async () => {
  const r = await rig();
  try {
    const a = await hostedRoom(r, "alpha");
    const b = await hostedRoom(r, "beta");
    const phone = await phoneOf(r, a.roomId, a.agent, "phone");
    const reader = await pair(r, a.roomId, "reader", "read");
    const readerKey = await newKey();
    const readerSock = (await bySecret(r, reader.id, reader.secret)).sock;
    assert.equal((await attach(readerSock, reader.id, readerKey)).t, "key.added", "a `read` device may hold a key too — it still may not approve");
    const other = await phoneOf(r, b.roomId, b.agent, "other phone", "203.0.113.11");
    const ownerSock = new Sock(r.wsUrl);
    await ownerSock.send({ t: "hello", accountToken: ACCOUNT });
    await ownerSock.next();
    const stray = await newKey(); // a key nobody registered

    const { sock: browser, key } = await newBrowser(r);
    const offered = await propose(browser, a.roomId);
    const toPhone = await phone.sock.expect("pair.offer");
    for (const [who, sock] of [["the `read` device", readerSock], ["the other room's `act` device", other.sock]] as const) {
      assert.deepEqual(pairTraffic(await sock.drain(200)), [], `${who} was not offered`);
    }
    const offer = approvable(offered, toPhone);
    const refused = async (sock: Sock, reason: string): Promise<void> => {
      const m = await sock.expect("pair.refused");
      assert.deepEqual([m.offerId, m.reason], [offer.offerId, reason]);
    };

    // No such offer — an id that was never minted; the refusal names what the phone sent.
    await phone.sock.send({ t: "pair.approve", offerId: "po_00000000", code: offer.code, kid: phone.key.kid, sig: "x" });
    const unknown = await phone.sock.expect("pair.refused");
    assert.deepEqual([unknown.offerId, unknown.reason], ["po_00000000", "no such offer"]);
    // A malformed approve is not a verdict on the offer: the offer is untouched.
    await phone.sock.send({ t: "pair.approve", offerId: offer.offerId, code: 5, kid: phone.key.kid, sig: "x" });
    assert.equal((await phone.sock.expect("error")).code, "bad-message");
    // `act scope required` — a `read` device of the room, an `act` device of another room; judged before the code.
    await approve(readerSock, readerKey, reader.id, offer);
    await refused(readerSock, "act scope required");
    await approve(other.sock, other.key, other.id, offer);
    await refused(other.sock, "act scope required");
    await approve(readerSock, readerKey, reader.id, offer, { code: "WRONGCOD" });
    await refused(readerSock, "act scope required");
    // `key not registered` — judged before the code too.
    await approve(phone.sock, phone.key, phone.id, offer, { kid: stray.kid, code: "WRONGCOD" });
    await refused(phone.sock, "key not registered");
    // `code mismatch`.
    await approve(phone.sock, phone.key, phone.id, offer, { code: "WRONGCOD" });
    await refused(phone.sock, "code mismatch");
    assert.ok(r.logs.includes(`device ${phone.id} refused offer ${offer.offerId} (code mismatch)`), "law 7: the refusal line");
    // `bad proof` — signed by a key the phone never registered, naming its own kid; a strike each time.
    const sig = await approve(phone.sock, phone.key, phone.id, offer, { signer: stray });
    await refused(phone.sock, "bad proof");
    assert.ok(r.logs.includes(`refused device ${PHONE_IP} bad proof`), "counted and said as a refused hello");
    assert.ok(r.logs.includes(`device ${phone.id} refused offer ${offer.offerId} (bad proof)`));
    assert.ok(!r.logs.some((l) => l.includes(sig)));
    for (let i = 0; i < 4; i += 1) {
      await approve(phone.sock, phone.key, phone.id, offer, { signer: stray });
      await refused(phone.sock, "bad proof");
    }
    assert.ok(r.logs.includes(`blocked ${phone.id}@${PHONE_IP} for 60s after 5 failed hellos`), "the fifth strike blocks the device at that address");
    // The owner's socket is not a device: it may not approve at all.
    await approve(ownerSock, phone.key, phone.id, offer);
    assert.equal((await ownerSock.expect("error")).code, "device-only");

    // `pair.propose` from an ordinary socket — the owner's, or a device's.
    for (const [who, sock] of [["the owner's socket", ownerSock], ["a device's socket", readerSock]] as const) {
      await sock.send({ t: "pair.propose", roomId: a.roomId, name: "x", scope: "read" });
      const m = await sock.expect("error");
      assert.deepEqual([who, m.code], [who, "not-paired"]);
    }
    // A proposer's malformed proposals: the owner-pairing rules, and no offer made.
    const second = await newBrowser(r);
    for (const [bad, code] of [[{ roomId: "r_nope", name: "x", scope: "read" }, "no-such-room"], [{ roomId: a.roomId, name: "", scope: "read" }, "bad-message"], [{ roomId: a.roomId, name: "x", scope: "admin" }, "bad-message"], [{ roomId: a.roomId, name: "x\u0000y", scope: "read" }, "bad-message"]] as const) {
      await second.sock.send({ t: "pair.propose", ...bad });
      assert.equal((await second.sock.expect("error")).code, code, JSON.stringify(bad));
    }
    // A name with a newline is refused whole (it would end up in a log line).
    await second.sock.send({ t: "pair.propose", roomId: a.roomId, name: "two\nlines", scope: "read" });
    assert.equal((await second.sock.expect("error")).code, "bad-message");

    // Through all of that the offer stood: the phone — its device scope blocked at the door by now, its
    // socket long up — still approves properly, and the browser is paired.
    await approve(phone.sock, phone.key, phone.id, offer);
    const granted = await browser.expect("pair.granted");
    assert.equal((granted.key as { kid: string }).kid, key.kid);
    assert.equal((await phone.sock.expect("pair.result")).ok, true);
    assert.equal(deviceRow(await overview(r), String((granted.device as { id: string }).id)).scope, "read");
    for (const [what, value] of [["the code", offer.code], ["the signature", sig]] as const) assert.ok(!r.logs.some((l) => l.includes(value)), `${what} is never logged`);
  } finally {
    await r.close();
  }
});

test("pair-phone §3d: a phone may deny; an `act` phone that comes online later (by password or by key) still hears the offer; a browser that leaves cancels it — a phone that had approved hears `proposer gone`, and nothing is created", async () => {
  const r = await rig();
  try {
    const a = await hostedRoom(r);
    // No phone online yet: the browser is told so.
    const first = await newBrowser(r);
    const o1 = await propose(first.sock, a.roomId, "first");
    assert.equal(o1.approvers, 0, "no `act` device of the room is online");
    const late = await phoneOf(r, a.roomId, a.agent, "late phone");
    const lateHeard = await late.sock.expect("pair.offer");
    assert.equal(lateHeard.offerId, o1.offerId, "delivered as the phone completes its hello");
    // And one that signs in by its key.
    const keyPhone = await pair(r, a.roomId, "key phone", "act", a.agent);
    const keyPhoneKey = await newKey();
    const attachSock = (await bySecret(r, keyPhone.id, keyPhone.secret)).sock;
    await attach(attachSock, keyPhone.id, keyPhoneKey);
    attachSock.close();
    const byKeySock = (await byKey(r, keyPhone.id, keyPhoneKey)).sock;
    const keyHeard = await byKeySock.expect("pair.offer");
    assert.equal(keyHeard.offerId, o1.offerId, "an `act` device hello-ing by key hears it too");

    // Deny: the browser is told and let go.
    await late.sock.send({ t: "pair.deny", offerId: o1.offerId });
    assert.equal((await first.sock.expect("pair.denied")).reason, "denied on the phone");
    assert.equal((await first.sock.closedWith()).reason, "offer ended");
    assert.ok(r.logs.includes(`device ${late.id} denied offer ${o1.offerId}`), "law 7: the denial line");
    await approve(byKeySock, keyPhoneKey, keyPhone.id, approvable(o1, keyHeard));
    assert.equal((await byKeySock.expect("pair.refused")).reason, "no such offer", "the other phone's approval finds nothing left");
    await late.sock.send({ t: "pair.deny", offerId: "po_00000000" });
    assert.equal((await late.sock.expect("pair.refused")).reason, "no such offer");

    // Gone before anyone approved: the offer dies with the browser.
    const second = await newBrowser(r);
    const o2 = await propose(second.sock, a.roomId, "second");
    const o2Heard = await late.sock.expect("pair.offer");
    second.sock.close();
    await second.sock.closedWith();
    await approve(late.sock, late.key, late.id, approvable(o2, o2Heard));
    assert.equal((await late.sock.expect("pair.refused")).reason, "no such offer");
    assert.ok(r.logs.includes(`pair offer ${o2.offerId} cancelled (proposer gone)`));

    // Gone after the phone approved an `act` offer, while the host was thinking.
    const third = await newBrowser(r);
    const o3 = await propose(third.sock, a.roomId, "third", "act");
    await approve(late.sock, late.key, late.id, approvable(o3, await late.sock.expect("pair.offer")));
    const request = await a.agent.expect("pair.request");
    third.sock.close();
    await third.sock.closedWith();
    assert.equal((await late.sock.expect("pair.refused")).reason, "proposer gone");
    assert.ok(r.logs.includes(`pair offer ${o3.offerId} cancelled (proposer gone)`));
    await a.agent.send({ t: "pair.response", requestId: request.requestId, ok: true }); // too late
    await delay(150);
    const ov = await overview(r);
    assert.equal(ov.devices.length, 2, "the two phones; the host's late yes created nothing");
  } finally {
    await r.close();
  }
});

test("pair-phone §3d: an offer expires (five minutes by default, less when configured) and is `no such offer` from then on; of two phones approving, the first wins; a phone revoked after its proof verified still completes the pairing", async () => {
  const r = await rig({ pairOfferTtlMs: 300 });
  try {
    const a = await hostedRoom(r);
    const one = await phoneOf(r, a.roomId, a.agent, "phone one", PHONE_IP);
    const two = await phoneOf(r, a.roomId, a.agent, "phone two", "203.0.113.12");

    // Expiry.
    const b1 = await newBrowser(r);
    const o1 = await propose(b1.sock, a.roomId, "too slow");
    const o1Heard = await one.sock.expect("pair.offer");
    assert.ok(Date.parse(String(o1.expiresAt)) - Date.now() <= 300, "the configured lifetime, told to the browser");
    assert.equal((await b1.sock.expect("pair.denied")).reason, "offer expired");
    assert.equal((await b1.sock.closedWith()).reason, "offer ended");
    assert.ok(r.logs.includes(`pair offer ${o1.offerId} expired`));
    await approve(one.sock, one.key, one.id, approvable(o1, o1Heard));
    assert.equal((await one.sock.expect("pair.refused")).reason, "no such offer");

    // First wins.
    const b2 = await newBrowser(r);
    const o2 = await propose(b2.sock, a.roomId, "first wins");
    const oneHeard = await offerFor(one.sock, String(o2.offerId));
    const twoHeard = await offerFor(two.sock, String(o2.offerId));
    await approve(two.sock, two.key, two.id, approvable(o2, twoHeard));
    assert.equal((await b2.sock.expect("pair.granted")).t, "pair.granted");
    assert.equal((await two.sock.expect("pair.result")).ok, true);
    await approve(one.sock, one.key, one.id, approvable(o2, oneHeard));
    assert.equal((await one.sock.expect("pair.refused")).reason, "no such offer", "the second phone to approve finds it taken");

    // Two phones approving in the same breath — both proofs verifiable, neither checked before the other's
    // proof is in: still one device, one phone told yes, the other told the offer is taken.
    const same = await newBrowser(r);
    const sameOffer = await propose(same.sock, a.roomId, "same breath");
    const asTwoHeard = approvable(sameOffer, await offerFor(two.sock, String(sameOffer.offerId)));
    const asOneHeard = approvable(sameOffer, await offerFor(one.sock, String(sameOffer.offerId)));
    const sigTwo = await two.key.sign(["pair.approve", two.id, two.key.kid, asTwoHeard.offerId, norm(asTwoHeard.code), asTwoHeard.roomId, asTwoHeard.scope, asTwoHeard.name, `EC.P-256.${asTwoHeard.pub.x}.${asTwoHeard.pub.y}`]);
    const sigOne = await one.key.sign(["pair.approve", one.id, one.key.kid, asOneHeard.offerId, norm(asOneHeard.code), asOneHeard.roomId, asOneHeard.scope, asOneHeard.name, `EC.P-256.${asOneHeard.pub.x}.${asOneHeard.pub.y}`]);
    void two.sock.send({ t: "pair.approve", offerId: asTwoHeard.offerId, code: asTwoHeard.code, kid: two.key.kid, sig: sigTwo });
    void one.sock.send({ t: "pair.approve", offerId: asOneHeard.offerId, code: asOneHeard.code, kid: one.key.kid, sig: sigOne });
    assert.equal((await same.sock.expect("pair.granted")).t, "pair.granted", "the browser is told once either way");
    const nextPairWord = async (s: Sock): Promise<Recv> => {
      for (;;) {
        const m = await s.next();
        if (String(m.t).startsWith("pair.")) return m;
      }
    };
    const verdicts = [await nextPairWord(two.sock), await nextPairWord(one.sock)].map((v) => (v.t === "pair.result" && v.ok === true ? "granted" : v.t === "pair.refused" && v.reason === "no such offer" ? "taken" : `${v.t} ${String(v.reason)}`));
    assert.deepEqual(verdicts.sort(), ["granted", "taken"], verdicts.join(" / "));
    assert.equal((await overview(r)).devices.length, 4, "three before, one born of two approvals in the same breath");

    // Revoked after the proof verified: the host was still thinking; the device is created all the same.
    const b3 = await newBrowser(r);
    const o3 = await propose(b3.sock, a.roomId, "after revoke", "act");
    await approve(two.sock, two.key, two.id, approvable(o3, await offerFor(two.sock, String(o3.offerId))));
    const request = await a.agent.expect("pair.request");
    assert.equal((await call(`${r.base}/v1/device/revoke`, owner("POST", { device: two.id }))).status, 200, "the owner revokes the phone");
    await a.agent.send({ t: "pair.response", requestId: request.requestId, ok: true });
    const granted = await b3.sock.expect("pair.granted");
    assert.equal((granted.device as { name: string }).name, "after revoke");
    assert.ok(r.logs.includes(`pair offer ${o3.offerId} approved by device ${two.id} → device ${String((granted.device as { id: string }).id)}`));
    const ov = await overview(r);
    assert.equal(ov.devices.length, 4, "phone one, the first browser, the one born of two approvals in the same breath, the browser paired after the revoke");
  } finally {
    await r.close();
  }
});

test("pair-phone §3d/§4.6: ceilings — two proposer sockets per key, five proposals per key per ten minutes, `maxPendingOffers` pending; each is `busy`, and none of it strikes", async () => {
  const r = await rig({ maxPendingOffers: 2 });
  try {
    const a = await room(r);
    // Five proposals per key per ten minutes: one socket at a time, each leaving when done.
    const rateKey = await newKey();
    for (let i = 0; i < 5; i += 1) {
      const b = await newBrowser(r, { key: rateKey, ip: `198.51.100.${i + 1}` });
      assert.equal((await propose(b.sock, a, `proposal ${i + 1}`)).t, "pair.offered");
      b.sock.close();
      await b.sock.closedWith();
    }
    const sixth = await newBrowser(r, { key: rateKey, ip: "198.51.100.6" });
    await sixth.sock.send({ t: "pair.propose", roomId: a, name: "six", scope: "read" });
    assert.equal((await sixth.sock.expect("error")).code, "busy");

    // Two proposer sockets per key.
    const key = await newKey();
    const b1 = await newBrowser(r, { key, ip: "198.51.100.11" });
    await newBrowser(r, { key, ip: "198.51.100.12" });
    const third = await browserHello(r, key, { ip: "198.51.100.13" });
    assert.equal(third.reply.t, "_closed");
    assert.deepEqual(await third.sock.closedWith(), { code: 4001, reason: "busy" });

    // The pending cap: two offers open, the third proposal waits.
    const b3 = await newBrowser(r);
    assert.equal((await propose(b1.sock, a, "one")).t, "pair.offered");
    assert.equal((await propose(b3.sock, a, "three")).t, "pair.offered", "the earlier offers left with their browsers");
    const b4 = await newBrowser(r);
    // Five refusals would block an address if a ceiling struck: it does not.
    for (let i = 0; i < 5; i += 1) {
      await b4.sock.send({ t: "pair.propose", roomId: a, name: "four", scope: "read" });
      assert.equal((await b4.sock.expect("error")).code, "busy");
    }
    assert.ok(!r.logs.some((l) => l.startsWith("blocked ")), "no address was blocked");
    // A refused proposal is not the socket's one: once a slot frees, the same socket may propose.
    b3.sock.close();
    await b3.sock.closedWith();
    assert.equal((await propose(b4.sock, a, "four")).t, "pair.offered");

    // And the address the ceilings refused keeps getting in.
    await newBrowser(r);
  } finally {
    await r.close();
  }
});

test("pair-phone §4.6: one address cannot hold the ceilings — four proposer sockets and two open offers per address; a neighbour is not touched, nothing strikes", async () => {
  const r = await rig();
  try {
    const a = await room(r);
    const ip = "192.0.2.44";
    const keep: Sock[] = [];
    for (let i = 0; i < 4; i += 1) keep.push((await newBrowser(r, { ip })).sock);
    const fifth = await browserHello(r, await newKey(), { ip });
    assert.equal(fifth.reply.t, "_closed", "the fifth proposer socket from one address is closed");
    assert.deepEqual(await fifth.sock.closedWith(), { code: 4001, reason: "busy" });
    assert.ok(r.logs.includes("refused device 192.0.2.44 busy"), r.logs.join("\n"));
    // Offers: two may wait from one address; the third waits for a slot — the same socket may ask again.
    assert.equal((await propose(keep[0]!, a, "one")).t, "pair.offered");
    assert.equal((await propose(keep[1]!, a, "two")).t, "pair.offered");
    await keep[2]!.send({ t: "pair.propose", roomId: a, name: "three", scope: "read" });
    const third = await keep[2]!.expect("error");
    assert.equal(third.code, "busy");
    // The neighbour: another address, another key — in, and its offer is heard at once.
    const next = await newBrowser(r, { ip: "192.0.2.45" });
    assert.equal((await propose(next.sock, a, "next door")).t, "pair.offered");
    // Nothing struck: the refused address still gets pings answered, and was never blocked.
    await keep[2]!.send({ t: "ping", n: 7 });
    const pong = await keep[2]!.expect("pong");
    assert.equal(pong.n, 7, "still answered, never struck");
    assert.ok(!r.logs.some((l) => l.startsWith("blocked ")), "no address was blocked");
    for (const s of [...keep, next.sock]) s.close();
  } finally {
    await r.close();
  }
});

test("pair-phone §3b: at most 256 proposer sockets in all — the 257th is `busy` — and the ceiling costs the next honest browser nothing", async () => {
  const r = await rig();
  try {
    const sockets: Sock[] = [];
    for (let i = 0; i < 256; i += 1) {
      const key = await newKey();
      const sock = new Sock(r.wsUrl, { "X-Client-Ip": `198.51.100.${i + 1}` });
      await sock.send({ t: "hello", kid: key.kid, pub: key.pub });
      assert.equal((await sock.next()).t, "hello.challenge", `socket ${i + 1}`);
      sockets.push(sock);
    }
    const one = await newKey();
    const over = new Sock(r.wsUrl, { "X-Client-Ip": "203.0.113.250" });
    await over.send({ t: "hello", kid: one.kid, pub: one.pub });
    assert.equal((await over.next()).t, "_closed");
    assert.deepEqual(await over.closedWith(), { code: 4001, reason: "busy" });
    assert.ok(r.logs.includes("refused device 203.0.113.250 busy"));
    // One leaving frees a slot, and the refusal struck nothing: the same browser gets in.
    sockets[0].close();
    await sockets[0].closedWith();
    const { reply } = await browserHello(r, one, { ip: "203.0.113.250" });
    assert.equal(reply.t, "hello");
    for (const s of sockets) s.close();
  } finally {
    await r.close();
  }
});

test("pair-phone §3b: the third hello takes only a fresh, well-formed key and its proof — each miss is a struck refusal; a proved browser must propose in time", async () => {
  const r = await rig({ proposerIdleMs: 200, helloTimeoutMs: 300 });
  try {
    const key = await newKey();
    const wrong = await newKey();
    let n = 0;
    const refusedAt = async (run: (ip: string) => Promise<void>, reason: string): Promise<void> => {
      const at = `198.51.100.${(n += 1)}`;
      await run(at);
      assert.ok(r.logs.includes(`refused device ${at} ${reason}`), `said, with the address: ${reason}`);
    };
    const closedWith = async (sock: Sock, reason: string): Promise<void> => {
      assert.deepEqual(await sock.closedWith(), { code: 4001, reason });
    };
    // A public key with a fifth member (as a raw export carries key_ops), or a private one.
    await refusedAt(async (at) => closedWith((await browserHello(r, key, { ip: at, pub: { ...key.pub, key_ops: ["verify"] } })).sock, "bad hello"), "bad hello");
    await refusedAt(async (at) => closedWith((await browserHello(r, key, { ip: at, pub: { ...key.pub, d: "not-a-key" } })).sock, "bad hello"), "bad hello");
    // A kid that names another key.
    await refusedAt(async (at) => closedWith((await browserHello(r, key, { ip: at, kid: wrong.kid })).sock, "bad hello"), "bad hello");
    // The proof is checked against the proposed key: another key's signature is bad.
    await refusedAt(async (at) => closedWith((await browserHello(r, key, { ip: at, mangle: async () => ({ sig: await wrong.sign(["pair.propose", key.kid, "c_x", "x"]) }) })).sock, "bad proof"), "bad proof");
    await refusedAt(async (at) => closedWith((await browserHello(r, key, { ip: at, mangle: async () => ({ challengeId: "c_0000000000000000" }) })).sock, "unknown challenge"), "unknown challenge");
    // A challenge the gate issued to another key — here a second would-be proposer's — is not this key's to prove with.
    await refusedAt(async (at) => {
      const other = await browserHello(r, wrong, { ip: "198.51.100.200", stopAfterChallenge: true });
      assert.equal(other.reply.t, "hello.challenge");
      const mine = await browserHello(r, key, { ip: at, stopAfterChallenge: true });
      assert.equal(mine.reply.t, "hello.challenge");
      await mine.sock.send({ t: "hello.prove", challengeId: other.reply.challengeId, sig: await key.sign(["pair.propose", key.kid, String(other.reply.challengeId), String(other.reply.challenge)]) });
      await closedWith(mine.sock, "unknown challenge");
      other.sock.close();
    }, "unknown challenge");
    // Anything but the proof while one is pending.
    await refusedAt(async (at) => {
      const { sock } = await browserHello(r, key, { ip: at, stopAfterChallenge: true });
      await sock.send({ t: "ping", n: 1 });
      await closedWith(sock, "bad hello");
    }, "bad hello");
    // The hello clock covers both steps.
    await refusedAt(async (at) => closedWith((await browserHello(r, key, { ip: at, stopAfterChallenge: true })).sock, "hello timeout"), "hello timeout");
    // Proved, the browser has its while to propose; then the socket goes.
    const at = `198.51.100.${(n += 1)}`;
    await closedWith((await newBrowser(r, { ip: at })).sock, "no proposal");
    assert.ok(r.logs.includes(`refused device ${at} no proposal`));
    assert.equal((await overview(r)).devices.length, 0, "none of it ever made a device");
  } finally {
    await r.close();
  }
});

test("pair-phone §4.6: with the emergency switch off the third hello is a bad hello and `pair.propose` is `unsupported`; a room removed under an open offer tells its browser", async () => {
  const off = await rig({ deviceKeys: false });
  try {
    const key = await newKey();
    const { sock, reply } = await browserHello(off, key, { ip: "203.0.113.30" });
    assert.equal(reply.t, "_closed");
    assert.deepEqual(await sock.closedWith(), { code: 4001, reason: "bad hello" });
    assert.ok(off.logs.includes("refused device 203.0.113.30 bad hello"), "a struck refusal: this is not a hello shape at all");
  } finally {
    await off.close();
  }
  const r = await rig();
  try {
    const a = await hostedRoom(r);
    const b = await newBrowser(r);
    r.cfg.deviceKeys = false; // thrown between the browser's hello and its proposal
    await b.sock.send({ t: "pair.propose", roomId: a.roomId, name: "x", scope: "read" });
    assert.equal((await b.sock.expect("error")).code, "unsupported");
    r.cfg.deviceKeys = true;
    const offered = await propose(b.sock, a.roomId, "room goes");
    assert.equal((await call(`${r.base}/v1/room/remove`, owner("POST", { room: a.roomId }))).status, 200);
    assert.equal((await b.sock.expect("pair.denied")).reason, "no such room");
    assert.equal((await b.sock.closedWith()).reason, "offer ended");
    assert.ok(r.logs.includes(`pair offer ${offered.offerId} cancelled (room removed)`));
  } finally {
    await r.close();
  }
});
