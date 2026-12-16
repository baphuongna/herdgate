/*
 * Push send (learn-orca-paseo-3, ticket 02): một thông báo đẩy Web Push, mã hoá và ký bằng `node:crypto`
 * — không thêm dependency (luật K: một gói mới cần một quyết định). Ba tiêu chuẩn, mỗi phần một việc:
 *
 * - RFC 8291 §4: PRK_key = HKDF(muối = `auth`, ikm = ECDH(as_private, ua_public), info = "WebPush: info\0"
 *   || ua_public || as_public, 32); với muối ngẫu nhiên 16 byte của bản ghi: CEK = HKDF(muối, PRK_key,
 *   "Content-Encoding: aes128gcm\0", 16), NONCE = HKDF(muối, PRK_key, "Content-Encoding: nonce\0", 12).
 * - RFC 8188 (aes128gcm): header `salt(16) || rs(4) || idlen(1) || keyid(65 = as_public)`; một bản ghi
 *   `plaintext || 0x02`, AES-128-GCM với AAD = header; thân = header || ciphertext || tag.
 * - RFC 8292 (VAPID): JWT ES256 `{ aud, exp, sub }` ký r||s; `Authorization: vapid t=<jwt>, k=<as_public>`;
 *   RFC 8030: `TTL`, `Urgency`, `Topic`.
 *
 * Pure của mạng (tiêm `fetch`, `now`, nguồn ngẫu nhiên) — test giải mã lại bằng WebCrypto, một cài đặt
 * khác của cùng phép toán, rồi đọc lại các header.
 */
import { createCipheriv, createECDH, createHash, hkdfSync, randomBytes, sign, type KeyObject } from "node:crypto";
import type { PushSubscriptionKeys } from "../src/lib/protocol/push.ts";

const CURVE = "prime256v1";
/** One record holds a notification many times over; a second record is never needed. */
const RECORD_SIZE = 4_096;
const VAPID_TTL_MS = 12 * 60 * 60_000;
const encoder = new TextEncoder();

const b64url = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64url");
const fromB64url = (text: string): Uint8Array => new Uint8Array(Buffer.from(text, "base64url"));
const concat = (...parts: readonly Uint8Array[]): Buffer => Buffer.concat(parts.map((part) => Buffer.from(part)));
const hkdf = (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Buffer =>
  Buffer.from(hkdfSync("sha256", ikm, salt, info, length));

const RECORD_SIZE_BYTES = Uint8Array.of(0, 0, RECORD_SIZE >> 8, RECORD_SIZE & 0xff);

export interface Encrypted {
  /** What goes on the wire: the content-coding header, then the ciphertext and its tag. */
  readonly body: Buffer;
}

/** RFC 8291 §4 + RFC 8188 for one record. `random` yields the 16-byte record salt (injected in tests). */
export function encrypt(payload: Uint8Array, keys: PushSubscriptionKeys, random: () => Uint8Array = () => randomBytes(16)): Encrypted {
  const uaPublic = fromB64url(keys.p256dh);
  const auth = fromB64url(keys.auth);
  const as = createECDH(CURVE);
  as.generateKeys();
  const asPublic = new Uint8Array(as.getPublicKey(null, "uncompressed"));
  const shared = new Uint8Array(as.computeSecret(uaPublic));
  const prkKey = hkdf(auth, shared, concat(encoder.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = random();
  const cek = hkdf(salt, new Uint8Array(prkKey), encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, new Uint8Array(prkKey), encoder.encode("Content-Encoding: nonce\0"), 12);
  const header = concat(salt, RECORD_SIZE_BYTES, Uint8Array.of(asPublic.length), asPublic);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  cipher.setAAD(header);
  const encrypted = concat(cipher.update(concat(payload, Uint8Array.of(0x02))), cipher.final(), cipher.getAuthTag());
  return { body: concat(header, encrypted) };
}

export type SendOutcome =
  | { readonly kind: "sent"; readonly status: number }
  | { readonly kind: "gone"; readonly status: number }
  | { readonly kind: "retry"; readonly status: number; readonly retryAfterMs: number }
  | { readonly kind: "failed"; readonly status: number };

export type Urgency = "very-low" | "low" | "normal" | "high";

export interface SendOptions {
  readonly ttl: number;
  readonly urgency: Urgency;
  /** ≤ 32 base64url characters: the push service replaces the notification that carries the same topic. */
  readonly topic: string;
  /** VAPID `sub`: a mailto or an https origin (RFC 8292 §2.1). */
  readonly subject: string;
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly random?: () => Uint8Array;
}

export interface SenderKeys {
  readonly privateKey: KeyObject;
  readonly publicKey: string;
}

export const b64urlOf = b64url;

/** RFC 8292: the audience is the endpoint's origin; the token lives 12 hours; the signature is r||s. */
export function vapidJwt(endpoint: string, keys: SenderKeys, now: number, subject: string): string {
  const enc = (value: unknown): string => b64url(encoder.encode(JSON.stringify(value)));
  const header = enc({ typ: "JWT", alg: "ES256" });
  const claims = enc({ aud: new URL(endpoint).origin, exp: Math.floor((now + VAPID_TTL_MS) / 1_000), sub: subject });
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), { key: keys.privateKey, dsaEncoding: "ieee-p1363" });
  return `${header}.${claims}.${b64url(new Uint8Array(signature))}`;
}

/** One POST to the push service with every header the three RFCs name; a network failure is `failed` with status 0. */
export async function send(endpoint: string, payload: Uint8Array, keys: PushSubscriptionKeys, vapid: SenderKeys, options: SendOptions): Promise<SendOutcome> {
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? (() => Date.now());
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    // A copy into a fresh buffer: the body goes on the wire as that ArrayBuffer (BodyInit's type).
    bytes = new Uint8Array(encrypt(payload, keys, options.random).body);
  } catch {
    return { kind: "failed", status: 0 };
  }
  const request = new Request(endpoint, {
    method: "POST",
    headers: {
      ttl: String(options.ttl),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      urgency: options.urgency,
      topic: options.topic,
      authorization: `vapid t=${vapidJwt(endpoint, vapid, now(), options.subject)}, k=${vapid.publicKey}`,
    },
    body: bytes.buffer,
  });
  let response: Response;
  try {
    response = await doFetch(request);
  } catch {
    return { kind: "failed", status: 0 };
  }
  const status = response.status;
  if (status === 201) return { kind: "sent", status };
  if (status === 404 || status === 410) return { kind: "gone", status };
  if (status === 429) {
    const header = response.headers.get("retry-after");
    const seconds = header === null ? NaN : Number(header);
    return { kind: "retry", status, retryAfterMs: Number.isFinite(seconds) && seconds >= 0 ? seconds * 1_000 : 60_000 };
  }
  return { kind: "failed", status };
}

/** The topic header allows 32 base64url characters at most: the pane and reason are hashed, not spelled. */
export function topicOf(hostId: string, paneKey: string, reason: string): string {
  return createHash("sha256").update(`${hostId}|${paneKey}|${reason}`).digest("base64url").slice(0, 32);
}
