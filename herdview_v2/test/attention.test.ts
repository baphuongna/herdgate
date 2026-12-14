// learn-07: the attention model — why a pane wants the person, cleared by presence, hidden by a mute. Pure: no host, no clock.
import assert from "node:assert/strict";
import { test } from "node:test";
import { firstLine, isFinishEdge, nextMark, pruneSeen, reasonOf, seenCovers, seenFrom, type AttentionSeen } from "../src/lib/client/attention.ts";
import {
  createAttention, finishedCount, isMuted, observe, paneIdOf, reasonFor, spaceIdOf,
  type AttentionSnapshot, type PaneInput, type SeenStore, type Timers,
} from "../src/lib/client/attention-store.ts";

const T0 = 1_000_000;

test("working → done or idle off screen is finished; on screen it is nothing; a wait is a wait on screen or not", () => {
  assert.ok(isFinishEdge("working", "done") && isFinishEdge("working", "idle"), "the finish edge");
  assert.equal(isFinishEdge("blocked", "done"), false, "a wait that ends is not a finished turn");
  const finished = nextMark(null, "working", "done", false, T0);
  assert.deepEqual(finished, { reason: "finished", since: T0, at: T0 });
  assert.equal(nextMark(null, "working", "done", true, T0), null, "seen as it ended: no mark");
  const wait = nextMark(null, "idle", "blocked", false, T0);
  assert.deepEqual(wait, { reason: "waiting", since: T0, at: T0 });
  assert.equal(nextMark(wait, "blocked", "blocked", true, T0 + 5), wait, "a wait keeps its first moment and survives presence");
  assert.equal(nextMark(finished, "done", "done", false, T0 + 5), finished, "finished stays while the state lasts");
  assert.equal(nextMark(finished, "done", "idle", false, T0 + 5), finished, "...and through done → idle");
});

test("a new turn clears the mark; no state is no information; a wait that ends without a turn marks nothing", () => {
  const finished = nextMark(null, "working", "idle", false, T0)!;
  assert.equal(nextMark(finished, "idle", "working", false, T0 + 1), null, "working clears");
  assert.equal(nextMark(finished, "idle", null, false, T0 + 1), finished, "unknown keeps the mark");
  assert.equal(nextMark(finished, "idle", "unknown", false, T0 + 1), finished, "'unknown' keeps the mark");
  assert.equal(nextMark(null, "working", "unknown", false, T0), null, "nothing before, nothing after");
  // The edge through a gap is the store's to read (it keeps the last informative status): see the store tests.
  const wait = nextMark(null, "idle", "blocked", false, T0)!;
  assert.equal(nextMark(wait, "blocked", "done", false, T0 + 1), null, "blocked → done is the wait ending, not a turn ending");
});

test("a mute hides finished (and bell), never waiting; presence hides everything but a wait", () => {
  const finished = nextMark(null, "working", "done", false, T0)!;
  const wait = nextMark(null, "idle", "blocked", false, T0)!;
  assert.equal(reasonOf(finished, false, false), "finished");
  assert.equal(reasonOf(finished, true, false), null, "muted");
  assert.equal(reasonOf(finished, false, true), null, "on screen");
  assert.equal(reasonOf(wait, true, false), "waiting", "a muted machine still asks");
  assert.equal(reasonOf(wait, false, true), "waiting", "an on-screen pane still asks");
  assert.equal(reasonOf({ ...finished, reason: "bell" }, true, false), null, "bell is muted like finished");
  assert.equal(reasonOf(null, false, false), null);
});

test("seen records cover a finish of the same state set before them; a record of another state does not", () => {
  const seen = seenFrom(JSON.parse(JSON.stringify({ at: T0 + 10, state: "done" })));
  assert.deepEqual(seen, { at: T0 + 10, state: "done" });
  assert.equal(seenFrom("nope"), null);
  assert.equal(seenFrom({ at: "1", state: "done" }), null);
  const finished = nextMark(null, "working", "done", false, T0)!;
  assert.equal(seenCovers(seen, "done", finished), true, "seen after the mark");
  assert.equal(seenCovers(seen, "idle", finished), false, "another state");
  assert.equal(seenCovers({ at: T0 - 1, state: "done" }, "done", finished), false, "seen before the mark");
  assert.equal(seenCovers(null, "done", finished), false);
  assert.deepEqual(pruneSeen([{ at: 1 }, { at: 3 }, { at: 2 }], 2), [{ at: 3 }, { at: 2 }], "the newest kept");
  assert.equal(firstLine("  \nDone here.\nMore"), "Done here.");
  assert.equal(firstLine("x".repeat(200)), `${"x".repeat(159)}…`);
  assert.equal(firstLine(""), null);
});

function memorySeen(): SeenStore & { records: Map<string, AttentionSeen> } {
  const records = new Map<string, AttentionSeen>();
  return { records, load: () => new Map(records), save: (id, seen) => { records.set(id, seen); } };
}

function fakeTimers(): Timers & { fire(): void; pending(): number } {
  let handle: (() => void) | null = null;
  return {
    setTimeout(fn) { handle = fn; return 1; },
    clearTimeout() { handle = null; },
    fire() { const fn = handle; handle = null; fn?.(); },
    pending: () => (handle === null ? 0 : 1),
  };
}

const pane = (paneKey: string, state: string | null, machineId = "host:local", spaceId: string | null = spaceIdOf("local", "w1")): PaneInput => ({ paneKey, state, place: { machineId, spaceId } });

/** A controller over an in-memory seen store, a clock the test moves and timers the test fires. */
function rig() {
  const seen = memorySeen();
  const timers = fakeTimers();
  const clock = { now: T0 };
  const controller = createAttention({ seen, timers, now: () => clock.now });
  const observe_ = (panes: PaneInput[], at = clock.now): AttentionSnapshot => { clock.now = at; controller.observePanes("local", panes, at); return controller.getSnapshot(); };
  return { controller, seen, timers, clock, observe: observe_, snapshot: () => controller.getSnapshot() };
}

test("the store: a finish seen off screen is marked and counted; seeing the pane clears it and remembers it; the same statuses again change nothing", () => {
  const r = rig();
  r.observe([pane("tui:p1", "working"), pane("tui:p2", "blocked")], T0);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:p1"), null);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:p2"), "waiting");
  r.observe([pane("tui:p1", "done"), pane("tui:p2", "blocked")], T0 + 1_000);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:p1"), "finished", "the edge, off screen");
  assert.equal(finishedCount(r.snapshot()), 1);
  const before = r.snapshot();
  let notified = 0;
  const stop = r.controller.subscribe(() => { notified++; });
  r.observe([pane("tui:p1", "done"), pane("tui:p2", "blocked")], T0 + 2_000);
  assert.equal(r.snapshot(), before, "nothing changed: the same snapshot object");
  assert.equal(notified, 0, "and nobody was told");

  // Presence: selected for VIEWED_MS.
  r.clock.now = T0 + 3_000;
  r.controller.viewing("local", "tui:p1", false);
  assert.equal(r.timers.pending(), 1, "a timer runs");
  r.controller.viewing("local", "tui:p1", false);
  assert.equal(r.timers.pending(), 1, "the same selection does not restart it");
  r.controller.viewing("local", "tui:p2", false);
  r.controller.viewing("local", "tui:p1", false);
  r.timers.fire();
  assert.deepEqual([...r.seen.records.keys()], ["local:tui:p1"], "seen after the full stay, once");
  assert.deepEqual(r.seen.records.get("local:tui:p1"), { at: T0 + 3_000, state: "done" });
  assert.equal(r.snapshot().panes.get(paneIdOf("local", "tui:p1"))?.mark, null, "the finish is cleared");
  assert.equal(notified, 1);
  // A re-observation of the same statuses does not bring it back.
  r.observe([pane("tui:p1", "done"), pane("tui:p2", "blocked")], T0 + 4_000);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:p1"), null);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:p2"), "waiting", "the wait is untouched by presence elsewhere");
  stop();
});

test("the store: a gap of `unknown` between working and done is still the edge; the pane's state stays the last informative one", () => {
  const r = rig();
  r.observe([pane("tui:p1", "working")], T0);
  const gapped = r.observe([pane("tui:p1", "unknown")], T0 + 10);
  assert.equal(gapped.panes.get(paneIdOf("local", "tui:p1"))?.state, "working", "unknown replaces nothing");
  r.observe([pane("tui:p1", "done")], T0 + 20);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:p1"), "finished", "working → unknown → done");
  assert.equal(r.snapshot().panes.get(paneIdOf("local", "tui:p1"))?.state, "done");
  r.observe([pane("tui:p1", null)], T0 + 30);
  assert.equal(r.snapshot().panes.get(paneIdOf("local", "tui:p1"))?.state, "done", "null is no information either");
});

test("the store: the chat view counts at once; a selection shorter than the stay does not; leaving cancels the timer", () => {
  const r = rig();
  r.observe([pane("tui:p1", "working")], T0);
  r.observe([pane("tui:p1", "done")], T0 + 1);
  assert.equal(finishedCount(r.snapshot()), 1);
  r.controller.viewing("local", "tui:p1", true);
  assert.equal(r.timers.pending(), 0, "no timer for the chat view");
  assert.equal(finishedCount(r.snapshot()), 0, "cleared at once");

  r.observe([pane("tui:p1", "working")], T0 + 2);
  r.observe([pane("tui:p1", "done")], T0 + 3);
  assert.equal(finishedCount(r.snapshot()), 1, "a new finish");
  r.controller.viewing("local", "tui:p1", false);
  assert.equal(r.timers.pending(), 1, "the stay runs");
  r.controller.viewing(null, null, false);
  assert.equal(r.timers.pending(), 0, "leaving before the stay cancels it");
  assert.equal(finishedCount(r.snapshot()), 1, "and the finish stays");
  r.controller.viewing("local", "tui:p1", false);
  r.controller.viewing("local", "tui:p1", true);
  r.timers.fire();
  assert.equal(finishedCount(r.snapshot()), 0, "a stale timer firing after the chat view opened clears nothing twice");
});

test("the store: acknowledging (the Needs you page) clears the listed finishes and remembers them", () => {
  const r = rig();
  r.observe([pane("tui:p1", "working"), pane("tui:p2", "working"), pane("tui:p3", "blocked")], T0);
  r.observe([pane("tui:p1", "done"), pane("tui:p2", "idle"), pane("tui:p3", "blocked")], T0 + 1);
  assert.equal(finishedCount(r.snapshot()), 2);
  r.clock.now = T0 + 5_000;
  r.controller.acknowledge([{ hostId: "local", paneKey: "tui:p1" }]);
  assert.equal(finishedCount(r.snapshot()), 1);
  assert.deepEqual(r.seen.records.get("local:tui:p1"), { at: T0 + 5_000, state: "done" });
  assert.equal(reasonFor(r.snapshot(), "local", "tui:p3"), "waiting", "a wait is not news to acknowledge");
  assert.deepEqual(r.snapshot().panes.get(paneIdOf("local", "tui:p2"))?.mark?.reason, "finished", "the other one waits for its own visit");
});

test("the store: a mute hides finished on that machine or space, never a wait; another machine is not affected", () => {
  const r = rig();
  r.observe([
    pane("tui:p1", "working", "host:local", spaceIdOf("local", "w1")),
    pane("tui:p2", "blocked", "host:local", spaceIdOf("local", "w1")),
    pane("tui:p3", "working", "host:other", spaceIdOf("other", "w9")),
  ], T0);
  r.observe([
    pane("tui:p1", "done", "host:local", spaceIdOf("local", "w1")),
    pane("tui:p2", "blocked", "host:local", spaceIdOf("local", "w1")),
    pane("tui:p3", "done", "host:other", spaceIdOf("other", "w9")),
  ], T0 + 1);
  assert.equal(finishedCount(r.snapshot()), 2);
  const snapshot = r.snapshot();
  const mutedMachine = { ...snapshot, mutedMachines: ["host:local"] };
  assert.equal(finishedCount(mutedMachine), 1, "the other host's finish stays");
  assert.equal(reasonFor(mutedMachine, "local", "tui:p1"), null);
  assert.equal(reasonFor(mutedMachine, "local", "tui:p2"), "waiting", "the wait survives the mute");
  const mutedSpace = { ...snapshot, mutedSpaces: [spaceIdOf("local", "w1")] };
  assert.equal(finishedCount(mutedSpace), 1, "a muted space hides its finish only");
  assert.equal(isMuted(mutedSpace, snapshot.panes.get(paneIdOf("local", "tui:p1"))!), true);
  assert.equal(isMuted(mutedSpace, snapshot.panes.get(paneIdOf("local", "tui:p3"))!), false, "the other machine's pane, on the same host");
  assert.equal(isMuted(mutedMachine, snapshot.panes.get(paneIdOf("local", "tui:p3"))!), false);
});

test("a worker's return marks nothing on its parent: the parent asking stays a wait, the worker's own end is its finish", () => {
  // Agents fixture: parent claude blocked on a delegate (waiting), worker codex working; the worker ends and returns.
  const r = rig();
  r.observe([pane("tui:parent", "blocked"), pane("tui:worker", "working")], T0);
  r.observe([pane("tui:parent", "blocked"), pane("tui:worker", "done")], T0 + 60_000);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:parent"), "waiting", "the return itself is not a reason; the parent still asks");
  assert.equal(reasonFor(r.snapshot(), "local", "tui:worker"), "finished", "the worker pane finished like any pane");
  // The parent resumes and ends its own turn off screen: that is its finish, from its own status.
  r.observe([pane("tui:parent", "working"), pane("tui:worker", "done")], T0 + 61_000);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:parent"), null);
  r.observe([pane("tui:parent", "done"), pane("tui:worker", "done")], T0 + 90_000);
  assert.equal(reasonFor(r.snapshot(), "local", "tui:parent"), "finished");
});

test("seen covers a finish another tab already showed; a reloaded device does not re-mark a pane whose state it has seen", () => {
  const seen = memorySeen();
  seen.records.set("local:tui:p1", { at: T0 + 50, state: "done" });
  const timers = fakeTimers();
  const clock = { now: T0 + 100 };
  const controller = createAttention({ seen, timers, now: () => clock.now });
  const step = (panes: PaneInput[], at: number): AttentionSnapshot => { clock.now = at; controller.observePanes("local", panes, at); return controller.getSnapshot(); };
  // The device loads with the pane already `done` (no edge observed): nothing.
  let snapshot = step([pane("tui:p1", "done")], T0 + 100);
  assert.equal(reasonFor(snapshot, "local", "tui:p1"), null);
  // A fresh turn ends off screen after the record: the edge is later than the seen record, so it marks.
  snapshot = step([pane("tui:p1", "working")], T0 + 200);
  snapshot = step([pane("tui:p1", "done")], T0 + 300);
  assert.equal(reasonFor(snapshot, "local", "tui:p1"), "finished", "a new finish after what was seen");
  // Another tab saw it as it ended: a record at or after the mark covers it on the next observation.
  seen.records.set("local:tui:p1", { at: T0 + 300, state: "done" });
  snapshot = { ...snapshot, seen: new Map(seen.records) };
  const next = observe(snapshot, "local", [pane("tui:p1", "done")], T0 + 400);
  assert.equal(reasonFor(next, "local", "tui:p1"), null, "seen by the other tab");
});
