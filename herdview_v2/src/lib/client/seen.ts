/*
 * Read state shared with every other Herdr client (F41).
 *
 * herdr-core keeps the last turn a person looked at in a terminal's own labels: `herdr.seen` holds a
 * turn number, and an agent at rest whose turn is past it is done rather than idle (Ovis reads the
 * same label, `frontend/ovis/shared/attention.ts: SEEN_LABEL`). hc 0.1.21 has no dedicated method for
 * it; `terminal.label` merges the keys it is given into the terminal's labels
 * (`adapter/hc/hc-api.generated.ts: TerminalLabelParams.labels`, described in the core's own schema as
 * "Set or remove labels, key-value"), so writing `herdr.seen` is the same write another Herdr client
 * makes and reads back on its next `terminal.list`.
 *
 * Verified on this machine's fixture (`HC_SOCKET=/tmp/hv-real.mKeVB5/hc.sock hc ls --json`): the list
 * rows carry `turn` but no labels, so a row has no label set to force an action. `hc get t5 --json`
 * shows the terminal's `labels` — for example `{"herdview.review":"1","name":"…"}` — and turn 0, so
 * the merge path is `terminal.get` (read) then `terminal.label` (write, scope act).
 */

export const SEEN_LABEL = "herdr.seen";

/**
 * The turn a terminal's `herdr.seen` names; null when it has none, or none a client wrote as a turn
 * (same rule as Ovis's `seenTurnOf`).
 */
export function seenTurnOf(labels: Readonly<Record<string, string>> | undefined): number | null {
  const value = labels?.[SEEN_LABEL];
  if (value === undefined || !/^\d{1,15}$/.test(value)) return null;
  return Number(value);
}

/**
 * Whether a terminal shows a turn nobody has looked at: its turn is past the one the label names.
 * Without the label nothing is claimed as unread — an older client or a fresh terminal simply has no
 * receipt, and inventing one would be the "infer a state" the trust rules forbid.
 */
export function isUnread(turn: number | null | undefined, labels: Readonly<Record<string, string>> | undefined): boolean {
  const seen = seenTurnOf(labels);
  if (seen === null || typeof turn !== "number" || !Number.isFinite(turn)) return false;
  return turn > seen;
}

/** The label a `terminal.label` call writes for a "Mark seen": the turn the person looked at. */
export function seenLabels(turn: number): Record<string, string> {
  return { [SEEN_LABEL]: String(Math.max(0, Math.floor(turn))) };
}

/**
 * Whether marking a terminal seen would write anything: a terminal at turn 0, or one already read at
 * or past its turn, needs no write (and a write there would be noise in every other client).
 */
export function needsSeenWrite(turn: number | null | undefined, labels: Readonly<Record<string, string>> | undefined): boolean {
  if (typeof turn !== "number" || !Number.isFinite(turn) || turn <= 0) return false;
  const seen = seenTurnOf(labels);
  return seen === null || seen < turn;
}

/**
 * "Mark unread": one below the terminal's turn, so its last turn shows as done again on every client.
 * The same lowering Ovis performs (`server/herdr-core/seen-label.ts: unread`); a write that could not
 * lower anything is not made.
 */
export function unreadLabels(turn: number | null | undefined, labels: Readonly<Record<string, string>> | undefined): Record<string, string> | null {
  if (typeof turn !== "number" || !Number.isFinite(turn) || turn <= 0) return null;
  const seen = seenTurnOf(labels);
  if (seen !== null && seen < turn) return null;
  return { [SEEN_LABEL]: String(Math.floor(turn) - 1) };
}

/**
 * What a row needs before a seen write can be made for it: the backend and address hc knows.
 */
export interface SeenTarget {
  key: string;
  backend: string;
  id: string;
  /**
   * The terminal's own `state` from `terminal.get` (`live` | `finished` | …). A terminal whose program
   * has ended is not marked seen or unread: Ovis's `seen-label.ts` refuses the same write, because a
   * receipt on a dead terminal says nothing to the next client that lists it.
   */
  state?: string | null;
}

/** Whether a write is worth making at all: it needs a live herdr-core terminal. */
function writable(target: SeenTarget): boolean {
  return target.backend === "hc" && (target.state === undefined || target.state === "live");
}

/**
 * The write a "Mark seen" needs, or null when the row is not on herdr-core (a Herdr TUI pane keeps no
 * such label), already read, or no longer live. Kept pure so the view can decide before it calls `session.rpc`.
 */
export function markSeenCall(target: SeenTarget, turn: number | null | undefined, labels: Readonly<Record<string, string>> | undefined): { method: "terminal.label"; params: Record<string, unknown> } | null {
  if (!writable(target) || !needsSeenWrite(turn, labels)) return null;
  return { method: "terminal.label", params: { terminal: target.id, labels: seenLabels(turn!) } };
}

/** The write a "Mark unread" needs, or null for the same reasons as `markSeenCall`. */
export function markUnreadCall(target: SeenTarget, turn: number | null | undefined, labels: Readonly<Record<string, string>> | undefined): { method: "terminal.label"; params: Record<string, unknown> } | null {
  if (!writable(target)) return null;
  const lowered = unreadLabels(turn, labels);
  return lowered === null ? null : { method: "terminal.label", params: { terminal: target.id, labels: lowered } };
}

/** How long a `terminal.get` receipt is trusted for a row whose reported state has not changed. */
export const RECEIPT_FRESH_MS = 20_000;

/**
 * Whether a row still has a usable receipt, so the view does not re-read every herdr-core row at
 * rest on each confirmed snapshot (the labels only change when a client writes them, and a turn
 * only moves after a change of state the inventory row itself reports).
 */
export function receiptFresh(receipt: { at: number; rowState: string | undefined } | undefined, rowState: string | undefined, now: number): boolean {
  if (!receipt || !Number.isFinite(receipt.at)) return false;
  return receipt.rowState === rowState && now - receipt.at < RECEIPT_FRESH_MS;
}
