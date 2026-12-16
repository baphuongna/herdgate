/** Delay for the next failed transcript read, in milliseconds. */
export function next(previous: number | null): number {
  return previous === null ? 1_000 : Math.min(previous * 2, 30_000);
}

/** One reader's retry history. Call reset when its read or environment recovers. */
export function ladder(): { next(): number; reset(): void } {
  let previous: number | null = null;
  return {
    next() {
      previous = next(previous);
      return previous;
    },
    reset() { previous = null; },
  };
}
