/*
 * learn-orca-paseo-3 ticket 02 — the page's side of Web Push (`src/lib/client/push-client.ts`): what
 * "supported" means, the state word from (supported, on, permission, subscribed), the VAPID key as
 * bytes, the worker's click message, and one sync against a fake registration and rpc: on → keys,
 * subscribe, register; on with a subscription → register only; off → unsubscribe and forget.
 */
import { NOTIFY_DEFAULTS, NOTIFY_KEYS } from "../src/lib/client/settings-data.ts";
import assert from "node:assert/strict";
import {
  PUSH_PREF_DEFAULTS,
  PUSH_PREF_KEYS,
  deviceWords,
  parsePushOpen,
  pushEnabled,
  pushState,
  pushSupported,
  readPushPrefs,
  setPushEnabled,
  setPushFinished,
  syncPush,
  toApplicationServerKey,
} from "../src/lib/client/push-client.ts";
import { test } from "node:test";

/** A raw P-256 point (04 || X || Y), 65 bytes, as the server hands it out: 87 base64url characters. */
const KEYS = Buffer.from(Uint8Array.from([0x04, ...Buffer.alloc(64, 0x42)])).toString("base64url");

test("supported means a secure context, the Notification API, a PushManager and a worker container", () => {
  const ready = { ready: Promise.resolve(null) };
  const full = { isSecureContext: true, Notification: { permission: "granted" }, PushManager: class {}, navigator: { serviceWorker: ready } };
  const scope = (shape: Record<string, unknown>): Parameters<typeof pushSupported>[0] => shape as Parameters<typeof pushSupported>[0];
  assert.equal(pushSupported(scope(full)), true);
  assert.equal(pushSupported(scope({ ...full, isSecureContext: false })), false, "http origins cannot push");
  assert.equal(pushSupported(scope({ ...full, PushManager: undefined })), false);
  assert.equal(pushSupported(scope({ ...full, Notification: undefined })), false);
  assert.equal(pushSupported(scope({ ...full, navigator: {} })), false);
  assert.equal(pushSupported(scope({ ...full, navigator: { serviceWorker: {} } })), false, "a container without `ready` is not one");
});

test("the state word follows on → permission → subscribed, in that order", () => {
  const base = { supported: true, enabled: true, permission: "granted", subscribed: false };
  assert.equal(pushState({ ...base, supported: false }), "unsupported");
  assert.equal(pushState({ ...base, enabled: false }), "off");
  assert.equal(pushState({ ...base, permission: "denied" }), "denied");
  assert.equal(pushState({ ...base, permission: "default" }), "needs-permission");
  assert.equal(pushState(base), "unsynced");
  assert.equal(pushState({ ...base, subscribed: true }), "subscribed");
});

test("the VAPID key becomes 65 bytes (04 || X || Y) whatever padding the server left out", () => {
  const bytes = toApplicationServerKey(KEYS);
  assert.equal(bytes.length, 65);
  assert.equal(bytes[0], 0x04);
  assert.equal(Buffer.from(bytes).toString("base64url"), KEYS);
  assert.equal(toApplicationServerKey(KEYS + "=").length, 65);
});

test("the worker's click message is read, and anything else is ignored", () => {
  assert.deepEqual(parsePushOpen({ type: "hv-push-open", host: "bom", pane: "pi@3", entry: "a:12" }), { type: "hv-push-open", host: "bom", pane: "pi@3", entry: "a:12" }, "ticket 03: the entry comes along");
  assert.deepEqual(parsePushOpen({ type: "hv-push-open", host: "bom", pane: "pi@3" }), { type: "hv-push-open", host: "bom", pane: "pi@3", entry: null });
  assert.deepEqual(parsePushOpen({ type: "hv-push-open" }), { type: "hv-push-open", host: null, pane: null, entry: null });
  assert.deepEqual(parsePushOpen({ type: "hv-push-open", pane: "x".repeat(201) }), { type: "hv-push-open", host: null, pane: null, entry: null }, "an over-long field is dropped, not the message");
  assert.equal(parsePushOpen({ type: "other" }), null);
  assert.equal(parsePushOpen(null), null);
  assert.equal(parsePushOpen("hv-push-open"), null);
});

test("the device words come the user agent: browser on system (synthetic agent strings; the regexes are what is proved)", () => {
  assert.equal(deviceWords({ navigator: { userAgent: "Firefox/131 (X11; Fedora Linux x86_64)" } }), "Firefox on Linux");
  assert.equal(deviceWords({ navigator: { userAgent: "Chrome/131 (Android 12; SM-A528B mobile)" } }), "Chrome on Android");
  assert.equal(deviceWords({ navigator: { userAgent: "Safari/17 (iPhone iOS 17_4)" } }), "Safari on iOS");
  assert.equal(deviceWords({ navigator: {} }), "Browser");
});

test("prefs: the push switch and the finished opt-in are stored apart; the quiet hours are the notifier's", () => {
  const box: Record<string, string> = {};
  (globalThis as { localStorage?: Storage }).localStorage = {
    getItem: (key: string) => Object.prototype.hasOwnProperty.call(box, key) ? box[key]! : null,
    setItem: (key: string, value: string) => { box[key] = value; },
    removeItem: (key: string) => { delete box[key]; },
    clear: () => { for (const key of Object.keys(box)) delete box[key]; },
    key: () => null,
    length: 0,
  } as Storage;
  assert.equal(pushEnabled(), PUSH_PREF_DEFAULTS.enabled);
  assert.deepEqual(readPushPrefs(), { waiting: NOTIFY_DEFAULTS.waiting, finished: PUSH_PREF_DEFAULTS.finished, quiet: NOTIFY_DEFAULTS.quiet, quietStart: NOTIFY_DEFAULTS.quietStart, quietEnd: NOTIFY_DEFAULTS.quietEnd });
  setPushEnabled(true);
  setPushFinished(true);
  box[`herdview.pref.${NOTIFY_KEYS.quiet}`] = "true";
  box[`herdview.pref.${NOTIFY_KEYS.quietStart}`] = JSON.stringify("21:30");
  assert.equal(pushEnabled(), true);
  assert.deepEqual(readPushPrefs(), { waiting: NOTIFY_DEFAULTS.waiting, finished: true, quiet: true, quietStart: "21:30", quietEnd: NOTIFY_DEFAULTS.quietEnd });
  assert.equal(PUSH_PREF_KEYS.enabled, "s12.push.enabled");
});

function harness(existing: boolean) {
  const calls: { method: string; input: Record<string, unknown>; }[] = [];
  const made: PushSubscription = {
    endpoint: "https://push.example/wpush/v1/one",
    toJSON: () => ({ endpoint: "https://push.example/wpush/v1/one", keys: { p256dh: KEYS, auth: "authsecret" } }),
    unsubscribe: async () => { subscription = null; return true; },
  } as unknown as PushSubscription;
  let subscription: PushSubscription | null = existing ? made : null;
  const registration = {
    pushManager: {
      getSubscription: async () => subscription,
      subscribe: async (init: PushSubscriptionOptionsInit) => {
        calls.push({ method: "pushManager.subscribe", input: { visible: init.userVisibleOnly, key: (init.applicationServerKey as Uint8Array).length } });
        subscription = made;
        return made;
      },
    },
  } as unknown as ServiceWorkerRegistration;
  const rpc = async (_backend: "tui", method: string, input: Record<string, unknown>): Promise<unknown> => {
    const params = input;
    calls.push({ method, input: params });
    return method === "push.keys" ? { publicKey: KEYS } : { ok: true };
  };
  return { calls, rpc, registration, subscription: () => subscription };
}

const base = { prefs: { waiting: true, finished: false, quiet: false, quietStart: "22:00", quietEnd: "07:00" }, device: "Firefox on Linux", lang: "vi" };

test("on, not subscribed: the key is read, the worker subscribes, the server registers the device with its prefs", async () => {
  const h = harness(false);
  const out = await syncPush({ ...base, rpc: h.rpc, registration: h.registration, enabled: true });
  assert.equal(out.state, "subscribed");
  assert.deepEqual(h.calls.map((call) => call.method), ["push.keys", "pushManager.subscribe", "push.subscribe"]);
  assert.deepEqual(h.calls[1]!.input, { visible: true, key: 65 });
  assert.deepEqual(h.calls[2]!.input, { endpoint: "https://push.example/wpush/v1/one", keys: { p256dh: KEYS, auth: "authsecret" }, device: "Firefox on Linux", lang: "vi", prefs: base.prefs });
});

test("on, already subscribed: only the server is told again (a server that lost its list relearns the device)", async () => {
  const h = harness(true);
  const out = await syncPush({ ...base, rpc: h.rpc, registration: h.registration, enabled: true });
  assert.equal(out.state, "subscribed");
  assert.deepEqual(h.calls.map((call) => call.method), ["push.subscribe"]);
});

test("off with a subscription: the worker unsubscribes and the server forgets the endpoint; off without one: nothing moves", async () => {
  const h = harness(true);
  const out = await syncPush({ ...base, rpc: h.rpc, registration: h.registration, enabled: false });
  assert.equal(out.state, "off");
  assert.equal(out.subscription, null);
  assert.deepEqual(h.calls.map((call) => call.method), ["push.unsubscribe"]);
  assert.deepEqual(h.calls[0]!.input, { endpoint: "https://push.example/wpush/v1/one" });

  const quiet = harness(false);
  const none = await syncPush({ ...base, rpc: quiet.rpc, registration: quiet.registration, enabled: false });
  assert.equal(none.state, "off");
  assert.deepEqual(quiet.calls, []);
});
