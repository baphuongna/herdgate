/*
 * O12: local echo for the TUI mirror — a prediction, never a fact.
 *
 * Herdr 0.9.5 has no marker saying "this frame has processed my key": `pane.read.revision` is
 * always 0 and no `pane.*` push fires for an ordinary key (O12-1 §1). So the only anchor is the
 * frame drawn *before* the key plus where its cursor sits, which is what mosh does: predict only
 * once the server has echoed three keys in a row at the predicted spot, stop on the first frame
 * that does not carry the prediction, and stop entirely on a pane that stops echoing (a password
 * prompt reads exactly like a pane whose frames stopped arriving).
 *
 * Frames are Herdr's `pane.read` ANSI repaints. Measured (probe27): for an ordinary shell screen
 * they are plain rows joined by `\r\n` with **no** cursor escape at all, so the cursor is the end
 * of the last row; a screen that draws itself does carry `CSI H` and, when it hides the cursor,
 * `CSI ?25l`. A frame that says neither and has no text on its last row cannot place a character,
 * and then nothing is predicted — the whole feature fails closed.
 *
 * Pure: state and decisions only. `attach.ts` draws the ghost cells; `TuiTerminalView` feeds frames
 * in and clears the ghost on every real frame. No DOM, no React, no xterm here so it is testable.
 */
import type { InputItem } from "./keys.ts";

/** The preference that turns the whole thing on; off until the owner reads the numbers (O12-1 §5). */
export const LOCAL_ECHO_PREF = "s2.localEcho";
/** Keys the server must have echoed at the predicted position before a prediction is made. */
export const LEARN_KEYSTONES = 3;
/** How many characters one typing run may put on screen as ghost. */
export const GHOST_CAP = 8;
/**
 * Settled sends in a row that a frame answered with no change, before the pane is called a
 * non-echoing program (O12 §3.9: "khung không đổi sau ≥ 2 phím").
 *
 * A frame identical to the last one says nothing on its own: the poll can land while the key is
 * still in flight, and that is the normal case at 120 ms. Only a frame that arrived *after* the send
 * settled is evidence — the server had the bytes and still shows nothing. Two of those in a row is
 * a password prompt rather than a slow pane, and it bounds the exposure of a pane that goes silent
 * mid-run to two characters before prediction stops.
 */
export const SILENT_FRAMES = 2;

/** One predicted character: where it goes and what it is. */
export interface GhostCell {
  row: number;
  col: number;
  char: string;
}

/** Why no prediction was made; the tests assert on the reason. */
export type SkipReason =
  | "off"
  | "disabled"
  | "hidden"
  | "not-text"
  | "multi"
  | "unprintable"
  | "wide"
  | "no-cursor"
  | "cursor-hidden"
  | "last-column"
  | "learning"
  | "capped";

export interface PredictResult {
  ghost: GhostCell[] | null;
  reason: SkipReason | null;
}

/** How a real frame settled what was on screen. */
export type Settle = "correct" | "wrong" | "none";

export interface FrameOutcome {
  settled: Settle;
  /** What is still owed a frame — the tail of the run the frame did not carry. */
  ghost: readonly GhostCell[];
}

export interface LocalEchoOptions {
  /** The pref, read at call time so flipping it in Settings lands on an already open pane. */
  enabled(): boolean;
  /** The page is visible; nobody needs a ghost they cannot see. */
  visible(): boolean;
  /** The pane's grid width in cells: a character in the last column wraps, and the ghost would not. */
  columns(): number;
}

/** A cursor as the frame reports it: where the next character lands. */
export interface Cursor {
  row: number;
  col: number;
}

const ESCAPES = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[()][0-9A-Za-z]|\x1b[=>78]/g;
const PLAIN_ESCAPES = new RegExp(ESCAPES.source, "g");
const CUP = /\x1b\[(\d+);(\d+)[Hf]/g;
const HIDE = /\x1b\[\?(?:25|12)l/g;
const SHOW = /\x1b\[\?(?:25|12)h/g;

/** Printable, single-cell: Latin-1 supplement and Vietnamese's Latin Extended Additional only. */
const PRINTABLE = /^[\u0020-\u007e\u00a0-\u024f\u1e00-\u1eff]$/;
/** East Asian wide/ambiguous blocks and Hangul: two cells, and vòng 2 does not measure widths. */
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;

const lastIndex = (frame: string, pattern: RegExp): number => {
  let at = -1;
  for (const match of frame.matchAll(pattern)) at = match.index ?? at;
  return at;
};

/** The frame's rows as plain text, escapes stripped. */
export function frameRows(frame: string): string[] {
  return frame.replace(new RegExp(ESCAPES.source, "g"), "").split("\r\n");
}

/**
 * Where the frame leaves the cursor, and whether the pane hides it.
 *
 * A screen that positions the cursor says so (`CSI H`): the last one in the frame wins. A plain
 * repaint says nothing and the cursor is the end of the last row. Nothing else is guessed — a frame
 * whose last row is empty has no reliable spot, and the caller gets `null`.
 */
export function locateCursor(frame: string): { cursor: Cursor | null; hidden: boolean } {
  const hidden = lastIndex(frame, HIDE) > lastIndex(frame, SHOW);
  let cursor: Cursor | null = null;
  for (const match of frame.matchAll(CUP)) {
    cursor = { row: Math.max(1, Number(match[1])) - 1, col: Math.max(1, Number(match[2])) - 1 };
  }
  if (cursor) return { cursor, hidden };
  const rows = frameRows(frame);
  // Drop the trailing empties a repaint ends with: the cursor sits after the last row that has text.
  let row = rows.length - 1;
  while (row >= 0 && rows[row] === "") row -= 1;
  if (row < 0) return { cursor: null, hidden };
  return { cursor: { row, col: [...rows[row]].length }, hidden };
}

/** Whether `item` may ever be predicted, and the single character it would draw. */
function printableOf(item: InputItem): { char: string | null; reason: SkipReason | null } {
  if (item.kind !== "text") return { char: null, reason: "not-text" };
  const chars = [...item.text];
  if (chars.length === 0) return { char: null, reason: "not-text" };
  if (chars.length > 1) return { char: null, reason: "multi" };
  const char = chars[0];
  // Width first: a wide character is printable but takes two cells, and "wide" is the reason worth
  // reporting (a CJK or Hangul pane is where a one-cell ghost goes wrong, not where keys are refused).
  if (WIDE.test(char)) return { char: null, reason: "wide" };
  if (!PRINTABLE.test(char)) return { char: null, reason: "unprintable" };
  return { char, reason: null };
}

/**
 * A prediction engine for one pane mount. `reset()` — a different pane, a lost connection, a send
 * that failed — returns it to "learn from scratch".
 *
 * Every printable key is *recorded* into the run the last changed frame has to catch up with; only
 * a run the server has proven it echoes (the first `LEARN_KEYSTONES` characters) is also *drawn*.
 * That ordering is what keeps a non-echoing program from ever putting a character on screen: the
 * learning run is invisible, and a program that does not echo never settles it.
 */
export function createLocalEcho(options: LocalEchoOptions) {
  /** Characters the server has echoed, back to back, at the position we predicted. */
  let learned = 0;
  /** Where the run's first character goes: the prefix the frame has to carry. */
  let anchor: Cursor | null = null;
  /** Characters typed since the last frame that changed, in order. */
  let run = "";
  /** The cells of `run` currently on screen, in the order typed. */
  let ghosts: GhostCell[] = [];
  /** The last frame's cursor. */
  let cursor: Cursor | null = null;
  /** Settled sends the following unchanged frame has answered, back to back. */
  let silent = 0;
  /**
   * Settled sends since the last frame arrived. A frame that follows one was read after the server
   * had the bytes, so a frame with no change in it is evidence the program did not echo them. A frame
   * that arrives mid-flight (this count still 0) says nothing — it was read too early to tell.
   */
  let settledSinceFrame = 0;
  /** A drawn prediction was wholly wrong: this pane is not a pane to guess on. */
  let disabled = false;
  let lastFrame: string | null = null;
  /** Whether the current run has been drawn (as opposed to only recorded for learning). */
  let drawn = false;
  /** Cumulative, for the measurement harness: every predicted cell and how a real frame settled it. */
  let drawnCount = 0;
  let correctCount = 0;
  let wrongCount = 0;

  /**
   * Drop the run; returns whether anything of it was on screen. `unconfirmed` counts the cells still
   * on screen as predictions the screen never carried — false when the frame did carry them.
   */
  const clear = (unconfirmed = true): boolean => {
    const wasDrawn = drawn;
    if (wasDrawn && unconfirmed) wrongCount += ghosts.length;
    anchor = null;
    run = "";
    ghosts = [];
    drawn = false;
    return wasDrawn;
  };

  /** Keep only the tail of the run, up to the cap, and re-derive the cells on screen. */
  const redraw = (): void => {
    if (!anchor) return;
    const typed = [...run];
    if (learned < LEARN_KEYSTONES || !typed.length) {
      ghosts = [];
      drawn = false;
      return;
    }
    const before = ghosts.length;
    ghosts = typed.map((char, index) => ({ row: anchor!.row, col: anchor!.col + index, char }));
    if (ghosts.length > before) drawnCount += ghosts.length - before;
    drawn = true;
  };

  /** Settle `run` against a frame that changed: keep the tail the frame did not carry yet. */
  const settle = (frame: string): Settle => {
    if (!anchor || !run) return "none";
    const line = frameRows(frame)[anchor.row] ?? "";
    const cells = [...line];
    const typed = [...run];
    let matched = 0;
    while (matched < typed.length && cells[anchor.col + matched] === typed[matched]) matched += 1;
    if (matched === 0) {
      const wasDrawn = clear();
      learned = 0;
      // A drawn prediction missing entirely means the screen disagrees by more than a character: a
      // program drawing its own screen, not a frame that lagged. Stop guessing on this pane.
      if (wasDrawn) disabled = true;
      return "wrong";
    }
    learned += matched;
    correctCount += matched;
    run = typed.slice(matched).join("");
    anchor = { row: anchor.row, col: anchor.col + matched };
    if (!run) {
      clear(false); // the frame carried all of it
      return "correct";
    }
    redraw();
    return "correct";
  };

  return {
    /** Forget everything: a different pane, a lost connection, a send that failed. */
    reset(): void {
      learned = 0;
      clear();
      silent = 0;
      settledSinceFrame = 0;
      disabled = false;
      cursor = null;
      lastFrame = null;
    },

    /** The ghost characters on screen right now. */
    ghosts(): readonly GhostCell[] {
      return ghosts;
    },

    /** The RPC settled: from here a frame that shows nothing is evidence the program did not echo. */
    onSendSettled(): void {
      settledSinceFrame += 1;
    },

    /** Whether a prediction is possible at all for this pane. */
    active(): boolean {
      return !disabled;
    },

    /**
     * Counters and state for the measurement harness (O12 §5 of the brief): every cell a prediction
     * put on screen, and how the real frames settled it. The UI never reads this.
     */
    stats(): { drawn: number; correct: number; wrong: number; learned: number; run: number; ghosts: number; silent: number; settled: number; disabled: boolean } {
      return {
        drawn: drawnCount, correct: correctCount, wrong: wrongCount,
        learned, run: [...run].length, ghosts: ghosts.length, silent, settled: settledSinceFrame, disabled,
      };
    },

    /**
     * A real frame arrived. Settles what was drawn: the part it carried stays (a frame may lag the
     * typing), `ghost` is what is still owed, and `settled === "wrong"` means everything was
     * dropped — nothing drawn now is still owed.
     */
    onFrame(frame: string): FrameOutcome {
      const { cursor: next, hidden } = locateCursor(frame);
      cursor = hidden ? null : next;
      if (hidden) {
        // A screen we cannot place a character on: no ghost, no learning, nothing to anchor to.
        learned = 0;
        clear();
        lastFrame = frame;
        return { settled: "none", ghost: ghosts };
      }
      if (frame === lastFrame) {
        // Identical frame. Only a frame that follows a settled send is evidence (a poll that lands
        // mid-flight is not), and then only `SILENT_FRAMES` of them in a row.
        const evidence = settledSinceFrame > 0;
        settledSinceFrame = 0;
        lastFrame = frame;
        if (!run || !evidence) return { settled: "none", ghost: ghosts };
        silent += 1;
        if (silent < SILENT_FRAMES) return { settled: "none", ghost: ghosts };
        silent = 0;
        learned = 0;
        clear();
        return { settled: "wrong", ghost: ghosts };
      }
      silent = 0;
      lastFrame = frame;
      return { settled: settle(frame), ghost: ghosts };
    },

    /**
     * Record a key. Anything that is not one printable character — Enter, Tab, an arrow, a chord, a
     * paste, a two-character burst, an IME commit — records nothing and wipes the run: the cursor it
     * was anchored to no longer applies.
     */
    predict(item: InputItem): PredictResult {
      if (!options.enabled()) return { ghost: null, reason: "off" };
      if (disabled) return { ghost: null, reason: "disabled" };
      if (!options.visible()) {
        learned = 0;
        clear();
        return { ghost: null, reason: "hidden" };
      }
      const { char, reason } = printableOf(item);
      if (reason || char === null) {
        // Backspace is the one named key that keeps the learning: it never starts a program that
        // stops echoing, and the next frame re-tells the cursor. Everything else (Enter, Tab, an
        // arrow, a chord, a paste, an IME commit) can move the cursor somewhere unverifiable or open
        // a prompt that hides what it reads, so it ends the learning outright.
        const backspace = item.kind === "keys" && item.keys.length === 1 && item.keys[0] === "backspace";
        if (!backspace) learned = 0;
        clear();
        if (!backspace) {
          // The cursor the frame reported is stale until a frame confirms the new spot: predicting
          // against it would draw the next character somewhere the pane is not.
          cursor = null;
          return { ghost: null, reason: reason ?? "not-text" };
        }
        // A backspace erases one cell left of where the frame left the cursor. That is a one-cell
        // assumption the next frame settles like any other prediction — wrong, and it is wiped.
        cursor = cursor ? { row: cursor.row, col: Math.max(0, cursor.col - 1) } : null;
        return { ghost: null, reason: "not-text" };
      }
      if (!cursor) return { ghost: null, reason: "no-cursor" };
      if ([...run].length >= GHOST_CAP) return { ghost: null, reason: "capped" };
      // The last column would wrap the real pane onto the next row while the ghost stays put.
      const spot = anchor ? { row: anchor.row, col: anchor.col + [...run].length } : cursor;
      if (spot.col >= Math.max(1, options.columns()) - 1) return { ghost: null, reason: "last-column" };
      if (!anchor) anchor = cursor;
      run += char;
      const before = ghosts.length;
      redraw();
      const added = drawn ? ghosts.slice(before) : [];
      return added.length ? { ghost: added, reason: null } : { ghost: null, reason: "learning" };
    },
  };
}
