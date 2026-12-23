import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const s = functionsFrom(new URL("./sort-spaces.js", import.meta.url), {}, [
  "SORT_KEY", "CHANGED_KEY", "CHANGED_KEEP_MS", "SPACE_SORTS", "sortOf", "readChanged",
  "trackChanged", "sinceOf", "flatNodes", "sortTree",
]);

const space = (id, name, tabs = []) => ({ r: { w: { id, name, tabs } }, kids: [] });
const row = (id, name, tabs = []) => ({ w: { id, name, tabs } });
const main = (id, name, kid) => {
  const n = space(id, name);
  if (kid) n.kids = [row(kid, "feat")];
  return n;
};
const plain = (x) => JSON.parse(JSON.stringify(x));

test("the sort choices default to Manual and carry their icons", () => {
  assert.equal(s.SORT_KEY, "spaces.sort");
  assert.deepEqual(Array.from(s.SPACE_SORTS, (x) => x.id), ["manual", "recent", "name"]);
  assert.deepEqual({ ...s.sortOf("name") }, { id: "name", label: "Name", icon: "arrow-down-a-z" });
  assert.equal(s.sortOf("nope").id, "manual");
  assert.equal(s.sortOf(undefined).id, "manual");
});

test("sorting by name is case-insensitive, keeps folders and worktrees together, ties keep model order", () => {
  const tree = [
    main("s1", "zeta", "s1-wt"),
    { f: { id: "f1", name: "Work" }, subs: [], members: [space("f2", "Beta"), space("f1", "alpha"), space("f3", "Alpha")] },
    main("s4", "alpha2"),
  ];
  const out = s.sortTree(tree, "name", () => 0, (w) => w.name);
  assert.deepEqual(Array.from(out, (e) => e.f ? "f1" : e.r.w.id), ["s1", "f1", "s4"]);
  // A single loose run keeps the worktree under its main space and sorts by the main's name.
  assert.deepEqual(Array.from(out[0].kids, (k) => k.w.id), ["s1-wt"]);
  // Inside the folder, case-insensitive order with the tie (alpha/Alpha) in model order.
  assert.deepEqual(Array.from(out[1].members, (n) => n.r.w.id), ["f1", "f3", "f2"]);
  // The label callback wins when names are hidden.
  const hidden = s.sortTree([space("a", "beta"), space("b", "alpha")], "name", () => 0, (w) => (w.id === "a" ? "aaa" : "zzz"));
  assert.deepEqual(Array.from(hidden, (n) => n.r.w.id), ["a", "b"]);
  // Manual returns the tree untouched.
  assert.equal(s.sortTree(tree, "manual", () => 0), tree);
});

test("a frozen order holds the rows still while one is pressed, even after a newer change", () => {
  const tree = [main("s1", "one"), main("s2", "two"), { f: { id: "f1", name: "Work" }, subs: [], members: [space("f1", "a"), space("f2", "b")] }];
  const times = { s1: 10, s2: 20, f1: 1, f2: 2 };
  const first = s.sortTree(tree, "recent", (w) => times[w.id] ?? 0);
  const frozen = new Map(s.flatNodes(first).map((r, i) => [r.w.id, i]));
  assert.deepEqual(Array.from(first, (e) => e.f ? e.f.id : e.r.w.id), ["s2", "s1", "f1"]);
  assert.deepEqual(Array.from(first[2].members, (n) => n.r.w.id), ["f2", "f1"]);
  times.s1 = 999; times.f1 = 999;
  const held = s.sortTree(tree, "recent", (w) => times[w.id] ?? 0, undefined, frozen);
  assert.deepEqual(Array.from(held, (e) => e.f ? e.f.id : e.r.w.id), ["s2", "s1", "f1"]);
  assert.deepEqual(Array.from(held[2].members, (n) => n.r.w.id), ["f2", "f1"]);
  // Without the frozen map the new order shows; unseen ids go last.
  const fresh = s.sortTree(tree, "recent", (w) => times[w.id] ?? 0);
  assert.deepEqual(Array.from(fresh, (e) => e.f ? e.f.id : e.r.w.id), ["s1", "s2", "f1"]);
  assert.deepEqual(Array.from(fresh[2].members, (n) => n.r.w.id), ["f1", "f2"]);
  const partial = s.sortTree([main("a", "a"), main("b", "b"), main("c", "c")], "name", () => 0, (w) => w.name, new Map([["a", 1], ["b", 0]]));
  assert.deepEqual(Array.from(partial, (n) => n.r.w.id), ["b", "a", "c"]);
});

test("sorting by recent uses the latest change in a main+worktree group and keeps ties in model order", () => {
  const tree = [
    main("s1", "one", "s1-wt"),
    { f: { id: "f1", name: "Work" }, subs: [], members: [space("s2", "two"), space("s3", "three"), space("s4", "four")] },
  ];
  const times = { s1: 10, "s1-wt": 500, s2: 300, s3: 500, s4: 300 };
  const out = s.sortTree(tree, "recent", (w) => times[w.id] ?? 0);
  assert.deepEqual(Array.from(out, (e) => e.f ? e.f.id : e.r.w.id), ["s1", "f1"]);
  // s3 (500, later in model) before s1? They are in different containers: loose s1 vs folder members.
  // Inside the folder: s3 (500) then s2/s4 (300 tie in model order).
  assert.deepEqual(Array.from(out[1].members, (n) => n.r.w.id), ["s3", "s2", "s4"]);
  // A loose run sorts by the group's latest change too.
  const loose = s.sortTree([main("a", "a", "a-wt"), main("b", "b")], "recent", (w) => ({ a: 1, "a-wt": 900, b: 400 }[w.id] ?? 0));
  assert.deepEqual(Array.from(loose, (n) => n.r.w.id), ["a", "b"]);
});

test("flatNodes lists subfolders before spaces and a worktree right after its main space", () => {
  const tree = [
    { f: { id: "f1" }, subs: [{ f: { id: "f2" }, subs: [], members: [space("a", "a")] }], members: [main("b", "b", "b-wt")] },
    main("c", "c"),
  ];
  assert.deepEqual(Array.from(s.flatNodes(tree), (r) => r.w.id), ["a", "b", "b-wt", "c"]);
});

test("recent-change tracking stamps changes, counts done as idle, and prunes old gone tabs", () => {
  assert.deepEqual(plain(s.readChanged("{\"t1\":{\"s\":\"done\",\"at\":5}}")), { t1: { s: "idle", at: 5 } });
  assert.deepEqual(plain(s.readChanged("not json")), {});
  assert.deepEqual(plain(s.readChanged("[]")), {});
  assert.deepEqual(plain(s.readChanged("{\"bad\":{\"at\":\"x\"},\"ok\":{\"s\":\"working\",\"at\":7}}")), { ok: { s: "working", at: 7 } });

  const sp = [
    { id: "s1", tabs: [{ id: "t1", status: "working", changed_at: 100, working_since: 50 }, { id: "t2", status: "done", changed_at: 0 }] },
    { id: "s2", tabs: [{ id: "t3", status: "idle" }] },
  ];
  const first = s.trackChanged({}, sp, 1000);
  assert.equal(first.changed, true);
  assert.deepEqual({ ...first.next.t1 }, { s: "working", at: 100 });
  assert.deepEqual({ ...first.next.t2 }, { s: "idle", at: 0 });
  assert.deepEqual({ ...first.next.t3 }, { s: "idle", at: 0 });

  // No state change: nothing written, same record returned.
  const same = s.trackChanged(first.next, sp, 2000);
  assert.equal(same.changed, false);
  assert.equal(same.next, first.next);

  // A real change stamps `now`; done -> idle after a look is not a change.
  sp[0].tabs[0].status = "blocked";
  sp[0].tabs[1].status = "idle";
  const second = s.trackChanged(first.next, sp, 3000);
  assert.equal(second.changed, true);
  assert.deepEqual({ ...second.next.t1 }, { s: "blocked", at: 3000 });
  assert.deepEqual({ ...second.next.t2 }, { s: "idle", at: 0 });

  // Old gone tabs are dropped once something changed; recent gone tabs stay.
  const now = s.CHANGED_KEEP_MS + 5000;
  const prev = { live: { s: "idle", at: 5 }, goneOld: { s: "idle", at: 0 }, goneNew: { s: "idle", at: now - 1000 } };
  const pruned = s.trackChanged(prev, [{ id: "s", tabs: [{ id: "live", status: "working", changed_at: 1 }] }], now);
  assert.equal(pruned.changed, true);
  assert.deepEqual(plain(Object.keys(pruned.next).sort()), ["goneNew", "live"]);
  assert.deepEqual({ ...pruned.next.live }, { s: "working", at: now });

  // sinceOf takes the newest tab stamp, 0 when nothing is known.
  assert.equal(s.sinceOf({ tabs: [{ id: "a" }, { id: "b" }] }, { a: { at: 10 }, b: { at: 40 } }), 40);
  assert.equal(s.sinceOf({ tabs: [{ id: "x" }] }, {}), 0);
  assert.equal(s.sinceOf({}, { a: { at: 10 } }), 0);
});
