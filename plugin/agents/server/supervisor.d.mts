import type { DatabaseSync } from "node:sqlite";
import type { TeamMember, Lesson } from "./tables.mjs";
import type { TeamsConfig } from "./teams-config.mjs";
import type { Actor } from "./team.mjs";

export declare const LEDGER_TOKENS: number;
export declare const PACK_TOKENS: number;
export declare const SUPERVISOR_NAME: RegExp;
export declare function supervisorTeam(name: string): string;
export declare function supervisors(db: DatabaseSync, options?: { live?: boolean }): TeamMember[];
export declare function leadsOf(db: DatabaseSync, supervisor: string, options?: { current?: boolean }): TeamMember[];
export declare function quotaOf(supervisor: TeamMember | null | undefined, config: TeamsConfig | null | undefined): number;
export declare function pendingLeadApprovals(db: DatabaseSync, supervisor: string, name: string, now?: number): { id: string; action: any }[];
export declare function leadGate(db: DatabaseSync, actor: Actor & { id: string }, name: string, options: { config: TeamsConfig; now?: number }):
  { ok: true; relaunch?: boolean; used?: number; quota?: number } | { pend: true; why: string } | { error: string };
export declare function informOwner(db: DatabaseSync, options: { about: string; epoch?: string; body: string; now?: number }): string | null;
export declare function reportLead(db: DatabaseSync, options: { supervisor: string; lead: string; config?: TeamsConfig | null; now?: number }): string | null;
export declare function criticalOf(charter: { critical?: unknown; scope?: string[]; shared?: string[] } | null | undefined, config: { critical_paths?: string[] } | null | undefined): string | null;
export declare function criticalText(text: string, config: TeamsConfig): string | null;
export interface Ledger { text: string; tokens: number; hash: string; leads: string[] }
export declare function ledger(db: DatabaseSync, supervisor: string, options?: { config?: TeamsConfig | null; now?: number }): Ledger;
export declare function digest(db: DatabaseSync, supervisor: string, options?: { config?: TeamsConfig | null; now?: number }): { text: string; ledgerHash: string; at: number };
export declare function supervisorPack(db: DatabaseSync, options: { member: TeamMember | null | undefined; roleCard: string; base?: string | null; repo?: string | null;
  handoff?: { label: string[]; text: string }[] | null; config?: TeamsConfig | null; now?: number }): Promise<{ text: string; hash: string; tokens: number; chars: number; budget: number; sections: unknown[]; quarantined: unknown[] }>;
export declare function mergeLessons(db: DatabaseSync, options: { by: string; teams?: string[] | null; keep?: Lesson | null; drop?: Lesson[]; now?: number }): { id: string; into: string }[];
export declare function approvalsDecided(db: DatabaseSync, options?: { now?: number }): string[];
export declare function supervisorGone(db: DatabaseSync, supervisor: string, options?: { now?: number }): { moved: number; leads: string[] } | null;
export declare function reattachSupervisor(db: DatabaseSync, options: { from: string; to: string; now?: number }): { leads: number };
