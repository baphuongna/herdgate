// Shared pieces of the herdgate plugin: config, state, the Herdr CLI lane.
import type { ExecFileOptions } from "node:child_process";

export type Env = Record<string, string | undefined>;
/** A bridge can start the server: its panes need the user's environment, not the publisher's context. */
export declare function herdrChildEnv(env?: Env, extra?: Env): Env;
/** The Herdr CLI, hidden on Windows, run with the user's environment: without the scrub HERDGATE_PUBLISHER_CHILD reached every shell. */
export declare function runHerdr(bin: string, args: string[], options?: ExecFileOptions): Promise<{ stdout: string; stderr: string }>;
/** A hard upper bound for one awaited step in a publish chain: a hung attempt is abandoned (the error's `kind` is `timeout_guard`). */
export declare function withTimeout<T>(promise: Promise<T>, ms: number, label?: string): Promise<T>;
/** The version the hello advertises: the shipped package's own, or "unknown". */
export declare function pkgVersion(): string;
export interface PluginDirs { pluginId: string; configDir: string; stateDir: string; herdrBin: string; configPath: string; statePath: string }
export declare function dirs(env?: Env): PluginDirs;
/** `key=value` lines; credentials live here, mode 0600, never in the plugin root. */
export declare function readConfig(path: string | undefined | null): Record<string, string>;
export declare function writeConfig(path: string | undefined | null, cfg: Record<string, string>): void;
export declare function readState(path: string | undefined | null): Record<string, any>;
export declare function writeState(path: string | undefined | null, state: unknown): void;
/** `herdr api snapshot`'s snapshot. */
export declare function herdrSnapshot(bin: string, timeoutMs?: number): Promise<Record<string, any>>;
export interface PaneRow { id: string; workspace: string; agent: string | null; status: string; cwd: string; title: string }
/** Live panes — the PWA's terminal picker: one row per pane. */
export declare function herdrPanes(bin: string, timeoutMs?: number): Promise<PaneRow[]>;
/** One pane's screen as ANSI text: an agent pane through `agent read`, a plain terminal pane through `pane read`. */
export declare function herdrRead(bin: string, target: string | number, lines?: number, timeoutMs?: number): Promise<string>;
/** The publisher's adaptive tick in milliseconds: fast while agents work or the snapshot just changed, relaxing ×1.5 per quiet tick. Pure. */
export declare function nextPublishDelay(options?: { baseMs?: number; minMs?: number; maxMs?: number; busy?: boolean; quietStreak?: number; changed?: boolean }): number;
export interface PublishSummary { herdr: string; workspaces: number; agents: number; working: number; blocked: number; labels: string[] }
export declare function summarize(snap: unknown): PublishSummary;
