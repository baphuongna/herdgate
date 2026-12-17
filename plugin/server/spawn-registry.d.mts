export const MAX_SPAWNS: number;
export const COMPACT_AT: number;
export const SPAWN_NAME: RegExp;

export interface SpawnRecord {
  id: string;
  sessionId: string;
  paneId: string;
  name: string;
  parentSessionId?: string;
  cwd?: string;
  ts: number;
  status?: string;
  restoredAt?: number;
  [key: string]: unknown;
}

/** The registry of the workspace scope `cwd` belongs to. */
export function spawnsFileFor(base: string, cwd: string): string;
/** The registry of the calling process's scope. */
export function spawnsFile(base: string): string;
/** The scope's records; a damaged file (unreadable lines) is refused, not read as if it were fine. */
export function readSpawns(file: string): SpawnRecord[];
/** A registry file that could not be read whole: `entries` are the lines that could. */
export class DamagedSpawnsError extends Error {
  file: string;
  bad: number;
  entries: SpawnRecord[];
  constructor(file: string, bad: number, entries: SpawnRecord[]);
}
/** Warn-and-continue read: the named error once, the valid records back. */
export function readSpawnsTolerant(file: string, warn?: (line: string) => void): SpawnRecord[];
export function recordSpawn(base: string, spawn: SpawnRecord): SpawnRecord & { status: string };
export function updateSpawn(base: string, id: string, patch: Partial<SpawnRecord>): SpawnRecord | null;
/** By id, else by name: the live one when `livePaneIds` is given and one is live, else the newest. */
export function findSpawn(base: string, ref: string, livePaneIds?: Iterable<string> | null): SpawnRecord | null;
/** An agent declaring its own parent (no controller pane involved); `invalid_self` when the record is not one. */
export function recordSelf(base: string, self: { sessionId: string; parentSessionId?: string; name: string; id?: string; cwd?: string; [key: string]: unknown }): SpawnRecord & { status: string; self: true };
export function spawnBase(): string;
