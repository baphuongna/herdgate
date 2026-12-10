/*
 * Slice S7a, A03 and F39: what the peek may read, and what the outcome badge may claim.
 *
 * The peek is a reading: `pane.read` on the Herdr TUI or `terminal.read` on herdr-core, never an attach
 * — an attach could resize or take the pane's focus, and A03 is explicitly "look, come back". The
 * outcome badge's only source is the pane's reported status, so the assertions are about the cases
 * where it must stay silent: no status, an inventory that is not current, an unknown state.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { fromHcRead, statusOf } from "../src/lib/model.ts";
import { compareScroll, knownState, outcomeOf, outcomeWordKeyOf, peekReadParams, scrollMark } from "../src/lib/client/s7-prefs.ts";
import { classify } from "../src/lib/protocol/hv.ts";

test("the peek's two reads are both classified as reads, so scope never makes them writes", () => {
  assert.equal(classify("tui", peekReadParams("tui", "wR:p1").method), "read");
  assert.equal(classify("hc", peekReadParams("hc", "term_1").method), "read");
  // And the peek never names an attach, a resize or a send.
  const params = [peekReadParams("tui", "wR:p1"), peekReadParams("hc", "term_1")];
  for (const { method, params: body } of params) {
    assert.equal(/^(?:pane\.(?:resize|focus|send_|send_text|send_keys|send_input)|terminal\.(?:send|keys|kill|run|label|rm))/.test(method), false, method);
    assert.equal(Object.keys(body).some((key) => /^(?:cols|rows|focused|data|text|keys)$/.test(key)), false, `${method} carries no write field`);
  }
});

test("a scroll reading is the pane's own number when Herdr reports it, otherwise this page's and labelled so", () => {
  const herdr = scrollMark({ herdrOffset: 0, localOffset: 900 });
  assert.equal(herdr.origin, "herdr");
  assert.equal(herdr.offset, 0, "zero is a real offset, not a missing one");
  assert.match(compareScroll(herdr, herdr).text, /Herdr scroll offset 0/);
  const local = scrollMark({ localOffset: 0 });
  assert.equal(local.origin, "local");
  assert.match(compareScroll(local, local).text, /this page's scroll position \(local, not Herdr's\)/);
  assert.equal(compareScroll({ origin: "none", offset: null }, local).preserved, null, "an unmeasurable pane says so");
});

test("herdr-core's read answer keeps its completeness note", () => {
  assert.deepEqual(fromHcRead({ text: "hello", complete: true }), { text: "hello", complete: true });
  assert.deepEqual(fromHcRead({ text: "cut", complete: false, how: "last 200 lines", why: "scrollback" }),
    { text: "cut", complete: false, how: "last 200 lines", why: "scrollback" });
  assert.equal(fromHcRead({ complete: true }), null, "no text is no view");
  assert.equal(fromHcRead("nope"), null);
});

// ---- F39 ----

const status = (state: string, extra: Record<string, unknown> = {}) => statusOf({ state, ...extra });

test("the outcome badge says nothing it cannot source: no status, unknown state, unconfirmed inventory", () => {
  const base = { confirmed: true, now: 10_000, since: 4_000 };
  assert.equal(outcomeOf({ ...base, status: null }), null, "no reported status draws no badge");
  assert.equal(outcomeOf({ ...base, status: status("unknown") }), null, "`unknown` is not a state to claim");
  assert.equal(outcomeOf({ ...base, confirmed: false, status: status("working") }), null, "a stale inventory claims no result");
  assert.equal(outcomeOf({ ...base, status: status("idle", { msg: "" }) })?.wordKey, "pane.lane.idle");
});

test("every reported state becomes a word, and 'Finished' only follows a working → at-rest edge", () => {
  const base = { confirmed: true, now: 10_000, since: 4_000 };
  const working = outcomeOf({ ...base, status: status("working", { msg: "auditing" }) });
  assert.equal(working?.wordKey, "pane.lane.running");
  assert.equal(working?.detail, "auditing", "the agent's own message, verbatim");
  assert.equal(working?.tone, "info");

  const waiting = outcomeOf({ ...base, status: status("blocked") });
  assert.equal(waiting?.wordKey, "pane.lane.waiting");
  assert.equal(waiting?.detail, "waiting 4s", "no message means the badge only reports how long");
  assert.equal(waiting?.tone, "warning");

  assert.equal(outcomeOf({ ...base, status: status("done") })?.wordKey, "pane.lane.done");
  // idle with no edge this page watched is "rảnh" (its own lane), not a finished turn.
  assert.equal(outcomeOf({ ...base, status: status("idle") })?.wordKey, "pane.lane.idle");
  // idle after a working edge this page watched is the finished turn — an edge this page saw, so sourced.
  assert.equal(outcomeOf({ ...base, status: status("idle"), restedAt: 9_000 })?.wordKey, "pane.lane.done");
  assert.match(outcomeOf({ ...base, status: status("idle"), restedAt: 9_000 })?.detail ?? "", /at rest after 1s/);
});

test("the badge's words are the pane's, never a verdict on a command's output", () => {
  const words = new Set<string>();
  for (const state of ["working", "blocked", "done", "idle"]) {
    const badge = outcomeOf({ confirmed: true, now: 1_000, since: 0, status: status(state) });
    if (badge) words.add(badge.wordKey);
  }
  assert.deepEqual([...words].sort(), ["pane.lane.done", "pane.lane.idle", "pane.lane.running", "pane.lane.waiting"], "the pane lanes' own keys, nothing else");
  // There is no "sent", "ok", "success" or "failed" word the badge could claim from output.
  for (const banned of ["Sent", "OK", "Success", "Failed", "Passed"]) assert.equal(words.has(banned), false, banned);
  // D05: the plain-text fallback is the same table — a reported state is its lane, no state is "chưa biết".
  assert.equal(outcomeWordKeyOf("blocked"), "pane.lane.waiting");
  assert.equal(outcomeWordKeyOf("bogus"), "pane.lane.unknown");
  assert.equal(outcomeWordKeyOf(null), "pane.lane.unknown");
  assert.equal(knownState("blocked"), "blocked");
  assert.equal(knownState("bogus"), null);
});
