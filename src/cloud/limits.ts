/**
 * The abuse limits: failed hellos per client address (strikes and a minute of being blocked), and how often one
 * address may ask for a pairing code.
 */
import { type IncomingMessage } from "node:http";
import { isIP } from "node:net";
import { FAILS_MAX, MINTS_MAX, MINT_WINDOW_MS, UNKNOWN_CODES_MAX, UNKNOWN_CODE_PER_KEY, UNKNOWN_CODE_WINDOW_MS, type CloudContext } from "./context.ts";
import { randomId, pruneBudget } from "./util.ts";

/** What `makeLimits` hands to the context. */
export interface Limits {
  clientKeyOf: (req: IncomingMessage) => string;
  strike: (key: string) => void;
  /** The strike key for a failure that named a device: `<deviceId>@<key>` (G1, 2026-12-22).
   *
   *  A device secret is a 256-bit random token, so a strike never stopped a guess — what it did was
   *  let one client's stale credential, or one attacker behind the same carrier NAT, take the door
   *  away from every other device that shares the address. Measured on the throwaway gate: five wrong
   *  passwords for one device, then the right password for that same device from the same address,
   *  refused (evidence/gate-experiments-output.txt E1). The address still gets its strike when nobody
   *  is named — an unknown account token or a malformed hello has no device to blame. */
  deviceScope: (deviceId: string, key: string) => string;
  blocked: (key: string) => boolean;
  /** Every key that is blocked right now, with how long it has left (G1). */
  blockedKeys: () => { key: string; until: number; leftMs: number }[];
  /** Lift one block. The owner's answer to "the gate says blocked and I am the owner" (G1). */
  unblock: (key: string) => boolean;
  keyPathsOn: () => boolean;
  pruneMints: () => void;
  /** Count one poll for a pairing code that does not exist; `false` once the key is over its budget. */
  unknownCode: (key: string) => boolean;
}

export function makeLimits(ctx: CloudContext): Limits {
  const loopbackOf = (addr: string): boolean => addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
  const clientKeyOf = (req: IncomingMessage): string => {
    const addr = req.socket.remoteAddress ?? "?";
    if (ctx.cfg.trustedProxy) {
      // The documented default lives here, not only in main.ts: a caller that turns
      // `trustedProxy` on and says nothing else must not silently fall into the
      // per-connection key below — that switch turns every limit off (G11).
      const header = (ctx.cfg.realIpHeader ?? "CF-Connecting-IP").toLowerCase();
      const raw = req.headers[header];
      const value = (Array.isArray(raw) ? raw[0] : raw) ?? "";
      const ip = String(value).trim();
      if (ip && !ip.includes(",") && isIP(ip) !== 0) return ip;
      return `${addr}#${randomId("k")}`; // no usable header: never share a budget
    }
    if (loopbackOf(addr)) return `${addr}#${randomId("k")}`;
    return addr;
  };
  const pruneFails = (): void => pruneBudget(ctx.fails, FAILS_MAX, 60_000);
  const strike = (key: string): void => {
    pruneFails();
    const f = ctx.fails.get(key) ?? { n: 0, until: 0, at: Date.now() };
    f.n += 1;
    f.at = Date.now();
    if (f.n >= 5) {
      f.until = Date.now() + 60_000;
      f.n = 0;
      ctx.log(`blocked ${key} for 60s after 5 failed hellos`);
    }
    ctx.fails.set(key, f);
  };
  const deviceScope = (deviceId: string, key: string): string => `${deviceId}@${key}`;
  const blockedKeys = (): { key: string; until: number; leftMs: number }[] => {
    const now = Date.now();
    const out: { key: string; until: number; leftMs: number }[] = [];
    for (const [key, f] of ctx.fails) if (f.until > now) out.push({ key, until: f.until, leftMs: f.until - now });
    return out.sort((a, b) => b.leftMs - a.leftMs);
  };
  const unblock = (key: string): boolean => {
    const had = ctx.fails.delete(key);
    if (had) ctx.log(`unblocked ${key}`);
    return had;
  };
  const blocked = (key: string): boolean => {
    const f = ctx.fails.get(key);
    return !!f && f.until > Date.now();
  };
  const keyPathsOn = (): boolean => ctx.cfg.deviceKeys !== false;
  const pruneMints = (): void => pruneBudget(ctx.mints, MINTS_MAX, MINT_WINDOW_MS);
  /** The unknown-code meter (G10): the same shape as `mints`, and for the same reason — a strike here
   *  would take the key's publish socket and SSH with it, which is the defect G1 is about. */
  const unknownCode = (key: string): boolean => {
    pruneBudget(ctx.unknownCodes, UNKNOWN_CODES_MAX, UNKNOWN_CODE_WINDOW_MS);
    const now = Date.now();
    const u = ctx.unknownCodes.get(key) ?? { n: 0, until: 0, at: now };
    if (u.until > now) return false;
    if (now - u.at > UNKNOWN_CODE_WINDOW_MS) u.n = 0;
    if (u.n >= UNKNOWN_CODE_PER_KEY) {
      u.until = now + UNKNOWN_CODE_WINDOW_MS;
      u.at = now;
      ctx.unknownCodes.set(key, u);
      ctx.log(`unknown pairing codes: ${key} over ${UNKNOWN_CODE_PER_KEY} in ${Math.round(UNKNOWN_CODE_WINDOW_MS / 60_000)} min`);
      return false;
    }
    u.n += 1;
    u.at = now;
    ctx.unknownCodes.set(key, u);
    return true;
  };
  return { clientKeyOf, strike, deviceScope, blocked, blockedKeys, unblock, keyPathsOn, pruneMints, unknownCode };
}
