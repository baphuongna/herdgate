/* Phần thuần của màn Agents (ticket 08): kế hoạch trả lời ba kiểu, dấu "đã xử lý", thẻ quyết định. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { decisionOf, dismissalKey, heldWhileRechecking, planReply, REPLY_KINDS } from "../src/components/agents/agents-model.ts";

test("three reply kinds, in the composer's order", () => {
  assert.deepEqual([...REPLY_KINDS], ["shell", "text", "key"]);
});

test("a shell reply is one line with Enter; trailing newlines are dropped", () => {
  assert.deepEqual(planReply("shell", "yes\n\n"), { via: "line", text: "yes" });
});

test("a text reply is pasted raw, without Enter", () => {
  assert.deepEqual(planReply("text", "draft"), { via: "paste", text: "draft" });
});

test("a key reply names keys: known labels expand, unknown words pass through", () => {
  const plan = planReply("key", "Enter y");
  assert.equal(plan?.via, "keys");
  assert.ok(plan && plan.via === "keys" && plan.keys.length >= 2 && plan.keys.includes("y"));
});

test("an empty reply plans nothing, whatever the kind", () => {
  for (const kind of REPLY_KINDS) assert.equal(planReply(kind, "  \n"), null);
});

test("the handled mark is tied to this wait: another message is another wait", () => {
  const base = { key: "tui:p1", status: { state: "blocked", msg: "Run it?" } };
  assert.notEqual(dismissalKey(base), dismissalKey({ ...base, status: { state: "blocked", msg: "Delete it?" } }));
  assert.equal(dismissalKey({ key: "tui:p1", status: null }), "tui:p1|none|");
});

test("a decision card carries the pane's own question and at most five quick replies", () => {
  const card = decisionOf({ key: "tui:p1", title: "pi · Ecom", msg: "Run it?" }, ["yes", "no", "a", "b", "c", "d"], "fallback");
  assert.equal(card.id, "tui:p1");
  assert.equal(card.question, "Run it?");
  assert.equal(card.task, "pi · Ecom");
  assert.equal(card.options?.length, 5);
  assert.equal(decisionOf({ key: "k", title: "t" }, [], "fallback").question, "fallback");
});

test("a source being re-read keeps the last confirmed rows as re-checking; a lost connection or an Offline machine does not", () => {
  // hc `events_lost` makes the source stale at once while the connection stays up: the rows stay (the empty flash).
  assert.equal(heldWhileRechecking("stale", "online", "Online"), true);
  assert.equal(heldWhileRechecking("stale", "online", "Unverified"), true);
  // A structural event: every row stays, not only the waiting ones the roster re-checks.
  assert.equal(heldWhileRechecking("revalidating", "online", "Unverified"), true);
  // Nothing to hold: a current source opens its rows; one never confirmed or gone has none to keep.
  for (const inventory of ["current", "pending", "offline", "unavailable"] as const) assert.equal(heldWhileRechecking(inventory, "online", "Online"), false);
  // The connection is down: that is the offline state, not a re-read.
  for (const status of ["reconnecting", "offline", "connecting", "idle"] as const) assert.equal(heldWhileRechecking("stale", status, "Online"), false);
  assert.equal(heldWhileRechecking("stale", "online", "Offline"), false, "a machine reported Offline");
  assert.equal(heldWhileRechecking("stale", "online", undefined), false, "not in the roster (no id, or a source the host lacks)");
});
