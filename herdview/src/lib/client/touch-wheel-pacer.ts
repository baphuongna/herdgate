/*
 * A17: touch scrolling for a live terminal. A phone's finger drag is not a wheel event, and xterm has
 * no touch scrolling, so a drag becomes scroll steps. A finger reports far more often than a screen
 * frame, and one step per report made a long flick lurch: steps are queued and at most
 * `REPORTS_PER_FRAME` leaves per animation frame, in order, so the buffer follows the finger at a
 * steady pace. The module is pure (a frame clock is passed in) so the pacing is unit-tested in Node.
 *
 * `s3.wheelSpeed` (a later slice's preference) scales the number of steps a drag produces; with no
 * such preference the speed is 1× and a drag moves exactly as many lines as it crossed.
 */

import { getPref } from "./prefs.ts";

/** Reports per animation frame: one keeps the pace steady without queueing behind the renderer. */
export const REPORTS_PER_FRAME = 1;
/** A queue longer than this drops its oldest steps rather than scrolling long after the finger stopped. */
export const QUEUE_LIMIT = 64;
/** The speed preference a later slice owns (`s3.wheelSpeed`); absent means 1×. */
export const SPEED_KEY = "s3.wheelSpeed";

export interface FrameClock {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

export interface TouchWheelPacer {
  /** Queue `steps` lines back (negative) or forward (positive). */
  push(steps: number): void;
  /** Drop everything still queued (a new gesture, a pinch, the pane going away). */
  cancel(): void;
  dispose(): void;
  /** Steps waiting for a frame. */
  readonly pending: number;
  /** The most steps that ever waited at once (a diagnostic, like the attach perf harness). */
  readonly peak: number;
  /** Steps dropped because the queue was full. */
  readonly dropped: number;
}

const browserFrames: FrameClock = {
  request: (callback) => requestAnimationFrame(() => callback()),
  cancel: (handle) => cancelAnimationFrame(handle),
};

/** Pixels of a drag as whole lines: one line per `lineHeight` pixels, `speed` times over. */
export function dragSteps(pixels: number, lineHeight: number, speed: number): number {
  if (!(lineHeight > 0) || !Number.isFinite(pixels) || !Number.isFinite(speed) || speed <= 0) return 0;
  return Math.trunc(pixels / lineHeight * speed);
}

/** The stored `s3.wheelSpeed`, or 1 when the preference is absent or not a usable number. */
export function wheelSpeed(): number {
  const value = getPref<number>(SPEED_KEY, 1);
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 1;
}

/**
 * The pacer: `emit` is called from a frame callback, never straight from the input handler, so every
 * step lands in a frame of its own and a burst of reports cannot make one frame scroll a screenful.
 */
export function createTouchWheelPacer(emit: (steps: number) => void, frames: FrameClock = browserFrames): TouchWheelPacer {
  let queued = 0;
  let frame: number | null = null;
  let peak = 0;
  let dropped = 0;
  let disposed = false;

  const onFrame = (): void => {
    frame = null;
    if (queued === 0) return;
    const step = Math.sign(queued) * Math.min(REPORTS_PER_FRAME, Math.abs(queued));
    queued -= step;
    emit(step);
    if (!disposed && queued !== 0) frame = frames.request(onFrame);
  };

  return {
    push(steps) {
      if (disposed || !Number.isFinite(steps) || steps === 0) return;
      const whole = Math.trunc(steps);
      if (whole === 0) return;
      // A reversal mid-gesture starts from the new direction rather than paying off the old one.
      if (queued !== 0 && Math.sign(queued) !== Math.sign(whole)) queued = 0;
      const next = queued + whole;
      const overflow = Math.abs(next) - QUEUE_LIMIT;
      if (overflow > 0) dropped += overflow;
      queued = Math.abs(next) > QUEUE_LIMIT ? Math.sign(next) * QUEUE_LIMIT : next;
      peak = Math.max(peak, Math.abs(queued));
      if (frame === null) frame = frames.request(onFrame);
    },
    cancel() {
      queued = 0;
      if (frame !== null) frames.cancel(frame);
      frame = null;
    },
    dispose() {
      disposed = true;
      queued = 0;
      if (frame !== null) frames.cancel(frame);
      frame = null;
    },
    get pending() { return Math.abs(queued); },
    get peak() { return peak; },
    get dropped() { return dropped; },
  };
}
