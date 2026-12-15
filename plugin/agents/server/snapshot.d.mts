export const SNAP_PREFIX: "refs/herdgate/snap";
export const MAX_SNAP_FILE_BYTES: number;
export interface Skipped { path: string; why: "large" | "secret" | "unreadable" }
export interface Snapshot { seq: number; ref: string; commit: string; at: number; reason: string | null; skipped: Skipped[] }
export interface Taken { seq: number; ref: string; commit: string; tree: string; head: string | null; skipped: Skipped[]; reused: boolean }
export function looksSecret(path: string): boolean;
export function listSnapshots(cwd: string, member: string): Promise<Snapshot[]>;
export function takeSnapshot(cwd: string, member: string, options?: { reason?: string }): Promise<Taken>;
export function restoreSnapshot(cwd: string, member: string, seq: number): Promise<{ seq: number; commit: string; saved: Taken }>;
export declare function destructiveGit(command: unknown): boolean;
