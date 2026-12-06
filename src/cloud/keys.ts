/*
 * Device sign-in keys (G2; contract G2-device-key-core §3.0–§3.1). A browser keeps an ECDSA P-256 key it
 * cannot export and signs in by proving possession; the gate verifies with the same WebCrypto object
 * (`globalThis.crypto.subtle`) the browser uses, so there is one signature format and no second
 * implementation to drift. Nothing here reads a clock or the network; `ChallengeStore` takes `now`.
 *
 * The signed record is the same bytes on both sides (the PWA keeps its own copy in src/web/devicekey.js,
 * held to this one by a shared test vector): the domain string, the field count, then each field's UTF-8
 * byte length and bytes. Lengths first, so ["ab","c"] and ["a","bc"] are different records and a name
 * with a comma or a diacritic cannot move a field. The record never carries a secret — ids, the
 * challenge, the purpose — so a signature is safe to log; it is not logged all the same.
 */
import { createHash, randomBytes } from "node:crypto";

export const SIGN_ALG = "ES256";

/** The first field of every signed record is its purpose; this domain string precedes all fields. */
const AUTH_DOMAIN = "herdgate.auth.v1";

const encoder = new TextEncoder();
const u32 = (n: number): Uint8Array => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n);
  return b;
};

/** The canonical bytes a device signs over `fields` (`fields[0]` is the purpose). Deterministic. */
export function authInput(fields: readonly string[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [encoder.encode(AUTH_DOMAIN), u32(fields.length)];
  for (const f of fields) {
    const b = encoder.encode(f);
    parts.push(u32(b.length), b);
  }
  // `new Uint8Array(length)` is typed over `ArrayBufferLike`; DOM's `BufferSource` (the herdview tsconfig
  // reads this file through the Gate fixture) only takes a view over an `ArrayBuffer`.
  const out = new Uint8Array(new ArrayBuffer(parts.reduce((n, p) => n + p.length, 0)));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

/** A public sign-in key as the wire carries it: exactly these four JWK members. */
export interface SignPub {
  kty: "EC";
  crv: "P-256";
  x: string;
  y: string;
}
export interface ParsedSignKey {
  kid: string;
  alg: typeof SIGN_ALG;
  pub: SignPub;
}

const COORD = /^[A-Za-z0-9_-]{43}$/; // 32 bytes, base64url without padding
export const KID = /^k_[0-9a-f]{12}$/;

/** `kid` is derived from the key's content: a client cannot name a key something else. */
export function kidOf(pub: SignPub): string {
  return "k_" + createHash("sha256").update(`EC.P-256.${pub.x}.${pub.y}`).digest("hex").slice(0, 12);
}

/**
 * Exactly `{kty:"EC", crv:"P-256", x, y}`. A JWK that still carries `d` is a private key and is refused
 * whole; one carrying `key_ops` or `ext` is refused too — it would be imported with the wrong usage and
 * fail there, which is a worse answer than "bad key" here.
 */
export function parseSignPub(v: unknown): SignPub | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length !== 4 || !("kty" in o) || !("crv" in o) || !("x" in o) || !("y" in o)) return null;
  if (o.kty !== "EC" || o.crv !== "P-256" || typeof o.x !== "string" || typeof o.y !== "string") return null;
  if (!COORD.test(o.x) || !COORD.test(o.y)) return null;
  return { kty: "EC", crv: "P-256", x: o.x, y: o.y };
}

export type SignKeyParse = { ok: true; key: ParsedSignKey } | { ok: false; code: "bad-key" | "kid-mismatch" | "unsupported-alg" };

/**
 * `key.add`'s `key` object: `{kid, alg:"ES256", pub}`. These are shape errors — the client's mistake,
 * not an attack — so the caller answers without a strike and without touching the challenge.
 */
export function parseSignKey(v: unknown): SignKeyParse {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return { ok: false, code: "bad-key" };
  const o = v as Record<string, unknown>;
  if (o.alg !== SIGN_ALG) return { ok: false, code: "unsupported-alg" };
  const pub = parseSignPub(o.pub);
  if (!pub) return { ok: false, code: "bad-key" };
  if (o.kid !== kidOf(pub)) return { ok: false, code: "kid-mismatch" };
  return { ok: true, key: { kid: kidOf(pub), alg: SIGN_ALG, pub } };
}

const subtle = globalThis.crypto.subtle;

/** A WebCrypto key handle, named without the DOM lib (this tsconfig has none). */
type VerifyKey = Awaited<ReturnType<typeof globalThis.crypto.subtle.importKey>>;

/** The public key as a verify-only CryptoKey; null when its point is not on P-256 (shape right, value wrong). */
export async function importSignPub(pub: SignPub): Promise<VerifyKey | null> {
  try {
    return await subtle.importKey("jwk", { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  } catch {
    return null;
  }
}

const SIG = /^[A-Za-z0-9_-]{86}$/; // 64 raw bytes r‖s (IEEE P1363), base64url without padding

/**
 * True when `sigB64url` is a valid ES256 signature of `fields` by `pub`. Anything malformed is false,
 * never a throw: the caller strikes and refuses on false either way.
 */
export async function verifyProof(pub: SignPub, fields: readonly string[], sigB64url: unknown): Promise<boolean> {
  if (typeof sigB64url !== "string" || !SIG.test(sigB64url)) return false;
  const key = await importSignPub(pub);
  if (!key) return false;
  try {
    // A copy over a plain ArrayBuffer: `Buffer` is typed over `ArrayBufferLike`, which DOM's `BufferSource`
    // (the herdview tsconfig reads this file) refuses.
    return await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, new Uint8Array(Buffer.from(sigB64url, "base64url")), authInput(fields));
  } catch {
    return false;
  }
}

export type ChallengeChannel = "ws" | "http";
export interface Challenge {
  id: string;
  deviceId: string;
  kid: string;
  channel: ChallengeChannel;
  /** base64url, 32 random bytes: the one value in here that must never be logged. */
  challenge: string;
  /** Who asked (the gate's client key) — the per-(device, asker) ceiling is counted on this. */
  by: string;
  at: number;
  expiresAt: number;
}

const CHALLENGES_MAX = 4_096;
const CHALLENGES_PER_SUBJECT = 8;
const CHALLENGE_TTL_MS = 30_000;

/**
 * Pending key challenges, RAM only. **One use**: `take` removes an entry whether the proof that quoted
 * it was right or wrong, so a captured proof never verifies twice. Short-lived (30 s by default).
 *
 * Ceilings: 8 pending per (device, asker) — per device alone would let one address outside keep a real
 * device's slot full for as long as it liked, knowing only the device id and kid — and 4 096 in all.
 * When the store is full the expired go first, and if that is not enough the *new* ask is refused: a
 * flood must not erase the challenges honest devices are about to answer (which is what the shared
 * `pruneBudget` would do — it clears the whole map when it cannot free enough).
 */
export class ChallengeStore {
  readonly ttlMs: number;
  readonly #live = new Map<string, Challenge>();
  readonly #now: () => number;
  constructor(ttlMs: number = CHALLENGE_TTL_MS, now: () => number = Date.now) {
    this.ttlMs = ttlMs;
    this.#now = now;
  }

  issue(deviceId: string, kid: string, channel: ChallengeChannel, by: string): Challenge | null {
    const now = this.#now();
    if (this.#live.size >= CHALLENGES_MAX) this.#sweep(now);
    let mine = 0;
    for (const c of this.#live.values()) if (c.deviceId === deviceId && c.by === by) mine += 1;
    if (mine >= CHALLENGES_PER_SUBJECT || this.#live.size >= CHALLENGES_MAX) return null;
    const c: Challenge = {
      id: `c_${randomBytes(8).toString("hex")}`,
      deviceId,
      kid,
      channel,
      challenge: randomBytes(32).toString("base64url"),
      by,
      at: now,
      expiresAt: now + this.ttlMs,
    };
    this.#live.set(c.id, c);
    return c;
  }

  /** Remove and return the challenge: null when unknown, already taken, or expired. */
  take(id: unknown): Challenge | null {
    if (typeof id !== "string" || id.length > 64) return null;
    const c = this.#live.get(id);
    this.#live.delete(id);
    return c && c.expiresAt > this.#now() ? c : null;
  }

  /** Challenges a closing connection asked for and never used: dropped at once, not left to expire. */
  forget(ids: Iterable<string>): void {
    for (const id of ids) this.#live.delete(id);
  }

  get size(): number {
    return this.#live.size;
  }

  #sweep(now: number): void {
    for (const [id, c] of this.#live) if (c.expiresAt <= now) this.#live.delete(id);
  }
}
