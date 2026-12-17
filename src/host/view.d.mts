// The `herdgate view` command: finds the Herdr CLI, keeps its own state directory, and serves or manages the viewer.
/** The Herdr binary this host talks to: the one the environment names, else the newest HerdrPilot on Windows, else PATH; null when none is runnable. */
export declare function findHerdr(env?: Record<string, string | undefined>, platform?: string, runnable?: (file: string) => boolean): string | null;
export interface ViewStatePaths { dir: string; run: string; info: string; log: string }
/** Where the viewer keeps its instance record and its log: HERDGATE_VIEW_STATE, else the platform's state directory. */
export declare function statePaths(): ViewStatePaths;
/** `herdgate view …`: help, `status`/`stop`/`log`, or serving the viewer (in the background when asked). */
export declare function runView(args: string[]): Promise<void>;
