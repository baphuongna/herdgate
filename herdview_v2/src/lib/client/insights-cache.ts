/*
 * D14: the Insights fleet this device last saw confirmed, kept so a fresh load draws it at once — marked cached, with
 * its age — instead of a bare skeleton, until a host confirms live data (then live replaces it). With no connection
 * the screen stays on it under the stale banner. Pure, no React, no prefs: `use-fleet-cache.ts` reads and writes.
 *
 * Rules:
 * - Only what the screen draws: the counters and, per pane, its name, lane and agent/host chip. No task line (the
 *   agent's own message), no ask, no terminal text, no keys, no token. Bounded: at most `MAX_CACHED_ROWS` rows, each
 *   name and chip cut to `MAX_CACHED_TEXT` characters, and nothing is written over `MAX_CACHE_CHARS`.
 * - It follows the "Save notes on this device" switch (`notes-store.ts`): written only where notes would be
 *   (`notesHome` is `prefs`: consent on and a known non-shared window), never read once consent is off — and then
 *   cleared — and never read in a window known to be shared. A window not known yet (or unreadable for want of a
 *   network, the very case this cache is for) may read: nothing is ever written there, so what it finds came from
 *   this device's own non-shared visit.
 */

import type { ShareWindowSnapshot } from "./session-expiry.ts";
import type { FleetCounts, FleetRow, FleetStatus } from "./insights-map.ts";

/** The pref key (under `herdview.pref.`); a cache, so Settings' "clear cached data" clears it too. */
export const FLEET_CACHE_PREF = "insights.fleetCache";
export const MAX_CACHED_ROWS = 50;
export const MAX_CACHED_TEXT = 80;
/** The whole stored JSON, in characters: 50 full rows fit well under it. */
export const MAX_CACHE_CHARS = 16_000;
/** While live, the stamp is renewed this often even if nothing changed, so the age says when it was last confirmed. */
export const FLEET_CACHE_RESTAMP_MS = 30_000;

export interface CachedRow {
  name: string;
  status: FleetStatus;
  model?: string;
}

export interface CachedFleet {
  v: 1;
  /** When a host last confirmed this fleet (ms since epoch). */
  at: number;
  counts: FleetCounts;
  rows: CachedRow[];
}

const STATUSES: readonly FleetStatus[] = ["queued", "running", "waiting", "done", "failed", "stopped"];
const COUNT_KEYS: readonly (keyof FleetCounts)[] = ["panes", "working", "waiting", "done", "idle", "unknown", "machines"];

const cut = (text: string): string => (text.length > MAX_CACHED_TEXT ? `${text.slice(0, MAX_CACHED_TEXT - 1)}…` : text);

/** The cached shape of a live fleet: counts as they are, rows cut to the bounds. */
export function toCachedFleet(counts: FleetCounts, fleet: readonly FleetRow[], at: number): CachedFleet {
  const pick = Object.fromEntries(COUNT_KEYS.map((key) => [key, counts[key]])) as unknown as FleetCounts;
  return {
    v: 1,
    at,
    counts: pick,
    rows: fleet.slice(0, MAX_CACHED_ROWS).map((row) => (row.model ? { name: cut(row.name), status: row.status, model: cut(row.model) } : { name: cut(row.name), status: row.status })),
  };
}

/** The JSON to store, or null when it would pass the bound (then nothing is written). */
export function serializeFleetCache(cache: CachedFleet): string | null {
  const text = JSON.stringify(cache);
  return text.length > MAX_CACHE_CHARS ? null : text;
}

/** What changed, without the stamp: a write is due when this differs (or the stamp is old). */
export function fleetCacheBody(cache: CachedFleet): string {
  return JSON.stringify([cache.counts, cache.rows]);
}

const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

function isRow(value: unknown): value is CachedRow {
  const row = value as Partial<CachedRow> | null;
  return !!row && typeof row.name === "string" && STATUSES.includes(row.status as FleetStatus) && (row.model === undefined || typeof row.model === "string");
}

/** The stored cache, or null when absent, malformed, too large or from the future. */
export function parseFleetCache(raw: string | null | undefined, now = Date.now()): CachedFleet | null {
  if (typeof raw !== "string" || raw === "" || raw.length > MAX_CACHE_CHARS) return null;
  try {
    const value = JSON.parse(raw) as Partial<CachedFleet> | null;
    if (!value || value.v !== 1 || typeof value.at !== "number" || !Number.isFinite(value.at) || value.at > now + 60_000) return null;
    const counts = value.counts as Partial<FleetCounts> | undefined;
    if (!counts || !COUNT_KEYS.every((key) => isCount(counts[key]))) return null;
    if (!Array.isArray(value.rows)) return null;
    const rows = value.rows.filter(isRow).slice(0, MAX_CACHED_ROWS).map((row) => (row.model === undefined ? { name: cut(row.name), status: row.status } : { name: cut(row.name), status: row.status, model: cut(row.model) }));
    return { v: 1, at: value.at, counts: Object.fromEntries(COUNT_KEYS.map((key) => [key, counts[key]])) as unknown as FleetCounts, rows };
  } catch {
    return null;
  }
}

/** A window positively known to be shared: a countdown, a resident share, or a lock. */
function knownShared(share: ShareWindowSnapshot): boolean {
  if (!share.known) return false;
  const { value } = share;
  return value.kind === "at" || value.kind === "resident" || (value.kind === "unreadable" && value.why === "expired");
}

/** May the screen draw the stored cache: consent on, and not a window known to be shared. */
export function fleetCacheMayRead(consent: boolean, share: ShareWindowSnapshot): boolean {
  return consent && !knownShared(share);
}

/** May the screen write it: exactly where notes are saved (consent on, a window known not to be shared). */
export function fleetCacheMayWrite(consent: boolean, share: ShareWindowSnapshot): boolean {
  return consent && share.known && share.value.kind === "none";
}
