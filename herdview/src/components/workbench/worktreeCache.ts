import { session } from "@/lib/client/session";
import { worktreesFrom, type WorktreeRef } from "./s5.ts";

/**
 * D13's branch lines, fetched at most once per inventory and shared by every surface that draws
 * them (the Explorer and the status bar). `worktree.list` is a read but a real one, so it is only
 * fetched when the operator turned branch lines on (`s5.branches`); a failed read, a missing
 * backend or no worktree reported leaves the list empty rather than inventing a branch.
 */

const EMPTY: readonly WorktreeRef[] = [];
let rows: readonly WorktreeRef[] = EMPTY;
let fetchedFor: number | null = null;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

const announce = (): void => {
  for (const listener of listeners) listener();
};

export function worktreesSnapshot(): readonly WorktreeRef[] {
  return rows;
}

export function subscribeWorktrees(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The rows for the inventory at `at`; the same snapshot is never fetched twice. */
export function worktreesFor(at: number | null): readonly WorktreeRef[] {
  if (at !== null && at !== fetchedFor && inFlight === null) {
    fetchedFor = at;
    inFlight = (async () => {
      let next: readonly WorktreeRef[] = EMPTY;
      try {
        next = worktreesFrom(await session.listWorktrees());
      } catch {
        next = EMPTY;
      }
      inFlight = null;
      if (next === rows) return;
      rows = next;
      announce();
    })();
  }
  return rows;
}

/** Forget the rows (a disconnect, or branch lines turned off); the next snapshot fetches again. */
export function forgetWorktrees(): void {
  fetchedFor = null;
  inFlight = null;
  if (rows === EMPTY) return;
  rows = EMPTY;
  announce();
}
