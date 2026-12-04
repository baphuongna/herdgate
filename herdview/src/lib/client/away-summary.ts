/*
 * S3c — the away summary (blueprint §8.8): one card when a tab that was hidden longer than five
 * minutes comes back and at least one thing needs a person. Pure functions only — the wiring
 * (visibilitychange, session snapshots) lives in `use-away-summary.ts`; this file answers one
 * question: what do the collected events say, in at most three lines plus "+N more".
 *
 * Event sources are the ones the page already trusts: `alerts.ts` edges (a pane that reached
 * blocked or done, or left the inventory) and the session's own connection notices. Nothing is
 * read from terminal output.
 */
import type { Alert, AlertKind } from "./alerts.ts";
import type { MessageKey } from "../i18n.ts";

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** Shorter than this and the page was merely covered, not away. */
export const AWAY_MIN_MS = 5 * 60_000;
/** The card leaves on its own after this long without a pointer (§8.8). */
export const AWAY_HIDE_MS = 12_000;
/** At most three lines; the rest is one "+N more" (§8.8: a glance, not a log). */
export const AWAY_MAX_LINES = 3;

export type AwayKind = "waiting" | "done" | "ended" | "notice";

export interface AwayEvent {
  kind: AwayKind;
  /** The pane's title, or the notice's own line for `kind: "notice"`. */
  pane: string;
  /** When it happened, on this device's clock. */
  at: number;
  /**
   * Đợt 5: the host the pane lives on, its own name — only while several hosts are connected (one
   * host's card names no host). "pi-worker" on two machines is two panes.
   */
  host?: string;
}

export interface AwaySummaryView {
  lines: string[];
  /** How many further events the three lines could not show. */
  more: number;
}

const KIND_ORDER: Record<AwayKind, number> = { waiting: 0, done: 1, ended: 2, notice: 3 };
const ALERT_KINDS: Record<AlertKind, AwayKind> = { blocked: "waiting", done: "done", ended: "ended" };
const LINE_KEYS: Record<Exclude<AwayKind, "notice">, MessageKey> = {
  waiting: "away.waiting",
  done: "away.done",
  ended: "away.ended",
};

/** One `alerts.ts` alert as an away event; the pane's title is the line's subject. */
export function awayEventsFromAlerts(alerts: readonly Alert[], host?: string): AwayEvent[] {
  return alerts.map((alert) => ({ kind: ALERT_KINDS[alert.kind], pane: alert.title, at: alert.at, ...(host ? { host } : {}) }));
}

/** The session's connection notices (the ones with no pane) as away events. */
export function awayNoticeEvents(notices: ReadonlyArray<{ title: string; at: number }>, host?: string): AwayEvent[] {
  return notices.map((notice) => ({ kind: "notice", pane: notice.title, at: notice.at, ...(host ? { host } : {}) }));
}

/** What a line calls the pane: its title, and the host it lives on when there are several. */
function subjectOf(event: AwayEvent): string {
  return event.host === undefined ? event.pane : `${event.pane} (${event.host})`;
}

/** Sort keys: needs-you first; within waiting the longest wait, within the rest the newest. */
const sortKey = (event: AwayEvent): [number, number] => [KIND_ORDER[event.kind], event.kind === "waiting" ? event.at : -event.at];

/**
 * The card for one return: `null` when the page was not away long enough or nothing waited.
 * Needs-you lines lead; each pane line says its own age, rounded to the minute, never "0 min".
 */
export function summarizeAway(events: readonly AwayEvent[], hiddenMs: number, t: Translate, now = Date.now()): AwaySummaryView | null {
  if (hiddenMs <= AWAY_MIN_MS || events.length === 0) return null;
  const ordered = [...events].sort((a, b) => {
    const [aKind, aTime] = sortKey(a);
    const [bKind, bTime] = sortKey(b);
    return aKind - bKind || aTime - bTime;
  });
  const lines = ordered.slice(0, AWAY_MAX_LINES).map((event) => {
    if (event.kind === "notice") return event.host === undefined ? event.pane : `${event.host}: ${event.pane}`;
    if (event.kind === "waiting") {
      const minutes = Math.max(1, Math.round((now - event.at) / 60_000));
      return t(LINE_KEYS.waiting, { pane: subjectOf(event), m: minutes });
    }
    return t(LINE_KEYS[event.kind], { pane: subjectOf(event) });
  });
  return { lines, more: ordered.length - lines.length };
}
