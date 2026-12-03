import type { Progress } from "./transcript.mjs";

export interface RequestResult { status: string; reply?: string; truncated?: boolean; replyPath?: string; error?: import("./transcript.mjs").ProviderError; model?: import("./transcript.mjs").ModelUsed; reason?: string }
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
  reason?: string;
  interruptRequested?: boolean;
  retirement?: { phase: string; by: string; at: number; reason?: string };
  delivery?: { phase: string };
  result?: RequestResult;
  progress?: Partial<Progress>;
  verdict?: Verdict;
  transcriptDir: string;
}
export declare function reportFile(state: string, workerId: string, requestId: string): string;
export declare function reportRecord(state: string, worker: unknown): Report;
export declare function writeReport(state: string, worker: unknown): void;
export declare function writeReplyFile(reportPath: string, requestId: string, text: string): string | undefined;
export declare function readReport(path: string, workerId: string, requestId: string): Report;
/** Adds the parent's verdict to a report on disk; nothing already recorded is rewritten. */
export declare function annotateReport(path: string, workerId: string, requestId: string, patch: { verdict: Verdict }): Report;
