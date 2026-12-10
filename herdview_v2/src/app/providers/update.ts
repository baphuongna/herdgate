/*
 * Ticket 11: the page side of the service worker update (03-architecture §7).
 *
 * The bug this file fixes: a deploy at 17:47 on 10/12 was reported as "I don't see any UI change". The replacement worker
 * installed and then stayed in `waiting` until the page posted `hv-skip-waiting`; the only sender was the button. A tab
 * that never pressed it served the old shell from the cache for ever.
 *
 * Here the wire is connected:
 *   - a worker already waiting at boot, and one that reaches `installed` LATER (the common case: the tab was open before the
 *     deploy) are both told `hv-skip-waiting`, but only when a worker is already in control (a first install needs no swap);
 *   - the browser is asked to look for a new worker when the tab becomes visible and on a slow timer, because it only checks
 *     on navigation, and a tab that stays on one page never navigates;
 *   - when the new worker takes control the page does not reload at once: it waits for a SAFE moment — the page is hidden, or
 *     the route changed — and never while the composer holds an unsent draft or a key reached a terminal a moment ago.
 *     Until then the old chunks stay in the old cache, so the running page keeps working.
 * The explicit button (`updateNow`) stays: it skips the wait for a safe moment.
 *
 * Pure of the DOM and the clock: everything the controller touches comes in through `UpdateEnv`, so node:test drives it.
 */

/** What the page may be in the middle of. Read at the moment a reload is considered. */
export interface Activity {
  /** The composer holds text nobody has sent. */
  hasUnsentDraft(): boolean;
  /** Milliseconds since a key last reached a terminal (Infinity if none). */
  msSinceTerminalKey(): number;
}

export const TERMINAL_QUIET_MS = 5_000;
export const UPDATE_POLL_MS = 5 * 60_000;

/** The reload is safe when nothing the user is doing would be lost or interrupted by it. */
export function isSafeToReload(activity: Activity): boolean {
  return !activity.hasUnsentDraft() && activity.msSinceTerminalKey() >= TERMINAL_QUIET_MS;
}

/** The slice of the browser's ServiceWorker the controller uses. */
export interface WorkerLike {
  state: string;
  postMessage(message: unknown): void;
  addEventListener(type: "statechange", listener: () => void): void;
}

export interface RegistrationLike {
  waiting: WorkerLike | null;
  installing: WorkerLike | null;
  addEventListener(type: "updatefound", listener: () => void): void;
  update(): Promise<unknown>;
}

export interface ContainerLike {
  controller: unknown;
  register(url: string, options: { scope: string; updateViaCache: "none" }): Promise<RegistrationLike>;
  addEventListener(type: "controllerchange", listener: () => void): void;
}

export interface UpdateEnv {
  container: ContainerLike;
  activity: Activity;
  reload(): void;
  /** Subscribe to "the page is now hidden". Returns the unsubscribe. */
  onHidden(listener: () => void): () => void;
  /** Subscribe to "the page is now visible". */
  onVisible(listener: () => void): () => void;
  setInterval(listener: () => void, ms: number): () => void;
  /** Called when the state a button should show changes. */
  onState?(state: UpdateState): void;
}

export interface UpdateState {
  /** A new shell is installed and waiting or already in control; the page has not reloaded into it yet. */
  ready: boolean;
}

export interface UpdateController {
  /** Call on every route change: a safe moment if nothing is in progress. */
  routeChanged(): void;
  /** The explicit button: tell a waiting worker to take over and reload as soon as it does. */
  updateNow(): void;
  stop(): void;
}

/** Registers the worker and connects the update. Resolves to the controller; rejects only if registration itself does. */
export async function watchForUpdate(env: UpdateEnv): Promise<UpdateController> {
  const { container } = env;
  const registration = await container.register("/sw.js", { scope: "/", updateViaCache: "none" });
  let pendingReload = false;
  let reloadNow = false;
  let reloaded = false;
  const stops: Array<() => void> = [];

  const announce = (ready: boolean): void => env.onState?.({ ready });

  const reloadOnce = (): void => {
    if (reloaded) return;
    reloaded = true;
    env.reload();
  };

  /** A reload that was waiting for a safe moment goes now if this is one. */
  const consider = (): void => {
    if (!pendingReload || reloaded) return;
    if (reloadNow || isSafeToReload(env.activity)) reloadOnce();
  };

  const activate = (worker: WorkerLike): void => {
    // No controller: this is the first install, the page is already running the newest shell, nothing to swap.
    if (container.controller === null || container.controller === undefined) return;
    announce(true);
    worker.postMessage({ type: "hv-skip-waiting" });
  };

  const watchInstalling = (worker: WorkerLike): void => {
    const check = (): void => {
      if (worker.state === "installed") activate(worker);
    };
    worker.addEventListener("statechange", check);
    check();
  };

  if (registration.waiting) activate(registration.waiting);
  registration.addEventListener("updatefound", () => {
    if (registration.installing) watchInstalling(registration.installing);
  });
  if (registration.installing) watchInstalling(registration.installing);

  let hadController = container.controller !== null && container.controller !== undefined;
  container.addEventListener("controllerchange", () => {
    // The first claim of a fresh install also fires controllerchange; only a swap (a page that already had a controller) reloads.
    if (!hadController) {
      hadController = true;
      return;
    }
    pendingReload = true;
    announce(true);
    // Not reloaded here: a visible page is in someone's hands. The next hide or route change is the safe moment (`consider`),
    // and only the button (`reloadNow`) reloads a visible page at once.
    if (reloadNow) consider();
  });

  const poll = (): void => { void registration.update().catch(() => { /* offline or a failed check: the next one tries again */ }); };
  stops.push(env.onHidden(consider));
  stops.push(env.onVisible(poll));
  stops.push(env.setInterval(poll, UPDATE_POLL_MS));
  poll();

  return {
    routeChanged: consider,
    updateNow(): void {
      reloadNow = true;
      if (registration.waiting) {
        pendingReload = true;
        registration.waiting.postMessage({ type: "hv-skip-waiting" });
        return;
      }
      consider();
    },
    stop(): void {
      for (const stop of stops) stop();
    },
  };
}
