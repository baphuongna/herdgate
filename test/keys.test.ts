/**
 * Device sign-in keys — the pure half (G2; contract docs/specs/2026-12-06-gate-device-key/
 * G2-device-key-core.md §3.0–§3.1): the record both sides sign, the key id, a key's shape on the
 * wire, proof verification, and the challenge store's one-use / expiry / ceilings.
 *
 * The §3.0 vector is the one constant the PWA's own implementation (src/web/devicekey.js, G2-2)
 * is held to as well. Signatures here are made two ways — WebCrypto, and node:crypto as an
 * independent signer — so the test is never `verify` agreeing with itself.
 */
import assert from "node:assert/strict";
import { createHash, createPrivateKey, createSign, type JsonWebKey } from "node:crypto";
import test from "node:test";
import { authInput, ChallengeStore, importSignPub, kidOf, parseSignKey, parseSignPub, verifyProof, type SignPub } from "../src/cloud/keys.ts";

/** The contract's test key: public because it is a fixture, used for nothing else. */
const PRIV = {
  kty: "EC",
  crv: "P-256",
  x: "64Fu3Bc8rCGh6MRBoNNLibMgzKyMeWsvwWgzNfuEiKw",
  y: "AEFjkHrUoK-efiQ2R7MOWGenjrQmDzBiQmtCuzzM7Yg",
  d: "-oKnfT16k4fQHsH9mFsQMXnWNYCCfpZDmzSudBk75A8",
};
const PUB: SignPub = { kty: "EC", crv: "P-256", x: PRIV.x, y: PRIV.y };
const VECTOR = {
  kid: "k_d9763cbaaaaf",
  fields: ["device.hello", "d_0a1b2c3d", "k_d9763cbaaaaf", "c_0011223344556677", "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"],
  inputLen: 137,
  sha256: "649256b0c79168692b0287cba8d5805ef099992165af66936aa8f134d7e5e20c",
  sig: "THtbwelofk-ZfrUMN4oUaYyvalzx5jCi4_5ZvTDh4IciLfgpYCvDNcLnf8ocp8ZV4uObXv3I7scwvfIk485Tug",
};

const sha256 = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");

/** The independent signer (node:crypto, IEEE P1363 output) — not WebCrypto. */
const signWith = (privJwk: JsonWebKey, data: Uint8Array, dsaEncoding: "ieee-p1363" | "der" = "ieee-p1363"): string =>
  createSign("SHA256").update(data).sign({ key: createPrivateKey({ key: privJwk, format: "jwk" }), dsaEncoding }).toString("base64url");

/** A fresh key pair through WebCrypto, as the browser will hold it: non-extractable, sign-only. */
async function newKey(): Promise<{ pub: SignPub; kid: string; sign: (fields: string[]) => Promise<string> }> {
  const pair = await globalThis.crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const pub = (await globalThis.crypto.subtle.exportKey("jwk", pair.publicKey)) as { kty: "EC"; crv: "P-256"; x: string; y: string };
  const key: SignPub = { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y };
  return {
    pub,
    kid: kidOf(key),
    sign: async (fields) => Buffer.from(await globalThis.crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, authInput(fields))).toString("base64url"),
  };
}

test("keys: the record is the contract's bytes, and the §3.0 vector verifies", async () => {
  const input = authInput(VECTOR.fields);
  assert.equal(input.byteLength, VECTOR.inputLen, "length-prefixed record: 17 + 4 + Σ(4 + len)");
  assert.equal(sha256(input), VECTOR.sha256);
  assert.equal(await verifyProof(PUB, VECTOR.fields, VECTOR.sig), true, "the vector's signature verifies");
  // An independent implementation signs the same bytes to a signature the gate accepts.
  const other = signWith(PRIV, input);
  assert.notEqual(other, VECTOR.sig, "ECDSA is randomized: a second signature differs");
  assert.equal(await verifyProof(PUB, VECTOR.fields, other), true, "...and still verifies");
  // And WebCrypto's own signing, as the browser does it.
  const k = await newKey();
  assert.equal(await verifyProof(k.pub, ["key.add", "d_x", k.kid, "c_1", "ch"], await k.sign(["key.add", "d_x", k.kid, "c_1", "ch"])), true);
});

test("keys: one character anywhere — a field, the purpose, the kid, the challenge — and it fails", async () => {
  for (let i = 0; i < VECTOR.fields.length; i += 1) {
    const changed = [...VECTOR.fields];
    changed[i] = changed[i] + "x";
    assert.equal(await verifyProof(PUB, changed, VECTOR.sig), false, `field ${i} (${VECTOR.fields[i].slice(0, 12)}) is bound`);
  }
  const fewer = VECTOR.fields.slice(0, -1);
  assert.equal(await verifyProof(PUB, fewer, VECTOR.sig), false, "the field count is signed");
  assert.equal(await verifyProof(PUB, [...VECTOR.fields].reverse(), VECTOR.sig), false, "the order is signed");
  // A signature for one purpose never verifies for another — the purpose is the first field.
  const k = await newKey();
  const hello = await k.sign(["device.hello", "d_1", k.kid, "c_1", "ch"]);
  assert.equal(await verifyProof(k.pub, ["key.add", "d_1", k.kid, "c_1", "ch"], hello), false);
});

test("keys: lengths are explicit — [\"ab\",\"c\"] ≠ [\"a\",\"bc\"] — and a name with diacritics is fine", async () => {
  const k = await newKey();
  const abC = authInput(["ab", "c"]);
  const aBc = authInput(["a", "bc"]);
  assert.equal(abC.byteLength, aBc.byteLength, "same bytes count, different record");
  assert.notEqual(sha256(abC), sha256(aBc));
  const sig = await k.sign(["ab", "c"]);
  assert.equal(await verifyProof(k.pub, ["a", "bc"], sig), false);
  assert.equal(await verifyProof(k.pub, ["ab", "c"], sig), true);
  const name = "Điện thoại của Bình, bàn làm việc";
  const s2 = await k.sign(["key.add", "d_1", k.kid, "c_1", "ch", name]);
  assert.equal(await verifyProof(k.pub, ["key.add", "d_1", k.kid, "c_1", "ch", name], s2), true);
  assert.equal(await verifyProof(k.pub, ["key.add", "d_1", k.kid, "c_1", "ch", `${name},`], s2), false, "a trailing comma is a different record");
});

test("keys: the signature must be 64 raw bytes r‖s in base64url — DER, padding, truncation, non-strings are false", async () => {
  const input = authInput(VECTOR.fields);
  const der = signWith(PRIV, input, "der");
  assert.equal(await verifyProof(PUB, VECTOR.fields, der), false, "DER-encoded signature (the other WebCrypto export) is refused");
  assert.equal(await verifyProof(PUB, VECTOR.fields, VECTOR.sig + "="), false, "padding");
  assert.equal(await verifyProof(PUB, VECTOR.fields, VECTOR.sig.slice(0, 85)), false, "truncated");
  assert.equal(await verifyProof(PUB, VECTOR.fields, VECTOR.sig.slice(0, 85) + "+"), false, "not base64url");
  assert.equal(await verifyProof(PUB, VECTOR.fields, VECTOR.sig.slice(1)), false, "shifted");
  for (const bad of [undefined, null, 42, "", {}, []]) assert.equal(await verifyProof(PUB, VECTOR.fields, bad as unknown), false, `${String(bad)} is not a signature`);
});

test("keys: kidOf is derived from the key's content and has the wire's shape", () => {
  assert.equal(kidOf(PUB), VECTOR.kid, "the vector's kid");
  assert.match(kidOf(PUB), /^k_[0-9a-f]{12}$/);
  const flipped: SignPub = { ...PUB, x: `${PUB.x.slice(0, -1)}${PUB.x.endsWith("A") ? "B" : "A"}` };
  assert.notEqual(kidOf(flipped), kidOf(PUB), "one character of the public key moves the kid");
  const k = sha256(Buffer.from(`EC.P-256.${PUB.x}.${PUB.y}`)).slice(0, 12);
  assert.equal(kidOf(PUB), `k_${k}`, "k_ + 12 hex of sha256('EC.P-256.<x>.<y>')");
});

test("keys: parseSignPub takes exactly {kty, crv, x, y} — a private key, key_ops or ext is refused whole", () => {
  assert.deepEqual(parseSignPub(PUB), PUB);
  assert.equal(parseSignPub(null), null);
  assert.equal(parseSignPub("EC"), null);
  assert.equal(parseSignPub([PUB]), null);
  assert.equal(parseSignPub(PRIV), null, "still carries d: a private key, refused without being read further");
  assert.equal(parseSignPub({ ...PUB, key_ops: ["verify"] }), null, "key_ops: would import with the wrong usage");
  assert.equal(parseSignPub({ ...PUB, ext: true }), null);
  assert.equal(parseSignPub({ kty: "EC", crv: "P-256", x: PUB.x }), null, "no y");
  assert.equal(parseSignPub({ kty: "EC", crv: "P-384", x: PUB.x, y: PUB.y }), null, "not P-256");
  assert.equal(parseSignPub({ kty: "EC", crv: "P-256", x: PUB.x.slice(0, 42), y: PUB.y }), null, "x is not 32 bytes");
  assert.equal(parseSignPub({ kty: "EC", crv: "P-256", x: `${PUB.x.slice(0, -1)}+`, y: PUB.y }), null, "not base64url");
  assert.equal(parseSignPub({ kty: "OKP", crv: "Ed25519", x: PUB.x, y: PUB.y }), null);
});

test("keys: parseSignKey names the client's mistake — unsupported-alg, bad-key, kid-mismatch — and takes the real thing", () => {
  const good = { kid: VECTOR.kid, alg: "ES256", pub: PUB };
  const ok = parseSignKey(good);
  assert.ok(ok.ok && ok.key.kid === VECTOR.kid && ok.key.pub.x === PUB.x);
  assert.deepEqual(parseSignKey({ ...good, alg: "EdDSA" }), { ok: false, code: "unsupported-alg" });
  assert.deepEqual(parseSignKey({ ...good, alg: undefined }), { ok: false, code: "unsupported-alg" }, "no alg is not ES256");
  assert.deepEqual(parseSignKey({ ...good, pub: { ...PUB, key_ops: ["verify"] } }), { ok: false, code: "bad-key" });
  assert.deepEqual(parseSignKey({ ...good, pub: PRIV }), { ok: false, code: "bad-key" });
  assert.deepEqual(parseSignKey({ ...good, kid: "k_000000000000" }), { ok: false, code: "kid-mismatch" }, "a kid that is not the hash of pub is refused");
  assert.deepEqual(parseSignKey(null), { ok: false, code: "bad-key" });
  // Extra members on the key object itself are ignored: only what is read matters.
  assert.ok(parseSignKey({ ...good, note: "hi" }).ok);
});

test("keys: a public key that is not a point on the curve imports to nothing and verifies nothing", async () => {
  const zero: SignPub = { kty: "EC", crv: "P-256", x: "A".repeat(43), y: "A".repeat(43) }; // (0, 0): shape right, value wrong
  assert.ok(parseSignPub(zero), "shape checks cannot see the curve");
  assert.equal(await importSignPub(zero), null);
  assert.equal(await verifyProof(zero, VECTOR.fields, VECTOR.sig), false);
  assert.ok(await importSignPub(PUB), "the real key imports");
});

test("keys: challenges are one use — spent by a wrong proof as much as by a right one — and well formed", () => {
  let now = 1_000_000;
  const store = new ChallengeStore(30_000, () => now);
  const c = store.issue("d_1", VECTOR.kid, "ws", "203.0.113.9")!;
  assert.match(c.id, /^c_[0-9a-f]{16}$/);
  assert.match(c.challenge, /^[A-Za-z0-9_-]{43}$/, "32 random bytes, base64url");
  assert.equal(c.expiresAt, now + 30_000);
  const again = store.issue("d_1", VECTOR.kid, "ws", "203.0.113.9")!;
  assert.notEqual(again.challenge, c.challenge, "fresh bytes each time");
  assert.notEqual(again.id, c.id);
  assert.deepEqual(store.take(c.id), c, "first take hands it back");
  assert.equal(store.take(c.id), null, "second take: gone, whoever quotes it next");
  assert.equal(store.take("nope"), null);
  assert.equal(store.take(undefined), null);
  assert.equal(store.take("x".repeat(200)), null, "not a lookup key either");
  assert.equal(store.size, 1, "only the second is left");
});

test("keys: a challenge expires on the gate's clock (keyChallengeTtlMs) and is refused after", () => {
  let now = 5_000_000;
  const store = new ChallengeStore(1_000, () => now);
  const c = store.issue("d_1", VECTOR.kid, "http", "ip")!;
  now += 999;
  assert.ok(store.take(store.issue("d_1", VECTOR.kid, "http", "ip")!.id), "a challenge taken 1 ms early is fine");
  now += 1;
  assert.equal(store.take(c.id), null, "at exactly ttl it is expired");
});

test("keys: 8 pending per (device, asker) — the asker counts, the kid and the channel do not", () => {
  const store = new ChallengeStore(30_000);
  for (let i = 0; i < 8; i += 1) assert.ok(store.issue("d_1", "k_a", "ws", "ip-1"), `${i + 1}/8`);
  assert.equal(store.issue("d_1", "k_a", "ws", "ip-1"), null, "the 9th from the same asker is busy");
  assert.equal(store.issue("d_1", "k_b", "ws", "ip-1"), null, "the ceiling is per device and asker, not per kid");
  assert.equal(store.issue("d_1", "k_a", "http", "ip-1"), null, "nor per channel: one asker, one budget");
  assert.ok(store.issue("d_1", "k_a", "ws", "ip-2"), "another asker has its own 8");
  assert.ok(store.issue("d_2", "k_a", "ws", "ip-1"), "another device has its own 8");
  assert.equal(store.size, 10);
  // An asker outside cannot keep a real device locked out: only its own 8 are spent.
  assert.ok(store.issue("d_1", "k_a", "ws", "ip-3"), "a third asker is not affected by the first two");
});

test("keys: 4 096 challenges in all; a full store refuses the new ask and never erases the old ones; the expired free the room", () => {
  let now = 10_000_000;
  const store = new ChallengeStore(30_000, () => now);
  for (let d = 0; d < 512; d += 1) for (let i = 0; i < 8; i += 1) assert.ok(store.issue(`d_fill_${d}`, "k_a", "ws", "ip-fill"), `fill ${d}/${i}`);
  assert.equal(store.size, 4_096);
  assert.equal(store.issue("d_new", "k_a", "ws", "ip-new"), null, "the store is full: a new ask is refused, not the old ones erased");
  assert.equal(store.size, 4_096, "and nothing honest was dropped to make room");

  now += 30_001;
  const late = store.issue("d_new", "k_a", "ws", "ip-new");
  assert.ok(late, "once the old ones have expired the room is theirs");
  assert.equal(store.size, 1, "the sweep cleared every expired entry");
  assert.equal(store.take(store.issue("d_new", "k_a", "ws", "ip-new")!.id)?.challenge.length, 43);
});

test("keys: forget drops what a closing socket left, and only that", () => {
  const store = new ChallengeStore(30_000);
  const a = store.issue("d_1", "k_a", "ws", "ip")!;
  const b = store.issue("d_1", "k_a", "ws", "ip")!;
  const c = store.issue("d_1", "k_a", "ws", "ip")!;
  store.forget([a.id, b.id, "never-issued"]);
  assert.equal(store.size, 1);
  assert.equal(store.take(a.id), null);
  assert.equal(store.take(b.id), null);
  assert.ok(store.take(c.id), "the one not forgotten is still good");
});
