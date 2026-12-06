/**
 * herdgate device sign-in key — the browser's half of the gate's challenge–proof sign-in
 * (contract: docs/specs/2026-12-06-gate-device-key/G2-device-key-core.md §2.3, §3.0, §3a–§3c).
 *
 * One canonical implementation of the signed record and the proof, on WebCrypto
 * (`globalThis.crypto.subtle` — Node ≥ 20 exposes the same object), so the PWA, the Firefox
 * measurement and the Node tests (test/web-devicekey.test.ts) run identical bytes. The private
 * key is generated non-extractable and never leaves this browser; what goes to the gate is the
 * public point, and a signature over ids and a one-use challenge — never a secret.
 *
 * The storage half takes `indexedDB` as a parameter, so a bare VM (the PWA test harness) can
 * stand in for it. Nothing here touches the DOM, the network, or localStorage.
 */

export const SIGN_ALG = "ES256";

/** The first field of every signed record is its purpose; this domain string precedes all fields. */
const AUTH_DOMAIN = "herdgate.auth.v1";

const encoder = new TextEncoder();
const u32 = (n) => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n);
  return b;
};

/**
 * The bytes a device signs over `fields` (`fields[0]` is the purpose): the domain, the field
 * count, then each field's UTF-8 byte length and bytes. The same bytes the gate builds
 * (src/cloud/keys.ts `authInput`); held together by the test vector in §3.0.
 */
export function authInput(fields) {
  const parts = [encoder.encode(AUTH_DOMAIN), u32(fields.length)];
  for (const f of fields) {
    const b = encoder.encode(f);
    parts.push(u32(b.length), b);
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

// ---- byte helpers (no Buffer, no btoa: the same file runs in a worker, a tab and Node) -----

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function b64url(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 3) {
    const n = ((u8[i] ?? 0) << 16) | ((u8[i + 1] ?? 0) << 8) | (u8[i + 2] ?? 0);
    s += B64URL[n >>> 18] + B64URL[(n >>> 12) & 63];
    s += i + 1 < u8.length ? B64URL[(n >>> 6) & 63] : "";
    s += i + 2 < u8.length ? B64URL[n & 63] : "";
  }
  return s;
}
function b64urlToBytes(s) {
  const out = [];
  let bits = 0, acc = 0;
  for (const ch of s) {
    const v = B64URL.indexOf(ch);
    if (v < 0) throw new Error("not base64url");
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >>> bits) & 255);
    }
  }
  return Uint8Array.from(out);
}
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");

/** WebCrypto where this context has it: null on plain http outside loopback, or in an old browser. */
export function subtle(crypto = globalThis.crypto) {
  return crypto?.subtle ?? null;
}

/** A fresh P-256 pair. The private half cannot be exported and can only sign. */
export async function signKeyPair(crypto = globalThis.crypto) {
  const s = subtle(crypto);
  if (!s) throw new Error("WebCrypto is not available in this context");
  return s.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

/** The public key as the wire takes it: exactly four JWK members. (WebCrypto's own export carries
 *  `key_ops` and `ext` too — the gate answers `bad-key` to those, by contract.) */
export async function publicJwk(publicKey, crypto = globalThis.crypto) {
  const jwk = await subtle(crypto).exportKey("jwk", publicKey);
  return { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y };
}

/** The key id, as the gate derives it: `k_` + 12 hex of sha256("EC.P-256.<x>.<y>"). */
export async function kidOf(pub, crypto = globalThis.crypto) {
  const digest = await subtle(crypto).digest("SHA-256", encoder.encode(`EC.P-256.${pub.x}.${pub.y}`));
  return "k_" + hex(new Uint8Array(digest)).slice(0, 12);
}

/** A sign-in key as this browser keeps it: both halves (CryptoKeys), the public JWK, the kid. */
export async function newSignInKey(crypto = globalThis.crypto, now = () => new Date()) {
  const pair = await signKeyPair(crypto);
  const pub = await publicJwk(pair.publicKey, crypto);
  return { privateKey: pair.privateKey, publicKey: pair.publicKey, pub, kid: await kidOf(pub, crypto), at: now().toISOString() };
}

/** ES256 over `authInput(fields)` by `privateKey`: 64 raw bytes r‖s, base64url. */
export async function prove(privateKey, fields, crypto = globalThis.crypto) {
  return b64url(new Uint8Array(await subtle(crypto).sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, authInput(fields))));
}

/** The other direction, for tests and for anyone rehearsing a proof: true when `sig` verifies. */
export async function verifyProof(pub, fields, sig, crypto = globalThis.crypto) {
  const s = subtle(crypto);
  if (typeof sig !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(sig)) return false;
  try {
    const key = await s.importKey("jwk", { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await s.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64urlToBytes(sig), authInput(fields));
  } catch {
    return false;
  }
}

// ---- storage: one record per gate, in IndexedDB --------------------------------
//
// The record is the store's own contract with itself:
//   { scope, current, keys: { [kid]: { privateKey, publicKey, pub, at } } }
// `scope` is the gate's base URL (a key is per gate: one browser may talk to several), `current`
// is the kid the browser uses from now on, and `keys` holds every key still in play — a rotation
// keeps the old one until each pairing of this browser that used it has moved on (app.js prunes).
// CryptoKey objects structured-clone into IndexedDB with `extractable` and `usages` intact.

export const STORE_NAME = "herdgate.devicekey";
const STORE = "keys";

/** Resolve a small store API, or reject with the reason (no IndexedDB here, the open failed). */
export function openStore(indexedDB, name = STORE_NAME) {
  return new Promise((resolve, reject) => {
    if (!indexedDB) return reject(new Error("IndexedDB is not available in this context"));
    let req;
    try { req = indexedDB.open(name, 1); } catch (e) { return reject(e); }
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: "scope" }); };
    req.onerror = () => reject(req.error ?? new Error("the sign-in key store could not be opened"));
    req.onsuccess = () => {
      const db = req.result;
      const run = (mode, op) => new Promise((done, fail) => {
        let tx;
        try { tx = db.transaction(STORE, mode); } catch (e) { return fail(e); }
        const request = op(tx.objectStore(STORE));
        let result;
        request.onsuccess = () => { result = request.result; };
        tx.oncomplete = () => done(result);
        tx.onerror = () => fail(tx.error ?? new Error("the sign-in key store failed"));
        tx.onabort = () => fail(tx.error ?? new Error("the sign-in key store was aborted"));
      });
      resolve({
        /** The record for a gate, or undefined before the first key. */
        get: (scope) => run("readonly", (s) => s.get(scope)),
        put: (record) => run("readwrite", (s) => s.put(record)),
        clear: () => run("readwrite", (s) => s.clear()),
        close: () => db.close(),
      });
    };
  });
}
