type Open = (options: { control: boolean }) => Promise<any>;
export declare function readPayload(text: string): Record<string, any>;
export declare function promptHook(payload: Record<string, any>, open: Open): Promise<{ decision: "block"; reason: string } | null>;
export declare function pretoolHook(payload: Record<string, any>, open: Open, options?: { snapshot?: (cwd: string, member: string, options: { reason: string }) => Promise<unknown> }): Promise<void>;
