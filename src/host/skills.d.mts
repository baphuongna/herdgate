// Install third-party agent skills through the skills.sh library for the agents found on this machine, and the
// official Claude Code plugin. Never overwrite a skill Herdgate did not install.
import type { SpawnSyncReturns } from "node:child_process";
import type { renameSync, writeFileSync } from "node:fs";

export type Env = Record<string, string | undefined>;
export type Log = (line: string) => void;
/** skills.manifest.json as shipped: the pinned release and the skills taken from it. */
export interface Manifest {
  source: string;
  ref: string;
  version: string;
  skills: string[];
  /** A colliding skill is moved aside under this name (`<name>-local` unless named here). */
  collisionRenames: Record<string, string>;
  claudePlugin: { plugin: string; marketplace: string; marketplaceSource: string };
}
export declare function manifest(): Manifest;
export interface DetectedAgents { pi: boolean; opencode: boolean; claudeCode: boolean }
/** Mirrors the detection of skills.sh 1.10: a configured agent directory, not a binary on PATH. */
export declare function detectAgents(env?: Env, home?: string): DetectedAgents;
/** Content fingerprint of an installed skill folder, to recognise local edits on a later sync. */
export declare function folderDigest(dir: string): string;
/** `name: <from>` in the leading frontmatter block becomes `name: <to>`; nothing else changes. */
export declare function renameFrontmatter(text: string, from: string, to: string): string;
/** skills.sh's lock entry for one skill. */
export interface LockEntry { source?: string; commit?: string; [key: string]: unknown }
/** A skill that sits where one of ours must go and that skills.sh did not track for our source. */
export interface Collision { name: string; from: string; to: string; toName: string; symlink: boolean }
export declare function planCollisions(options: { root: string; names: readonly string[]; lock: Record<string, LockEntry>; source?: string; renames?: Record<string, string> }): Collision[];
/** Moves each colliding skill aside (rewriting the frontmatter of a real folder, never a symlink's target). */
export declare function applyCollisions(plan: readonly Collision[], options?: { rename?: typeof renameSync; write?: typeof writeFileSync; log?: Log }): { name: string; toName: string }[];
/** Herdgate's own record, beside the skills.sh lock. */
export interface SkillState {
  source?: string;
  ref?: string;
  agents?: string[];
  installedAt?: string;
  renames?: Record<string, string>;
  fingerprints?: Record<string, string>;
  claudePlugin?: { id: string; installedAt: string };
}
/** What a sync has to do, decided before any network access: up to date, missing or outdated, locally edited, colliding. */
export interface InstallPlan { done: string[]; stale: string[]; modified: string[]; collisions: Collision[] }
export declare function planInstall(options: { lock: Record<string, LockEntry>; state: SkillState | null; root: string; names?: readonly string[]; source?: string; ref?: string }): InstallPlan;
/** The parts of the skills.sh library (npm `skills`) Herdgate uses. */
export interface SkillsLib {
  resolveSource(source: string, options: { cwd: string; ref: string }): Promise<{ skills: { name: string }[]; dispose(): Promise<void> }>;
  installSkills(source: unknown, options: { cwd: string; scope: string; skills: string[]; agents: string[]; mode: string; [key: string]: unknown }): Promise<{ installed: { skill: string }[]; failed: { message: string }[]; source: { commit?: string } }>;
  removeSkills(names: string[], options: { cwd: string; scope: string }): Promise<{ removed: string[]; notFound: string[]; failed: { message: string }[] }>;
}
export interface InstallResult {
  agents: string[];
  /** The skills written by this call. */
  installed: string[];
  collisions: { name: string; toName: string }[];
  /** Installed copies the user edited since: left alone. */
  modified: string[];
  /** Nothing to do: no source was contacted. */
  upToDate?: true;
  /** The first install on this machine. */
  first?: boolean;
}
/** Installs the manifest's skills for `agents`; throws when the source does not publish one, a skill fails, or the source resolved to another commit. */
export declare function installAgentSkills(options: { agents: string[]; env?: Env; home?: string; lib: SkillsLib; log?: Log }): Promise<InstallResult>;
/** The JSON value on the last JSON line of a command's output (the real claude CLI prints a banner first), or null. */
export declare function parseJsonLine(text: string): unknown;
/** What the module reads of a claude run: its exit status and output. */
export interface ClaudeResult { status: number | null; stdout: string; stderr: string }
/** `claude <args>`: null when the CLI is not installed. */
export declare function runClaude(args: string[]): SpawnSyncReturns<string> | null;
/** commander's own refusal of an option it does not know — the command never ran. */
export declare function rejectsJson(result: ClaudeResult | null | undefined): boolean;
export type ClaudeRun = (args: string[]) => ClaudeResult | null;
export type ClaudePluginResult =
  | { skipped: string }
  | { error: string }
  | { action: "update"; outcome: "unknown" }
  | { action: "update"; outcome: string; version: unknown; previous: unknown }
  | { action: "install" };
/** Installs the official Claude Code plugin when missing, updates it when present. */
export declare function syncClaudePlugin(options?: { run?: ClaudeRun }): ClaudePluginResult;
/** One line for the parent's output; "" when there is nothing worth saying. */
export declare function describeClaudePlugin(result: ClaudePluginResult | null | undefined): string;
export interface SkillsSync { agents: string[]; installed: InstallResult | { error: string } | null; claude: ClaudePluginResult | null }
export type SyncResult = { skipped: string } | SkillsSync;
export declare function syncAgentSkills(options?: { env?: Env; home?: string; lib?: SkillsLib; run?: ClaudeRun; log?: Log }): Promise<SyncResult>;
export interface ClaudePluginStatus { version: unknown; enabled: unknown; installedByHerdgate: boolean }
export type SkillsStatus =
  | { skipped: string }
  | { unreadable: true }
  | { found: DetectedAgents; agents: string[]; plan: InstallPlan; state: SkillState | null; root: string; manifest: Manifest; claude: ClaudePluginStatus | { missing: true } | { error: string } };
export declare function agentSkillsStatus(options?: { env?: Env; home?: string; run?: ClaudeRun }): Promise<SkillsStatus>;
/** Prints the status for the owner and answers it. */
export declare function printAgentSkillsStatus(options?: { env?: Env; home?: string; run?: ClaudeRun; out?: (line: string) => void }): Promise<SkillsStatus>;
/** Removes what Herdgate installed, restores the skills moved aside, uninstalls the plugin it installed; throws when something failed. */
export declare function removeAgentSkills(options?: { env?: Env; home?: string; lib?: SkillsLib; run?: ClaudeRun; log?: Log }): Promise<{ removed: string[]; notFound: string[]; failed: { message: string }[]; restored: string[]; uninstalled: boolean }>;
/** `syncAgentSkills` for a spawn's parent: never throws, and stays out of the way inside a test. */
export declare function trySyncAgentSkills(options?: { env?: Env; home?: string; lib?: SkillsLib; run?: ClaudeRun; log?: Log }): Promise<SyncResult | { error: string }>;
