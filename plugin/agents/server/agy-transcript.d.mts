export interface AgyProof { kind: "agy"; conversationId: string | null; prompt: string; file?: string; offset: number; dev?: number; ino?: number; edge?: string; text?: string; at: number }
export type AgyOutcome = { kind: "reply"; text: string; model?: string } | { kind: "interrupted"; model?: string } | { kind: "response_limit"; model?: string }
  | { kind: "provider_error"; error: unknown } | { kind: "unverified_reply"; reason?: string; transient?: boolean };
export declare const MAX_SCAN: number;
/** The prompt inside a USER_INPUT content string, without `<USER_REQUEST>` or agy's `/plan` mode prefix. */
/** `lastUserInput` without agy's `/plan` mode prefix (what the Stop payload names the turn by). */
export declare function agyStripMode(text: string): string;
export declare function agyPromptFromContent(content: unknown): string | null;
export declare function agyUserText(row: any): string | null;
export declare const agyPromptHash: (text: unknown) => string;
export declare function agyTranscriptPath(state: string, member: any): string | null;
export declare function agyProofBefore(state: string, member: any, text: string): AgyProof;
export declare function agyAdopt(state: string, member: any): AgyProof | null;
export declare function agyOutcome(state: string, member: any, proof: any, progress?: Record<string, any>): AgyOutcome | null;
/** `{ used, window, model }` from the last PLANNER_RESPONSE with token counts; null without usage. */
export declare function agyContextUse(state: string, member: any): { used: number; window: number; model?: string } | null;
export declare function agyTokensSpent(state: string, member: any): { tokens: number; estimated: false; source: string } | null;
export declare function agyEntries(path: string): Array<{ n: number; role: "user" | "assistant" | "toolResult"; text: string; summary: string; calls?: Array<{ name: string; args: any }> }>;
