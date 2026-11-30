import { branchOf, pinnedFirst, workspaceGroups, type WorktreeRef } from "./s5.ts";

/** The catalog tree's row shape, structurally: the app's rows carry React nodes in `meta`. */
export interface TreeRow {
  id: string;
  label: string;
  meta?: unknown;
  children?: TreeRow[];
}

/**
 * Slice S5's Explorer marks, as data: what `WorkspaceTree` should draw for a row and in what
 * order. Nothing is inferred — a mark is a key in the device's own preference, a background
 * workspace is one whose own label carries `role=background`, a branch comes from `worktree.list`,
 * and a not-restored pane is one Herdr gave a `restore_error`.
 */

const WORKSPACE = "ws:";

export interface TreeMarks {
  pinned: readonly string[];
  background: readonly string[];
}

export interface RowMarks {
  pinned: boolean;
  background: boolean;
  branch: string | null;
  notRestored: string | null;
}

export function isBackground(node: TreeRow, marked: readonly string[]): boolean {
  if (!node.id.startsWith(WORKSPACE)) return false;
  const label = `${node.label} ${typeof node.meta === "string" ? node.meta : ""}`.toLowerCase();
  return marked.includes(node.id) || /\brole\s*=\s*["']?background\b/.test(label);
}

/** The marks for one row; `meta` is the row's own text, when it is a string. */
export function rowMarks(node: TreeRow, marks: TreeMarks, worktrees: readonly WorktreeRef[], restoreErrors: Readonly<Record<string, string>> = {}): RowMarks {
  const workspace = node.id.startsWith(WORKSPACE) ? node.id.slice(WORKSPACE.length) : null;
  return {
    pinned: marks.pinned.includes(node.id),
    background: isBackground(node, marks.background),
    branch: workspace ? branchOf(workspace, worktrees) : null,
    // A row id is `backend:id`; Herdr keys its reason by the bare pane id.
    notRestored: restoreErrors[node.id] ?? restoreErrors[node.id.slice(node.id.indexOf(":") + 1)] ?? null,
  };
}

/**
 * Background workspaces leave the normal list and become one separate branch (D16). Every row is
 * kept: this is a view of the same inventory, not a filter, so nothing disappears silently.
 */
export function splitBackground(tree: readonly TreeRow[], marked: readonly string[], label = "Background workspaces"): TreeRow[] {
  const background = tree.filter((node) => isBackground(node, marked));
  if (background.length === 0) return [...tree];
  const normal = tree.filter((node) => !isBackground(node, marked));
  return [...normal, { id: "s5:background", label, meta: `${background.length}`, children: background }];
}

/**
 * C16: workspace rows grouped under the repository their worktree belongs to, when Herdr's
 * `worktree.list` names that link. Rows are kept in the order they arrived, so a device order and
 * a pin still read the same inside each group; a workspace with no reported worktree stays at the
 * top level rather than being filed under a guessed repository.
 */
export function groupByRepository(tree: readonly TreeRow[], worktrees: readonly WorktreeRef[]): TreeRow[] {
  if (worktrees.length === 0) return [...tree];
  const workspaces = tree.filter((node) => node.id.startsWith(WORKSPACE));
  if (workspaces.length === 0) return [...tree];
  const groups = workspaceGroups(
    workspaces.map((node) => ({ id: node.id.slice(WORKSPACE.length), label: node.label })),
    worktrees,
  );
  if (groups.every((group) => group.key === "")) return [...tree];
  const byId = new Map(workspaces.map((node) => [node.id.slice(WORKSPACE.length), node]));
  // A group takes the place of its first row, so the device's own order still decides what is first.
  const arrival = new Map(workspaces.map((node, index) => [node.id.slice(WORKSPACE.length), index]));
  const firstOf = (group: { rows: Array<{ id: string }> }): number =>
    Math.min(...group.rows.map((row) => arrival.get(row.id) ?? Number.MAX_SAFE_INTEGER));
  const ordered = [...groups].sort((a, b) => firstOf(a) - firstOf(b));
  const grouped: TreeRow[] = [];
  for (const group of ordered) {
    const rows = group.rows.map((row) => byId.get(row.id)).filter((node): node is TreeRow => node !== undefined);
    if (rows.length === 0) continue;
    if (group.key === "") { grouped.push(...rows); continue; }
    grouped.push({ id: `s5:repo:${group.key}`, label: group.label, meta: `${rows.length}`, children: rows });
  }
  // Everything that is not a workspace row (a Herdr-core branch, the background branch) keeps its place.
  const rest = tree.filter((node) => !node.id.startsWith(WORKSPACE));
  return [...grouped, ...rest];
}

/** Pinned workspaces first, in their own order, then everything else as the inventory ordered it. */
export function orderWithPins(tree: readonly TreeRow[], pinned: readonly string[]): TreeRow[] {
  const isPinnedWorkspace = (node: TreeRow): boolean => node.id.startsWith(WORKSPACE) && pinned.includes(node.id);
  const pinnedRows = pinnedFirst(tree.filter(isPinnedWorkspace), (node) => node.id, pinned);
  if (pinnedRows.length === 0) return [...tree];
  return [...tree.filter((node) => !isPinnedWorkspace(node)), ...pinnedRows];
}
