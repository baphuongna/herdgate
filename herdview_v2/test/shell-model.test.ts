// Ticket 11: the shell's pure model: which view a path belongs to, the global keys, the "go" palette group.
import assert from "node:assert/strict";
import { test } from "node:test";
import { shellKeyOf, shellPaletteActions, viewPathOf, VIEW_ITEMS } from "../src/components/shell/shell-model.ts";

test("/ and /w are one view; a machine detail page belongs to Machines; an unknown path stays itself", () => {
  assert.equal(viewPathOf("/"), "/w");
  assert.equal(viewPathOf("/w"), "/w");
  assert.equal(viewPathOf("/machines/"), "/machines");
  assert.equal(viewPathOf("/machines/abc"), "/machines");
  assert.equal(viewPathOf("/agents"), "/agents");
  assert.equal(viewPathOf("/nope"), "/nope");
});

test("mod+k, mod+b and mod+1..4 are the shell's keys; Shift, Alt and a bare key are not", () => {
  assert.deepEqual(shellKeyOf({ key: "k", ctrlKey: true }), { kind: "palette" });
  assert.deepEqual(shellKeyOf({ key: "K", metaKey: true }), { kind: "palette" });
  assert.deepEqual(shellKeyOf({ key: "b", ctrlKey: true }), { kind: "explorer" });
  assert.deepEqual(shellKeyOf({ key: "3", ctrlKey: true }), { kind: "view", path: "/machines" });
  assert.equal(shellKeyOf({ key: "5", ctrlKey: true }), null);
  assert.equal(shellKeyOf({ key: "k" }), null);
  assert.equal(shellKeyOf({ key: "k", ctrlKey: true, shiftKey: true }), null);
  assert.equal(shellKeyOf({ key: "k", ctrlKey: true, altKey: true }), null);
});

test("the go group has one action per view with unique ids, and running one navigates", () => {
  const went: string[] = [];
  const actions = shellPaletteActions({ go: (path) => went.push(path), toggleExplorer: () => went.push("explorer"), openSettings: () => went.push("settings"), throwTest: () => went.push("throw") });
  const ids = actions.map((action) => action.id);
  assert.equal(new Set(ids).size, ids.length);
  const go = actions.filter((action) => action.group === "go");
  assert.equal(go.length, VIEW_ITEMS.length);
  go[2]!.run();
  actions.find((action) => action.id === "app.explorer")!.run();
  assert.deepEqual(went, ["/machines", "explorer"]);
});
