/*
 * WholeScreen: the two guards a Herdr pane's xterm gets against xterm 6.0.0 — a grid change taken with room for the
 * reflow that would wrap Herdr's full-width rows out of a screen with no scrollback, and the write loop that one
 * exception ends for good (whole-screen.ts has what was measured). The laws of xterm itself, and the guards' effect on
 * xterm, are proven on xterm itself: test/ui/whole-screen-firefox.mjs.
 *
 * Spec 2026-12-18-herdview-v2-observed-pane 01.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { frameLoss, guardQueue, guardTerminal, REPINT_MAX, REPINT_WINDOW_MS, resizeWithRoom, type ParseQueue, type ResizableTerminal } from "../src/lib/client/whole-screen.ts";

/** xterm's write loop as it treats a queue: for each write the action, and once it returns, the write's callback. */
const drive = (queue: ParseQueue, writes: string[]): string[] => {
  const log: string[] = [];
  for (const write of writes) {
    queue._action(write);
    log.push(`callback ${write}`);
  }
  return log;
};

/** A terminal that only answers what `resizeWithRoom` asks: its grid and when it was told to change. */
function fakeTerminal(cols: number, rows: number, scrollback: number): ResizableTerminal & { told: string[] } {
  const grid = { cols, rows };
  const term: ResizableTerminal & { told: string[] } = {
    options: { scrollback },
    get cols() { return grid.cols; },
    get rows() { return grid.rows; },
    told: [],
    resize: (c, r) => { term.told.push(`${c}x${r} at scrollback ${term.options.scrollback}`); grid.cols = c; grid.rows = r; },
  };
  return term;
}

test("resizeWithRoom: a narrower grid is taken with room for the reflow — one line per row per wrap — and the room is given back", () => {
  const term = fakeTerminal(193, 40, 0);
  resizeWithRoom(term, 104, 40);
  assert.deepEqual(term.told, ["104x40 at scrollback 40"], "193 holds 104 twice: one line of room per row, while the grid changes");
  assert.deepEqual([term.options.scrollback, term.cols, term.rows], [0, 104, 40], "the scrollback the pane had: xterm trims what wrapped above the screen, from the top");
  term.told = [];
  resizeWithRoom(term, 194, 40);
  resizeWithRoom(term, 194, 40);
  assert.deepEqual(term.told, ["194x40 at scrollback 0"], "a wider grid needs no room, and the same grid is left alone (as the fit addon does)");
  term.told = [];
  resizeWithRoom(term, 104, 9);
  assert.deepEqual(term.told, ["104x9 at scrollback 40"], "the rows before the change are the ones that wrap; the grid is one change, whatever the scrollback becomes");
  const quarter = fakeTerminal(193, 40, 0);
  resizeWithRoom(quarter, 50, 40);
  assert.deepEqual(quarter.told, ["50x40 at scrollback 120"], "193 holds 50 four times: three lines of room per row");
});

test("resizeWithRoom: a terminal that already has the room — a mirror's scrollback — is resized as before, scrollback untouched", () => {
  const mirror = fakeTerminal(193, 40, 10_000);
  resizeWithRoom(mirror, 60, 40);
  assert.deepEqual([mirror.told, mirror.options.scrollback], [["60x40 at scrollback 10000"], 10_000]);
  const unset = fakeTerminal(80, 24, 0);
  (unset.options as { scrollback?: number }).scrollback = undefined;
  resizeWithRoom(unset, 40, 24);
  assert.deepEqual([unset.told, unset.options.scrollback], [["40x24 at scrollback 24"], undefined], "no scrollback said is none, and is left as it was");
});

test("guardQueue: a frame xterm cannot parse is reported and lost; its callback still runs and the frames after it still parse", () => {
  const parsed: string[] = [];
  const queue: ParseQueue = {
    _action: (data) => {
      parsed.push(String(data));
      if (data === "bad") throw new TypeError("a frame xterm cannot draw");
    },
  };
  const thrown: unknown[] = [];
  guardQueue(queue, (error) => thrown.push(error));
  assert.deepEqual(drive(queue, ["first", "bad", "after"]), ["callback first", "callback bad", "callback after"], "the loop is not ended by the exception");
  assert.deepEqual(parsed, ["first", "bad", "after"], "every write reached the parse");
  assert.equal(thrown.length, 1, "the loss is reported once");
  assert.match(String(thrown[0]), /cannot draw/);
});

test("guardQueue: what the parse returns is the loop's — an async handler's promise, unaltered — and the flag comes through", () => {
  const result = Promise.resolve(true);
  const seen: boolean[] = [];
  const queue: ParseQueue = { _action: (_data, promiseResult) => { seen.push(promiseResult === true); return result; } };
  guardQueue(queue, () => { throw new Error("nothing is thrown here"); });
  assert.equal(queue._action("x", true), result, "the same promise, not wrapped");
  assert.equal(queue._action("y", false), result);
  assert.deepEqual(seen, [true, false]);
});

test("guardQueue: a failing frame returns nothing to the loop, as a plain parse would", () => {
  const queue: ParseQueue = { _action: () => { throw new RangeError("half a sequence"); } };
  guardQueue(queue, () => {});
  assert.equal(queue._action("broken"), undefined);
});

test("guardTerminal: the queue is reached through the terminal, the way xterm 6.0.0 keeps it, and guarded there", () => {
  const thrown: string[] = [];
  const term = { _core: { _writeBuffer: { _action: (_data: string) => { throw new TypeError("a frame xterm cannot draw"); } } } };
  guardTerminal(term, (error) => thrown.push(String(error)));
  assert.equal(term._core._writeBuffer._action("broken"), undefined, "the loss is caught on the terminal's own queue");
  assert.equal(thrown.length, 1);
  assert.doesNotThrow(() => guardTerminal({}, () => {}), "a terminal without the queue is left alone — whole-screen-firefox.mjs proves the path on the shipped build");
});

test("frameLoss: every loss is counted, and the screen is asked for again at most three times in ten seconds", () => {
  let at = 0;
  let counted = 0;
  let asks = 0;
  const lost = frameLoss({ count: () => counted++, repaint: () => asks++ }, { now: () => at });
  for (let i = 0; i < 5; i++) lost();
  assert.deepEqual([counted, asks], [5, REPINT_MAX], "five losses: three asks");
  at = REPINT_WINDOW_MS - 1;
  lost();
  assert.equal(asks, REPINT_MAX, "a loss at the end of the window: still no fourth ask");
  at = REPINT_WINDOW_MS;
  lost();
  assert.equal(asks, REPINT_MAX + 1, "the window over: the screen is asked for again");
  at = 3 * REPINT_WINDOW_MS;
  lost(); lost();
  assert.equal(asks, REPINT_MAX + 3, "a window long past counts as new");
});
