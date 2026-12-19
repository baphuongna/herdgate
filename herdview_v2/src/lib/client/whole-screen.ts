/*
 * WholeScreen: what keeps a Herdr pane's xterm whole across a change of grid, and alive through a frame xterm cannot
 * parse.
 *
 * Measured on xterm 6.0.0, 2026-12-19, on a frame of Herdr's (forty rows, each as wide as the grid — Herdr writes a
 * whole row, spaces included):
 *
 *  - a narrower grid reflows: Herdr's full-width rows wrap, and with no scrollback room (0) the wrapped lines push a
 *    row out of the screen for good. Any column shrink, even 193 → 192, left thirty-nine rows visible in a forty-row
 *    terminal; a lease's shrink (193×40 → 104×9) left eight rows in nine, the pane's release grew the buffer to
 *    thirty-nine lines of forty, and Herdr's next full frame — addressing the fortieth row — threw. xterm offers no
 *    switch for it: the normal buffer is flagged "may scroll back" when it is built, whatever `scrollback` says, and
 *    the `reflow` option is not read.
 *  - xterm's write loop parses without a guard: that exception was an uncaught page error, and the loop never ran
 *    again — every later write sat unparsed and its callback was never called. The pane was dark for good.
 *
 * The proven copies of both laws are test/ui/whole-screen-firefox.mjs.
 *
 * Spec 2026-12-18-herdview-v2-observed-pane 01.
 */

/** What `resizeWithRoom` needs of a terminal: the public side of xterm's. */
export interface ResizableTerminal {
  readonly cols: number;
  readonly rows: number;
  readonly options: { scrollback?: number | undefined };
  resize(cols: number, rows: number): void;
}

/**
 * Changes a Herdr pane's grid with room for xterm's reflow, then takes the room away. Given room, the reflow of a
 * narrower grid wraps Herdr's rows into lines above the screen instead of out of it, and xterm's own trim — the one it
 * does whenever a scrollback shrinks — cuts from the top: every row stays on screen, showing the bottom of the pane's
 * old content, its lines are xterm's own width, and Herdr's frame for the new grid replaces them. A terminal that
 * already has the room (a mirror's scrollback) is resized as before. The same grid is left alone, as the fit addon
 * does.
 */
export function resizeWithRoom(term: ResizableTerminal, cols: number, rows: number): void {
  if (cols === term.cols && rows === term.rows) return;
  const had = term.options.scrollback;
  // A full-width row wraps into as many lines as the old width holds of the new one; the lines after the first are the
  // room. (`cols` is the fit addon's, a column at least.)
  const room = term.rows * (Math.ceil(term.cols / cols) - 1);
  const widened = (had ?? 0) < room;
  if (widened) term.options.scrollback = room;
  term.resize(cols, rows);
  if (widened) term.options.scrollback = had; // as it was, whatever xterm makes of a scrollback unsaid
}

/** xterm's write queue, by the field its loop calls for each write (a private field; the terminal is opened with the proposed API). */
export interface ParseQueue {
  _action: (data: string | Uint8Array, promiseResult?: boolean) => unknown;
}

/**
 * xterm's loop calls the queue's action for each write and, when it returns, the write's callback. Under this guard
 * a frame xterm cannot parse is lost and reported, the callback still runs, and the frames after it still parse.
 * A result passes through unchanged (an async handler's promise is the loop's to await).
 */
export function guardQueue(queue: ParseQueue, onThrow: (error: unknown) => void): void {
  const parse = queue._action;
  queue._action = (data, promiseResult) => {
    try {
      return parse(data, promiseResult);
    } catch (error) {
      onThrow(error);
      return undefined;
    }
  };
}

/**
 * `guardQueue` on a terminal of xterm's, reached the one way it can be: the proposed API's `_core`. The path is
 * xterm 6.0.0's (`_core._writeBuffer`), proven on the shipped build by test/ui/whole-screen-firefox.mjs — a build that
 * moves it fails there, not here in silence.
 */
export function guardTerminal(term: unknown, onThrow: (error: unknown) => void): void {
  const queue = (term as { _core?: { _writeBuffer?: ParseQueue } })._core?._writeBuffer;
  if (queue) guardQueue(queue, onThrow);
}

/** How often a pane may ask Herdr for its screen again. */
export const REPINT_WINDOW_MS = 10_000;
export const REPINT_MAX = 3;

/**
 * What a pane does with a frame it could not draw: counts it, and asks for the screen again — at most `max` asks in
 * any `windowMs`, so a frame that keeps failing cannot storm Herdr with full frames.
 */
export function frameLoss(
  actions: { count: () => void; repaint: () => void },
  limits: { windowMs?: number; max?: number; now?: () => number } = {},
): () => void {
  const windowMs = limits.windowMs ?? REPINT_WINDOW_MS;
  const max = limits.max ?? REPINT_MAX;
  const now = limits.now ?? Date.now;
  let asks = 0;
  let windowStart = -1;
  return () => {
    actions.count();
    const at = now();
    if (windowStart < 0 || at - windowStart >= windowMs) { windowStart = at; asks = 0; }
    if (asks >= max) return;
    asks++;
    actions.repaint();
  };
}
