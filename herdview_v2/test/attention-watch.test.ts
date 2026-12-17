// learn-orca-paseo-3 ticket 03: the server-side watcher (`adapter/attention-watch.ts`) — an edge becomes one
// verdict per client and, only when nobody is around, pushes to the devices that allowed the reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createAttentionWatch, type AttentionNotify, type AttentionWatchOptions } from "../adapter/attention-watch.ts";
import { createPresence } from "../adapter/presence.ts";
import type { PushSubscriptionRecord } from "../src/lib/protocol/push.ts";

const NOW = 1_700_000_000_000;
const PANE = "tui:w1:p1";

/** One backend whose events the test fires by hand; `subscribe` records what the watcher asked to hear. */
function fakeBackend(name: "tui" | "hc") {
  let notify: ((event: unknown) => void) | null = null;
  const asked: Array<{ device: string; events: readonly string[] }> = [];
  const unsubscribed: string[] = [];
  return {
    backend: name,
    asked,
    get heard(): boolean { return notify !== null; },
    async status() { return { online: true }; },
    async rpc() { return null; },
    async subscribe(device: string, events: string[], handler: (event: unknown) => void) { asked.push({ device, events }); notify = handler; },
    unsubscribe(device: string) { unsubscribed.push(device); notify = null; },
    dropDevice() {},
    emit(event: unknown) { notify?.(event); },
    unsubscribed,
  };
}

function subscription(id: string, prefs: Partial<PushSubscriptionRecord["prefs"]> = {}): PushSubscriptionRecord {
  return { id, endpoint: `https://push.example/${id}`, keys: { p256dh: "a".repeat(87), auth: "b".repeat(22) }, device: "two words", lang: "en", createdAt: NOW, prefs: { waiting: true, finished: false, quiet: false, quietStart: "22:00", quietEnd: "07:00", ...prefs } };
}

/** The watcher reads title, preview and subscriptions before it decides: a few macrotasks is enough. */
function breathe(): Promise<void> {
  return new Promise<void>((done) => setTimeout(done, 10));
}

function harness(clients: Record<string, unknown>, subscriptions: readonly PushSubscriptionRecord[], preview: { text: string; entry: string } | null = { text: "Deploy needs your approval.", entry: "a:42" }) {
  const tui = fakeBackend("tui");
  const hc = fakeBackend("hc");
  const presence = createPresence(() => NOW);
  for (const [device, beat] of Object.entries(clients)) presence.heartbeat(device, beat);
  const notified: Array<{ device: string; data: AttentionNotify }> = [];
  const pushed: Array<{ id: string; payload: Record<string, unknown>; topic: string | undefined }> = [];
  const logs: string[] = [];
  const watch = createAttentionWatch({
    backends: [tui, hc] as unknown as AttentionWatchOptions["backends"],
    presence,
    paneTitle: async (paneId) => (paneId === "w1:p1" ? "Deploy" : null),
    preview: async () => preview,
    push: { subscriptions: async () => subscriptions, deliver: async (sub, payload, _reason, topic) => { pushed.push({ id: sub.id, payload: payload as Record<string, unknown>, topic }); return "sent" as never; } },
    notify: (device, data) => { notified.push({ device, data }); },
    log: (line) => { logs.push(line); },
    now: () => NOW,
  });
  watch.start();
  return { tui, hc, watch, notified, pushed, logs, presence };
}

test("the watcher subscribes once on every backend as its own device, for the edge events only, and stops cleanly", async () => {
  const h = harness({}, []);
  assert.deepEqual(h.tui.asked, [{ device: "@attention", events: ["pane.agent_status_changed", "pane.exited"] }]);
  assert.deepEqual(h.hc.asked, [{ device: "@attention", events: ["status", "finished", "removed"] }]);
  h.watch.start();
  assert.equal(h.tui.asked.length, 1, "start is idempotent");
  h.watch.stop();
  assert.deepEqual(h.tui.unsubscribed, ["@attention"]);
  assert.equal(h.tui.heard, false);
});

test("a client that is around gets one `attention.notify` with the agent's words and the entry; nobody else is told, no push", async () => {
  const h = harness({ phone: { appVisible: false, focus: null, lastActivityAt: NOW - 60_000 } }, [subscription("desktop")]);
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  assert.equal(h.notified.length, 1);
  const [{ device, data }] = h.notified;
  assert.equal(device, "phone");
  assert.equal(data.paneKey, PANE);
  assert.equal(data.reason, "waiting");
  assert.equal(data.entry, "a:42");
  assert.equal(data.title, "Deploy");
  assert.match(data.body, /Deploy needs your approval/);
  assert.equal(data.shouldNotify, true);
  assert.equal(h.pushed.length, 0, "somebody is around: the push pipe stays quiet");
});

test("once per unread: the same edge again is not news until a heartbeat says the pane was seen", async () => {
  const h = harness({ phone: { appVisible: false, focus: null } }, []);
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  assert.equal(h.notified.length, 1, "the second blocked is the same unread");
  assert.equal(h.watch.seen([{ paneKey: PANE }]), 1, "the client's `seen` clears the mark");
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  assert.equal(h.notified.length, 1, "the status never changed: still no edge (the mark only matters when it comes back)");
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "working" } });
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  assert.equal(h.notified.length, 2, "blocked again after the pane was seen is news again");
});

test("nobody around: a device that allowed the reason gets a push with the pane's deep link and the entry; one that did not gets nothing", async () => {
  const h = harness({}, [subscription("desktop"), subscription("tablet", { waiting: false })]);
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  assert.equal(h.notified.length, 0);
  assert.deepEqual(h.pushed.map((item) => item.id), ["desktop"]);
  assert.equal(h.pushed[0]!.payload["url"], `/#pane=${encodeURIComponent(PANE)}&entry=a%3A42`);
  assert.equal(h.pushed[0]!.payload["entry"], "a:42");
  assert.equal(h.pushed[0]!.payload["pane"], PANE);
  assert.match(h.pushed[0]!.payload["body"] as string, /Deploy needs your approval/);
  assert.equal(h.pushed[0]!.topic, `tui:w1:p1:waiting`);
});

test("a finished edge pushes only to devices that asked for finishes; a client gone for long is nobody", async () => {
  const gone = { appVisible: true, focus: null };
  const h = harness({ laptop: gone }, [subscription("desktop"), subscription("tablet", { finished: true })]);
  h.presence.forget("laptop");
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "working" } });
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "done" } });
  await breathe();
  assert.deepEqual(h.pushed.map((item) => item.id), ["tablet"]);
  assert.equal(h.pushed[0]!.topic, `tui:w1:p1:finished`);
});

test("a muted client blocks the push for everyone and is itself told nothing; a focused visible client is told nothing", async () => {
  const muted = harness({ phone: { appVisible: false, focus: null, muted: [{ paneKey: PANE }] } }, [subscription("desktop")]);
  muted.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  assert.equal(muted.notified[0]?.data.shouldNotify, false);
  assert.equal(muted.pushed.length, 0, "the person muted this pane: no push anywhere");

  const watching = harness({ phone: { appVisible: true, focus: { paneKey: PANE } } }, [subscription("desktop")]);
  watching.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  assert.equal(watching.notified.length, 1);
  assert.equal(watching.notified[0]!.data.shouldNotify, false, "the owner is looking at the pane");
  assert.equal(watching.pushed.length, 0);
});

test("herdr-core events count the same way; a pane that leaves while working is a finish; no preview means the fallback words and no entry", async () => {
  const h = harness({ phone: { appVisible: false, focus: null } }, [], null);
  h.hc.emit({ terminal: "s-7", data: { state: "finished" } });
  await breathe();
  assert.equal(h.notified.length, 0, "finished is not a status the plan knows (idle/done are)");
  h.hc.emit({ terminal: "s-7", data: { status: { state: "working" } } });
  h.hc.emit({ terminal: "s-7", data: { status: { state: "idle" } } });
  await breathe();
  assert.equal(h.notified.length, 1);
  assert.equal(h.notified[0]!.data.paneKey, "hc:s-7");
  assert.equal(h.notified[0]!.data.reason, "finished");
  assert.equal(h.notified[0]!.data.entry, null);
  assert.equal(h.notified[0]!.data.title, "hc:s-7", "no title read: the key stands in");
  assert.ok(h.notified[0]!.data.body.length > 0);

  const left = harness({ phone: { appVisible: false, focus: null } }, []);
  left.tui.emit({ pane: "w1:p2", data: { agent_status: "working" } });
  left.tui.emit({ pane: "w1:p2", type: "pane.exited" });
  await breathe();
  assert.equal(left.notified.length, 1, "a pane that left while working ended");
  assert.equal(left.notified[0]!.data.words, "ended");
});

test("quiet hours on a device hold the push even though the reason is allowed", async () => {
  const h = harness({}, [subscription("night-owl", { quiet: true, quietStart: "00:00", quietEnd: "23:59" }), subscription("daytime", { quiet: true, quietStart: "23:59", quietEnd: "00:00" })]);
  h.tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  // NOW is 2023-11-14T22:13:20Z: inside 00:00–23:59, outside 23:59–00:00 (a one-minute window that wraps)
  assert.deepEqual(h.pushed.map((item) => item.id), ["daytime"], "only the device outside its quiet hours is pushed");
});

test("a push pipe that cannot be read is logged, and the in-app verdict still goes out", async () => {
  const tui = fakeBackend("tui");
  const presence = createPresence(() => NOW);
  presence.heartbeat("phone", { appVisible: false, focus: null });
  const notified: AttentionNotify[] = [];
  const logs: string[] = [];
  const watch = createAttentionWatch({
    backends: [tui as unknown as AttentionWatchOptions["backends"][number]],
    presence,
    paneTitle: async () => null,
    preview: async () => null,
    push: { subscriptions: async () => { throw new Error("store unreadable"); }, deliver: async () => { throw new Error("down"); } },
    notify: (_device, data) => { notified.push(data); },
    log: (line) => { logs.push(line); },
    now: () => NOW,
  });
  watch.start();
  tui.emit({ pane: "w1:p1", data: { agent_status: "blocked" } });
  await breathe();
  assert.equal(notified.length, 1, "the page is told even though the store is not readable");
  assert.equal(notified[0]!.shouldNotify, true);
  assert.ok(logs.some((line) => line.includes("push subscriptions could not be read")), logs.join("\n"));
});
