/*
 * Ticket 16: the git branch a pane's folder is on, for the sidebar's second line.
 *
 * herdr answers `worktree.list` for a folder (`cwd`); a folder outside a work tree is an error, which
 * is remembered as "no branch". Each folder is asked at most once per `TTL_MS` per host, and only
 * while a sidebar asks for it, so a fleet of shells costs one read a minute per distinct folder.
 * One cache per host: two machines' folders never mix.
 */
import { repoForCwd } from "../../lib/client/git.ts";
import { worktreesFrom } from "../../ui/workbench/s5.ts";

export const TTL_MS = 60_000;

export interface BranchReader {
  rpc(backend: "tui", method: "worktree.list", params: Record<string, unknown>): Promise<unknown>;
}

type Entry = { branch: string | null; at: number; inFlight: boolean };
type Store = { entries: Map<string, Entry>; listeners: Set<() => void>; version: number };

const stores = new WeakMap<object, Store>();

function storeOf(host: object): Store {
  let store = stores.get(host);
  if (!store) {
    store = { entries: new Map(), listeners: new Set(), version: 0 };
    stores.set(host, store);
  }
  return store;
}

/** The branch of the work tree holding `cwd`, from the answer to `worktree.list` for it. */
export function branchFrom(result: unknown, cwd: string): string | null {
  const trees = worktreesFrom(result);
  const path = repoForCwd(trees, cwd);
  return trees.find((tree) => tree.path === path)?.branch ?? null;
}

export function subscribeBranches(host: object, listener: () => void): () => void {
  const store = storeOf(host);
  store.listeners.add(listener);
  return () => { store.listeners.delete(listener); };
}

/** A number that changes whenever a branch arrives (for useSyncExternalStore). */
export function branchesVersion(host: object): number {
  return storeOf(host).version;
}

/** The known branch for `cwd` (null while unknown or outside git); starts a read when it is stale. */
export function branchOf(host: BranchReader & object, cwd: string, now = Date.now()): string | null {
  const store = storeOf(host);
  const entry = store.entries.get(cwd);
  if (entry && (entry.inFlight || now - entry.at < TTL_MS)) return entry.branch;
  const next: Entry = { branch: entry?.branch ?? null, at: now, inFlight: true };
  store.entries.set(cwd, next);
  void host.rpc("tui", "worktree.list", { cwd }).then(
    (result) => branchFrom(result, cwd),
    () => null,
  ).then((branch) => {
    next.inFlight = false;
    next.at = Date.now();
    if (branch === next.branch) return;
    next.branch = branch;
    store.version++;
    for (const listener of store.listeners) listener();
  });
  return next.branch;
}
