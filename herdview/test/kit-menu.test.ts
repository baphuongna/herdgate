// Kit recipe 5 — the pure menu helper (blueprint §9.2: verb-first labels, groups separated by a
// separator, dangerous items last; §6.1 #6).
import assert from "node:assert/strict";
import { test } from "node:test";
import { orderMenuItems, type MenuGroup } from "../src/components/kit/menu-items.ts";

const item = (label: string, extra: Record<string, unknown> = {}) => ({ label, onSelect: () => {}, ...extra });
const sep = { separator: true } as const;

test("danger items move to the end of the whole menu, keeping their own order", () => {
  const items = orderMenuItems([
    { entries: [item("Close pane", { danger: true }), item("Open")] },
    { entries: [item("Remove space", { danger: true }), item("Copy pane ID")] },
  ]);
  assert.deepEqual(items.map((row) => row.label), ["Open", "Copy pane ID", "Close pane", "Remove space"]);
  assert.equal(items[items.length - 1].danger, true, "the last item of the menu is the danger one");
  assert.equal(items[2].divider, true, "the danger block is separated from the safe items");
  assert.equal(items[3].divider, undefined, "no divider inside the danger block");
});

test("groups keep their order and get a divider on the first entry of every later group", () => {
  const items = orderMenuItems([
    { entries: [item("Split right")] },
    { entries: [item("Fold")] },
    { entries: [item("Rename…")] },
  ]);
  assert.deepEqual(items.map((row) => row.label), ["Split right", "Fold", "Rename…"]);
  assert.equal(items[0].divider, undefined);
  assert.equal(items[1].divider, true);
  assert.equal(items[2].divider, true);
});

test("an explicit separator becomes a divider above the next kept item", () => {
  const items = orderMenuItems([{ entries: [item("Copy path"), sep, item("Refresh")] }]);
  assert.deepEqual(items.map((row) => row.label), ["Copy path", "Refresh"]);
  assert.equal(items[1].divider, true);
});

test("empty groups and separators at the edges disappear", () => {
  const items = orderMenuItems([
    { entries: [null, sep] },
    { entries: [sep, item("Split down"), sep] },
    { entries: [undefined, item("   "), false] },
    { entries: [] },
    { entries: [item("Close pane", { danger: true }), sep] },
  ]);
  assert.deepEqual(items.map((row) => row.label), ["Split down", "Close pane"]);
  assert.deepEqual(items.map((row) => row.divider ?? undefined), [undefined, true]);
});

test("a menu of only danger items stays uncluttered: no divider above the first", () => {
  const items: ReturnType<typeof orderMenuItems> = orderMenuItems([
    { entries: [item("Delete pane", { danger: true })] },
  ] satisfies MenuGroup[]);
  assert.deepEqual(items.map((row) => row.label), ["Delete pane"]);
  assert.equal(items[0].divider, undefined);
});

test("menu item fields survive the mapping (checked, shortcut, disabled, keepOpen)", () => {
  const items = orderMenuItems([
    { entries: [item("Mute this pane here", { checked: true, shortcut: "⌥M", disabled: false, keepOpen: true })] },
  ]);
  assert.deepEqual(items[0], {
    label: "Mute this pane here",
    onSelect: items[0].onSelect,
    danger: undefined,
    checked: true,
    disabled: false,
    shortcut: "⌥M",
    icon: undefined,
    keepOpen: true,
    divider: undefined,
  });
});
