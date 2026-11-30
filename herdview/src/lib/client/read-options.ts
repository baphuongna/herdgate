/*
 * The reading options of a terminal pane (slice S2: A05 fold, A15 history length, A18 pinch, A19 font
 * and line height, A23 screen reader, A27 cursor). Every value is a per-device preference read
 * through `prefs.ts` (localStorage, `s2.*` keys), so a choice made on a phone stays on that phone and
 * nothing here reaches a backend: these are readings of a pane, not writes to it.
 *
 * The module is deliberately dependency-free (no React, no xterm) so the readers, the clamps and the
 * fold decision are unit-tested in Node; the views subscribe with `subscribePrefs`.
 */

import { getPref, setPref } from "./prefs.ts";

/** A05: "Original width" draws the pane's own grid; "Fold" re-wraps it at the container's width. */
export type FoldMode = "auto" | "on" | "off";
/** A27: xterm's three cursor shapes; the hc live pane follows the program, the mirror only draws it. */
export type CursorStyle = "block" | "bar" | "underline";

/** A15: Herdr's `pane.read {source:"recent"}` asks for a line count; these are the offered ceilings. */
export const HISTORY_LINES = [600, 2000, 5000] as const;
/** The adapter's frame ceiling is 256 KiB, so the requested line count is also capped by the text size. */
export const HISTORY_MAX_LINES = 5000;
/** A05: a container narrower than this folds by itself (`auto`); 700 px is a phone held upright. */
export const FOLD_BELOW_PX = 700;
/** A18: xterm font size in px, half-pixel steps. */
export const FONT_MIN = 7;
export const FONT_MAX = 20;
export const FONT_STEP = 0.5;
/** A19: line height as a multiple of the font's own line. */
export const LINE_HEIGHT_MIN = 1;
export const LINE_HEIGHT_MAX = 1.4;
/** A19: the monospace faces offered in the reading tools; each is a real CSS family name. */
export const FONT_FAMILIES = ["JetBrains Mono", "SF Mono", "Menlo", "Consolas", "Roboto Mono", "monospace"] as const;

export const DEFAULTS = {
  fold: "auto" as FoldMode,
  historyLines: 600,
  fontSize: 13,
  fontFamily: "JetBrains Mono",
  lineHeight: 1,
  cursor: "block" as CursorStyle,
  cursorBlink: true,
  screenReader: false,
};

const FOLD_MODES: readonly string[] = ["auto", "on", "off"];
const CURSOR_STYLES: readonly string[] = ["block", "bar", "underline"];

/** One of `allowed`, or `fallback` for anything else (a value from an older or newer build). */
export function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? value as T : fallback;
}

/** `value` brought into [min, max] and put on a `step` grid (0.5 for the font), or `fallback` if not a number. */
export function stepped(value: unknown, min: number, max: number, step: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const snapped = Math.round(value / step) * step;
  // Rounding on a step grid leaves 11.500000000000002 for 23 half-steps.
  return Math.min(max, Math.max(min, Math.round(snapped * 1000) / 1000));
}

/** One of the offered line counts, or the closest offered count to a stale stored value. */
export function historyLines(value: unknown, fallback: number = DEFAULTS.historyLines): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  let best = HISTORY_LINES[0] as number;
  for (const count of HISTORY_LINES) if (Math.abs(count - value) < Math.abs(best - value)) best = count;
  return best;
}

/**
 * A05: whether the mirror draws its rows wrapped. `auto` folds only when the container is narrower
 * than FOLD_BELOW_PX, so a desktop window keeps the pane's own grid and a phone reads without
 * sideways scrolling; `on`/`off` are the explicit choices behind the toolbar's toggle.
 */
export function shouldFold(mode: FoldMode, containerWidth: number): boolean {
  if (mode === "on") return true;
  if (mode === "off") return false;
  return containerWidth > 0 && containerWidth < FOLD_BELOW_PX;
}

/** The next fold mode the toolbar's toggle offers: the explicit opposite of what is shown now. */
export function nextFoldMode(_mode: FoldMode, folded: boolean): FoldMode {
  return folded ? "off" : "on";
}

/** A19: the CSS stack for a chosen family, spelled out (xterm measures cells with a canvas `ctx.font`, which cannot read `var()`). */
export function fontStack(family: string): string {
  const chosen = (FONT_FAMILIES as readonly string[]).includes(family) ? family : DEFAULTS.fontFamily;
  return chosen === "monospace" ? "ui-monospace, monospace" : `"${chosen}", ui-monospace, monospace`;
}

// ---- the preference readers: each one clamps whatever localStorage held ----

export const readFold = (): FoldMode => oneOf(FOLD_MODES, getPref<string>("s2.fold", DEFAULTS.fold), DEFAULTS.fold);
export const readHistoryLines = (): number => historyLines(getPref<number>("s2.historyLines", DEFAULTS.historyLines));
export const readFontSize = (): number => stepped(getPref<number>("s2.fontSize", DEFAULTS.fontSize), FONT_MIN, FONT_MAX, FONT_STEP, DEFAULTS.fontSize);
export const readFontFamily = (): string => oneOf(FONT_FAMILIES, getPref<string>("s2.fontFamily", DEFAULTS.fontFamily), DEFAULTS.fontFamily);
export const readLineHeight = (): number => stepped(getPref<number>("s2.lineHeight", DEFAULTS.lineHeight), LINE_HEIGHT_MIN, LINE_HEIGHT_MAX, 0.1, DEFAULTS.lineHeight);
export const readCursor = (): CursorStyle => oneOf(CURSOR_STYLES, getPref<string>("s2.cursor", DEFAULTS.cursor), DEFAULTS.cursor);
export const readCursorBlink = (): boolean => getPref<boolean>("s2.cursorBlink", DEFAULTS.cursorBlink);
export const readScreenReader = (): boolean => getPref<boolean>("s2.screenReader", DEFAULTS.screenReader);

export interface ReadingOptions {
  fold: FoldMode;
  historyLines: number;
  fontSize: number;
  fontFamily: string;
  lineHeight: number;
  cursor: CursorStyle;
  cursorBlink: boolean;
  screenReader: boolean;
}

/** Every reading option at once, read fresh (a subscriber re-reads after each preference change). */
export function readingOptions(): ReadingOptions {
  return {
    fold: readFold(),
    historyLines: readHistoryLines(),
    fontSize: readFontSize(),
    fontFamily: readFontFamily(),
    lineHeight: readLineHeight(),
    cursor: readCursor(),
    cursorBlink: readCursorBlink(),
    screenReader: readScreenReader(),
  };
}

/** The writers keep the same clamps as the readers, so a stored value is always one a view can use. */
export const writeFold = (mode: FoldMode): void => setPref("s2.fold", oneOf(FOLD_MODES, mode, DEFAULTS.fold));
export const writeHistoryLines = (lines: number): void => setPref("s2.historyLines", historyLines(lines));
export const writeFontSize = (size: number): void => setPref("s2.fontSize", stepped(size, FONT_MIN, FONT_MAX, FONT_STEP, DEFAULTS.fontSize));
export const writeFontFamily = (family: string): void => setPref("s2.fontFamily", oneOf(FONT_FAMILIES, family, DEFAULTS.fontFamily));
export const writeLineHeight = (height: number): void => setPref("s2.lineHeight", stepped(height, LINE_HEIGHT_MIN, LINE_HEIGHT_MAX, 0.1, DEFAULTS.lineHeight));
export const writeCursor = (style: CursorStyle): void => setPref("s2.cursor", oneOf(CURSOR_STYLES, style, DEFAULTS.cursor));
export const writeCursorBlink = (blink: boolean): void => setPref("s2.cursorBlink", blink === true);
export const writeScreenReader = (on: boolean): void => setPref("s2.screenReader", on === true);
