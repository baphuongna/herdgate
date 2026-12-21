// Checkpoints of a worker's checkout: ignored build directories cached per branch, uncommitted work saved as a patch
// beside the reports. Nothing here ever commits; `diff` and `log` are read-only views of what is on disk.
export declare const MAX_VIEW_BYTES: 65536;
export interface GitResult { code: number; stdout: string; stderr: string }
/** Git in `cwd`, never a repo redirected by an inherited GIT_* variable. A non-zero exit is an answer, not an exception. */
export declare function git(cwd: string, args: string[], options?: { timeout?: number; maxBuffer?: number }): Promise<GitResult>;
/** Whether Git describes `path` as inside a work tree: true even in a repository without a commit; false wherever Git refuses or does not answer. */
export declare function inWorkTree(path: string): Promise<boolean>;
export interface CheckoutStatus { dirty: boolean; modified: string[]; untracked: string[]; ignored: string[] }
/** The top-level state of a checkout: modified, untracked and ignored names. */
export declare function statusOf(path: string): Promise<CheckoutStatus>;
/** `<state>/wt-cache/<repo-hash>/<branch-hash>/`: the ignored directories of one branch of one repository. */
export declare function trimCache(state: string, options?: { maxBytes?: number; dryRun?: boolean }): { path: string; bytes: number; action: string; why: string }[];
export declare function cacheDir(state: string, repoKey: string, branch: string): string;
/** Brings the branch's cached directories back as directories of links into the cache; returns the names linked. */
export declare function linkCached(path: string, cache: string): string[];
/** Moves the checkout's ignored directories into the cache (a directory already in the cache is left for Git to delete). */
export declare function stashIgnored(path: string, cache: string, ignored: string[]): string[];
export interface SavedPatch { patch?: string; modified?: number; untracked?: string; untrackedFiles?: number; error?: "too_large" | "diff_failed" | "tar_failed" }
/** Uncommitted work as `git diff --binary HEAD` plus a tarball of untracked files, in `<state>/reports/<workerId>/`. */
export declare function savePatch(state: string, workerId: string, path: string): Promise<SavedPatch>;
export interface AppliedPatch { patch: boolean; untracked: boolean; reason?: "conflict" | "failed" }
/** Puts saved work back onto a checkout of the same branch; a patch that no longer applies is kept and reported, never forced. */
export declare function applyPatch(path: string, saved: { patch?: string | null; untracked?: string | null }): Promise<AppliedPatch>;
export interface CommandOutcome { command: string; at: number; durationMs: number; exitCode: number | null; timedOut?: true; outputTail?: string }
/** The parent's own setup command, run once in the checkout before Pi starts; `exitCode` is null when it timed out. */
export declare function runSetup(path: string, command: string): Promise<CommandOutcome>;
export declare const VERIFY_TIMEOUT_MS: 1800000;
/** The project's verification, as the parent wrote it, in the checkout; the report the command writes is the evidence. */
export declare function runVerify(path: string, argv: string[], options?: { env?: Record<string, string> }): Promise<CommandOutcome>;
/** `git status --short` and the diff against `base` (HEAD by default), bounded to MAX_VIEW_BYTES. */
export declare function diffView(path: string, options?: { stat?: boolean; base?: string | null }): Promise<string>;
/** The branch's own commits since `base` (or the last `n` commits), bounded. A base that reads as an option is refused. */
export declare function logView(path: string, options?: { n?: number; base?: string }): Promise<string>;
