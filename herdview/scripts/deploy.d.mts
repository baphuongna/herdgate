// Types for scripts/deploy.mjs (the `npm run deploy` command), for the tests.

export const MAX_WINDOW_MS: number;
export const DEFAULT_SHARE: string;
export const HERDVIEW: string;
export interface Window { ms: number; text: string }
/** `2h`, `90m`, `45s`: the length of a window, as `date -d` will read it back. */
export function parseWindow(text: string): Window;
/** A built directory takes the place of the old one in two renames; a failed second one rolls back. */
export function swapDist(dist: string, staging: string): void;
export function plan(options: DeployOptions): { window: Window; steps: string[] };
export interface DeployOptions {
  expiry: string;
  share?: string;
  dist?: string;
  origin?: string;
  cwd?: string;
  verify?: boolean;
  dryRun?: boolean;
  log?: (line: string) => void;
  /** The process runner; the default spawns and inherits stdio. */
  run?: (command: string, args: string[], options: { cwd: string; env?: NodeJS.ProcessEnv }) => void;
}
export function deploy(options: DeployOptions): Promise<{ ok: boolean; window: Window; dist: string; share: string; origin: string } | { dryRun: true; window: Window; steps: string[] }>;
