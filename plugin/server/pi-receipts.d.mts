export interface JournalEntry {
  /** 1, for every entry the module reads. */
  v: number;
  id: string;
  status: string;
  reason?: string;
  ts: number;
  sessionId: string;
  paneId?: string;
  requestEntryId?: string;
  responseEntryId?: string;
  runtime?: string;
  /** One line derived from the prompt, at most 96 characters; absent when the prompt said nothing usable. */
  title?: string;
  usage?: { totalTokens?: number; costUsd?: number; durationMs?: number };
  /** Who asked: the principal a run job ran as. */
  principal?: string;
  delivery?: "delivered" | "stalled" | "unverified";
  phase?: "dispatch" | "settled" | "failed_before_dispatch";
  error?: Record<string, unknown>;
  turns?: number;
  lastActivityAt?: number;
  [key: string]: unknown;
}

/** The answer for a device: the entry without `v`, the timestamps, the session and pane, and its error. */
export interface PublicReceipt {
  id?: string;
  status: string;
  reason?: string;
  requestEntryId?: string;
  responseEntryId?: string;
  runtime?: string;
  principal?: string;
  usage?: { totalTokens?: number; costUsd?: number; durationMs?: number };
  delivery?: "delivered" | "stalled" | "unverified";
  phase?: "dispatch" | "settled" | "failed_before_dispatch";
  turns?: number;
  lastActivityAt?: number;
  /** Only when asked for: the title, when there is one. */
  title?: string;
  [key: string]: unknown;
}

export function journalBase(env?: Record<string, string | undefined>): string;
export function scopeFor(cwd: string): string;
export function validEntry(entry: unknown): JournalEntry | null;
export function readJournal(dir: string): JournalEntry[];
export function findReceipt(base: string, id: string): JournalEntry | null;
export function deriveTitle(prompt: unknown): string;
export function publicReceipt(entry: Record<string, unknown> | null | undefined, options?: { withTitle?: boolean }): PublicReceipt;
export function watchReceipts(
  base: string,
  onEntry: (entry: JournalEntry) => void,
  options?: { intervalMs?: number },
): () => void;
export const MAX_BODY_BYTES: number;
export interface ReceiptBody {
  text: string;
  truncated: boolean;
  bytes: number;
}
export function findBody(base: string, id: string): ReceiptBody | null;
