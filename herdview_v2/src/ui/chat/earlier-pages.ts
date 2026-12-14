/*
 * learn-06: the earlier pages of one pane's transcript, kept apart from the polled tail (`use-transcript`).
 * Pure: no React, no I/O. The tail is read every 4 s while a tool runs; `earlier` only changes when the reader
 * asks for the page above what is on screen.
 *
 *   idle    never asked — the first ask sends the id of the oldest entry on screen (the tail's first)
 *   loading an ask is in flight (the "Loading…" row)
 *   ready   a page arrived and the adapter named where to ask next (`nextBefore`)
 *   end     nothing more: the adapter said null (the file's first entry is on screen) or is an old one that
 *           sends no `nextBefore` at all — then nothing was loaded and the old note stays
 */
import type { TranscriptEntry } from "@/lib/protocol/transcript";

export type EarlierStatus = "idle" | "loading" | "ready" | "end";

export interface EarlierPages {
  readonly status: EarlierStatus;
  /** Oldest → newest; every entry lies above the live tail. */
  readonly entries: readonly TranscriptEntry[];
  /** The id to send as `before` next; null once the file's first entry is on screen. */
  readonly nextBefore: string | null;
}

export const EARLIER_IDLE: EarlierPages = { status: "idle", entries: [], nextBefore: null };

/** The `before` to send now, or null when there is nothing to ask (loading, at the end, or no entry on screen yet). */
export function earlierAsk(page: EarlierPages, oldestOnScreen: string | undefined): string | null {
  if (page.status === "loading" || page.status === "end") return null;
  return page.status === "ready" ? page.nextBefore : (oldestOnScreen ?? null);
}

export function earlierLoading(page: EarlierPages): EarlierPages {
  return { ...page, status: "loading" };
}

/** The ask failed: back to the previous state, so the next scroll to the top tries again. */
export function earlierFailed(page: EarlierPages): EarlierPages {
  return { ...page, status: page.entries.length > 0 || page.nextBefore !== null ? "ready" : "idle" };
}

/**
 * A page arrived. Entries the reader already has, or at or below the oldest entry on screen (`below`, default:
 * the first earlier entry), are dropped; the rest are prepended in file order; `nextBefore` comes from the
 * reply. A reply without the field is an old adapter's: the status is `end` and nothing changes.
 */
export function earlierArrived(
  page: EarlierPages,
  reply: { entries: readonly TranscriptEntry[]; nextBefore?: string | null },
  below: string | undefined = page.entries[0]?.id,
): EarlierPages {
  const have = new Set(page.entries.map((entry) => entry.id));
  const limit = below === undefined ? Number.POSITIVE_INFINITY : Number(below.slice(2));
  const fresh = reply.entries.filter((entry) => !have.has(entry.id) && Number(entry.id.slice(2)) < limit);
  const entries = [...fresh, ...page.entries].sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)));
  if (reply.nextBefore === undefined) return { status: "end", entries: page.entries, nextBefore: null };
  const nextBefore = reply.nextBefore;
  // An empty page with an id to keep asking (a window without entries) is followed at once by the caller's loop guard.
  return { status: nextBefore === null ? "end" : "ready", entries, nextBefore };
}

/** The row at the top of the list: what the reader sees for `page` while the tail is cut (`truncated`). */
export function earlierRow(page: EarlierPages, tailCut: boolean): "loading" | "button" | "end" | "none" {
  if (page.status === "loading") return "loading";
  if (page.status === "end") return page.entries.length > 0 ? "end" : "none";
  return tailCut || page.entries.length > 0 ? "button" : "none";
}
