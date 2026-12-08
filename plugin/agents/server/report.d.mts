import type { Limits, Proof, ProviderError, Progress } from "./transcript.mjs";
import type { RequestTree, VerifyProof } from "./verify-proof.mjs";
import type { RunUsage } from "./run-trace.mjs";

export interface RequestResult { status: string; reply?: string; truncated?: boolean; replyPath?: string; error?: ProviderError; model?: import("./transcript.mjs").ModelUsed; reason?: string }
export interface Verdict { decision: "accept" | "reject" | "need evidence" | "defer"; note: string; at: number; requestId: string; by: "parent" }
export interface Report {
  v: 1;
  workflowId: string;
  workerId: string;
  requestId: string;
  role: string;
  mode: string;
  startedAt: number;
  phaseAt: number;
  phase: string;
  workerStatus: string;
  cwd: string;
  paneId: string;
  workspaceId: string;
  branch?: string;
  worktree?: unknown;
  error?: string;
  errorStage?: string;
  /** The reason behind `error`: one line, ≤ 200 characters, `"(redacted)"` when it named a credential (A4); null when there is no error. */
  errorDetail: string | null;
  reason?: string;
  /** How the request started: `cli` for one the parent sent, `pane` for a turn typed in the worker's pane (A4). */
  source: "cli" | "pane";
  /** The floor an adopted request was placed at (A4); absent, not null, on a request the CLI sent. */
  floor?: number;
  interruptRequested?: boolean;
  retirement?: { phase: string; by: string; at: number; reason?: string };
  delivery?: { phase: string };
  result?: RequestResult;
  progress?: Partial<Progress>;
  verdict?: Verdict;
  /** The Git tree the request ran in (O.7 §1); absent on reports written before it was read. */
  tree?: RequestTree | null;
  /** The verification bound to the request (O.7 §2), whole; set once a run or an attach was bound. */
  verification?: VerifyProof | null;
  /** The file proof taken before the prompt (O.7 §3): where the request's rows start in the saved Pi conversation; null on reports written before it was kept, and for a request that had none. */
  proof?: Proof | null;
  /** Read at `report` time from the saved conversation through `proof` (O.7 §3); null when nothing could be read. */
  usage?: RunUsage | null;
  transcriptDir: string;
}
export declare function reportFile(state: string, workerId: string, requestId: string): string;
export declare function reportRecord(state: string, worker: unknown): Report;
export declare function writeReport(state: string, worker: unknown): void;
export declare function writeReplyFile(reportPath: string, requestId: string, text: string): string | undefined;
export declare function readReport(path: string, workerId: string, requestId: string): Report;
/** Adds the parent's verdict, or the verification of an earlier request, to a report on disk; nothing already recorded is rewritten. */
export declare function annotateReport(path: string, workerId: string, requestId: string, patch: { verdict?: Verdict; verification?: VerifyProof }): Report;
