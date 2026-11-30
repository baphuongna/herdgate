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
  foldAnsiLine,
  foldAnsiLines,
  HISTORY_LINES,
  fontStack,
  historyLines,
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
