import { HerdrError } from "./herdr.mjs";

export class CoreHerdrError extends HerdrError {
  kind: string | null;
  apiCode: string | null;
  code: string;
  detail?: string;
  constructor(args: string[], info?: { kind?: string | null; apiCode?: string | null; message?: string });
}

export interface CorePaths {
  config: string;
  state: string;
}

export function coreSession(env?: NodeJS.ProcessEnv): string;
export function coreKey(env?: NodeJS.ProcessEnv): string;
export function corePaths(env?: NodeJS.ProcessEnv): CorePaths;
export function isCoreEnv(env?: NodeJS.ProcessEnv): boolean;
export function procStart(pid: number): string | null;
export function writeTerminalSession(state: string, record: { terminal: string; pid: number; start: string | null; session: { kind: "path" | "id"; value: string } }): string;
export function removeTerminalSession(state: string, terminal: string, pid?: number): boolean;
export function readTerminalSession(state: string, terminal: string, roots?: number[]): ({ kind: "path" | "id"; value: string; terminal: string; pid: number }) | null;
export function hcCli(env?: NodeJS.ProcessEnv): {
  text(args: string[], timeout?: number): Promise<string>;
  json(args: string[], timeout?: number): Promise<any>;
  raw(args: string[], timeout?: number): Promise<string>;
  bins: string[];
};
export function snapshotFromTerminals(terms: any[], options?: { state?: string; session?: string }): {
  panes: any[];
  agents: any[];
  workspaces: any[];
  focused_pane_id: null;
  session: string;
};
export function coreHerdr(env?: NodeJS.ProcessEnv, options?: { dirs?: CorePaths; session?: string }): any;
export function coreStateExists(env?: NodeJS.ProcessEnv): boolean;

/** What Core reports in `status.app`, as a herdgate kind (`antigravity` → `agy`). */
export declare const coreAppKind: (app: unknown) => string | null;
