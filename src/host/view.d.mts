// The `herdgate view` command: finds the Herdr CLI, keeps its own state directory, and starts, watches and stops Herdview v2's server.
/** The Herdr binary this host talks to: the one the environment names, else the newest HerdrPilot on Windows, else PATH; null when none is runnable. */
export declare function findHerdr(env?: Record<string, string | undefined>, platform?: string, runnable?: (file: string) => boolean): string | null;
export interface ViewStatePaths { dir: string; run: string; info: string; log: string }
/** Where the view keeps its instance record, its log and the remembered pairings: HERDGATE_VIEW_STATE, else the platform's state directory. */
export declare function statePaths(): ViewStatePaths;
/** `static` is the directory of static pages a packaged build serves (null in a checkout, where Next serves the build). */
export interface LocatedV2 { dir: string; entry: string | null; built: boolean; static: string | null }
/** What to serve: HERDVIEW_V2_DIR's herdview_v2/, else the one beside this package, else what an npm install carries (the compiled server and its pages). */
export declare function locateV2(env?: Record<string, string | undefined>): LocatedV2;
/** Whether this Node runs a TypeScript file itself (22.18+, where type stripping is on by default). */
export declare function runsTypeScript(version?: string): boolean;
/** The words `view` says on a Node that cannot run the server's TypeScript. */
export declare function tooOldForTypeScript(version: string): string;
/** What `view` needs before it starts anything, said in the words of the one thing missing. */
export declare function requireV2(v2: LocatedV2, dev: boolean, version?: string): void;
/** `herdgate view …`: help, `status`/`stop`/`log`, or serving the view (in the background when asked). */
export declare function runView(args: string[]): Promise<void>;
