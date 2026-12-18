/*
 * usePush (learn-orca-paseo-3 ticket 02): keeps this device subscribed on the server it is looking at.
 *
 * - On mount and on every change of host, of the push switch or of the prefs the server plans with,
 *   one `syncPush` (`src/lib/client/push-client.ts`): on → subscribed and registered; off → gone.
 * - The worker's `hv-push-open` (a notification was clicked) opens the pane the same way an OS
 *   notification does (`useNotifier`'s `onOpenPaneAt`), so both doors lead to one place.
 * - Settings reads `usePushStatus()`; the status is a module store so the rows re-render without a
 *   prop chain. Nothing here speaks: the rows do.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { HostSession } from "@/lib/client/hosts";
import { errorText } from "@/ui/settings/shared";
import { subscribePrefs } from "@/lib/client/prefs";
import {
  PUSH_OPEN_TYPE,
  deviceWords,
  parsePushOpen,
  pushEnabled,
  pushState,
  pushSupported,
  readPushPrefs,
  syncPush,
  type PushState,
} from "@/lib/client/push-client";
import { requestRevealEntry } from "@/ui/chat/reveal-request.ts";

export interface PushStatus {
  supported: boolean;
  state: PushState;
  permission: NotificationPermission | "none";
  device: string;
  /** The last sync's error in words, once it failed; null otherwise. */
  error: string | null;
}

const readPermission = (): NotificationPermission | "none" => (typeof Notification === "undefined" ? "none" : Notification.permission);

const initial = (): PushStatus => {
  const supported = pushSupported();
  return {
    supported,
    state: pushState({ supported, enabled: pushEnabled(), permission: readPermission(), subscribed: false }),
    permission: readPermission(),
    device: deviceWords(),
    error: null,
  };
};

let status: PushStatus = initial();
const watchers = new Set<() => void>();
const setStatus = (next: PushStatus): void => {
  status = next;
  watchers.forEach((notify) => notify());
};
const subscribe = (watch: () => void): (() => void) => {
  watchers.add(watch);
  return () => { watchers.delete(watch); };
};
const read = (): PushStatus => status;

/** The one status every Settings row reads. */
export function usePushStatus(): PushStatus {
  return useSyncExternalStore(subscribe, read, read);
}

let requestSync: (() => void) | null = null;

/** Call after the browser answered the permission prompt: the rows say the new word and the device is subscribed. */
export function notePushPermission(): void {
  setStatus({ ...status, permission: readPermission() });
  requestSync?.();
}

export function usePush({ session, onOpenPaneAt }: { session: HostSession; onOpenPaneAt: (host: string, key: string) => void }): void {
  useEffect(() => {
    const supported = pushSupported();
    if (!supported) return;
    const container = navigator.serviceWorker;
    let cancelled = false;
    // One sync at a time. A flag, not the promise: an async body that never awaits would clear the slot before
    // the assignment filled it (measured in Firefox: the second click never ran).
    let inFlight = false;
    // Coalesce changes during an async registration read. The last tap must take effect even
    // when the browser is still answering the previous one.
    let pending = false;
    const run = async (): Promise<void> => {
      if (cancelled) return;
      if (inFlight) { pending = true; return; }
      inFlight = true;
      pending = false;
      const enabled = pushEnabled();
      const permission = readPermission();
      try {
        // Without the browser's permission nothing is asked of the server: the rows say "allow first", the user decides.
        if (enabled && permission !== "granted") {
          setStatus({ supported, state: pushState({ supported, enabled, permission, subscribed: false }), permission, device: deviceWords(), error: null });
          return;
        }
        const registration = await container.ready;
        if (cancelled || pending) return;
        const { state } = await syncPush({
          rpc: (backend, method, params) => session.rpc(backend, method, params),
          registration,
          prefs: readPushPrefs(),
          enabled,
          device: deviceWords(),
          lang: document.documentElement.lang || "en",
        });
        if (!cancelled && !pending) setStatus({ supported, state, permission, device: deviceWords(), error: null });
      } catch (error) {
        if (cancelled || pending) return;
        setStatus({
          supported,
          state: pushState({ supported, enabled, permission, subscribed: false }),
          permission,
          device: deviceWords(),
          error: errorText(error),
        });
      } finally {
        inFlight = false;
        if (pending && !cancelled) void run();
      }
    };
    const sync = (): void => { void run(); };
    requestSync = sync;
    void run();
    const onMessage = (event: MessageEvent): void => {
      // `pushsubscriptionchange` reaches the worker, not the page; it tells the open windows this way.
      if (event.data && typeof event.data === "object" && event.data.type === "hv-push-resubscribe") { void run(); return; }
      const open = parsePushOpen(event.data);
      if (!open || !open.pane) return;
      onOpenPaneAt(open.host ?? session.id, open.pane);
      if (open.entry) requestRevealEntry(open.entry, open.pane);
    };
    container.addEventListener("message", onMessage);
    const offPrefs = subscribePrefs(() => { void run(); });
    return () => {
      cancelled = true;
      if (requestSync === sync) requestSync = null;
      container.removeEventListener("message", onMessage);
      offPrefs();
    };
  }, [session, onOpenPaneAt]);
}

export { PUSH_OPEN_TYPE };
