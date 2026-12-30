/**
 * A host's `wake` carries a `note` object (`{ kind, agent? }`), and the shape table must say so.
 *
 * Before: `FRAME_SHAPES.agent.wake.note` was `S(64 * 1024, true)` — a string — while the handler reads
 * it as an object (`legs/agent.ts`) and the publisher sends one (`plugin/server/index.mjs`: `{kind:"activity"}`,
 * `{kind:"settle", agent}`). Every real wake was refused `bad-message wake.note` before `wakeDevice`, so an
 * away phone was never rung by its host.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { startCloud } from "../src/cloud/gateway.ts";
import { sendPush } from "../src/cloud/push.ts";
import { generateVapidKeys } from "../src/cloud/vapid.ts";
import { checkFrame, type Envelope } from "../src/protocol/envelope.ts";
import { DeviceSock } from "./util2.ts";

interface UaKeys { publicKey: Buffer; privateKey: Buffer; auth: Buffer }

/** The user-agent side of RFC 8291 + RFC 8188: decrypt one record with the phone's own private key. */
function uaDecrypt(body: Buffer, uaKeys: UaKeys): string {
  const salt = body.subarray(0, 16);
  const rs = body.readUInt32BE(16);
  const idLen = body[20];
  assert.equal(idLen, 65, "keyid carries the 65-byte ephemeral public key");
  const asPublic = body.subarray(21, 21 + idLen);
  const ciphertext = body.subarray(21 + idLen);
  assert.ok(ciphertext.length + 65 <= rs || ciphertext.length <= rs, "ciphertext fits the record size");
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(uaKeys.privateKey);
  const secret = ecdh.computeSecret(asPublic);
  const info = Buffer.concat([Buffer.from("WebPush: info"), uaKeys.publicKey, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", secret, uaKeys.auth, info, 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce"), 12));
  const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  const padded = Buffer.concat([decipher.update(ciphertext.subarray(0, ciphertext.length - 16)), decipher.final()]);
  assert.equal(padded[padded.length - 1], 0x02, "record ends at the 0x02 delimiter (no padding)");
  return padded.subarray(0, padded.length - 1).toString("utf8");
}

const until = async (cond: () => boolean, what: string, ms = 4_000): Promise<void> => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
};

test("wake.note is an object on the table: the shape the publisher sends passes, a string or an array does not", () => {
  const env = (rest: Record<string, unknown>): Envelope => ({ v: 1, t: "wake", ...rest });
  assert.equal(checkFrame(env({ device: "d_1", note: { kind: "activity" } }), "agent"), null, "the publisher's {kind} note");
  assert.equal(checkFrame(env({ device: "d_1", note: { kind: "settle", agent: "worker-a" } }), "agent"), null, "with the agent name");
  assert.equal(checkFrame(env({ device: "d_1" }), "agent"), null, "no note is still a silent wake");
  assert.equal(checkFrame(env({ device: "d_1", note: "activity" }), "agent"), "wake.note", "a string is not the note");
  assert.equal(checkFrame(env({ device: "d_1", note: ["activity"] }), "agent"), "wake.note", "an array is not an object");
});

test("an agent's wake with a note object rings an away device — the encrypted payload carries kind, agent and room", { timeout: 20_000 }, async () => {
  const ACCOUNT = "wake-note-owner";
  const OWNER = { authorization: `Bearer ${ACCOUNT}` };
  const keys = generateVapidKeys();
  const calls: Parameters<typeof sendPush>[] = [];
  const cloud = await startCloud({
    accounts: [{ id: "a", name: "owner", token: ACCOUNT }],
    push: { keys, sub: "mailto:test@herdgate.invalid", send: async (...args) => { calls.push(args); } },
    log: () => {},
  });
  const base = `http://127.0.0.1:${cloud.port}`;
  let dev: DeviceSock | null = null;
  let agent: DeviceSock | null = null;
  try {
    const post = (route: string, body: unknown) => fetch(base + route, {
      method: "POST", headers: { ...OWNER, "content-type": "application/json" }, body: JSON.stringify(body),
    });
    const { code } = await (await post("/v1/agent/code", { name: "wake-host" })).json() as { code: string };
    const { roomId } = await (await post("/v1/agent/approve", { code })).json() as { roomId: string };
    const { roomToken } = await (await fetch(`${base}/v1/agent/code/${code}/status`)).json() as { roomToken: string };

    // A paired device with a keyed push subscription, then gone: a wake only goes to an away device.
    dev = new DeviceSock(base.replace("http", "ws") + "/v1/device/ws");
    await dev.hello({ accountToken: ACCOUNT, name: "owner" });
    await dev.send({ t: "pair.begin", roomId, name: "phone", scope: "read" });
    const grant = await dev.expect("pair.granted") as unknown as { device: { id: string }; deviceSecret: string };
    const device = grant.device.id;
    const ua = createECDH("prime256v1");
    const publicKey = ua.generateKeys();
    const auth = randomBytes(16);
    const sub = await post("/v1/device/push", {
      device, deviceSecret: grant.deviceSecret, endpoint: "https://fcm.googleapis.com/fcm/send/wake-note",
      p256dh: publicKey.toString("base64url"), auth: auth.toString("base64url"),
    });
    assert.equal(sub.status, 200);
    const gone = dev.expectClose();
    dev.ws.close();
    await gone;

    agent = new DeviceSock(base.replace("http", "ws") + "/v1/agent/ws");
    assert.equal((await agent.hello({ roomToken })).t, "hello");

    const uaKeys: UaKeys = { publicKey, privateKey: ua.getPrivateKey(), auth };
    await agent.send({ t: "wake", device, note: { kind: "settle", agent: "worker-a" } });
    await until(() => calls.length === 1, "the settle wake");
    assert.equal(calls[0][0].href, "https://fcm.googleapis.com/fcm/send/wake-note");
    assert.ok(Buffer.isBuffer(calls[0][3]), "the keyed subscription gets an encrypted payload");
    assert.equal(calls[0][4], "normal");
    assert.deepEqual(JSON.parse(uaDecrypt(calls[0][3]!, uaKeys)), { v: 1, kind: "settle", agent: "worker-a", room: roomId }, "kind, agent and room, as the publisher meant them");

    await agent.send({ t: "wake", device, note: { kind: "needs-you" } });
    await until(() => calls.length === 2, "the urgent wake");
    assert.equal(calls[1][4], "high", "needs-you is urgent");
    assert.equal(JSON.parse(uaDecrypt(calls[1][3]!, uaKeys)).kind, "needs-you");

    // The handler still judges the meaning; a bad kind is `bad-message`, and a string never reaches it.
    await agent.send({ t: "wake", device, note: { kind: "nope" } });
    const kind = await agent.expect("error");
    assert.deepEqual([kind.code, kind.message], ["bad-message", "wake.note.kind"]);
    await agent.send({ t: "wake", device, note: "activity" });
    const shape = await agent.expect("error");
    assert.deepEqual([shape.code, shape.message], ["bad-message", "wake.note"]);
    assert.equal(calls.length, 2, "a refused note sends nothing");
  } finally {
    dev?.ws.close();
    agent?.ws.close();
    await cloud.close();
  }
});
