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
 * Holds a screen lock while the page is visible and something asked for it; releases it on
 * `hidden` (a lock is dropped by the browser then anyway) and takes it again on `visible`.
 * Returns a disposer that releases whatever is held.
 */
export function holdWakeLock(
  onVisibleChange: (listener: () => void) => () => void,
  isVisible: () => boolean,
  wakeLock: WakeLockLike | undefined = globalThis.navigator?.wakeLock,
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
    if (released || sentinel || !isVisible()) return;
    // A request may settle after the page hid or the component left: release that late lock too.
    void wakeLock.request("screen").then((lock) => {
      if (released || !isVisible()) void lock.release().catch(() => undefined);
      else sentinel = lock;
    }).catch(() => undefined);
  };
  const sync = (): void => { if (isVisible()) take(); else drop(); };
  const off = onVisibleChange(sync);
  sync();
  return () => {
    released = true;
    off();
    drop();
  };
}
