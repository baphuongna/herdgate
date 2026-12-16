/*
 * learn-10: the last connection attempts of one machine, kept on this device (04-spec §1, the same `prefs.ts` store).
 *
 * The bridge reports what it tried and what it got back; this module is the ring the machine page draws it from. Two
 * laws shape it:
 *   - **20 newest first**, one entry per attempt. A page that shows "the last 20 attempts" that holds 200 is a leak of
 *     the reader's time, and one that holds 3 is a lie about the list; the ring is capped at write time, not at draw
 *     time, so a stored list is already the list.
 *   - **Never a path.** A pending write came from an admission control: its code may quote what it was given. Only
 *     `[a-z0-9._-]` survives `safeToken`, so a host path (`/home/…`) or an address cannot be stored at all — the
 *     rejected attempt is kept with the token `?`, not dropped, because "the machine answered something unspeakable"
 *     is itself the news.
 *
 * Pure: no React, no host, no clock. `readAttempts` / `recordAttempt` read and write the pref store at call time, which
 * is how `node:test` drives them over a fake `globalThis.localStorage` (the `composer-draft.ts` model).
 */
import { clearPref, getPref, setPref } from "./prefs.ts";

/** One attempt, as the page draws it: when, what was tried, what came back. */
export interface HostAttempt {
  /** ms since the epoch, when the attempt was recorded. */
  at: number;
  /** The method or link step (`connect`, `snapshot`, `notice`). */
  method: string;
  /** The status or error code the attempt ended on (`online`, `offline`, `E_HOST`). */
  code: string;
}

/** How many attempts a machine keeps. */
export const HOST_ATTEMPTS_MAX = 20;
/** Pref prefix; the machine key (the tree's node id) finishes it, so two machines never share a ring. */
export const HOST_ATTEMPTS_PREFIX = "host.attempts.";

/** The only characters an attempt's method or code may carry: no `/`, no space, no colon-free path can get through. */
const SAFE_TOKEN = /^[a-z0-9._-]{1,32}$/i;
const UNSPEAKABLE = "?";

/** `raw` when it is a token this ring may store, else `?` — a path or an address never reaches the store. */
export function safeToken(raw: unknown): string {
  if (typeof raw !== "string") return UNSPEAKABLE;
  const trimmed = raw.trim();
  return SAFE_TOKEN.test(trimmed) ? trimmed : UNSPEAKABLE;
}

/** The pref key of one machine's ring (the machine key is the tree's node id, already scoped by host). */
export const hostAttemptsKey = (machineKey: string): string => `${HOST_ATTEMPTS_PREFIX}${machineKey}`;

/** One stored value, validated: a bad `at` drops the entry, a bad token becomes `?`. Never throws. */
function readOne(value: unknown): HostAttempt | null {
  if (typeof value !== "object" || value === null) return null;
  const entry = value as Record<string, unknown>;
  const at = entry["at"];
  if (typeof at !== "number" || !Number.isFinite(at) || at <= 0) return null;
  return { at, method: safeToken(entry["method"]), code: safeToken(entry["code"]) };
}

/** A stored ring, oldest-entry-last, capped: anything unreadable is skipped rather than surfaced as an attempt. */
export function parseAttempts(raw: unknown): HostAttempt[] {
  if (typeof raw !== "string" || raw === "") return [];
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out: HostAttempt[] = [];
  for (const item of list) {
    const attempt = readOne(item);
    if (attempt) out.push(attempt);
    if (out.length === HOST_ATTEMPTS_MAX) break;
  }
  return out;
}

/**
 * The ring with `next` on top: newest first, oldest dropped past `max`. Pure, so the cap and the order are one test.
 * `next` is normalised here too — a caller cannot write a path by skipping `recordAttempt`.
 */
export function pushAttempt(list: readonly HostAttempt[], next: HostAttempt, max: number = HOST_ATTEMPTS_MAX): HostAttempt[] {
  const at = Number.isFinite(next.at) && next.at > 0 ? next.at : 1;
  const entry: HostAttempt = { at, method: safeToken(next.method), code: safeToken(next.code) };
  return [entry, ...list].slice(0, Math.max(1, max));
}

/** This machine's ring as stored (newest first, at most `HOST_ATTEMPTS_MAX`); `[]` when nothing was kept or it is unreadable. */
export function readAttempts(machineKey: string): HostAttempt[] {
  return parseAttempts(getPref<string>(hostAttemptsKey(machineKey), ""));
}

/** Records one attempt and answers the ring as stored now (the caller draws the answer). */
export function recordAttempt(machineKey: string, attempt: HostAttempt): HostAttempt[] {
  const next = pushAttempt(readAttempts(machineKey), attempt);
  setPref(hostAttemptsKey(machineKey), JSON.stringify(next));
  return next;
}

/** Forget one machine's attempts (Data › Reset, or a machine the reader forgot). */
export function clearAttempts(machineKey: string): void {
  clearPref(hostAttemptsKey(machineKey));
}

/** A machine key from a node id: the id itself, which already names the host it belongs to. */
export const machineKeyOf = (nodeId: string): string => nodeId;
