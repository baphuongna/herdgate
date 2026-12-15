export interface ClaudeProof { kind: "claude"; session: string | null; prompt: string; file?: string; offset: number; dev?: number; ino?: number; text?: string }
export type ClaudeOutcome = { kind: "reply"; text: string; model?: string } | { kind: "interrupted"; model?: string } | { kind: "response_limit"; model?: string }
  | { kind: "provider_error"; error: unknown } | { kind: "unverified_reply"; reason?: string; transient?: boolean };
export declare const promptHash: (text: unknown) => string;
export declare const claudeHome: (env?: Record<string, string | undefined>) => string;
export declare const projectSlug: (cwd: string) => string;
export declare function locateClaude(session: string | null | undefined, cwd: string | null | undefined, options?: { home?: string }): string | null;
export declare function promptText(row: any): string | null;
export declare function claudeProofBefore(path: string | null, text: string, session: string | null): ClaudeProof;
export declare function claudeOutcome(path: string | null, proof: any, progress?: Record<string, any>, limits?: { maxScan?: number }): ClaudeOutcome | null;
export declare function claudeAdopt(path: string | null, session: string | null): ClaudeProof | null;
export declare function claudeContextUse(path: string | null, options?: { window?: number | null }): { used: number; window: number; model: string | null } | null;
export declare const windowOf: (model: unknown) => number;
export declare function claudeEntries(path: string): Array<{ n: number; role: "user" | "assistant" | "toolResult"; text: string; summary: string; calls?: Array<{ name: string; args: any }> }>;
