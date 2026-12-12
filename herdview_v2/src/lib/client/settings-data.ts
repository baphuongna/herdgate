/*
 * Settings round 4 (blueprint §13.5): the pure data rules behind the Settings page. Nothing here
 * touches the DOM or React, so `test/settings-data.test.ts` drives it directly:
 *   - the pref keys this page introduces (`s9.*`) and their defaults,
 *   - export / import of every `herdview.pref.*` value as one JSON document (validated, never trusted),
 *   - the quiet-hours check `isQuietNow(start, end, date)`,
 *   - small list helpers for the ordered editors (touch key row).
 *
 * The one pref store stays `prefs.ts`; this module only decides what may go in and out of it.
 */

import type { PrefValue } from "./prefs.ts";

/** Prefix every preference carries in localStorage (owned by prefs.ts; repeated for the export). */
export const PREF_PREFIX = "herdview.pref.";

/** Export format written by "Export" and the only one "Import" accepts. Unchanged since S8 (I07). */
export const PREFS_EXPORT = "herdview.prefs/1";

/** Keys an import may write: slice namespaces `s0.`–`s9.` and the shared shell keys. */
export const IMPORTABLE_KEY = /^(?:s[0-9]|shell|ui)\.[a-z][\w.]{0,39}$/;

/** The biggest import file this page reads (a pref export is a few KB; anything huge is not one). */
export const IMPORT_MAX_BYTES = 512 * 1024;

/* ---------- Keys introduced by this page ---------- */

export const NOTIFY_KEYS = {
  /** Mirror alerts as OS notifications (needs the browser permission). */
  os: "s9.notify.os",
  /** Which events notify. */
  waiting: "s9.notify.waiting",
  error: "s9.notify.error",
  disconnected: "s9.notify.disconnected",
  /** Quiet hours: on/off plus "HH:MM" start and end (local time). */
  quiet: "s9.notify.quiet",
  quietStart: "s9.notify.quietStart",
  quietEnd: "s9.notify.quietEnd",
} as const;

export const NOTIFY_DEFAULTS = {
  os: false,
  waiting: true,
  error: true,
  disconnected: false,
  quiet: false,
  quietStart: "22:00",
  quietEnd: "07:00",
} as const;

export const SETTINGS_KEYS = {
  /** Show the touch key row under touch-capable panes. */
  touchKeys: "s9.terminal.touchKeys",
  /** Show the quick key bar on desktop panes (Sketch-A Settings > Terminal). */
  desktopKeyBar: "s9.terminal.desktopKeyBar",
  /** Open Chat view by default when selecting an agent pane (Sketch-A Settings > Terminal). */
  chatDefaultForAgents: "s9.terminal.chatDefaultForAgents",
  /** The saved host key (gate + device) opened by default; "" means "the last one used". */
  defaultMachine: "s9.machines.default",
  /** Re-open the last connection automatically after a drop. */
  autoReconnect: "s9.machines.autoReconnect",
} as const;

/** Pref keys that only cache what a host reported; clearing them loses no choice the user made. */
export const CACHE_PREF_KEYS: readonly string[] = ["s6.cachedHosts", "s6.recentHosts", "s3.recentPaths", "insights.fleetCache"];

/**
 * True when a stored pref's raw JSON holds a non-empty cached value: either a non-empty string list
 * (`s6.cachedHosts`, `s6.recentHosts`, `s3.recentPaths`) or a non-empty string (`insights.fleetCache`, D14).
 */
export function hasCachedValue(raw: string | null): boolean {
  if (raw === null) return false;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "string") return value.length > 0;
    if (Array.isArray(value)) return value.length > 0;
    return false;
  } catch {
    return false;
  }
}

/** Count of `CACHE_PREF_KEYS` entries that currently hold a non-empty cached value. */
export function countCachedPrefs(readRaw: (key: string) => string | null): number {
  return CACHE_PREF_KEYS.filter((key) => hasCachedValue(readRaw(key))).length;
}

/* ---------- Export / import ---------- */

/** Only these values may be written by an import: a pref is display state, never a code path. */
export function importablePref(value: unknown): PrefValue | null {
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return [...value] as string[];
  return null;
}

/**
 * The prefs to export, from `[key without prefix, raw stored JSON]` pairs. A missing or malformed
 * entry is skipped rather than failing the whole export.
 */
export function collectPrefs(entries: Iterable<readonly [string, string | null]>): Record<string, PrefValue> {
  const out: Record<string, PrefValue> = {};
  for (const [key, raw] of entries) {
    if (raw === null) continue;
    try {
      const value = importablePref(JSON.parse(raw));
      if (value !== null) out[key] = value;
    } catch {
      /* a malformed entry is skipped, not fatal */
    }
  }
  return out;
}

/** The export document as text (pretty-printed so a person can read and edit it). */
export function buildPrefsExport(prefs: Readonly<Record<string, PrefValue>>, now: Date = new Date()): string {
  return JSON.stringify({ format: PREFS_EXPORT, exportedAt: now.toISOString(), prefs }, null, 2);
}

export type ImportProblem = "size" | "json" | "format" | "empty";

export type ImportResult =
  | { ok: true; prefs: Record<string, PrefValue>; skipped: string[] }
  | { ok: false; problem: ImportProblem; detail?: string };

/**
 * Validate an export file. Accepted keys are those matching `IMPORTABLE_KEY` with a value
 * `importablePref` allows; every other key is reported in `skipped` (never written).
 */
export function parsePrefsImport(text: string): ImportResult {
  if (text.length > IMPORT_MAX_BYTES) return { ok: false, problem: "size" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { ok: false, problem: "json", detail: error instanceof Error ? error.message : String(error) };
  }
  const box = parsed as { format?: unknown; prefs?: unknown } | null;
  if (box === null || typeof box !== "object" || Array.isArray(box) || box.format !== PREFS_EXPORT) {
    return { ok: false, problem: "format" };
  }
  if (typeof box.prefs !== "object" || box.prefs === null || Array.isArray(box.prefs)) return { ok: false, problem: "format" };
  const prefs: Record<string, PrefValue> = {};
  const skipped: string[] = [];
  for (const [key, raw] of Object.entries(box.prefs as Record<string, unknown>)) {
    // Only pref namespaces: an import can never write a cloud credential or a URL.
    const value = IMPORTABLE_KEY.test(key) ? importablePref(raw) : null;
    if (value === null) skipped.push(key);
    else prefs[key] = value;
  }
  if (Object.keys(prefs).length === 0) return { ok: false, problem: "empty", detail: skipped.join(", ") };
  return { ok: true, prefs, skipped };
}

/* ---------- Quiet hours ---------- */

/** "HH:MM" (24 h) → minutes after midnight, or null when it is not a valid clock time. */
export function parseClock(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * True when `date` (local time) falls inside quiet hours [start, end). A window may cross midnight
 * ("22:00"–"07:00"). Equal or invalid bounds mean "no quiet hours" (false), never "always quiet".
 */
export function isQuietNow(start: string, end: string, date: Date): boolean {
  const from = parseClock(start);
  const to = parseClock(end);
  if (from === null || to === null || from === to) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  return from < to ? now >= from && now < to : now >= from || now < to;
}

/* ---------- Ordered lists ---------- */

/** Move the item at `index` by `delta`; an out-of-range move returns an unchanged copy. */
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item as T);
  return next;
}

/* ---------- OS notification permission ---------- */

export type PermissionWord = "granted" | "denied" | "default" | "unsupported";

/** The Notification permission as one word; "unsupported" where the API does not exist. */
export function permissionWord(scope: { Notification?: { permission?: string } } = globalThis as never): PermissionWord {
  const permission = scope.Notification?.permission;
  return permission === "granted" || permission === "denied" || permission === "default" ? permission : "unsupported";
}
