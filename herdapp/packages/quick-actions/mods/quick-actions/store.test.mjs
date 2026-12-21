// node --test packages/quick-actions/mods/quick-actions/store.test.mjs
// The shortcut chips of an action: the same with a keymap read once per draw as with one read per
// row, and the keymap is read once for a whole list.
import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const KEYMAP = [
  { section: "global", keys: "alt-q", action: "quick-actions.run-tests" },
  { section: "global", keys: "cmd-shift-t", action: "quick-actions.run-tests" },
  { section: "global", keys: "alt-cmd-d", action: "quick-actions.run-deploy" },
  { section: "global", keys: "alt-p", action: "quick-actions.run-p" },
  { section: "global", keys: "cmd-t", action: "tab.new" },
];

// The store on a host that counts the reads of the keymap. `mac`: a Mac; `showMac`: Keybinds shows Cmd chords elsewhere.
function store({ mac = false, showMac = false } = {}) {
  const reads = [];
  const host = {
    keys: () => { reads.push(1); return KEYMAP; },
    window: () => ({ platform: mac ? "macos" : "linux" }),
    shared: (key) => (key === "keybinds.showMac" ? showMac : null),
  };
  return { reads, ...functionsFrom(new URL("./store.js", import.meta.url), host, ["actionShortcuts", "shortcutKeymap"]) };
}
const plain = (v) => JSON.parse(JSON.stringify(v));

test("a chip's label: the key bound to the action, with Cmd chords off a non-Mac unless Keybinds shows them", () => {
  const { actionShortcuts } = store();
  assert.deepEqual(plain(actionShortcuts("tests")), [{ raw: "alt-q", label: "Alt+Q" }], "one chip: the Cmd chord is off on Linux");
  assert.deepEqual(plain(actionShortcuts("deploy")), [], "a Cmd chord alone is not shown on Linux");
  assert.deepEqual(plain(actionShortcuts("p")), [{ raw: "alt-p", label: "Alt+P" }]);
  assert.deepEqual(plain(actionShortcuts("new")), [], "another mod's action is not a Quick Action's");
  const mac = store({ mac: true });
  assert.deepEqual(plain(mac.actionShortcuts("tests")), [{ raw: "alt-q", label: "⌥Q" }, { raw: "cmd-shift-t", label: "⌘⇧T" }], "on a Mac both");
  const shown = store({ showMac: true });
  assert.deepEqual(plain(shown.actionShortcuts("tests")), [{ raw: "alt-q", label: "Alt+Q" }, { raw: "cmd-shift-t", label: "Super+Shift+T" }]);
});

test("a list reads the keymap once: every row's chips come out the same from the keymap it was handed", () => {
  const s = store({ mac: true });
  const keymap = s.shortcutKeymap();
  assert.equal(s.reads.length, 1);
  const ids = ["tests", "deploy", "p", "tests", "deploy"];
  const handed = ids.map((id) => plain(s.actionShortcuts(id, keymap)));
  assert.equal(s.reads.length, 1, "handed the keymap, a row reads nothing");
  const own = ids.map((id) => plain(s.actionShortcuts(id)));
  assert.equal(s.reads.length, 1 + ids.length, "reading it itself, a row reads it each time");
  assert.deepEqual(handed, own);
});
