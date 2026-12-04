/*
 * S3c — the optional login session's countdown (blueprint §8.8). The same app reads the
 * session end from its own origin; the cookie is HttpOnly. The 60 s poll in App never extends it.
 */

/** The banner appears this far before the end (§8.8: "banner 10 phút trước"). */
export const SESSION_WARN_MS = 10 * 60_000;
/** Inside the last minute the banner changes tone (§8.8: "≤ 1 phút đổi tone"). */
export const SESSION_URGENT_MS = 60_000;
/** How often the page re-asks the endpoint (§8.8: "mỗi 60 s"). */
export const SESSION_POLL_MS = 60_000;

export type ExpiryPhase = "off" | "warn" | "urgent";

export interface ExpiryView {
  phase: ExpiryPhase;
  /** Whole minutes left, never below 1 while the banner shows. */
  minutes: number;
}

/**
 * What the banner shows at `now`. An unknown (`null`) or already-past expiry is "off": the
 * endpoint itself 410s when the server is done, and the page then has a connection to explain,
 * not a countdown. `minutes` is rounded up so "1 min" never reads while only seconds remain.
 */
export function expiryView(now: number, expiresAt: number | null): ExpiryView {
  if (expiresAt === null || !Number.isFinite(expiresAt)) return { phase: "off", minutes: 0 };
  const left = expiresAt - now;
  if (left <= 0) return { phase: "off", minutes: 0 };
  if (left <= SESSION_URGENT_MS) return { phase: "urgent", minutes: Math.max(1, Math.ceil(left / 60_000)) };
  if (left <= SESSION_WARN_MS) return { phase: "warn", minutes: Math.max(1, Math.ceil(left / 60_000)) };
  return { phase: "off", minutes: 0 };
}

/** The endpoint's JSON (`{ expiresAt: <ISO> }`) as an epoch, or null when it says nothing usable. */
export function parseExpiry(payload: unknown): number | null {
  const value = (payload as { expiresAt?: unknown } | null | undefined)?.expiresAt;
  if (typeof value !== "string") return null;
  const at = Date.parse(value);
  return Number.isFinite(at) ? at : null;
}

/** The local app has no expiring web login and may answer 204, 404 or a dev server's SPA fallback. */
export async function readShareExpiry(): Promise<number | null> {
  try {
    const res = await fetch("/__operator/session", { cache: "no-store" });
    return res.ok && res.status !== 204 ? parseExpiry(await res.json()) : null;
  } catch {
    return null;
  }
}
