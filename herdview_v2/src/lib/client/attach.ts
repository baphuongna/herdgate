/*
 * A terminal's stream on xterm.js: the adapter's chunks are written in order and acked once xterm
 * has taken them (the adapter keeps the core's credit in step with the acks), the grid's size goes
 * back as `attach.resize`, what the user types goes as `attach.input` (under `act`).
 */

import { FitAddon } from "@xterm/addon-fit";
import { FrameGate } from "./frame-gate.ts";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal as Xterm, type ITheme } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import type { Terminal } from "@/lib/model";
import { attachSearch, revealInViewports, watchTerminalTheme, type TerminalFinder } from "./find.ts";
import { FONT_MAX, foldColsFor, fontMinFor, foldAnsiLines, fontStack, readCursor, readCursorBlink, readFontFamily, readFontSize, readLineHeight, readScreenReader } from "./read-options.ts";
import { browserCutTheRoom, fitKey, isPinned, keptScrollTop, observedFont, observedPaneRows, pinTarget, wheelTarget } from "./observe-grid.ts";
import { decodeTerminalInput, type InputItem } from "./keys.ts";
import { watchIme } from "./ime-watch.ts";
import { createTelex } from "./telex.ts";
import type { GhostCell } from "./local-echo.ts";
import { createTouchWheelPacer, dragSteps, wheelSpeed } from "./touch-wheel-pacer.ts";
import { WHEEL_SPEED_PREF, copyOnSelect, matchMediaTouch, storedRange } from "./input-mode.ts";
import { subscribePrefs } from "./prefs.ts";
import { frameLoss, guardTerminal, resizeWithRoom } from "./whole-screen.ts";
import { offerOsc52, parseOsc52 } from "./osc52.ts";

/** The one clipboard write the pane uses: a refusal is reported, never retried. */
function writeClipboard(text: string): Promise<void> {
  return globalThis.navigator.clipboard.writeText(text);
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Herdr's rendered frames do not include the app's mouse mode. In a known Pi pane, the
 * rendered indicator and its advertised keyboard shortcut have the same action in Pi. */
function linkPiLatest(term: Xterm, enabled: () => boolean, send: () => void) {
  const label = "↓ Jump to latest message · Ctrl+End";
  const range = (y: number) => {
    const line = term.buffer.active.getLine(y - 1);
    if (!line || !enabled()) return undefined;
    // Pi overlays the label on a transcript row; there may be text or a scrollbar on either side.
    const index = line.translateToString(true).indexOf(label);
    if (index < 0) return undefined;
    // UTF-16 offsets aren't grid columns (wide cells/emoji may precede the indicator).
    const cell = (offset: number) => {
      let text = 0;
      for (let x = 0; x < term.cols; x++) {
        const c = line.getCell(x);
        if (!c?.getWidth()) continue;
        text += c.getChars().length || 1;
        if (text > offset) return x + 1;
      }
      return term.cols;
    };
    return { start: { x: cell(index), y }, end: { x: cell(index + label.length - 1), y } };
  };
  return term.registerLinkProvider({
    provideLinks(y, callback) {
      const hit = range(y);
      callback(hit ? [{ range: hit, text: label, activate(event) {
        if (event.button !== 0 || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || !range(y)) return;
        event.preventDefault();
        send();
      } }] : undefined);
    },
  });
}

/**
 * A24: the wheel speed is a live per-device preference — the sheet changes it while a pane is open,
 * so the pane follows instead of waiting for a remount. Returns the unsubscribe.
 */
function followWheelSpeed(term: Xterm): () => void {
  const apply = (): void => { term.options.scrollSensitivity = storedRange(WHEEL_SPEED_PREF, 3); };
  apply();
  return subscribePrefs(apply);
}

/**
 * B11: copy what is selected when the drag that selected it is let go, when this device asks for
 * that (`copyOnSelect`: a touch screen yes, a mouse only through Ctrl+C or the copy button). Both
 * panes own their own selection, so both call this with the terminal they draw in. Copying is a
 * local gesture — it needs a selection and nothing else: not the right to type into the pane, not
 * an interactive scope, and it never sends a byte to the backend in any scope. Ctrl+C (⌘C on
 * macOS) copies the selection too — but only when there is one: with no selection the key is the
 * program's own interrupt, exactly as a real terminal sends it.
 */
function copyOnRelease(term: Xterm): () => void {
  const released = (event: PointerEvent): void => {
    // The device decides at the moment of the gesture (a hybrid device can switch its primary
    // pointer), so read it live rather than once at mount.
    const touch = matchMediaTouch();
    if (!copyOnSelect(touch)) return;
    // A touch drag selects in xterm; a mouse drag also selects, so only take the gesture the device wants.
    if (event.pointerType === "mouse" && touch) return;
    if (event.pointerType === "touch" && !touch) return;
    if (!term.hasSelection()) return;
    const text = term.getSelection();
    if (text) void writeClipboard(text).catch(() => undefined);
  };
  document.addEventListener("pointerup", released);
  term.attachCustomKeyEventHandler((event) => {
    if (event.type !== "keydown") return true;
    const copy = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "c";
    if (!copy) return true;
    // Local in every scope: with a selection the key copies it (and never interrupts the program,
    // interactive or not); without one it stays the program's own Ctrl+C, which only a pane the
    // device may type into takes anyway.
    if (!term.hasSelection()) return true;
    const text = term.getSelection();
    if (text) void writeClipboard(text).catch(() => undefined);
    event.preventDefault();
    return false;
  });
  return () => document.removeEventListener("pointerup", released);
}
import { type AttachController, type Session } from "./session.ts";

/** xterm's colour slots mapped 1:1 to `--aui-term-*` tokens in `src/app/tokens.css` (dark and light). */
const TERM_TOKENS = {
  background: "--aui-term-bg",
  foreground: "--aui-term-fg",
  cursor: "--aui-term-cursor",
  cursorAccent: "--aui-term-cursor-accent",
  selectionBackground: "--aui-term-selection",
  black: "--aui-term-black",
  red: "--aui-term-red",
  green: "--aui-term-green",
  yellow: "--aui-term-yellow",
  blue: "--aui-term-blue",
  magenta: "--aui-term-magenta",
  cyan: "--aui-term-cyan",
  white: "--aui-term-white",
  brightBlack: "--aui-term-bright-black",
  brightRed: "--aui-term-bright-red",
  brightGreen: "--aui-term-bright-green",
  brightYellow: "--aui-term-bright-yellow",
  brightBlue: "--aui-term-bright-blue",
  brightMagenta: "--aui-term-bright-magenta",
  brightCyan: "--aui-term-bright-cyan",
  brightWhite: "--aui-term-bright-white",
} as const satisfies Record<string, string>;

/** Reads the active theme's `--aui-term-*` tokens from CSS (canvas/xterm cannot resolve `var()`). */
function readTerminalTheme(container?: HTMLElement): ITheme {
  const target = container ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (!target || typeof getComputedStyle !== "function") return {};
  const styles = getComputedStyle(target);
  const theme: ITheme = {};
  for (const [slot, token] of Object.entries(TERM_TOKENS) as Array<[keyof typeof TERM_TOKENS, string]>) {
    const value = styles.getPropertyValue(token).trim();
    if (value) theme[slot] = value;
  }
  return theme;
}

/** Keeps a mounted terminal's palette synced to `<html data-theme>` and OS colour-scheme changes without remounting xterm. */
function followTerminalTheme(term: Xterm, container: HTMLElement, onThemeChange?: () => void): () => void {
  const apply = (): void => {
    term.options.theme = readTerminalTheme(container);
    onThemeChange?.();
  };
  return watchTerminalTheme(container, apply);
}

/** xterm measures cells with a canvas `ctx.font`, which cannot resolve `var()`: the stack is spelled out. */
const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
/** Rows are one font box tall (JetBrains Mono is ~1.32 em), like a real terminal. */
const BASE = { fontFamily: MONO, lineHeight: 1 };

// xterm registers its own capture listener on the textarea during open(). Capture on its
// ancestor, scoped to that textarea, so the IME keeps its default action but xterm sees no Enter.
function guardCompositionEnter(container: HTMLElement, textarea: HTMLTextAreaElement | undefined): () => void {
  const keydown = (event: KeyboardEvent): void => {
    if (event.target === textarea && (event.key === "Enter" || event.keyCode === 13) &&
        (event.isComposing || event.keyCode === 229)) event.stopPropagation();
  };
  container.addEventListener("keydown", keydown, true);
  return () => container.removeEventListener("keydown", keydown, true);
}

export interface TuiTerminal {
  /** Repaint the whole screen from Herdr's snapshot (ANSI). */
  write(ansi: string, onWritten?: () => void): void;
  /**
   * A05: draw the pane's rows wrapped to the container's width instead of its own grid. Only this
   * mirror's xterm is resized; the pane's grid is never touched and nothing goes to the backend.
   */
  setFold(folded: boolean): void;
  resize(cols: number, rows: number): void;
  setInteractive(on: boolean): void;
  getSelection(): string;
  focus(): void;
  /** The grid's `cols`×`rows` as mounted; the container's width decides a fold (A05). */
  columns(): number;
  /**
   * O12: draw predicted characters in the pane's own cells, faintly, in an overlay that is not the
   * buffer — so a real frame (`write`) erases them for free and no selection or copy can reach them.
   * An empty list clears the layer.
   */
  writeGhost(cells: readonly GhostCell[]): void;
  /** A18: the pinch's ceiling for this mount (never the pane's grid size). */
  setFontRange(min: number, max: number): void;
  /** A19/A23/A27: put a changed font, line height, screen reader or cursor on this mirror. */
  applyReading(): void;
  dispose(): void;
  /** Find in the rows shown (A13); the page's scroll container is brought to each match. */
  find: TerminalFinder;
}

const MAX_FONT = 13;
/** The fitting floor is the screen class's own (a phone never fits a grid below 9 px; see `fontMinFor`). */
const minFontNow = (): number => fontMinFor();
/**
 * Scale the font so the pane's whole `cols`×`rows` grid fits the container, like a mirror of the
 * real pane: measured from xterm's own screen (its real cell size), never more than 13 px, at
 * least the screen class's floor (`fontMinFor`; 7 px on a desk) (below that the container scrolls). Returns the size to use.
 */
function fittingFontSize(term: Xterm, container: HTMLElement, min: number, max: number): number {
  const screen = container.querySelector(".xterm-screen");
  const box = container.getBoundingClientRect();
  const current = term.options.fontSize ?? max;
  if (!screen || box.width <= 0 || box.height <= 0) return current;
  const { width, height } = screen.getBoundingClientRect();
  if (width <= 0 || height <= 0) return current;
  // The grid has to fit the *content* box: the mirror's padding is not the pane's, and a screen that
  // spills into it makes the scroller show a scrollbar, which shrinks the box again (a fit that
  // oscillates). Cells scale with the font; keep half a percent for rounding so nothing spills over.
  const style = getComputedStyle(container);
  const inner = {
    width: box.width - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0),
    height: box.height - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0),
  };
  const next = Math.min(current * (inner.width / width), current * (inner.height / height)) * 0.995;
  return Math.max(min, Math.min(max, Math.floor(next * 10) / 10));
}

/**
 * A05: the width available to the grid, with the container's own padding taken out (the mirror's
 * container is padded so the rows do not touch the edge).
 */
function contentWidth(container: HTMLElement): number {
  const style = getComputedStyle(container);
  const pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  return Math.max(0, container.getBoundingClientRect().width - pad);
}

/**
 * A05: one cell's width in px at a font stack and size. Measured on a hidden probe with the same
 * `ctx.font`-visible stack xterm uses, rather than read off xterm's own screen: the screen's width
 * is a consequence of the column count, which is what a fold is trying to decide.
 */
function measureCell(container: HTMLElement, family: string, size: number): number {
  const probe = container.ownerDocument.createElement("span");
  probe.textContent = "M".repeat(10);
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;white-space:pre;font-kerning:none;line-height:1;font-family:${family};font-size:${size}px;`;
  container.appendChild(probe);
  const width = probe.getBoundingClientRect().width / 10;
  probe.remove();
  return width;
}

/**
 * A Herdr pane as a real terminal: xterm.js shows the pane's own grid (never resized from here,
 * the pane belongs to the TUI), keyboard input is decoded into Herdr key names or raw bytes,
 * and a paste goes to `onPaste` so Herdr brackets it when the program asked for that.
 */
export function mountTuiTerminal(container: HTMLElement, options: {
  cols: number;
  rows: number;
  interactive: boolean;
  onData(item: InputItem): void;
  onPaste(text: string): void;
  piLatest?(): boolean;
  onInputError?(message: string): void;
  onSelectionChange?(selected: boolean): void;
  onSelectionInvalidated?(): void;
  onFocus?(focused: boolean): void;
}): TuiTerminal {
  // allowProposedApi: search highlights use xterm's marker/decoration API (proposed, stable since 4.x).
  const reading = readingBase();
  // A24: the wheel scrolls a mirror by the same per-device speed as the live stream.
  const wheelSpeed = storedRange(WHEEL_SPEED_PREF, 3);
  // A27: the mirror draws the chosen shape; the blink stays the pane's own (it blinks while focused).
  const term = new Xterm({
    ...BASE, ...reading, theme: readTerminalTheme(container), allowProposedApi: true, cols: options.cols, rows: options.rows,
    fontSize: MAX_FONT, scrollback: 10_000, cursorBlink: readCursorBlink(), cursorStyle: readCursor(),
    screenReaderMode: readScreenReader(), scrollSensitivity: wheelSpeed, disableStdin: !options.interactive, ignoreBracketedPasteMode: true,
  });
  // A20: http(s) links open in a new tab that cannot reach back into this one.
  term.loadAddon(new WebLinksAddon(linkHandler));
  const unfollowWheel = followWheelSpeed(term);
  let findRef: ReturnType<typeof attachSearch> | undefined;
  const unfollowTheme = followTerminalTheme(term, container, () => findRef?.refreshTheme());
  term.open(container);
  const untap = term.element ? tapLinks(term.element) : () => {};
  // A18: the pinch changes this mount's ceiling only; the fitting scale still keeps the grid in view.
  // A pinch's requested floor; the screen's own floor is added at use, so a rotation re-floors.
  let minFont = 0;
  let maxFont = MAX_FONT;
  let fold = false;
  /** The fold's column count, and the number of rows the last write needed at it. */
  let foldRows = options.rows;
  let resized = options.cols;
  /**
   * A05: the fold's column count for the container's width at the preferred font size (never the
   * fitted-down scale, and never below a readable minimum).
   */
  /** The size range in force now: the pinch's range, never below this screen's readable floor. */
  const fontRange = (): { lo: number; hi: number } => {
    const lo = Math.max(minFontNow(), minFont);
    return { lo, hi: Math.max(lo, maxFont) };
  };
  const preferredSize = (): number => {
    const { lo, hi } = fontRange();
    return Math.max(lo, Math.min(hi, readFontSize()));
  };
  const foldCols = (): number => {
    const size = preferredSize();
    return foldColsFor(contentWidth(container), measureCell(container, fontStack(readFontFamily()), size), resized);
  };
  const fit = (): void => {
    if (fold) {
      // Folded rows are read, not fitted: the chosen size stands and the column count follows the screen.
      const size = preferredSize();
      if (term.options.fontSize !== size) term.options.fontSize = size;
      return;
    }
    const { lo, hi } = fontRange();
    const size = fittingFontSize(term, container, lo, hi);
    if (size !== (term.options.fontSize ?? hi)) term.options.fontSize = size;
  };
  fit();
  let interactive = options.interactive;
  const piLink = linkPiLatest(term, () => options.piLatest?.() === true, () => {
    options.onData({ kind: "text", text: "\x1b[1;5F" }); // Ctrl+End
  });
  // V1: Telex rewrites the letters on their way out (telex.ts) — xterm's own text and the net's alike.
  const telex = createTelex();
  const typed = (input: string): void => {
    if (interactive) for (const item of decodeTerminalInput(telex.transform(input))) options.onData(item);
  };
  const data = term.onData(typed);
  const selection = term.onSelectionChange(() => options.onSelectionChange?.(term.hasSelection()));
  const invalidateSelection = (): void => {
    if (!term.hasSelection()) return;
    options.onSelectionInvalidated?.();
    term.clearSelection();
  };
  // Herdr owns bracketed paste. Let xterm handle non-text events normally, but don't send them.
  const paste = (event: ClipboardEvent): void => {
    if (!interactive) return;
    const clipboard = event.clipboardData;
    const text = clipboard?.getData("text/plain");
    if (!text || (clipboard?.types && !clipboard.types.includes("text/plain"))) {
      options.onInputError?.("Clipboard has no text");
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    options.onPaste(text);
  };
  container.addEventListener("paste", paste, true);
  // B11: letting go of a selection drag copies it on a device that asks for that (a touch screen);
  // a mouse keeps Ctrl+C and the copy button. Local in every scope: not gated by `interactive`.
  const stopCopy = copyOnRelease(term);
  // B13: a program's OSC 52 goes through the gesture gate, never straight to the clipboard.
  const osc = term.parser.registerOscHandler(52, (data) => {
    const parsed = parseOsc52(data);
    if (parsed.kind === "set") offerOsc52(parsed.text, writeClipboard, (error) => options.onInputError?.(errorText(error)));
    return true;
  });
  const textarea = term.textarea;
  const unguard = guardCompositionEnter(container, textarea);
  // V2: the keyboard log, and the net under xterm's IME path — through the same door as xterm's own text.
  const unwatch = watchIme(term, { forward: typed, canType: () => interactive });
  const onFocus = (): void => options.onFocus?.(true);
  const onBlur = (): void => options.onFocus?.(false);
  textarea?.addEventListener("focus", onFocus);
  textarea?.addEventListener("blur", onBlur);
  let raf = 0;
  const observer = new ResizeObserver(() => {
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      raf = 0;
      fit();
    });
  });
  observer.observe(container);
  /**
   * O12: the ghost layer. Predicted characters are absolutely positioned boxes over the pane's
   * cells, never written into xterm — so `write()` (which repaints the whole screen) needs no undo,
   * a selection cannot reach them, and copy/clipboard never see them. The layer carries its own
   * `aria-hidden` because a prediction is not screen content.
   */
  const ghostLayer = document.createElement("div");
  ghostLayer.className = "hv-echo-ghost-layer";
  ghostLayer.setAttribute("aria-hidden", "true");
  container.appendChild(ghostLayer);
  const drawGhost = (cells: readonly GhostCell[]): void => {
    while (ghostLayer.firstChild) ghostLayer.removeChild(ghostLayer.firstChild);
    if (!cells.length) return;
    const screen = term.element?.querySelector(".xterm-screen") as HTMLElement | null;
    if (!screen) return;
    const box = screen.getBoundingClientRect();
    const cell = { width: box.width / Math.max(1, term.cols), height: box.height / Math.max(1, term.rows) };
    for (const cellSpec of cells) {
      const node = document.createElement("span");
      node.className = "hv-echo-ghost";
      node.textContent = cellSpec.char;
      node.style.left = `${cellSpec.col * cell.width}px`;
      node.style.top = `${cellSpec.row * cell.height}px`;
      node.style.width = `${cell.width}px`;
      node.style.height = `${cell.height}px`;
      ghostLayer.appendChild(node);
    }
  };
  const find = attachSearch(term, revealInViewports(term, container));
  findRef = find;
  return {
    find,
    write(ansi, onWritten) {
      // O12: a real frame wins over every prediction; the view re-draws whatever the frame did not
      // carry (the prefix law) right after this write.
      drawGhost([]);
      // A find query owns the selection (its active match) and re-highlights by itself after the redraw.
      if (!find.hasQuery()) invalidateSelection();
      if (fold) {
        // A05: the pane's grid is left alone. The rows are re-wrapped at the container's width and this
        // mirror's own grid follows (a wide row breaks where the screen ends, nothing runs off the edge).
        const cols = foldCols();
        const rows = foldAnsiLines(ansi, cols);
        if (cols !== term.cols) term.resize(cols, term.rows);
        if (rows.length !== term.rows) term.resize(term.cols, Math.max(1, rows.length));
        foldRows = rows.length;
        fit();
        term.write(`\x1b[0m\x1b[H\x1b[2J\x1b[3J\x1b[?7h${rows.join("\r\n")}`, () => {
          if (!find.hasQuery()) invalidateSelection();
          onWritten?.();
        });
        return;
      }
      // The viewport tells the pane's real row count; a stale or unknown layout must not cut its bottom.
      const rows = ansi.split("\r\n").length;
      if (ansi && rows !== term.rows) {
        if (resized !== term.cols) term.resize(resized, term.rows);
        term.resize(term.cols, rows);
        fit();
      }
      // Erase and redraw in one write: the frame never shows a cleared screen in between.
      term.write(`\x1b[0m\x1b[H\x1b[2J\x1b[3J${ansi}`, () => {
        if (!find.hasQuery()) invalidateSelection();
        onWritten?.();
      });
    },
    columns: () => resized,
    writeGhost(cells) {
      drawGhost(cells);
    },
    setFold(on) {
      if (fold === on) return;
      fold = on;
      // Back to the pane's own grid: this mirror's columns and rows follow the pane again.
      if (!on && (resized !== term.cols || foldRows !== term.rows)) term.resize(resized, foldRows);
      fit();
    },
    setFontRange(min, max) {
      minFont = Math.min(min, FONT_MAX);
      maxFont = Math.min(max, FONT_MAX);
      fit();
    },
    applyReading() {
      applyReading(term, { cursor: true, blink: true });
      // A fold draws at the preferred size; an unfolded mirror keeps fitting the pane into the box.
      fit();
    },
    resize(cols, rows) {
      resized = cols;
      if (cols === term.cols && rows === term.rows) return;
      invalidateSelection();
      term.resize(cols, rows);
    },
    setInteractive(on) {
      if (interactive === on) return;
      interactive = on;
      term.options.disableStdin = !on;
    },
    getSelection: () => term.getSelection(),
    focus: () => term.focus(),
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
      untap();
      piLink.dispose();
      osc.dispose();
      stopCopy();
      unfollowTheme();
      unfollowWheel();
      ghostLayer.remove();
      container.removeEventListener("paste", paste, true);
      unguard();
      unwatch();
      textarea?.removeEventListener("focus", onFocus);
      textarea?.removeEventListener("blur", onBlur);
      data.dispose();
      selection.dispose();
      term.dispose();
    },
  };
}

/** The font and colours every Herdview terminal shares. */
export const TERMINAL_BASE = { ...BASE, get theme(): ITheme { return readTerminalTheme(); } };

/**
 * A20: an http(s) link opens in a new tab with no handle on this one (`noopener`), so the page it
 * opens cannot script Herdview back; `noreferrer` keeps the host out of its Referer as well. The
 * addon's own default opened `window.open()` with no features, which leaves `window.opener` set.
 */
export function openExternalLink(url: string): void {
  const opened = window.open(url, "_blank", "noopener,noreferrer");
  // `noopener` makes `window.open` answer null in most browsers; clear the handle when one comes back.
  if (opened) { try { opened.opener = null; } catch { /* a cross-origin handle cannot be written */ } }
}

/** The handler both terminals give xterm and the web-links addon. */
const linkHandler = (event: MouseEvent, uri: string): void => {
  event.preventDefault();
  openExternalLink(uri);
};

/**
 * A19/A23/A27: the reading preferences a terminal draws with, and the writer that puts a changed
 * preference on a live terminal without a remount (a font, its line height, the accessibility tree
 * or the cursor's shape). Nothing here reaches a backend.
 */
export function readingBase(): { fontFamily: string; lineHeight: number } {
  return { fontFamily: fontStack(readFontFamily()), lineHeight: readLineHeight() };
}

export function applyReading(
  term: Xterm,
  options: { cursor?: boolean; blink?: boolean } = {},
): void {
  const base = readingBase();
  if (term.options.fontFamily !== base.fontFamily) term.options.fontFamily = base.fontFamily;
  if (term.options.lineHeight !== base.lineHeight) term.options.lineHeight = base.lineHeight;
  const reader = readScreenReader();
  if (term.options.screenReaderMode !== reader) term.options.screenReaderMode = reader;
  if (options.cursor) {
    const style = readCursor();
    if (term.options.cursorStyle !== style) term.options.cursorStyle = style;
  }
  // The live view's blink follows the scope (it blinks only while the user may type), so only a
  // mirror takes the blink preference.
  if (options.blink) {
    const blink = readCursorBlink();
    if (term.options.cursorBlink !== blink) term.options.cursorBlink = blink;
  }
}

/**
 * A17: a finger drag on the live grid scrolls xterm's own viewport. xterm 6 has no touch scrolling
 * (the container is `overflow: hidden`), so a drag becomes line steps through the pacer: one step per
 * frame however often the finger reports, so a long flick moves steadily instead of lurching. The
 * page under the terminal is not scrolled by the same gesture (the drag belongs to the grid).
 */
function dragScrollsGrid(element: HTMLElement, term: Xterm, scroll = (steps: number) => term.scrollLines(steps)): () => void {
  const pacer = createTouchWheelPacer(scroll);
  /** The grid's own row height in px (0 before the first layout: the drag then moves nothing). */
  const rowHeight = (): number => {
    const screen = element.querySelector(".xterm-screen");
    const height = screen?.getBoundingClientRect().height ?? 0;
    return height > 0 && term.rows > 0 ? height / term.rows : 0;
  };
  let lastY = 0;
  let remainder = 0;
  let dragging = false;
  const onStart = (event: TouchEvent): void => {
    pacer.cancel();
    remainder = 0;
    lastY = event.touches[0]?.clientY ?? 0;
    // Only a single finger drags; a second finger is a pinch (A18), which the view owns.
    dragging = event.touches.length === 1;
  };
  const onMove = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (!dragging || event.touches.length !== 1 || !touch) return;
    const dy = lastY - touch.clientY;
    lastY = touch.clientY;
    if (dy === 0) return;
    // The browser would scroll the page under the grid, which is the wrong surface for this drag.
    if (event.cancelable) event.preventDefault();
    const height = rowHeight();
    const speed = wheelSpeed();
    if (height <= 0) return;
    // Slow touch reports are often smaller than one line. Carry the remainder instead of dropping
    // each report; otherwise a slow drag can move a full screen without scrolling a single line.
    remainder += dy;
    const steps = dragSteps(remainder, height, speed);
    remainder -= steps * height / speed;
    pacer.push(steps);
  };
  const onEnd = (): void => { dragging = false; pacer.cancel(); };
  element.addEventListener("touchstart", onStart, { passive: true });
  element.addEventListener("touchmove", onMove, { passive: false });
  element.addEventListener("touchend", onEnd, { passive: true });
  element.addEventListener("touchcancel", onEnd, { passive: true });
  return () => {
    pacer.dispose();
    element.removeEventListener("touchstart", onStart);
    element.removeEventListener("touchmove", onMove);
    element.removeEventListener("touchend", onEnd);
    element.removeEventListener("touchcancel", onEnd);
  };
}

/**
 * xterm's scrollable element — the screen in it, xterm's own scrollbar track and slider beside it, the keyboard's
 * hidden textarea and the IME's composition view in the screen — is clipped to the screen's box, so that nothing in
 * it widens the box's scroll range. Through a re-fit that makes the cell smaller, the textarea (at the cursor's row ×
 * the last render's cell height) and the track keep their last measures until xterm's next render, a frame away —
 * and on a still pane that render does not come. Measured 2026-12-19: on a real pane, 546 px of range for a 351 px
 * grid and the box pinned 195 px under its last row; in the fixture, in the frame of the shrink (Herdr's frame for the
 * new grid held back), the textarea under the grid and 643 px of range for a grid of 272 px, clipped none.
 * The element's own box is the screen's (laid out with it), and nothing of this app's leaves the screen: xterm keeps
 * the element unclipped for decorations (scrollableElement.ts), which it does not use. Clipped, not hidden: `hidden`
 * would make it a scroll container of its own, with the grid in it and a stale track under it.
 */
function clipXtermLayers(container: HTMLElement): void {
  const scrollable = container.querySelector<HTMLElement>(".xterm-scrollable-element");
  if (scrollable) scrollable.style.overflow = "clip";
}

/**
 * A20: a tap on a link. A phone sends no mousemove, and xterm's linkifier only activates a link it
 * has already resolved under the pointer, so a tap is replayed as the sequence it expects: a move to
 * the point, then a press and a release there once the cursor shows a link. A drag is not a tap, and
 * a link that never resolves (or a dropped pane) leaves the gesture alone.
 */
function tapLinks(element: HTMLElement): () => void {
  let press: { x: number; y: number; at: number } | null = null;
  const fire = (type: string, x: number, y: number): void => {
    // Dispatch where the finger is: xterm's linkifier listens on its screen element, which is a child
    // of this terminal element, and a bubbled event from the parent never reaches it.
    const target = element.ownerDocument.elementFromPoint(x, y) ?? element;
    const at = element.contains(target) ? target : element.querySelector(".xterm-screen") ?? element;
    at.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window, button: 0 }));
  };
  const onStart = (event: TouchEvent): void => {
    const touch = event.touches[0];
    press = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY, at: Date.now() } : null;
  };
  const onMove = (event: TouchEvent): void => {
    const touch = event.touches[0];
    // A finger that travelled is scrolling, not tapping.
    if (!press || !touch || Math.abs(touch.clientX - press.x) > 10 || Math.abs(touch.clientY - press.y) > 10) press = null;
  };
  const onEnd = (): void => {
    const tap = press;
    press = null;
    if (!tap || Date.now() - tap.at > 600) return;
    fire("mousemove", tap.x, tap.y);
    let tries = 0;
    const step = (): void => {
      if (!element.isConnected || tries++ > 20) return;
      // The addon puts the pointer cursor on the element it resolved the link on (xterm's screen, a
      // child of the terminal element), so look through the subtree as well.
      if (!element.classList.contains("xterm-cursor-pointer") && !element.querySelector(".xterm-cursor-pointer")) { setTimeout(step, 16); return; }
      fire("mousedown", tap.x, tap.y);
      fire("mouseup", tap.x, tap.y);
    };
    step();
  };
  element.addEventListener("touchstart", onStart, { passive: true });
  element.addEventListener("touchmove", onMove, { passive: true });
  element.addEventListener("touchend", onEnd, { passive: true });
  return () => {
    element.removeEventListener("touchstart", onStart);
    element.removeEventListener("touchmove", onMove);
    element.removeEventListener("touchend", onEnd);
  };
}

/** Mounts the stream; `onEnd` hears why the stream ended. */
export function mountXterm(
  container: HTMLElement,
  session: Session,
  terminal: Terminal,
  onEnd: (reason: string) => void,
  options: { fontSize?: number; autoFocus?: boolean; interactive?: boolean; onReady?: () => void; onInputError?: (message: string | null) => void; onSelectionChange?: (selected: boolean) => void; onFocused?: () => void; onGrid?: (cols: number, rows: number) => void; piLatest?: () => boolean; onLease?: (state: "observe" | "control" | "denied", reason?: string) => void; viewportRows?: number } = {},
): {
  dispose(): void;
  focus(): void;
  find: TerminalFinder;
  /** B21: `direct` typing off when the device types on the input line; the pane stays readable. */
  setDirect(on: boolean): void;
  /** A18/A19/A23/A27: put the preferences on the live view (no resize, no RPC). */
  applyReading(): void;
  /** A18: the pinch's new font size; a read-scope view never sends the resulting resize. */
  setFontSize(size: number): void;
  /** The current font size, for the pinch's starting point. */
  fontSize(): number;
  /** Spec 2026-12-18-herdview-v2-observed-pane 01: Herdr's row count of the pane (a snapshot); the observed grid follows it. */
  setViewportRows(rows: number | undefined): void;
  /** Spec 2026-12-18-herdview-v2-observed-pane 01: back to the pane's last row that shows something (the Jump-to-bottom button), and it stays in view. */
  pinBottom(): void;
  /** Spec 2026-12-18-herdview-v2-observed-pane 01: whether the pane's box rests on that row; a Herdr pane's only. */
  boxPinned?(): boolean;
  /** The DOM element whose rows the fold and the touch gestures read. */
  element(): HTMLElement;
  /** B11: the text currently selected in this pane, for the copy button (local, never sent). */
  getSelection(): string;
} {
  const native = terminal.backend === "tui";
  const reading = readingBase();
  // A24: the wheel scrolls by `scrollSensitivity` rows a notch; the policy is stored per device.
  const wheelSpeed = storedRange(WHEEL_SPEED_PREF, 3);
  const term = new Xterm({
    ...BASE, ...reading, theme: readTerminalTheme(container), allowProposedApi: true, scrollback: native ? 0 : 10_000,
    fontSize: options.fontSize ?? readFontSize(), cursorBlink: false, cursorStyle: readCursor(),
    screenReaderMode: readScreenReader(), disableStdin: true, scrollSensitivity: wheelSpeed,
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  // A20: http(s) links open in a new tab that cannot reach back into this one.
  term.loadAddon(new WebLinksAddon(linkHandler));
  const unfollowWheel = followWheelSpeed(term);
  const find = attachSearch(term);
  const unfollowTheme = followTerminalTheme(term, container, () => find.refreshTheme());
  term.open(container);
  clipXtermLayers(container);
  const untap = term.element ? tapLinks(term.element) : () => {};
  // ---- spec 2026-12-18-herdview-v2-observed-pane, ticket 01: an observed Herdr pane's own grid ----
  // Herdr draws an observer's frame at the size asked for (the top-left part of the real screen) and a frame never
  // says how big that screen is. So an unfocused pane is asked for its own rows and its font steps down until they
  // fit; below the screen's floor the pane's box — the padded box `TerminalView` mounts xterm in, which scrolls —
  // shows the bottom of it. A lease takes the browser's grid at the reading size, as before.
  const box = container.parentElement ?? container;
  let paneRows: number | undefined = options.viewportRows;
  /** The size the reading settings ask for. An observed pane's font is stepped down from it and never remembered. */
  let readingSize = term.options.fontSize ?? readFontSize();
  /** True while the box was left on the pane's last row that shows something; read through `onPin()`, never alone. */
  let pinned = true;
  /** The scrollTop the box was last pinned to: what "still on its pin" is measured against. */
  let pinSet = -1;
  // The fit addon's own fit, through `resizeWithRoom` (whole-screen.ts): a narrower grid must not reflow Herdr's
  // full-width rows out of a screen that keeps no scrollback.
  const refit = (): void => {
    try {
      const dims = fit.proposeDimensions();
      if (dims && !Number.isNaN(dims.cols) && !Number.isNaN(dims.rows)) resizeWithRoom(term, dims.cols, dims.rows);
    } catch { /* a transient layout: the observer fits again */ }
  };
  /** One row of the grid in px (0 before the first layout). */
  const cellHeight = (): number => {
    const screen = container.querySelector(".xterm-screen")?.getBoundingClientRect().height ?? 0;
    return screen > 0 && term.rows > 0 ? screen / term.rows : 0;
  };
  // The pin is the pane's last row that shows something, not the grid's last row (measured on the live Herdr,
  // 2026-12-19: an 89-row pane whose text stopped at row 25 at the phone's width opened on 63 blank rows; a pane that
  // printed less than a screenful is the common case). As the pane prints further the pin follows it down.
  /** The grid's last row with something in the columns on screen (−1 for none). Measured after a frame and at a pin only: between a re-fit and the frame that redraws it, the buffer is cut. */
  let lastRow = -1;
  const contentEnd = (): number => {
    const buffer = term.buffer.active;
    const cell = buffer.getLine(buffer.viewportY)?.getCell(0);
    for (let y = term.rows - 1; y >= 0; y--) {
      const line = buffer.getLine(buffer.viewportY + y);
      if (!line) continue;
      for (let x = term.cols - 1; x >= 0; x--) {
        // Cell by cell: a frame pads its blank rows with spaces, which xterm keeps as space cells (its own
        // `translateToString(true)` does not trim them — measured 2026-12-19) while it draws nothing for them.
        const chars = line.getCell(x, cell)?.getChars();
        if (chars && chars.trim()) return y;
      }
    }
    return -1;
  };
  const pinAt = (): number => pinTarget(lastRow, term.rows, cellHeight(), box.scrollHeight, box.clientHeight);
  /**
   * Whether the box is still on the pin it was left on — asked of the box, never of the flag alone: a scroll the
   * user made (a wheel, a touch) is in the box before its scroll event is, and a frame or a re-fit that trusted the
   * flag in that window put the box back (measured in Firefox under load: the event came 700 ms late). It is the
   * place the box was pinned to, not the pin worked out again: that moves with the row height and the pane's text
   * before the box is moved to it. Nor is the box's end the pin: wheeled into the blank rows down to the very end,
   * the box is off its pin, and a frame before the scroll event dragged it back up (measured 2026-12-19). A box the
   * browser cut down to its end goes back on its pin by the scroll event that cut causes (`onBoxScroll`).
   */
  const boxEnd = (): number => box.scrollHeight - box.clientHeight;
  const onPin = (): boolean => pinned && isPinned(box.scrollTop, pinSet);
  /**
   * The box's end as the box last saw it at a scroll of its own. The page's own changes (a resize, a late redraw) move
   * that end without a word, so a fit asking whether the box sat at its end before the change asks this, not the end
   * it has now.
   */
  let endSet = 0;
  /** The box goes to its pin and that is where it is left. */
  const toPin = (): void => { pinSet = pinAt(); box.scrollTop = pinSet; };
  /**
   * The box on its pin, or at the box's end because the browser cut the room away under it (a taller page). The
   * clamp is at once, its scroll event a frame away, and a frame or a re-fit that comes in between must not read it
   * as a scroll the user made: measured 2026-12-19 under load — a frame parsed 20 ms after the page grew left the
   * box off its pin for good, the button offered over a pane in view.
   */
  const onPinOrCut = (): boolean => onPin() || browserCutTheRoom(pinned, box.scrollTop, pinSet, boxEnd());
  /** After a frame: a box on its pin follows the pane; one the user moved is left alone. */
  const follow = (): void => {
    if (!onPinOrCut()) { pinned = false; return; }
    lastRow = contentEnd();
    toPin();
  };
  /**
   * The grid for the pane's state now, and the box's place after it: the browser's at the reading size while
   * leased, the box's columns × the pane's own rows while observed (the reading size, stepped down by half a pixel
   * until the rows fit the box, never below the screen's floor; then the box scrolls). Herdr hears the grid at
   * once: a lease must not carry the observed rows to the PTY, and a release must not leave the pane cropped.
   */
  // A frame still queued in xterm when the grid changes would be parsed at the new one (FrameGate: measured on the
  // real bridge, xterm's TypeError on a row beyond the rows, the pane dark). A change of grid waits for the queue
  // and runs from the parse that drained it. A lease whose fit waits asks the controller only once the grid was
  // applied — whichever fit applies it — as when nothing was queued (`askAfterFit`, read when the grid is applied).
  const gate = new FrameGate();
  let askAfterFit = false;
  // Spec 2026-12-19-herdview-v2-performance, ticket 05: a fit that reads nothing new measures nothing. What the
  // fit reads is the key: the lease, the pane's rows, the reading size, the floor, the font its cells are measured
  // with, the room the terminal is fitted into. Every preference written on the page runs a fit (a changed reading
  // lands without a remount) and the box's observer runs one each time the layout settles — measured 2026-12-20 on
  // the live pane: nine fits before the first text (1.6 s) and two after it (1.8 s more), fourteen measures each,
  // where one fit of each kind was wanted. The key is the fit's own memory: nothing else
  // changes the grid or the room it was fitted to (a reconnect remounts, and starts over). A fit that runs still
  // tells the controller its grid, the same one included: the adapter takes a repeated ask as the retry of an
  // observer it could not open (adapter/tui-terminal.ts, `resize`), so the wire keeps its ways.
  let lastFit = "";
  const fitGrid = (): boolean => {
    if (!native) { refit(); return true; }
    const waits = (): boolean => gate.waits(() => fitGrid());
    const rows = wantLease ? null : observedPaneRows(paneRows);
    // The room by its fraction of a pixel: the fit's arithmetic truncates the computed width (the fit addon's
    // `parseInt`), so a box 655.9 px wide holds a column less than one 656.0 px wide, and a layout transition runs
    // through both under one rounded `clientWidth` (measured 2026-12-20 on the observed-pane suite: a fit between
    // the frames of the shell's 420 ms grid transition asked 155 columns for a box whose settled 156 an earlier
    // fit had found, and the settled layout, rounded the same, was never fitted again).
    const room = container.getBoundingClientRect();
    const key = fitKey({ lease: wantLease, rows, reading: readingSize, floor: minFontNow(), fontFamily: term.options.fontFamily, lineHeight: term.options.lineHeight, width: room.width, height: room.height });
    // Nothing the fit reads has changed: the grid is the one it found and the box is where it left it, so nothing
    // is measured or laid out again. The grid is still told, as every fit does (a lease whose fit waits asks the
    // controller once the grid was applied — as here, where an earlier fit with the same key applied it).
    if (key === lastFit) {
      controller?.resize(term.cols, term.rows);
      if (askAfterFit) { askAfterFit = false; controller?.focus(true); }
      return true;
    }
    // Asked of the box against the end it last saw, not of the box as it is: by the time the observer runs, the page
    // has already changed under it. A box at the end it knew goes to the new one; one the browser already took down
    // to the new end is there either way.
    const top = box.scrollTop;
    const wasAtEnd = isPinned(top, endSet); // a box the user wheeled to its end stays there
    const atPin = onPinOrCut(); // before anything below changes the box and the grid
    // The box's scrollbar takes room only while the pane is observed and taller than its box. A leased pane keeps its
    // whole width, as before this ticket (no gutter kept back for a scrollbar that is not there).
    box.style.overflowY = wantLease ? "hidden" : "auto";
    if (term.element) term.element.style.paddingBottom = "";
    if (rows === null) {
      term.options.fontSize = readingSize;
      const dims = fit.proposeDimensions();
      if (dims && !Number.isNaN(dims.cols) && (dims.cols !== term.cols || dims.rows !== term.rows) && waits()) return false;
      refit();
    } else {
      // The pane's rows are kept through the whole fit. A fit that first shrank the grid to what the box holds at a
      // bigger size cut the pane's top lines out of xterm for good (a native pane keeps no scrollback), and the rows
      // put back under them were blank: measured 2026-12-19 on the fixture, the last four rows of a seventy-five-row
      // pane after its mount. Only a frame from Herdr mends that, and none comes when the grid settles where it was
      // (the adapter hears no resize: adapter/tui-terminal.ts, `resize`). So each size is measured, never applied:
      // the addon's own arithmetic for the box, on the rows the pane has. The size the search ends on is the answer
      // (`observedFont` leaves it there), and its measure is kept: the columns come off it, not off a new measure.
      let measured: { size: number; dims: { cols: number; rows: number } | undefined } | undefined;
      const dimsAt = (size: number): { cols: number; rows: number } | undefined => {
        if (measured?.size === size) return measured.dims;
        term.options.fontSize = size;
        measured = { size, dims: fit.proposeDimensions() };
        return measured.dims;
      };
      const { size, fits } = observedFont(readingSize, minFontNow(), rows, (candidate) => dimsAt(candidate)?.rows ?? 0);
      // Spec 2026-12-19-herdview-v2-performance, ticket 05: the box's scrollbar comes with the answer — a pane taller
      // than its box scrolls, and a classic scrollbar takes room off the columns — so it is there while the columns
      // are measured, and nowhere else. The rows were measured without it (a scrollbar takes no height). Measured
      // with it missing (2026-12-20): the mount's grid was two columns wide of the box's, the open asked for that
      // one, and the pane's first frame was dropped on arrival for a grid the terminal had already left; on a
      // 150 ms / 1.6 Mbit/s link the right frame came 760 ms after it.
      box.style.overflowY = "hidden";
      if (!fits) { box.style.overflowY = "scroll"; measured = undefined; } // the columns are measured again, the scrollbar there
      // Exactly the pane's rows, the box's columns: Herdr is asked for that grid. (The addon's arithmetic reads the
      // box as laid out; a scrollbar that is not there yet is not in it — hence the lines above.)
      const dims = dimsAt(size);
      const moves = dims !== undefined && !Number.isNaN(dims.cols) && (dims.cols !== term.cols || dims.rows !== term.rows);
      if (moves && waits()) { box.style.overflowY = "auto"; return false; }
      if (dims && !Number.isNaN(dims.cols)) resizeWithRoom(term, dims.cols, rows);
      box.style.overflowY = "auto"; // a box that scrolls keeps the scrollbar the grid was measured with; one that does not has none
    }
    syncTail();
    // The grid was just re-fitted and the pane has not redrawn it: `lastRow` is the one the last frame left.
    pinned = atPin;
    // Scrolled up by the user: the rows being read stay put (the box keeps its place from the top of the grid).
    if (pinned) toPin(); else { pinSet = -1; box.scrollTop = keptScrollTop(top, wasAtEnd, box.scrollHeight, box.clientHeight); }
    // Applied: from now on the same key has nothing to measure.
    lastFit = key;
    // Herdr hears the grid at once, as before this ticket (measured 2026-12-20 on the observed-pane suite: left to
    // `term.onResize`'s settled tell 90 ms later, the pane's frame at the tall page's grid came after the suite held
    // its frames). A repeated ask is the adapter's retry (adapter/tui-terminal.ts, `resize`), so the settled tell
    // that follows costs nothing.
    controller?.resize(term.cols, term.rows);
    gate.cancel(); // applied without waiting: nothing waits for the queue anymore
    if (askAfterFit) { askAfterFit = false; controller?.focus(true); }
    return true;
  };
  // Four pixels under the pane's last row while the box scrolls. A scroller does not scroll through its own end padding
  // (measured in Firefox: the scroll range is the top padding and the rows), so a row pinned to the end would sit flush
  // against the pane's edge, as if it were cut. It is xterm's own padding (a sibling element or a margin is not part of
  // the range: measured), which the fit addon subtracts — so it comes off before every fit and goes back on after.
  const syncTail = (): void => {
    if (!native || !term.element) return;
    const style = getComputedStyle(box);
    const room = box.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
    const grid = container.querySelector(".xterm-screen")?.getBoundingClientRect().height ?? 0;
    term.element.style.paddingBottom = !wantLease && grid > room ? "4px" : "";
  };
  const pinBottom = (): void => { lastRow = contentEnd(); pinned = true; toPin(); };
  /**
   * The box's own scroll events. The browser cutting the box's room away under a box nobody moved is not a scroll:
   * xterm draws its rows a frame after a re-fit (measured on a real pane 2026-12-19: 309 px of range became 118, 400 ms
   * after the fit), and the event that followed left the box unpinned for good, its button offered over a prompt that
   * was in view. The sign of it is in the pin: a box on its pin that sits at the box's end while its pin is beyond
   * that end was put there by the browser — nobody can wheel a box past its pin to an end above it. It goes back on
   * its pin, for the room it has now. Any other event is a scroll: the box is on its pin or it is not (one the user
   * had moved, cut down to its end, is left there — off its pin, the button offered), and the end it sees now is the
   * one it knows from now on.
   */
  const onBoxScroll = (): void => {
    const end = boxEnd();
    if (browserCutTheRoom(pinned, box.scrollTop, pinSet, end)) { toPin(); return; }
    endSet = end;
    pinned = isPinned(box.scrollTop, pinSet);
  };
  if (native) box.addEventListener("scroll", onBoxScroll, { passive: true });
  let wantLease = false;
  let leaseSent: boolean | undefined;
  let programmaticAt = -1e9;
  let lease: ((on: boolean) => void) | undefined;
  const scroll = (steps: number, source: "wheel" | "page_key" = "wheel", event?: WheelEvent): void => {
    if (steps === 0 || !active || !ready) return;
    // Spec 2026-12-18-herdview-v2-observed-pane 01: a pane taller than its box scrolls the box first, one row a step,
    // with no lease; past the box's end the step is Herdr's (below), which leases as before.
    if (native && !wantLease && wheelTarget(steps, box.scrollTop, box.scrollHeight, box.clientHeight) === "box") {
      box.scrollTop += steps * cellHeight();
      return;
    }
    // A wheel or a page key over an observed pane is a user's hold on it: lease first (Herdr only scrolls a
    // controller) and, when typing is allowed, focus it too, so the one leased pane is the one that is focused.
    lease?.(true);
    if (native && act && document.activeElement !== term.textarea) focusTerm();
    const r = container.querySelector(".xterm-screen")?.getBoundingClientRect();
    const column = r?.width && event ? Math.max(0, Math.min(term.cols - 1, Math.floor((event.clientX - r.left) * term.cols / r.width))) : undefined;
    const row = r?.height && event ? Math.max(0, Math.min(term.rows - 1, Math.floor((event.clientY - r.top) * term.rows / r.height))) : undefined;
    // Crossterm KeyModifiers: Shift = 1, Control = 2, Alt = 4.
    const modifiers = event ? (+event.shiftKey | (+event.ctrlKey << 1) | (+event.altKey << 2)) : undefined;
    controller?.scroll?.({ direction: steps < 0 ? "up" : "down", lines: Math.min(128, Math.abs(steps)), source, column, row, modifiers });
  };
  let wheelDelta = 0;
  const onWheel = (event: WheelEvent): void => {
    if (!event.deltaY || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    // A mouse notch or a burst of precision trackpad deltas, not one RPC for every fractional pixel.
    const pixels = event.deltaY * (event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? container.clientHeight : 1);
    if (Math.sign(wheelDelta) !== Math.sign(pixels)) wheelDelta = 0;
    wheelDelta += pixels;
    const steps = Math.trunc(wheelDelta / 32);
    if (steps) {
      wheelDelta -= steps * 32;
      scroll(steps * storedRange(WHEEL_SPEED_PREF, 3), "wheel", event);
    }
  };
  const onPageKey = (event: KeyboardEvent): void => {
    if (!act || event.isComposing || event.target !== term.textarea ||
        (event.key !== "PageUp" && event.key !== "PageDown") || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    event.stopPropagation();
    scroll((event.key === "PageUp" ? -1 : 1) * Math.max(1, term.rows - 1), "page_key");
  };
  if (native) {
    container.addEventListener("wheel", onWheel, { capture: true, passive: false });
    // Capture before xterm encodes the key as PTY input. Herdr decides whether to scroll or forward it.
    container.addEventListener("keydown", onPageKey, true);
  }
  const undrag = term.element ? dragScrollsGrid(term.element, term, native ? scroll : undefined) : () => {};
  refit(); // a container may have 0×0 dimensions before first layout: nothing to fit yet

  let active = true;
  let ready = false;
  let act = false;
  // O8-3b: the view is gone (unmounted); a late report about lost input has no pane to show in any more.
  let disposed = false;
  // B21: `direct` typing is off when the device types on the input line; the pane stays readable.
  let direct = options.interactive !== false;
  let controller: AttachController | undefined;
  const piLink = native ? linkPiLatest(term, () => active && ready && session.canAct && options.piLatest?.() === true,
    () => { controller?.input("\x1b[1;5F"); }) : undefined;
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  let rowsTimer: ReturnType<typeof setTimeout> | undefined;
  // B13: the program's OSC 52 is gated by the composer's policy; the write itself is the same one
  // the toolbar's copy button uses, so a refused write is reported and never retried.
  const osc = term.parser.registerOscHandler(52, (data) => {
    const parsed = parseOsc52(data);
    if (parsed.kind === "set") offerOsc52(parsed.text, writeClipboard, (error) => options.onInputError?.(errorText(error)));
    return true;
  });
  // B11: the same gesture on the live pane, local in every scope — not gated by `act`.
  const stopCopy = copyOnRelease(term);
  const textarea = term.textarea;
  const unguard = guardCompositionEnter(container, textarea);
  // V2: the keyboard log, and the net under xterm's IME path — the same write as xterm's own text.
  // V1: Telex rewrites the letters on their way out (telex.ts) — xterm's own text and the net's alike.
  const telex = createTelex();
  const write = (text: string): void => {
    if (!act) return;
    lease?.(true);
    const sent = controller?.input(telex.transform(text));
    options.onInputError?.(sent ? null : "Input was not sent. Check the connection or paste less than 64 KiB at a time.");
  };
  const unwatch = watchIme(term, { forward: write, canType: () => act });
  const syncScope = (): void => {
    const next = active && ready && direct && session.canAct;
    if (act === next) return;
    act = next;
    term.options.disableStdin = !act;
    // A27: a cursor blinks only while this view may be typed into, and then only if the device asked.
    term.options.cursorBlink = act ? readCursorBlink() : false;
    if (act) {
      // The viewport may have resized while writes were disabled.
      if (!native) {
        controller?.resize(term.cols, term.rows);
        if (textarea && textarea.ownerDocument.activeElement === textarea) controller?.focus(true);
      }
    }
    syncLease(); // the lease needs `act` too: a focus that came before the scope allowed it is not lost
  };
  // Spec 2026-12-18-herdview-v2-observed-pane 01: the grid Herdr is asked for at the open is already the observed
  // one (the pane's own rows), so the first frame is not a crop at the browser's size.
  fitGrid();
  // WholeScreen: a frame xterm cannot draw is lost, not the pane — xterm's write loop has no guard of its own, and
  // one exception in it leaves every later write unparsed (whole-screen.ts). The pane counts what it lost
  // (`data-frames-lost`) and asks for the screen again (`frameLoss`: at most three times in ten seconds, so a frame
  // that keeps failing cannot storm Herdr).
  const frameLost = frameLoss({
    count: () => { container.dataset.framesLost = String(Number(container.dataset.framesLost ?? 0) + 1); },
    repaint: () => { if (native) controller?.repaint(); },
  });
  guardTerminal(term, frameLost);
  controller = session.attach(
    terminal,
    {
      onReady: () => queueMicrotask(() => {
        if (!active) return;
        ready = true;
        if (native) controller?.resize(term.cols, term.rows);
        options.onGrid?.(term.cols, term.rows);
        syncScope();
        if (act && (options.autoFocus ?? true) && !document.querySelector("dialog[open]") &&
          (!document.activeElement || document.activeElement === document.body || container.contains(document.activeElement))) focusTerm();
        syncLease();
        options.onReady?.();
      }),
      onLease: (state, reason) => {
        if (!active) return;
        container.dataset.nativeLease = state;
        // Spec 2026-12-18-herdview-v2-observed-pane 01: observed again — the pane's last row is back in view.
        if (state === "observe") pinBottom();
        if (state === "denied") options.onInputError?.(reason ?? "This pane is controlled elsewhere");
        options.onLease?.(state, reason);
      },
      // O8-3b rule 4: typed characters the session held back to coalesce, then could not send when their task ended. Reported while the
      // view is mounted, even after the stream ended: the ended banner says the stream is gone, this says what was lost with it.
      onInputDropped: (chars) => {
        if (!disposed) options.onInputError?.(`${chars} character${chars === 1 ? " was" : "s were"} not sent: the live stream closed before they could be sent.`);
      },
      // Pass bytes directly: xterm keeps its UTF-8 decoder across chunk boundaries.
      onChunk: (seq, bytes, grid) => {
        if (!active) return;
        // Drawn for another grid than the terminal's now (the grid was asked again while this frame was in
        // flight): credited and dropped, never parsed at a grid it was not drawn for. The adapter's observer at the
        // asked grid brings the pane's next frame.
        if (!FrameGate.fits(grid, term.cols, term.rows)) { controller?.ack(seq); return; }
        gate.written(seq);
        term.write(bytes, () => {
          if (!active) return;
          const run = gate.parsed(seq); // the grid change that waited for this frame, when it was the last queued
          controller?.ack(seq);
          follow();
          run?.();
        });
      },
      onEnd: (reason) => {
        if (!active) return;
        active = false;
        syncScope();
        onEnd(reason);
      },
    },
    { cols: term.cols, rows: term.rows },
    native ? { observe: true } : {},
  );
  const unsubscribe = session.listen(syncScope);
  // Herdr TUI pane: the pane is *observed* (live frames, the Herdr TUI keeps its size) until the user really
  // focuses it here — a pointer, a key, a wheel or a paste in this pane, or a focus event our own code did not
  // raise. That focus leases the PTY size; blur, a hidden page or leaving it hands the size back.
  wantLease = false;
  lease = (on: boolean): void => {
    if (!native) return;
    wantLease = on;
    syncLease();
  };
  function syncLease(): void {
    if (!native || !active) return;
    const next = ready && session.canAct && wantLease;
    if (leaseSent === next) return;
    leaseSent = next;
    // The pane's label waits for the adapter's report (`attach.lease`): the swap is real only once the controller's first frame arrived.
    // Spec 2026-12-18-herdview-v2-observed-pane 01: leasing, the grid is the browser's before the controller is asked
    // for, so the PTY takes that one; releasing, the controller is let go first, so the PTY never takes the observed
    // rows, and the pane's own grid follows (the adapter hands the new size to the observer it is opening).
    // A fit that waits for queued frames takes the ask with it: nothing is asked before the grid is applied.
    if (native && next) { askAfterFit = true; if (!fitGrid()) return; }
    else controller?.focus(next);
    if (native && !next) {
      askAfterFit = false;
      fitGrid();
      // The pane's PTY is the Herdr TUI's again a moment after the controller is let go: ask now for the snapshot that
      // carries its real rows (the one in hand still says the leased grid's), not at the next poll.
      clearTimeout(rowsTimer);
      rowsTimer = setTimeout(() => { if (active) void session.refresh().catch(() => {}); }, 400);
    }
  }
  function focusTerm(): void { programmaticAt = performance.now(); term.focus(); }
  const gesture = (): void => lease?.(true);
  const onGestureKey = (event: KeyboardEvent): void => { if (!event.isComposing && event.key !== "Tab") gesture(); };
  const release = (): void => lease?.(false);
  const onPageHide = (): void => release();
  const onVisible = (): void => {
    if (document.visibilityState === "hidden") release();
    else if (document.activeElement === term.textarea) gesture();
  };
  const onWindowFocus = (): void => { if (document.activeElement === term.textarea) gesture(); };
  if (native) {
    container.dataset.nativeLease = "observe"; // until the adapter says otherwise
    container.addEventListener("pointerdown", gesture, true);
    container.addEventListener("keydown", onGestureKey, true);
    container.addEventListener("compositionstart", gesture, true);
    window.addEventListener("blur", release);
    window.addEventListener("focus", onWindowFocus);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisible);
  }
  // B11: the copy button follows what this pane has selected; the selection itself never leaves the page.
  const selection = term.onSelectionChange(() => options.onSelectionChange?.(term.hasSelection()));
  const data = term.onData((text) => write(text));
  const resize = term.onResize(({ cols, rows }) => {
    options.onGrid?.(cols, rows);
    if (!native) {
      if (act) controller?.resize(cols, rows);
      return;
    }
    if (!ready || !active) return;
    // The boxes and local grids follow the pointer every frame. Send only the settled size so a
    // splitter with several panes cannot fill the socket with resize messages or churn the PTYs.
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (active) controller?.resize(term.cols, term.rows); }, 90);
  });
  const onPaste = (event: ClipboardEvent): void => {
    if (!act) return;
    const text = event.clipboardData?.getData("text/plain");
    if (!text) return;
    lease?.(true);
    // The native stream renders frames, not the application's input modes. Let Herdr bracket
    // paste using the real app's mode instead of xterm guessing from the rendered screen.
    event.preventDefault();
    event.stopPropagation();
    void session.sendPaste(terminal, text).then(() => options.onInputError?.(null), (error) => {
      if (active) options.onInputError?.(errorText(error));
    });
  };
  if (native) container.addEventListener("paste", onPaste, true);
  const onFocus = (): void => {
    options.onFocused?.();
    // A focus our own code raised (autofocus on open, the pane's focus button) is not the user's.
    if (native) { if (performance.now() - programmaticAt > 80) lease?.(true); return; }
    if (act) controller?.focus(true);
  };
  const onBlur = (): void => { if (native) lease?.(false); else if (act) controller?.focus(false); };
  textarea?.addEventListener("focus", onFocus);
  textarea?.addEventListener("blur", onBlur);

  let rafId = 0;
  // Watch the pane (the container's parent): xterm's own scrollbar shifts the container by a few
  // pixels when the view scrolls back, and a re-fit for that would resize the grid under the user.
  const pane = container.parentElement ?? container;
  const observer = new ResizeObserver(() => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      fitGrid();
    });
  });
  observer.observe(native ? container : pane);
  // xterm draws its rows a frame after a fit changed their size, and the pin worked out at the fit was worked out on
  // the old rows (measured on a real pane 2026-12-19: the box came to rest 195 px under the pane's last line and
  // stayed there — a pane that does not redraw sends no frame to mend it). Once the grid has its new size, a box on
  // its pin goes on it; one the user moved is left alone.
  const gridObserver = new ResizeObserver(() => { if (pinned) toPin(); });
  const screen = container.querySelector(".xterm-screen");
  if (native && screen) gridObserver.observe(screen);

  return {
    find,
    setDirect(on) {
      direct = on;
      syncScope();
    },
    focus: () => { if (act) focusTerm(); },
    applyReading() {
      // The mirror takes the blink preference; on the live grid a blinking cursor means "you may type",
      // so it follows the scope and only then the preference.
      applyReading(term, { cursor: true, blink: act });
      // xterm re-measures its cells on a font change; the fit must follow so the grid stays in the viewport.
      fitGrid();
    },
    setFontSize(size) {
      readingSize = size;
      // A18: only the drawing changes here. `act` decides whether a resize may go back (never under read).
      if (native) { fitGrid(); return; } // the observed pane's own steps start from the new reading size
      if (term.options.fontSize === size) return;
      term.options.fontSize = size;
      refit();
    },
    // An observed pane is drawn below the reading size; the pinch starts from the size the settings ask for.
    fontSize: () => (native ? readingSize : term.options.fontSize ?? readFontSize()),
    setViewportRows(rows) {
      paneRows = rows;
      if (!native) return;
      pinned = true; // the pane's last row is in view when its row count changes
      fitGrid();
    },
    pinBottom,
    boxPinned: native ? () => onPin() : undefined,
    element: () => term.element ?? container,
    getSelection: () => term.getSelection(),
    dispose() {
      active = false;
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      clearTimeout(resizeTimer);
      clearTimeout(rowsTimer);
      unsubscribe();
      observer.disconnect();
      gridObserver.disconnect();
      box.removeEventListener("scroll", onBoxScroll);
      if (term.element) term.element.style.paddingBottom = "";
      untap();
      undrag();
      piLink?.dispose();
      container.removeEventListener("wheel", onWheel, true);
      container.removeEventListener("keydown", onPageKey, true);
      container.removeEventListener("paste", onPaste, true);
      osc.dispose();
      stopCopy();
      unfollowTheme();
      unfollowWheel();
      unguard();
      unwatch();
      textarea?.removeEventListener("focus", onFocus);
      textarea?.removeEventListener("blur", onBlur);
      container.removeEventListener("pointerdown", gesture, true);
      container.removeEventListener("keydown", onGestureKey, true);
      container.removeEventListener("compositionstart", gesture, true);
      window.removeEventListener("blur", release);
      window.removeEventListener("focus", onWindowFocus);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisible);
      data.dispose();
      selection.dispose();
      resize.dispose();
      controller?.close();
      term.dispose();
    },
  };
}
