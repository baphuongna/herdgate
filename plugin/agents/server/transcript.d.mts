export type UnverifiedReason = "file" | "edge" | "lineage" | "entry_type" | "prompt" | "tool_result" | "structure" | "scan_limit" | "time_limit";
export type ErrorClass = "rate_limit" | "usage_limit" | "context_overflow" | "auth" | "billing" | "unknown";
/** Written by the plugin from the class, code and reset time; the provider's own text is never copied. */
export interface ProviderError { class: ErrorClass; message: string; resetAt?: string }
/** The model an assistant message ran on, as Pi recorded it. */
export interface ModelUsed { model: string; thinking?: string }

export type Outcome =
  | { kind: "reply"; text: string; model?: ModelUsed }
  | { kind: "provider_error"; error: ProviderError; model?: ModelUsed }
  | { kind: "interrupted" | "response_limit"; model?: ModelUsed }
  | { kind: "unverified_reply"; reason?: UnverifiedReason; transient?: boolean };

export interface Proof {
  prompt: string;
  offset: number;
  file?: string;
  dev?: number;
  ino?: number;
  edge?: string;
  leaf?: string | null;
}

export interface Progress {
  promptRecorded?: boolean;
  assistantEntries?: number;
  toolCalls?: number;
  toolResults?: number;
  lastAssistantText?: string;
}

/** Scan caps of the proof: bytes read after the proof offset, and wall time. */
export interface Limits { maxScan?: number; maxMs?: number }
export declare function outcome(state: string, id: string, proof: Proof | null | undefined, progress?: Partial<Progress>, limits?: Limits): Outcome | null;

export declare function resetAt(text: string | null | undefined, at?: number | null): number | null;
export declare function classifyError(text: string | null | undefined, at?: number | null): ProviderError;

export interface LogEntry { at: number; kind: string; model?: string; thinking?: string }
/** The model and thinking level the saved conversation runs on now, and who changed it. */
export interface SessionModel {
  model: string | null;
  thinking: string | null;
  modelChangedAt: string | null;
  thinkingChangedAt: string | null;
  source: "launch" | "cli" | "pane" | null;
  unknown?: "scan_limit";
}
export declare function sessionModel(state: string, id: string, options?: { log?: LogEntry[] }): SessionModel | null;

export interface TranscriptEvent {
  kind: "model" | "thinking";
  at: string;
  model: string | null;
  thinking: string | null;
  source: "launch" | "cli" | "pane" | null;
  compactions: number;
}
export declare function transcriptEvents(state: string, id: string, options?: { log?: LogEntry[]; limits?: Limits }): { events: TranscriptEvent[]; truncated?: boolean };

export declare const sessionDir: (state: string, id: string) => string;
/** The proof taken before a prompt is sent: the file's end and its last entry's identity. */
export declare function beforePrompt(state: string, id: string, text: string): Proof | null;
/** The proof of a turn typed in the pane, built backwards from the last user row: the row's own text
 *  and offset and the identity of the entry before it, or `null` when that row cannot serve as evidence. */
export declare function adoptPrompt(state: string, id: string): (Proof & { text: string }) | null;

// Shared with the run trace (run-trace.mjs), so both read a request through the same gate and budget.
export declare const MAX_SCAN: number;
export declare const MAX_SCAN_MS: number;
export declare const sha256: (bytes: Uint8Array) => string;
export declare function locate(state: string, id: string): string | null;
export declare function edge(fd: number, offset: number): Buffer;
export declare function withSnapshot<T>(path: string, id: string, use: (fd: number, stat: import("node:fs").Stats, afterHeader: number) => T): T;
export declare function modelOf(msg: unknown): ModelUsed | null;
export type GateVerdict = "structure" | "lineage" | "entry_type" | "prompt" | "tool_result" | { role: "system" | "user" | "assistant" | "toolResult" | "bookkeeping"; row: { id: string; parentId: string | null; type: string; timestamp?: string; message?: Record<string, unknown> } & Record<string, unknown> };
export declare function entryGate(proof: Proof): { readonly matched: boolean; readonly pending: Set<string>; admit(line: Buffer): GateVerdict };
export interface Walk { stop: unknown; exhausted: "bytes" | "time" | null; complete: boolean }
export declare function forwardLines(fd: number, stat: { size: number }, offset: number, budget: Limits, visit: (line: Buffer) => unknown): Walk;
