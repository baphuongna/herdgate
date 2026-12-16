import type { DatabaseSync } from "node:sqlite";
import type { MemberProcess } from "./tables.mjs";

export interface ProcStat { pid: number; ppid: number; start: string; comm: string }
/** A grant in force for the calling process: the owner lent it approve/reject until `until`. */
export interface Lent { grant: number; pid: number; until: number }
export type Caller =
  | { kind: "member"; member: string; role: string; via: "pid" | "shell"; legacyLead: boolean; chain: number[]; delegate?: Lent }
  | { kind: "owner"; chain: number[]; delegate?: Lent }
  | { kind: "refused"; reason: "member_mismatch" | "token_mismatch" | "unproven_claim"; claimed?: string | null; member?: string; chain: number[]; delegate?: Lent }
  | { kind: "unknown"; reason: "unrecorded_agent" | "ancestry_unreadable"; agentPid?: number; comm?: string; chain: number[]; delegate?: Lent };

export declare const AGENT_COMMANDS: Set<string>;
export declare function procStat(pid: number, root?: string): ProcStat | null;
export declare function tokenHash(token: string): string;
export declare function issueToken(): { token: string; hash: string };
export declare function resolveCaller(input: { pid: number; readStat?: (pid: number) => ProcStat | null;
  members?: Partial<MemberProcess>[]; env?: Record<string, string | undefined>; delegates?: { id: number; pid: number; startTime: string; until: number }[] }): Caller;
export declare function legacyLeadId(sessionId: string): string;
export declare function callerOf(db: DatabaseSync, options?: { pid?: number; env?: Record<string, string | undefined>; readStat?: (pid: number) => ProcStat | null }): Caller;
export declare function recordLaunchProcess(herdr: { json(args: string[], timeout?: number): Promise<any> }, db: DatabaseSync,
  member: { id: string; role?: string; terminalId?: string }, paneId: string, kind: string, options?: { readStat?: (pid: number) => ProcStat | null }): Promise<Partial<MemberProcess> | null>;
export declare function recordPiSelf(db: DatabaseSync, session: { id: string; path?: string }, terminal: string | null,
  options?: { pid?: number; shellPid?: number; readStat?: (pid: number) => ProcStat | null }): string;
