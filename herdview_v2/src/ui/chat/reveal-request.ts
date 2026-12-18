/*
 * A jump somebody asked for before the chat was there to make it (learn-orca-paseo-3 ticket 03): a deep link's
 * `entry`, a clicked push, a search result. The request names the entry and carries a sequence number; the
 * workbench opens the pane's chat, the chat view reveals the entry once its transcript is read, then clears it.
 * A module store, read with `useSyncExternalStore` — no prop chain.
 */
import { useSyncExternalStore } from "react";

export interface RevealRequest {
  readonly id: string;
  readonly seq: number;
  /** The pane the entry lives in (`tui:w1:p1`), when the caller knows it: a chat view of another pane ignores it. */
  readonly pane: string | null;
}

let pending: RevealRequest | null = null;
const watchers = new Set<() => void>();

export function requestRevealEntry(id: string, pane: string | null = null): void {
  if (!id) return;
  pending = { id, pane, seq: (pending?.seq ?? 0) + 1 };
  for (const notify of watchers) notify();
}

/** The request not yet served, or null. */
export function useRevealRequest(): RevealRequest | null {
  return useSyncExternalStore(subscribe, read, read);
}

/** Served (or abandoned): the request is gone. */
export function clearRevealEntry(seq: number): void {
  if (pending?.seq !== seq) return;
  pending = null;
  for (const notify of watchers) notify();
}

/** Tests: what is pending now. */
export const pendingReveal = (): RevealRequest | null => pending;

function subscribe(notify: () => void): () => void {
  watchers.add(notify);
  return () => { watchers.delete(notify); };
}

function read(): RevealRequest | null {
  return pending;
}
