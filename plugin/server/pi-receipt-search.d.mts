// Search over the Pi receipts and, beside them, the transcripts: BM25 over tokenized text, answered with snippets.
import type { JournalEntry } from "./pi-receipts.mjs";
/** Lower-cased, NFC, on word boundaries and path separators; digits split from letters. */
export declare function tokenize(text: unknown): string[];
export interface SearchDoc { id: string; text: string; meta: Record<string, any>; sessionFile?: string | null }
export interface SearchIndex { n: number; terms: string[][]; lengths: number[]; avgdl: number; docs: SearchDoc[]; idf(term: string): number }
export declare function buildIndex(docs: readonly SearchDoc[]): SearchIndex;
export interface SearchHit { doc: SearchDoc; score: number }
/** The `limit` best documents for the query, by BM25; ties go to the newer. */
export declare function searchIndex(index: SearchIndex, query: string, limit?: number): SearchHit[];
/** The `width`-wide window of `text` around the first query term, whitespace folded; the start when the term is absent. */
export declare function snippet(text: string, query: string, width?: number): string;
/** Where Pi keeps session transcripts: every root the environment names, existing ones only. */
export declare function sessionRoots(env?: Record<string, string | undefined>): string[];
/** The transcript file of a session, or null. */
export declare function findSessionFile(sessionsRoots: readonly string[], sessionId: string | null | undefined): string | null;
/** The first session root. */
export declare function sessionsDir(env?: Record<string, string | undefined>): string;
/** One document per receipt (and per transcript when asked); unreadable scopes contribute nothing. */
export declare function collectDocs(options?: { base?: string; sessionsRoot?: string | readonly string[] | null; withTranscripts?: boolean }): SearchDoc[];
/** The receipts matching `query`: hits with their snippets; duplicates collapse unless asked otherwise. An unreadable base answers []. */
export declare function searchReceipts(options?: { base?: string; sessionsRoot?: string | readonly string[] | null; query?: string; limit?: number; dedupe?: boolean; all?: boolean; withTitle?: boolean }): Record<string, any>[];
