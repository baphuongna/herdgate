// learn-03: the follow-bottom rule — pure arithmetic, no DOM.
import assert from "node:assert/strict";
import { test } from "node:test";
import { arrivedSince, atEnd, FOLLOW_EDGE_PX, followCount, jumpBehavior, jumpLabel } from "../src/ui/chat/follow-bottom.ts";

test("atEnd: within 48 px of the end counts as the end", () => {
  assert.equal(FOLLOW_EDGE_PX, 48);
  assert.equal(atEnd(600, 1000, 400), true, "at the very end (scrollTop 600 = 1000 - 400)");
  assert.equal(atEnd(553, 1000, 400), true, "47 px above the end");
  assert.equal(atEnd(552, 1000, 400), false, "48 px above the end: the edge itself is outside (the rule is strict, as before)");
  assert.equal(atEnd(0, 1000, 400), false, "at the top");
  assert.equal(atEnd(0, 100, 400), true, "shorter than the viewport: always at the end");
});

test("detached + 3 versions → count 3; a version while stuck → 0; jump → 0 and stuck; reaching the end → 0", () => {
  // the hook's loop: count = followCount(count, stuck) per version
  let count = 0;
  count = followCount(count, true); assert.equal(count, 0, "stuck: nothing to count");
  count = followCount(count, false); count = followCount(count, false); count = followCount(count, false);
  assert.equal(count, 3, "detached: three versions counted");
  count = followCount(count, true); assert.equal(count, 0, "stuck again (a jump, or scrolled to the end): 0");
  count = followCount(count, false); assert.equal(count, 1);
  // with a size: the pill counts lines, not polls
  count = followCount(0, false, 3); assert.equal(count, 3, "one poll that brought three lines");
  count = followCount(count, false, 0); assert.equal(count, 3, "a change that brought no line adds nothing");
  count = followCount(count, true, 5); assert.equal(count, 0, "stuck: whatever arrived is in view");
});

test("arrivedSince: the lines a change brought, by id — the tail is a sliding window, lengths cannot tell", () => {
  const ids = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `u:${from + i}`);
  assert.equal(arrivedSince(null, ids(0, 3)), 3, "the first change: everything is new");
  assert.equal(arrivedSince(new Set(ids(0, 200)), ids(1, 203)), 3, "200 shown before, 200 shown after, 3 new at the end");
  assert.equal(arrivedSince(new Set(ids(0, 200)), ids(0, 200)), 0, "no change");
  assert.equal(arrivedSince(new Set(ids(0, 200)), ids(0, 180)), 0, "a shorter tail brought nothing new");
});

test("jumpLabel: hidden while stuck; 'Jump to latest' when detached with nothing new; 'N new lines' otherwise", () => {
  assert.deepEqual(jumpLabel(true, 0), { kind: "hidden" });
  assert.deepEqual(jumpLabel(true, 5), { kind: "hidden" });
  assert.deepEqual(jumpLabel(false, 0), { kind: "latest" });
  assert.deepEqual(jumpLabel(false, 1), { kind: "count", count: 1 });
  assert.deepEqual(jumpLabel(false, 12), { kind: "count", count: 12 });
});

test("jumpBehavior: smooth unless the device asks for less motion", () => {
  assert.equal(jumpBehavior(false), "smooth");
  assert.equal(jumpBehavior(true), "auto");
});
