export const UNIT: string;
export const DEFAULT_PORT: number;
export const STAGED: readonly string[];
export interface DeployOptions {
  expiry?: string;
  resident?: boolean;
  share?: string;
  app?: string;
  cwd?: string;
  checkout?: string;
  sha?: string;
  port?: number | string;
  unitDir?: string;
  dryRun?: boolean;
  tmpRoot?: string;
  log?: (line: string) => void;
  run?: (command: string, args: string[], options?: { cwd?: string }) => { status: number | null };
  probeIt?: (options: { port: number; app: string }) => Promise<{ ok: true; id: string }>;
}
export function parseWindow(text: string): { ms: number; text: string };
export function parsePort(text: number | string): number;
export function readPin(share: string): string | null;
export function swapDir(target: string, staging: string): void;
export function stageBuild(source: string, staging: string): void;
export function plan(options: DeployOptions): { window: { ms: number | null; text: string }; cwd: string; sha: string | undefined; port: number; steps: string[] };
export function deploy(options: DeployOptions): Promise<{ dryRun?: true; ok?: true; window: { ms: number | null; text: string }; steps?: string[]; port?: number; app?: string; share?: string }>;
export function probe(options: { port: number; app: string; fetchImpl?: typeof fetch; wait?: (ms: number) => Promise<void>; attempts?: number }): Promise<{ ok: true; id: string }>;
