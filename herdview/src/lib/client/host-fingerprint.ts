/*
 * D01 — the host fingerprint: 12 hex that stand for one host inside a link, the same on every
 * browser and device, and from which neither the Gate nor the device id can be read back.
 *   - a paired host: SHA-256 of its stable id (`cloudHostId(gate, deviceId)`), cut to 48 bits;
 *   - the local host: the same over `local` plus this install's id — a random id made once and
 *     kept in prefs — so a link copied on one install never names the local host of another.
 *
 * Sync and pure JS (not `crypto.subtle`, which an http origin that is not loopback does not have).
 * The cut is 48 bits wide; the input carries the device's 128 random bits (the install id for
 * `local`), so there is nothing to walk back: the fingerprint only ever *compares* equal.
 *
 * `fingerprintOfHost` / `hostByFingerprint` turn it back around inside one fleet, which is the
 * only place it can be: a fingerprint that names no host of this browser's fleet is just a word.
 */

import { hosts, type HostId } from "./hosts.ts";
import { getPref, setPref } from "./prefs.ts";

/** prefs key (prefs.ts adds its prefix): this install's random id, made once. */
export const INSTALL_ID_KEY = "s5.installId";

/** Exactly 12 lowercase hex digits — anything else in a `host=` field is not a link we wrote. */
export const FINGERPRINT = /^[0-9a-f]{12}$/;

/* ---------- SHA-256 (compact, synchronous) ---------- */

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (word: number, bits: number): number => (word >>> bits) | (word << (32 - bits));

/** SHA-256 of the UTF-8 bytes of `text`, as the digest's 64 hex digits. */
function sha256(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLength = bytes.length * 8;
  // Message, then 0x80, then zeros up to 56 mod 64, then the bit length as a 64-bit big-endian integer.
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(padded.length - 4, bitLength >>> 0, false);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e;
      e = (d + t1) >>> 0;
      d = c; c = b; b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  return Array.from(h, (word) => word.toString(16).padStart(8, "0")).join("");
}

/* ---------- This install's id ---------- */

let cached: string | null = null;

const randomHex = (bytes: number): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * This install's id: read from prefs, or made once (16 random bytes) and kept there. A browser
 * without storage keeps it for this page only, so links written in one page still agree with
 * each other. The cache also keeps a read off `localStorage` on every link written.
 */
export function localInstallId(): string {
  if (cached) return cached;
  const stored = getPref<string>(INSTALL_ID_KEY, "");
  if (stored) return (cached = stored);
  const made = randomHex(16);
  setPref(INSTALL_ID_KEY, made);
  return (cached = made);
}

/** Test seam: forget the cached install id so a test can supply another one through prefs. */
export function forgetInstallId(): void {
  cached = null;
}

/* ---------- The fingerprint ---------- */

/** A domain prefix, so a fingerprint is never the SHA-256 of a bare host id used anywhere else. */
const DOMAIN = "herdview.host.v1\n";

/**
 * The 12 hex digits that stand for `hostId` in a link. `local` is salted with `installId`
 * (this install's, unless a test hands in another), so the local host of one browser is not
 * the local host of another. Deterministic: the same id on every device gives the same digits.
 */
export function hostFingerprint(hostId: HostId, installId: string = localInstallId()): string {
  const seed = hostId === "local" ? `local\n${installId}` : hostId;
  return sha256(DOMAIN + seed).slice(0, 12);
}

export const isFingerprint = (value: unknown): value is string => typeof value === "string" && FINGERPRINT.test(value);

/** The fingerprint of a host of the fleet. */
export function fingerprintOfHost(host: { id: HostId }, installId?: string): string {
  return hostFingerprint(host.id, installId);
}

/** Every host of `fleet` (default: this browser's) whose fingerprint is `fp` — normally one. */
export function hostByFingerprint(fp: string, fleet: readonly { id: HostId }[] = hosts.list): { id: HostId }[] {
  if (!isFingerprint(fp)) return [];
  return fleet.filter((host) => hostFingerprint(host.id) === fp);
}
