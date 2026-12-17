// learn-04 02: the tree row's counts come from the attention store (waiting) and the pane's state (working).
import assert from "node:assert/strict";
import { test } from "node:test";
import { observe, spaceIdOf, type PaneInput, type SeenStore } from "../src/lib/client/attention-store.ts";
import { treeCounts } from "../src/ui/attention/tree-counts.ts";

const T0 = 1_000_000;
const seen: SeenStore = { load: () => new Map(), save: () => {} };
const pane = (paneKey: string, state: string | null): PaneInput => ({ paneKey, state, place: { machineId: "host:local", spaceId: spaceIdOf("local", "w1") } });

test("treeCounts: a blocked pane is waiting by the store's rule; a working pane is running by its state", () => {
  const snapshot = observe({ panes: new Map(), mutedMachines: [], mutedSpaces: [], seen: new Map() }, "local", [pane("p1", "blocked"), pane("p2", "working"), pane("p3", "done")], T0);
  const counts = treeCounts(snapshot, "local", [
    { key: "p1", state: "blocked", waiting: false },
    { key: "p2", state: "working", waiting: false },
    { key: "p3", state: "done", waiting: false },
  ]);
  assert.deepEqual(counts, { running: 1, waiting: 1 });
});

test("treeCounts: an unobserved pane does not count as waiting; a mute does not hide a wait; a finished pane counts as neither", () => {
  const snapshot = observe({ panes: new Map(), mutedMachines: [], mutedSpaces: [], seen: new Map() }, "local", [pane("p1", "blocked"), pane("p2", "blocked")], T0);
  const muted = { ...snapshot, mutedSpaces: [spaceIdOf("local", "w1")] };
  const leaves = [
    { key: "p1", state: "blocked", waiting: true },
    { key: "p2", state: "blocked", waiting: true },
    { key: "p3", state: "blocked", waiting: true },
  ];
  assert.deepEqual(treeCounts(muted, "local", leaves), { running: 0, waiting: 2 }, "the unobserved p3 is not counted, the muted ones still wait");
  const finished = observe(snapshot, "local", [pane("p1", "working"), pane("p2", "blocked")], T0 + 1000);
  const done = observe(finished, "local", [pane("p1", "done"), pane("p2", "blocked")], T0 + 2000);
  assert.equal(treeCounts(done, "local", [{ key: "p1", state: "done", waiting: false }, { key: "p2", state: "blocked", waiting: false }]).running, 0);
  assert.equal(treeCounts(done, "local", [{ key: "p1", state: "done", waiting: false }, { key: "p2", state: "blocked", waiting: false }]).waiting, 1, "a fresh finish is not a wait and not a run");
});
