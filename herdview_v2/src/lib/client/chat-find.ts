/*
 * learn-05: find in chat (from Paseo's chat find: exact positions, honest about what it searched). Pure: a fold that
 * keeps the original positions (case, Vietnamese diacritics), the visible text of an entry, the matches in file order.
 * Read and re-worded, nothing copied. The bar is `ui/chat/ChatFind.tsx`.
 */
import type { TranscriptEntry } from "../protocol/transcript.ts";

export interface ChatMatch {
  readonly entryId: string;
  readonly kind: "user" | "assistant" | "tool";
  /** Where the match sits in the entry's visible text (the original characters, composed marks included). */
  readonly start: number;
  readonly end: number;
}

const COMBINING = /[\u0300-\u036f]/g;

/** One character without its diacritics (NFD, combining marks dropped; đ and Đ do not decompose, so by hand), lower-cased. */
function baseOf(ch: string): string {
  let base = ch.normalize("NFD").replace(COMBINING, "");
  if (base === "đ") base = "d";
  else if (base === "Đ") base = "D";
  return base.toLowerCase();
}

/** The text folded for matching, and for every folded character the index of the original it came from. */
export function foldWithMap(text: string): { folded: string; map: number[] } {
  let folded = "";
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    for (const c of baseOf(text[i]!)) {
      folded += c;
      map.push(i);
    }
  }
  return { folded, map };
}

export function foldText(text: string): string {
  return foldWithMap(text).folded;
}

/** What the row shows as text: the user's line, the assistant's prose, a tool call's summary. Nothing else is searched. */
export function visibleText(entry: TranscriptEntry): string | null {
  if (entry.kind === "user" || entry.kind === "assistant") return entry.text;
  if (entry.kind === "tool") return entry.summary;
  return null;
}

/**
 * Every occurrence of `query` over the entries' visible text, in file order then left to right within an entry;
 * case-insensitive and diacritic-insensitive. An empty or blank query matches nothing.
 */
export function findInChat(entries: readonly TranscriptEntry[], query: string): ChatMatch[] {
  const needle = foldText(query).trim();
  if (needle === "") return [];
  const matches: ChatMatch[] = [];
  for (const entry of entries) {
    const text = visibleText(entry);
    if (text === null) continue;
    const { folded, map } = foldWithMap(text);
    let at = folded.indexOf(needle);
    while (at !== -1) {
      matches.push({ entryId: entry.id, kind: entry.kind as ChatMatch["kind"], start: map[at]!, end: map[at + needle.length - 1]! + 1 });
      at = folded.indexOf(needle, at + needle.length);
    }
  }
  return matches;
}
