/** Shared by the Codex and agy member modules: bounded, defensive reads and writes of a member's private files. */
export declare function readJson<T = any>(path: string): T | null;
export declare function writeJson(path: string, value: unknown): void;
export declare function removeFile(path: string): boolean;
/** sha256 of the text; the prompt hash of every driver. */
export declare function hashText(text: string): string;
/** Whitespace-normalised, trimmed prompt text: what a prompt hash is taken of. */
export declare function normalPrompt(text: string): string;
/** sha256 of the `size` bytes before `offset` of the file at `path`; a proof's edge. */
export declare function edgeHash(path: string, offset: number, size?: number): string;
/** Walk complete JSONL rows from `offset`; `visit` returns true to stop. */
export declare function forEachRow(path: string, options: { offset?: number; maxScan?: number }, visit: (entry: { start: number; end: number; value: any }) => boolean): { rows: number; torn: boolean; limit: boolean };
