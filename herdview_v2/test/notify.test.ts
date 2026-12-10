// S3c — notify.ts: the sentence a failure gets, and the 10 s dedupe that keeps one glitch from
// becoming a stack of identical toasts. The sink is faked (the real one is the kit's Toaster,
// which needs a browser); everything else here is the module's own pure code.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  admit,
  emptyDedupe,
  notifyError,
  notifyOk,
  notifyText,
  setToastSink,
  type NotifyToast,
} from "../src/lib/client/notify.ts";

const failure = (message: string, code?: string): Error =>
  code === undefined ? new Error(message) : Object.assign(new Error(message), { code });

test("a failure's sentence: its own code first, then a known message, then the generic", () => {
  assert.equal(notifyText(failure("pane.split did not answer", "timeout")), "That took too long");
  assert.equal(notifyText(failure("Timed out waiting for pane.split")), "That took too long");
  assert.equal(notifyText(failure("pane.send_input needs scope act", "act_required")),
    "This view is read-only. Reconnect with control to run that.");
  assert.equal(notifyText(failure("nope", "operator_method_denied")), "This endpoint does not allow that action.");
  assert.equal(notifyText(failure("backend said no")), "Could not do that");
  assert.equal(notifyText("a bare string"), "Could not do that");
  assert.equal(notifyText(failure("x"), "error.generic"), "Could not do that");
});

test("a caller's own sentence wins over the failure's code", () => {
  assert.equal(notifyText(failure("anything", "timeout"), "notify.offline"), "The connection is down.");
});

test("the dedupe window: one sentence, one toast, for ten seconds", () => {
  const state = emptyDedupe();
  assert.equal(admit(state, "Could not do that", 1_000), true, "the first sighting shows");
  assert.equal(admit(state, "Could not do that", 4_000), false, "a repeat inside 10 s is silent");
  assert.equal(admit(state, "Another sentence", 4_000), true, "a different sentence still shows");
  assert.equal(admit(state, "Could not do that", 11_000), true, "after the window it may show again");
  assert.deepEqual([...state.shownAt.keys()].sort(), ["Another sentence", "Could not do that"], "the live window holds the recent sentences");
  assert.equal(admit(state, "first", 11_000), true);
  assert.equal(admit(state, "late", 15_000), true);
  assert.equal(state.shownAt.has("Another sentence"), false, "an entry older than the window is pruned");
  assert.equal(state.shownAt.has("first"), true, "…but one inside it stays");
});

test("notifyError pushes one danger toast with the action; notifyOk one ok toast", () => {
  const seen: NotifyToast[] = [];
  setToastSink((toast) => { seen.push(toast); });
  const retry = { label: "Retry", onSelect: () => {} };
  assert.equal(notifyError(failure("backend said no"), { action: retry }), true);
  assert.equal(notifyError(failure("another failure"), { action: retry }), false, "the same sentence is deduped");
  assert.deepEqual(seen, [{ tone: "danger", message: "Could not do that", action: retry }]);
  assert.equal(notifyOk("Copied"), true);
  assert.deepEqual(seen.at(-1), { tone: "ok", message: "Copied" }, "an ok toast carries no action");
  assert.equal(notifyError(null), false, "no sink change: the generic sentence is still the same one, still deduped");
  setToastSink(null);
});
