import type { DatabaseSync } from "node:sqlite";

export interface HandoffConfig { at: number; grace: number; fillMs: number; nextStepsMax: number; proofMs: number; attempts: number; lockMs: number; decisions: number }
export declare const HANDOFF: Readonly<HandoffConfig>;
export declare const OPEN_STATES: string[];
export declare const PACKAGE_KEYS: string[];
export declare function handoffLock(member: string): string;
export interface ContextUseLike { used: number; window: number | null; model?: string | null; estimated?: boolean }
export interface Handoff {
  id: string; member: string; generation: number; state: "waiting" | "filling" | "launching" | "proving" | "done" | "paused";
  trigger: { used: number | null; window: number | null; ratio: number | null } | null;
  startedAt: number; updatedAt: number; interruptedAt: number | null; fillAskedAt: number | null; nextSteps: string | null; filledAt: number | null;
  packagePath: string | null; packageHash: string | null; launchedAt: number | null; promptAt: number | null; attempts: number; provenAt: number | null; note: string | null;
}
export declare function handsOff(member: { role: string } | null | undefined, worker: { keepRequested?: boolean } | null | undefined): boolean;
export declare function contextRatio(use: ContextUseLike | null | undefined): number | null;
export declare function blockingAsk(db: DatabaseSync, member: string, now?: number): string | null;
export declare function handoffDecision(input: { use: ContextUseLike | null | undefined; busy?: boolean; blocking?: boolean; config?: HandoffConfig }): "none" | "start" | "wait" | "interrupt";
export declare function openHandoff(db: DatabaseSync, member: string): Handoff | null;
export declare function getHandoff(db: DatabaseSync, id: string): Handoff | null;
export declare function handoffsOf(db: DatabaseSync, member: string): Handoff[];
export declare function generationOf(db: DatabaseSync, member: string): number;
export declare function beginHandoff(db: DatabaseSync, input: { member: string; use?: ContextUseLike | null; now?: number; config?: HandoffConfig }): Handoff | null;
export declare function renewHandoffLock(db: DatabaseSync, handoff: Handoff, options?: { now?: number; config?: HandoffConfig }): boolean;
export declare function setHandoff(db: DatabaseSync, id: string, fields: Record<string, unknown> & { from?: string | string[] | null; state?: string | null; now?: number }): boolean;
export declare function fillNextSteps(db: DatabaseSync, input: { member: string; text: string; now?: number; config?: HandoffConfig }): Handoff;
export declare function inFlight(db: DatabaseSync, member: string): any[];
export interface PackageItem { key: string; label: string[]; text: string }
export declare function buildPackage(db: DatabaseSync, input: { member: string; generation: number; git?: { path: string; head: string | null; branch?: string | null; status?: string }[]; snapshots?: { seq?: number; commit?: string; reason?: string | null }[]; nextSteps?: string | null; now?: number }): { items: PackageItem[]; text: string; hash: string };
export declare function savePackage(state: string, member: string, generation: number, pack: { text: string }): string;
export declare function proofPrompt(handoff: { generation: number; packageHash: string; packagePath: string }, name: string): string;
export interface Generation { member: string; generation: number; kind: string; session: string | null; transcript: string | null; packageHash: string | null; startedAt: number; endedAt: number | null }
export declare function recordGeneration(db: DatabaseSync, input: { member: string; generation: number; kind: string; session?: string | null; transcript?: string | null; packageHash?: string | null; now?: number }): void;
export declare function generationsOf(db: DatabaseSync, member: string): Generation[];
export declare function generationRow(db: DatabaseSync, member: string, generation: number): Generation | null;
export declare function migrateHandoff(db: DatabaseSync, handoff: Handoff, options: { now?: number; session?: string | null; transcript?: string | null; kind?: string; beforeCommit?: (() => void) | null }): { carried: number; questions: number; asks: number; generation: number };
export declare function proofTimedOut(db: DatabaseSync, handoff: Handoff, options?: { now?: number; config?: HandoffConfig }): "wait" | "retry" | "paused" | "moved";
export declare function handoffHeld(db: DatabaseSync, member: string, now?: number): boolean;
export declare const PI_DEFAULT_WINDOW: number;
export declare function piContextUse(path: string | null, options?: { modelsStore?: string | null }): { used: number; window: number; model: string | null; estimated: boolean } | null;
