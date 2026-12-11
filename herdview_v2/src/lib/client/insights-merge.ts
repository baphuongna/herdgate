/*
 * Đợt 5 (blueprint §14.O): the merged keys of Insights' fleet rows. Pure, so node:test covers it.
 *
 * With several hosts connected Insights draws every host's panes in one shape. A pane of the host on
 * seat `n` is keyed `n:<its own key>`: the same pane key on another host is another pane, its events
 * and machines are numbered the same way, and the page's clock keeps a row per merged key.
 */

/** The merged key of a pane (machine, event target) of the host on seat `n`. */
export const mergedKey = (n: number, key: string): string => `${n}:${key}`;

/** The parts of a merged key; null for a key that is not one (a pane key may contain colons itself). */
export function splitMergedKey(key: string): { n: number; key: string } | null {
  const match = /^(\d+):(.+)$/.exec(key);
  return match ? { n: Number(match[1]), key: match[2] } : null;
}

/** Event ids are small counters per session; each host's are moved into a range of its own. */
export const EVENT_ID_RANGE = 1_000_000_000;
