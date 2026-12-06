/**
 * HERDGATE_DEVICE_KEYS=0 — the emergency off switch for device sign-in keys and pairing by phone, thrown from
 * outside the process (contract 2026-12-06-gate-device-key §4.6). A gate that runs as `herdgate cloud serve` takes
 * its configuration from the environment (src/cloud/main.ts); until this switch it had no way to say `deviceKeys: false`.
 *
 * So the gate under test is the real entry point, spawned, with a throwaway token file and state — and everything
 * is asked over the wire the way a browser or Herdr Mobile would:
 *   - with "0": the third hello (a browser proposing) is closed 4001 `bad hello`; a paired device's `key.challenge` /
 *     `key.add` answer `error unsupported`; `/v1/auth/challenge` is not a route (404); a password still signs in.
 *   - unset: the same hellos get their challenge (G2-1, G2-3a), a device attaches a key, the route answers 200.
 *   - any other value: said out loud, and the keys stay ON.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
import { DeviceSock } from "./util2.ts";

type Keyish = { extractable: boolean; usages: string[] };
type SignPub = { kty: "EC"; crv: "P-256"; x: string; y: string };
interface DeviceKeyModule {
  newSignInKey(): Promise<{ privateKey: Keyish; pub: SignPub; kid: string }>;
  prove(privateKey: Keyish, fields: readonly string[]): Promise<string>;
}
const web = (await import(new URL("../src/web/devicekey.js", import.meta.url).href)) as DeviceKeyModule;
const MAIN = new URL("../src/cloud/main.ts", import.meta.url).pathname;
const TOKEN = "device-keys-switch-owner-token-not-for-production";
type Recv = Record<string, any>;

async function expect(sock: DeviceSock, t: string): Promise<Recv> {
  for (;;) {
    const m = await sock.next();
    if (m.t === t) return m;
    if (m.t === "_closed") throw new Error(`closed while waiting for ${t}`);
  }
}

/** The gate as an operator runs it: `node src/cloud/main.ts`, its environment, a private token file and state. */
async function start(t: test.TestContext, env: Record<string, string | undefined> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-device-keys-"));
  const tokenFile = join(dir, "owner-token");
  writeFileSync(tokenFile, `${TOKEN}\n`, { mode: 0o600 });
  const child = spawn(process.execPath, [MAIN], {
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG, TZ: "UTC",
      HERDGATE_ACCOUNT_TOKEN_FILE: tokenFile,
      HERDGATE_STATE: join(dir, "state.json"),
      HERDGATE_PORT: "0",
      HERDGATE_NO_SSH: "1",
      ...env,
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let log = "";
  child.stderr!.on("data", (chunk) => { log += String(chunk); });
  const exited = once(child, "exit");
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM");
      const killer = setTimeout(() => child.kill("SIGKILL"), 2500);
      await exited;
      clearTimeout(killer);
    }
    rmSync(dir, { recursive: true, force: true });
  };
  t.after(stop);
  for (let i = 0; i < 400; i++) {
    const port = log.match(/listening on http:\/\/127\.0\.0\.1:(\d+)/)?.[1];
    if (port) return { base: `http://127.0.0.1:${port}`, log: () => log, stop };
    assert.equal(child.exitCode, null, `the gate gave up:\n${log}`);
    await delay(25);
  }
  throw new Error(`the gate did not say it is listening:\n${log}`);
}

/** A room (the owner approves its code), no host needed for `read` devices. */
async function room(base: string): Promise<string> {
  const headers = { "content-type": "application/json", authorization: `Bearer ${TOKEN}` };
  const code = await fetch(`${base}/v1/agent/code`, { method: "POST", headers, body: JSON.stringify({ name: "host" }) });
  assert.equal(code.status, 200);
  const approve = await fetch(`${base}/v1/agent/approve`, { method: "POST", headers, body: JSON.stringify({ code: ((await code.json()) as { code: string }).code }) });
  assert.equal(approve.status, 200);
  return ((await approve.json()) as { roomId: string }).roomId;
}

/** A `read` device paired by the owner, online by its password: the socket the key messages are sent on. */
async function deviceByPassword(base: string, roomId: string, name: string): Promise<DeviceSock> {
  const ws = base.replace("http", "ws") + "/v1/device/ws";
  const owner = new DeviceSock(ws);
  try {
    assert.equal((await owner.hello({ accountToken: TOKEN, name: "owner" })).t, "hello");
    await owner.send({ t: "pair.begin", roomId, name, scope: "read" });
    const granted = await expect(owner, "pair.granted");
    const device = new DeviceSock(ws);
    const hello = await device.hello({ device: granted.device.id, deviceSecret: granted.deviceSecret, name });
    assert.equal(hello.t, "hello", "a password still signs in");
    return device;
  } finally {
    owner.close();
  }
}

/** The third hello on a raw socket: either the gate's close (code + reason), or its first message. */
function thirdHello(base: string, pub: SignPub, kid: string): Promise<{ closed: { code: number; reason: string } } | { message: Recv }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace("http", "ws") + "/v1/device/ws");
    const guard = setTimeout(() => { ws.terminate(); reject(new Error("the gate neither answered nor closed")); }, 8000);
    ws.on("error", (e) => { clearTimeout(guard); reject(e); });
    ws.on("open", () => ws.send(JSON.stringify({ v: 1, t: "hello", kid, pub })));
    ws.on("message", (data) => { clearTimeout(guard); ws.close(); resolve({ message: JSON.parse(String(data)) as Recv }); });
    ws.on("close", (code, reason) => { clearTimeout(guard); resolve({ closed: { code, reason: String(reason) } }); });
  });
}

/** The whole key path of a paired device, asked in order; what came back at each step. */
async function keyPath(device: DeviceSock, deviceId: string, base: string): Promise<{ challenge: Recv; add: Recv; http: number }> {
  const key = await web.newSignInKey();
  await device.send({ t: "key.challenge", kid: key.kid });
  const challenge = await device.next();
  // Whatever the answer was, `key.add` is asked too (with a made-up challenge when none was given): the switch
  // answers `unsupported` before it looks at the proof.
  const c: { challengeId: string; challenge: string } = challenge.t === "key.challenge"
    ? { challengeId: String(challenge.challengeId), challenge: String(challenge.challenge) }
    : { challengeId: "c_0000000000000000", challenge: "AAAA" };
  await device.send({ t: "key.add", key: { kid: key.kid, alg: "ES256", pub: key.pub }, name: "switch", challengeId: c.challengeId, sig: await web.prove(key.privateKey, ["key.add", deviceId, key.kid, c.challengeId, c.challenge]) });
  const add = await device.next();
  const http = (await fetch(`${base}/v1/auth/challenge?device=${deviceId}&kid=${key.kid}`)).status;
  return { challenge, add, http };
}

test("HERDGATE_DEVICE_KEYS=0: the third hello is closed 4001 bad hello; key.* answers unsupported; the challenge route is gone; a password still signs in", async (t) => {
  const g = await start(t, { HERDGATE_DEVICE_KEYS: "0" });
  assert.match(g.log(), /device sign-in keys are OFF \(HERDGATE_DEVICE_KEYS=0\)/, "the switch is said in the log");
  assert.doesNotMatch(g.log(), /is not "0"/, "the switch itself is never called a typo");
  const key = await web.newSignInKey();
  const third = await thirdHello(g.base, key.pub, key.kid);
  assert.deepEqual(third, { closed: { code: 4001, reason: "bad hello" } }, "a browser with nobody's token gets no challenge");
  const roomId = await room(g.base);
  const device = await deviceByPassword(g.base, roomId, "laptop");
  t.after(() => device.close());
  // The device's id, from the gate's own list.
  const devices = (await (await fetch(`${g.base}/v1/devices?room=${roomId}`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as { devices: { id: string; name: string }[] };
  const id = devices.devices.find((d) => d.name === "laptop")!.id;
  const path = await keyPath(device, id, g.base);
  assert.equal(path.challenge.t, "error");
  assert.equal(path.challenge.code, "unsupported");
  assert.equal(path.add.t, "error");
  assert.equal(path.add.code, "unsupported");
  assert.equal(path.http, 404, "no challenge over HTTP either");
  const after = (await (await fetch(`${g.base}/v1/devices?room=${roomId}`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as { devices: { id: string; signKeys: unknown[] }[] };
  assert.deepEqual(after.devices.find((d) => d.id === id)!.signKeys, [], "no key was attached");
});

test("unset: the same third hello gets its challenge (G2-3a), a device attaches a key (G2-1), the route answers 200", async (t) => {
  const g = await start(t);
  assert.doesNotMatch(g.log(), /sign-in keys are OFF/, "nothing is switched off");
  const key = await web.newSignInKey();
  const third = await thirdHello(g.base, key.pub, key.kid);
  assert.ok("message" in third && third.message.t === "hello.challenge", JSON.stringify(third));
  const roomId = await room(g.base);
  const device = await deviceByPassword(g.base, roomId, "laptop");
  t.after(() => device.close());
  const devices = (await (await fetch(`${g.base}/v1/devices?room=${roomId}`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as { devices: { id: string; name: string }[] };
  const id = devices.devices.find((d) => d.name === "laptop")!.id;
  // The full path, properly: challenge, then the proof by the new key.
  const attach = await web.newSignInKey();
  await device.send({ t: "key.challenge", kid: attach.kid });
  const c = await expect(device, "key.challenge");
  await device.send({ t: "key.add", key: { kid: attach.kid, alg: "ES256", pub: attach.pub }, name: "laptop", challengeId: c.challengeId, sig: await web.prove(attach.privateKey, ["key.add", id, attach.kid, c.challengeId, c.challenge]) });
  assert.equal((await expect(device, "key.added")).t, "key.added");
  assert.equal((await fetch(`${g.base}/v1/auth/challenge?device=${id}&kid=${attach.kid}`)).status, 200);
});

test("any other value is said out loud, and the keys stay on", async (t) => {
  const g = await start(t, { HERDGATE_DEVICE_KEYS: "off" });
  assert.match(g.log(), /HERDGATE_DEVICE_KEYS="off" is not "0" — device sign-in keys stay ON/, "a typo is not a switch");
  const key = await web.newSignInKey();
  const third = await thirdHello(g.base, key.pub, key.kid);
  assert.ok("message" in third && third.message.t === "hello.challenge", JSON.stringify(third));
});
