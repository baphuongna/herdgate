/*
 * Pure predicate for the Sketch-A First Run screen (kit-first ticket 07, sketches/a-first.jpg).
 * Kept DOM-free so `node --test` can verify every edge case directly.
 */

export interface FirstRunInputs {
  /** Whether `bootFleet()` has finished running `hosts.start(...)`. */
  readonly started: boolean;
  /** Number of visible machine nodes (live connecting/online/offline + fleet + saved). */
  readonly nodeCount: number;
  /** Saved cloud devices in credential storage. */
  readonly savedCount: number;
  /** Cached host inventories in localStorage (`s6.cachedHosts`). */
  readonly cachedCount: number;
}

/**
 * First run shows only after the fleet has booted AND there is no live, saved, or cached machine yet.
 * Before boot completes, returns `false` so server builds with a local bridge never flash First Run.
 */
export function isFirstRun(input: FirstRunInputs): boolean {
  return input.started && input.nodeCount === 0 && input.savedCount === 0 && input.cachedCount === 0;
}
