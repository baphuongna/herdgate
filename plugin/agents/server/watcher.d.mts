import type { DatabaseSync } from "node:sqlite";
import type { spawn as spawnProcess } from "node:child_process";
import type { TeamsConfig } from "./teams-config.mjs";

export declare const WATCHER_LOCK: string;
export declare function watchOnce(db: DatabaseSync, options?: { config?: TeamsConfig; now?: number; gc?: ((db: DatabaseSync, options: { now: number }) => Promise<{ items: { action: string }[] }>) | null }): Promise<{
  approvals: string[]; timers: unknown; pendingMain: unknown; locks: number; budgets: string[]; due: string[]; gc?: number | null }>;
export declare function watcherEnv(env?: Record<string, string | undefined>): Record<string, string>;
export declare function ensureWatcher(db: DatabaseSync, file: string, options?: { spawn?: typeof spawnProcess; env?: Record<string, string | undefined>; execPath?: string; now?: number }): { unref?: () => void } | null;
export declare function watch(file: string, options?: { state?: string; holder?: string; kick?: (() => Promise<unknown>) | null; sleep?: (ms: number) => Promise<unknown>; rounds?: number;
  open?: ((file: string) => { db: DatabaseSync; close(): void }) | null; registered?: (() => Promise<string | null>) | null; gc?: ((db: DatabaseSync, state: string, options: { now: number }) => Promise<{ items: { action: string }[] }>) | null }): Promise<{ ran: number; stopped: string; root?: string }>;
