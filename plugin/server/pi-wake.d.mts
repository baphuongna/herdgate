// Waking a parent Pi when its child settles or dies: the wake frame, the quiet delivery to the parent's pane, the death watch.
import type { SpawnRecord } from "./spawn-registry.d.mts";
import type { JournalEntry } from "./pi-receipts.d.mts";

export interface WakePane { pane_id?: string; agent_session?: { value?: string }; [key: string]: unknown }
/** How a wake reaches Herdr and reads its panes; each is optional where its caller may have none (the tests provide stand-ins). */
export interface WakeHooks {
  /** `herdr <args>`: its JSON answer. */
  run?: (...args: string[]) => unknown;
  listPanes?: () => readonly WakePane[] | null;
  agentState?: (paneId: string) => any;
  agentProbe?: (paneId: string) => any;
  log?: (line: string) => void;
  retryDelayMs?: () => Promise<void>;
  settleDelayMs?: () => Promise<void>;
  maxWaitMs?: number;
}
/** The receipt statuses that end a request for good. */
export declare const SETTLED: ReadonlySet<string>;
/** Appended to every wake frame: what the parent is to do in this turn. */
export declare const SETTLE_DIRECTIVE: string;
/** Every spawn record of every scope under the spawn base; a base that cannot be read is empty. */
export declare function readAllSpawns(base: string): SpawnRecord[];
/** The record of the session that declared `childSessionId` its child (a real parent before a self record), or null. */
export declare function parentOf(spawns: readonly Record<string, any>[], childSessionId: string): Record<string, any> | null;
/** The pane whose agent session transcript is `sessionId`'s, or null. */
export declare function paneForSession(panes: readonly WakePane[] | null | undefined, sessionId: string): string | null;
/** `[herdgate-wake child=… id=… status=…]` and then the settle directive, at most 480 characters. */
export declare function wakeFrame(entry: JournalEntry, spawn: { name?: string } & Record<string, any>): string;
/** Sends one line to the spawn's parent pane: waits for the parent's turn, retries while it is not ready, never throws. */
export declare function deliverToParent(options: WakeHooks & { spawn: Record<string, any>; line: string; label: string; onDelivered?: (paneId: string) => void; generation?: unknown }): void;
/** A journal handler: on the final settle of a spawned child, wakes its parent. */
export declare function wakeParentOnSettle(options: WakeHooks & { spawnBase: string }): (entry: JournalEntry | null | undefined) => void;
/** The banner for a child lost with its pane, in the wake-skill format the parent's protocol recognises. */
export declare function deathFrame(spawn: { name?: string } | null | undefined): string;
/** A handler: on a child lost with its pane before any final settle, wakes its parent. */
export declare function wakeParentOnDeath(options: WakeHooks): (spawn: Record<string, any> | null | undefined) => void;
/** Writes the bytes, then reads them back; false when the file on disk is not what was written. */
export declare function writeFileVerified(file: string, bytes: Uint8Array | string, options?: { log?: (line: string) => void; readback?: ((file: string) => Buffer | null) | null }): boolean;
/** Applies `patch` to one spawn record; the record as written, or null when there is none. */
export declare function patchSpawn(base: string, id: string, patch: Record<string, unknown>): SpawnRecord | null;
/** The spawned children whose pane is gone and that never settled. */
export declare function scanSpawnDeaths(options: { spawnBase: string; listPanes: () => readonly WakePane[] | null }): SpawnRecord[];
/** The publisher's death watch: every `intervalMs`, marks each lost child dead once and wakes its parent; answers the stop function. */
export declare function watchSpawnDeaths(options: WakeHooks & { spawnBase: string; intervalMs?: number; maxWatchMs?: number }): () => void;
/** `herdr <args>` through HERDR_BIN_PATH with the user's environment: its JSON answer, or `{ raw }` when it printed none. */
export declare function herdrRunner(): (...args: string[]) => any;
