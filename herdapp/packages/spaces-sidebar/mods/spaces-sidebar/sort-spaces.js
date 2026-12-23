// Spaces order and recent-change stamps for the sidebar (shared `spaces.sort`,
// localStorage `spaces.changed`). Sorting is only a view: it never writes Herdr's
// real order (that stays manual, the one dragging changes). Adapted from
// views/spaces.js in better-sidebar (Apache-2.0, Copyright 2026 Tawsif Aqib).

export const SORT_KEY = "spaces.sort";
export const CHANGED_KEY = "spaces.changed";
// A tab gone this long is dropped from the recent record.
export const CHANGED_KEEP_MS = 30 * 86400000;

// Picked beside New space and kept in shared state, like the agents' sort.
export const SPACE_SORTS = [
  { id: "manual", label: "Manual", icon: "grip-vertical" },
  { id: "recent", label: "Recent", icon: "clock" },
  { id: "name", label: "Name", icon: "arrow-down-a-z" },
];

export function sortOf(id) {
  return SPACE_SORTS.find((s) => s.id === id) ?? SPACE_SORTS[0];
}

const cleanState = (s) => (s === "done" ? "idle" : (s ?? null));

// Reads the saved stamp record; malformed entries are dropped.
export function readChanged(raw) {
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const out = {};
    for (const [id, entry] of Object.entries(value)) {
      if (entry && typeof entry === "object" && Number.isFinite(entry.at)) out[id] = { s: cleanState(entry.s), at: entry.at };
    }
    return out;
  } catch {
    return {};
  }
}

// Stamps tabs whose state changed (`now`), keeping the last state and time per tab id.
// A tab seen for the first time starts at Herdr's own stamp (`changed_at`/`working_since`),
// else 0. Done and idle count as one: looking at a finished space changes nothing in it.
// Returns the next record and whether anything changed (write localStorage only then).
export function trackChanged(previous, sp, now) {
  const next = { ...(previous ?? {}) };
  let changed = false;
  const listed = new Set();
  for (const w of sp ?? []) {
    for (const tab of w.tabs ?? []) {
      if (!tab?.id) continue;
      listed.add(tab.id);
      const state = cleanState(tab.status);
      const was = next[tab.id];
      if (was && was.s === state) continue;
      const at = was ? now : Math.max(0, tab.changed_at ?? 0, tab.working_since ?? 0);
      next[tab.id] = { s: state, at };
      changed = true;
    }
  }
  if (!changed) return { changed: false, next: previous ?? {} };
  for (const [id, entry] of Object.entries(next)) {
    if (!listed.has(id) && now - (entry?.at ?? 0) > CHANGED_KEEP_MS) delete next[id];
  }
  return { changed: true, next };
}

// When anything in a space last changed, or 0 when nothing is known.
export function sinceOf(w, changed) {
  return Math.max(0, ...(w?.tabs ?? []).map((tab) => changed?.[tab.id]?.at ?? 0));
}

// The rows of a tree in draw order: a folder's subfolders before its spaces, worktrees
// right after their main space. Returns the space rows ({ w, ... }).
export function flatNodes(top) {
  const spread = (e) => (e.f
    ? [...(e.subs ?? []).flatMap(spread), ...(e.members ?? []).flatMap(spread)]
    : [e.r, ...(e.kids ?? [])]);
  return (top ?? []).flatMap(spread);
}

// The tree with spaces sorted inside their containers by `sortId`: each folder's spaces,
// and the loose root spaces (folders stay where they are). Worktrees travel under their
// main space and a group goes by the main space's key (latest change of the group for
// Recent). Name is case-insensitive; ties keep the model's order. Manual returns `top`.
// `frozen` (a Map of space id -> rank from the last drawn order) holds that order still
// while a row is pressed, so the row under the pointer doesn't move; unseen ids go last.
export function sortTree(top, sortId, since = () => 0, label = (w) => w?.name ?? "", frozen = null) {
  if (sortId !== "recent" && sortId !== "name") return top ?? [];
  const order = (nodes) => {
    if (!nodes || nodes.length < 2) return nodes ?? [];
    const keyed = nodes.map((n, i) => ({
      n, i,
      name: String(label(n.r.w) ?? ""),
      at: Math.max(0, ...[n.r, ...(n.kids ?? [])].map((r) => since(r.w) ?? 0)),
    }));
    if (frozen) {
      const rank = (n) => frozen.get(n.r.w.id) ?? Number.MAX_SAFE_INTEGER;
      keyed.sort((a, b) => rank(a.n) - rank(b.n) || a.i - b.i);
    } else if (sortId === "name") keyed.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.i - b.i);
    else keyed.sort((a, b) => b.at - a.at || a.i - b.i);
    return keyed.map((k) => k.n);
  };
  const folder = (e) => ({ ...e, subs: (e.subs ?? []).map(folder), members: order(e.members) });
  const out = [];
  let run = [];
  const flush = () => { if (run.length) out.push(...order(run)); run = []; };
  for (const e of top ?? []) {
    if (e.f) { flush(); out.push(folder(e)); }
    else run.push(e);
  }
  flush();
  return out;
}
