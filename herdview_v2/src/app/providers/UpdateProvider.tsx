"use client";

/*
 * Ticket 11: mounts the service worker and the update wire (`update.ts`) once, in the root layout. It owns the one piece of
 * state the chrome shows ("an update is ready") and the one action it offers (the button, which skips the safe-moment wait).
 * Nothing here draws: the shell's `UpdateRow` reads `useUpdateState()`.
 *
 * Not registered in dev (HMR and a worker fight) nor outside a secure context; the build's own `/sw.js` and `/shell.json`
 * are the production pair (server/app-handler.ts).
 */
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { watchForUpdate, type Activity, type UpdateController, type UpdateEnv, type UpdateState } from "./update.ts";

let state: UpdateState = { ready: false };
let controller: UpdateController | null = null;
const listeners = new Set<() => void>();

const setState = (next: UpdateState): void => {
  state = next;
  for (const listener of [...listeners]) listener();
};

export function useUpdateState(): UpdateState {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    () => state,
    () => state,
  );
}

/** The button: take the new shell now. */
export function updateNow(): void {
  controller?.updateNow();
}

/** What the page is in the middle of, read from the DOM so no screen has to report it. */
function domActivity(): { activity: Activity; stop(): void } {
  let lastKeyAt = Number.NEGATIVE_INFINITY;
  const terminal = `[data-testid="${TESTID.workbench.paneTerminal}"], .xterm`;
  const onKey = (event: KeyboardEvent): void => {
    if (event.target instanceof Element && event.target.closest(terminal) !== null) lastKeyAt = Date.now();
  };
  document.addEventListener("keydown", onKey, true);
  const draft = `[data-testid="${TESTID.workbench.composer}"] textarea, textarea[data-testid="${TESTID.workbench.composerDraft}"], [data-testid="${TESTID.workbench.composerDraft}"]`;
  return {
    activity: {
      msSinceTerminalKey: () => Date.now() - lastKeyAt,
      hasUnsentDraft: () => [...document.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>(draft)].some((element) => "value" in element && element.value.trim() !== ""),
    },
    stop: () => document.removeEventListener("keydown", onKey, true),
  };
}

function domEnv(): { env: UpdateEnv; stop(): void } {
  const { activity, stop } = domActivity();
  const on = (event: string, listener: () => void, target: EventTarget, when: () => boolean): (() => void) => {
    const handler = (): void => { if (when()) listener(); };
    target.addEventListener(event, handler);
    return () => target.removeEventListener(event, handler);
  };
  const env: UpdateEnv = {
    container: navigator.serviceWorker as unknown as UpdateEnv["container"],
    activity,
    reload: () => location.reload(),
    onHidden: (listener) => {
      const offVisibility = on("visibilitychange", listener, document, () => document.visibilityState === "hidden");
      const offPageHide = on("pagehide", listener, window, () => true);
      return () => { offVisibility(); offPageHide(); };
    },
    onVisible: (listener) => on("visibilitychange", listener, document, () => document.visibilityState === "visible"),
    setInterval: (listener, ms) => {
      const id = window.setInterval(listener, ms);
      return () => window.clearInterval(id);
    },
    onState: setState,
  };
  return { env, stop };
}

export function UpdateProvider({ children }: { children?: ReactNode }) {
  const pathname = usePathname();
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || !window.isSecureContext) return;
    const dom = domEnv();
    let alive = true;
    void watchForUpdate(dom.env).then(
      (next) => {
        if (!alive) { next.stop(); return; }
        controller = next;
      },
      () => { /* registration failed (a private window, a blocked worker): the app runs without a shell */ },
    );
    return () => {
      alive = false;
      controller?.stop();
      controller = null;
      dom.stop();
    };
  }, []);
  // A route change is a safe moment for a waiting reload (03-architecture §7). The first run is the mount, not a change.
  useEffect(() => { controller?.routeChanged(); }, [pathname]);
  return <>{children}</>;
}
