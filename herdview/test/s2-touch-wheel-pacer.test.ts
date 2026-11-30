/*
 * Slice S2 / A17: the touch wheel pacer is pure, so a hand-driven frame clock proves the pacing —
 * one step per frame, in order, bounded queue, a reversal starts fresh, and the speed preference.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createTouchWheelPacer, dragSteps, QUEUE_LIMIT, REPORTS_PER_FRAME, wheelSpeed } from "../src/lib/client/touch-wheel-pacer.ts";

function manualFrames() {
  const queue: Array<() => void> = [];
  let next = 1;
  return {
    clock: {
      request: (callback: () => void) => { queue.push(callback); return next++; },
      cancel: (handle: number) => { queue[handle] = () => {}; },
    },
    /** Runs the frame the pacer asked for, as the browser would. */
    frame() {
      const callback = queue.shift();
      assert.ok(callback, "the pacer asked for a frame");
      callback();
    },
    get waiting() { return queue.length; },
  };
}

test("steps leave the pacer one per frame, in order", () => {
  const frames = manualFrames();
  const sent: number[] = [];
  const pacer = createTouchWheelPacer((steps) => sent.push(steps), frames.clock);
  pacer.push(-5);
  assert.deepEqual(sent, [], "nothing is emitted from the input handler");
  assert.equal(pacer.pending, 5);
  frames.frame();
  assert.deepEqual(sent, [-1]);
  frames.frame();
  assert.deepEqual(sent, [-1, -1]);
  assert.equal(REPORTS_PER_FRAME, 1);
  while (pacer.pending > 0) frames.frame();
  assert.deepEqual(sent, [-1, -1, -1, -1, -1]);
  assert.equal(frames.waiting, 0, "no frame is asked for once the queue is empty");
});

test("the queue is bounded: a long flick drops its oldest steps and reports it", () => {
  const frames = manualFrames();
  const pacer = createTouchWheelPacer(() => {}, frames.clock);
  pacer.push(-(QUEUE_LIMIT + 20));
  assert.equal(pacer.pending, QUEUE_LIMIT);
  assert.equal(pacer.dropped, 20);
  assert.equal(pacer.peak, QUEUE_LIMIT);
});

test("a reversal mid-gesture starts from the new direction", () => {
  const frames = manualFrames();
  const sent: number[] = [];
  const pacer = createTouchWheelPacer((steps) => sent.push(steps), frames.clock);
  pacer.push(-3);
  pacer.push(2);
  assert.equal(pacer.pending, 2);
  frames.frame();
  assert.deepEqual(sent, [1], "forward, not the 2 lines still owed backward");
});

test("cancel and dispose drop everything and ask for no further frames", () => {
  const frames = manualFrames();
  const sent: number[] = [];
  const pacer = createTouchWheelPacer((steps) => sent.push(steps), frames.clock);
  pacer.push(-4);
  pacer.cancel();
  assert.equal(pacer.pending, 0);
  pacer.push(-2);
  frames.frame();
  pacer.dispose();
  assert.equal(pacer.pending, 0);
  pacer.push(-9);
  assert.equal(pacer.pending, 0, "a disposed pacer takes nothing");
  assert.deepEqual(sent, [-1]);
});

test("a drag becomes whole lines at the requested speed", () => {
  assert.equal(dragSteps(100, 20, 1), 5);
  assert.equal(dragSteps(-100, 20, 1), -5);
  assert.equal(dragSteps(100, 20, 2), 10);
  assert.equal(dragSteps(19, 20, 1), 0, "less than a line does not move");
  assert.equal(dragSteps(100, 0, 1), 0, "no line height, no steps");
  assert.equal(dragSteps(100, 20, 0), 0);
  assert.equal(dragSteps(Number.NaN, 20, 1), 0);
});

test("the speed preference is 1× without storage and its stored number otherwise", (t: TestContext) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    value: { getItem: (k: string) => map.get(k) ?? null } as Storage,
    configurable: true,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
  assert.equal(wheelSpeed(), 1);
  map.set("herdview.pref.s3.wheelSpeed", "1.5");
  assert.equal(wheelSpeed(), 1.5);
  map.set("herdview.pref.s3.wheelSpeed", "0");
  assert.equal(wheelSpeed(), 1, "zero is not a speed");
  map.set("herdview.pref.s3.wheelSpeed", JSON.stringify("fast"));
  assert.equal(wheelSpeed(), 1);
});
