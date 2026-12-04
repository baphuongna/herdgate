import type { HostSession } from "@/lib/client/hosts";
import { realHost } from "@/lib/client/host-identity";
import { worktreesFrom, type WorktreeRef } from "./s5.ts";

/**
 * D13's branch lines, fetched at most once per inventory and shared by every surface that draws
 * them (the Explorer and the status bar). `worktree.list` is a read but a real one, so it is only
 * fetched when the operator turned branch lines on (`s5.branches`); a failed read, a missing
 * backend or no worktree reported leaves the list empty rather than inventing a branch.
 *
 * One cache per host (Đợt 5): the worktrees of two machines never mix, and a host that leaves the
 * fleet takes its rows with it.
 */

type Reader = Pick<HostSession, "listWorktrees">;
type Store = { rows: readonly WorktreeRef[]; fetchedFor: number | null; inFlight: Promise<void> | null; listeners: Set<() => void> };
const EMPTY: readonly WorktreeRef[] = [];
const stores = new WeakMap<Reader, Store>();

// Keyed by the host itself: the Explorer holds the bound host, the status bar the facade.
function storeOf(session: Reader): Store {
  const key = realHost(session);
  let store = stores.get(key);
  if (!store) {
    store = { rows: EMPTY, fetchedFor: null, inFlight: null, listeners: new Set<() => void>() };
    stores.set(key, store);
  }
  return store;
}

const announce = (store: Store): void => {
  for (const listener of store.listeners) listener();
};

export function worktreesSnapshot(session: Reader): readonly WorktreeRef[] {
  return storeOf(session).rows;
}

export function subscribeWorktrees(session: Reader, listener: () => void): () => void {
  const store = storeOf(session);
  store.listeners.add(listener);
  return () => { store.listeners.delete(listener); };
}

/** The rows for the inventory at `at`; the same snapshot is never fetched twice. */
export function worktreesFor(session: Reader, at: number | null): readonly WorktreeRef[] {
  const store = storeOf(session);
  if (at !== null && at !== store.fetchedFor && store.inFlight === null) {
    store.fetchedFor = at;
    store.inFlight = (async () => {
      let next: readonly WorktreeRef[] = EMPTY;
      try {
        next = worktreesFrom(await realHost(session).listWorktrees());
      } catch {
        next = EMPTY;
      }
      store.inFlight = null;
      if (next === store.rows) return;
      store.rows = next;
      announce(store);
    })();
  }
  return store.rows;
}

/** Forget the rows (a disconnect, or branch lines turned off); the next snapshot fetches again. */
export function forgetWorktrees(session: Reader): void {
  const store = storeOf(session);
  store.fetchedFor = null;
  store.inFlight = null;
  if (store.rows === EMPTY) return;
  store.rows = EMPTY;
  announce(store);
}
