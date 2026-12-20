/*
 * §14.O.3 — the pairings a machine remembers. A pairing used to live in one browser's localStorage
 * and nowhere else: another browser, a cleared profile or a shared machine started from nothing.
 * When the page is served by a Herdview server that keeps a device store (`server/device-store.ts`:
 * the loopback bridge, the operator window), the page adopts that memory instead:
 *
 * - `adoptMachineCredentials()` runs once at boot. A 200 from the server switches the page's
 *   credential storage to a mirror of the machine's entries. The pairings this browser remembered
 *   on its own move to the machine (uploaded once, removed from localStorage); ones this browser
 *   forgot before are not brought back.
 * - Every later write goes to the mirror at once and to the machine right after. A machine that
 *   refuses or fails keeps the change for this page only and says so once (`error.deviceStore`).
 * - Other tabs hear of a change over a BroadcastChannel and re-read; a tab that becomes visible
 *   re-reads too, so a pairing made in another browser shows up here without a reload. A re-read
 *   announces itself as a `storage` event, the signal the saved-host lists already listen to.
 * - Without the endpoint (static hosting, a dev server, `?offline`) nothing changes: the browser
 *   stays the only memory, as before.
 *
 * The module is browser-free in its logic: the storage, the fetch and the channel are read when
 * used, so node:test can stand in for each.
 */
import { browserCredentialStorage, type CredentialStorage } from "./cloudCredentials.ts";
import { notifyError } from "./notify.ts";

/** The bridge's own path (`server/bridge.ts`): outside `/v1/`, which a dev server proxies to a Gate. */
export const CREDENTIALS_PATH = "/herdview/credentials";
const PREFIX = "herdview.cloud.device.v1:";
/** Keys this browser forgot before the machine remembered them, so a stale copy never returns. */
export const FORGOTTEN_KEY = "herdview.cloud.device.forgotten.v1";
export const MAX_ENTRIES = 64;
export const ENTRY_MAX_BYTES = 4096;
const CHANNEL = "herdview.credentials.v1";
/** A tab that becomes visible again asks at most this often. */
const REFRESH_MIN_GAP_MS = 2000;

export type CredentialMode = "browser" | "machine" | "readonly";

/**
 * The page's view of the machine's memory, with the synchronous shape `CredentialStorage` asks
 * for: a change is visible to this page at once and sent to the machine right after. A write
 * still in flight stays in `pending`, so a re-read that predates it cannot undo it here.
 */
export class MachineMirror implements CredentialStorage {
  entries: Map<string, string>;
  /** key → value (a put) or null (a removal), while its request is in flight. */
  readonly pending = new Map<string, string | null>();
  /** Called after every change made through this page (not after a re-read). */
  onChange: (key: string, value: string | null) => void = () => {};

  constructor(entries: Iterable<readonly [string, string]> = []) {
    this.entries = new Map(entries);
  }

  get length(): number {
    return this.entries.size;
  }

  key(index: number): string | null {
    return [...this.entries.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.entries.get(String(key)) ?? null;
  }

  setItem(key: string, value: string): void {
    const name = String(key);
    const text = String(value);
    this.entries.set(name, text);
    this.onChange(name, text);
  }

  removeItem(key: string): void {
    const name = String(key);
    if (this.entries.delete(name)) this.onChange(name, null);
  }
}

/** The entries a server may hand over, or null when the payload is not one (the page then stays on its browser). */
export function parseEntries(payload: unknown): Array<[string, string]> | null {
  const entries = (payload as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries) || entries.length > MAX_ENTRIES) return null;
  const out: Array<[string, string]> = [];
  for (const item of entries) {
    if (!Array.isArray(item) || item.length !== 2) return null;
    const [key, value] = item as [unknown, unknown];
    if (typeof key !== "string" || !key.startsWith(PREFIX) || key.length > 600 || typeof value !== "string" || value.length > ENTRY_MAX_BYTES) return null;
    out.push([key, value]);
  }
  return out;
}

/** The keys this browser forgot, oldest first, at most `MAX_ENTRIES`. */
export function tombstones(local: CredentialStorage | null): Set<string> {
  const out = new Set<string>();
  if (!local) return out;
  try {
    const raw = local.getItem(FORGOTTEN_KEY);
    const list: unknown = raw === null ? [] : JSON.parse(raw);
    if (Array.isArray(list)) for (const key of list) if (typeof key === "string") out.add(key);
  } catch { /* an unreadable list forgets nothing */ }
  return out;
}

export function rememberForgotten(local: CredentialStorage | null, key: string): void {
  if (!local) return;
  try {
    const list = [...tombstones(local), key].slice(-MAX_ENTRIES);
    local.setItem(FORGOTTEN_KEY, JSON.stringify(list));
    local.removeItem(key); // an older copy of this browser must not outlive the forget
  } catch { /* the tombstone is an optimisation; the machine's answer decides */ }
}

function unforgotten(local: CredentialStorage | null, key: string): void {
  if (!local) return;
  try {
    const list = tombstones(local);
    if (list.delete(key)) local.setItem(FORGOTTEN_KEY, JSON.stringify([...list]));
  } catch { /* nothing to undo */ }
}

/**
 * What moves from this browser to the machine: entries this browser holds, the machine lacks, and
 * this browser has not forgotten. Read only; the caller removes them once the mirror is in place.
 */
export function toMove(local: CredentialStorage | null, machine: ReadonlyMap<string, string>): Array<[string, string]> {
  if (!local) return [];
  const forgotten = tombstones(local);
  const out: Array<[string, string]> = [];
  try {
    for (let i = 0; i < local.length; i++) {
      const key = local.key(i);
      if (!key?.startsWith(PREFIX) || machine.has(key) || forgotten.has(key)) continue;
      const value = local.getItem(key);
      if (value !== null) out.push([key, value]);
    }
  } catch { /* a storage that cannot be listed has nothing to move */ }
  return out;
}

/** Whether two entry sets differ (the re-read only signals a real change). */
export function sameEntries(left: ReadonlyMap<string, string>, right: ReadonlyMap<string, string>): boolean {
  return left.size === right.size && [...left].every(([key, value]) => right.get(key) === value);
}

let mirror: MachineMirror | null = null;
let writable = true;
let adopting: Promise<boolean> | null = null;
let channel: { postMessage(value: unknown): void; close(): void } | null = null;
let lastRefresh = 0;
let refreshing = false;

/** The storage every saved pairing is read from and written to: the machine's memory once adopted, else this browser's. */
export function credentialStorage(): CredentialStorage | null {
  return mirror ?? browserCredentialStorage();
}

/** `browser` until the machine's memory is adopted; `readonly` once the machine refused or failed a change. */
export function credentialMode(): CredentialMode {
  if (mirror === null) return "browser";
  return writable ? "machine" : "readonly";
}

const listeners = new Set<() => void>();
/** Hear of a change of `credentialMode()` (the machine adopted, or it refused a change). */
export function subscribeCredentials(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const signal = (): void => {
  // The saved-host lists and the fleet already re-read on a `storage` event (another tab's write).
  if (typeof StorageEvent === "function") globalThis.dispatchEvent(new StorageEvent("storage", { key: null }));
};

const announce = (): void => {
  try {
    channel?.postMessage("changed");
  } catch { /* a closed channel only means this tab is alone */ }
};

const send = async (key: string, value: string | null): Promise<void> => {
  if (mirror === null) return;
  mirror.pending.set(key, value);
  try {
    const response = value === null
      ? await fetch(`${CREDENTIALS_PATH}?key=${encodeURIComponent(key)}`, { method: "DELETE", cache: "no-store" })
      : await fetch(CREDENTIALS_PATH, { method: "PUT", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, value }) });
    if (response.status !== 204) throw new Error(`the machine answered ${response.status}`);
    if (!writable) {
      writable = true;
      for (const listener of listeners) listener();
    }
    announce();
  } catch (error) {
    if (writable) {
      writable = false;
      for (const listener of listeners) listener();
      notifyError(error, { what: "error.deviceStore" });
    }
  } finally {
    mirror.pending.delete(key);
  }
};

const changed = (key: string, value: string | null): void => {
  const local = browserCredentialStorage();
  if (value === null) rememberForgotten(local, key);
  else {
    unforgotten(local, key);
    try {
      local?.removeItem(key); // the machine remembers it now; this browser holds no second copy
    } catch { /* nothing to remove */ }
  }
  void send(key, value);
};

/** Ask the machine again: another tab said something changed, or this tab came back into view. */
const refresh = async (): Promise<void> => {
  if (mirror === null || refreshing) return;
  refreshing = true;
  try {
    const response = await fetch(CREDENTIALS_PATH, { cache: "no-store", headers: { accept: "application/json" } });
    if (response.status !== 200) return;
    const entries = parseEntries(await response.json());
    if (entries === null) return;
    const next = new Map(entries);
    // A change of this page still in flight wins over a snapshot taken before it landed.
    for (const [key, value] of mirror.pending) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    if (sameEntries(next, mirror.entries)) return;
    mirror.entries = next;
    signal();
  } catch {
    /* the next message or focus asks again */
  } finally {
    lastRefresh = Date.now();
    refreshing = false;
  }
};

const listen = (): void => {
  if (channel === null && typeof BroadcastChannel === "function") {
    try {
      const made = new BroadcastChannel(CHANNEL);
      made.onmessage = (event) => {
        if (event.data === "changed") void refresh();
      };
      channel = made;
    } catch { /* without a channel, visibility is the other tab's only signal */ }
  }
  if (typeof globalThis.addEventListener === "function") {
    globalThis.addEventListener("visibilitychange", () => {
      const visible = (globalThis as { document?: { visibilityState?: string } }).document?.visibilityState === "visible";
      if (visible && Date.now() - lastRefresh >= REFRESH_MIN_GAP_MS) void refresh();
    });
  }
};

const adopt = async (): Promise<boolean> => {
  try {
    const response = await fetch(CREDENTIALS_PATH, { cache: "no-store", headers: { accept: "application/json" } });
    // A dev server answers an unknown path with the app's own HTML; only JSON from this server counts.
    if (response.status !== 200 || !/json/i.test(response.headers.get("content-type") ?? "")) return false;
    const entries = parseEntries(await response.json());
    if (entries === null) return false;
    const machine = new Map(entries);
    const local = browserCredentialStorage();
    const moves = toMove(local, machine);
    for (const [key, value] of moves) machine.set(key, value);
    const next = new MachineMirror(machine);
    next.onChange = changed;
    mirror = next;
    writable = true;
    // This browser keeps no second copy: what moved is on the machine, what did not was forgotten here or
    // is already there. The tombstones stay, so a later page load does not bring a forgotten one back.
    try {
      for (let i = (local?.length ?? 0) - 1; i >= 0; i--) {
        const key = local?.key(i);
        if (key?.startsWith(PREFIX)) local?.removeItem(key);
      }
    } catch { /* what stays behind is unused; the machine's copy is the one in use */ }
    listen();
    for (const listener of listeners) listener();
    for (const [key, value] of moves) void send(key, value);
    signal();
    return true;
  } catch {
    return false;
  }
};

/**
 * Boot: take over the machine's memory when this page is served with one. Resolves `false` (and
 * leaves the browser as it was) when the server has none; resolves once per page.
 */
export function adoptMachineCredentials(): Promise<boolean> {
  return adopting ??= adopt();
}

/** For tests: forget the adopted machine, as a new page would. */
export function resetCredentialSync(): void {
  try {
    channel?.close();
  } catch { /* already closed */ }
  channel = null;
  mirror = null;
  writable = true;
  listeners.clear();
  adopting = null;
  lastRefresh = 0;
  refreshing = false;
}
