import type { TabSplit } from "../../lib/model.ts";

/*
 * Slice S5's pure workbench helpers: a per-device display order and pin set, the wording of a
 * close confirmation, the split tree that Herdr's `layout.set_split_ratio` addresses by `path`,
 * the window name that scopes "last pane", and worktree grouping. No React, no socket, so
 * `test/s5-workbench.test.ts` runs them under node.
 */

export interface PaneRectLike {
  paneId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface LayoutLike {
  width: number;
  height: number;
  panes: readonly PaneRectLike[];
  splits?: readonly TabSplit[];
}

/** `ids` with the saved order applied; ids the saved order does not name keep their place, last. */
export function applyOrder(ids: readonly string[], saved: readonly string[]): string[] {
  const position = new Map<string, number>();
  for (const [index, id] of saved.entries()) if (!position.has(id)) position.set(id, index);
  const known = ids.filter((id) => position.has(id)).sort((a, b) => position.get(a)! - position.get(b)!);
  const rest = ids.filter((id) => !position.has(id));
  return [...known, ...rest];
}

/** What to store after a refresh: the current order, with ids that no longer exist dropped. */
export function mergeOrder(ids: readonly string[], saved: readonly string[]): string[] {
  const present = new Set(ids);
  return applyOrder(ids, saved.filter((id) => present.has(id)));
}

/** The saved order after moving `key` by `delta` places (a button or key press, not a drag). */
export function moveKey(ids: readonly string[], saved: readonly string[], key: string, delta: number): string[] {
  const order = mergeOrder(ids, saved);
  const from = order.indexOf(key);
  if (from < 0) return order;
  const to = Math.max(0, Math.min(order.length - 1, from + delta));
  if (to === from) return order;
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved!);
  return order;
}

/** Pinned entries first, each block in its own order (a stable partition). */
export function pinnedFirst<T>(items: readonly T[], keyOf: (item: T) => string, pinned: readonly string[]): T[] {
  const marks = new Set(pinned);
  return [...items.filter((item) => marks.has(keyOf(item))), ...items.filter((item) => !marks.has(keyOf(item)))];
}

export type CloseKind = "pane" | "tab" | "workspace";
export interface CloseFacts {
  title: string;
  id: string;
  /** Agents in a working/blocked state anywhere under this target. */
  activeAgents?: number;
  panes?: number;
  tabs?: number;
}

/**
 * What the confirmation says. A target with a live agent is not a routine close: the text names
 * the agent risk instead of listing processes, so the dialog is honest about what stops.
 */
export function closePrompt(kind: CloseKind, facts: CloseFacts): { title: string; description: string; confirmLabel: string; danger: boolean } {
  const agents = facts.activeAgents ?? 0;
  const agentNote = agents > 0 ? ` ${agents === 1 ? "An agent is" : `${agents} agents are`} running there and will stop.` : "";
  if (kind === "pane") {
    return {
      title: agents > 0 ? "Close pane with a running agent?" : "Close pane?",
      description: `${facts.title} (${facts.id}) will stop, including any processes running there.${agentNote}`,
      confirmLabel: "Close pane",
      danger: true,
    };
  }
  if (kind === "tab") {
    const panes = facts.panes ?? 0;
    return {
      title: agents > 0 ? "Close tab with a running agent?" : "Close tab?",
      description: `${facts.title} (${facts.id}) holds ${panes} pane${panes === 1 ? "" : "s"} that will stop.${agentNote}`,
      confirmLabel: "Close tab",
      danger: true,
    };
  }
  const tabs = facts.tabs ?? 0;
  const panes = facts.panes ?? 0;
  return {
    title: agents > 0 ? "Close workspace with a running agent?" : "Close workspace?",
    description: `${facts.title} (${facts.id}) holds ${tabs} tab${tabs === 1 ? "" : "s"} and ${panes} pane${panes === 1 ? "" : "s"} that will stop.${agentNote}`,
    confirmLabel: "Close workspace",
    danger: true,
  };
}

// ---- Herdr's split tree, read back from the pane rectangles ----

export interface LayoutDivider {
  /** Herdr's `path`: [] is the root split, `false` its first (left/top) child, `true` the second. */
  path: boolean[];
  direction: "right" | "down";
  ratio: number;
  /** The split's own rectangle in the tab's cell space. */
  area: { x: number; y: number; width: number; height: number };
  /** The boundary line: a column for "right", a row for "down". */
  boundary: number;
}

const TOLERANCE = 0.6;

interface Area { x: number; y: number; width: number; height: number }
const spans = (panes: readonly PaneRectLike[], area: Area, axis: "x" | "y"): boolean => {
  const low = axis === "x" ? area.x : area.y;
  const high = low + (axis === "x" ? area.width : area.height);
  let from = Number.POSITIVE_INFINITY;
  let to = Number.NEGATIVE_INFINITY;
  for (const pane of panes) {
    from = Math.min(from, axis === "x" ? pane.x : pane.y);
    to = Math.max(to, (axis === "x" ? pane.x + pane.width : pane.y + pane.height));
  }
  return panes.length > 0 && Math.abs(from - low) < TOLERANCE && Math.abs(to - high) < TOLERANCE;
};

function rootSplit(panes: readonly PaneRectLike[], area: Area): { direction: "right" | "down"; boundary: number; first: PaneRectLike[]; second: PaneRectLike[] } | null {
  const columns = [...new Set(panes.map((pane) => pane.x + pane.width))].sort((a, b) => a - b);
  const rows = [...new Set(panes.map((pane) => pane.y + pane.height))].sort((a, b) => a - b);
  const splitAt = (boundary: number, vertical: boolean) => {
    const first = panes.filter((pane) => (vertical ? pane.x + pane.width : pane.y + pane.height) <= boundary + TOLERANCE);
    const second = panes.filter((pane) => (vertical ? pane.x : pane.y) >= boundary - TOLERANCE);
    return first.length > 0 && second.length > 0 && first.length + second.length === panes.length ? { first, second } : null;
  };
  const candidates: Array<{ direction: "right" | "down"; boundary: number; first: PaneRectLike[]; second: PaneRectLike[] }> = [];
  for (const boundary of columns) {
    const halves = splitAt(boundary, true);
    if (halves && spans(halves.first, area, "y") && spans(halves.second, area, "y") && spans(halves.first.concat(halves.second), area, "y")) {
      candidates.push({ direction: "right", boundary, ...halves });
    }
  }
  if (candidates.length === 1) return candidates[0]!;
  const horizontal: typeof candidates = [];
  for (const boundary of rows) {
    const halves = splitAt(boundary, false);
    if (halves && spans(halves.first, area, "x") && spans(halves.second, area, "x")) {
      horizontal.push({ direction: "down", boundary, ...halves });
    }
  }
  // Two candidates on one axis, or one on each, is a layout this reconstruction will not guess.
  return candidates.length === 0 && horizontal.length === 1 ? horizontal[0]! : null;
}

/**
 * Every split of a tab's layout, addressed the way `layout.set_split_ratio` wants it. Herdr's
 * layouts are guillotine splits, so the root split is the boundary that spans the whole tab; a
 * layout that does not read back that way yields fewer dividers rather than a guessed path.
 */
export function layoutDividers(layout: LayoutLike): LayoutDivider[] {
  // Herdr includes the real tree addresses. Rectangles alone cannot distinguish aligned nested
  // splits or a row of three panes, so only reconstruct for hosts that omit the split metadata.
  if (layout.splits?.length) return layout.splits.map((split) => {
    const { x, y, width, height } = split.area;
    return {
      ...split,
      boundary: split.direction === "right" ? x + Math.round(width * split.ratio) : y + Math.round(height * split.ratio),
    };
  });
  const out: LayoutDivider[] = [];
  const walk = (panes: readonly PaneRectLike[], area: Area, path: boolean[]): void => {
    if (panes.length < 2 || area.width <= 0 || area.height <= 0) return;
    const split = rootSplit(panes, area);
    if (!split) return;
    const ratio = split.direction === "right"
      ? (split.boundary - area.x) / area.width
      : (split.boundary - area.y) / area.height;
    out.push({ path, direction: split.direction, ratio, area: { ...area }, boundary: split.boundary });
    if (split.direction === "right") {
      walk(split.first, { ...area, width: split.boundary - area.x }, [...path, false]);
      walk(split.second, { x: split.boundary, y: area.y, width: area.x + area.width - split.boundary, height: area.height }, [...path, true]);
    } else {
      walk(split.first, { ...area, height: split.boundary - area.y }, [...path, false]);
      walk(split.second, { x: area.x, y: split.boundary, width: area.width, height: area.y + area.height - split.boundary }, [...path, true]);
    }
  };
  walk(layout.panes, { x: 0, y: 0, width: layout.width, height: layout.height }, []);
  return out;
}

export type SplitPreview = { divider: LayoutDivider; ratio: number };

/** Stretch each subtree on its own side of the dragged divider. Leave unrelated panes alone. */
export function previewSplitRect<T extends Area>(rect: T, { divider, ratio }: SplitPreview): T {
  const { area, direction, boundary } = divider;
  const xAxis = direction === "right";
  const axis = xAxis ? "x" : "y";
  const size = xAxis ? "width" : "height";
  const start = rect[axis];
  const end = start + rect[size];
  if (rect.x < area.x || rect.y < area.y || rect.x + rect.width > area.x + area.width || rect.y + rect.height > area.y + area.height) return rect;
  const lo = area[axis];
  const hi = lo + area[size];
  if (boundary <= lo || boundary >= hi || (start < boundary && end > boundary)) return rect;
  const target = lo + area[size] * ratio;
  const map = end <= boundary
    ? (point: number) => lo + (point - lo) * (target - lo) / (boundary - lo)
    : (point: number) => target + (point - boundary) * (hi - target) / (hi - boundary);
  return { ...rect, [axis]: map(start), [size]: map(end) - map(start) };
}

/** The ratio a divider drag asks for: clamped to what Herdr accepts, rounded to 2 decimals. */
export function dragRatio(area: { x: number; y: number; width: number; height: number }, direction: "right" | "down", pointer: { x: number; y: number }): number {
  const extent = direction === "right" ? area.width : area.height;
  if (extent <= 0) return 0.5;
  const offset = (direction === "right" ? pointer.x - area.x : pointer.y - area.y) / extent;
  return Math.round(Math.max(0.1, Math.min(0.9, offset)) * 100) / 100;
}

// ---- the window that restores its pane (C22) ----

const NAME = /^[\w.-]{1,32}$/;

/** `?w=<name>` names the window; without it one storage id is generated per tab session. */
export function windowName(search: string, stored: string | null): string {
  const named = new URLSearchParams(search).get("w")?.trim();
  if (named && NAME.test(named)) return named;
  return stored && NAME.test(stored) ? stored : "default";
}

/** The pane to reopen: only a confirmed inventory may restore one, and only if it still exists. */
export function restoredPane(saved: string | null, valid: readonly string[], inventory: string): string | null {
  if (!saved || inventory !== "current") return null;
  return valid.includes(saved) ? saved : null;
}

// ---- worktrees and repositories (C16, D13) ----

export interface WorktreeRef {
  path: string;
  label: string;
  branch: string | null;
  repoKey: string;
  repoName: string;
  isLinked: boolean;
  workspaceId: string | null;
}

const record = (value: unknown): Record<string, unknown> | null => (typeof value === "object" && value !== null ? value as Record<string, unknown> : null);
const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

/**
 * `worktree.list` rows → the fields the tree groups by. The answer may be wrapped (herdr answers
 * rows directly, some builds wrap them in `worktrees`); anything else yields no rows.
 */
export function worktreesFrom(result: unknown): WorktreeRef[] {
  const root = record(result);
  // Herdr 0.9.5 puts repo_key / repo_name / repo_root on `source`, not on each row inside `worktrees`.
  const source = record(root?.["source"]);
  const rows = Array.isArray(result) ? result : Array.isArray(root?.["worktrees"]) ? root!["worktrees"] as unknown[] : [];
  const out: WorktreeRef[] = [];
  for (const row of rows) {
    const item = record(row);
    const path = item && text(item["path"]);
    if (!item || !path) continue;
    const repoRoot = text(item["repo_root"]) ?? text(source?.["repo_root"]) ?? path;
    out.push({
      path,
      label: text(item["label"]) ?? path,
      branch: text(item["branch"]) ?? null,
      repoKey: text(item["repo_key"]) ?? text(source?.["repo_key"]) ?? repoRoot,
      repoName: text(item["repo_name"]) ?? text(source?.["repo_name"]) ?? repoRoot.split(/[\\/]/).filter(Boolean).at(-1) ?? repoRoot,
      isLinked: item["is_linked_worktree"] === true,
      workspaceId: text(item["open_workspace_id"]) ?? null,
    });
  }
  return out;
}

export interface WorkspaceRow { id: string; label: string }
export interface WorkspaceGroup { key: string; label: string; rows: WorkspaceRow[] }

/**
 * Workspaces grouped by the repository their worktree belongs to; a workspace without a known
 * worktree is listed on its own afterwards. Only the reported link is used — never a guessed path.
 */
export function workspaceGroups(workspaces: readonly WorkspaceRow[], worktrees: readonly WorktreeRef[]): WorkspaceGroup[] {
  const byWorkspace = new Map<string, WorktreeRef>();
  for (const tree of worktrees) if (tree.workspaceId) byWorkspace.set(tree.workspaceId, tree);
  const groups = new Map<string, WorkspaceGroup>();
  const loose: WorkspaceRow[] = [];
  for (const workspace of workspaces) {
    const tree = byWorkspace.get(workspace.id);
    if (!tree) {
      loose.push(workspace);
      continue;
    }
    const group = groups.get(tree.repoKey) ?? { key: tree.repoKey, label: tree.repoName, rows: [] };
    group.rows.push(workspace);
    groups.set(tree.repoKey, group);
  }
  const ordered = [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
  if (loose.length > 0) ordered.push({ key: "", label: "No worktree", rows: loose });
  return ordered;
}

/** The branch line under a workspace row, when a worktree of that workspace reported one. */
export function branchOf(workspaceId: string, worktrees: readonly WorktreeRef[]): string | null {
  const tree = worktrees.find((item) => item.workspaceId === workspaceId && item.branch);
  if (!tree?.branch) return null;
  return tree.isLinked ? `${tree.branch} (worktree)` : tree.branch;
}

// ---- C05: recent folders, kept on this device ----

export const PREF_KEYS = {
  workspaceOrder: "s5.workspaceOrder",
  tabOrder: "s5.tabOrder",
  pinned: "s5.pinned",
  locked: "s5.locked",
  muted: "s5.muted",
  background: "s5.background",
  followFocus: "s5.followFocus",
  /** `worktree.list` is only read when the operator asks for branch lines (D13). */
  branches: "s5.branches",
  recentFolders: "s5.recentFolders",
  lastPane: (window: string) => `s5.lastPane.${window}`,
} as const;

export interface FolderPanes { key: string; cwd?: string; backend: string; id: string; label: string; status: unknown; attachable: boolean }
/** The root a pane's cwd belongs to, for the recent-folders list (C05). */
export function normalizeFolder(path: string): string | null {
  const clean = path.trim().replace(/[\\/]+$/, "");
  return clean.length > 0 ? clean : null;
}

/**
 * The recent folders list after opening `path`: newest first, no duplicates (a case-different
 * spelling on Windows is the same folder), capped at `limit`.
 */
export function pushRecent(list: readonly string[], path: string, limit = 6): string[] {
  const clean = normalizeFolder(path);
  if (!clean) return [...list];
  const key = clean.toLowerCase();
  return [clean, ...list.filter((item) => item.toLowerCase() !== key)].slice(0, limit);
}

/**
 * Folders offered in the New terminal/workspace dialog: the recent list first, then the working
 * directories of panes already open here (deduplicated, never invented). C04 (browsing and
 * creating directories) needs a listing method the schema does not have, so it is not offered.
 */
export function folderChoices(recent: readonly string[], terminals: readonly FolderPanes[], meta: Record<string, { foregroundCwd?: string }>, limit = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (path: string | undefined): void => {
    const clean = path ? normalizeFolder(path) : null;
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };
  for (const path of recent) add(path);
  for (const terminal of terminals) add(meta[terminal.key]?.foregroundCwd ?? terminal.cwd);
  return out.slice(0, limit);
}

