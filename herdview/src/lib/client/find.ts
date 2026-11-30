/*
 * Find in a terminal's buffer (checklist A13). Matching and the highlights are @xterm/addon-search's
 * (MIT, the official addon, like fit and web-links); what is ours and unit-tested here is the step
 * logic around the addon's caching quirks, the result feed, and the small bridge between xterm's own
 * viewport and the page's scroll container (the TUI mirror's rows are a grid the page scrolls, not
 * xterm scrollback). Only the lazy terminal chunk (attach.ts) imports this file.
 */

import { SearchAddon, type ISearchOptions, type ISearchResultChangeEvent } from "@xterm/addon-search";
import type { Terminal as Xterm } from "@xterm/xterm";
import type { FindResults, TerminalFinder } from "./find-keys.ts";

export type { FindResults, TerminalFinder } from "./find-keys.ts";

// xterm wants #RRGGBB for decorations (it cannot resolve CSS variables): the amber palette's
// selection and cursor colours.
const DECORATIONS = {
  matchBackground: "#5a4a1e",
  matchBorder: "#8a7430",
  matchOverviewRuler: "#8a7430",
  activeMatchBackground: "#f0a830",
  activeMatchBorder: "#ffd27a",
  activeMatchColorOverviewRuler: "#f0a830",
};

/** The part of SearchAddon the finder drives; a fake stands in for it in the unit tests. */
export interface SearchDriver {
  findNext(term: string, options: ISearchOptions): boolean;
  findPrevious(term: string, options: ISearchOptions): boolean;
  clearDecorations(): void;
  onDidChangeResults(listener: (event: ISearchResultChangeEvent) => void): unknown;
}

/**
 * The finder over a search driver. The addon re-highlights by itself after every write or resize, and
 * it only re-highlights for a *new* term (it stores the options before comparing them), so a change of
 * case sensitivity for the same term goes through clearDecorations(), which drops its cached term.
 * `reveal` runs after each step that found a match.
 */
export function createFinder(search: SearchDriver, host: { clearSelection(): void }, reveal?: () => void): TerminalFinder {
  const listeners = new Set<(results: FindResults) => void>();
  search.onDidChangeResults((event) => {
    for (const listener of listeners) listener({ index: event.resultIndex, count: event.resultCount });
  });
  let query = "";
  let caseSensitive = false;
  const options = (sensitive: boolean): ISearchOptions => ({ caseSensitive: sensitive, decorations: DECORATIONS, incremental: true });
  const step = (direction: "next" | "previous", text: string, sensitive: boolean | undefined): boolean => {
    const next = sensitive === true;
    if (text === query && next !== caseSensitive) search.clearDecorations();
    query = text;
    caseSensitive = next;
    const found = direction === "next" ? search.findNext(text, options(next)) : search.findPrevious(text, options(next));
    if (found) reveal?.();
    return found;
  };
  return {
    next: (text, opts) => step("next", text, opts?.caseSensitive),
    previous: (text, opts) => step("previous", text, opts?.caseSensitive),
    clear() {
      query = "";
      caseSensitive = false;
      search.clearDecorations();
      host.clearSelection();
      for (const listener of listeners) listener({ index: -1, count: 0 });
    },
    hasQuery: () => query !== "",
    onResults(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Find over a real xterm: the addon's default highlight limit (1000) keeps a live stream's periodic re-highlight affordable on a phone. */
export function attachSearch(term: Xterm, reveal?: () => void): TerminalFinder {
  const search = new SearchAddon({ highlightLimit: 1000 });
  term.loadAddon(search);
  return createFinder(search, term, reveal);
}

/** Scroll the page container so the xterm row showing the active match is centred. */
export function revealInViewports(term: Xterm, container: HTMLElement): () => void {
  return () => {
    const position = term.getSelectionPosition();
    if (!position) return;
    const row = position.start.y - term.buffer.active.viewportY;
    container.querySelectorAll(".xterm-rows > div")[row]?.scrollIntoView({ block: "center", inline: "nearest" });
  };
}
