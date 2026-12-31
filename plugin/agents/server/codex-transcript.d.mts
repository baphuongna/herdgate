import type { CodexSession } from "./codex-member.d.mts";
export interface CodexProof { kind: "codex"; session: string | null; prompt: string; file?: string; offset: number; dev?: number; ino?: number; edge?: string; text?: string }
export type CodexOutcome = { kind: "reply"; text: string; model?: string } | { kind: "interrupted"; model?: string }
  | { kind: "provider_error"; error: unknown } | { kind: "unverified_reply"; reason?: string; transient?: boolean };
export declare const MAX_SCAN: number;
export declare const codexPromptHash: (text: unknown) => string;
/** The user text a rollout row carries, or null (assistant, tool, metadata, synthetic environment). */
export declare function codexUserText(row: any): string | null;
export declare function codexProofBefore(state: string, member: any, text: string, options?: { env?: Record<string, string | undefined> }): CodexProof;
export declare function codexAdopt(state: string, member: any): CodexProof | null;
export declare function codexOutcome(state: string, member: any, proof: any, progress?: Record<string, any>): CodexOutcome | null;
/** `{ used, window, model }` from the last token_count (or usage record); null when none. */
export declare function codexContextUse(state: string, member: any, env?: Record<string, string | undefined>): { used: number; window: number; model?: string } | null;
export declare function codexTokensSpent(state: string, member: any, env?: Record<string, string | undefined>): { tokens: number; estimated: false; source: string } | null;
export declare function codexEntries(path: string): Array<{ n: number; role: "user" | "assistant" | "toolResult"; text: string; summary: string; calls?: Array<{ name: string; args: any }> }>;
