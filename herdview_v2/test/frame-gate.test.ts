/*
 * FrameGate: what a device does with a Herdr pane's frames around a change of grid. A frame is drawn for one grid,
 * and xterm parses a write in a later task — a frame parsed at a grid it was not drawn for puts its rows where they
 * do not belong, until Herdr's frame for the new grid. (The TypeError measured on the real bridge on 2026-12-19 was
 * another law: xterm's own, see whole-screen.ts.)
 *
 * Spec 2026-12-18-herdview-v2-observed-pane 01.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { FrameGate } from "../src/lib/client/frame-gate.ts";

test("a frame drawn for the terminal's grid may be parsed; one drawn for another may not; an untagged one always may", () => {
  assert.equal(FrameGate.fits([104, 30], 104, 30), true, "the grid it was drawn for");
  assert.equal(FrameGate.fits([104, 30], 104, 40), false, "the rows moved on (a lease asked the browser's rows while it was in flight)");
  assert.equal(FrameGate.fits([104, 30], 193, 30), false, "the columns moved on");
  assert.equal(FrameGate.fits([104, 30], 193, 40), false, "both");
  assert.equal(FrameGate.fits(undefined, 193, 40), true, "no grid: not drawn for one (a plain PTY's output)");
});

test("a change of grid with nothing queued runs now: nothing is left for a later parse to run", () => {
  const gate = new FrameGate();
  let ran = 0;
  assert.equal(gate.waits(() => { ran++; }), false, "the caller runs it");
  gate.written(7);
  assert.equal(gate.parsed(7), undefined, "no change waited: the parse hands back nothing");
  assert.equal(ran, 0);
  assert.equal(gate.size, 0);
});

test("a change of grid with a frame queued waits, and runs from the parse of the last queued frame — once", () => {
  const gate = new FrameGate();
  let ran = 0;
  gate.written(0);
  gate.written(1);
  gate.written(2);
  assert.equal(gate.size, 3);
  assert.equal(gate.waits(() => { ran++; }), true, "three frames not parsed yet: it waits");
  assert.equal(ran, 0, "nothing runs while they are queued");
  assert.equal(gate.parsed(0), undefined, "two still queued");
  assert.equal(gate.parsed(1), undefined, "one still queued");
  const run = gate.parsed(2);
  assert.equal(typeof run, "function", "the last one hands the change back");
  assert.equal(ran, 0, "handed back, not run: the caller runs it after its own work for the parse");
  run!();
  assert.equal(ran, 1);
  assert.equal(gate.size, 0);
  gate.written(3);
  assert.equal(gate.parsed(3), undefined, "nothing waits anymore: a frame after the change is just parsed");
  assert.equal(gate.waits(() => { ran = 100; }), false, "and the next change with an empty queue runs now again");
});

test("changes due while frames stay queued: the latest one wins, the ones before never run", () => {
  // A lease's fit waits, then the pane is released before the queue drains: the release's grid is the one due.
  const gate = new FrameGate();
  const ran: string[] = [];
  gate.written(0);
  gate.written(1);
  assert.equal(gate.waits(() => { ran.push("lease"); }), true);
  assert.equal(gate.waits(() => { ran.push("release"); }), true);
  assert.equal(gate.parsed(0), undefined, "one still queued");
  const run = gate.parsed(1)!;
  run();
  assert.deepEqual(ran, ["release"]);
});

test("a change applied without waiting cancels the one that waited", () => {
  // The queue is still not drained and a fit runs anyway (the grid it wants is the terminal's already): the ask
  // that waited must not run from the parse still to come.
  const gate = new FrameGate();
  let ran = 0;
  gate.written(0);
  gate.waits(() => { ran++; });
  gate.cancel();
  assert.equal(gate.parsed(0), undefined, "nothing is handed back");
  assert.equal(ran, 0);
  gate.cancel(); // twice is nothing
});

test("a parse the gate never saw a write for hands back nothing and breaks nothing", () => {
  const gate = new FrameGate();
  gate.written(0);
  gate.waits(() => { throw new Error("must not run: a frame is still queued"); });
  assert.equal(gate.parsed(9), undefined, "an unknown seq parses nothing");
  assert.equal(gate.size, 1, "the queued frame still counts");
  assert.equal(typeof gate.parsed(0), "function", "and its parse still drains the queue");
});
