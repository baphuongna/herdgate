// Types for scripts/verify.mjs (the `npm run verify` runner), for the tests and for anything
// that imports the selection and report rules. Shapes mirror test/ui/manifest.json v1.

export type Build = string;
export type JobStatus = "skipped" | "queued" | "pass" | "fail" | "timeout" | "refused";

export interface Suite {
  name: string;
  /** The driver the suite file is named after: `<name>-firefox.mjs`, or `<name>-chrome.mjs` (test/ui/chrome.mjs). */
  browser?: "firefox" | "chrome";
  /** The build the suite is served from; `preview` for the catalog lane. */
  serves?: string;
  /** Build lanes the suite can run on; the first is the default. */
  builds?: string[];
  /** Additional named builds required alongside the suite's lane (e.g. `v1` for `workbench-frame`). */
  extraBuilds?: string[];
  /** `real` suites need the disposable Herdr fixture and `--real`. */
  fixture?: string;
  /** Device preset names (test/ui/presets.ts) the suite proves. */
  devices?: string[];
  proves?: string;
  inputs?: string[];
  argv?: string[];
  timeoutSec?: number;
  exclusive?: boolean;
  quirk?: { rerunOn?: string; note?: string };
  knownFail?: { reason: string; until?: string };
}

export interface Manifest {
  v: number;
  suites: Suite[];
  builds: Record<string, { cwd?: string; command: string[]; env?: Record<string, string> }>;
  inputs: Record<string, string[]>;
  preview?: { build: string; command: string[]; args?: string[] };
  defaults?: { concurrency?: number };
}

/** The machine-readable reason a job was skipped; `reason` stays the human sentence. */
export type SkipKind = "selected" | "builds" | "known_fail" | "real_fixture" | "changed";

export interface Job {
  suite: string;
  build: Build | null;
  status: JobStatus;
  reason?: string;
  skipKind?: SkipKind;
  proves?: string | null;
  argv?: string[] | null;
  timeoutSec?: number;
  exclusive?: boolean;
  exit?: number | null;
  durationMs?: number;
  /** Path under the report directory. */
  log?: string | null;
  rerun?: boolean;
}

export interface BuildResult {
  build: string;
  command: string;
  exit: number;
  durationMs: number;
}

export interface Report {
  v: 1;
  startedAt: number;
  finishedAt?: number;
  at?: string | null;
  head?: string | null;
  dirty?: boolean;
  /** The tree root the run measured (`git rev-parse --show-toplevel` at its cwd); null when Git could not say. */
  worktree?: string | null;
  /** The Node that ran the suites and its platform. */
  runner?: { node: string; platform: string };
  changed?: string[] | null;
  builds: BuildResult[];
  jobs: Job[];
  /** Queue order of the run jobs: parallel work first, exclusive suites alone after it. */
  order?: string[];
  preview?: { url: string; port: number };
  exit: number;
  error?: string;
  dryRun?: boolean;
  hash?: string;
  summary?: Record<string, number>;
  fixture?: { scratch: string; baselineTabs: number; pids?: number[]; stopped?: boolean };
}

export interface Fixture {
  scratch: string;
  herdrSocket: string;
  /** Tabs the session opened with (Herdr 0.9.5: none); every tab beyond them is a suite's leftover. */
  baseline: number;
  /** Direct fixture children and scratch-owned PIDs signalled during teardown. */
  pids: number[];
  /** Stops those processes and removes the directory; rejects when anything of the fixture is left. */
  stop(): Promise<void>;
}

export interface SelectOptions {
  changed?: string[] | null;
  only?: string[] | null;
  builds?: string[] | null;
  real?: boolean;
  includeKnownFail?: boolean;
  now?: number;
}

export interface VerifyOptions {
  manifest?: Manifest;
  /** Repository root; defaults to the one this script is in. */
  root?: string;
  out: string;
  changed?: string[] | string | null;
  at?: string | null;
  only?: string[] | null;
  builds?: string[] | null;
  real?: boolean;
  concurrency?: number;
  includeKnownFail?: boolean;
  dryRun?: boolean;
  env?: NodeJS.ProcessEnv;
  log?: (line: string) => void;
}

export const MANIFEST: string;
/** Path of a suite's file, relative to the repository root. */
export function SUITE_FILE(name: string): string;
export function globToRegExp(glob: string): RegExp;
export function loadManifest(path?: string): Manifest;
/** Input patterns of a suite: named sets (`@default`), explicit globs, its own file and the helper. */
export function inputsOf(manifest: Manifest, suite: Suite): RegExp[];
/** `run` jobs for each suite on each requested lane, or why it is skipped. */
export function select(manifest: Manifest, options?: SelectOptions): Job[];
/** Queue order: parallel work first, exclusive suites alone after it. */
export function plan<T extends { suite: string; build: string | null; status: string; exclusive?: boolean }>(jobs: T[], concurrency: number): { concurrency: number; order: string[] };
/** Tabs a real suite left in the fixture: the first `baseline` (measured when the fixture came up) are the fixture's own. */
export function leftoverTabs<T>(baseline: number, tabs: T[] | null | undefined): T[];
/** Polls `fn` (sync or async; a throw or a rejection is "not yet") until it returns a truthy value. */
export function waitFor<T>(fn: () => T | PromiseLike<T>, options?: { timeoutMs?: number; every?: number }): Promise<T>;
/** The disposable Herdr session + hc core the real suites run against; whatever fails, it is removed with its processes. */
export function resolveFixtureBin(name: string, env?: NodeJS.ProcessEnv, cwd?: string): string;
export function resolvePiTui(env?: NodeJS.ProcessEnv): string;
export function fixtureUp(options?: { herdr?: string; hc?: string; env?: NodeJS.ProcessEnv; readyTimeoutMs?: number }): Promise<Fixture>;
/** A known quirk is rerun once; the rerun is the answer, and the report says so. */
export function rerunOn(suite: Partial<Suite> | null | undefined, output: string | null | undefined): boolean;
/** Why a job failed: the log's first `not ok …` or `✖`/`×` line (cut at 240 characters), else `exit <code>`. */
export function failureReason(output: string | null | undefined, exit: number | null | undefined): string;
export function reportHash(bytes: string | Buffer): string;
export function renderReport(report: Report): string;
/** A build tool as the app sees it: the app's own node_modules, the repository's, then PATH. */
export function toolFor(root: string, name: string, pkgDir?: string): string;
/** The one pass; the report is written at the end whatever happened. */
export function verify(options: VerifyOptions): Promise<Report>;
/** Summary, exit rule and the saved report.json / report.md / report.hash under `out`. */
export function finish<T extends Report>(report: T, out: string): T & { summary: Record<string, number>; hash: string };
