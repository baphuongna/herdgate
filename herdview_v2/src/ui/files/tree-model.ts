/*
 * The Files head row's two controls as plain functions — no React, no host, nothing to render.
 *
 * `useListings` answers a folder once and keeps it; sorting and filtering are views over that answer, so
 * neither costs an `fs.list`. Kept out of `FileTree.tsx` so `node --test` can pin them without a browser
 * or a bundled React (the same split as `explorer-model.ts` against `MoreSpaces.tsx`).
 */
// Relative on purpose: `node --test` loads this file directly (no Vite alias), the same way it loads
// `lib/client/explorer-model.ts`.
import type { FsEntry } from "../../lib/protocol/fs.ts";
import { joinPath } from "../../lib/client/files.ts";
import type { Listing } from "./useFiles.ts";

/** One direction for the listing's own order: the adapter already answers folders first, by name. */
export type TreeSort = "name" | "name-desc";

/**
 * The entries to draw, in the head row's order (local, nothing asked of the host). Sorting is separate from
 * filtering on purpose: a plain name test here would drop a folder whose *contents* match, before
 * `matchesDeep` ever sees it.
 */
export function shownEntries(entries: readonly FsEntry[], sort: TreeSort): FsEntry[] {
  // Folders stay above files in both directions: a sort that mixed them would undo the adapter's own order.
  return [...entries].sort((a, b) => {
    if ((a.kind === "dir") !== (b.kind === "dir")) return a.kind === "dir" ? -1 : 1;
    const byName = a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
    return sort === "name-desc" ? -byName : byName;
  });
}

/**
 * True when `entry` (or, for a folder, anything loaded under it) matches `filter`. A folder that holds a
 * match stays in the tree so the match is reachable without opening a closed parent blind.
 *
 * A folder whose listing has not arrived yet stays too: `useListings` loads lazily, so its contents are
 * unknown, and hiding it would answer "no match" for a subtree nobody has looked at. The filter narrows
 * as folders open — what it can honestly say about is what has been read.
 */
export function matchesDeep(entry: FsEntry, dir: string, listings: Readonly<Record<string, Listing>>, filter: string): boolean {
  const needle = filter.trim().toLowerCase();
  if (needle === "") return true;
  if (entry.name.toLowerCase().includes(needle)) return true;
  if (entry.kind !== "dir") return false;
  const listing = listings[joinPath(dir, entry.name)];
  if (!listing || listing.phase !== "ready") return true;
  return listing.data.entries.some((child) => matchesDeep(child, joinPath(dir, entry.name), listings, filter));
}

/** How many of `entries` survive the head row's filter — the count the head row prints. */
export function matchCount(entries: readonly FsEntry[], dir: string, listings: Readonly<Record<string, Listing>>, filter: string): number {
  return filter.trim() === "" ? entries.length : entries.filter((entry) => matchesDeep(entry, dir, listings, filter)).length;
}
