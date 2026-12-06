// Types for verify-proof.mjs (O.7 §2): one verification run bound to one request. The plugin
// recomputes the report's hash; `status` is a fact about the report, never a verdict on the answer.
export type VerifySource = "run" | "attach";
export type VerifyStatus = "verified" | "partial" | "failed" | "dry_run" | "unbound";
export type SkipKind = "selected" | "builds" | "known_fail" | "real_fixture" | "changed";
export interface RequestRef { workflowId: string | null; workerId: string | null; requestId: string | null }
/** The Git tree of the request as control.mjs read it: fields a failed read left out are absent or null. */
export interface RequestTree { cwd?: string; branch?: string | null; headAtStart?: string | null; headAtEnd?: string | null; dirtyAtEnd?: boolean | null }
export interface VerifySummary { pass: number; fail: number; timeout: number; refused: number; skipped: number; total: number }
export interface VerifySuite {
  name: string;
  build: string | null;
  status: "pass" | "fail" | "timeout" | "refused" | "skipped";
  exit: number | null;
  durationMs: number | null;
  skipKind: SkipKind | null;
  reason: string | null;
}
export interface VerifyFinding { suite: string; build: string | null; status: "fail" | "timeout" | "refused"; reason: string | null; log: string | null }
export interface VerifyProof {
  v: 1;
  request: RequestRef;
  source: VerifySource;
  /** "sha256:" + 64 hex of the bytes of report.json; null when nothing could be read. */
  reportHash: string | null;
  headSha: string | null;
  dirty: boolean | null;
  at: string | null;
  worktree: string | null;
  exit: number | null;
  dryRun: boolean;
  ranAt: string | null;
  finishedAt: string | null;
  runner: { node: string; platform: string } | null;
  summary: VerifySummary;
  suites: VerifySuite[];
  suitesTruncated?: true;
  findings: VerifyFinding[];
  status: VerifyStatus;
  /** headSha against request.tree.headAtEnd; null when either is unknown. */
  headMatch: boolean | null;
  boundAt: string;
}
export type CompactVerification = Pick<VerifyProof, "status" | "source" | "headSha" | "headMatch" | "reportHash" | "exit"> & { summary: VerifySummary | null; findings: VerifyFinding[] };
export interface Run { dir: string; file: string; bytes: Buffer; report: Record<string, unknown>; reportHash: string; recorded: string }

export declare const MAX_SUITES: 400;
export declare const MAX_FINDINGS: 50;
export declare const MAX_COMPACT_FINDINGS: 20;
export declare const MAX_TEXT: 240;
export declare const STATUSES: readonly VerifyStatus[];
export declare const SKIP_KINDS: ReadonlySet<SkipKind>;
export declare const HASH: RegExp;
export declare function sha256Of(bytes: Buffer | string): string;
/** A run directory (report.json + report.hash), the hash recomputed; null when either file is missing or the report is not a v1 object. */
export declare function readRun(dir: string): Run | null;
export declare function clip(value: unknown, max?: number): string | null;
/** Why a run did not bind, for the parent; null when it did. */
export declare function unboundWhy(run: Run | null): string | null;
export declare function bindVerification(options: { run: Run | null; request?: (Partial<RequestRef> & { tree?: RequestTree | null }) | null; source: VerifySource; now?: number }): VerifyProof;
/** `null` for anything that is not a proof; a status outside the five reads as `unbound`. */
export declare function compactVerification(proof: unknown): CompactVerification | null;
