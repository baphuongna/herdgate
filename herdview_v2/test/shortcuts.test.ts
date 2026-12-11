/*
 * S2f: the shortcut registry's own contract. The Key bindings page renders whatever this table
 * says, so the checks here are the ones that keep it honest: unique ids, a label that exists in
 * both languages, a chord (or a rebindable action that supplies one), every BIND_ACTIONS entry
 * present, and the four groups covering every `where` exactly once with the 2–12 rows the page
 * promises. Pure data, no DOM.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { BIND_ACTIONS } from "../src/lib/client/key-bindings.ts";
import { messageKeys } from "../src/lib/i18n.ts";
import { SHORTCUTS, SHORTCUT_GROUPS, type ShortcutWhere } from "../src/lib/client/shortcuts.ts";

const LEGAL_WHERE: readonly ShortcutWhere[] = ["global", "terminal", "palette", "tabs", "divider", "dialog", "find"];

test("every shortcut id is unique and its where is a known surface", () => {
  const ids = SHORTCUTS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, "no duplicate id");
  for (const item of SHORTCUTS) {
    assert.ok(LEGAL_WHERE.includes(item.where), `${item.id}: unknown where ${item.where}`);
    assert.ok(/^[a-z][\w.]*$/.test(item.id), `${item.id}: ids are dot words`);
  }
});

test("every shortcut is either a fixed chord or a rebindable action", () => {
  for (const item of SHORTCUTS) {
    if (item.bound) {
      assert.ok(BIND_ACTIONS.some((action) => action.id === item.bound), `${item.id}: unknown bound action ${item.bound}`);
    } else {
      assert.ok(item.keys.length >= 1, `${item.id}: a fixed shortcut carries its chord`);
    }
    for (const key of item.keys) {
      assert.ok(key.trim() === key && key !== "", `${item.id}: keys are trimmed, non-empty tokens`);
    }
  }
});

test("every rebindable action from key-bindings is listed exactly once", () => {
  for (const action of BIND_ACTIONS) {
    const rows = SHORTCUTS.filter((item) => item.bound === action.id);
    assert.equal(rows.length, 1, `${action.id} appears exactly once`);
  }
});

test("every label key exists in i18n (en and vi share one key space)", () => {
  const legal = new Set(messageKeys());
  for (const item of SHORTCUTS) assert.ok(legal.has(item.labelKey), `${item.id}: missing key ${item.labelKey}`);
  for (const group of SHORTCUT_GROUPS) assert.ok(legal.has(group.labelKey), `${group.id}: missing key ${group.labelKey}`);
});

test("the registry covers the app's shortcuts", () => {
  assert.ok(SHORTCUTS.length >= 14, `at least 14 shortcuts, got ${SHORTCUTS.length}`);
  // The chords the brief names are all present, under their real keys.
  const byId = new Map(SHORTCUTS.map((item) => [item.id, item]));
  const fixed = (id: string): string => (byId.get(id)?.keys ?? []).join(" ");
  assert.equal(fixed("palette.open"), "mod k");
  assert.equal(fixed("app.refresh"), "mod shift r");
  assert.equal(fixed("explorer.toggle"), "mod b");
  assert.equal(fixed("pane.find"), "mod f");
  assert.equal(fixed("pane.next"), "ctrl b n");
  assert.equal(fixed("pane.previous"), "ctrl b p");
  assert.equal(byId.get("input.settings")?.bound, "input.settings");
});

test("the four groups cover every shortcut exactly once, 2–12 rows each", () => {
  assert.equal(SHORTCUT_GROUPS.length, 4, "Global, Terminal, Tabs and splits, Dialogs");
  const seen = new Map<string, number>();
  for (const group of SHORTCUT_GROUPS) {
    for (const where of group.where) {
      assert.equal(seen.get(where), undefined, `${where} is grouped twice`);
      seen.set(where, 1);
    }
    const rows = SHORTCUTS.filter((item) => group.where.includes(item.where));
    assert.ok(rows.length >= 2 && rows.length <= 12, `${group.id}: 2–12 rows, got ${rows.length}`);
  }
  for (const item of SHORTCUTS) {
    assert.ok(seen.has(item.where), `${item.id}: ${item.where} is in no group`);
  }
  assert.deepEqual([...seen.keys()].sort(), [...LEGAL_WHERE].sort(), "every known surface is grouped");
});
