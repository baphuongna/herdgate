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

/** Watches `<html data-theme>`, palette styles, and OS colour-scheme flips without remounting xterm. */
export function watchTerminalTheme(target: { ownerDocument?: Document | null } | null | undefined, onChange: () => void): () => void {
  const doc = target?.ownerDocument ?? (typeof document !== "undefined" ? document : null);
  const root = doc?.documentElement;
  if (!root) return () => {};
  const stops: Array<() => void> = [];
  if (typeof MutationObserver === "function") {
    const observer = new MutationObserver(onChange);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    stops.push(() => observer.disconnect());
  }
  const win = doc.defaultView ?? (typeof window !== "undefined" ? window : null);
  const media = typeof win?.matchMedia === "function" ? win.matchMedia("(prefers-color-scheme: dark)") : null;
  if (media) {
    const onScheme = (): void => {
      onChange();
      // When Theme is System, watchChrome flips data-theme on the same media change; re-read once
      // the microtask queue settles so the terminal picks up the resolved tokens in either listener order.
      queueMicrotask(onChange);
    };
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onScheme);
      stops.push(() => media.removeEventListener("change", onScheme));
    } else if (typeof media.addListener === "function") {
      media.addListener(onScheme);
      stops.push(() => media.removeListener(onScheme));
    }
  }
  return () => { for (const stop of stops) stop(); };
}

/** Reads xterm find-highlight colours from `--aui-term-find*` CSS tokens for the active theme. */
function readFindDecorations(): ISearchOptions["decorations"] {
  const root = typeof document !== "undefined" ? document.documentElement : null;
  if (!root || typeof getComputedStyle !== "function") return undefined;
  const styles = getComputedStyle(root);
  const read = (token: string): string => styles.getPropertyValue(token).trim();
  const matchBackground = read("--aui-term-find");
  const matchBorder = read("--aui-term-find-border");
  const activeMatchBackground = read("--aui-term-find-active");
  const activeMatchBorder = read("--aui-term-find-active-border");
  if (!matchBackground && !matchBorder && !activeMatchBackground && !activeMatchBorder) return undefined;
  return {
    matchBackground: matchBackground || undefined,
    matchBorder: matchBorder || undefined,
    matchOverviewRuler: matchBorder || matchBackground,
    activeMatchBackground: activeMatchBackground || undefined,
    activeMatchBorder: activeMatchBorder || undefined,
    activeMatchColorOverviewRuler: activeMatchBorder || activeMatchBackground,
  };
}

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
export function createFinder(search: SearchDriver, host: { clearSelection(): void }, reveal?: () => void): TerminalFinder & { refreshTheme(): void } {
  const listeners = new Set<(results: FindResults) => void>();
  search.onDidChangeResults((event) => {
    for (const listener of listeners) listener({ index: event.resultIndex, count: event.resultCount });
  });
  let query = "";
  let caseSensitive = false;
  let lastDecorationsKey = "";
  const options = (sensitive: boolean, decorations: ISearchOptions["decorations"]): ISearchOptions =>
    decorations ? { caseSensitive: sensitive, decorations, incremental: true } : { caseSensitive: sensitive, incremental: true };
  const step = (direction: "next" | "previous", text: string, sensitive: boolean | undefined): boolean => {
    const next = sensitive === true;
    const decorations = readFindDecorations();
    const decorationsKey = decorations ? JSON.stringify(decorations) : "";
    if (text === query && (next !== caseSensitive || decorationsKey !== lastDecorationsKey)) search.clearDecorations();
    query = text;
    caseSensitive = next;
    lastDecorationsKey = decorationsKey;
    const found = direction === "next" ? search.findNext(text, options(next, decorations)) : search.findPrevious(text, options(next, decorations));
    if (found) reveal?.();
    return found;
  };
  return {
    next: (text, opts) => step("next", text, opts?.caseSensitive),
    previous: (text, opts) => step("previous", text, opts?.caseSensitive),
    clear() {
      query = "";
      caseSensitive = false;
      lastDecorationsKey = "";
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
    refreshTheme() {
      if (!query) return;
      const decorations = readFindDecorations();
      const decorationsKey = decorations ? JSON.stringify(decorations) : "";
      if (decorationsKey === lastDecorationsKey) return;
      lastDecorationsKey = decorationsKey;
      search.clearDecorations();
      search.findNext(query, options(caseSensitive, decorations));
    },
  };
}

/** Find over a real xterm: the addon's default highlight limit (1000) keeps a live stream's periodic re-highlight affordable on a phone. */
export function attachSearch(term: Xterm, reveal?: () => void): TerminalFinder & { refreshTheme(): void } {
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
