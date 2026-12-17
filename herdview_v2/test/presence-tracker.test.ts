// learn-orca-paseo-3 ticket 03: the heartbeat's cadence (`src/lib/client/presence-tracker.ts`).
import { test } from "node:test";
import { ACTIVITY_THROTTLE_MS, HEARTBEAT_MS, nextHeartbeatIn, sent, shouldSend, tracker } from "../src/lib/client/presence-tracker.ts";
import assert from "node:assert/strict";

test("every 15 s while connected; the first heartbeat goes at once", () => {
  let state = tracker(true);
  assert.equal(shouldSend(state, "interval", 1_000), true);
  state = sent(state, 1_000);
  assert.equal(shouldSend(state, "interval", 1_000 + HEARTBEAT_MS - 1), false);
  assert.equal(shouldSend(state, "interval", 1_000 + HEARTBEAT_MS), true);
  assert.equal(nextHeartbeatIn(state, 1_000 + 9_000), HEARTBEAT_MS - 9_000);
  assert.equal(nextHeartbeatIn(sent(state, 20_000), 40_000), 0, "overdue is due now, not negative");
});

test("activity is throttled to 5 s; a visibility change sends at once", () => {
  const state = sent(tracker(true), 10_000);
  assert.equal(shouldSend(state, "activity", 10_000 + ACTIVITY_THROTTLE_MS - 1), false);
  assert.equal(shouldSend(state, "activity", 10_000 + ACTIVITY_THROTTLE_MS), true);
  assert.equal(shouldSend(state, "visibility", 10_000 + 1), true);
});

test("nothing goes out while disconnected, and no interval is scheduled", () => {
  const state = { lastSentAt: 5_000, connected: false };
  for (const trigger of ["interval", "activity", "visibility"] as const) assert.equal(shouldSend(state, trigger, 50_000), false, trigger);
  assert.equal(nextHeartbeatIn(state, 50_000), null);
  assert.equal(shouldSend(tracker(false), "visibility", 0), false);
});
