/*
 * Slice S2: the reading options (A05 fold, A15 history length, A18 pinch, A19 font/line height,
 * A23 screen reader, A27 cursor) — clamped readers, writers and the fold decision, with a fake
 * localStorage like prefs.test.ts uses. No React, no xterm, no backend.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import {
  DEFAULTS,
  FONT_FAMILIES,
  FONT_MAX,
  FONT_MIN,
  FOLD_BELOW_PX,
  clampFontSize,
  FOLD_MIN_COLS,
  foldAnsiLine,
  foldAnsiLines,
  foldColsFor,
  HISTORY_LINES,
  HISTORY_ENVELOPE_OVERHEAD,
  HISTORY_FRAME_BUDGET,
  fontStack,
  historyLines,
  historyLinesFor,
  historyPerLineBytes,
  nextFoldMode,
  oneOf,
  readCursor,
  readCursorBlink,
  readFold,
  readFontFamily,
  readFontSize,
  readHistoryLines,
  readLineHeight,
  readScreenReader,
  readingOptions,
  screenClass,
  FONT_MIN_BY_SCREEN,
  FONT_DEFAULT_BY_SCREEN,
  shouldFold,
  visibleWidth,
  stepped,
  writeCursor,
  writeCursorBlink,
  writeFold,
  writeFontFamily,
  writeFontSize,
  writeHistoryLines,
  writeLineHeight,
  writeScreenReader,
} from "../src/lib/client/read-options.ts";
import { prefKeys } from "../src/lib/client/prefs.ts";

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  } as Storage;
}

function withStorage(t: TestContext): void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
}

test("every reading option reads its default with no storage and keeps its type", (t) => {
  withStorage(t);
  assert.deepEqual(readingOptions(), DEFAULTS);
  assert.equal(readFold(), "auto");
  assert.equal(readHistoryLines(), 600);
  assert.equal(readFontSize(), 13);
  assert.equal(readFontFamily(), "JetBrains Mono");
  assert.equal(readLineHeight(), 1);
  assert.equal(readCursor(), "block");
  assert.equal(readCursorBlink(), true);
  assert.equal(readScreenReader(), false);
});

test("writes round-trip under s2.* keys and are clamped to what a view can use", (t) => {
  withStorage(t);
  writeFontSize(11.5);
  assert.equal(readFontSize(), 11.5);
  writeFontSize(99);
  assert.equal(readFontSize(), FONT_MAX);
  writeFontSize(1);
  assert.equal(readFontSize(), FONT_MIN);
  writeFontSize(12.26);
  assert.equal(readFontSize(), 12.5, "snapped to the half-pixel grid");
  writeLineHeight(1.34);
  assert.equal(readLineHeight(), 1.3, "line height steps by 0.1");
  writeLineHeight(3);
  assert.equal(readLineHeight(), 1.4);
  writeHistoryLines(2000);
  assert.equal(readHistoryLines(), 2000);
  writeHistoryLines(4321);
  assert.equal(readHistoryLines(), 5000, "the closest offered count");
  writeFontFamily("Menlo");
  assert.equal(readFontFamily(), "Menlo");
  writeFontFamily("Comic Sans MS");
  assert.equal(readFontFamily(), "JetBrains Mono", "not an offered family");
  writeCursor("bar");
  assert.equal(readCursor(), "bar");
  writeCursor("beam" as unknown as "block");
  assert.equal(readCursor(), "block");
  writeCursorBlink(false);
  assert.equal(readCursorBlink(), false);
  writeCursorBlink("yes" as unknown as boolean);
  assert.equal(readCursorBlink(), false, "only a real boolean turns it on");
  writeScreenReader(true);
  assert.equal(readScreenReader(), true);
  writeFold("off");
  assert.equal(readFold(), "off");
  writeFold("sometimes" as unknown as "auto");
  assert.equal(readFold(), "auto");
  assert.deepEqual(prefKeys(), [
    "s2.cursor", "s2.cursorBlink", "s2.fold", "s2.fontFamily", "s2.fontSize", "s2.historyLines", "s2.lineHeight", "s2.screenReader",
  ]);
});

test("a stored value of the wrong type falls back instead of reaching a view", (t) => {
  withStorage(t);
  globalThis.localStorage.setItem("herdview.pref.s2.fontSize", JSON.stringify("big"));
  globalThis.localStorage.setItem("herdview.pref.s2.fold", JSON.stringify(1));
  globalThis.localStorage.setItem("herdview.pref.s2.historyLines", JSON.stringify(null));
  globalThis.localStorage.setItem("herdview.pref.s2.cursorBlink", JSON.stringify("true"));
  assert.equal(readFontSize(), 13);
  assert.equal(readFold(), "auto");
  assert.equal(readHistoryLines(), 600);
  assert.equal(readCursorBlink(), true, "a string is not the boolean the view expects");
});

test("clamp and pick helpers are pure and total", () => {
  assert.equal(stepped(Number.NaN, 7, 20, 0.5, 13), 13);
  assert.equal(stepped(Infinity, 7, 20, 0.5, 13), 13);
  assert.equal(stepped(-4, 7, 20, 0.5, 13), 7);
  assert.equal(stepped(13.2, 7, 20, 0.5, 13), 13);
  assert.equal(stepped(13.8, 7, 20, 0.5, 13), 14);
  assert.equal(oneOf(["a", "b"], "b", "a"), "b");
  assert.equal(oneOf(["a", "b"], 3, "a"), "a");
  assert.equal(historyLines(2000), 2000);
  assert.equal(historyLines(599), 600);
  assert.equal(historyLines(4000), 5000);
  assert.equal(historyLines("2000"), 600);
  assert.deepEqual([...HISTORY_LINES], [600, 2000, 5000]);
});

test("fold follows the container width only in auto mode", () => {
  assert.equal(shouldFold("on", 2000), true);
  assert.equal(shouldFold("off", 320), false);
  assert.equal(shouldFold("auto", FOLD_BELOW_PX - 1), true, "a phone folds by itself");
  assert.equal(shouldFold("auto", FOLD_BELOW_PX), false, "a desktop window keeps the grid");
  assert.equal(shouldFold("auto", 0), false, "before layout the grid is drawn as it is");
  assert.equal(nextFoldMode("auto", true), "off");
  assert.equal(nextFoldMode("auto", false), "on");
});

test("a charted font is handed to xterm as a spelled-out stack", () => {
  assert.equal(fontStack("Menlo"), '"Menlo", ui-monospace, monospace');
  assert.equal(fontStack("monospace"), "ui-monospace, monospace");
  assert.equal(fontStack("Nope"), '"JetBrains Mono", ui-monospace, monospace');
  assert.equal(FONT_FAMILIES.includes("SF Mono"), true);
});

test("A05: a row wider than the fold width is broken into rows that fit", () => {
  const long = "x".repeat(200);
  const rows = foldAnsiLine(long, 80);
  assert.deepEqual(rows.map((row) => row.length), [80, 80, 40]);
  assert.deepEqual(foldAnsiLine("short", 80), ["short"], "a row that fits is untouched");
  assert.deepEqual(foldAnsiLine("", 80), [""], "a blank row stays one blank line");
});

test("A05: folding keeps escape sequences and counts wide cells as two", () => {
  const coloured = "\x1b[31m" + "a".repeat(10) + "\x1b[0m";
  assert.deepEqual(foldAnsiLine("\x1b[31m" + "a".repeat(10), 4), ["\x1b[31maaaa", "aaaa", "aa"], "a colour opened before the break still paints the rest");
  assert.equal(foldAnsiLine(coloured, 200).length, 1);
  assert.deepEqual(foldAnsiLine("日本語", 4), ["日本", "語"], "a wide glyph takes two cells");
  assert.equal(visibleWidth("\x1b[1;32m日本語\x1b[0m"), 6, "escapes do not count");
  assert.equal(visibleWidth("abc"), 3);
});

test("A05: a whole ANSI screen folds row by row", () => {
  const ansi = `${"a".repeat(6)}\r\n${"b".repeat(3)}\r\n`;
  assert.deepEqual(foldAnsiLines(ansi, 3), ["aaa", "aaa", "bbb", ""]);
});

test("A05: a fold's column count fills the container and never drops below readability", () => {
  assert.equal(foldColsFor(390, 7.8, 200), 50, "a phone's width at ~8 px cells");
  assert.equal(foldColsFor(390, 0, 200), 200, "an unmeasured cell falls back to the pane's grid");
  assert.equal(foldColsFor(0, 8, 120), 120, "a container with no width yet falls back as well");
  assert.equal(foldColsFor(40, 8, 300), FOLD_MIN_COLS, "a sliver stays readable rather than 5 columns");
  assert.equal(shouldFold("auto", 389), true);
  assert.equal(shouldFold("auto", FOLD_BELOW_PX), false, "the threshold itself is already wide");
});

test("A18: a pinch's size stays on the half-pixel grid inside the offered range", () => {
  assert.equal(clampFontSize(13.24), 13, "a step is snapped, not truncated at random");
  assert.equal(clampFontSize(13.26), 13.5);
  assert.equal(clampFontSize(3), FONT_MIN);
  assert.equal(clampFontSize(99), FONT_MAX);
  assert.equal(clampFontSize(Number.NaN), DEFAULTS.fontSize, "a broken pinch keeps the stored size");
  assert.equal(stepped(readFontSize(), FONT_MIN, FONT_MAX, 0.5, DEFAULTS.fontSize), readFontSize());
});

test("A15: the line count asked for stays inside one frame at the pane's width", () => {
  // The budget is the frame limit minus the envelope (256 KiB − 512), and one row is counted at the
  // worst JSON bytes it can cost (historyPerLineBytes), so these caps are what a real pane keeps.
  const cap = (cols: number): number => Math.floor(HISTORY_FRAME_BUDGET / historyPerLineBytes(cols));
  assert.equal(historyLinesFor(600, 120), 600, "600 lines of a 120-column pane fit");
  assert.equal(historyLinesFor(2000, 120), cap(120), "2000 lines of 120 columns do not");
  assert.equal(historyLinesFor(2000, 40), 2000, "the same count fits a narrow pane");
  assert.equal(historyLinesFor(5000, 200), cap(200), "a wide pane's 5000-line read is capped, not dropped");
  assert.equal(historyLinesFor(600, 0), 600, "an unknown width still asks for the chosen count");
  assert.equal(historyLinesFor(4000, 200), cap(200), "a stale count snaps to 5000 first, then to what the frame carries");
  assert.ok(historyLinesFor(5000, 300) >= 1, "the cap never asks for zero lines");
  // The envelope reservation is small against the frame but holds every wrapper of a reply.
  assert.ok(HISTORY_ENVELOPE_OVERHEAD >= 256 && HISTORY_FRAME_BUDGET > 250 * 1024, "the budget leaves room for the envelope, not a smaller frame");
});

test("A15: one row is budgeted at the JSON bytes it really costs", () => {
  const jsonBytes = (row: string): number => Buffer.byteLength(JSON.stringify(row)) - 2; // minus the JSON string's quotes
  // A plain row, a row with the repaint's SGR pair, a row of multibyte glyphs and a row that is
  // mostly escape sequences: each must sit inside the model at the width it is read at.
  for (const cols of [0, 16, 30, 80, 120, 200, 300]) {
    const rows = [
      "x".repeat(cols),
      `\u001b[38;5;250m\u001b[1m${"x".repeat(Math.max(0, cols - 16))}\u001b[0m\u001b[39m`,
      "漢".repeat(Math.floor(cols / 2)) + (cols % 2 ? "é" : ""),
    ];
    for (const row of rows) {
      assert.ok(jsonBytes(row + "\r\n") <= historyPerLineBytes(cols),
        `cols=${cols}: ${jsonBytes(row + "\r\n")} JSON bytes > model ${historyPerLineBytes(cols)}`);
    }
  }
  // The model is a bound, not a mirror: a plain row costs less than it is budgeted.
  assert.ok(historyPerLineBytes(80) > jsonBytes("x".repeat(80) + "\r\n"), "plain rows keep headroom");
});

test("each screen class keeps its own font size and floor, so switching screens never carries a size over", (t) => {
  withStorage(t);
  // Arrange: the class of a width.
  assert.equal(screenClass(375), "phone");
  assert.equal(screenClass(560), "phone");
  assert.equal(screenClass(768), "tablet");
  assert.equal(screenClass(1440), "desktop");
  assert.equal(screenClass(0), "desktop", "an unmeasured window reads as a desk");
  // Act + assert: each class starts at its own default.
  assert.equal(readFontSize("phone"), FONT_DEFAULT_BY_SCREEN.phone);
  assert.equal(readFontSize("tablet"), FONT_DEFAULT_BY_SCREEN.tablet);
  assert.equal(readFontSize("desktop"), DEFAULTS.fontSize);
  // A pinch on the phone stays on the phone.
  writeFontSize(15, "phone");
  assert.equal(readFontSize("phone"), 15);
  assert.equal(readFontSize("desktop"), DEFAULTS.fontSize, "the desk keeps its own size");
  // The phone's floor is higher than the desk's: a pinch-in stops where text is still readable.
  writeFontSize(1, "phone");
  assert.equal(readFontSize("phone"), FONT_MIN_BY_SCREEN.phone);
  writeFontSize(1, "desktop");
  assert.equal(readFontSize("desktop"), FONT_MIN);
  assert.ok(FONT_MIN_BY_SCREEN.phone > FONT_MIN_BY_SCREEN.desktop);
  assert.equal(clampFontSize(3, "tablet"), FONT_MIN_BY_SCREEN.tablet);
});
