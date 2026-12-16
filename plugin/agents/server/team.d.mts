import type { DatabaseSync } from "node:sqlite";
import type { Caller, Lent } from "./identity.mjs";
import type { TeamMember } from "./tables.mjs";

export type Actor =
  | { kind: "owner"; id: "owner"; delegate?: Lent }
  | ({ kind: "lead" | "peer"; id: string; supervisorGone?: string; delegate?: Lent } & TeamMember)
  | ({ kind: "supervisor"; id: string; teams: string[]; delegate?: Lent } & TeamMember)
  | { kind: "legacy"; id: string; legacyLead: boolean; delegate?: Lent }
  | { kind: "unknown"; reason: string; id?: undefined; delegate?: Lent }
  | { kind: "refused"; reason: string; id?: undefined; delegate?: Lent }
  | { kind: "system"; id: "system"; delegate?: Lent };
export declare const COMMAND_CLASS: Record<string, "read" | "mutate" | "create" | "privileged" | "confirm">;
export declare function actorOf(db: DatabaseSync, caller: Caller): Actor;
export declare function agentPane(actor: Actor): boolean;
export declare function canRead(db: DatabaseSync, actor: Actor, member: string): boolean;
export declare function authorize(actor: Actor, command: string): { decision: "ok" | "confirm" | "refuse"; reason?: string };
export declare function canCreatePeer(actor: Actor): { ok: boolean; reason?: string };
export declare function canSend(from: Actor, to: TeamMember | "owner" | null | undefined, kind: string, options?: { ownerOf?: (member: string) => string | null | undefined }): { ok: boolean; reason?: string };
export declare function resolveTarget(db: DatabaseSync, actor: Actor, ref: string): TeamMember | "owner" | null | undefined;
export declare function levelAbove(db: DatabaseSync, memberId: string): string | null;
export declare function scopesIntersect(a?: string[], b?: string[]): boolean;
export declare function pathMatches(glob: string, path: string): boolean;
/** Step 5: false only for a Supervisor that is not active (its Leads then answer to the owner). */
export declare function supervisorLive(db: DatabaseSync, id: string): boolean;
/** The teams of the Leads a Supervisor owns. */
export declare function supervisedTeams(db: DatabaseSync, supervisor: string): string[];
