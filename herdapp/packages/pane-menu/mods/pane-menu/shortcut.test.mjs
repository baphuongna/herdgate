// node --test packages/pane-menu/mods/pane-menu/shortcut.test.mjs
// A row's hint is looked up in the keymap the render read once (keys() builds the whole keymap on
// each call): the lookup asks the host for nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const host = (map) => {
  const asks = { keys: 0, window: 0 };
  return { asks, h: {
    View: class {},
    keys: () => { asks.keys++; return map; },
    window: () => { asks.window++; return { platform: "macos" }; },
    formatShortcut: (chord, mac) => (chord ? `${mac ? "⌘" : "super+"}${chord}` : ""),
  } };
};

test("the hint comes from the handed-down keymap, and reads nothing from the host", () => {
  const map = [{ section: "global", keys: "cmd-w", action: "pane.close" }, { section: "global", keys: "cmd-shift-d", action: "pane.split:down" }];
  const { asks, h } = host(map);
  const { shortcut } = functionsFrom(new URL("./main.js", import.meta.url), h, ["shortcut"]);
  assert.equal(shortcut("pane.close", { pane: "t3" }, map, true), "⌘cmd-w");
  assert.equal(shortcut("pane.split", { direction: "down" }, map, true), "⌘cmd-shift-d");
  assert.equal(shortcut("pane.split", { direction: "right" }, map, true), "", "unbound: nothing");
  assert.deepEqual(asks, { keys: 0, window: 0 });
  // Without one, the lookup reads the keymap and the platform itself (once).
  assert.equal(shortcut("pane.close", { pane: "t3" }), "⌘cmd-w");
  assert.deepEqual(asks, { keys: 1, window: 1 });
});
