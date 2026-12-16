// The milestone index of a host: one row per moment the host actually recorded (`request`, `verdict`, `verify`), the
// pure half (control.mjs `milestoneIndex()` gathers the inputs). `at` is only a time someone wrote down; a record that
// dates nothing makes no row and is counted in `skipped`.
export declare const MILESTONE_KINDS: readonly ["request", "verdict", "verify"];
export type MilestoneKind = (typeof MILESTONE_KINDS)[number];
export interface MilestoneRow {
  /** Epoch milliseconds. */
  at: number;
  kind: MilestoneKind;
  workflowId: string | null;
  workerId: string;
  requestId: string;
  /** The proof's HEAD, else the tree's HEAD at the end, else the branch. */
  sourceRef: string | null;
  status: string | null;
  label: null;
  environment: null;
  /** `${kind}:${requestId}` — stable, so two rows of the same millisecond stay apart. */
  id: string;
}
/** A row the adapter may also print: a release kind, named by `releaseId`. */
export interface PrintedMilestone { at: number; kind: string; requestId?: string; releaseId?: string; label?: string | null; status?: string | null }
export declare const milestoneId: (row: { kind: string; requestId?: string; releaseId?: string }) => string;
/** `reports` are the files the controller read (`null` for one it could not read); `live` each registry worker's current
 *  request, which wins over its own file. Rows are sorted oldest first, `id` breaking ties. */
export declare function milestonesOf(input?: { reports?: unknown[]; live?: unknown[] }): { rows: MilestoneRow[]; source: { workers: number; reports: number; skipped: number } };
/** The CLI's one line for a row: `<time> <kind> <8 hex> …` — ids and codes only, never a path. */
export declare function milestoneLine(row: PrintedMilestone, clock?: (ms: number) => string): string;
