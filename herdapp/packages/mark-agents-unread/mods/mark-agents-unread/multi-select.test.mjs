import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const { multi, pickSelection, pruneSelection } = functionsFrom(new URL("./multi-select.js", import.meta.url), {}, ["multi", "pickSelection", "pruneSelection"]);
const order = ["a", "b", "c", "d"];
const mods = (m) => ({ modifiers: m });

test("only Shift, Cmd/Meta or Ctrl makes a click a multi-pick", () => {
  assert.equal(multi(undefined), false);
  assert.equal(multi({ modifiers: {} }), false);
  assert.equal(multi({ modifiers: { shift: true } }), true);
  assert.equal(multi({ modifiers: { platform: true } }), true);
  assert.equal(multi({ modifiers: { control: true } }), true);
  assert.equal(multi({ modifiers: { alt: true } }), false);
});

test("Cmd/Ctrl click toggles a row and moves the anchor; Shift picks the drawn range", () => {
  let s = pickSelection(new Set(), null, order, "b", mods({ platform: true }));
  assert.deepEqual([...s.selected], ["b"]);
  assert.equal(s.anchor, "b");
  s = pickSelection(s.selected, s.anchor, order, "d", mods({ shift: true }));
  assert.deepEqual([...s.selected], ["b", "c", "d"]);
  assert.equal(s.anchor, "b");
  // Shift again without Cmd/Ctrl replaces the range, from the same anchor.
  s = pickSelection(s.selected, s.anchor, order, "a", mods({ shift: true }));
  assert.deepEqual([...s.selected], ["a", "b"]);
  // Shift + Cmd adds to what was picked.
  let t = pickSelection(new Set(["d"]), "d", order, "a", mods({ platform: true }));
  t = pickSelection(t.selected, t.anchor, order, "b", mods({ shift: true, platform: true }));
  assert.deepEqual([...t.selected].sort(), ["a", "b", "d"]);
  // Cmd/Ctrl click on a picked row drops it.
  t = pickSelection(t.selected, t.anchor, order, "d", mods({ control: true }));
  assert.deepEqual([...t.selected].sort(), ["a", "b"]);
  assert.equal(t.anchor, "d");
});

test("a plain click or a missing anchor leaves the pick as it was; prune drops gone ids", () => {
  const keep = new Set(["a", "b"]);
  const plain = pickSelection(keep, "a", order, "c", mods({}));
  assert.deepEqual([...plain.selected], ["a", "b"]);
  assert.equal(plain.anchor, "c");
  const noAnchor = pickSelection(keep, null, order, "c", mods({ shift: true }));
  assert.deepEqual([...noAnchor.selected].sort(), ["a", "b", "c"]);
  assert.deepEqual([...pruneSelection(new Set(["a", "x", "b"]), new Set(["b", "a", "c"]))].sort(), ["a", "b"]);
  assert.deepEqual([...pruneSelection(new Set(["a"]), [])], []);
});
