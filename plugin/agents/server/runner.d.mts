import type { DatabaseSync } from "node:sqlite";
import type { ChildProcess, spawn as spawnProcess } from "node:child_process";
import type { Event } from "./tables.mjs";

export declare function scrubbedEnv(env?: Record<string, string | undefined>): Record<string, string>;
export declare const RUNNER_LOCK: string;
export declare const MAX_ATTEMPTS: number;
export type Job = (event: Event, ctx: { db: DatabaseSync; state: string | null; holder: string }) => unknown;
export declare const JOBS: Record<string, Job>;
export interface DrainOptions { holder?: string; jobs?: Record<string, Job>; leaseMs?: number; limit?: number; now?: () => number; state?: string | null }
export declare function drain(db: DatabaseSync, options?: DrainOptions): Promise<{ id: number; kind: string; ok: boolean; error?: string }[]>;
export declare function runOnce(db: DatabaseSync, options?: DrainOptions & { lockMs?: number }): Promise<{ ran: boolean; done: { id: number; kind: string; ok: boolean; error?: string }[] }>;
export declare function spawnRunner(file: string, options?: { spawn?: typeof spawnProcess; env?: Record<string, string | undefined>; execPath?: string }): ChildProcess;
/** One `inbox-scan`: Herdr runs the plugin's action, and the controller delivers what is due now. */
export declare function askScan(socket: string, bin: string, options?: { env?: Record<string, string | undefined> }): Promise<unknown>;
export declare function runNow(db: DatabaseSync, event: { kind: string; subject: string; epoch?: string; payload?: unknown },
  options?: { jobs?: Record<string, Job>; state?: string | null; holder?: string; leaseMs?: number; now?: () => number }): Promise<any>;
