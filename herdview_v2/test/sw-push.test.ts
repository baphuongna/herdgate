/*
 * learn-orca-paseo-3 ticket 02 — the worker's three push handlers, run in a vm with a fake `self`:
 * `push` shows the server's payload as one notification per pane with a same-origin target,
 * `notificationclick` focuses a window of this origin and posts it the pane (or opens one), and
 * `pushsubscriptionchange` asks the open windows to subscribe again. The worker never composes a
 * notification and never opens a foreign URL.
 */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";
import { test } from "node:test";

const ORIGIN = "https://herdview.example";
const SW_SOURCE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

/** Objects the worker made live in the vm realm, so `deepEqual` sees another prototype: compare them as JSON. */
const plain = (data: unknown): unknown => JSON.parse(JSON.stringify(data) ?? "null");

function worker(open: { url: string; focus: number }[] = []) {
  const listeners = new Map<string, (event: unknown) => void>();
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const posted: { client: { url: string }; data: unknown }[] = [];
  const opened: string[] = [];
  const self = {
    addEventListener: (type: string, listener: (event: unknown) => void): void => { listeners.set(type, listener); },
    location: { origin: ORIGIN },
    skipWaiting: async (): Promise<void> => {},
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>): Promise<void> => { shown.push({ title, options }); },
    },
    clients: {
      matchAll: async (): Promise<{ url: string; focus: () => Promise<void>; postMessage: (data: unknown) => void }[]> =>
        open.map((client) => ({ url: client.url, focus: async () => { client.focus += 1; }, postMessage: (data: unknown) => { posted.push({ client, data }); } })),
      openWindow: async (url: string): Promise<null> => { opened.push(url); return null; },
    },
  };
  const sandbox: Record<string, unknown> = { self, URL, console };
  vm.createContext(sandbox);
  new vm.Script(SW_SOURCE, { filename: "sw.js" }).runInContext(sandbox);
  const fire = async (type: string, event: Record<string, unknown>): Promise<void> => {
    const listener = listeners.get(type);
    if (!listener) throw new Error(`sw.js registered no ${type} listener`);
    const pending: Promise<unknown>[] = [];
    listener({ ...event, waitUntil: (promise: Promise<unknown>) => { pending.push(promise); } });
    await Promise.all(pending);
  };
  return { fire, shown, posted, opened, listeners };
}

test("a push shows the server's payload once per pane, with a same-origin target", async () => {
  const w = worker();
  assert.deepEqual([...w.listeners.keys()].sort(), ["activate", "fetch", "install", "message", "notificationclick", "push", "pushsubscriptionchange"]);
  await w.fire("push", { data: { json: () => ({ title: "Pi is waiting", body: "Approve the deploy?", host: "bom", pane: "pi@3", reason: "waiting" }) } });
  assert.equal(w.shown.length, 1);
  assert.equal(w.shown[0]!.title, "Pi is waiting");
  assert.deepEqual(plain(w.shown[0]!.options.data), { url: "/#pane=pi%403", host: "bom", pane: "pi@3", entry: "" }, "a host that is no fingerprint is left out of the link (the parser would refuse it)");
  assert.equal(w.shown[0]!.options.tag, "bom:pi@3");
  assert.equal(w.shown[0]!.options.renotify, true);
  assert.equal(w.shown[0]!.options.icon, "/icon-192.png");

  await w.fire("push", { data: { json: () => ({ title: "x".repeat(500), body: "y".repeat(1_000), url: "https://evil.example/", pane: "p" }) } });
  assert.equal(w.shown[1]!.title.length, 120, "the title is bounded");
  assert.equal((w.shown[1]!.options.body as string).length, 300, "the body is bounded");
  assert.equal((w.shown[1]!.options.data as { url: string }).url, "/#pane=p", "a foreign URL is replaced by a link of our own (no fingerprint, so the pane alone)");

  await w.fire("push", { data: { json: () => "not an object" } });
  await w.fire("push", { data: { json: () => { throw new Error("not json"); } } });
  await w.fire("push", { data: null });
  assert.equal(w.shown.length, 2, "a payload that is not the shape shows nothing");
});

test("a clicked notification focuses a window of this origin and posts it the pane; with none, opens one", async () => {
  const page = { url: `${ORIGIN}/w`, focus: 0 };
  const other = { url: "https://other.example/w", focus: 0 };
  const w = worker([other, page]);
  let closed = 0;
  await w.fire("notificationclick", { notification: { data: { url: "/#host=bom&pane=pi%403&entry=a%3A36926", host: "bom", pane: "pi@3", entry: "a:36926" }, close: () => { closed += 1; } } });
  assert.equal(closed, 1);
  assert.equal(w.opened.length, 0);
  assert.equal(w.posted.length, 1);
  assert.equal(w.posted[0]!.client, page);
  assert.deepEqual(plain(w.posted[0]!.data), { type: "hv-push-open", host: "bom", pane: "pi@3", entry: "a:36926" }, "ticket 03: an entry the note named travels with the pane");
  assert.equal(page.focus, 1, "the first window of this origin is focused and told the pane");
  assert.equal(other.focus, 0, "a window of another origin is never touched");

  const alone = worker();
  await alone.fire("notificationclick", { notification: { data: { url: "/#host=bom&pane=pi%403", host: "bom", pane: "pi@3" }, close: () => {} } });
  assert.deepEqual(alone.opened, ["/#host=bom&pane=pi%403"]);
});

test("a changed subscription asks every open window to subscribe again", async () => {
  const page = { url: `${ORIGIN}/w`, focus: 0 };
  const w = worker([page]);
  await w.fire("pushsubscriptionchange", { newSubscription: null });
  assert.deepEqual(plain(w.posted.map((item) => item.data)), [{ type: "hv-push-resubscribe" }]);
  assert.equal(page.focus, 0, "no window is disturbed");
});
