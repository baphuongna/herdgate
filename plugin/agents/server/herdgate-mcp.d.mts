import type { Readable, Writable } from "node:stream";
export interface ToolSchema { type: "object"; properties: Record<string, any>; required: string[]; additionalProperties: false }
export interface TeamTool { description: string; inputSchema: ToolSchema; read?: boolean; run(args: Record<string, any>): [string, string[], Record<string, any>] }
export declare const TOOLS: Record<string, TeamTool>;
export declare const READ_TOOLS: string[];
export declare function invalid(tool: TeamTool, args: unknown): string | null;
export declare function callTool(name: string, args: Record<string, any> | undefined, ctx: Record<string, any>): Promise<{ ok: boolean; text: string; result?: any }>;
export declare function serve(options: { input?: Readable; output?: Writable; open: () => Promise<any> | any }): Promise<void>;
