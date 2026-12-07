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

export type ShareExpiry = { kind: "none" } | { kind: "resident" } | { kind: "at"; at: number } | { kind: "unreadable"; why: "expired" | "network" | "http" | "json" };

/** A known expiry locks at its deadline; 401/410 also lock immediately. */
export function shareExpired(value: ShareExpiry, now: number): boolean {
  return value.kind === "at" ? now >= value.at : value.kind === "unreadable" && value.why === "expired";
}

/** 204/404 identify the local bridge; other failures must not masquerade as no expiry. */
export async function readShareExpiry(): Promise<ShareExpiry> {
  try {
    const res = await fetch("/__operator/session", { cache: "no-store" });
    if (res.status === 401 || res.status === 410) return { kind: "unreadable", why: "expired" };
    if (res.status === 204 || res.status === 404) return { kind: "none" };
    if (!res.ok) return { kind: "unreadable", why: "http" };
    if (/^text\/html(?:\s*;|\s*$)/i.test(res.headers.get("content-type") ?? "")) return { kind: "none" };
    try {
      const payload = await res.json() as { resident?: unknown; expiresAt?: unknown } | null;
      // Still a shared origin (e.g. notes stay in RAM), just without a countdown.
      if (payload?.resident === true && payload.expiresAt === null) return { kind: "resident" };
      const at = parseExpiry(payload);
      return at === null ? { kind: "unreadable", why: "json" } : { kind: "at", at };
    } catch { return { kind: "unreadable", why: "json" }; }
  } catch {
    return { kind: "unreadable", why: "network" };
  }
}

/*
 * Cửa sổ chia sẻ (D13): kết quả lần đọc gần nhất, cho mọi màn cần biết "có phải cửa sổ chia sẻ không"
 * (ghi chú chỉ RAM ở đó). App poll và publish; một màn vào sau đọc lại nếu chưa có gì. Thuần, không React.
 */
export interface ShareWindowSnapshot {
  /** Đã có kết quả đọc chưa; chưa có thì coi như cửa sổ chia sẻ (an toàn: không ghi gì xuống origin). */
  known: boolean;
  value: ShareExpiry;
}

const UNKNOWN_WINDOW: ShareWindowSnapshot = { known: false, value: { kind: "none" } };
let windowSnapshot: ShareWindowSnapshot = UNKNOWN_WINDOW;
const windowListeners = new Set<() => void>();

export function readShareWindow(): ShareWindowSnapshot {
  return windowSnapshot;
}

export function publishShareWindow(value: ShareExpiry): void {
  windowSnapshot = { known: true, value };
  for (const listener of windowListeners) listener();
}

export function subscribeShareWindow(listener: () => void): () => void {
  windowListeners.add(listener);
  return () => {
    windowListeners.delete(listener);
  };
}
