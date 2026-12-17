// Pi usage from the receipts: one rollup of every workspace scope under a journal base.
import type { JournalEntry } from "./pi-receipts.mjs";
/** Requests, outcomes, tokens and cost; `canceled` and `unknown` exist on the grand total only. */
export interface UsageBucket { requests: number; replied: number; failed: number; canceled?: number; unknown?: number; tokens: number; costUsd: number }
export interface UsageRollup {
  generatedAt: number;
  total: UsageBucket;
  /** Daily buckets, newest first, by local date. */
  days: (UsageBucket & { date: string })[];
  /** Per principal (a human pane's requests read as "(human)"), sorted by spend. */
  byPrincipal: (UsageBucket & { principal: string; lastTs: number })[];
}
/** Folds every scope's receipts into one summary; duplicate ids collapse to the newest. Never throws: an unreadable base is the zeroed shape. */
export declare function usageRollup(options?: { base: string; days?: number; now?: number }): UsageRollup;
