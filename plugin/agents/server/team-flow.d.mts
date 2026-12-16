import type { DatabaseSync } from "node:sqlite";
import type { Task } from "./tables.mjs";
import type { TeamsConfig } from "./teams-config.mjs";

export declare const SYSTEM_ACTOR: { kind: "system"; id: "system" };
export declare function afterMet(db: DatabaseSync, lead: string, after?: string[]): boolean;
export declare function releasable(db: DatabaseSync, lead: string): Task[];
export declare function runGate(db: DatabaseSync, state: string, job: { lead: string; task: string; turn?: string | null }, options?: { now?: () => number; timeout?: number }): Promise<Record<string, any>>;
export declare function mergeTask(db: DatabaseSync, job: { lead: string; task: string; holder: string; override?: string | null }, options?: { now?: () => number; state?: string | null }): Promise<Record<string, any>>;
export declare function integrateWork(db: DatabaseSync, job: { lead: string; holder: string }): Promise<Record<string, any>>;
export declare function waitingOn(db: DatabaseSync, team: string): string[];
export declare function workstreamGate(db: DatabaseSync, state: string, job: { lead: string; evidence?: string[]; target?: string; timeout?: number }): Promise<{ ok: boolean; reasons: string[]; int?: string; main?: string }>;
export declare function mergeMain(db: DatabaseSync, state: string, job: { lead: string; evidence?: string[]; holder: string; target?: string; timeout?: number }, options?: { now?: () => number }): Promise<Record<string, any>>;
export declare function escalateUrgent(db: DatabaseSync, options: { config: TeamsConfig; now?: number }): string[];
export declare function teamGc(db: DatabaseSync, state: string, options?: { dryRun?: boolean; now?: number }): Promise<{ dryRun: boolean; items: Record<string, any>[] }>;
export declare const P0_PATHS: string[];
export declare function isP0(path: string): boolean;
export declare function leadLogPath(state: string, lead: string): string;
export interface MainMove { lead: string; team: string; old: string; new: string; ref: string; kept?: string; outOfOrder?: string[];
  production?: { path: string; policy: string; updated: boolean; why?: string } }
export declare function sweepMainMoves(db: DatabaseSync, state: string, options?: { config?: Record<string, any>; now?: number }): Promise<MainMove[]>;
