export type Outcome =
  | { kind: "reply"; text: string }
  | { kind: "provider_error" | "interrupted" | "response_limit" }
  | { kind: "unverified_reply"; reason?: "file" | "edge" | "lineage" | "entry_type" | "prompt" | "tool_result" | "structure" | "scan_limit" | "time_limit"; transient?: boolean };

export interface Proof {
  prompt: string;
  offset: number;
  leaf: string | null;
  file?: string;
  dev?: number;
  ino?: number;
  edge?: string;
}

export declare function sessionDir(state: string, id: string): string;
export declare function beforePrompt(state: string, id: string, text: string): Proof | null;
export interface Progress {
  promptRecorded: true;
  assistantEntries: number;
  toolCalls: number;
  toolResults: number;
  lastAssistantText?: string;
}

/** Scan caps of the proof: bytes read after the proof offset, and wall time. */
export interface Limits { maxScan?: number; maxMs?: number }
export declare function outcome(state: string, id: string, proof: Proof | null | undefined, progress?: Partial<Progress>, limits?: Limits): Outcome | null;
