/*
 * The dependency-free half of "find in a terminal" (checklist A13) and "jump to the bottom" (A14):
 * the shortcut, the result label, the scroll state and the finder's types. TerminalPane and the find
 * bar import from here so the search addon (≈37 KB) stays in the lazy terminal chunk (find.ts).
 */

export interface FindResults {
  /** Index of the active match, -1 when none is active or the highlight limit was exceeded. */
  index: number;
  count: number;
}

export interface TerminalFinder {
  /** Forward from the selection or the cursor, wrapping around; brings the match into view. */
  next(query: string, options?: { caseSensitive?: boolean }): boolean;
  previous(query: string, options?: { caseSensitive?: boolean }): boolean;
  /** Drops the query, its highlights and the selection it made. */
  clear(): void;
  hasQuery(): boolean;
  onResults(listener: (results: FindResults) => void): () => void;
}

/** Mod+F (the browser's own find is suppressed by the caller) — Alt chords and plain "f" are left alone. */
export function isFindShortcut(event: { metaKey: boolean; ctrlKey: boolean; altKey: boolean; key: string }): boolean {
  return (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "f";
}

export function findLabel(index: number, count: number): string {
  if (count === 0) return "No matches";
  return index < 0 ? `${count} matches` : `${index + 1}/${count}`;
}

/** True while the container is scrolled away from its end by more than a few pixels. */
export function isScrolledUp(box: { scrollTop: number; clientHeight: number; scrollHeight: number }): boolean {
  return box.scrollHeight - box.scrollTop - box.clientHeight > 8;
}
