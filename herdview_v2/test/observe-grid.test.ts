/*
 * Spec 2026-12-18-herdview-v2-observed-pane, ticket 01 — the pure decisions of an observed Herdr pane's own grid:
 * which rows, which font, where a scroll step goes, where the box rests after a resize. No DOM here; the Firefox
 * suite (test/ui/observed-pane-firefox.mjs) proves the same on the real page with a fake Herdr that crops like
 * the real one, and test/ui/terminal-native-firefox.mjs on a real Herdr pane.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { OBSERVED_ROWS_MAX, OBSERVED_ROWS_MIN, browserCutTheRoom, fitKey, fontSearchCalls, isPinned, keptScrollTop, observedFont, observedPaneRows, pinTarget, stepDown, wheelTarget } from "../src/lib/client/observe-grid.ts";

/* ---------- rows ---------- */

test("01 rows: Herdr's count is the pane's rows", () => {
  assert.equal(observedPaneRows(75), 75, "the live pane's count (75 where stty said 75)");
  assert.equal(observedPaneRows(24), 24, "a small pane is asked small too: Herdr pads a screen under the ask");
  assert.equal(observedPaneRows(1), null, "under the attach's floor (5) is not a screen");
  assert.equal(observedPaneRows(4), null);
  assert.equal(observedPaneRows(OBSERVED_ROWS_MIN), OBSERVED_ROWS_MIN, "the floor itself is a screen");
  assert.equal(observedPaneRows(OBSERVED_ROWS_MAX), OBSERVED_ROWS_MAX, "the ceiling itself is a screen");
  assert.equal(observedPaneRows(OBSERVED_ROWS_MAX + 1), null, "above the ceiling: the box's grid");
});

test("01 rows: a missing or unusable report means the box's grid", () => {
  assert.equal(observedPaneRows(undefined), null);
  assert.equal(observedPaneRows(0), null);
  assert.equal(observedPaneRows(-40), null);
  assert.equal(observedPaneRows(40.5), null, "a fraction of a row is not a screen");
  assert.equal(observedPaneRows(Number.NaN), null);
  assert.equal(observedPaneRows(Number.POSITIVE_INFINITY), null);
});

/* ---------- font ---------- */

test("01 font: the next half pixel down, never below the floor", () => {
  assert.equal(stepDown(13, 7), 12.5);
  assert.equal(stepDown(12.5, 7), 12);
  assert.equal(stepDown(12, 7), 11.5);
  assert.equal(stepDown(7.5, 7), 7);
  assert.equal(stepDown(7, 7), 7, "at the floor it stays");
  assert.equal(stepDown(6, 7), 7, "never below the floor");
  assert.equal(stepDown(12.3, 7), 12, "a size off the grid goes to the next grid point below it");
});

/** A grid whose cell is an integer number of px tall, like the measured one (13 → 17, 12 → 16, 11 → 14, 10 → 13, 9 → 12, 8 → 10, 7 → 9). */
const CELL = new Map([[13, 17], [12.5, 17], [12, 16], [11.5, 15], [11, 14], [10.5, 14], [10, 13], [9.5, 13], [9, 12], [8.5, 12], [8, 10], [7.5, 10], [7, 9]]);
const gridIn = (height: number) => (size: number) => Math.floor(height / (CELL.get(size) ?? 17));

test("01 font: a 75-row pane in a 600 px box lands on 8 px, where 60 rows fit", () => {
  const asked: number[] = [];
  const pick = observedFont(13, 7, 60, (size) => { asked.push(size); return gridIn(600)(size); });
  assert.deepEqual(pick, { size: 8, fits: true });
  assert.equal(asked[0], 13, "the reading size is measured first");
  assert.equal(asked.at(-1), 8, "and the answer last");
  assert.ok(asked.length <= fontSearchCalls(13), `${asked.length} measures, at most ${fontSearchCalls(13)}: searched, not walked (performance 05 — it was eleven)`);
});

/* ---------- font: searched, not walked (spec 2026-12-19-herdview-v2-performance, ticket 05) ---------- */

/** What a walk from the reading size down would answer: the first size with the rows. The search must agree with it. */
function walked(reading: number, floor: number, rows: number, rowsAt: (size: number) => number): { size: number; fits: boolean } {
  let size = Math.max(floor, reading);
  let fitted = rowsAt(size);
  while (fitted < rows && size > floor) { size = stepDown(size, floor); fitted = rowsAt(size); }
  return { size, fits: fitted >= rows };
}

test("perf 05 font: the same answer as the walk, for every row count a 600 px box can hold or miss", () => {
  const sizes = (reading: number, floor: number): number[] => { const all = [reading]; while (all.at(-1)! > floor) all.push(stepDown(all.at(-1)!, floor)); return all; };
  for (const [reading, floor] of [[13, 7], [11, 9], [20, 7], [8, 7], [7, 7], [5, 7], [13.3, 7]] as const) {
    const n = sizes(Math.max(floor, reading), floor).length;
    for (let rows = 1; rows <= 90; rows++) {
      const rowsAt = gridIn(600);
      const asked: number[] = [];
      const pick = observedFont(reading, floor, rows, (size) => { asked.push(size); return rowsAt(size); });
      assert.deepEqual(pick, walked(reading, floor, rows, rowsAt), `${reading}/${floor}, ${rows} rows`);
      assert.ok(asked.length <= fontSearchCalls(n), `${reading}/${floor}, ${rows} rows: ${asked.length} measures, at most ${fontSearchCalls(n)} for ${n} sizes`);
      assert.equal(asked.at(-1), pick.size, `${reading}/${floor}, ${rows} rows: the last size measured is the answer`);
      assert.equal(new Set(asked.slice(0, -1)).size, asked.length - 1, "no size measured twice, the answer at the end excepted (it is measured again when the halving passed over it)");
      assert.ok(asked.every((size) => size >= floor && size <= Math.max(floor, reading)), "never below the floor, never over the reading size");
    }
  }
});

test("perf 05 font: the answer is measured again when the halving ended on the size under it", () => {
  // 13 → 35 rows (no), 7 → 66 (yes), 10 → 46 (yes), 11.5 → 40 (yes), 12.5 → 35 (no), 12 → 37 (no): 11.5 was
  // measured, then passed over; the caller's terminal must be left on it, so it is measured once more.
  const asked: number[] = [];
  const pick = observedFont(13, 7, 38, (size) => { asked.push(size); return gridIn(600)(size); });
  assert.deepEqual(pick, { size: 11.5, fits: true });
  assert.deepEqual(asked, [13, 7, 10, 11.5, 12.5, 12, 11.5]);
});

test("perf 05 font: nothing fits — the reading size and the floor, and nothing between", () => {
  const asked: number[] = [];
  const pick = observedFont(13, 7, 75, (size) => { asked.push(size); return gridIn(600)(size); });
  assert.deepEqual(pick, { size: 7, fits: false }, "600 px holds 66 rows of 9 px: 75 do not fit");
  assert.deepEqual(asked, [13, 7], "two measures: no size between them can fit where the floor does not");
});

test("perf 05 font: a pane that fits at the reading size is one measure", () => {
  const asked: number[] = [];
  assert.deepEqual(observedFont(13, 7, 30, (size) => { asked.push(size); return gridIn(600)(size); }), { size: 13, fits: true });
  assert.deepEqual(asked, [13]);
});

test("perf 05 font: a reading size off the grid is measured first, then the grid under it", () => {
  const asked: number[] = [];
  const pick = observedFont(13.3, 7, 60, (size) => { asked.push(size); return gridIn(600)(size); });
  assert.deepEqual(pick, { size: 8, fits: true }, "the same answer as from 13");
  assert.equal(asked[0], 13.3);
  assert.ok(asked.slice(1).every((size) => size * 2 === Math.round(size * 2)), "on the half-pixel grid after it");
  assert.deepEqual(asked.slice(1), [7, 10.5, 9, 8, 8.5, 8], "the grid under it, searched: the floor, halving, the answer once more after the half pixel over it failed");
});

/* ---------- the fit's key (spec 2026-12-19-herdview-v2-performance, ticket 05) ---------- */

const READS = { lease: false, rows: 89, reading: 13, floor: 7, fontFamily: "monospace", lineHeight: 1, width: 812, height: 703 };

test("perf 05 key: the same reads are the same key; every read of the fit is in it", () => {
  assert.equal(fitKey(READS), fitKey({ ...READS }), "two fits that read the same things have one key");
  const others: Record<string, Parameters<typeof fitKey>[0]> = {
    lease: { ...READS, lease: true }, rows: { ...READS, rows: 75 }, "rows null": { ...READS, rows: null }, reading: { ...READS, reading: 12 },
    floor: { ...READS, floor: 9 }, fontFamily: { ...READS, fontFamily: "serif" }, lineHeight: { ...READS, lineHeight: 1.2 },
    width: { ...READS, width: 802 }, height: { ...READS, height: 600 },
  };
  for (const [name, reads] of Object.entries(others)) assert.notEqual(fitKey(READS), fitKey(reads), `${name} is read by the fit`);
});

test("perf 05 key: the box's grid and a pane of no rows are two keys, and so are reads a plain concatenation would merge", () => {
  assert.notEqual(fitKey({ ...READS, rows: null }), fitKey({ ...READS, rows: 0 }));
  // Without separators both would read "01317…": a pane of 1 row at 3 px over a 17 px floor, and one at 31 px over 7.
  assert.notEqual(fitKey({ ...READS, rows: 1, reading: 3, floor: 17 }), fitKey({ ...READS, rows: 1, reading: 31, floor: 7 }));
});

test("perf 05 key: a fraction of a pixel is another key — the fit truncates, so 655.9 px is a column less than 656", () => {
  // Measured 2026-12-20 on the observed-pane suite: a fit between the frames of the shell's 420 ms layout transition
  // asked 155 columns for a box whose settled width, rounded the same (656), held 156; keyed by the rounded width,
  // the settled layout was never fitted again. The key takes the room from `getBoundingClientRect`.
  assert.notEqual(fitKey({ ...READS, width: 655.9 }), fitKey({ ...READS, width: 656 }));
  assert.notEqual(fitKey({ ...READS, height: 402.5 }), fitKey({ ...READS, height: 403 }));
  assert.equal(fitKey({ ...READS, width: 812.25 }), fitKey({ ...READS, width: 812.25 }), "the same fraction of a pixel is the same key");
});

test("perf 05 font: the bound counts — thirteen sizes take seven calls at most, one size one", () => {
  assert.equal(fontSearchCalls(13), 7);
  assert.equal(fontSearchCalls(1), 3);
  assert.ok(fontSearchCalls(27) <= 8, "the widest search the settings allow (20 px over 7) is bounded too");
});

test("01 font: a pane that fits at the reading size keeps it", () => {
  assert.deepEqual(observedFont(13, 7, 30, gridIn(600)), { size: 13, fits: true });
  assert.deepEqual(observedFont(13, 7, 35, gridIn(600)), { size: 13, fits: true }, "35 rows of 17 px in 595 px");
  assert.deepEqual(observedFont(13, 7, 36, gridIn(600)), { size: 12, fits: true }, "one row more: 12 px (16 px cells) is the first size with 36+ rows");
});

test("01 font: below the floor the box scrolls — the floor is kept and `fits` is false", () => {
  const asked: number[] = [];
  const pick = observedFont(13, 7, 75, (size) => { asked.push(size); return gridIn(600)(size); });
  assert.deepEqual(pick, { size: 7, fits: false }, "600 px holds 66 rows of 9 px: 75 do not fit");
  assert.equal(asked.at(-1), 7, "the last grid measured is the floor's");
  assert.ok(!asked.some((size) => size < 7), "never below the floor");
});

test("01 font: a phone's floor is 9 px and the reading size is 11", () => {
  assert.deepEqual(observedFont(11, 9, 40, gridIn(600)), { size: 11, fits: true }, "42 rows of 14 px hold 40");
  assert.deepEqual(observedFont(11, 9, 44, gridIn(600)), { size: 10, fits: true }, "44 rows need 10 px (46 rows of 13 px)");
  assert.deepEqual(observedFont(11, 9, 55, gridIn(600)), { size: 9, fits: false }, "50 rows of 12 px do not hold 55: the floor, and the box scrolls");
});

test("01 font: the last size measured is the one returned, so the caller's grid is the answer", () => {
  let last = 0;
  const pick = observedFont(13, 7, 45, (size) => { last = size; return gridIn(560)(size); });
  assert.equal(last, pick.size);
  assert.equal(pick.fits, true);
});

test("01 font: a reading size under the floor is lifted to it", () => {
  assert.deepEqual(observedFont(5, 7, 20, (size) => { assert.equal(size, 7); return 70; }), { size: 7, fits: true });
});

/* ---------- wheel ---------- */

test("01 wheel: a box that cannot scroll gives the step to Herdr", () => {
  assert.equal(wheelTarget(3, 0, 600, 600), "herdr", "no overflow");
  assert.equal(wheelTarget(-3, 0, 600, 600), "herdr");
  assert.equal(wheelTarget(3, 0, 601, 600), "herdr", "a pixel of overflow is not a scroll");
});

test("01 wheel: an observed pane taller than its box scrolls the box first, both ways, with no lease", () => {
  assert.equal(wheelTarget(3, 0, 1200, 600), "box", "down from the top");
  assert.equal(wheelTarget(-3, 300, 1200, 600), "box", "up from the middle");
  assert.equal(wheelTarget(3, 590, 1200, 600), "box", "ten pixels above the end is still the box");
  assert.equal(wheelTarget(-3, 2, 1200, 600), "box", "two pixels below the top is still the box");
});

test("01 wheel: past the box's end the step is Herdr's, which leases the pane", () => {
  assert.equal(wheelTarget(3, 600, 1200, 600), "herdr", "pinned to the bottom, scrolling down");
  assert.equal(wheelTarget(3, 599.5, 1200, 600), "herdr", "a fraction off the end is the end");
  assert.equal(wheelTarget(-3, 0, 1200, 600), "herdr", "at the top, scrolling up");
  assert.equal(wheelTarget(-3, 0.5, 1200, 600), "herdr");
  assert.equal(wheelTarget(0, 0, 1200, 600), "herdr", "no step is no scroll of the box");
});

/* ---------- where the box rests ---------- */

test("01 rest: a box the user scrolled keeps its place from the top, a box at its end stays at its end", () => {
  assert.equal(keptScrollTop(300, false, 1200, 600), 300, "300 px down the grid before, 300 after");
  assert.equal(keptScrollTop(300, false, 1500, 600), 300, "the grid grew under it: the rows being read stay put");
  assert.equal(keptScrollTop(300, false, 900, 600), 300, "the box grew: the same");
  assert.equal(keptScrollTop(300, false, 700, 600), 100, "the range shrank under it: as far as it allows");
  assert.equal(keptScrollTop(300, false, 600, 600), 0, "the overflow is gone: there is nowhere to be");
  assert.equal(keptScrollTop(-4, false, 800, 600), 0, "a negative offset (a rounding ghost) is the top");
  assert.equal(keptScrollTop(600, true, 1200, 600), 600, "at the end: still at the end");
  assert.equal(keptScrollTop(600, true, 1500, 600), 900, "the range grew: at the new end");
});

/* ---------- where a pinned box rests (the live pane, 2026-12-19: 89 rows, the last row with text was row 25 at the phone's width) ---------- */

test("01 pin: the end while the pane's last row shows something", () => {
  assert.equal(pinTarget(74, 75, 9, 679, 500), 179, "a 75-row pane at 9 px in a 500 px box: the end");
  assert.equal(pinTarget(75, 75, 9, 679, 500), 179, "a row past the grid is the end too");
  assert.equal(pinTarget(74, 75, 9, 500, 500), 0, "no overflow: nowhere to be but the top");
});

test("01 pin: blank rows under the last one with text are not what the box opens on", () => {
  // 75 rows at 9 px (675) + the 4 px tail in a 500 px box: the end is 179.
  assert.equal(pinTarget(60, 75, 9, 679, 500), 179 - 14 * 9, "text down to row 60: fourteen blank rows (126 px) are not shown, the box rests 53 px from the top");
  assert.equal(pinTarget(11, 75, 9, 679, 500), 0, "a pane that printed twelve lines: they fit the box, its prompt is at the bottom of the text, the box at its top");
  assert.equal(pinTarget(25, 89, 12, 1072, 754), 0, "the live pane at the phone's width: rows 0-25 (312 px) fit the box, so its top");
  assert.equal(pinTarget(70, 89, 12, 1072, 754), 318 - 18 * 12, "the same pane with text down to row 70 (852 px, taller than the box): row 70's end, 216 px above the end");
  assert.equal(pinTarget(0, 75, 9, 679, 500), 0, "one line at the top: the top");
  assert.equal(pinTarget(-1, 75, 9, 679, 500), 0, "nothing in the frame: the top (where a cursor about to print is)");
  assert.equal(pinTarget(11, 75, 0, 679, 500), 179, "no row height measured yet: the end");
  assert.equal(pinTarget(11, 75, 9, 500, 500), 0, "no overflow: the top");
});

test("01 pin: a box rests on its pin within a pixel", () => {
  assert.equal(isPinned(179, 179), true);
  assert.equal(isPinned(178.6, 179), true, "a fraction off on a zoomed screen");
  assert.equal(isPinned(180, 179), true, "a pixel off is still on it");
  assert.equal(isPinned(181, 179), false, "two pixels off is not");
  assert.equal(isPinned(100, 179), false, "scrolled up by the user");
  assert.equal(isPinned(300, 179), false, "past it, into the blank rows below");
});

test("01 pin: a box at the box's end with its pin beyond that end was put there by the browser, not the user", () => {
  // The page grew and the range was cut: the box on its pin (272) is clamped to the new end (0) before its scroll event comes.
  assert.equal(browserCutTheRoom(true, 0, 272, 0), true, "the clamp: at the end, the pin beyond it");
  assert.equal(browserCutTheRoom(true, 269.6, 272, 270), true, "a fraction of a pixel off the end is at it");
  assert.equal(browserCutTheRoom(true, 0, 1, 0), false, "a pin a pixel from the end is on it anyway (isPinned)");
  assert.equal(browserCutTheRoom(false, 0, 272, 0), false, "a box the user had moved is nobody's to bring back");
  assert.equal(browserCutTheRoom(true, 100, 272, 0), false, "not at the end: a scroll of the user's, still before its event");
  assert.equal(browserCutTheRoom(true, 272, 100, 272), false, "the user wheeled down past a pin above the end");
});
