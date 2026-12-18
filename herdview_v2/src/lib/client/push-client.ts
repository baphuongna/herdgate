/*
 * Web Push on the page (learn-orca-paseo-3 ticket 02): the browser side of the four `push.*` RPCs.
 *
 * One law, N3: every machine pushes from itself. The page subscribes the worker on the server it is
 * looking at, and does it again when that changes, so each server that may plan a notification also holds
 * the device's subscription. A subscription is the browser's (`PushManager`), not ours; the page only
 * forwards it, and a server that answered 410 for an endpoint forgets it (adapter/push.ts).
 *
 * Nothing here renders or speaks: the hook (`src/ui/usePush.ts`) and Settings own that. Every function
 * takes the globals it touches as a `scope`, so node:test covers them with a plain object.
 */

import { getPref, setPref } from "./prefs.ts";
import { NOTIFY_DEFAULTS, NOTIFY_KEYS } from "./settings-data.ts";
import { toPushKeys, type PushMethod, type PushPrefs } from "../protocol/push.ts";

/** The row ids of Settings → Alerts → "Push when closed" (`scripts/testids.ts` names the test ids). */
export const PUSH_PREF_KEYS = {
  /** The user turned push on; the permission is the browser's, tracked separately. */
  enabled: "s12.push.enabled",
  /** Also push "finished" (N2: opt-in — a finished agent is not a reason to wake a phone by default). */
  finished: "s12.push.finished",
} as const;

export const PUSH_PREF_DEFAULTS = {
  enabled: false,
  finished: false,
} as const;

export type PushScope = {
  isSecureContext?: boolean;
  Notification?: { permission?: NotificationPermission };
  navigator?: { serviceWorker?: ServiceWorkerContainer };
  PushManager?: unknown;
};

/** The browser can receive a push: a secure origin, a worker, a PushManager and the Notification API. */
export function pushSupported(scope: PushScope = globalThis as PushScope): boolean {
  if (scope.isSecureContext === false) return false;
  if (typeof scope.Notification === "undefined" || scope.Notification === null) return false;
  if (typeof scope.PushManager === "undefined") return false;
  const container = scope.navigator?.serviceWorker;
  return container !== undefined && container !== null && typeof container.ready?.then === "function";
}

/** The quiet hours are the ones the OS notifications already keep (Settings → Alerts → Quiet hours). */
export function readPushPrefs(): PushPrefs {
  return {
    waiting: getPref<boolean>(NOTIFY_KEYS.waiting, NOTIFY_DEFAULTS.waiting),
    finished: getPref<boolean>(PUSH_PREF_KEYS.finished, PUSH_PREF_DEFAULTS.finished),
    quiet: getPref<boolean>(NOTIFY_KEYS.quiet, NOTIFY_DEFAULTS.quiet),
    quietStart: getPref<string>(NOTIFY_KEYS.quietStart, NOTIFY_DEFAULTS.quietStart),
    quietEnd: getPref<string>(NOTIFY_KEYS.quietEnd, NOTIFY_DEFAULTS.quietEnd),
  };
}

export function setPushEnabled(on: boolean): void {
  setPref(PUSH_PREF_KEYS.enabled, on);
}

export function setPushFinished(on: boolean): void {
  setPref(PUSH_PREF_KEYS.finished, on);
}

export function pushEnabled(): boolean {
  return getPref<boolean>(PUSH_PREF_KEYS.enabled, PUSH_PREF_DEFAULTS.enabled);
}

/** RFC 8292's `applicationServerKey` is the VAPID public point, base64url; `PushManager.subscribe` wants bytes. */
export function toApplicationServerKey(publicKey: string): Uint8Array<ArrayBuffer> {
  const raw = publicKey.replace(/-/g, "+").replace(/_/g, "/");
  const padded = raw + "=".repeat((4 - (raw.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

export type PushState = "unsupported" | "off" | "denied" | "needs-permission" | "subscribed" | "unsynced";

export function pushState(input: { supported: boolean; enabled: boolean; permission: string; subscribed: boolean }): PushState {
  if (!input.supported) return "unsupported";
  if (!input.enabled) return "off";
  if (input.permission === "denied") return "denied";
  if (input.permission !== "granted") return "needs-permission";
  return input.subscribed ? "subscribed" : "unsynced";
}

/** The device words the server keeps with the subscription so Settings can list it ("Firefox on Linux"). */
export function deviceWords(scope: { navigator?: { userAgent?: string } } = globalThis as never): string {
  const ua = scope.navigator?.userAgent ?? "";
  const browser = /firefox/i.test(ua) ? "Firefox" : /edg\//i.test(ua) ? "Edge" : /opr\//i.test(ua) ? "Opera" : /chrome/i.test(ua) ? "Chrome" : /safari/i.test(ua) ? "Safari" : "";
  const os = /android/i.test(ua) ? "Android" : /iphone|ipad|ipod/i.test(ua) ? "iOS" : /windows/i.test(ua) ? "Windows" : /macintosh/i.test(ua) ? "macOS" : /linux/i.test(ua) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" on ") || "Browser";
}

/** What the worker posts the page when a notification was clicked (`public/sw.js`, `notificationclick`). */
export const PUSH_OPEN_TYPE = "hv-push-open";

export interface PushOpenMessage {
  type: typeof PUSH_OPEN_TYPE;
  host: string | null;
  pane: string | null;
  /** learn-3 ticket 03: a transcript entry the clicked note named; the chat reveals it. */
  entry: string | null;
}

export function parsePushOpen(data: unknown): PushOpenMessage | null {
  const asMessage = data as Partial<PushOpenMessage> | null | undefined;
  if (asMessage === null || asMessage === undefined || typeof asMessage !== "object" || asMessage.type !== PUSH_OPEN_TYPE) return null;
  // An over-long or empty field is dropped, not the message: the pane opens on the host in view.
  const named = (field: unknown): string | null => (typeof field === "string" && field.length >= 1 && field.length <= 200 ? field : null);
  return { type: PUSH_OPEN_TYPE, host: named(asMessage.host), pane: named(asMessage.pane), entry: named(asMessage.entry) };
}

/** One sync: subscribe (or re-register) on this server when on; unsubscribe on it when off. Returns the state. */
export async function syncPush(input: {
  rpc: (backend: "tui", method: PushMethod, params: Record<string, unknown>) => Promise<unknown>;
  registration: ServiceWorkerRegistration;
  prefs: PushPrefs;
  enabled: boolean;
  device: string;
  lang: string;
}): Promise<{ state: PushState; subscription: PushSubscription | null }> {
  const { rpc, registration, prefs, enabled, device, lang } = input;
  let subscription = await registration.pushManager.getSubscription();
  if (!enabled) {
    if (subscription) {
      await subscription.unsubscribe().catch(() => undefined);
      await rpc("tui", "push.unsubscribe", { endpoint: subscription.endpoint });
      subscription = null;
    }
    return { state: pushState({ supported: true, enabled, permission: "granted", subscribed: false }), subscription };
  }
  if (!subscription) {
    const keys = toPushKeys(await rpc("tui", "push.keys", {}));
    if (!keys) throw new Error("The server returned no push key");
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toApplicationServerKey(keys.publicKey) });
  }
  // Sent on every sync: the server keys records by endpoint, so a server that lost its list relearns this device.
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys) throw new Error("The browser returned no subscription keys");
  await rpc("tui", "push.subscribe", { endpoint: json.endpoint, keys: json.keys, device, lang, prefs });
  return { state: "subscribed", subscription };
}
