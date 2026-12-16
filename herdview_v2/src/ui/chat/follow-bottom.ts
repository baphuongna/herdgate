/*
 * learn-03: the follow-bottom rule as pure arithmetic (Paseo's bottom anchor that knows why it jumps; Orca's composer
 * never renders alone). The hook in `components/workbench/ChatTranscript.tsx` reads the DOM and calls these; the unit
 * test needs no DOM. Nothing here knows React.
 */

/** Within this many pixels of the end the reader counts as at the end (the view sticks there). */
export const FOLLOW_EDGE_PX = 48;

/** True when the scroller is within `edge` px of its end. */
export function atEnd(scrollTop: number, scrollHeight: number, clientHeight: number, edge: number = FOLLOW_EDGE_PX): boolean {
  return scrollHeight - scrollTop - clientHeight < edge;
}

/**
 * How many lines arrived while the reader was detached. `arrived` is how many entries this change brought (a change
 * that brought none — a status flip, a waiting card — adds nothing). A change that lands while stuck (or during a
 * jump, which is stuck by intent) resets the count to 0.
 */
export function followCount(previous: number, stuck: boolean, arrived: number = 1): number {
  return stuck ? 0 : previous + Math.max(0, arrived);
}

/**
 * How many of `ids` were not in `previous` — the lines a change brought. The tail is a sliding window (an old line
 * drops off as a new one lands), so lengths cannot tell; ids can. Without `previous` (the first change) every id is new.
 */
export function arrivedSince(previous: ReadonlySet<string> | null, ids: readonly string[]): number {
  if (!previous) return ids.length;
  let arrived = 0;
  for (const id of ids) if (!previous.has(id)) arrived++;
  return arrived;
}

/** What the pill says: hidden while stuck, "Jump to latest" when detached with nothing new, "N new lines" otherwise. */
export type JumpLabel = { kind: "hidden" } | { kind: "latest" } | { kind: "count"; count: number };
export function jumpLabel(stuck: boolean, newCount: number): JumpLabel {
  if (stuck) return { kind: "hidden" };
  return newCount >= 1 ? { kind: "count", count: newCount } : { kind: "latest" };
}

/** The scroll behavior of a jump: smooth unless the device asks for less motion. */
export function jumpBehavior(reducedMotion: boolean): ScrollBehavior {
  return reducedMotion ? "auto" : "smooth";
}

/** Whether the device asks for less motion; false where the query cannot be asked (server render, an old engine). */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
