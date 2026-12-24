import test from "node:test";
import assert from "node:assert/strict";
import { events, functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const tabs = functionsFrom(new URL("./sidebar-tabs.js", import.meta.url), {}, ["KEY", "TABS", "tabOf", "wanted", "plan", "upgradeLayout"]);
const plain = (value) => JSON.parse(JSON.stringify(value));
const tree = (spaces, agents) => ({ id: "root", children: [{ id: "sidebar-lists", children: [
  { id: "spaces", type: "block", ...(spaces ? { size: spaces } : {}) },
  { id: "agents", type: "block", ...(agents ? { size: agents } : {}) },
] }] });

test("the shared tab choice falls back to Spaces and knows its two values", () => {
  assert.equal(tabs.KEY, "sidebar.tab");
  assert.deepEqual(plain(tabs.TABS), ["spaces", "agents"]);
  assert.equal(tabs.tabOf(undefined), "spaces");
  assert.equal(tabs.tabOf("spaces"), "spaces");
  assert.equal(tabs.tabOf("agents"), "agents");
  assert.equal(tabs.tabOf("nonsense"), "spaces");
});

test("a tab asks for its own block to fill the column and the other to keep 0 px, active first", () => {
  assert.deepEqual(plain(tabs.wanted("spaces", false)), { spaces: { weight: 1 }, agents: { px: 0 } });
  assert.deepEqual(plain(tabs.wanted("agents", false)), { agents: { weight: 1 }, spaces: { px: 0 } });
  assert.deepEqual(Object.keys(tabs.wanted("agents", false)), ["agents", "spaces"]);
  // The rail has room for both lists only: they split the height and no tab bar is drawn.
  assert.deepEqual(plain(tabs.wanted("agents", true)), { spaces: { weight: 1 }, agents: { weight: 1 } });
  assert.deepEqual(plain(tabs.wanted("spaces", true)), { spaces: { weight: 1 }, agents: { weight: 1 } });
});

test("plan resizes only the blocks that differ, growing the new tab before zeroing the old one", () => {
  // Switching from Spaces (spaces weight 1, agents 0 px) to Agents.
  assert.deepEqual(plain(tabs.plan("agents", false, tree({ weight: 1 }, { px: 0 }))), [
    { id: "agents", weight: 1 },
    { id: "spaces", px: 0 },
  ]);
  // Already in shape: nothing to run.
  assert.deepEqual(plain(tabs.plan("spaces", false, tree({ weight: 1 }, { px: 0 }))), []);
  // A divider drag left weights on both: the inactive block goes to 0 px, the active stays as it is.
  assert.deepEqual(plain(tabs.plan("spaces", false, tree({ px: 300 }, { px: 200 }))), [
    { id: "spaces", weight: 1 },
    { id: "agents", px: 0 },
  ]);
  // On the rail, a 0 px block is opened back to its share of the height.
  assert.deepEqual(plain(tabs.plan("spaces", true, tree({ weight: 1 }, { px: 0 }))), [{ id: "agents", weight: 1 }]);
  // A layout without these blocks is left alone.
  assert.deepEqual(plain(tabs.plan("spaces", false, { id: "root", children: [] })), []);
});

function keepEnv({ tree, options, tab = "spaces", checking = false }) {
  let current = tree;
  const runs = [], state = { [tabs.KEY]: tab };
  const api = functionsFrom(new URL("./sidebar-tabs.js", import.meta.url), {
    layout: () => current,
    layoutOptions: () => options,
    checking: () => checking,
    shared: (key) => state[key],
    setShared: (key, value) => { state[key] = value; },
    run: (name, args) => { runs.push({ name, args: plain(args) }); },
  }, ["KEY", "keep", "pick", "apply"]);
  return { api, runs, state, holder: {} };
}

test("pick saves the tab and resizes the new active block before zeroing the old one", () => {
  const env = keepEnv({ tree: tree({ weight: 1 }, { px: 0 }), options: { agents: "tabs" } });
  env.api.pick("agents", false);
  assert.equal(env.state["sidebar.tab"], "agents");
  assert.deepEqual(env.runs, [
    { name: "layout.resize", args: { id: "agents", weight: 1 } },
    { name: "layout.resize", args: { id: "spaces", px: 0 } },
  ]);
});

test("keep resizes a mismatched pair after the draw and leaves the holder unlocked", async () => {
  const { cx, settle } = events();
  const env = keepEnv({ tree: tree({ weight: 1 }, { px: 0 }), options: { agents: "tabs" }, tab: "agents" });
  env.api.keep(cx, env.holder, "agents", false);
  assert.equal(env.holder.tabSyncing, true);
  await settle();
  assert.deepEqual(env.runs, [{ name: "layout.resize", args: { id: "agents", weight: 1 } }, { name: "layout.resize", args: { id: "spaces", px: 0 } }]);
  assert.equal(env.holder.tabSyncing, false);
});

test("keep does nothing while a check is running and adds no step when the blocks already fit", async () => {
  const { cx, settle } = events();
  const checking = keepEnv({ tree: tree({ weight: 1 }, { px: 0 }), options: { agents: "tabs" }, checking: true });
  checking.api.keep(cx, checking.holder, "spaces", false);
  await settle();
  assert.deepEqual(checking.runs, []);
  assert.equal(checking.holder.tabSyncing, undefined);
  const fitting = keepEnv({ tree: tree({ weight: 1 }, { px: 0 }), options: { agents: "tabs" } });
  fitting.api.keep(cx, fitting.holder, "spaces", false);
  await settle();
  assert.deepEqual(fitting.runs, []);
  assert.equal(fitting.holder.tabSyncing, undefined);
});

test("leaving tabs clears a tab-click 0 px in list, but never the agents block owned by spaces", async () => {
  const { cx, settle } = events();
  const list = keepEnv({ tree: tree({ px: 0 }, { px: 0 }), options: { agents: "list" } });
  list.api.keep(cx, list.holder, "spaces", false);
  await settle();
  assert.deepEqual(list.runs, [
    { name: "layout.resize", args: { id: "spaces", weight: 1 } },
    { name: "layout.resize", args: { id: "agents", weight: 1 } },
  ]);
  const spaces = keepEnv({ tree: tree({ px: 0 }, { px: 0 }), options: { agents: "spaces" } });
  spaces.api.keep(cx, spaces.holder, "spaces", false);
  await settle();
  assert.deepEqual(spaces.runs, [{ name: "layout.resize", args: { id: "spaces", weight: 1 } }]);
});

const oldLayout = (extra = {}) => `${JSON.stringify({
  options: {
    agents: {
      kind: "choice",
      label: "Agents",
      description: "Where agents are listed: in a list of their own under the spaces, or under each space.",
      default: "list",
      choices: [{ value: "list", label: "Separate list" }, { value: "spaces", label: "Under their spaces" }],
      set: { spaces: { agents: { size: { px: 0 }, min: 0 }, "sidebar-lists": { divider: null } } },
    },
  },
  children: [{ id: "sidebar", type: "column", children: [{
    id: "sidebar-lists", type: "column", children: [
      { id: "spaces", type: "block", content: { mod: "spaces-sidebar" } },
      { id: "agents", type: "block", content: { mod: "mark-agents-unread" } },
    ],
  }] }],
  ...extra,
}, null, 2)}\n`;

test("an old bundled layout gains the tab choice, default and set sizes without losing the rest", () => {
  const raw = oldLayout({ toast: "toast-names" });
  const out = tabs.upgradeLayout(raw);
  assert.equal(typeof out, "string");
  const tree = JSON.parse(out);
  assert.equal(tree.toast, "toast-names");
  const agents = tree.options.agents;
  assert.equal(agents.default, "tabs");
  assert.deepEqual(agents.choices.map((c) => c.value), ["tabs", "list", "spaces"]);
  assert.deepEqual(plain(agents.set.tabs), {
    spaces: { min: 0 }, agents: { min: 0 }, "sidebar-lists": { divider: null },
  });
  assert.deepEqual(plain(agents.set.spaces), { agents: { size: { px: 0 }, min: 0 }, "sidebar-lists": { divider: null } });
  // Already upgraded or unrelated layouts are left alone.
  assert.equal(tabs.upgradeLayout(out), null);
  assert.equal(tabs.upgradeLayout("{not json"), null);
  assert.equal(tabs.upgradeLayout(JSON.stringify({ options: {} })), null);
  const other = JSON.parse(raw);
  other.children[0].children[0].children[0].content.mod = "other-sidebar";
  assert.equal(tabs.upgradeLayout(JSON.stringify(other)), null);
});

function healEnv({ raw = oldLayout(), checking = false, failRead = false, failWrite = false, state = { layout: "herdgate-mods" } } = {}) {
  const reads = [], writes = [];
  const api = functionsFrom(new URL("./sidebar-tabs.js", import.meta.url), {
    shared: (k) => state[k],
    checking: () => checking,
    appHome: () => "/home/herdr",
    readTextFile: async (path) => { reads.push(path); if (failRead) throw new Error("no"); return raw; },
    writeTextFile: async (path, text, expected) => { writes.push({ path, text, expected }); if (failWrite) throw new Error("no"); return null; },
  }, ["healLayout"]);
  return { api, reads, writes };
}

test("healLayout writes an old layout through compare-and-swap and stays quiet otherwise", async () => {
  const env = healEnv();
  assert.equal(await env.api.healLayout(), true);
  assert.deepEqual(env.reads, ["/home/herdr/layouts/herdgate-mods.json"]);
  assert.equal(env.writes.length, 1);
  assert.equal(env.writes[0].path, "/home/herdr/layouts/herdgate-mods.json");
  assert.equal(env.writes[0].expected, oldLayout());
  assert.equal(JSON.parse(env.writes[0].text).options.agents.default, "tabs");
  // New layout: no write. A check, a failed read, a failed write or a missing layout name: false.
  const fresh = healEnv({ raw: JSON.stringify({ options: { agents: { choices: [{ value: "tabs" }] } } }) });
  assert.equal(await fresh.api.healLayout(), false);
  assert.equal(fresh.writes.length, 0);
  const checked = healEnv({ checking: true });
  assert.equal(await checked.api.healLayout(), false);
  assert.equal(checked.reads.length, 0);
  assert.equal(await healEnv({ failRead: true }).api.healLayout(), false);
  assert.equal(await healEnv({ failWrite: true }).api.healLayout(), false);
  const unnamed = healEnv({ state: {} });
  assert.equal(await unnamed.api.healLayout(), false);
  assert.equal(unnamed.reads.length, 0);
});
