// node --test packages/file-editor/mods/file-editor/hints.test.mjs
// The key in a control's hint: the keymap is read once per draw, however many hints the draw asks for.
import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const KEYMAP = [
  { section: "global", keys: "cmd-s", action: "file-editor.save" },
  { section: "global", keys: "cmd-f", action: "file-editor.find" },
  { section: "mod:file-editor > Input", keys: "escape", action: "file-editor.escape" },
  { section: "global", keys: "alt-cmd-s", action: "file-editor.save" },
  { section: "global", keys: "cmd-t", action: "tab.new" },
];

test("a draw reads the keymap once, and takes the first key bound to an action", () => {
  let reads = 0;
  const host = {
    View: class {},
    keys: () => { reads++; return KEYMAP; },
    formatShortcut: (chord, mac) => (mac ? `⌘${chord}` : `super ${chord}`),
    app: () => ({ platform: "macos" }),
  };
  const { hint, endDraw } = functionsFrom(new URL("./main.js", import.meta.url), host, ["hint", "endDraw"]);
  assert.equal(hint("Save", "save"), "Save (⌘cmd-s)", "the first of two bindings");
  assert.equal(hint("Find in this file", "find"), "Find in this file (⌘cmd-f)");
  assert.equal(hint("Close", "escape"), "Close (⌘escape)");
  assert.equal(hint("No key", "nothing"), "No key");
  assert.equal(hint("Not this mod's", "new"), "Not this mod's", "an action of another mod is not this one's");
  assert.equal(reads, 1, "one read for the whole draw");
  // Another draw reads it again: the keymap may have changed.
  endDraw();
  assert.equal(hint("Save", "save"), "Save (⌘cmd-s)");
  assert.equal(reads, 2);
});
