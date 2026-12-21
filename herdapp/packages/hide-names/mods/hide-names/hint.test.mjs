// node --test packages/hide-names/mods/hide-names/hint.test.mjs
// The status row's palette hint reads the keymap at most every HINT_EVERY: keys() builds the whole
// keymap on each call, and the row draws again on every change in the window.
import test from "node:test";
import assert from "node:assert/strict";
import { view } from "../../../../docs/tests/mod-view.mjs";

test("the hint keeps the key it read for a while, and reads the keymap again after that", () => {
  let now = 1_000_000, reads = 0, bound = "cmd-shift-p";
  const Date2 = class extends Date { static now() { return now; } };
  const e = view(new URL("./main.js", import.meta.url), {
    Date: Date2,
    keys: () => { reads++; return bound ? [{ section: "global", keys: bound, action: "app.palette" }] : []; },
    window: () => ({ platform: "macos" }),
  });
  assert.equal(e.hint({}), "⇧⌘P  commands", "the bound chord, as Herdr's labels write it");
  assert.equal(e.hint({}), "⇧⌘P  commands");
  assert.equal(reads, 1, "the same key for the next draws");
  now += 1999;
  e.hint({});
  assert.equal(reads, 1, "not yet");
  bound = "";
  now += 1;
  assert.equal(e.hint({}), "commands", "unbound: the word alone");
  assert.equal(reads, 2, "read again after HINT_EVERY");
});
