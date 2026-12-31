/** Where a Codex worker's launch record, cached session and rollout live (the owner's CODEX_HOME is only read). */
export declare const codexHome: (env?: Record<string, string | undefined>) => string;
export declare const codexMarker: (member: string | { id: string }) => string;
export declare const codexMemberDir: (state: string, member: string | { id: string }) => string;
export declare const codexLaunchPath: (state: string, member: string | { id: string }) => string;
export declare const codexSessionPath: (state: string, member: string | { id: string }) => string;
/** A new generation: forget the old cached session and stamp the launch time, cwd, home and marker. */
export declare function beginCodexLaunch(options: { state: string; member: string | { id: string }; cwd: string }): string;
export declare const readCodexLaunch: (state: string, member: string | { id: string }) => { at: number; cwd: string; home: string; marker: string } | null;
export declare const readCodexSession: (state: string, member: string | { id: string }) => CodexSession | null;
export declare const writeCodexSession: (state: string, member: string | { id: string }, value: CodexSession) => void;
export interface CodexSession { file: string; sessionId: string; cwd: string | null; home: string; launchAt?: number | null; at?: number }
/** The rollout created for a launch: the newest since it, in its cwd, carrying its marker; never a subagent's. */
export declare function findCodexRollout(options: { home: string; since?: number | null; cwd?: string | null; marker?: string | null }): CodexSession | null;
/** The member's current rollout, discovered once and cached; null until Codex writes it. */
export declare function locateCodex(state: string, member: string | { id: string; cwd?: string | null }, options?: { env?: Record<string, string | undefined> }): CodexSession | null;
export declare const codexSessionId: (session: CodexSession | null | undefined) => string | null;
