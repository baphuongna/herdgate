import type { DatabaseSync } from "node:sqlite";
import type { Caller } from "./identity.mjs";
import type { TeamMember } from "./tables.mjs";

export type Actor =
  | { kind: "owner"; id: "owner" }
  | ({ kind: "lead" | "peer"; id: string } & TeamMember)
  | { kind: "legacy"; id: string; legacyLead: boolean }
  | { kind: "unknown"; reason: string; id?: undefined }
  | { kind: "refused"; reason: string; id?: undefined }
  | { kind: "system"; id: "system" };
export declare const COMMAND_CLASS: Record<string, "read" | "mutate" | "create" | "privileged" | "confirm">;
export declare function actorOf(db: DatabaseSync, caller: Caller): Actor;
export declare function agentPane(actor: Actor): boolean;
export declare function canRead(db: DatabaseSync, actor: Actor, member: string): boolean;
export declare function authorize(actor: Actor, command: string): { decision: "ok" | "confirm" | "refuse"; reason?: string };
export declare function canCreatePeer(actor: Actor): { ok: boolean; reason?: string };
export declare function canSend(from: Actor, to: TeamMember | "owner" | null | undefined, kind: string): { ok: boolean; reason?: string };
export declare function resolveTarget(db: DatabaseSync, actor: Actor, ref: string): TeamMember | "owner" | null | undefined;
export declare function levelAbove(db: DatabaseSync, memberId: string): string | null;
export declare function scopesIntersect(a?: string[], b?: string[]): boolean;
export declare function pathMatches(glob: string, path: string): boolean;
