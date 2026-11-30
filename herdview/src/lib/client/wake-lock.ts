/*
 * B19: the screen wakes for a terminal, and sleeps again when the page is hidden. `navigator.wakeLock`
 * exists on Chromium and Safari 16.4+; Firefox does not ship it, so the caller hides the switch
 * rather than showing a control that could never work. A refused request (battery saver, policy)
 * is silent: the terminal works exactly the same without it.
 */

export type WakeLockLike = { request(type: "screen"): Promise<WakeLockSentinelLike> };
export type WakeLockSentinelLike = { release(): Promise<void> };

/**
 * Whether this browser has the API at all. This is only half the answer: a browser may ship
 * `navigator.wakeLock` and still refuse every request (Firefox 152 does, headless or not), so the
 * switch is offered on what `probeWakeLock()` actually got, not on this.
 */
export function wakeLockSupported(): boolean {
  return globalThis.isSecureContext === true && typeof globalThis.navigator?.wakeLock?.request === "function";
}

/**
 * Ask the browser once, for real: request a screen lock and release it at once. Firefox exposes
 * `navigator.wakeLock` but rejects here, and a switch that could never work is worse than none.
 */
export function probeWakeLock(
  wakeLock: WakeLockLike | undefined = globalThis.navigator?.wakeLock,
  secure: boolean = globalThis.isSecureContext === true,
): Promise<boolean> {
  if (!secure || typeof wakeLock?.request !== "function") return Promise.resolve(false);
  return wakeLock.request("screen").then((sentinel) => {
    // The probe's own lock is let go at once; the composer takes a real one when it wants it.
    void sentinel.release().catch(() => undefined);
    return true;
  }).catch(() => false);
}

/**
 * Takes a screen lock only when something asked for it, and gives it back when that stops:
 * `isWanted` is re-read on every `wantedChange` (the composer re-arms it when the pane is touched
 * and drops it when the pane has been idle), and on every visibility change (a hidden page has no
 * lock anyway). A refused request is silent. Returns a disposer that releases whatever is held.
 */
export function holdWakeLock(
  onVisibleChange: (listener: () => void) => () => void,
  isWanted: () => boolean,
  wakeLock: WakeLockLike | undefined = globalThis.navigator?.wakeLock,
  onWantedChange: (listener: () => void) => () => void = () => () => undefined,
): () => void {
  if (!wakeLock) return () => undefined;
  let released = false;
  let sentinel: WakeLockSentinelLike | null = null;
  const drop = (): void => {
    const held = sentinel;
    sentinel = null;
    if (held) void held.release().catch(() => undefined);
  };
  const take = (): void => {
    if (released || sentinel || !isWanted()) return;
    // A request may settle after the page hid or the pane stopped wanting it: release that late lock too.
    void wakeLock.request("screen").then((lock) => {
      if (released || !isWanted()) void lock.release().catch(() => undefined);
      else sentinel = lock;
    }).catch(() => undefined);
  };
  const sync = (): void => { if (isWanted()) take(); else drop(); };
  const offVisible = onVisibleChange(sync);
  const offWanted = onWantedChange(sync);
  sync();
  return () => {
    released = true;
    offVisible();
    offWanted();
    drop();
  };
}

/**
 * B19: a lock is worth taking when the user touched a terminal recently — a page left open on a
 * desk should not keep a phone's screen on for ever. `noteInteraction()` marks "now"; the wanted
 * window is a pure function so the rule is testable.
 */
export const WAKE_LOCK_IDLE_MS = 5 * 60_000;

export function wakeWanted(lastInteraction: number, now: number, enabled: boolean): boolean {
  return enabled && lastInteraction > 0 && now - lastInteraction < WAKE_LOCK_IDLE_MS;
}

/** A tiny "the pane was just used" clock with a re-check timer so an idle page drops its lock. */
export function interactionClock(now: () => number = Date.now) {
  let last = 0;
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const notify = (): void => { for (const listener of listeners) listener(); };
  return {
    note(): void {
      last = now();
      notify();
      if (timer !== null) clearTimeout(timer);
      // The re-check only exists so an idle page can let go of the lock; it must never be the reason
      // a process stays alive (a test runner, or a background tab's teardown).
      timer = setTimeout(() => { timer = null; notify(); }, WAKE_LOCK_IDLE_MS);
      (timer as { unref?: () => void }).unref?.();
    },
    last: (): number => last,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
