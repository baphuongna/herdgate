/*
 * The Picker's ranking (blueprint §6.1 #5, §8.6): word-based fuzzy matching over an item's label,
 * meta and keywords. Every query word must appear somewhere as an in-order character run; a match
 * at the start of a word scores higher than one buried mid-word, and a label hit beats a meta hit,
 * so "p2" floats "pane 2" and "sap" floats the sample-app rows. Pure and domain-free: the kit
 * Picker and the CommandPalette both call it, and the unit tests run in plain Node.
 */
import { normalizeText } from "../text.ts";

/** Anything rank() can search; the kit Picker's items already carry these fields. */
export interface SearchEntry {
  id: string;
  label: string;
  /** The quiet breadcrumb shown after the label, e.g. "sample-app › 1" */
  meta?: string;
  /** Extra searchable text that is never displayed (pane ids, agent names, host details) */
  keywords?: string;
}

/** Split off the leading mode char: ">" narrows a picker to actions, "#" to panes. */
export function applyPrefix(query: string): { prefix: string; text: string } {
  const text = query.trim();
  const prefix = text.startsWith(">") ? ">" : text.startsWith("#") ? "#" : "";
  return { prefix, text: (prefix ? text.slice(1) : text).trim() };
}

const TOKENS = /[\p{L}\p{N}]+/gu;

function tokenize(text: string): string[] {
  return normalizeText(text).match(TOKENS) ?? [];
}

/** Are the characters of `needle` scattered through `haystack` in order? */
function scattered(needle: string, haystack: string): boolean {
  if (!needle) return true;
  let at = 0;
  for (const char of haystack) {
    if (char === needle[at]) at += 1;
    if (at === needle.length) return true;
  }
  return false;
}

/** One word's score: 4 label word-start, 3 run across the label, 2 meta/keyword word-start, 1 run inside one meta token; -1 = no match. */
function wordScore(word: string, entry: SearchEntry): number {
  const label = tokenize(entry.label);
  if (label.some((token) => token.startsWith(word))) return 4;
  if (scattered(word, normalizeText(entry.label))) return 3;
  const meta = tokenize(`${entry.meta ?? ""} ${entry.keywords ?? ""}`);
  if (meta.some((token) => token.startsWith(word))) return 2;
  return meta.some((token) => scattered(word, token)) ? 1 : -1;
}

/**
 * The items that match `query`, best first, keeping their own order among equals. A prefix (">",
 * "#") only decides which groups the caller shows; here it is stripped before matching. An empty
 * query returns the items unchanged, so a caller can slice its own preview.
 */
export function rank<T extends SearchEntry>(items: readonly T[], query: string): T[] {
  const words = normalizeText(applyPrefix(query).text).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  const scored = items.flatMap((item) => {
    let total = 0;
    for (const word of words) {
      const score = wordScore(word, item);
      if (score < 0) return [];
      total += score;
    }
    return [{ item, total }];
  });
  return scored.sort((a, b) => b.total - a.total).map(({ item }) => item);
}
