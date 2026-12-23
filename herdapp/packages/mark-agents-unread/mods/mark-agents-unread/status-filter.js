// The agents list's quick status filter (shared `agents.filter.status`): All, or only agents in one
// of the list's sections (Needs you, Done, Working, Idle). A click on the active chip goes back to
// All. Counts are taken before the status filter itself, so every chip keeps its number. Pure: the
// tests run it under node.
export const KEY = "agents.filter.status";

export const CHIPS = [
  { id: "", label: "All" },
  { id: "blocked", label: "Needs you" },
  { id: "done", label: "Done" },
  { id: "working", label: "Working" },
  { id: "idle", label: "Idle" },
];
const IDS = new Set(CHIPS.map((c) => c.id).filter(Boolean));

export const statusOf = (value) => (IDS.has(value) ? value : "");

export function counts(list) {
  const out = { blocked: 0, done: 0, working: 0, idle: 0 };
  for (const a of list ?? []) if (Object.hasOwn(out, a.status)) out[a.status]++;
  return out;
}

export function filter(list, id) {
  const status = statusOf(id);
  return status ? (list ?? []).filter((a) => a.status === status) : list ?? [];
}
