/*
 * How long each reported agent has been in its state, and what the session spent working (F01, F02, C19).
 *
 * The source is the confirmed part of the inventory only: a row is stamped when a `current` snapshot
 * reports it, and its time accrues only between two consecutive `current` observations of the same
 * state. A source that is `revalidating`, `pending`, `stale` or `unavailable` keeps the last stamp it
 * was given and is shown as unconfirmed; nothing is inferred from terminal output (U06), and a gap
 * longer than `BLIND_MS` (a frozen tab, a sleeping phone) is not time this page watched, so it is not
 * added to the total. A stamp this page did not see begin is not invented: the row simply has none.
 *
 * A turn is counted where a working row is seen at rest afterwards (blocked, idle or done), between
 * two confirmed observations — the same working → at-rest edge Ovis counts in its session stats.
 */

import type { MessageKey } from "../i18n.ts";
import { LANE_WORD_KEY } from "./pane-lane.ts";

/** Longer silence than this is a page that was not running, not time the row spent in its state. */
export const BLIND_MS = 90_000;

/** Reading order of the states: what needs a person first, then what is moving, then what rests. */
export const STATE_ORDER = ["blocked", "working", "done", "idle", "unknown"] as const;
export type ClockState = (typeof STATE_ORDER)[number];

/** Each state's word is its pane lane's word (D05, `pane-lane.ts`) — one vi and one en word for a lane,
 *  wherever it is shown. Kept as an i18n key so this file stays free of React and of a language. */
export const STATE_WORD_KEY: Record<ClockState, MessageKey> = {
  blocked: LANE_WORD_KEY.waiting,
  working: LANE_WORD_KEY.running,
  done: LANE_WORD_KEY.done,
  idle: LANE_WORD_KEY.idle,
  unknown: LANE_WORD_KEY.unknown,
};

export function clockState(state: string | null | undefined): ClockState {
  return state === "blocked" || state === "working" || state === "done" || state === "idle" ? state : "unknown";
}

/** The i18n key of the word for a reported state; no state is "chưa biết", never "ready". */
export function stateWordKey(state: string | null | undefined): MessageKey {
  return STATE_WORD_KEY[clockState(state)];
}

/**
 * How a status is drawn (F01): herdr's own two sets, plus the plain word-and-mark set Ovis calls
 * "classic". A mark never replaces the word — the group heading and the row badge still say it.
 */
export const INDICATOR_STYLES = ["classic", "dots", "symbols"] as const;
export type IndicatorStyle = (typeof INDICATOR_STYLES)[number];

// classic: a dot for a running or finished turn, `?` for a wait, nothing at rest (Ovis's Sidebar).
// dots and symbols are herdr's `[ui] status_indicators` glyphs (`frontend/ovis/src/lib/status.ts`).
const INDICATOR_GLYPH: Record<IndicatorStyle, Record<ClockState, string>> = {
  classic: { blocked: "?", working: "\u2022", done: "\u2022", idle: "", unknown: "" },
  dots: { blocked: "\u25CF", working: "\u25CF", done: "\u25CF", idle: "\u25CB", unknown: "\u00B7" },
  symbols: { blocked: "\u00D7", working: "\u25D0", done: "\u2713", idle: "\u25CB", unknown: "\u00B7" },
};

/** The stored preference, or the plain set when it names none of the three. */
export function indicatorStyleOf(stored: string | null | undefined): IndicatorStyle {
  return stored === "dots" || stored === "symbols" ? stored : "classic";
}

export function indicatorGlyph(state: string | null | undefined, style: IndicatorStyle): string {
  return INDICATOR_GLYPH[style][clockState(state)];
}

/** Working → at rest is one finished turn; every other edge is none. */
export function isTurnEnd(before: string | null | undefined, after: string | null | undefined): boolean {
  return before === "working" && (after === "blocked" || after === "idle" || after === "done");
}

export interface RowClock {
  state: ClockState;
  /** When this page first saw the row in this state, on this device's clock. */
  since: number;
  /** Confirmed milliseconds spent working in this row. */
  workingMs: number;
  turns: number;
  /** The snapshot that set `state` was `current`: the row is confirmed, not merely remembered. */
  current: boolean;
  /** The last state a `current` snapshot reported (blueprint §14 A5): what a re-checking row still is; null before the first confirmation. */
  confirmedState: ClockState | null;
}

export interface Clock {
  /** This page's clock when the last snapshot was applied; null before the first one settles. */
  at: number | null;
  rows: Record<string, RowClock>;
}

export interface ClockTerminal {
  key: string;
  /** `hc` | `tui`: decides which inventory status governs the row. */
  backend: string;
  status: { state: string } | null;
}

export interface ClockSnapshot {
  /** `session.snapshotAt`: null before the first inventory settles. */
  at: number | null;
  terminals: readonly ClockTerminal[];
  inventory: Readonly<Record<string, string>>;
}

export const emptyClock = (): Clock => ({ at: null, rows: {} });

// `at` is the page's clock at the snapshot, not the snapshot's own timestamp: it is the interval this
// page watched that counts, and the two are the same moment unless a read was slow.

/** One step of the clock: what the new snapshot confirms, added to what the last ones confirmed. */
export function advanceClock(prev: Clock, snapshot: ClockSnapshot, now: number): Clock {
  if (snapshot.at === null) return prev;
  const elapsed = prev.at === null ? null : now - prev.at;
  // A gap the page did not watch is not time in a state: the row keeps its stamp but accrues nothing.
  const bridged = elapsed !== null && elapsed >= 0 && elapsed <= BLIND_MS;
  const rows: Record<string, RowClock> = {};
  for (const terminal of snapshot.terminals) {
    const current = snapshot.inventory[terminal.backend] === "current";
    const state = clockState(terminal.status?.state ?? null);
    const before = prev.rows[terminal.key];
    if (before === undefined) {
      rows[terminal.key] = { state, since: now, workingMs: 0, turns: 0, current, confirmedState: current ? state : null };
      continue;
    }
    // The time since the last snapshot belongs to the state the row was in until now, and only when this
    // page watched it (a bridged gap).
    const workingMs = before.workingMs + (bridged && before.state === "working" ? elapsed : 0);
    if (!current || before.state !== state) {
      // A changed state begins now; an unconfirmed one keeps its stamp. A confirmed working → at-rest edge
      // between two observations is one turn.
      const since = before.state === state ? before.since : now;
      const turns = before.turns + (current && isTurnEnd(before.state, state) ? 1 : 0);
      rows[terminal.key] = { state, since, workingMs, turns, current, confirmedState: current ? state : before.confirmedState };
      continue;
    }
    rows[terminal.key] = { ...before, workingMs, current, confirmedState: state };
  }
  // A row the snapshot no longer lists is not carried forward as if it were still there.
  return { at: now, rows };
}

export interface ClockTotals {
  /** Confirmed working time across every row the page watched. */
  workingMs: number;
  turns: number;
  /** Rows whose last state is not confirmed by a current snapshot. */
  unconfirmed: number;
  /** Rows with no state reported at all. */
  unknown: number;
}

export function clockTotals(clock: Clock): ClockTotals {
  let workingMs = 0;
  let turns = 0;
  let unconfirmed = 0;
  let unknown = 0;
  for (const row of Object.values(clock.rows)) {
    workingMs += row.workingMs;
    turns += row.turns;
    if (!row.current) unconfirmed++;
    if (row.state === "unknown") unknown++;
  }
  return { workingMs, turns, unconfirmed, unknown };
}

/** How long a row has held its state, or null where this page has no confirmed stamp. */
export function sinceOf(clock: Clock, key: string, now: number): number | null {
  const row = clock.rows[key];
  if (row === undefined) return null;
  return Math.max(0, now - row.since);
}

/** "45s", "2m", "3h", "2d": short enough for a roster badge, rounded down so it never overstates. */
export function formatSince(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "—";
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** "12m 30s", "1h 05m": the session totals read better with two units. */
export function formatDuration(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  if (total < 60) return `${total}s`;
  const seconds = total % 60;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
}

export interface ClockGroup {
  state: ClockState;
  /** The group heading's i18n key: the lane's word (D05). */
  wordKey: MessageKey;
  keys: string[];
}

/**
 * Rows ordered by state (F02): needs you first, then running, finished, idle, and rows with no
 * reported state. Inside a state the longest-held first, so the oldest wait leads. Unknown rows last.
 */
export function groupByState(clock: Clock, now: number, keys?: readonly string[]): ClockGroup[] {
  const wanted = keys === undefined ? Object.keys(clock.rows) : keys.filter((key) => key in clock.rows);
  const groups = new Map<ClockState, string[]>();
  for (const state of STATE_ORDER) groups.set(state, []);
  for (const key of wanted) groups.get(clock.rows[key]!.state)!.push(key);
  const held = (key: string): number => clock.rows[key]!.since;
  return STATE_ORDER.map((state) => ({
    state,
    wordKey: STATE_WORD_KEY[state],
    keys: groups.get(state)!.sort((a, b) => held(a) - held(b)),
  })).filter((group) => group.keys.length > 0);
}
