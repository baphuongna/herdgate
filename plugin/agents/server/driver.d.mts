export interface LaunchSpec {
  id?: string; sessionDir?: string; session?: string | null; model?: string; thinking?: string; readOnly?: boolean; appendSystemPrompt?: string | null;
  /** Pi: a read-only team member's herdgate tools, named in its --tools allowlist. */ teamTools?: string[];
  /** Pi: a Supervisor's only extension, loaded by path with discovery, skills and prompt templates off. */ extension?: string | null;
  /** Claude: the files prepareClaudeMember wrote, the role's allowlist, and the session id (new unless given). */
  settings?: string; mcpConfig?: string; role?: "lead" | "handoff" | "readonly"; testCommands?: Record<string, string>; sessionId?: string;
  /** Codex/agy: where the member's private state lives and its checkout (pre-trust, launch record). */
  state?: string; cwd?: string;
  /** agy: prepared `--gemini_dir` (and `settings`, as its `--settings` JSON) when a caller prepared them itself. */
  geminiDir?: string;
}
export interface ContextUse { used: number; window: number; model?: string | null; estimated?: boolean }
export interface AgentDriver {
  kind: "pi" | "claude" | "codex" | "agy";
  launch(spec: LaunchSpec): { args: string[]; env: Record<string, string>; sessionId?: string };
  identifies(agent: any, member: any, state?: string): boolean;
  locateTranscript(state: string, member: any): string | null;
  proofBefore(state: string, member: any, text: string): any;
  adoptTurn(state: string, member: any): any;
  outcome(state: string, member: any, proof: any, progress?: Record<string, unknown>): any;
  deliver(herdr: { json(args: string[], timeout?: number): Promise<any> }, member: any, text: string, state: string): Promise<any>;
  interruptKeys: string[];
  safeWaitMs: number;
  interrupt(herdr: { json(args: string[], timeout?: number): Promise<any> }, member: { name: string }): Promise<void>;
  labelOf(text: unknown): string | null;
  entries(path: string): any[];
  contextUse(state: string, member: any): ContextUse | null;
  /** What the member's conversation spent (step 5 budgets), or null when nothing can be read. */
  tokensSpent(state: string, member: any): { tokens: number; estimated: boolean; source: string | null } | null;
  /** Typed as a prompt at a turn boundary to end the session (a session handoff). */
  quitCommand: string;
}
export declare const piDriver: AgentDriver;
export declare const claudeDriver: AgentDriver;
export declare const codexDriver: AgentDriver;
export declare const agyDriver: AgentDriver;
export declare const DRIVER_KINDS: string[];
export declare function driverOf(member: { kind?: string } | null | undefined): AgentDriver;

/** What a read-only Codex member is told about its sandbox (in its developer instructions). */
export declare const CODEX_READONLY_NOTE: string;
