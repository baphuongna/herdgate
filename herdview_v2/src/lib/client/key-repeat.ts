/*
 * Holding a key bar key repeats what a held hardware key does: a short delay, then a steady rate,
 * and a drag off the key stops it. Escape, Tab, Enter and chords stay single — a repeated Escape or
 * Ctrl+C acts many times on what one press meant. The clock is injected so the timing is testable.
 * (Pattern from frontend/ovis/src/lib/keyRepeat.ts, read-only.)
 */

export const KEY_REPEAT_DELAY_MS = 400;
export const KEY_REPEAT_INTERVAL_MS = 50;
export const KEY_REPEAT_MOVE_SLOP_PX = 10;

/** Keys that move or edit: a held key repeats these, as a held arrow or Backspace does. */
const REPEATABLE_KEYS: ReadonlySet<string> = new Set([
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Backspace", "Delete", "Home", "End", "PageUp", "PageDown",
]);

export function isRepeatableKey(key: string): boolean {
  return REPEATABLE_KEYS.has(key);
}

export interface KeyRepeatClock {
  setTimeout: (callback: () => void, delay: number) => unknown;
  clearTimeout: (timer: unknown) => void;
}

export interface KeyRepeat {
  press: (x: number, y: number) => void;
  /** True when the pointer moved far enough that the press became a drag (and stopped repeating). */
  move: (x: number, y: number) => boolean;
  /** True when this release ended a run of repeats, so the click that follows must not send again. */
  release: () => boolean;
  cancel: () => boolean;
  /** True when the click that follows should send its single press. */
  takeClick: () => boolean;
}

const defaultClock: KeyRepeatClock = {
  setTimeout: (callback, delay) => globalThis.setTimeout(callback, delay),
  clearTimeout: (timer) => globalThis.clearTimeout(timer as number),
};

export function createKeyRepeat(send: () => void, clock: KeyRepeatClock = defaultClock): KeyRepeat {
  let timer: unknown = null;
  let generation = 0;
  let active = false;
  let repeating = false;
  let suppressClick = false;
  let startX = 0;
  let startY = 0;

  const stop = (): void => {
    generation++;
    active = false;
    repeating = false;
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
  };

  return {
    press(x, y) {
      stop();
      suppressClick = false;
      active = true;
      startX = x;
      startY = y;
      const pressed = generation;
      const repeat = (): void => {
        if (!active || generation !== pressed) return;
        timer = null;
        repeating = true;
        send();
        if (active && generation === pressed) timer = clock.setTimeout(repeat, KEY_REPEAT_INTERVAL_MS);
      };
      timer = clock.setTimeout(repeat, KEY_REPEAT_DELAY_MS);
    },
    move(x, y) {
      if (!active || repeating) return false;
      const dx = x - startX;
      const dy = y - startY;
      if (dx * dx + dy * dy <= KEY_REPEAT_MOVE_SLOP_PX * KEY_REPEAT_MOVE_SLOP_PX) return false;
      stop();
      return true;
    },
    release() {
      const repeated = repeating;
      if (repeated) suppressClick = true;
      stop();
      return repeated;
    },
    cancel() {
      const repeated = repeating;
      stop();
      suppressClick = false;
      return repeated;
    },
    takeClick() {
      const allowed = !suppressClick;
      suppressClick = false;
      return allowed;
    },
  };
}
