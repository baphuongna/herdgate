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
import { MAX_FRAME_BYTES } from "../protocol/envelope.ts";

/** A05: a folded grid below this many columns is unreadable; a break there would not help. */
export const FOLD_MIN_COLS = 20;

/** A05: "Original width" draws the pane's own grid; "Fold" re-wraps it at the container's width. */
export type FoldMode = "auto" | "on" | "off";
/** A27: xterm's three cursor shapes; the hc live pane follows the program, the mirror only draws it. */
export type CursorStyle = "block" | "bar" | "underline";

/** A15: Herdr's `pane.read {source:"recent"}` asks for a line count; these are the offered ceilings. */
export const HISTORY_LINES = [600, 2000, 5000] as const;
/** The most lines any offered count may ask for. */
export const HISTORY_MAX_LINES = 5000;
/**
 * A15: one `rpc.result` is one envelope frame, and a frame over 256 KiB closes the socket
 * (`src/protocol/envelope.ts` MAX_FRAME_BYTES). A history read is bounded below that with room for
 * the envelope and the JSON escaping, so a wide pane's 5000-line answer is asked for in fewer lines
 * rather than dropped by the socket.
 *
 * The reserved bytes cover every wrapper the reply travels in (`{"v":1,"t":"frame","payload":…}`
 * on the local bridge, `…,"device":"device-…"` host→Gate, `…,"seq":…` Gate→browser), the
 * `{"hv":1,"kind":"rpc.result","id":"rNN","ok":true,"result":{"text":…}}` keys and their JSON
 * quoting. It is reserved rather than measured because an answer may carry more of its own fields
 * than `text`; the adapter is the backstop and refuses a reply that would still not fit
 * (`frame_too_large`), so an unexpected shape is one refused read, never a dropped socket.
 */
export const HISTORY_ENVELOPE_OVERHEAD = 512;
export const HISTORY_FRAME_BUDGET = MAX_FRAME_BYTES - HISTORY_ENVELOPE_OVERHEAD;

/**
 * A15: the JSON bytes one row of a `cols`-wide pane can add to the frame's `text`. The budget has
 * to hold for the row a real pane paints, not just for plain ASCII, so the two terms are the two
 * worst shapes a row takes and the larger of them is the one counted:
 *  - a dense repaint: every cell a two-byte character (an accented letter is 2 bytes in one cell, a
 *    CJK glyph 3 over two, an astral glyph 4 over two) plus its share of a colour change every 16
 *    cells (one SGR is `ESC` + "[38;5;250m", 16 JSON bytes once `ESC` becomes the six bytes of
 *    `\u001b`), and the 4 JSON bytes of the `\r\n` separator — `3·cols + 4`;
 *  - a narrow row, where the repaint's own SGR pair around the text dominates: every second cell a
 *    CJK glyph plus four SGR sequences and the separator — `1.5·cols + 68`.
 */
export function historyPerLineBytes(cols: number): number {
  const cells = Math.floor(cols) > 0 ? Math.floor(cols) : 0;
  return Math.max(3 * cells + 4, Math.ceil(1.5 * cells) + 68);
}

/**
 * A15: the line count to actually ask for: the chosen count, or as many of its lines as a frame can
 * carry at this pane's width (`historyPerLineBytes` is the worst a row of that width costs in the
 * frame's JSON, so no offered combination asks for a frame the socket would close on).
 */
export function historyLinesFor(lines: number, cols: number): number {
  return Math.max(1, Math.min(historyLines(lines), Math.floor(HISTORY_FRAME_BUDGET / historyPerLineBytes(cols))));
}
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

const FOLD_MODES: readonly FoldMode[] = ["auto", "on", "off"];
const CURSOR_STYLES: readonly CursorStyle[] = ["block", "bar", "underline"];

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

/**
 * A18 (03/12/2026): the font size is kept per screen class. One shared size made a phone inherit a
 * desk's 13 px (the grid spilled) or a desk inherit a phone's pinch (the grid shrank); now each class
 * keeps its own size and floor, so moving between screens never carries a size that does not fit.
 */
export type ScreenClass = "phone" | "tablet" | "desktop";
/** The widths where the class changes: the phone breakpoint of `use-phone.ts`, and a tablet held upright. */
export const PHONE_MAX_PX = 560;
export const TABLET_MAX_PX = 1024;
/** The smallest readable size on each class: a phone is read at arm's length, a desk up close. */
export const FONT_MIN_BY_SCREEN: Readonly<Record<ScreenClass, number>> = { phone: 9, tablet: 8, desktop: FONT_MIN };
/** The size a class starts at before any pinch. */
export const FONT_DEFAULT_BY_SCREEN: Readonly<Record<ScreenClass, number>> = { phone: 11, tablet: 12, desktop: DEFAULTS.fontSize };
/** The desk keeps the original key, so a size chosen before the split is still the desk's size. */
const FONT_KEY_BY_SCREEN: Readonly<Record<ScreenClass, string>> = { phone: "s2.fontSize.phone", tablet: "s2.fontSize.tablet", desktop: "s2.fontSize" };

/** Every stored font size key (Settings' reset clears all of them). */
export const FONT_KEYS: readonly string[] = Object.values(FONT_KEY_BY_SCREEN);

/** The class of a viewport `width` px wide (the window's own width when none is given; a desk in Node). */
export function screenClass(width: number = typeof window !== "undefined" ? window.innerWidth : Number.POSITIVE_INFINITY): ScreenClass {
  if (!(width > 0)) return "desktop";
  if (width <= PHONE_MAX_PX) return "phone";
  return width <= TABLET_MAX_PX ? "tablet" : "desktop";
}

/** The readable floor for the current screen (or `screen`). */
export const fontMinFor = (screen: ScreenClass = screenClass()): number => FONT_MIN_BY_SCREEN[screen];

/** A18: a pinch's size on the font's own grid (half a pixel), kept inside this screen's range. */
export function clampFontSize(size: number, screen: ScreenClass = screenClass()): number {
  return stepped(size, FONT_MIN_BY_SCREEN[screen], FONT_MAX, FONT_STEP, FONT_DEFAULT_BY_SCREEN[screen]);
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

/**
 * A05: how many columns a folded mirror needs to fill `width` at `cell` px per cell. Used by the
 * mirror itself; kept here so the arithmetic (never below a readable minimum) is unit-tested.
 */
export function foldColsFor(width: number, cell: number, fallback: number): number {
  if (!(width > 0) || !(cell > 0)) return Math.max(FOLD_MIN_COLS, fallback);
  return Math.max(FOLD_MIN_COLS, Math.floor(width / cell));
}

// ---- A05: folding a wide grid into a narrower one ----

/** The escape sequences Herdr's ANSI repaint uses: SGR/CUP and the two-character charset selectors. */
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[()][0-9A-Za-z]|\x1b[=>78]/g;

/** A cell of a codepoint: 2 for the East Asian wide planes and the emoji blocks, 1 otherwise. */
function cellWidth(code: number): number {
  if (code < 0x1100) return 1;
  return code <= 0x115f || (code >= 0x2e80 && code <= 0xa4cf) || (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe6f) || (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) || (code >= 0x1f300 && code <= 0x1f64f) || (code >= 0x1f900 && code <= 0x1f9ff) ||
    (code >= 0x20000 && code <= 0x3fffd) ? 2 : 1;
}

/** How many cells a row's text takes, escape sequences not counted. */
export function visibleWidth(text: string): number {
  let width = 0;
  for (const char of text.replace(ANSI, "")) width += cellWidth(char.codePointAt(0) ?? 32);
  return width;
}

/**
 * A05: one pane row folded to `cols` cells. The escape sequences stay where they were, so a colour
 * that was opened before the break still paints the continuation (a folded row only ever adds a
 * line break, never a reset). A row that already fits comes back unchanged.
 */
export function foldAnsiLine(line: string, cols: number): string[] {
  if (cols < 2) return [line];
  const out: string[] = [];
  let current = "";
  let width = 0;
  // The capture group keeps the escape sequences in the result, at their places in the text.
  const parts = line.split(new RegExp(`(${ANSI.source})`, "g"));
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("\x1b")) {
      current += part;
      continue;
    }
    for (const char of part) {
      const cell = cellWidth(char.codePointAt(0) ?? 32);
      if (width > 0 && width + cell > cols) {
        out.push(current);
        current = "";
        width = 0;
      }
      current += char;
      width += cell;
    }
  }
  out.push(current);
  return out;
}

/**
 * A05: a whole `pane.read format:"ansi"` payload folded to `cols` cells, one array entry per drawn
 * row. Herdr separates rows with CRLF; a blank row stays a blank line so the screen's shape holds.
 */
export function foldAnsiLines(ansi: string, cols: number): string[] {
  const rows = ansi.split(/\r?\n/);
  const out: string[] = [];
  for (const row of rows) out.push(...foldAnsiLine(row, cols));
  return out;
}

/** A19: the CSS stack for a chosen family, spelled out (xterm measures cells with a canvas `ctx.font`, which cannot read `var()`). */
export function fontStack(family: string): string {
  const chosen = (FONT_FAMILIES as readonly string[]).includes(family) ? family : DEFAULTS.fontFamily;
  return chosen === "monospace" ? "ui-monospace, monospace" : `"${chosen}", ui-monospace, monospace`;
}

// ---- the preference readers: each one clamps whatever localStorage held ----

export const readFold = (): FoldMode => oneOf(FOLD_MODES, getPref<string>("s2.fold", DEFAULTS.fold), DEFAULTS.fold);
export const readHistoryLines = (): number => historyLines(getPref<number>("s2.historyLines", DEFAULTS.historyLines));
export const readFontSize = (screen: ScreenClass = screenClass()): number =>
  clampFontSize(getPref<number>(FONT_KEY_BY_SCREEN[screen], FONT_DEFAULT_BY_SCREEN[screen]), screen);
export const readFontFamily = (): string => oneOf(FONT_FAMILIES, getPref<string>("s2.fontFamily", DEFAULTS.fontFamily), DEFAULTS.fontFamily);
export const readLineHeight = (): number => stepped(getPref<number>("s2.lineHeight", DEFAULTS.lineHeight), LINE_HEIGHT_MIN, LINE_HEIGHT_MAX, 0.1, DEFAULTS.lineHeight);
export const readCursor = (): CursorStyle => oneOf(CURSOR_STYLES, getPref<string>("s2.cursor", DEFAULTS.cursor), DEFAULTS.cursor);
export const readCursorBlink = (): boolean => getPref<boolean>("s2.cursorBlink", DEFAULTS.cursorBlink) === true;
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

/**
 * Every reading option at once, read fresh (a subscriber re-reads after each preference change).
 * The same object comes back while no value changed: `useSyncExternalStore` calls this on every
 * render and a fresh object each time would re-render forever.
 */
let cached: ReadingOptions | null = null;

/**
 * Preference changes plus the screen-class breakpoints: crossing one changes `fontSize` without any
 * write, so a subscriber has to re-read then too.
 */
export function subscribeReading(listener: () => void, subscribe: (listener: () => void) => () => void): () => void {
  const unsubscribe = subscribe(listener);
  const queries = typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? [`(max-width: ${PHONE_MAX_PX}px)`, `(max-width: ${TABLET_MAX_PX}px)`].map((query) => window.matchMedia(query))
    : [];
  for (const media of queries) media.addEventListener("change", listener);
  return () => {
    unsubscribe();
    for (const media of queries) media.removeEventListener("change", listener);
  };
}

export function readingOptions(): ReadingOptions {
  const next: ReadingOptions = {
    fold: readFold(),
    historyLines: readHistoryLines(),
    fontSize: readFontSize(),
    fontFamily: readFontFamily(),
    lineHeight: readLineHeight(),
    cursor: readCursor(),
    cursorBlink: readCursorBlink(),
    screenReader: readScreenReader(),
  };
  if (cached && (Object.keys(next) as Array<keyof ReadingOptions>).every((key) => cached![key] === next[key])) return cached;
  cached = next;
  return cached;
}

/** The writers keep the same clamps as the readers, so a stored value is always one a view can use. */
export const writeFold = (mode: FoldMode): void => setPref("s2.fold", oneOf(FOLD_MODES, mode, DEFAULTS.fold));
export const writeHistoryLines = (lines: number): void => setPref("s2.historyLines", historyLines(lines));
export const writeFontSize = (size: number, screen: ScreenClass = screenClass()): void =>
  setPref(FONT_KEY_BY_SCREEN[screen], clampFontSize(size, screen));
export const writeFontFamily = (family: string): void => setPref("s2.fontFamily", oneOf(FONT_FAMILIES, family, DEFAULTS.fontFamily));
export const writeLineHeight = (height: number): void => setPref("s2.lineHeight", stepped(height, LINE_HEIGHT_MIN, LINE_HEIGHT_MAX, 0.1, DEFAULTS.lineHeight));
export const writeCursor = (style: CursorStyle): void => setPref("s2.cursor", oneOf(CURSOR_STYLES, style, DEFAULTS.cursor));
export const writeCursorBlink = (blink: boolean): void => setPref("s2.cursorBlink", blink === true);
export const writeScreenReader = (on: boolean): void => setPref("s2.screenReader", on === true);
