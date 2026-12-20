import type { DatabaseSync } from "node:sqlite";
import type { Actor } from "./team.mjs";
import type { TeamsConfig } from "./teams-config.mjs";

export declare const TEAM_COMMANDS: Set<string>;
export declare const TEAM_USAGE: string;
export declare function teamStart(actor: Actor, config: TeamsConfig, declared?: { scope?: string[]; contracts?: string[]; inputs?: string[]; task?: string; after?: string[]; test?: string }):
  { lead: Actor; config: TeamsConfig; scope: string[]; contracts: string[]; task?: string; after?: string[]; test?: string } | null;
export declare function isTeamVerdict(db: DatabaseSync, actor: Actor, config: TeamsConfig, positionals: string[]): boolean;
export declare function teamCommand(command: string, positionals: string[], options: Record<string, any>, ctx: {
  db: DatabaseSync; state: string; actor: Actor; control?: any; now?: number; waitMs?: number; pollMs?: number;
  clock?: () => number; sleep?: (ms: number) => Promise<void>;
  /** `herd`: typed with /herd in an agent pane (only reads run); `herdview`: the owner's confirmation came from herdview. */
  via?: "herd" | "herdview" | "cli" }): Promise<Record<string, any>>;
type TeamCtx = Parameters<typeof teamCommand>[3];
export declare function confirmApproval(id: string, how: { via?: "cli" | "herdview" | "code"; approve?: boolean }, ctx: TeamCtx): Promise<Record<string, any>>;
export declare function confirmByCode(code: string, ctx: TeamCtx): Promise<Record<string, any>>;
/** `approvals --json` (herdview reads it): never carries a code. */
export interface ApprovalsView { version: 1; approvals: import("./tables.mjs").ApprovalView[] }
export declare function agentPane(actor: Actor): boolean;
export declare function recallRefusal(db: DatabaseSync, actor: Actor, ref: string): string | null;
