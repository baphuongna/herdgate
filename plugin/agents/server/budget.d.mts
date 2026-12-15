import type { DatabaseSync } from "node:sqlite";
import type { Charter } from "./tables.mjs";

export declare function piTokensSpent(path: string | null): number | null;
export declare function claudeTokensSpent(path: string | null): number | null;
export declare function recordUsage(db: DatabaseSync, member: string, usage: { tokens: number; estimated?: boolean; source?: string | null; now?: number }): number | null;
export declare function usageOf(db: DatabaseSync, member: string): { tokens: number; estimated: boolean };
export declare function budgetTokens(budget: unknown): number | null;
export interface TeamUsage { used: number; estimated: boolean; limit: number | null; over: boolean }
export declare function teamUsage(db: DatabaseSync, team: string, charter?: Charter | null): TeamUsage;
export declare function checkBudgets(db: DatabaseSync, options?: { now?: number }): string[];
