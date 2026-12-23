/**
 * herdgate E2E payloads — Noise_XX over the opaque payload channel.
 *
 * One canonical implementation, two runtimes: this file is copied verbatim to
 * `src/web/e2e.js` for the PWA (a test asserts the two never drift). Everything
 * runs on WebCrypto (`globalThis.crypto.subtle` — Node ≥ 20 exposes the same
 * object globally), so the plugin and the browser execute identical logic.
 *
 * Scheme: Noise_XX with P-256 ECDH, SHA-256 and AES-256-GCM
 * (Noise_XX_P256_AESGCM_SHA256). The device initiates after pairing; the host
 * answers with its long-lived static key (TOFU — the device learns its
 * fingerprint from the decrypted handshake and compares it on every later
 * session). After handshake, payloads travel as `{op:"e2e", n:<u64>, c:<b64>}`;
 * the cloud keeps routing them blind.
 *
 * The cloud never sees any of this: the handshake and all ciphertext travel
 * inside `frame.payload`, which the gateway does not parse (DESIGN.md §3).
 */

/** The Noise protocol name; its hash seeds the chaining state (spec §5.1). */
export const NOISE_NAME = "Noise_XX_P256_AESGCM_SHA256";
export const KEY_LEN = 32;
export const PUB_LEN = 65; // uncompressed P-256 point: 0x04 ‖ X ‖ Y

/** Session lifetime (Paseo lesson: handshake lifetime). A transport key that lives
 *  forever erodes forward secrecy — compromising it exposes the WHOLE session since
 *  the handshake. Rotation fences exposure to the slice since the last handshake.
 *  Bounds: messages per direction (far under nonce exhaustion at 2^32) or wall time,
 *  whichever comes first. The device initiates; the host's `e2e.init` handler swaps
 *  the session in place, so rotation is just a fresh handshake. */
export const REKEY_AFTER_MESSAGES = 2 ** 24;
export const REKEY_AFTER_MS = 24 * 60 * 60 * 1000;

/** True when a READY channel has reached either lifetime bound. */
export function needsRekey(ch, now = Date.now()) {
  if (!ch?.ready()) return false;
  return ch.usage() >= REKEY_AFTER_MESSAGES || now - ch.handshakeAt >= REKEY_AFTER_MS;
}

// ---- byte helpers (kept dependency-free; typed arrays only) ----------------

export function b64e(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64d(s) {
  const bin = atob(s);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
export const utf8e = (s) => new TextEncoder().encode(s);
export const utf8d = (u8) => new TextDecoder().decode(u8);
export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Legacy pin matching is used only to upgrade existing browser pins. */
function legacyFingerprint(pub) {
  return b64e(pub.slice(0, 8)).replace(/[^A-Za-z0-9]/g, "").toLowerCase().slice(0, 12);
}

export async function fingerprint(pub) {
  return "SHA256:" + b64e(await sha256(pub)).replace(/=+$/, "");
}

// ---- WebCrypto plumbing ----------------------------------------------------

const subtle = globalThis.crypto.subtle;

async function sha256(data) {
  return new Uint8Array(await subtle.digest("SHA-256", data));
}
async function hmac(keyBytes, data) {
  const key = await subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await subtle.sign("HMAC", key, data));
}
/** Noise's HKDF: two outputs (ck', k) from a chaining key and input key material. */
async function hkdf2(chainingKey, ikm) {
  const temp = await hmac(chainingKey, ikm);
  const o1 = await hmac(temp, new Uint8Array([0x01]));
  const o2 = await hmac(temp, concat(o1, new Uint8Array([0x02])));
  return [o1, o2];
}

/** ECDH over P-256; returns the 32-byte shared secret (the X coordinate). */
/** ECDH with a P-256 private key: given as a JWK (a handshake's ephemeral, the publisher's identity file)
 *  or as the key object itself (a device's identity, kept non-extractable in IndexedDB — gate-identity 04). */
async function dh(privKey, peerPubRaw) {
  const priv = privKey?.type === "private" ? privKey : await subtle.importKey("jwk", privKey, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const pub = await subtle.importKey("raw", peerPubRaw, { name: "ECDH", namedCurve: "P-256" }, false, []);
  return new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: pub }, priv, 256));
}

/** A P-256 pair. Extractable by default — `{ jwk, pub }`, the JWK travelling with it (the publisher's
 *  identity file, a handshake's ephemeral). Asked non-extractable it is `{ priv, pub }`: the private half is
 *  the key object alone, `deriveBits` only, nothing anywhere holds its bytes. */
export async function generateKeyPair(extractable = true) {
  const pair = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, extractable, ["deriveBits"]);
  const pub = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  if (!extractable) return { priv: pair.privateKey, pub };
  const jwk = await subtle.exportKey("jwk", pair.privateKey);
  return { jwk, pub };
}

// ---- CipherState (Noise spec §5.2) ------------------------------------------

class CipherState {
  k = null;
  n = 0;
  #tail = Promise.resolve();
  setKey(k) {
    this.k = k;
  }
  nonce(n) {
    // 96-bit: 4 zero bytes ‖ BE64(n); sessions are bounded below 2^32.
    const iv = new Uint8Array(12);
    new DataView(iv.buffer).setUint32(8, n);
    return iv;
  }
  #enqueue(operation) {
    const result = this.#tail.then(operation);
    this.#tail = result.catch(() => {});
    return result;
  }
  encrypt(ad, plaintext) {
    return this.#enqueue(async () => {
      if (this.n >= 0xffffffff) throw new Error("e2e: nonce exhausted");
      const n = this.n++;
      const key = await subtle.importKey("raw", this.k, "AES-GCM", false, ["encrypt"]);
      const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv: this.nonce(n), additionalData: ad, tagLength: 128 }, key, plaintext));
      return { ct, n };
    });
  }
  decrypt(ad, ciphertext, n) {
    return this.#enqueue(async () => {
      if (this.n >= 0xffffffff || (n !== undefined && n !== this.n)) throw new Error("e2e: invalid nonce counter");
      const key = await subtle.importKey("raw", this.k, "AES-GCM", false, ["decrypt"]);
      const pt = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: this.nonce(this.n), additionalData: ad, tagLength: 128 }, key, ciphertext));
      this.n += 1;
      return pt;
    });
  }
}

// ---- the handshake ----------------------------------------------------------
//
//   device →  e_dev                       (msg1: 65 B raw)
//   host   →  e_host ‖ ENC0(s_host)       (msg2: ENC0 = plaintext when k unset)
//   device →  ENC0(s_dev)                 (msg3)
//
// tokens:  -> e        <- e, ee, s, es        -> s, se
//   ee = DH(e_dev, e_host)   es = DH(e_dev, s_host)   se = DH(e_host, s_dev)
//
// then Split() gives one CipherState per direction; every transport message is
// AES-GCM under it with the final handshake hash as associated data.

class Handshake {
  h = null;
  ck = null;
  cs = new CipherState();
  async reset() {
    const nameBytes = utf8e(NOISE_NAME);
    this.h = nameBytes.length === KEY_LEN ? nameBytes : await sha256(nameBytes);
    this.ck = this.h;
    this.cs = new CipherState();
  }
  async mixHash(data) {
    this.h = await sha256(concat(this.h, data));
  }
  async mixKey(ikm) {
    const [ck, k] = await hkdf2(this.ck, ikm);
    this.ck = ck;
    this.cs = new CipherState();
    this.cs.setKey(k);
  }
  /** The `s` token: transport under the current key, else in the clear (ENC0). */
  async writeTokenStatic(pubRaw) {
    const out = this.cs.k ? (await this.cs.encrypt(this.h, pubRaw)).ct : pubRaw;
    await this.mixHash(out);
    return out;
  }
  async readTokenStatic(bytes) {
    const pt = this.cs.k ? await this.cs.decrypt(this.h, bytes) : bytes;
    await this.mixHash(bytes);
    return pt;
  }
  async split() {
    const [k1, k2] = await hkdf2(this.ck, new Uint8Array(0));
    const c1 = new CipherState();
    const c2 = new CipherState();
    c1.setKey(k1);
    c2.setKey(k2);
    return [c1, c2];
  }
}

/** The device side (initiator). `self` is {jwk, pub} from generateKeyPair(). */
export class DeviceChannel {
  #hs = new Handshake();
  #self = null;
  #e = null;
  sendCs = null;
  recvCs = null;
  hostFingerprint = null;
  handshakeAt = 0; // set when Split() runs — the rotation clock starts at ready
  constructor(self) {
    this.#self = self;
  }
  /** msg1 payload for `{op:"e2e.init", e}`. */
  async begin() {
    await this.#hs.reset();
    this.#e = await generateKeyPair();
    await this.#hs.mixHash(this.#e.pub);
    return { e: b64e(this.#e.pub) };
  }
  /** Feed the host's `{op:"e2e.reply", e, c}`; returns the msg3 payload. */
  async acceptReply(msg, expectedHost = null) {
    const eHost = b64d(msg.e);
    if (eHost.length !== PUB_LEN) throw new Error("e2e: bad host ephemeral");
    await this.#hs.mixHash(eHost);
    await this.#hs.mixKey(await dh(this.#e.jwk, eHost)); // ee
    const sHost = await this.#hs.readTokenStatic(b64d(msg.c)); // s
    if (sHost.length !== PUB_LEN) throw new Error("e2e: bad host static");
    const fp = await fingerprint(sHost);
    if (expectedHost && expectedHost !== fp && (expectedHost.startsWith("SHA256:") || expectedHost !== legacyFingerprint(sHost))) {
      throw Object.assign(new Error("e2e: host key changed"), { code: "host-key-changed" });
    }
    this.hostFingerprint = fp;
    await this.#hs.mixKey(await dh(this.#e.jwk, sHost)); // es (e_dev × s_host)
    const c = await this.#hs.writeTokenStatic(this.#self.pub); // s_dev
    await this.#hs.mixKey(await dh(this.#self.jwk ?? this.#self.priv, eHost)); // se (e_host × s_dev)
    const [c1, c2] = await this.#hs.split();
    this.sendCs = c1; // device → host
    this.recvCs = c2; // host → device
    this.handshakeAt = Date.now();
    this.#e = null;
    return { c: b64e(c) };
  }
  ready() {
    return Boolean(this.sendCs && this.recvCs);
  }
  /** Messages carried under the current keys (max of both directions). */
  usage() {
    return Math.max(this.sendCs?.n ?? 0, this.recvCs?.n ?? 0);
  }
  async send(obj) {
    const { ct, n } = await this.sendCs.encrypt(this.#hs.h, utf8e(JSON.stringify(obj)));
    return { op: "e2e", n, c: b64e(ct) };
  }
  async recv(msg) {
    return receive(this.recvCs, this.#hs.h, msg);
  }
}

/** The host side (responder): one instance per device. */
export class HostChannel {
  #hs = new Handshake();
  #self = null;
  #e = null;
  sendCs = null;
  recvCs = null;
  deviceFingerprint = null;
  handshakeAt = 0; // set when Split() runs — the rotation clock starts at ready
  constructor(self) {
    this.#self = self;
  }
  /** Feed the device's `{op:"e2e.init", e}`; returns the msg2 payload. */
  async acceptInit(msg) {
    await this.#hs.reset();
    const eDev = b64d(msg.e);
    if (eDev.length !== PUB_LEN) throw new Error("e2e: bad device ephemeral");
    await this.#hs.mixHash(eDev);
    this.#e = await generateKeyPair();
    await this.#hs.mixHash(this.#e.pub);
    await this.#hs.mixKey(await dh(this.#e.jwk, eDev)); // ee (e_dev × e_host)
    const c = await this.#hs.writeTokenStatic(this.#self.pub); // s_host
    await this.#hs.mixKey(await dh(this.#self.jwk, eDev)); // es (e_dev × s_host)
    return { e: b64e(this.#e.pub), c: b64e(c) };
  }
  /** Feed the device's `{op:"e2e.finish", c}`; the channel is ready afterwards. */
  async acceptFinish(msg) {
    const sDev = await this.#hs.readTokenStatic(b64d(msg.c)); // s_dev
    if (sDev.length !== PUB_LEN) throw new Error("e2e: bad device static");
    this.deviceFingerprint = await fingerprint(sDev);
    await this.#hs.mixKey(await dh(this.#e.jwk, sDev)); // se (e_host × s_dev)
    const [c1, c2] = await this.#hs.split();
    this.recvCs = c1; // device → host (c1 encrypts initiator→responder)
    this.sendCs = c2; // host → device
    this.handshakeAt = Date.now();
    this.#e = null;
  }
  ready() {
    return Boolean(this.sendCs && this.recvCs);
  }
  /** Messages carried under the current keys (max of both directions). */
  usage() {
    return Math.max(this.sendCs?.n ?? 0, this.recvCs?.n ?? 0);
  }
  async send(obj) {
    const { ct, n } = await this.sendCs.encrypt(this.#hs.h, utf8e(JSON.stringify(obj)));
    return { op: "e2e", n, c: b64e(ct) };
  }
  async recv(msg) {
    return receive(this.recvCs, this.#hs.h, msg);
  }
}

async function receive(cipher, handshakeHash, msg) {
  if (!Number.isInteger(msg.n) || msg.n < 0 || msg.n >= 0xffffffff) throw new Error("e2e: invalid nonce counter");
  const plaintext = await cipher.decrypt(handshakeHash, b64d(msg.c), msg.n);
  return JSON.parse(utf8d(plaintext));
}
