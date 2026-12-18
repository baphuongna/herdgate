// learn-orca-paseo-3 ticket 03: the plan and the edges (`server/attention-plan.ts`).
import { test } from "node:test";
import { clearSeen, edgeOf, isPresent, markUnread, mutedBy, plan, PRESENT_MS, unreadKey } from "../server/attention-plan.ts";
import assert from "node:assert/strict";

const pane = { hostId: "local", paneKey: "tui:w1:p1" };
/** A client as the server heard it: `at` is its last heartbeat, `lastActivityAt` its last touch (null: never touched). */
const presence = (at: number, focus: Presence["focus"] = null, appVisible = true, lastActivityAt: number | null = at) => ({ at, lastActivityAt, focus, appVisible });
type Presence = { at: number; lastActivityAt: number | null; focus: { hostId?: string; paneKey: string } | null; appVisible: boolean };
const NOW = 1_000_000;

test("present means the last heartbeat within 3 minutes; a future stamp is clamped to now; a touch is not needed", () => {
  assert.equal(isPresent(presence(NOW - PRESENT_MS), NOW), true);
  assert.equal(isPresent(presence(NOW - PRESENT_MS - 1), NOW), false);
  assert.equal(isPresent(presence(NOW, null, true, null), NOW), true, "a page open but never touched is present (it beats a push)");
  assert.equal(isPresent(presence(NOW + 10 * PRESENT_MS), NOW), true, "a wrong clock counts as present now (the server clamps the stamp when it arrives)");
});

test("a focused, visible client suppresses everything; the present client that touched most recently gets it in app; nobody → push", () => {
  const focused = presence(NOW, pane);
  assert.deepEqual(plan({ a: focused }, pane, NOW, true), { inApp: null, push: false, suppressedByFocus: true });
  assert.deepEqual(plan({ a: focused, b: presence(NOW - 1_000) }, pane, NOW, true), { inApp: null, push: false, suppressedByFocus: true }, "the owner is looking at it on one screen: no other screen is told either");
  assert.deepEqual(plan({ a: presence(NOW - 10_000), b: presence(NOW - 1_000) }, pane, NOW, true), { inApp: "b", push: false, suppressedByFocus: false }, "the most recent touch wins");
  assert.deepEqual(plan({ a: presence(NOW - 10_000), b: presence(NOW - 1_000, null, true, null) }, pane, NOW, true), { inApp: "a", push: false, suppressedByFocus: false }, "a client that never touched the page loses to one that did");
  assert.deepEqual(plan({ a: presence(NOW, { paneKey: "tui:w1:p1" }) }, pane, NOW, true), { inApp: null, push: false, suppressedByFocus: true }, "a focus without a host (one host's own client) names this host's pane");
  assert.deepEqual(plan({ a: presence(NOW - 10_000, { hostId: "local", paneKey: "tui:w1:p2" }) }, pane, NOW, true), { inApp: "a", push: false, suppressedByFocus: false }, "focused elsewhere: told");
  assert.deepEqual(plan({ a: presence(NOW, pane, false) }, pane, NOW, true), { inApp: "a", push: false, suppressedByFocus: false }, "focused but hidden: told in app when it is present");
  assert.deepEqual(plan({}, pane, NOW, true), { inApp: null, push: true, suppressedByFocus: false });
  assert.deepEqual(plan({ a: presence(NOW - PRESENT_MS * 2) }, pane, NOW, true), { inApp: null, push: true, suppressedByFocus: false }, "a client gone for long is nobody");
  assert.deepEqual(plan({}, pane, NOW, false), { inApp: null, push: false, suppressedByFocus: false }, "push not eligible: nothing");
});

test("a mute on the device covers the pane by machine or by pane", () => {
  const silent = { at: NOW, lastActivityAt: null, appVisible: false, focus: null };
  assert.equal(mutedBy(silent, pane), false);
  assert.equal(mutedBy({ ...silent, muted: [{ hostId: "local" }] }, pane), true);
  assert.equal(mutedBy({ ...silent, muted: [{ paneKey: "tui:w1:p1" }] }, pane), true, "a mute without a host covers the pane on any host");
  assert.equal(mutedBy({ ...silent, muted: [{ hostId: "laptop" }] }, pane), false);
});

test("once per unread: the second edge of the same reason is not news; a seen pane clears every reason", () => {
  const journal = new Map<string, number>();
  assert.equal(unreadKey(pane, "waiting"), "local|tui:w1:p1|waiting");
  assert.equal(markUnread(journal, unreadKey(pane, "waiting"), NOW), true);
  assert.equal(markUnread(journal, unreadKey(pane, "waiting"), NOW + 1), false);
  assert.equal(markUnread(journal, unreadKey(pane, "finished"), NOW + 2), true, "another reason is another unread");
  assert.equal(clearSeen(journal, [{ hostId: "local", paneKey: "tui:w1:p9" }]), 0);
  assert.equal(clearSeen(journal, [{ hostId: "local", paneKey: "tui:w1:p1" }]), 2);
  journal.set(unreadKey(pane, "waiting"), NOW);
  assert.equal(clearSeen(journal, [{ paneKey: "tui:w1:p1" }]), 1, "a seen pane without a host (one host's own client) clears the mark too");
  assert.equal(journal.size, 0);
});

test("the edges: blocked is a wait; working → idle or done finished; a working pane that exits ended; the rest is nothing", () => {
  assert.deepEqual(edgeOf("blocked", "working"), { reason: "waiting", words: "waiting" });
  assert.deepEqual(edgeOf("blocked", null), { reason: "waiting", words: "waiting" }, "the first sight of a blocked pane is a wait");
  assert.equal(edgeOf("blocked", "blocked"), null);
  assert.deepEqual(edgeOf("idle", "working"), { reason: "finished", words: "finished" });
  assert.deepEqual(edgeOf("done", "working"), { reason: "finished", words: "finished" });
  assert.equal(edgeOf("working", "idle"), null);
  assert.equal(edgeOf("idle", "done"), null);
  assert.equal(edgeOf("unknown", "working"), null);
  assert.deepEqual(edgeOf("unknown", "working", true), { reason: "finished", words: "ended" });
  assert.equal(edgeOf("unknown", "idle", true), null, "a pane that exited while idle is not news");
});
