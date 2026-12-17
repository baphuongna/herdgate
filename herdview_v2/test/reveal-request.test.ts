// learn-orca-paseo-3 ticket 03: the reveal request store (`ui/chat/reveal-request.ts`) — the part that is not the hook.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clearRevealEntry, pendingReveal, requestRevealEntry } from "../src/ui/chat/reveal-request.ts";

test("a request is pending until served; a later request for the same entry replaces the earlier one with a new sequence", () => {
  assert.equal(pendingReveal(), null);
  requestRevealEntry("a:12");
  assert.deepEqual(pendingReveal(), { id: "a:12", pane: null, seq: 1 }, "no pane named: any chat may serve it");
  clearRevealEntry(0);
  assert.deepEqual(pendingReveal(), { id: "a:12", pane: null, seq: 1 }, "clearing another sequence leaves it");
  requestRevealEntry("a:12", "tui:w1:p1");
  assert.deepEqual(pendingReveal(), { id: "a:12", pane: "tui:w1:p1", seq: 2 }, "the pane travels with the entry");
  clearRevealEntry(2);
  assert.equal(pendingReveal(), null);
  requestRevealEntry("");
  assert.equal(pendingReveal(), null, "an empty id is not a request");
});
