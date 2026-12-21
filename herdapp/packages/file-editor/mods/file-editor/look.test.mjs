// node --test packages/file-editor/mods/file-editor/look.test.mjs
// What a timed look costs: the poll leaves a copy in another tab alone, and the file is read
// only when its stamp is not the one of the text already shown.
import test from "node:test";
import assert from "node:assert/strict";
import { events, view } from "../../../../docs/tests/mod-view.mjs";

// A value made in the view's context, as plain JSON (its objects are another realm's).
const plain = (v) => JSON.parse(JSON.stringify(v));

const spacesShowing = (tab) => [
  { id: "s1", active: true, tabs: [{ id: "t1", active: tab === "t1" }, { id: "t2", active: tab === "t2" }] },
  { id: "s2", active: false, tabs: [{ id: "t3", active: true }] },
];

// An editor with one open text file, on a host that counts the stamps and the reads. `stamp` is
// what previews.stamp answers, `disk` what readTextFile answers (null: no such file).
function editor({ tab = null, shown = "t1", stamp = { key: "120 1 2 3 4", size: 120 }, disk = "the text" } = {}) {
  const stamps = [], reads = [], state = { stamp, disk };
  const e = view(new URL("./main.js", import.meta.url), {
    localStorage: { setItem() {}, getItem: () => null },
    InputState: { new: () => ({ on() {}, release() {}, value: () => "" }) },
    ScrollHandle: { new: () => ({ offset: () => ({ x: 0, y: 0 }), viewport_size: () => ({ width: 0, height: 0 }), release() {} }) },
    previews: {
      format: () => null, binary: () => false, discard() {},
      stamp: async (path) => { stamps.push(path); return state.stamp; },
    },
    readTextFile: async (path) => { reads.push(path); return state.disk; },
    shared: () => null, notify() {}, settings: () => ({}), app: () => ({ active: true }),
    spaces: () => spacesShowing(shown),
  });
  const { cx, settle } = events();
  Object.assign(e, { docs: [], serial: 0, closing: null, split: null, head() {}, focus() {}, tab });
  e.sides = [e.newSide()];
  e.cur = e.sides[0];
  const d = { path: "notes/a.txt", id: 1, name: "a.txt", on: null, base: "the text", text: "the text", dirty: false, side: e.sides[0], state: {}, markdown: false, kind: null, readonly: false };
  e.sides[0].active = 1;
  e.docs.push(d);
  return { e, d, cx, settle, stamps, reads, state };
}

test("the poll looks only when Herdr shows the editor's tab; a copy in another tab waits for its tab", () => {
  const counting = (o) => {
    const x = editor(o);
    let looks = 0;
    x.e.look = () => { looks++; };
    x.e.head = () => {};
    x.e.poll(x.cx);
    return looks;
  };
  assert.equal(counting({ tab: "t2", shown: "t1" }), 0, "another tab is shown: nothing is looked at");
  assert.equal(counting({ tab: "t2", shown: "t2" }), 1, "its own tab is shown: the file is looked at");
  assert.equal(counting({ tab: null }), 1, "a copy without a tab (a menu) is looked at");
});

test("a look reads the file once its stamp changed, and not while it is the one of the text shown", async () => {
  const { e, d, cx, settle, stamps, reads, state } = editor();
  e.look(d, cx);
  await settle();
  assert.deepEqual(stamps, ["notes/a.txt"], "one stamp a look: the read waits for the measure the look took");
  assert.equal(reads.length, 1, "read the first time: no stamp was ever taken here");
  assert.deepEqual(plain(d.read), { path: "notes/a.txt", key: "120 1 2 3 4" });
  e.look(d, cx);
  await settle();
  e.look(d, cx);
  await settle();
  assert.equal(stamps.length, 3);
  assert.equal(reads.length, 1, "the same stamp: the file is not read again");
  // Written elsewhere: another stamp, and the new text is taken.
  state.stamp = { key: "130 1 2 3 5", size: 130 };
  state.disk = "the text, and a line";
  let took = 0;
  e.take = () => { took++; };
  e.look(d, cx);
  await settle();
  assert.equal(reads.length, 2, "another stamp: read");
  assert.equal(took, 1);
  assert.deepEqual(plain(d.read), { path: "notes/a.txt", key: "130 1 2 3 5" });
  // A file that cannot be stamped (gone) is read all the same, and says it is gone.
  state.stamp = null;
  state.disk = null;
  e.look(d, cx);
  await settle();
  assert.equal(reads.length, 3, "no stamp: read, to find out");
  assert.equal(d.notice, "gone");
  assert.equal(d.read, null);
});
