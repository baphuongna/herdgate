/*
 * B19: the screen wakes for a terminal, and sleeps again when the page is hidden. `navigator.wakeLock`
 * exists on Chromium and Safari 16.4+; Firefox does not ship it, so the caller hides the switch
 * rather than showing a control that could never work. A refused request (battery saver, policy)
 * is silent: the terminal works exactly the same without it.
 */

export type WakeLockLike = { request(type: "screen"): Promise<WakeLockSentinelLike> };
export type WakeLockSentinelLike = { release(): Promise<void> };

/** What this browser can do; the settings sheet reads it before offering the switch. */
export function wakeLockSupported(): boolean {
  return globalThis.isSecureContext === true && typeof globalThis.navigator?.wakeLock?.request === "function";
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
