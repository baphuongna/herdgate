/** What an agy worker is launched with: a private `--gemini_dir` under `<state>/agy/<member>/gemini`; the owner's ~/.gemini is only read. */
export declare const SERVER_DIR: string;
export declare const agyMemberDir: (state: string, member: string | { id: string }) => string;
export declare const agyGeminiDir: (state: string, member: string | { id: string }) => string;
export declare const agyDataDir: (state: string, member: string | { id: string }) => string;
export declare const agyLaunchPath: (state: string, member: string | { id: string }) => string;
export declare const agySessionPath: (state: string, member: string | { id: string }) => string;
export declare const agyStopPath: (state: string, member: string | { id: string }) => string;
export declare const readAgyLaunch: (state: string, member: string | { id: string }) => { at: number; cwd: string; home: string } | null;
export declare const readAgySession: (state: string, member: string | { id: string }) => AgySession | null;
export declare const writeAgySession: (state: string, member: string | { id: string }, value: AgySession) => void;
export declare const readAgyStop: (state: string, member: string | { id: string }) => AgyStop | null;
export declare const writeAgyStop: (state: string, member: string | { id: string }, value: AgyStop) => void;
export interface AgySession { conversationId: string | null; rootConversationId?: string | null; transcriptPath: string | null; cwd?: string | null; model?: string | null; launchAt?: number | null; at?: number }
/** `prompt`: the hash of the prompt this turn answered (agy's Stop payload names it), when it did. */
export interface AgyStop { conversationId: string | null; terminationReason: string | null; error: string | null; fullyIdle: boolean; continuationActive: boolean; executionNum: number | null; prompt?: string; at: number }
/** The `--settings` JSON: its checkout trusted; API-key installs also name the provider. */
export declare function agySettings(options: { cwd: string; env?: Record<string, string | undefined> }): Record<string, any>;
/** The hooks file: named hook `herdgate` (SessionStart, PreInvocation, PreToolUse under a matcher, Stop). */
export declare function agyHooks(options: { state: string; member: string; node?: string; serverDir?: string; readOnly?: boolean }): Record<string, any>;
/** herdgate's MCP server, the member's only one when enabled. */
export declare function agyMcpConfig(options: { state: string; node?: string; serverDir?: string; enabled?: boolean }): { mcpServers: Record<string, any> };
/** Write a member's private gemini dir before launch: `{ geminiDir, settings }`. */
export declare function prepareAgyMember(options: { state: string; member: string; cwd: string; readOnly?: boolean; appendSystemPrompt?: string | null; teamTools?: string[]; node?: string; serverDir?: string; env?: Record<string, string | undefined> }): { geminiDir: string; settings: string };
/** The worker's live conversation: hook-reported first, then a scan of its own brain dir since the launch. */
export declare function locateAgy(state: string, member: string | { id: string }, options?: { env?: Record<string, string | undefined> }): AgySession | null;

/** What a read-only agy member is told about its tools (appended to its memory pack). */
export declare const AGY_READONLY_NOTE: string;
