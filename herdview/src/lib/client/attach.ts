/*
 * A terminal's stream on xterm.js: the adapter's chunks are written in order and acked once xterm
 * has taken them (the adapter keeps the core's credit in step with the acks), the grid's size goes
 * back as `attach.resize`, what the user types goes as `attach.input` (under `act`).
 */

import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal as Xterm } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import type { Terminal } from "@/lib/model";
import { attachSearch, revealInViewports, type TerminalFinder } from "./find.ts";
import { decodeTerminalInput, type InputItem } from "./keys.ts";
import { WHEEL_SPEED_PREF, copyOnSelect, matchMediaTouch, storedRange } from "./input-mode.ts";
import { subscribePrefs } from "./prefs.ts";
import { offerOsc52, parseOsc52 } from "./osc52.ts";

/** The one clipboard write the pane uses: a refusal is reported, never retried. */
function writeClipboard(text: string): Promise<void> {
  return globalThis.navigator.clipboard.writeText(text);
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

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
 * panes own their own selection, so both call this with the terminal they draw in. Ctrl+C (⌘C on
 * macOS) copies the selection too — but only when there is one: with no selection the key is the
 * program's own interrupt, exactly as a real terminal sends it.
 */
function copyOnRelease(term: Xterm, isActive: () => boolean): () => void {
  const touch = matchMediaTouch();
  const released = (event: PointerEvent): void => {
    if (!copyOnSelect(touch)) return;
    // A touch drag selects in xterm; a mouse drag also selects, so only take the gesture the device wants.
    if (event.pointerType === "mouse" && touch) return;
    if (event.pointerType === "touch" && !touch) return;
    if (!isActive() || !term.hasSelection()) return;
    const text = term.getSelection();
    if (text) void writeClipboard(text).catch(() => undefined);
  };
  document.addEventListener("pointerup", released);
  term.attachCustomKeyEventHandler((event) => {
    if (event.type !== "keydown") return true;
    const copy = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "c";
    if (!copy || !isActive() || !term.hasSelection()) return true;
    const text = term.getSelection();
    if (text) void writeClipboard(text).catch(() => undefined);
    event.preventDefault();
    return false;
  });
  return () => document.removeEventListener("pointerup", released);
}
import { type AttachController, type Session } from "./session";

/** Herdgate's terminal colours (frontend/ovis/src/styles.css `--term-*` of the amber palette). */
const THEME = {
  background: "#151310",
  foreground: "#e4dccf",
  cursor: "#f0a830",
  cursorAccent: "#151310",
  selectionBackground: "#4a3d26",
  black: "#2d2924",
  red: "#ff7b70",
  green: "#93c36b",
  yellow: "#e8c55c",
  blue: "#6cb8d6",
  magenta: "#b49dd6",
  cyan: "#7dc7bd",
  white: "#e4dccf",
  brightBlack: "#6b6258",
  brightRed: "#ff958c",
  brightGreen: "#aad684",
  brightYellow: "#f0d378",
  brightBlue: "#88cae3",
  brightMagenta: "#c8b5e4",
  brightCyan: "#9ad8cf",
  brightWhite: "#f7f2e8",
};

/** Herdgate's terminal colours (frontend/ovis/src/styles.css `--term-*` of the amber palette). */
/** xterm measures cells with a canvas `ctx.font`, which cannot resolve `var()`: the stack is spelled out. */
const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
/** Rows are one font box tall (JetBrains Mono is ~1.32 em), like a real terminal. */
const BASE = { fontFamily: MONO, lineHeight: 1, theme: THEME };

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
  resize(cols: number, rows: number): void;
  setInteractive(on: boolean): void;
  getSelection(): string;
  focus(): void;
  dispose(): void;
  /** Find in the rows shown (A13); the page's scroll container is brought to each match. */
  find: TerminalFinder;
}

const MAX_FONT = 13;
const MIN_FONT = 7;
/**
 * Scale the font so the pane's whole `cols`×`rows` grid fits the container, like a mirror of the
 * real pane: measured from xterm's own screen (its real cell size), never more than 13 px, at
 * least 7 px (below that the container scrolls). Returns the size to use.
 */
function fittingFontSize(term: Xterm, container: HTMLElement): number {
  const screen = container.querySelector(".xterm-screen");
  const box = container.getBoundingClientRect();
  const current = term.options.fontSize ?? MAX_FONT;
  if (!screen || box.width <= 0 || box.height <= 0) return current;
  const { width, height } = screen.getBoundingClientRect();
  if (width <= 0 || height <= 0) return current;
  // Cells scale with the font; keep half a percent for rounding so nothing spills over.
  const next = Math.min(current * (box.width / width), current * (box.height / height)) * 0.995;
  return Math.max(MIN_FONT, Math.min(MAX_FONT, Math.floor(next * 10) / 10));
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
  onInputError?(message: string): void;
  onSelectionChange?(selected: boolean): void;
  onSelectionInvalidated?(): void;
  onFocus?(focused: boolean): void;
}): TuiTerminal {
  // allowProposedApi: search highlights use xterm's marker/decoration API (proposed, stable since 4.x).
  // A24: the wheel scrolls a mirror by the same per-device speed as the live stream.
  const term = new Xterm({ ...BASE, allowProposedApi: true, cols: options.cols, rows: options.rows, fontSize: MAX_FONT, scrollback: 10_000, cursorBlink: true, disableStdin: !options.interactive, ignoreBracketedPasteMode: true, scrollSensitivity: storedRange(WHEEL_SPEED_PREF, 3) });
  term.loadAddon(new WebLinksAddon());
  const unfollowWheel = followWheelSpeed(term);
  term.open(container);
  const fit = (): void => {
    const size = fittingFontSize(term, container);
    if (size !== (term.options.fontSize ?? MAX_FONT)) term.options.fontSize = size;
  };
  fit();
  let interactive = options.interactive;
  const data = term.onData((input) => {
    if (interactive) for (const item of decodeTerminalInput(input)) options.onData(item);
  });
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
  // a mouse keeps Ctrl+C and the copy button, which the desktop already has.
  const stopCopy = copyOnRelease(term, () => interactive);
  // B13: a program's OSC 52 goes through the gesture gate, never straight to the clipboard.
  const osc = term.parser.registerOscHandler(52, (data) => {
    const parsed = parseOsc52(data);
    if (parsed.kind === "set") offerOsc52(parsed.text, writeClipboard, (error) => options.onInputError?.(errorText(error)));
    return true;
  });
  const textarea = term.textarea;
  const unguard = guardCompositionEnter(container, textarea);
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
  const find = attachSearch(term, revealInViewports(term, container));
  return {
    find,
    write(ansi, onWritten) {
      // A find query owns the selection (its active match) and re-highlights by itself after the redraw.
      if (!find.hasQuery()) invalidateSelection();
      // The viewport tells the pane's real row count; a stale or unknown layout must not cut its bottom.
      const rows = ansi.split("\r\n").length;
      if (ansi && rows !== term.rows) {
        term.resize(term.cols, rows);
        fit();
      }
      // Erase and redraw in one write: the frame never shows a cleared screen in between.
      term.write(`\x1b[0m\x1b[H\x1b[2J\x1b[3J${ansi}`, () => {
        if (!find.hasQuery()) invalidateSelection();
        onWritten?.();
      });
    },
    resize(cols, rows) {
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
      osc.dispose();
      stopCopy();
      unfollowWheel();
      container.removeEventListener("paste", paste, true);
      unguard();
      textarea?.removeEventListener("focus", onFocus);
      textarea?.removeEventListener("blur", onBlur);
      data.dispose();
      selection.dispose();
      term.dispose();
    },
  };
}

/** The font and colours every Herdview terminal shares. */
export const TERMINAL_BASE = BASE;

/** Mounts the stream; `onEnd` hears why the stream ended. */
export function mountXterm(
  container: HTMLElement,
  session: Session,
  terminal: Terminal,
  onEnd: (reason: string) => void,
  options: { fontSize?: number; autoFocus?: boolean; interactive?: boolean; onReady?: () => void; onInputError?: (message: string | null) => void } = {},
): { dispose(): void; focus(): void; find: TerminalFinder; scrollToBottom(): void; setDirect(on: boolean): void; onScrollState(listener: (scrolledUp: boolean) => void): () => void } {
  // A24: the wheel scrolls by `scrollSensitivity` rows a notch; the policy is stored per device.
  const wheelSpeed = storedRange(WHEEL_SPEED_PREF, 3);
  // A16/A24: xterm sends the wheel to the program itself when it asked for mouse reporting, and
  // sends exactly one report per wheel event; Speed scrolls the viewport instead.
  const term = new Xterm({ ...BASE, allowProposedApi: true, scrollback: 10_000, fontSize: options.fontSize ?? 13, cursorBlink: false, disableStdin: true, scrollSensitivity: wheelSpeed });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.loadAddon(new WebLinksAddon());
  const unfollowWheel = followWheelSpeed(term);
  const find = attachSearch(term);
  term.open(container);
  try {
    fit.fit();
  } catch {
    /* container may have 0×0 dimensions before first layout */
  }

  let active = true;
  let ready = false;
  let act = false;
  // B21: `direct` typing is off when the device types on the input line; the pane stays readable.
  let direct = options.interactive !== false;
  let disposed = false;
  let controller: AttachController | undefined;
  // B13: the program's OSC 52 is gated by the composer's policy; the write itself is the same one
  // the toolbar's copy button uses, so a refused write is reported and never retried.
  const osc = term.parser.registerOscHandler(52, (data) => {
    const parsed = parseOsc52(data);
    if (parsed.kind === "set") offerOsc52(parsed.text, writeClipboard, (error) => options.onInputError?.(errorText(error)));
    return true;
  });
  // B11: the same gesture on the live pane, gated by the same device decision.
  const stopCopy = copyOnRelease(term, () => act);
  const textarea = term.textarea;
  const unguard = guardCompositionEnter(container, textarea);
  const syncScope = (): void => {
    const next = active && ready && direct && session.canAct;
    if (act === next) return;
    act = next;
    term.options.disableStdin = !act;
    term.options.cursorBlink = act;
    if (act) {
      // The viewport may have resized while writes were disabled.
      controller?.resize(term.cols, term.rows);
      if (textarea && textarea.ownerDocument.activeElement === textarea) controller?.focus(true);
    }
  };
  controller = session.attach(
    terminal,
    {
      onReady: () => queueMicrotask(() => {
        if (!active) return;
        ready = true;
        syncScope();
        if (act && (options.autoFocus ?? true) && !document.querySelector("dialog[open]") &&
          (!document.activeElement || document.activeElement === document.body || container.contains(document.activeElement))) term.focus();
        options.onReady?.();
      }),
      // Pass bytes directly: xterm keeps its UTF-8 decoder across chunk boundaries.
      onChunk: (seq, bytes) => {
        if (active) term.write(bytes, () => { if (active) controller?.ack(seq); });
      },
      onEnd: (reason) => {
        if (!active) return;
        active = false;
        syncScope();
        onEnd(reason);
      },
    },
    { cols: term.cols, rows: term.rows },
  );
  const unsubscribe = session.listen(syncScope);
  const data = term.onData((text) => {
    if (!act) return;
    const sent = controller?.input(text);
    options.onInputError?.(sent ? null : "Input was not sent. Check the connection or paste less than 64 KiB at a time.");
  });
  const resize = term.onResize(({ cols, rows }) => { if (act) controller?.resize(cols, rows); });
  const onFocus = (): void => { if (act) controller?.focus(true); };
  const onBlur = (): void => { if (act) controller?.focus(false); };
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
      try {
        fit.fit();
      } catch {
        /* ignore transient layout states */
      }
    });
  });
  observer.observe(pane);

  return {
    find,
    setDirect(on) {
      direct = on;
      syncScope();
    },
    focus: () => { if (act) term.focus(); },
    scrollToBottom() {
      // xterm sets the row position at once but maps its scrollable element's position back to rows only
      // after the DOM round trip, and from a position near the top that can land two rows short: look
      // again on a timer and repeat until the last line shows (never after the pane is gone).
      let attempts = 0;
      const attempt = (): void => {
        if (disposed) return;
        term.scrollToBottom();
        if (++attempts < 6) setTimeout(() => { if (term.buffer.active.viewportY < term.buffer.active.baseY) attempt(); }, 80);
      };
      attempt();
    },
    onScrollState(listener) {
      // xterm's own viewport: scrolled back whenever the top of the viewport is above the last line.
      // Wheel, scrollbar and the scrollable element's own round trips update ydisp without firing
      // onScroll (xterm 6 suppresses it), so the element's scroll event is watched as well.
      const report = (): void => listener(term.buffer.active.viewportY < term.buffer.active.baseY);
      const scroll = term.onScroll(report);
      const resize = term.onResize(report);
      const scroller = container.querySelector(".xterm-scrollable-element");
      scroller?.addEventListener("scroll", report, { passive: true });
      report();
      return () => { scroll.dispose(); resize.dispose(); scroller?.removeEventListener("scroll", report); };
    },
    dispose() {
      active = false;
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      unsubscribe();
      observer.disconnect();
      osc.dispose();
      stopCopy();
      unfollowWheel();
      unguard();
      textarea?.removeEventListener("focus", onFocus);
      textarea?.removeEventListener("blur", onBlur);
      data.dispose();
      resize.dispose();
      controller?.close();
      term.dispose();
    },
  };
}
