/** Strip agy's TUI mode prefix from lastUserInput (`/plan /herd status` → `/herd status`); null when not a /herd. */
export declare function agyHerdPrompt(payload: unknown): string | null;
/**
 * What PreInvocation returns to block a `/herd` prompt: its output shown to the user, never sent to the model.
 * `errorMessage.userMessage` is the one step agy 1.6.6 renders in the pane for a hook-terminated turn.
 */
export declare function herdInjection(output: string): { injectSteps: Array<{ errorMessage: { userMessage: string } }>; terminationBehavior: "terminate" };
export declare function herdFailure(error: unknown): { injectSteps: Array<{ errorMessage: { userMessage: string } }>; terminationBehavior: "terminate" };
/** The tools a read-only member may call: reads, step bookkeeping and herdgate's MCP tools (the lazy ones only for the `herdgate` server). */
export declare function agyToolAllowed(name: unknown, args?: Record<string, any>): boolean;
export declare function agyToolName(payload: any): string;
export declare function agyToolArgs(payload: any): Record<string, any>;
