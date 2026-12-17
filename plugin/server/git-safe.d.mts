// Hardened git reads: a scrubbed environment (no GIT_* redirection), read commands only, in one directory.
export declare const PLUGIN_DIR: string;
/** The only cwd a git read may target: the plugin dir, or HERDGATE_DIFF_REPO_DIR. */
export declare function diffRepoDir(): string;
/** PATH, HOME and LANG survive; GIT_OPTIONAL_LOCKS=0 is added; every other GIT_* variable is dropped. */
export declare function scrubEnv(): Record<string, string>;
/** A read-only git command (log, show, diff, rev-parse, …) in the allowed directory; anything else is refused before git runs. */
export declare function gitRead(args: string[], cwd?: string, timeoutMs?: number, maxBuffer?: number): Promise<{ stdout: string; stderr: string }>;
