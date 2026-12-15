import type { DatabaseSync } from "node:sqlite";
import type { Actor } from "./team.mjs";
import type { TeamsConfig } from "./teams-config.mjs";

export declare const TEAM_COMMANDS: Set<string>;
export declare const TEAM_USAGE: string;
export declare function teamStart(actor: Actor, config: TeamsConfig, declared?: { scope?: string[]; contracts?: string[]; task?: string; after?: string[]; test?: string }):
  { lead: Actor; config: TeamsConfig; scope: string[]; contracts: string[]; task?: string; after?: string[]; test?: string } | null;
export declare function isTeamVerdict(db: DatabaseSync, actor: Actor, config: TeamsConfig, positionals: string[]): boolean;
export declare function teamCommand(command: string, positionals: string[], options: Record<string, any>, ctx: {
  db: DatabaseSync; state: string; actor: Actor; control?: any; now?: number; waitMs?: number; pollMs?: number;
  clock?: () => number; sleep?: (ms: number) => Promise<void> }): Promise<Record<string, any>>;
export declare function agentPane(actor: Actor): boolean;
export declare function recallRefusal(db: DatabaseSync, actor: Actor, ref: string): string | null;
