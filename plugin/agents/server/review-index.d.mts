// The review index of a host: one row per recorded request, the pure half (control.mjs `reviewIndex` gathers the
// inputs). A row is a whitelist of ids, phases, times and codes: no path, no reply, no brief, no session.
import type { CompactVerification } from "./verify-proof.mjs";
export declare const REVIEW_SINCE: "0.11.0";
export declare const DEFAULT_REVIEW_LIMIT: 50;
export declare const MAX_REVIEW_LIMIT: 200;
export interface RequestRef { workflowId: string | null; workerId: string; requestId: string }
export interface ReviewRow {
  requestRef: RequestRef;
  asOf: number;
  startedAt: number;
  /** The end of the request's last phase, only once it is final. */
  endedAt: number | null;
  outcome: string | null;
  mode: string | null;
  role: string | null;
  delivery: { phase: string | null; outcome?: string; acceptedAt?: number } | null;
  /** Only on a row the parent has judged: their recorded words. */
  verdict?: { decision: string; note: string | null; at: number | null; by: string | null };
  /** The verification bound to the request, compact: no suites, no findings, no paths. */
  proof: Pick<CompactVerification, "status" | "headSha" | "headMatch" | "reportHash" | "exit" | "source"> | null;
  candidateSha: string | null;
  dirtyAtEnd: boolean | null;
  worktreeRef: { branch: string } | null;
  retired: boolean;
}
export interface ReviewIndexInput { reports?: unknown[]; live?: unknown[]; cursor?: unknown; limit?: unknown; now?: number }
export interface ReviewIndex { rows: ReviewRow[]; nextCursor: string | null; sourceState: { reports: number; skipped: number; live: number; since: string } }
/** One page of the queue: what awaits the parent's verdict first, then what has it, newest first in each. A live request wins
 *  over its own report file; an entry that cannot make a row is counted in `skipped`. `nextCursor` is null at the end. */
export declare function reviewIndexOf(input?: ReviewIndexInput): ReviewIndex;
/** The CLI's one line for a row: `<time> request <8 hex> <role> · delivery <phase> · verify <status> · verdict <decision|pending>`. */
export declare function reviewLine(row: ReviewRow | null | undefined, clock: (at: number) => string): string;
