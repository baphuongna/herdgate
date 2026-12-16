// Ticket 12, step 4 (and the audit's cells 6–7): the rename dialog's model. The rules it computes are the ones the dialog
// computed inline, kept as one pure function; the state it holds is the instance's, so a write that hangs cannot leave the
// next open disabled (`busy` and `inFlight` used to sit outside the render-phase reseed).
import assert from "node:assert/strict";
import { test } from "node:test";
import { openRenameForm, renameVerdict, type RenameFormRequest } from "../src/lib/client/rename-dialog-model.ts";

const pane = (current: string): RenameFormRequest => ({ kind: "pane", current, submit: async () => ({}) });

test("the field starts on the current name, with no reason shown and no write running", () => {
  const model = openRenameForm(pane("First pane"));
  assert.deepEqual(model.getState(), { kind: "pane", current: "First pane", value: "First pane", error: null, busy: false });
});

test("what Enter does: an empty name is refused, the same name closes without a write, a changed one is sent trimmed", () => {
  assert.deepEqual(renameVerdict("", "First pane"), { kind: "empty" });
  assert.deepEqual(renameVerdict("   ", "First pane"), { kind: "empty" }, "spaces only is still empty");
  assert.deepEqual(renameVerdict("First pane", "First pane"), { kind: "unchanged" });
  assert.deepEqual(renameVerdict("  First pane  ", "First pane"), { kind: "unchanged" }, "trimmed before it is compared");
  assert.deepEqual(renameVerdict("  Build pane ", "First pane"), { kind: "send", label: "Build pane" });
});

test("a reason is shown until the next keystroke, and a refusal keeps the typed name for another try", () => {
  const model = openRenameForm(pane("First pane"));
  model.setValue("");
  model.refuseEmpty();
  assert.deepEqual(model.getState().error, { kind: "empty" });
  assert.equal(model.getState().value, "", "the typed name is kept as it was typed");
  model.setValue("B");
  assert.equal(model.getState().error, null, "typing clears the reason");

  model.beginWrite();
  model.failWrite("label too long for Herdr");
  assert.deepEqual(model.getState().error, { kind: "refused", reason: "label too long for Herdr" });
  assert.equal(model.getState().value, "B", "the backend's refusal keeps the field as the operator left it");
  assert.equal(model.getState().busy, false);
});

test("busy belongs to the open: a write that hangs in one form cannot leave the next one disabled", () => {
  const hung = openRenameForm(pane("First pane"));
  hung.beginWrite();
  assert.equal(hung.getState().busy, true);
  assert.equal(hung.beginWrite(), false, "one write at a time, as the old inFlight ref had it");

  const next = openRenameForm(pane("First pane"));
  assert.equal(next.getState().busy, false, "the next open starts ready to write");
  assert.equal(next.getState().error, null);
  assert.equal(next.getState().value, "First pane");
});

test("close() ends the model: no publish, no further writes", () => {
  const model = openRenameForm(pane("First pane"));
  let heard = 0;
  model.subscribe(() => { heard += 1; });
  model.close();
  model.setValue("after close");
  assert.equal(heard, 0);
  assert.equal(model.getState().value, "First pane");
});
