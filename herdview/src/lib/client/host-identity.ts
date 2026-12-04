/*
 * Đợt 5: the host a session handle names. `useHost()` hands components a facade that follows the
 * host on screen; `HostProvider` hands the bound host itself. A cache keyed by a session handle must
 * key by the host the handle names, or the session's own invalidations (keyed by itself) never reach
 * a view that holds the facade. This module imports nothing, so `session.ts`'s own helpers can use it.
 */
export const REAL_HOST = Symbol("herdview.realHost");

/** The host behind a handle: the handle itself, or — for the facade — the host it currently follows. */
export function realHost<T extends object>(handle: T): T {
  const real = (handle as Record<symbol, unknown>)[REAL_HOST];
  return (real ?? handle) as T;
}
