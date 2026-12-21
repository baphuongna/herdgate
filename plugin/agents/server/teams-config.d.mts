import type { DatabaseSync } from "node:sqlite";

export interface TeamsConfig {
  enabled: boolean; approvals: "owner" | "auto"; live_checkouts: string[] | Record<string, { policy?: "notify" | "ff-if-clean" }>; critical_paths: string[]; test_commands: Record<string, string>;
  guard: { max_hop: number; max_queued: number; rate_per_min: number; unproven_minutes: number; answer_minutes: number; pingpong_max: number; aging_minutes: number; unlabeled_max: number; gate_fails_max: number; blocked_minutes: number; pending_main_minutes?: number; wake_minutes: number; watch_minutes: number };
  quotas: { peers_per_lead: number; machine_panes: number; supervisor_leads: number };
  memory: { note_max: number; lesson_max: number };
  gc: { snapshot_days: number; files_days: number; cache_gb: number; snapshot_min: number; auto: boolean };
  /** Who runs on what: `allowed` bounds a Supervisor's or a Lead's --model (empty: any); `max_thinking` caps their --thinking; each role's default per kind. */
  models: { allowed: string[]; max_thinking: string; supervisor: Record<string, { model?: string; thinking?: string }>; lead: Record<string, { model?: string; thinking?: string }>; peer: Record<string, { model?: string; thinking?: string }> };
  /** The agent kinds herdgate agents may launch as team members (ticket 08 C). */
  kinds: string[];
}
export declare const TEAMS_FILE: string;
export declare const OWNER: "owner";
export declare const SYSTEM: "system";
export declare const DEFAULTS: Readonly<TeamsConfig>;
export declare const AGENT_KINDS: string[];
export declare const THINKING: string[];
export declare const MODEL_ROLES: string[];
export declare const MODEL_KINDS: string[];
/** Whether `model` can run on `kind`: Claude takes a Claude model only (bare, or anthropic/<name>); Pi takes provider/model. */
export declare function modelFitsKind(model: string | null | undefined, kind: string): boolean;
/**
 * The model and thinking a team member of `role` and `kind` launches with: what `chooser` typed, else the role's
 * default in teams.json, else nothing. A choice by a Supervisor or a Lead is held to models.allowed and
 * models.max_thinking; the owner's choice is held only to fit the kind.
 */
export declare function pickModel(config: TeamsConfig | null | undefined, choice: { role: "supervisor" | "lead" | "peer"; kind?: string; model?: string | null; thinking?: string | null; chooser?: string }): { model: string | null; thinking: string | null; source: string | null };
export declare const CHECKOUT_POLICIES: string[];
export declare function checkoutPolicy(config: TeamsConfig, path: string): "notify" | "ff-if-clean";
export declare function validate(value: unknown): TeamsConfig;
export declare function configText(config: TeamsConfig): string;
export declare function loadTeams(db: DatabaseSync, state: string, options?: { now?: number }): { config: TeamsConfig; source: "default" | "approved" | "kept"; path: string; tampered?: { epoch: string; approved: boolean } };
export declare function alertOwner(db: DatabaseSync, alert: { subject: string; epoch: string; reason: string; detail?: string; now?: number }): boolean;
export declare function newMessageId(): string;
export declare function saveTeams(db: DatabaseSync, state: string, config: unknown, options?: { by?: string; now?: number }): TeamsConfig;
export declare function getKey(config: unknown, key?: string): any;
export declare function setKey(config: unknown, key: string, raw: string): TeamsConfig;
