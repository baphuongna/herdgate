export type ErrorClass = "rate_limit" | "usage_limit" | "context_overflow" | "auth" | "billing" | "unknown";
export type Rule =
  | { action: "stop" }
  | { action: "retry"; count: number; minMs: number; maxMs: number }
  | { action: "model"; model: string; thinking?: string };
export interface Policy { text: string; rules: Partial<Record<ErrorClass | "*", Rule>> }
/** A retry the policy scheduled on the request a provider error ended; executed by the next sweep once due. */
export interface ScheduledRetry {
  phase: "scheduled"; kind: "retry" | "model"; class: ErrorClass; n: number; of: string; dueAt: number; waitMs: number; forReset: boolean;
  limit?: number; model?: string; thinking?: string; counts: Partial<Record<ErrorClass, number>>; policy: Policy;
  checkedAt?: number; skipped?: string; stopped?: string;
}
/** The request that is the n-th retry of `of`. */
export interface RetryAttempt { phase: "attempt"; n: number; of: string; class: ErrorClass; limit?: number; counts: Partial<Record<ErrorClass, number>>; policy: Policy }

export declare const CLASSES: string[];
export declare const MAX_RETRIES: number;
export declare const MAX_WAIT_MS: number;
export declare function parsePolicy(text: string): Policy | null;
export declare function ruleFor<P extends Policy | null | undefined>(policy: P, className: string): Rule;
export declare function nextAttempt(rule: Rule, fired: number, error: { resetAt?: string } | undefined, now?: number): { kind: "retry" | "model"; waitMs: number; dueAt: number; forReset: boolean } | null;
export declare function describeRetry(retry: unknown): string;
