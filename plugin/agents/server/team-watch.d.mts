import type { DatabaseSync } from "node:sqlite";
import type { TeamsConfig } from "./teams-config.mjs";

export declare function heldFor(db: DatabaseSync, member: string): number;
/** Whether a member's session still runs, from the observed worker record (Herdr has no "stopped" status). */
export declare function memberLive(worker: { status?: string; kind?: string } | null | undefined, options?: { handoff?: { state: string } | null }): boolean;
export declare function sweepMembers(db: DatabaseSync, options: { live: (member: string) => boolean; now?: number }): { gone: string[]; orphaned: string[]; cancelled: string[]; charters: string[] };
export declare function reattachLead(db: DatabaseSync, move: { from: string; to: string; now?: number }): { peers: string[]; tasks: number; held: number; questions: number };
export declare function pendingRef(team: string): string;
export interface PendingMain { ref: string; commit: string; taken: boolean; stale: boolean; at: number; ageMinutes: number }
export declare function pendingMainOf(repo: string | null, team: string, options?: { target?: string; now?: number }): Promise<PendingMain | null>;
export declare function sweepPendingMain(db: DatabaseSync, options: { config: TeamsConfig; now?: number }): Promise<string[]>;
