import type { DatabaseSync } from "node:sqlite";
import type { Charter } from "./tables.mjs";
import type { TeamsConfig } from "./teams-config.mjs";

export declare const REQUIRED: string[];
export declare const OPTIONAL: string[];
export declare function parseCharter(text: string): { fields: Record<string, any>; body: string };
export declare function validateCharter(fields: Record<string, any>, config: TeamsConfig): Record<string, any>;
export declare function overlapping(db: DatabaseSync, team: string, charter: Record<string, any>): Charter | null;
export declare function createCharter(db: DatabaseSync, input: { team: string; text: string; config: TeamsConfig; by: string; now?: number }): { id: string; created: boolean; reopened?: boolean; charter: Record<string, any> };
export declare function charterText(record: Charter): string;
export declare function scopeWithin(inner: string[], outer: string[]): boolean;
export declare function briefFor(db: DatabaseSync, task: { team: string; task: string; scope: string[]; contracts: string[]; inputs?: string[]; test: string | null; after: string[]; text: string }): string;
