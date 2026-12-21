import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DISCONNECTED_GRACE_MS, deliverable, emptyWatch, watchStep, type NotifyPrefs, type WatchInput } from "../src/lib/client/notifier.ts";

const PREFS: NotifyPrefs = {
  os: true, sound: true, waiting: true, error: true, disconnected: true,
  quiet: false, quietStart: "22:00", quietEnd: "07:00",
};

const input = (over: Partial<WatchInput> = {}): WatchInput => ({
  status: "online",
  inventory: { hc: "current" },
  terminals: [],
  muted: [],
  ...over,
});

const pane = (key: string, state: string | null, title = key) => ({ key, backend: "hc", title, state });

describe("watchStep", () => {
  test("the first snapshot only learns: a pane already waiting on load does not notify", () => {
    const { events } = watchStep(emptyWatch(), input({ terminals: [pane("hc:1", "blocked")] }));
    assert.deepEqual(events, []);
  });

  test("a pane that starts waiting raises one waiting event, once", () => {
    const first = watchStep(emptyWatch(), input({ terminals: [pane("hc:1", "working", "builder")] }));
    const second = watchStep(first.watch, input({ terminals: [pane("hc:1", "blocked", "builder")] }));
    assert.equal(second.events.length, 1);
    assert.deepEqual({ kind: second.events[0]!.kind, terminalKey: second.events[0]!.terminalKey, title: second.events[0]!.title },
      { kind: "waiting", terminalKey: "hc:1", title: "builder" });
    const third = watchStep(second.watch, input({ terminals: [pane("hc:1", "blocked", "builder")] }));
    assert.deepEqual(third.events, [], "still waiting is not a new edge");
  });

  test("a pane first seen after load that is already waiting does notify", () => {
    const first = watchStep(emptyWatch(), input({ terminals: [] }));
    const second = watchStep(first.watch, input({ terminals: [pane("hc:2", "blocked")] }));
    assert.equal(second.events[0]?.kind, "waiting");
  });

  test("a source that is re-checking cannot raise an edge, and keeps what it knew", () => {
    const first = watchStep(emptyWatch(), input({ terminals: [pane("hc:1", "working")] }));
    const stale = watchStep(first.watch, input({ inventory: { hc: "revalidating" }, terminals: [pane("hc:1", "blocked")] }));
    assert.deepEqual(stale.events, []);
    const confirmed = watchStep(stale.watch, input({ terminals: [pane("hc:1", "blocked")] }));
    assert.equal(confirmed.events.length, 1, "the read that confirms it raises the edge");
  });

  test("a muted pane never notifies", () => {
    const first = watchStep(emptyWatch(), input({ terminals: [pane("hc:1", "working")] }));
    const second = watchStep(first.watch, input({ terminals: [pane("hc:1", "blocked")], muted: ["hc:1"] }));
    assert.deepEqual(second.events, []);
  });

  test("a drop is announced only after the five-second grace, once", () => {
    const t0 = 1_000_000;
    const online = watchStep(emptyWatch(), input(), t0 - 1000);
    const dropped = watchStep(online.watch, input({ status: "reconnecting" }), t0);
    assert.deepEqual(dropped.events, []);
    assert.equal(dropped.retryIn, DISCONNECTED_GRACE_MS);
    const early = watchStep(dropped.watch, input({ status: "reconnecting" }), t0 + 4999);
    assert.deepEqual(early.events, []);
    assert.equal(early.retryIn, 1);
    const due = watchStep(early.watch, input({ status: "reconnecting" }), t0 + 5000);
    assert.deepEqual(due.events.map((event) => event.kind), ["disconnected"]);
    assert.equal(due.retryIn, undefined);
    const later = watchStep(due.watch, input({ status: "reconnecting" }), t0 + 9000);
    assert.deepEqual(later.events, [], "one drop, one event");
    assert.equal(later.retryIn, undefined);
  });

  test("retryIn counts down while down and clears once back online", () => {
    const t0 = 1_000_000;
    const online = watchStep(emptyWatch(), input(), t0 - 1000);
    const dropped = watchStep(online.watch, input({ status: "reconnecting" }), t0);
    assert.equal(dropped.retryIn, 5000);
    const mid = watchStep(dropped.watch, input({ status: "reconnecting" }), t0 + 3000);
    assert.deepEqual(mid.events, []);
    assert.equal(mid.retryIn, 2000);
    const back = watchStep(mid.watch, input({ status: "online" }), t0 + 4000);
    assert.deepEqual(back.events, []);
    assert.equal(back.retryIn, undefined);
  });

  test("online before the grace emits nothing; the next drop is timed afresh", () => {
    const t0 = 1_000_000;
    const t1 = 2_000_000;
    const online = watchStep(emptyWatch(), input(), t0 - 1000);
    const dropped = watchStep(online.watch, input({ status: "reconnecting" }), t0);
    const back = watchStep(dropped.watch, input({ status: "online" }), t0 + 3000);
    assert.deepEqual(back.events, []);
    assert.equal(back.retryIn, undefined);
    const again = watchStep(back.watch, input({ status: "reconnecting" }), t1);
    assert.deepEqual(again.events, []);
    assert.equal(again.retryIn, 5000);
    const early = watchStep(again.watch, input({ status: "reconnecting" }), t1 + 4999);
    assert.deepEqual(early.events, []);
    assert.equal(early.retryIn, 1);
    const due = watchStep(early.watch, input({ status: "reconnecting" }), t1 + 5000);
    assert.deepEqual(due.events.map((event) => event.kind), ["disconnected"]);
    assert.equal(due.retryIn, undefined);
    const later = watchStep(due.watch, input({ status: "reconnecting" }), t1 + 9000);
    assert.deepEqual(later.events, [], "one event for this drop");
  });

  test("reconnecting to offline inside the grace keeps the first downSince", () => {
    const t0 = 1_000_000;
    const online = watchStep(emptyWatch(), input(), t0 - 1000);
    const dropped = watchStep(online.watch, input({ status: "reconnecting" }), t0);
    const offline = watchStep(dropped.watch, input({ status: "offline" }), t0 + 2000);
    assert.deepEqual(offline.events, []);
    assert.equal(offline.retryIn, 3000);
    const early = watchStep(offline.watch, input({ status: "offline" }), t0 + 4999);
    assert.deepEqual(early.events, []);
    const due = watchStep(early.watch, input({ status: "offline" }), t0 + 5000);
    assert.deepEqual(due.events.map((event) => event.kind), ["disconnected"]);
    const later = watchStep(due.watch, input({ status: "reconnecting" }), t0 + 9000);
    assert.deepEqual(later.events, [], "the drop is still one event");
  });

  test("a host that never was online does not raise a disconnected event", () => {
    const fresh = watchStep(emptyWatch(), input({ status: "connecting" }), 1_000);
    const offline = watchStep(fresh.watch, input({ status: "offline" }), 2_000);
    assert.deepEqual(offline.events, [], "never online, never dropped");
    assert.equal(offline.retryIn, undefined);
    assert.deepEqual(watchStep(offline.watch, input({ status: "offline" }), 10_000).events, []);
  });

  test("the first snapshot only learns, even when it is offline", () => {
    const first = watchStep(emptyWatch(), input({ status: "offline" }), 1_000);
    assert.deepEqual(first.events, []);
    assert.equal(first.retryIn, undefined);
    assert.deepEqual(watchStep(first.watch, input({ status: "offline" }), 10_000).events, []);
  });
});

describe("deliverable", () => {
  const waiting = { id: "w", kind: "waiting" as const, title: "builder", terminalKey: "hc:1" };
  const dropped = { id: "d", kind: "disconnected" as const, title: "" };
  const noon = new Date(2026, 11, 3, 12, 0);
  const night = new Date(2026, 11, 3, 23, 30);

  test("each event kind obeys its own switch", () => {
    assert.deepEqual(deliverable([waiting, dropped], { ...PREFS, waiting: false }, noon), [dropped]);
    assert.deepEqual(deliverable([waiting, dropped], { ...PREFS, disconnected: false }, noon), [waiting]);
  });

  test("quiet hours silence everything, across midnight", () => {
    const quiet = { ...PREFS, quiet: true };
    assert.deepEqual(deliverable([waiting, dropped], quiet, night), []);
    assert.deepEqual(deliverable([waiting, dropped], quiet, noon), [waiting, dropped]);
  });

  test("nothing is delivered when neither the OS nor the chime is on", () => {
    assert.deepEqual(deliverable([waiting], { ...PREFS, os: false, sound: false }, noon), []);
  });

  test("a disconnected event still obeys its switch and quiet hours", () => {
    assert.deepEqual(deliverable([dropped], { ...PREFS, disconnected: false }, noon), []);
    assert.deepEqual(deliverable([dropped], { ...PREFS, quiet: true }, night), []);
  });
});
