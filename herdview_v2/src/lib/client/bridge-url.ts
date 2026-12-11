/*
 * The local bridge's WebSocket endpoint: the page's own origin (`/ws` is the bridge's, proxied by
 * the server), else the development bridge. Never a URL with a token.
 *
 * A hand-set Local Bridge address (entered in the connection dialog) is kept under a dedicated
 * storage key outside `herdview.pref.*`, so preference imports can never write a URL, and only a
 * validated `ws://` or `wss://` address with no credentials, query string or fragment is stored.
 */

export const LOCAL_BRIDGE_STORAGE_KEY = "herdview.local.bridgeUrl";

export function defaultUrl(): string {
  if (typeof location !== "undefined" && location.protocol.startsWith("http")) {
    return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
  }
  return "ws://127.0.0.1:7474/ws";
}

/** A bridge address is ws:// or wss:// with no credentials or fragment, and is not a Gate's device endpoint. */
export function bridgeProblem(target: string): "bad" | "gate" | null {
  try {
    const url = new URL(target);
    if ((url.protocol !== "ws:" && url.protocol !== "wss:") || url.username || url.password || url.hash) return "bad";
    return url.pathname === "/v1/device/ws" ? "gate" : null;
  } catch { return "bad"; }
}

function browserStorage(): Storage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** Whether a validated bridge URL is safe to store (never keeps query parameters that could carry a token). */
function storableBridgeUrl(target: string): string | null {
  const trimmed = target.trim();
  if (!trimmed || bridgeProblem(trimmed) !== null) return null;
  try {
    const url = new URL(trimmed);
    return url.search ? null : trimmed;
  } catch { return null; }
}

/** The remembered Local Bridge address, re-validated on read, or null when absent/invalid. */
export function readSavedBridgeUrl(storage: Pick<Storage, "getItem"> | null = browserStorage()): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LOCAL_BRIDGE_STORAGE_KEY);
    return raw ? storableBridgeUrl(raw) : null;
  } catch { return null; }
}

/**
 * Remember a hand-set Local Bridge address across reloads. When it matches `defaultTarget` (a
 * non-Gateway build's own origin `/ws`), any stored override is cleared so the page keeps following
 * its own origin. Returns true when the address was persisted, false when cleared or refused.
 */
export function saveBridgeUrl(
  target: string,
  options: { defaultTarget?: string | null; storage?: Pick<Storage, "setItem" | "removeItem"> | null } = {},
): boolean {
  const box = options.storage === undefined ? browserStorage() : options.storage;
  const clean = storableBridgeUrl(target);
  if (!box || !clean) return false;
  try {
    if (options.defaultTarget && clean === options.defaultTarget) {
      box.removeItem(LOCAL_BRIDGE_STORAGE_KEY);
      return false;
    }
    box.setItem(LOCAL_BRIDGE_STORAGE_KEY, clean);
    return true;
  } catch { return false; }
}

/** Forget any remembered Local Bridge address. */
export function clearSavedBridgeUrl(storage: Pick<Storage, "removeItem"> | null = browserStorage()): void {
  try { storage?.removeItem(LOCAL_BRIDGE_STORAGE_KEY); } catch { /* privacy mode */ }
}
