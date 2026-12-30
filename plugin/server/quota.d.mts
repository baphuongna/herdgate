export interface QuotaWindow {
  /** `"5h"`, `"wk"`, `"time"`, `"tokens"`, or the provider's own kind word. */
  id: string;
  /** A symbol the UI words; the same as `id` today. */
  label: string;
  /** Used percent 0..100, or null when the provider did not say. */
  usedPct: number | null;
  /** Epoch ms, or null when the provider did not say. */
  resetsAt: number | null;
  /** The window's length in seconds when the provider gave it (Codex 18000 / 604800). */
  windowSeconds: number | null;
}
export type QuotaStatus = "ok" | "no-credential" | "unknown-source" | "rate-limited" | "error";
export interface QuotaAccount {
  source: string;
  /** The Herdr agent name this account serves: "claude" | "codex" | "pi" | "agy". */
  agent: string;
  /** A label built from the plan word — never a token, key, id or email. */
  account: string;
  plan: string | null;
  windows: QuotaWindow[];
  status: QuotaStatus;
  /** A code the UI words: "token-expired", "no-quota-api", "verify-account", "backoff", "http-429", "unauthorized", "timeout", "network", "http-<n>", "no-windows", "limit-reached". */
  why: string | null;
  retryAt: number | null;
  /** A pane on this machine runs this agent right now. */
  live: boolean;
  /** A Pi pane's last message was served by this provider (S4). */
  serving: boolean;
}
export interface HostQuota {
  host: string;
  herdgate: string;
  readAt: number;
  accounts: QuotaAccount[];
  /** Non-enumerable: the values the read used, for `redactQuota`. Never serialized. */
  readonly secrets?: string[];
}
export interface ReadHostQuotaOptions {
  /** Restrict provider requests, backoff and output to this exact source. */
  onlySource?: string;
  home?: string;
  now?: number;
  fetch?: typeof fetch;
  timeoutMs?: number;
  env?: Record<string, string | undefined>;
  herdgate?: string;
  host?: string;
  /** Replaces the `herdr api snapshot` call in tests: returns the parsed snapshot or its panes. */
  snapshot?: () => unknown | Promise<unknown>;
}
export declare function readHostQuota(options?: ReadHostQuotaOptions): Promise<HostQuota>;
export declare function redactQuota(text: string, quota: HostQuota | null | undefined): string;
