/*
 * An observed Herdr pane's own grid (spec 2026-12-18-herdview-v2-observed-pane, ticket 01).
 *
 * Herdr draws an observer's frame at the size that was asked for — the top-left part of the pane's real screen — and
 * a frame never says how big that screen is. So an unfocused pane is asked for its own rows (Herdr's
 * `scroll.viewport_rows`; the snapshot carries them), its font steps down until they fit the box, and below the
 * screen's floor the pane's box scrolls, pinned to the pane's last row that shows something. Pure decisions only;
 * `attach.ts` `mountXterm` applies them.
 */

/** A pane is never drawn with fewer rows than the attach's own floor (`session.attach` clamps at 5). */
export const OBSERVED_ROWS_MIN = 5;
/** A reported count above this is not a screen anyone has; the box's own grid is used instead. */
export const OBSERVED_ROWS_MAX = 500;

/**
 * The rows an observed pane is drawn with, or `null` when Herdr's report is not a usable count (then the box's
 * grid, as before). Herdr pads a screen smaller than the ask with blank rows, so a count is never too small to ask.
 */
export function observedPaneRows(reported: number | undefined): number | null {
  return typeof reported === "number" && Number.isInteger(reported) && reported >= OBSERVED_ROWS_MIN && reported <= OBSERVED_ROWS_MAX
    ? reported
    : null;
}

/** The next size down on the half-pixel grid (the pinch's grid), never below `floor`. */
export function stepDown(size: number, floor: number): number {
  return Math.max(floor, Math.ceil(size * 2 - 1) / 2);
}

/**
 * The largest size on the half-pixel grid, from `reading` down to `floor`, whose grid (`rowsAt` — the real fit at
 * that size) has at least `rows` rows. `fits` is false when even the floor's grid has fewer: the box then scrolls.
 * The last `rowsAt` call is the chosen size, so the caller's terminal is left there.
 */
export function observedFont(reading: number, floor: number, rows: number, rowsAt: (size: number) => number): { size: number; fits: boolean } {
  let size = Math.max(floor, reading);
  let fitted = rowsAt(size);
  while (fitted < rows && size > floor) {
    size = stepDown(size, floor);
    fitted = rowsAt(size);
  }
  return { size, fits: fitted >= rows };
}

/** A gap of one pixel or less is the bottom (a scrolled box rests a fraction off its end on some zoom levels). */
const AT_EDGE = 1;

/**
 * Where a scroll step over an observed pane goes. Its own box while the box can still scroll that way, with no
 * lease; past the box's end the step is Herdr's (its scrollback), which leases the pane as before.
 */
export function wheelTarget(steps: number, scrollTop: number, scrollHeight: number, clientHeight: number): "box" | "herdr" {
  // A box with a pixel of range or less is Herdr's too, by the two tests below: neither holds for it. (It had a
  // line of its own once; a mutant of that line survived every test on 2026-12-19 — the lines after gave the same
  // answer — so the line is gone and observe-grid.test.ts keeps the case.)
  if (steps > 0 && scrollTop + clientHeight < scrollHeight - AT_EDGE) return "box";
  if (steps < 0 && scrollTop > AT_EDGE) return "box";
  return "herdr";
}

/**
 * Where a box the user scrolled rests after the box or the grid changed size (a resize, a font step, a row count):
 * its place from the top of the grid stays — the rows being read stay put, whatever changes the box under them.
 * (Measured 2026-12-19: a page made 100 px shorter moved a box that kept its distance from the end by those 100 px,
 * off the rows it was reading; a keyboard opening on a phone does the same.) As far as the box's new range allows;
 * a box at its end stays at its end.
 */
export function keptScrollTop(topBefore: number, atEnd: boolean, scrollHeight: number, clientHeight: number): number {
  const max = Math.max(0, scrollHeight - clientHeight);
  if (atEnd) return max;
  return Math.min(Math.max(0, topBefore), max);
}

/**
 * Where a pinned box rests (its scrollTop). The end while the pane's last row shows something; when the rows under
 * the last one that does are blank — a pane that printed twelve lines of its seventy-five, or a wide pane whose
 * bottom was drawn outside the columns on screen — that row's end, so the box never opens on blank rows. `lastRow`
 * is the index of the grid's last row with something in it (−1 for none), `cellHeight` one row in px.
 */
export function pinTarget(lastRow: number, rows: number, cellHeight: number, scrollHeight: number, clientHeight: number): number {
  const end = Math.max(0, scrollHeight - clientHeight);
  const blank = lastRow < 0 ? rows : rows - 1 - lastRow;
  return blank <= 0 || cellHeight <= 0 ? end : Math.max(0, end - blank * cellHeight);
}

/** Whether a box that scrolled rests on its pin (a fraction of a pixel off on some zoom levels is still on it). */
export function isPinned(scrollTop: number, target: number): boolean {
  return Math.abs(scrollTop - target) <= AT_EDGE;
}

/**
 * Whether a box that is not at its pin was put where it is by the browser cutting its room away (the page grew): it
 * sits at the box's end while its pin lies beyond that end — nobody can wheel a box past its pin to an end above it.
 * The browser clamps the box at once and its scroll event is a frame away; a frame or a re-fit that comes in between
 * must not read the clamp as a scroll the user made.
 */
export function browserCutTheRoom(pinned: boolean, scrollTop: number, pinSet: number, end: number): boolean {
  return pinned && isPinned(scrollTop, end) && end < pinSet - 1;
}
