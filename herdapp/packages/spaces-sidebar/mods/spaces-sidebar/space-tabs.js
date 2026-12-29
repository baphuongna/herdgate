// What the Spaces list draws under each space when the layout's Space tabs option is on:
//   off        nothing (the default);
//   tabs       one row per tab of the space (name and its leading program);
//   terminals  those tab rows plus a row for every plain terminal pane, leaving out panes
//              that run an agent (agents have rows of their own) and mod panes.
// A tab whose agents are already listed under the space (Agents option "Under their spaces")
// has no tab row of its own, so the same agents are not listed twice. Pure: the tests run it
// under node.
export const MODES = ["off", "tabs", "terminals"];
export const modeOf = (value) => (MODES.includes(value) ? value : "off");

// A tab's shown name, following herdgate-tabs: a named tab keeps its name; an unnamed tab (or one
// named after its program) reading an agent's live title, when the title says something useful,
// else its leading program's name or "Terminal". Pure; the caller aliases it while names are hidden.
const cleanTitle = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();
export function tabTitle(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog || "Terminal";
  if (!lead?.program?.agent) return base;
  const live = cleanTitle(lead.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

// The pane a tab is known by in a tab row: the first with a program (an agent, a shell,
// anything); null when none of its panes runs one (a mod pane only).
export function leadPane(panes) {
  return (panes ?? []).find((p) => p?.program?.name) ?? null;
}

// The rows under `space`: [{ kind: "tab", tab, lead }, { kind: "term", pane, tab }], tab order.
// `panes`: panes(); `agentTabs`, `agentPanes`: sets of the agents list's tabs and panes.
export function tabsUnder(space, { mode = "off", agentsUnder = false, panes = [], agentTabs = new Set(), agentPanes = new Set() } = {}) {
  if (modeOf(mode) === "off") return [];
  const byTab = new Map();
  for (const p of panes ?? []) {
    if (!p?.tab) continue;
    let list = byTab.get(p.tab);
    if (!list) byTab.set(p.tab, list = []);
    list.push(p);
  }
  const tabs = Array.isArray(space?.tabs) && space.tabs.length
    ? space.tabs
    : [...byTab.keys()].map((id) => ({ id, name: id }));
  const out = [];
  for (const tab of tabs) {
    const own = byTab.get(tab.id) ?? [];
    if (!(agentsUnder && agentTabs.has(tab.id))) {
      const lead = leadPane(own);
      out.push({ kind: "tab", tab, lead });
    }
    if (mode === "terminals") {
      for (const p of own) {
        if (!p.terminal || p.mod || p.program?.agent || agentPanes.has(p.pane)) continue;
        out.push({ kind: "term", pane: p, tab });
      }
    }
  }
  return out;
}
