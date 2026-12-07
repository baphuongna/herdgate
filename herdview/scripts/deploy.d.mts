// Types for scripts/deploy.mjs (the `npm run deploy` command), for the tests.

export const MAX_WINDOW_MS: number;
export const DEFAULT_SHARE: string;
export const HERDVIEW: string;
export interface Window { ms: number; text: string }
/** `2h`, `90m`, `45s`: the length of a window, as `date -d` will read it back. */
export function parseWindow(text: string): Window;
/** A built directory takes the place of the old one in two renames; a failed second one rolls back. */
export function swapDist(dist: string, staging: string): void;
type DeployWindow = Window | { ms: null; text: "resident" };
/** The sha a share is pinned to, or null when it has no `pinned` file (a bounded window has none). */
export function readPin(share: string): string | null;
export function plan(options: DeployOptions): { window: DeployWindow; steps: string[]; cwd: string; sha?: string; previousPin: string | null; pinMoved: [string, string] | null; unitText: string | null };
export interface DeployOptions {
  expiry?: string;
  resident?: boolean;
  checkout?: string;
  sha?: string;
  unitDir?: string;
  share?: string;
  dist?: string;
  origin?: string;
  cwd?: string;
  verify?: boolean;
  dryRun?: boolean;
  log?: (line: string) => void;
  /** The tree a pinned checkout must not live under (default `/tmp`); tests move it so the suite passes from any checkout location. */
  tmpRoot?: string;
  /** The process runner; the default spawns and inherits stdio. */
  run?: (command: string, args: string[], options: { cwd: string; env?: NodeJS.ProcessEnv; allowExitCodes?: number[] }) => { status: number | null } | void;
}
export function deploy(options: DeployOptions): Promise<{ ok: boolean; window: DeployWindow; dist: string; share: string; origin: string } | { dryRun: true; window: DeployWindow; steps: string[] }>;
