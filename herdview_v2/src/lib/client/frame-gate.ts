/**
 * Spec 2026-12-18-herdview-v2-observed-pane 01: a Herdr pane's frames around a change of grid.
 *
 * A frame is drawn for one grid (the one asked of Herdr when its session rendered it). xterm parses a write in a
 * later task (its WriteBuffer), and parsed at a terminal with fewer rows a frame addresses rows the buffer no
 * longer has: measured 2026-12-19 on the real bridge, a forty-row frame parsed at thirty rows threw in xterm's
 * InputHandler (`isWrapped` of a line beyond the rows) and the pane went dark. Two windows, two rules:
 *
 *  - in flight: a frame that arrives after the terminal moved to another grid is dropped, never parsed. The
 *    adapter tags every chunk with the grid its bytes were drawn for (`attach.data`, `grid`); a chunk without a
 *    tag was not drawn for a grid and always may be parsed.
 *  - queued: a frame already written but not parsed yet — a change of grid waits for the queue to drain, and runs
 *    from the parse of the last queued frame (nothing the change asks for goes out before it ran).
 */
export class FrameGate {
  readonly #queued = new Set<number>();
  #after: (() => void) | undefined;

  /** Whether a frame drawn for `grid` may be parsed by a terminal of `cols`×`rows` as it is now. */
  static fits(grid: readonly [number, number] | undefined, cols: number, rows: number): boolean {
    return grid === undefined || (grid[0] === cols && grid[1] === rows);
  }

  /** Frames handed to the terminal and not parsed yet. */
  get size(): number {
    return this.#queued.size;
  }

  written(seq: number): void {
    this.#queued.add(seq);
  }

  /**
   * The frame `seq` was parsed. Returns the grid change that waited for the queue when this frame was the last
   * one in it, else nothing.
   */
  parsed(seq: number): (() => void) | undefined {
    this.#queued.delete(seq);
    if (this.#queued.size > 0 || this.#after === undefined) return undefined;
    const run = this.#after;
    this.#after = undefined;
    return run;
  }

  /**
   * A change of grid is due. With frames not parsed yet it waits: `run` is handed to the parse that drains the
   * queue (the latest change due wins). Returns whether it waits.
   */
  waits(run: () => void): boolean {
    if (this.#queued.size === 0) return false;
    this.#after = run;
    return true;
  }

  /** The change waiting for the queue is not wanted anymore (a later one ran, or the state moved on). */
  cancel(): void {
    this.#after = undefined;
  }
}
