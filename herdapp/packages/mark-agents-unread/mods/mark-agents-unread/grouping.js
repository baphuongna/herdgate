// How the agents list gathers its agents besides priority and by space: by the sidebar folder that
// holds the agent's space (spaces-sidebar's shared "space.folders"), or by a name prefix such as
// PR-12, INS-4 or PLAT-work. Adapted from better-sidebar's views/agents.js (Apache-2.0, Copyright
// 2026 Tawsif Aqib). Pure: the tests run it under node with a stub model.

// PR-12, INS-4 and PLAT-work, also after a folder such as feature/INS-4: capitals need nothing
// more, while lower case needs a number so herdr-mods is no prefix.
const PREFIX = /(?:^|\/)(?:([A-Z][A-Z0-9]*)-\S|([A-Za-z][A-Za-z0-9]*)-\d)/;
export function namePrefix(...names) {
  for (const name of names) {
    const match = PREFIX.exec(name ?? "");
    if (match) return (match[1] ?? match[2]).toUpperCase();
  }
  return null;
}

const isFolder = (e) => e !== null && typeof e === "object";
const clean = (name) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || "Folder";

// Space id -> { id, label } of the folder holding it, ancestors first ("Work / Clients"), from the
// sidebar's model: `raw` is shared "space.folders", `parentsRaw` shared "space.folders.parents".
// A folder split across machines by the sidebar's load() keeps whichever entry names the space.
export function folderLabels(raw, parentsRaw) {
  const folders = new Map();
  for (const e of Array.isArray(raw?.root) ? raw.root : []) {
    if (isFolder(e) && typeof e.id === "string" && e.id !== "" && !folders.has(e.id)) folders.set(e.id, e);
  }
  const parents = {};
  if (isFolder(parentsRaw)) for (const [id, p] of Object.entries(parentsRaw)) {
    if (folders.has(id) && folders.has(p) && folders.get(id).on === folders.get(p).on) parents[id] = p;
  }
  const labelOf = (f) => {
    const names = [];
    const seen = new Set();
    for (let at = f, n = 0; at && n <= folders.size; at = folders.get(parents[at.id]), n++) {
      if (seen.has(at.id)) break;
      seen.add(at.id);
      names.unshift(clean(at.name));
    }
    return names.join(" / ");
  };
  const out = new Map();
  for (const f of folders.values()) {
    for (const s of Array.isArray(f.spaces) ? f.spaces : []) {
      if (typeof s === "string" && s !== "" && !out.has(s)) out.set(s, { id: f.id, label: labelOf(f) });
    }
  }
  return out;
}

// How `sort` names an agent's group: { id, label }.
//   folder: the sidebar folder holding its space, else its space (as "grouped" shows it);
//   parent: the main space of its repo (spaces-sidebar's shared `agents.spaceParents`), else its space;
//   prefix: the name prefix of its space or tab, else "No prefix".
// `tabName(a)`: the tab/row label, from agent-row.js's labelsOf(). `folderOf(space)`: folderLabels()'s entry.
// `parentOf(space)`: { key, label } from shared `agents.spaceParents`.
export function groupInfo(a, sort, { folderOf = () => null, tabName = () => "", parentOf = () => null } = {}) {
  if (sort === "folder") {
    const f = folderOf(a.space);
    return f
      ? { id: `folder-${f.id}`, label: f.label }
      : { id: `sp-${a.space}`, label: a.space_name || "" };
  }
  if (sort === "parent") {
    const p = parentOf(a.space);
    return p ? { id: `repo-${p.key}`, label: p.label } : { id: `sp-${a.space}`, label: a.space_name || "" };
  }
  if (sort === "prefix") {
    const p = namePrefix(a.space_name, tabName(a));
    return p ? { id: `prefix-${p}`, label: `${p}-` } : { id: "prefix-none", label: "No prefix" };
  }
  return { id: `sp-${a.space}`, label: a.space_name || "" };
}

// The agents with the same group next to each other, in the order groups are drawn: alphabetically
// by label, "No prefix" last. Other sorts keep the order the list came in.
export function gatherGroups(list, info, sort) {
  const groups = new Map();
  for (const a of list) {
    const g = info(a);
    const at = groups.get(g.id);
    if (at) at.agents.push(a);
    else groups.set(g.id, { ...g, agents: [a] });
  }
  let entries = [...groups.values()];
  if (sort === "folder" || sort === "parent" || sort === "prefix") {
    entries.sort((x, y) => {
      const nx = x.id === "prefix-none" ? 1 : 0, ny = y.id === "prefix-none" ? 1 : 0;
      return nx - ny || x.label.localeCompare(y.label, undefined, { sensitivity: "base" })
        || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
    });
  }
  return entries.flatMap((g) => g.agents);
}
