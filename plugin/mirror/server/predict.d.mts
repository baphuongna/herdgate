// Predictive echo for the stream mirror: keys are shown at once, and dropped the moment the authoritative screen disagrees.
export declare const CONFIRM_THRESHOLD: 2;
export declare const CONFIRM_GRACE_MS: 150;
export declare const ECHO_TIMEOUT_MS: 1200;
export declare const MAX_PENDING: 32;
export interface Prediction { text: string; at: number }
export interface ConfirmResult { matched: number; mismatch: boolean; ghosts: string[]; enabled: boolean }
export declare class PredEcho {
  /** `now` is injected by tests; `graceMs` widens the no-punishment window for poll-shaped mirrors (WAN). */
  constructor(options?: { now?: () => number; graceMs?: number });
  readonly now: () => number;
  readonly graceMs: number;
  enabled: boolean;
  confirms: number;
  pending: Prediction[];
  /** A key was pressed: always queued, echoed only while enabled. */
  key(text: string): { echo: boolean };
  /** The authoritative screen text arrived: predictions matched in order, a contradiction turns echo off, a ghost is the caller's to erase. */
  confirm(tail: string): ConfirmResult;
  /** A full-screen app fights line echo: trust is dropped at once. */
  disable(): void;
  /** The trust meter for a header line. */
  evidence(): { enabled: boolean; confirms: number; threshold: number; pending: number };
  /** The predicted-but-unconfirmed suffix, for a dim overlay while echoing. */
  pendingView(): string;
}
/** Cheap full-screen heuristic on the authoritative text: alternate-screen sequences or the usual suspects by name. */
export declare function looksFullScreen(ansi: unknown, title?: string): boolean;
