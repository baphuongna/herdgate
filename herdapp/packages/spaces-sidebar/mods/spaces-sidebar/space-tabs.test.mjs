import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const { MODES, modeOf, leadPane, tabTitle, tabsUnder } = functionsFrom(
  new URL("./space-tabs.js", import.meta.url), {}, ["MODES", "modeOf", "leadPane", "tabTitle", "tabsUnder"]);

const space = { id: "s1", tabs: [{ id: "t1", name: "login" }, { id: "t2", name: "2" }, { id: "t3", name: "docs" }] };
const panes = [
  { pane: "p1", tab: "t1", terminal: true, program: { name: "Claude Code", agent: true } },
  { pane: "p2", tab: "t2", terminal: true, program: { name: "zsh", shell: true } },
  { pane: "p3", tab: "t2", terminal: true, program: { name: "npm", shell: false } },
  { pane: "p4", tab: "t3", terminal: false, mod: "files" },
];
const tabIds = (list) => Array.from(list, (r) => r.kind === "tab" ? `tab:${r.tab.id}` : `term:${r.pane.pane}`);

test("Space tabs mode lists tab rows, and terminals adds only plain terminal panes", () => {
  assert.deepEqual(Array.from(MODES), ["off", "tabs", "terminals"]);
  assert.equal(modeOf("off"), "off");
  assert.equal(modeOf("tabs"), "tabs");
  assert.equal(modeOf("terminals"), "terminals");
  assert.equal(modeOf("bogus"), "off");
  assert.deepEqual(tabIds(tabsUnder(space, { mode: "off", panes })), []);
  const tabs = tabsUnder(space, { mode: "tabs", panes });
  assert.deepEqual(tabIds(tabs), ["tab:t1", "tab:t2", "tab:t3"]);
  assert.equal(tabs[0].lead.program.name, "Claude Code");
  assert.equal(tabs[1].lead.program.name, "zsh");
  assert.equal(tabs[2].lead, null);
  const all = tabsUnder(space, { mode: "terminals", panes, agentTabs: new Set(["t1"]), agentPanes: new Set(["p1"]) });
  // t2's zsh and npm are plain terminals; the agent pane p1 is left out; t3's mod pane is not a terminal.
  assert.deepEqual(tabIds(all), ["tab:t1", "tab:t2", "term:p2", "term:p3", "tab:t3"]);
  assert.equal(leadPane([]), null);

  // Tab names follow herdgate-tabs: a named tab keeps its name, an unnamed one shows its leading
  // program or the agent's live title when it says something useful.
  assert.equal(tabTitle({ id: "t1", name: "login", named: true }, { program: { name: "Claude", agent: true }, title: "Fix login" }), "login");
  assert.equal(tabTitle({ id: "t2", name: "2", named: false }, { program: { name: "zsh" } }), "zsh");
  assert.equal(tabTitle({ id: "t2", name: "2", named: false }, { terminal: "t9", program: { name: "Claude", agent: true, key: "claude" }, title: "✳ Fix login" }), "Fix login");
  assert.equal(tabTitle({ id: "t2", name: "2", named: false }, { terminal: "t9", program: { name: "Claude", agent: true, key: "claude" }, title: "/repo/api" }), "Claude");
  assert.equal(tabTitle({ id: "t3", name: "3", named: false }, null), "Terminal");
});

test("Under their spaces skips the tab row of a tab whose agents are already listed there", () => {
  const rows = tabsUnder(space, {
    mode: "terminals", agentsUnder: true, panes,
    agentTabs: new Set(["t1"]), agentPanes: new Set(["p1"]),
  });
  // t1's tab row is gone, its agent pane is not repeated, its plain terminals would still show.
  assert.deepEqual(tabIds(rows), ["tab:t2", "term:p2", "term:p3", "tab:t3"]);
  // Without agents under spaces, every tab keeps its row.
  const plain = tabsUnder(space, { mode: "tabs", agentsUnder: false, panes, agentTabs: new Set(["t1"]) });
  assert.deepEqual(tabIds(plain), ["tab:t1", "tab:t2", "tab:t3"]);
});
