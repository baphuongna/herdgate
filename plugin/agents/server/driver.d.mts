export interface LaunchSpec { id: string; sessionDir: string; session?: string | null; model?: string; thinking?: string; readOnly: boolean; appendSystemPrompt?: string | null }
export interface AgentDriver {
  kind: "pi" | "claude" | "codex";
  launch(spec: LaunchSpec): { args: string[]; env: Record<string, string>; sessionId?: string };
  identifies(agent: any, member: any, state: string): boolean;
  locateTranscript(state: string, member: { id: string }): string | null;
  proofBefore(state: string, member: { id: string }, text: string): any;
  adoptTurn(state: string, member: { id: string }): any;
  outcome(state: string, member: { id: string }, proof: any, progress?: Record<string, unknown>): any;
  deliver(herdr: { json(args: string[], timeout?: number): Promise<any> }, member: any, text: string, state: string): Promise<any>;
  interruptKeys: string[];
  safeWaitMs: number;
  interrupt(herdr: { json(args: string[], timeout?: number): Promise<any> }, member: { name: string }): Promise<void>;
}
export declare const piDriver: AgentDriver;
export declare function driverOf(member: { kind?: string } | null | undefined): AgentDriver;
