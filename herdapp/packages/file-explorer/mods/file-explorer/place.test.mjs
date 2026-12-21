// node --test packages/file-explorer/mods/file-explorer/place.test.mjs
// One walk of the layout says whether the block is in the sheet (bare) and on screen. A panel
// that is not on screen draws an empty block and doesn't refresh until a draw that is.
import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom, view } from "../../../../docs/tests/mod-view.mjs";

const source = name => new URL(`./${name}.js`, import.meta.url);
const block = (id, extra = {}) => ({ id, type: "block", content: { mod: "file-explorer" }, ...extra });
// The layout's own shape: the panel column holds a stack whose children are the Files and the database panel.
const tree = ({ panelHidden = true, active = "files", sheet = true } = {}) => {
  const panel = { id: "panel", type: "column", hidden: panelHidden, children: [
    { id: "panel-body", type: "stack", active, children: [block("files"), { id: "database", type: "block", hidden: true, content: { mod: "database-explorer" } }] },
  ] };
  return sheet ? { id: "root", children: [{ id: "sheet", type: "block", children: [panel] }] } : { id: "root", children: [panel] };
};

// Made in the module's realm: compared as plain data.
const placeOf = (t) => JSON.parse(JSON.stringify(functionsFrom(source("main"), { View: class {}, layout: () => t }, ["place"]).place()));

test("on screen: no hidden block above, and the stack's active child", () => {
  assert.deepEqual(placeOf(tree()), { inSheet: true, shown: false }, "the panel column is hidden");
  assert.deepEqual(placeOf(tree({ panelHidden: false })), { inSheet: true, shown: true });
  assert.deepEqual(placeOf(tree({ panelHidden: false, active: "database" })), { inSheet: true, shown: false }, "another panel is shown");
  assert.deepEqual(placeOf(tree({ panelHidden: false, sheet: false })), { inSheet: false, shown: true }, "bare only in the sheet");
});

test("a refresh that is due waits while the panel is not on screen, and runs on the first draw that is", () => {
  let t = tree({ panelHidden: false, active: "search" }), refreshes = 0;
  const panel = view(source("main"), { layout: () => t, window: () => ({ active: true }), exec: () => assert.fail("no listing") });
  panel.context = { pollAt: 0, catchUp: true };
  panel.refresh = () => { refreshes++; panel.context.catchUp = false; panel.context.pollAt = Infinity; };
  const cx = {};
  panel.refreshIfDue(cx, false);
  panel.refreshIfDue(cx);
  assert.equal(refreshes, 0, "due, but for a panel nobody sees");
  t = tree({ panelHidden: false });
  panel.refreshIfDue(cx);
  assert.equal(refreshes, 1, "the next draw on screen");
  panel.refreshIfDue(cx, true);
  assert.equal(refreshes, 1, "not due any more: the refresh reset it");
});
