// node --test packages/jira/mods/jira/place.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const layout = JSON.parse(readFileSync(new URL("../../../../layouts/herdgate-mods.json", import.meta.url), "utf8"));
const source = new URL("./place.js", import.meta.url);
const plain = (x) => JSON.parse(JSON.stringify(x));
const find = (node, id) => {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const match = find(child, id);
    if (match) return match;
  }
};
// The host as place.js uses it: the layout, the commands it runs, the focused pane, and the shared
// state (what it reads, and what it writes, with the clock it reads). `pane`: the pane Herdr says
// is focused; null: none.
const withTree = (tree, run = () => {}, { store = {}, now = 1_000_000, check = false, pane = "p1" } = {}) => {
  const host = { layout: () => tree, run, checking: () => check, shared: (k) => store[k], setShared: (k, v) => { store[k] = v; }, Date: { now: () => now, JSON },
    focused: () => (pane ? { pane } : {}), panes: () => [{ pane: "p1" }, { pane: "p2" }] };
  const names = ["place", "show", "open", "toggle", "ask", "fresh", "SAME", "MOD", "ASK"];
  return { ...functionsFrom(source, host, names), calls: run.calls ?? (run.calls = []), store };
}
// The panel on screen: its block and the column shown, its stack's child active.
const shownTree = () => {
  const tree = JSON.parse(JSON.stringify(layout));
  const body = find(tree, "panel-body");
  delete body.children.at(-1).hidden;
  delete find(tree, "panel").hidden;
  body.active = "jira";
  return tree;
};;
const command = (calls) => (name, args) => calls.push([name, args]);

test("the panel's block is the last child of the panel stack, hidden, as Database Explorer's is; the keys-only copy is not it", () => {
  const { place, MOD } = withTree(layout);
  assert.equal(MOD, "jira");
  assert.deepEqual(plain(place()), { id: "jira", stack: "panel-body", hidden: ["panel", "jira"], shown: false, above: ["root", "work", "work-body", "sheet", "panel", "panel-body"], others: ["files", "changes", "database", "search", "herdgate-workers"] });
  const body = find(layout, "panel-body");
  assert.equal(body.children.at(-1).id, "jira");
  assert.equal(body.children.at(-1).content.mod, "jira");
  assert.equal(body.children.at(-1).hidden, true);
  // The keys-only copy is 0 px tall and draws nothing.
  const keys = find(layout, "jira-keys");
  assert.deepEqual([keys.content, keys.size], [{ mod: "jira", props: { keys: true } }, { px: 0 }]);
});

test("shown means nothing hidden above it and its stack's child active; another panel or a hidden column means not", () => {
  const clone = () => JSON.parse(JSON.stringify(layout));
  const tree = clone();
  const body = find(tree, "panel-body");
  delete body.children.at(-1).hidden;
  delete find(tree, "panel").hidden;
  assert.deepEqual(plain(withTree(tree).place()), { id: "jira", stack: "panel-body", hidden: [], shown: false, above: ["root", "work", "work-body", "sheet", "panel", "panel-body"], others: ["files", "changes", "database", "search", "herdgate-workers"] }, "another child is active");
  body.active = "jira";
  assert.equal(withTree(tree).place().shown, true);
  find(tree, "panel").hidden = true;
  assert.deepEqual(plain(withTree(tree).place()), { id: "jira", stack: "panel-body", hidden: ["panel"], shown: false, above: ["root", "work", "work-body", "sheet", "panel", "panel-body"], others: ["files", "changes", "database", "search", "herdgate-workers"] });
});

test("show() opens the stack's child, then every hidden block above it, as the tab bar's buttons do", () => {
  const calls = [];
  assert.equal(withTree(layout, command(calls)).show(), true);
  assert.deepEqual(plain(calls), [["layout.select", { stack: "panel-body", child: "jira" }], ["layout.show", { id: "panel" }], ["layout.show", { id: "jira" }]]);
  // A layout without the block: nothing opens, nothing breaks.
  const bare = { id: "root", type: "column", children: [] };
  const none = [];
  assert.equal(withTree(bare, command(none)).place(), null);
  assert.equal(withTree(bare, command(none)).show(), false);
  assert.deepEqual(none, []);
});

test("open() shows the panel and asks it for the keyboard; the same press, given to another copy within 500 ms, keeps the ask; a later press writes a new one", () => {
  const calls = [];
  const { open, store, ASK, SAME } = withTree(layout, command(calls), { now: 5_000 });
  assert.equal(ASK, "jira.ask");
  assert.equal(SAME, 500);
  assert.equal(open(), true);
  assert.deepEqual(plain(calls), [["layout.select", { stack: "panel-body", child: "jira" }], ["layout.show", { id: "panel" }], ["layout.show", { id: "jira" }]]);
  assert.deepEqual(plain(store[ASK]), { at: 5_000 });
  // The other copy of the mod gets the same key a moment later: shown again (harmless), the ask
  // kept, so it is taken once.
  calls.length = 0;
  assert.equal(withTree(layout, command(calls), { store, now: 5_000 + SAME }).open(), true);
  assert.equal(calls.length, 3);
  assert.deepEqual(plain(store[ASK]), { at: 5_000 });
  // Another press, after that: a new ask, so the panel takes the keyboard again (it was put away
  // and opened again: the keyboard had gone back to the pane).
  calls.length = 0;
  withTree(layout, command(calls), { store, now: 5_000 + SAME + 1 }).open();
  assert.deepEqual(plain(store[ASK]), { at: 5_501 });
  // Pressed again much later: a new ask.
  const later = withTree(layout, command(calls), { store, now: 5_000 + 10_001 });
  later.open();
  assert.deepEqual(plain(store[ASK]), { at: 15_001 });
  // The feature off in Herdgate Settings: nothing runs, nothing is asked.
  calls.length = 0;
  const off = withTree(layout, command(calls), { store: { "herdgate.features": { jira: false } } });
  assert.equal(off.open(), false);
  assert.deepEqual(calls, []);
  assert.equal(off.store[ASK], undefined);
  // A layout without the block: nothing is asked for either.
  const none = [];
  assert.equal(withTree({ id: "root", type: "column", children: [] }, command(none)).open(), false);
  assert.deepEqual(none, []);
});

test("nothing is asked in a check, where the shared state would be written; fresh() is the 10 s window", () => {
  const check = withTree(layout, command([]), { check: true, now: 1_000_000 });
  check.ask();
  assert.equal(check.store["jira.ask"], undefined);
  // fresh(): the 10 s window from the ask.
  const h = withTree(layout, command([]), { now: 1_000_000 });
  h.ask(false, 999_990);
  assert.deepEqual(plain(h.store["jira.ask"]), { at: 999_990 });
  assert.equal(h.fresh({ at: 999_990 }, 999_990 + 10_000), true);
  assert.equal(h.fresh({ at: 999_990 }, 999_990 + 10_001), false);
  assert.equal(h.fresh(undefined, 999_990), false);
  assert.equal(h.fresh({}), false, "an ask without a time is not fresh");
});

test("ask(true) is a new ask whatever the last one says: the keyboard given back to the panel when a popup closes", () => {
  const calls = [];
  const { ask, store, ASK } = withTree(layout, command(calls), { now: 5_000 });
  ask();
  assert.deepEqual(plain(store[ASK]), { at: 5_000 });
  // Within the window of one press: `ask()` keeps it (the panel takes an ask once), `ask(true)`
  // writes a new one, whatever the last one says.
  ask();
  assert.deepEqual(plain(store[ASK]), { at: 5_000 });
  const later = withTree(layout, command(calls), { store, now: 5_100 });
  later.ask(true);
  assert.deepEqual(plain(store[ASK]), { at: 5_100 });
  // Nothing is run, and nothing written in a check.
  assert.deepEqual(calls, []);
  const check = withTree(layout, command(calls), { check: true, store: {} });
  check.ask(true);
  assert.equal(check.store[ASK], undefined);
});

test("toggle(): the panel not on screen, it is open(); on screen, Files takes its place and the keyboard goes to the pane", () => {
  // Not on screen: what `open()` does, ask included.
  const calls = [];
  const store = {};
  const off = withTree(layout, command(calls), { store, now: 5_000 });
  assert.equal(off.toggle(), true);
  assert.deepEqual(plain(calls), [["layout.select", { stack: "panel-body", child: "jira" }], ["layout.show", { id: "panel" }], ["layout.show", { id: "jira" }]]);
  assert.deepEqual(plain(store["jira.ask"]), { at: 5_000 });
  assert.equal(calls.some((c) => c[0] === "pane.focus"), false);
  // On screen, with the keyboard: Files is selected in the stack, the panel is not asked for the
  // keyboard again, and the focused pane takes it.
  calls.length = 0;
  const on = withTree(shownTree(), command(calls), { store, now: 6_000 });
  assert.equal(on.place().shown, true);
  assert.equal(on.toggle(), true);
  assert.deepEqual(plain(calls), [["layout.select", { stack: "panel-body", child: "files" }], ["pane.focus", { pane: "p1" }]]);
  assert.deepEqual(plain(store["jira.ask"]), { at: 5_000 }, "no new ask");
  // The pane Herdr says is focused is not one of the shown tab's: the keyboard is left alone.
  calls.length = 0;
  const gone = withTree(shownTree(), command(calls), { pane: "p9" });
  assert.equal(gone.toggle(), true);
  assert.deepEqual(plain(calls), [["layout.select", { stack: "panel-body", child: "files" }]]);
  calls.length = 0;
  assert.equal(withTree(shownTree(), command(calls), { pane: null }).toggle(), true);
  assert.deepEqual(plain(calls), [["layout.select", { stack: "panel-body", child: "files" }]]);
});

test("toggle() without Files beside the panel hides Herdr's panel column; with neither it does nothing; the feature off, nothing", () => {
  // A stack with the panel and another panel, no Files: the column goes, as the tab bar's button
  // sends it away.
  const tree = shownTree();
  const body = find(tree, "panel-body");
  body.children = body.children.filter((child) => child.id !== "files");
  const calls = [];
  assert.equal(withTree(tree, command(calls)).toggle(), true);
  assert.deepEqual(plain(calls), [["layout.hide", { id: "panel" }], ["pane.focus", { pane: "p1" }]]);
  // Neither Files nor a column named as Herdr's: nothing runs, and false says so.
  calls.length = 0;
  const bare = { id: "root", type: "stack", active: "jira", children: [{ id: "jira", type: "block", content: { mod: "jira" } }] };
  assert.equal(withTree(bare, command(calls)).toggle(), false);
  assert.deepEqual(calls, []);
  // The feature off in Herdgate Settings, on screen or not: nothing.
  calls.length = 0;
  const offStore = { "herdgate.features": { jira: false } };
  assert.equal(withTree(layout, command(calls), { store: offStore }).toggle(), false);
  assert.equal(withTree(shownTree(), command(calls), { store: offStore }).toggle(), false);
  assert.deepEqual(calls, []);
  assert.equal(offStore["jira.ask"], undefined);
  // A layout without the block: false, nothing run.
  calls.length = 0;
  assert.equal(withTree({ id: "root", type: "column", children: [] }, command(calls)).toggle(), false);
  assert.deepEqual(calls, []);
});
