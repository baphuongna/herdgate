export declare const HERD_USAGE: string;
export declare const isHerd: (text: unknown) => boolean;
export declare function words(text: string): string[];
export declare function herdCommand(text: string, ctx: Record<string, any>): Promise<{ ok: boolean; output: string; approval?: any }>;
