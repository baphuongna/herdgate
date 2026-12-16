/*
 * learn-02: the chat draft kept per pane across navigation and reload (Paseo's draft owner keyed per agent and its
 * editing session, Orca's IndexedDB drafts with a not-saved mark — read and re-worded, nothing copied). One pref key per
 * pane (`s7.composer.draft.<paneKey>`, spec §1); the pref store JSON-encodes its strings, so the value is a plain
 * `${at}\n${text}` line (the stamp, a newline, the text) rather than a second layer of JSON. It is validated on read and a
 * corrupt value reads as empty. The text is capped at DRAFT_MAX_CHARS, the set is
 * pruned to the DRAFT_KEEP newest by `at` and to DRAFT_KEEP_MS on every write. Nothing here sends anything. The pane key
 * (`${backend}:${id}`) carries a colon, so these keys never match the data export's IMPORTABLE_KEY: a draft is this
 * device's, never part of an export file.
 *
 * Pure and dependency-free except for `prefs.ts` (the store), so every rule is unit-tested in Node.
 */
import { clearPref, getPref, prefKeys, setPref } from "./prefs.ts";
import type { ChatMode } from "./composer-mode.ts";

export const DRAFT_PREF_PREFIX = "s7.composer.draft.";
export const MODE_PREF_PREFIX = "s7.composer.mode.";
/** The most one kept draft carries (the transcript's clip, `lib/protocol/transcript.ts`). */
export const DRAFT_MAX_CHARS = 4000;
/** How many panes keep a draft, and for how long after the last write. */
export const DRAFT_KEEP = 200;
export const DRAFT_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

export interface StoredDraft {
  at: number;
  text: string;
}

const clip = (text: string): string => text.slice(0, DRAFT_MAX_CHARS);

/** The stored shape as a pref string: the stamp, a newline, the text. */
export function encodeDraft(text: string, now: number): string {
  return `${now}\n${clip(text)}`;
}

/** A pref string back to a draft; null when the first line is not a finite stamp (never throws). */
export function decodeDraft(raw: unknown): StoredDraft | null {
  if (typeof raw !== "string") return null;
  const line = raw.indexOf("\n");
  const head = line < 0 ? raw : raw.slice(0, line);
  const at = Number(head);
  if (head.trim() === "" || !Number.isFinite(at)) return null;
  return { at, text: clip(line < 0 ? "" : raw.slice(line + 1)) };
}

export const draftKey = (paneKey: string): string => `${DRAFT_PREF_PREFIX}${paneKey}`;
export const modeKey = (paneKey: string): string => `${MODE_PREF_PREFIX}${paneKey}`;

/** Every pane key that holds a draft, read from the store's own key list. */
export function draftPaneKeys(): string[] {
  return prefKeys().filter((key) => key.startsWith(DRAFT_PREF_PREFIX)).map((key) => key.slice(DRAFT_PREF_PREFIX.length));
}

export function readStoredDraft(paneKey: string): StoredDraft | null {
  return decodeDraft(getPref<string>(draftKey(paneKey), ""));
}

/** The pane's kept draft text, or "" when there is none (or it is unreadable). */
export function readDraft(paneKey: string): string {
  return readStoredDraft(paneKey)?.text ?? "";
}

/**
 * Keep `text` for the pane (clipped), stamp it `now`, and prune the set. An empty text clears the key instead.
 * `mode`, when given, is kept for the pane too. A failed write (storage full, privacy mode) is the store's own
 * silence: the draft is a convenience, not a document, so nothing in the flow says so.
 */
export function writeDraft(paneKey: string, text: string, mode?: ChatMode, now: number = Date.now()): void {
  if (mode !== undefined) writeMode(paneKey, mode);
  if (!text) {
    clearDraft(paneKey);
    return;
  }
  setPref(draftKey(paneKey), encodeDraft(text, now));
  pruneDrafts(now);
}

export function clearDraft(paneKey: string): void {
  clearPref(draftKey(paneKey));
}

/**
 * Drop drafts older than DRAFT_KEEP_MS and, past DRAFT_KEEP, the oldest beyond the newest DRAFT_KEEP. Returns the pane
 * keys removed. A key whose value does not decode goes on every prune (it is nothing).
 */
export function pruneDrafts(now: number = Date.now()): string[] {
  const rows = draftPaneKeys().map((paneKey) => {
    const draft = readStoredDraft(paneKey);
    return { paneKey, at: draft?.at ?? -1, gone: draft === null || now - draft.at > DRAFT_KEEP_MS };
  });
  const keep = new Set(rows.filter((row) => !row.gone).sort((a, b) => b.at - a.at).slice(0, DRAFT_KEEP).map((row) => row.paneKey));
  const removed: string[] = [];
  for (const row of rows) {
    if (keep.has(row.paneKey)) continue;
    clearPref(draftKey(row.paneKey));
    removed.push(row.paneKey);
  }
  return removed;
}

/** Every kept draft (the "Clear local data" button; the export never sees them). */
export function clearAllDrafts(): number {
  const keys = draftPaneKeys();
  for (const paneKey of keys) clearPref(draftKey(paneKey));
  return keys.length;
}

export function readMode(paneKey: string): ChatMode | null {
  const stored = getPref<string>(modeKey(paneKey), "");
  return stored === "shell" || stored === "agent" || stored === "key" ? stored : null;
}

export function writeMode(paneKey: string, mode: ChatMode): void {
  setPref(modeKey(paneKey), mode);
}
