export type Outcome =
  | { kind: "reply"; text: string }
  | { kind: "provider_error" | "interrupted" | "response_limit" }
  | { kind: "unverified_reply"; transient?: boolean };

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

export declare function outcome(state: string, id: string, proof: Proof | null | undefined, progress?: Partial<Progress>): Outcome | null;
