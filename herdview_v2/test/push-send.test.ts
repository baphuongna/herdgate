/*
 * learn-orca-paseo-3 ticket 02 — the sender's maths proved by an independent implementation: the message
 * is encrypted with `adapter/push-send.ts` (node:crypto) and decrypted here with WebCrypto, the browser's
 * own; the VAPID token is read back and its signature verified with the public key. `send()` is exercised
 * against an injected fetch for the four answers of RFC 8030 that change what we do next.
 */
import { webcrypto } from "node:crypto";
import { encrypt, send, topicOf, vapidJwt, type SendOutcome } from "../adapter/push-send.ts";
import assert from "node:assert/strict";
import { createPushStore } from "../adapter/push-store.ts";
import { test } from "node:test";
import { TEST_PUSH } from "../src/lib/protocol/push.ts";

const subtle = webcrypto.subtle;
const enc = new TextEncoder();
/** WebCrypto wants arrays over a plain `ArrayBuffer`; every array here is a copy into one. */
type Bytes = Uint8Array<ArrayBuffer>;
const bytes = (source: Uint8Array): Bytes => {
  const out = new Uint8Array(source.length);
  out.set(source);
  return out;
};
const b64url = (value: Uint8Array): string => Buffer.from(value).toString("base64url");
const concat = (...parts: readonly Uint8Array[]): Bytes => {
  const sizes = parts.map((part) => part.byteLength);
  const out = new Uint8Array(sizes.reduce((sum, size) => sum + size, 0));
  parts.reduce((offset, part) => {
    out.set(part, offset);
    return offset + part.byteLength;
  }, 0);
  return out;
};

/** A device as the browser makes one: an ECDH pair, the raw public point, a 16-byte auth secret. */
async function device() {
  const pair = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const exported = await subtle.exportKey("raw", pair.publicKey);
  const publicRaw = new Uint8Array(exported);
  const auth = webcrypto.getRandomValues(new Uint8Array(16));
  return { pair, publicRaw, auth, keys: { p256dh: b64url(publicRaw), auth: b64url(auth) } };
}

const hkdf = (salt: Bytes, ikm: Bytes, info: Bytes, length: number): Promise<Bytes> =>
  subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]).then((key) =>
    subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8)).then((bits) => new Uint8Array(bits));

/** RFC 8291 §4 + RFC 8188 read back: header fields, CEK/NONCE, AES-GCM with the header as AAD, the record's delimiter and padding removed. */
async function decrypt(body: Bytes, target: Awaited<ReturnType<typeof device>>): Promise<{ text: string; header: Bytes; rs: number; keyid: Bytes }> {
  assert.equal(body[20], 65, "idlen names a raw P-256 point");
  const salt = body.subarray(0, 16);
  const rs = (body[16]! << 24) | (body[17]! << 16) | (body[18]! << 8) | body[19]!;
  const keyid = body.subarray(21, 21 + 65);
  const header = body.subarray(0, 21 + 65);
  const asKey = await subtle.importKey("raw", keyid, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: asKey }, target.pair.privateKey, 256));
  const prkKey = await hkdf(target.auth, shared, concat(enc.encode("WebPush: info\0"), target.publicRaw, keyid), 32);
  const cek = await subtle.importKey("raw", await hkdf(salt, prkKey, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["decrypt"]);
  const nonce = await hkdf(salt, prkKey, enc.encode("Content-Encoding: nonce\0"), 12);
  const plaintext = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: nonce, additionalData: header, tagLength: 128 }, cek, body.subarray(21 + 65)));
  let end = plaintext.length;
  while (end > 0 && plaintext[end - 1] === 0) end -= 1;
  assert.equal(plaintext[end - 1], 0x02, "the last record ends with the 0x02 delimiter");
  return { text: new TextDecoder().decode(plaintext.subarray(0, end - 1)), header, rs, keyid };
}

const SPKI_PREFIX: Bytes = Uint8Array.from([0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00]);

test("a push message encrypts with node:crypto and decrypts with WebCrypto", async () => {
  const target = await device();
  const payload = enc.encode(JSON.stringify(TEST_PUSH));
  const { body } = encrypt(payload, target.keys, () => webcrypto.getRandomValues(new Uint8Array(16)));
  const back = await decrypt(bytes(body), target);
  assert.deepEqual(back.text, JSON.stringify(TEST_PUSH));
  assert.equal(back.rs, 4_096);
  assert.equal(b64url(back.keyid).length, 87, "keyid is the ephemeral public point, 65 bytes");
});

test("a different salt and ephemeral key every time; the same input still reads back the same", async () => {
  const target = await device();
  const payload = enc.encode("x");
  const one = bytes(encrypt(payload, target.keys).body);
  const two = bytes(encrypt(payload, target.keys).body);
  assert.notDeepEqual([...one.subarray(0, 16)], [...two.subarray(0, 16)], "the record salt differs");
  assert.notDeepEqual([...one.subarray(21, 86)], [...two.subarray(21, 86)], "the ephemeral key differs");
  assert.equal((await decrypt(one, target)).text, "x");
  assert.equal((await decrypt(two, target)).text, "x");
});

test("a payload of 3 900 bytes fits one record; the body is header + ciphertext + 16-byte tag", async () => {
  const target = await device();
  const payload = new Uint8Array(3_900).fill(0x41);
  const body = bytes(encrypt(payload, target.keys).body);
  assert.equal(body.length, 21 + 65 + 3_900 + 1 + 16, "header, then plaintext + delimiter + tag");
  const back = await decrypt(body, target);
  assert.equal(back.text.length, 3_900);
});

test("the VAPID token names the endpoint's origin, lives 12 hours and verifies with the public key", async () => {
  const dir = await import("node:fs").then((fs) => fs.mkdtempSync("/tmp/hv-push-test-"));
  const keys = await createPushStore({ dir }).keys();
  const now = 1_790_000_000_000;
  const jwt = vapidJwt("https://fcm.googleapis.com/wpush/v1/abc", keys, now, "mailto:herdview@test");
  const [header, claims, signature] = jwt.split(".") as [string, string, string];
  const decode = (part: string): unknown => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  assert.deepEqual(decode(header), { typ: "JWT", alg: "ES256" });
  const body = decode(claims) as { aud: string; exp: number; sub: string };
  assert.equal(body.aud, "https://fcm.googleapis.com");
  assert.equal(body.exp, Math.floor(now / 1_000) + 12 * 60 * 60);
  assert.equal(body.sub, "mailto:herdview@test");
  const publicSpki = await subtle.importKey("spki", concat(SPKI_PREFIX, new Uint8Array(Buffer.from(keys.publicKey, "base64url"))), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.equal(await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicSpki, new Uint8Array(Buffer.from(signature, "base64url")), bytes(enc.encode(`${header}.${claims}`))), true);
  assert.equal(Buffer.from(signature, "base64url").length, 64, "r || s, 32 bytes each");
});

test("send() posts every header the RFCs name and maps the four answers that matter", async () => {
  const target = await device();
  const dir = await import("node:fs").then((fs) => fs.mkdtempSync("/tmp/hv-push-test-"));
  const keys = await createPushStore({ dir }).keys();
  const seen: Request[] = [];
  let answer = 201;
  let retryAfter = "30";
  const fakeFetch = (async (request: Request | URL) => {
    seen.push(request as Request);
    return new Response(null, { status: answer, headers: answer === 429 ? { "retry-after": retryAfter } : {} });
  }) as typeof fetch;
  const options = { ttl: 3_600, urgency: "high" as const, topic: topicOf("host", "pane", "waiting"), subject: "mailto:herdview@test", fetch: fakeFetch, now: () => 1_790_000_000_000 };
  const payload = enc.encode("{}");
  const out: SendOutcome[] = [];
  for (const status of [201, 404, 410, 429, 500]) {
    answer = status;
    out.push(await send("https://push.example/x", payload, target.keys, keys, options));
  }
  assert.deepEqual(out.map((o) => o.kind), ["sent", "gone", "gone", "retry", "failed"]);
  assert.equal((out[3] as { retryAfterMs: number }).retryAfterMs, 30_000);
  const request = seen[0]!;
  assert.equal(request.method, "POST");
  assert.equal(request.headers.get("ttl"), "3600");
  assert.equal(request.headers.get("content-encoding"), "aes128gcm");
  assert.equal(request.headers.get("content-type"), "application/octet-stream");
  assert.equal(request.headers.get("urgency"), "high");
  assert.equal(request.headers.get("topic"), options.topic);
  assert.equal(options.topic.length, 32);
  const auth = request.headers.get("authorization") ?? "";
  assert.ok(auth.startsWith("vapid t=") && auth.endsWith(`, k=${keys.publicKey}`), auth);
  assert.equal(auth.match(/\./g)?.length, 2, "header.payload.signature");
  assert.equal((await request.arrayBuffer()).byteLength > 21 + 65, true);
  retryAfter = "garbage";
  answer = 429;
  assert.equal(((await send("https://push.example/x", payload, target.keys, keys, options)) as { retryAfterMs: number }).retryAfterMs, 60_000, "an unreadable Retry-After falls back to a minute");
  const dropped = await send("https://push.example/x", payload, target.keys, keys, { ...options, fetch: (async () => { throw new Error("offline"); }) as typeof fetch });
  assert.deepEqual(dropped, { kind: "failed", status: 0 });
});
