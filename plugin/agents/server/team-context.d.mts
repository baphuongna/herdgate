import type { DatabaseSync } from "node:sqlite";
import type { Actor } from "./team.mjs";
export interface TeamContext { db: DatabaseSync; state: string; actor: Actor; control: any; store: any; close(): void }
export declare function openTeamContext(options: { state: string; env?: Record<string, string | undefined>; pid?: number; control?: boolean; readStat?: (pid: number) => any }): Promise<TeamContext>;
export declare const OWNER_COMMANDS: Set<string>;
/** herdview's and the owner's plain-shell entry: approvals [--all] [--json] | approvals code <id> | approve <id> | reject <id> | approver … | team [<name>] [--json]. */
export declare function ownerCommand(command: string, argv: string[], options: { state: string; env?: Record<string, string | undefined>; pid?: number; via?: "herdview" | "cli"; readStat?: (pid: number) => any }): Promise<any>;
