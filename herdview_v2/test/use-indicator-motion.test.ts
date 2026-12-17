// learn-04 02: the indicator motion rule — pure arithmetic, no DOM. The hook and its listeners are proven in the suite.
import assert from "node:assert/strict";
import { test } from "node:test";
import { motionState } from "../src/ui/motion/use-indicator-motion.ts";

test("motionState: moving only when the tab is visible and the mark is shown", () => {
  assert.equal(motionState({ reduced: false, visible: true, showing: true }), "moving");
  assert.equal(motionState({ reduced: false, visible: false, showing: true }), "held", "hidden tab holds");
  assert.equal(motionState({ reduced: false, visible: true, showing: false }), "held", "unshown mark holds");
  assert.equal(motionState({ reduced: false, visible: false, showing: false }), "held", "hidden and unshown holds");
});

test("motionState: reduced motion rests, and resting outranks held", () => {
  assert.equal(motionState({ reduced: true, visible: true, showing: true }), "resting");
  assert.equal(motionState({ reduced: true, visible: false, showing: true }), "resting", "hidden under reduced motion is resting, not held");
  assert.equal(motionState({ reduced: true, visible: true, showing: false }), "resting", "unshown under reduced motion is resting, not held");
  assert.equal(motionState({ reduced: true, visible: false, showing: false }), "resting", "both under reduced motion is resting");
});
