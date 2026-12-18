/*
 * A file someone asked the Files tool to open before the workbench was there to do it (learn-orca-paseo-3 ticket
 * 05): a search row's "Open the file", carried by `&file=<rel>[:line[:column]]` in the pane link. The request
 * names the file and the pane; the workbench opens the Files tool on the pane's root at the line, then clears it.
 * A module store, read with `useSyncExternalStore` — no prop chain. Modelled on `ui/chat/reveal-request.ts`.
 */
import { useSyncExternalStore } from "react";
import type { FileLink } from "../../lib/client/file-links.ts";

export interface RevealFileRequest {
  readonly file: FileLink;
  readonly seq: number;
  /** The pane whose root the file belongs to (`tui:w1:p1`), when the caller knows it: another pane drops it. */
  readonly pane: string | null;
}

let pending: RevealFileRequest | null = null;
const watchers = new Set<() => void>();

export function requestRevealFile(file: FileLink, pane: string | null = null): void {
  if (!file.rel) return;
  pending = { file, pane, seq: (pending?.seq ?? 0) + 1 };
  for (const notify of watchers) notify();
}

/** The request not yet served, or null. */
export function useRevealFileRequest(): RevealFileRequest | null {
  return useSyncExternalStore(subscribe, read, read);
}

/** Served (or abandoned): the request is gone. */
export function clearRevealFile(seq: number): void {
  if (pending?.seq !== seq) return;
  pending = null;
  for (const notify of watchers) notify();
}

/** Tests: what is pending now. */
export const pendingRevealFile = (): RevealFileRequest | null => pending;

function subscribe(notify: () => void): () => void {
  watchers.add(notify);
  return () => { watchers.delete(notify); };
}

function read(): RevealFileRequest | null {
  return pending;
}
