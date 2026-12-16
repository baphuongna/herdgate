/*
 * Why a pane wants the person (learn-07, from Orca's attention model): `waiting` (an agent asks a question: the
 * status is `blocked`, as the roster already reads it), `finished` (a working turn ended while the pane was not on
 * screen) and `bell`, which Herdr 0.9.5 cannot report yet and which nothing draws until it can. A mark is derived,
 * never stored as a fact about the work: it comes from two consecutive statuses a backend sent, and it is cleared by
 * presence. Pure: no React, no storage, no clock of its own.
 */

export type AttentionReason = "waiting" | "finished" | "bell";

export interface AttentionMark {
  reason: AttentionReason;
  /** When this device saw the reason begin (the start of the wait, the end of the turn). */
  since: number;
  /** When the mark was last set; a `seen` record at or after this has already covered it. */
  at: number;
}

/** The states a finished turn is read from: `working` leaves for `done` or `idle`. */
export function isFinishEdge(prevStatus: string | null | undefined, status: string | null | undefined): boolean {
  return prevStatus === "working" && (status === "done" || status === "idle");
}

/**
 * The mark of a pane after one more status. `prev` is its last mark and `prevStatus` the status that produced it;
 * `viewed` says the pane is on screen now.
 *  - `blocked` waits, on screen or not, and keeps its first `since` while it stays blocked;
 *  - `working` clears everything (a new turn began);
 *  - a pane on screen holds no `finished`;
 *  - `working` → `done`/`idle` off screen is `finished`, kept while the state lasts;
 *  - no state (`unknown`, null) is no information: the mark stays as it was.
 */
export function nextMark(prev: AttentionMark | null, prevStatus: string | null | undefined, status: string | null | undefined, viewed: boolean, now: number): AttentionMark | null {
  if (status === "blocked") return prev?.reason === "waiting" ? prev : { reason: "waiting", since: now, at: now };
  if (status === "working" || viewed) return null;
  if (status === "done" || status === "idle") {
    if (prev?.reason === "finished") return prev;
    return isFinishEdge(prevStatus, status) ? { reason: "finished", since: now, at: now } : null;
  }
  return prev;
}

/** What the surfaces draw: a mute hides `finished` (and `bell`), never `waiting`; presence hides everything but a wait. */
export function reasonOf(mark: AttentionMark | null, muted: boolean, viewed: boolean): AttentionReason | null {
  if (mark === null) return null;
  if (mark.reason === "waiting") return "waiting";
  if (viewed || muted) return null;
  return mark.reason;
}

/** What this device remembers of having seen a pane: written when it was on screen, read to clear a reason. */
export interface AttentionSeen {
  at: number;
  state: string;
}

export const SEEN_PREFIX = "attention.seen.";

export function seenKey(paneKey: string): string {
  return `${SEEN_PREFIX}${paneKey}`;
}

export function seenFrom(raw: unknown): AttentionSeen | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { at, state } = raw as { at?: unknown; state?: unknown };
  if (typeof at !== "number" || !Number.isFinite(at) || typeof state !== "string") return null;
  return { at, state };
}

/** True when the person saw the pane in exactly this state at or after the mark was set: the mark is covered. */
export function seenCovers(seen: AttentionSeen | null | undefined, status: string | null | undefined, mark: AttentionMark | null): boolean {
  return seen !== null && seen !== undefined && mark !== null && seen.state === status && seen.at >= mark.at;
}

/** The newest `keep` seen records (by `at`), so one per pane ever viewed never grows without bound. */
export function pruneSeen<T extends { at: number }>(records: readonly T[], keep: number): T[] {
  if (records.length <= keep) return [...records];
  return [...records].sort((a, b) => b.at - a.at).slice(0, keep);
}

export const SEEN_KEEP = 200;

/** The first line of a transcript text, clipped: what a finished card shows of the last assistant message. */
export function firstLine(text: string | null | undefined, max = 160): string | null {
  const line = (text ?? "").split("\n").map((part) => part.trim()).find((part) => part !== "");
  if (line === undefined) return null;
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
