// What a Pi session transcript says about itself: the model, the usage and the turns it holds.
/** Whether a transcript file name is the session's (its stem is the id, or ends in `_<id>`). */
export declare function filenameMatchesSessionId(name: string, sessionId: string): boolean;
export interface TranscriptUsage { sessionId: string; model?: string; modelProvider?: string; contextTokens?: number; usageTotal: { totalTokens: number; costUsd: number }; usageCoversSession: boolean; turns: unknown[]; lastTs: number | null }
export interface TranscriptUnreadable { error: "unreadable"; file: string }
/** The transcript at `filePath` (read up to `maxBytes`); `usageCoversSession` is false when only a window of it was read. */
export declare function parsePiTranscript(filePath: string, maxBytes?: number): TranscriptUsage | TranscriptUnreadable;
