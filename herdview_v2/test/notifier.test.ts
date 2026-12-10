import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { deliverable, emptyWatch, watchStep, type NotifyPrefs, type WatchInput } from "../src/lib/client/notifier.ts";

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

  test("losing an online connection raises a disconnected event; connecting does not", () => {
    const online = watchStep(emptyWatch(), input());
    const dropped = watchStep(online.watch, input({ status: "reconnecting" }));
    assert.deepEqual(dropped.events.map((event) => event.kind), ["disconnected"]);
    const still = watchStep(dropped.watch, input({ status: "offline" }));
    assert.deepEqual(still.events, [], "one drop, one event");
    const fresh = watchStep(emptyWatch(), input({ status: "connecting" }));
    assert.deepEqual(watchStep(fresh.watch, input({ status: "offline" })).events, [], "never online, never dropped");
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
});
