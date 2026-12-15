/*
 * learn-10: the state of one row's remote work, as the row draws it (04-spec §5; README decisions L9 and L10).
 *
 * A settings row that asks a machine something has four things to say and one line to say them on:
 *   - nothing yet — the control is disabled at once; under 200 ms a word would flash and vanish (L9: "disable at once,
 *     show loading after ~200 ms"),
 *   - `busy` — a spinner and "Restarting…", once the work is long enough to be worth reading,
 *   - the result — a verb only after a real result ("Bridge restarted", never "Bridge restarting…" as a claim),
 *   - `error` — the machine's own words and exactly one action, never two.
 *
 * So the state is a function of (phase, how long it has run), not a flag that gets switched on and off: `hintOf` maps a
 * run to what the line says, and `armHint` is the one timer that decides when "long enough" has passed. `pending` is not
 * a phase — it belongs to a row whose value has not been read yet (`pendingHint`), which is a fact about a read.
 *
 * Pure: no React, no clock of its own. The hook that draws it is `useDelayedFlag` (`src/ui/settings/delayed-flag.ts`).
 */

/** The three states `SettingRow` draws, as Paseo's row header names them. */
export type HintStatus = "busy" | "pending" | "error";

/** What one row's hint line shows right now. `status: null` is the plain line — a hint, or a settled result. */
export interface RowHintView {
  readonly status: HintStatus | null;
  readonly text: string;
  /** Exactly one action, offered only by `error`. */
  readonly retry: boolean;
}

export type RunPhase = "idle" | "running" | "done" | "failed";

/** One row's write as it stands. `since` is the clock the 200 ms is measured on. */
export interface RemoteRun {
  readonly phase: RunPhase;
  readonly since: number;
  /** The failure's own words, drawn for `failed`. */
  readonly message: string;
}

/** Before this, a running row says nothing: the control's disabled look is the whole feedback (L9). */
export const HINT_DELAY_MS = 200;

export const idleRun = (): RemoteRun => ({ phase: "idle", since: 0, message: "" });
export const startRun = (now: number): RemoteRun => ({ phase: "running", since: now, message: "" });
export const settleRun = (run: RemoteRun): RemoteRun => (run.phase === "running" ? { ...run, phase: "done", message: "" } : run);
export const failRun = (run: RemoteRun, message: string): RemoteRun =>
  run.phase === "running" ? { ...run, phase: "failed", message } : run;

/** What the row says for `run`, once the gate has opened (`busyVisible`) — the words are the caller's, because only it
 *  knows which action finished. `done` is drawn only after the write returned, never while it runs (L10). */
export function hintOf(run: RemoteRun, labels: { readonly busy: string; readonly done: string }, busyVisible: boolean): RowHintView {
  if (run.phase === "running") return busyVisible ? { status: "busy", text: labels.busy, retry: false } : { status: null, text: "", retry: false };
  if (run.phase === "failed") return { status: "error", text: run.message, retry: true };
  if (run.phase === "done") return { status: null, text: labels.done, retry: false };
  return { status: null, text: "", retry: false };
}

/** A row whose value is still being read: a skeleton in the box, and no claim about the value. */
export const pendingHint = (text: string): RowHintView => ({ status: "pending", text, retry: false });

/**
 * Calls `show` when `run` has been running for `delay` ms, and answers the cancel. This is the one timer behind the
 * 200 ms gate: a write that settles first cancels it and shows nothing at all, which is the point of measuring.
 */
export function armHint(run: RemoteRun, show: () => void, options: { now: number; delay?: number }): () => void {
  if (run.phase !== "running") return () => {};
  const left = run.since + (options.delay ?? HINT_DELAY_MS) - options.now;
  if (left <= 0) {
    show();
    return () => {};
  }
  const timer = setTimeout(show, left);
  // A registry disposed under node:test must not be held alive by a pending hint.
  (timer as { unref?: () => void }).unref?.();
  return () => clearTimeout(timer);
}
