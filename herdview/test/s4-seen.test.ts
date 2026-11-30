import assert from "node:assert/strict";
import { test } from "node:test";
import { isUnread, markSeenCall, markUnreadCall, needsSeenWrite, seenLabels, seenTurnOf, unreadLabels } from "../src/lib/client/seen.ts";

test("a label names a turn only when a client wrote one as a number", () => {
  assert.equal(seenTurnOf({ "herdr.seen": "3" }), 3);
  assert.equal(seenTurnOf({ "herdr.seen": "0" }), 0);
  assert.equal(seenTurnOf({ "herdr.seen": "x" }), null);
  assert.equal(seenTurnOf({ "herdr.seen": "-1" }), null);
  assert.equal(seenTurnOf({ "herdr.seen": "" }), null);
  assert.equal(seenTurnOf({}), null);
  assert.equal(seenTurnOf(undefined), null);
});

test("unread means a turn past the one last looked at, and nothing is claimed without a receipt", () => {
  assert.equal(isUnread(5, { "herdr.seen": "4" }), true);
  assert.equal(isUnread(4, { "herdr.seen": "4" }), false);
  assert.equal(isUnread(3, { "herdr.seen": "4" }), false, "a read past this turn is not unread");
  assert.equal(isUnread(5, {}), false, "no receipt: no claim");
  assert.equal(isUnread(null, { "herdr.seen": "1" }), false);
});

test("marking seen writes the turn, and writes nothing where there is nothing to raise", () => {
  assert.equal(needsSeenWrite(4, {}), true);
  assert.equal(needsSeenWrite(4, { "herdr.seen": "3" }), true);
  assert.equal(needsSeenWrite(4, { "herdr.seen": "4" }), false);
  assert.equal(needsSeenWrite(4, { "herdr.seen": "9" }), false, "never lower what another client read");
  assert.equal(needsSeenWrite(0, {}), false, "a terminal that ran no turn has nothing to read");
  assert.deepEqual(seenLabels(4), { "herdr.seen": "4" });
  assert.deepEqual(markSeenCall({ key: "hc:t5", backend: "hc", id: "t5" }, 4, { "herdr.seen": "2" }), {
    method: "terminal.label", params: { terminal: "t5", labels: { "herdr.seen": "4" } },
  });
  assert.equal(markSeenCall({ key: "hc:t5", backend: "hc", id: "t5" }, 4, { "herdr.seen": "4" }), null);
  assert.equal(markSeenCall({ key: "tui:p1", backend: "tui", id: "p1" }, 4, {}), null, "a Herdr TUI pane keeps no such label");
});

test("a write is only made to a live herdr-core terminal, and unread lowers through the same guard", () => {
  const live = { key: "hc:t5", backend: "hc", id: "t5", state: "live" };
  const finished = { key: "hc:t3", backend: "hc", id: "t3", state: "finished" };
  assert.equal(markSeenCall(live, 4, {})?.method, "terminal.label");
  assert.equal(markSeenCall(finished, 4, {}), null, "a terminal whose program ended is not marked seen");
  assert.equal(markUnreadCall(live, 4, {})?.method, "terminal.label");
  assert.equal(markUnreadCall(finished, 4, {}), null);
  assert.deepEqual(markUnreadCall(live, 4, { "herdr.seen": "4" }), {
    method: "terminal.label", params: { terminal: "t5", labels: { "herdr.seen": "3" } },
  });
  assert.equal(markUnreadCall({ key: "tui:p1", backend: "tui", id: "p1" }, 4, {}), null);
  // A row whose read carried no `state` is still writable: the guard never invents a refusal.
  assert.equal(markSeenCall({ key: "hc:t5", backend: "hc", id: "t5" }, 4, {})?.method, "terminal.label");
});

test("mark unread lowers one below the turn, and only when it lowers something", () => {
  assert.deepEqual(unreadLabels(4, { "herdr.seen": "4" }), { "herdr.seen": "3" });
  assert.deepEqual(unreadLabels(4, {}), { "herdr.seen": "3" });
  assert.equal(unreadLabels(4, { "herdr.seen": "3" }), null, "already below the turn");
  assert.equal(unreadLabels(0, {}), null, "nothing at turn 0");
  assert.equal(unreadLabels(1, { "herdr.seen": "0" }), null);
});
