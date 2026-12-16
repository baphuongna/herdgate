// learn-12: the delegate form as a plain model (ticket 12). Every assertion is one of the lifecycle rules the audit
// found violated in `DelegateDialog` — state with no reset on open, and a parent re-read from the live fleet.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyOptions, applyParent, canSubmit, close, openDelegateForm, setBranch, setBrief, setMode, setModel, setThinking,
  submit, thinkingOptionsOf, toggleSpace, toggleWorktree,
  holdUp,
} from "../src/lib/client/delegate-model.ts";
import type { Terminal } from "../src/lib/model.ts";

const pane = (key: string, label: string): Terminal => ({
  key, backend: "tui", id: key.split(":")[1] ?? key, label, status: null, attachable: false,
  workspaceId: "w1", tabId: "t1",
});

test("an open starts from the declared defaults", () => {
  const form = openDelegateForm({ parent: pane("tui:p1", "alpha") });
  const state = form.getState();
  assert.equal(state.mode, "advisor");
  assert.equal(state.brief, "");
  assert.equal(state.worktree, false);
  assert.equal(state.branch, "");
  assert.equal(state.base, "");
  assert.equal(state.space, false);
  assert.equal(state.keep, false);
  assert.equal(state.model, "");
  assert.equal(state.thinking, "");
  assert.equal(state.busy, false);
  assert.equal(state.resolution, "idle", "the pane's terminal id has not been read yet");
});

test("close ends the form: a reopen does not carry the previous mode, model, thinking, branch, space or keep", () => {
  const form = openDelegateForm({ parent: pane("tui:p1", "alpha") });
  setMode(form, "committee");
  setModel(form, "provider/model-x");
  setThinking(form, "high");
  toggleWorktree(form, true);
  setBranch(form, "feat/x");
  toggleSpace(form, true);
  setBrief(form, "half typed");
  close(form);
  // `DelegateDialog.tsx:39-48` held these ten values in `useState` and cleared only the brief, only after a
  // successful send (`:73`): a reopen showed the previous workflow's shape with an empty text.
  const state = openDelegateForm({ parent: pane("tui:p1", "alpha") }).getState();
  assert.equal(state.mode, "advisor");
  assert.equal(state.model, "");
  assert.equal(state.thinking, "");
  assert.equal(state.worktree, false);
  assert.equal(state.branch, "");
  assert.equal(state.space, false);
  assert.equal(state.keep, false);
  assert.equal(state.brief, "");
});

test("the pane the form was opened for is captured, and a late terminal id does not change it", () => {
  const form = openDelegateForm({ parent: pane("tui:p1", "alpha") });
  assert.equal(form.getState().parent?.label, "alpha");
  assert.equal(form.getState().parent?.paneId, "p1");
  // The ids the request carries come from the capture, not from whatever is focused when Submit is pressed
  // (`DelegateDialog.tsx:50-51,61` re-read `parent` and the host's meta on every render).
  applyParent(form, "herdr-terminal-9");
  const state = form.getState();
  assert.equal(state.parent?.label, "alpha", "the captured label stands");
  assert.equal(state.parent?.paneId, "p1", "and the captured pane");
  assert.equal(state.parent?.terminalId, "herdr-terminal-9", "only the late id is filled in");
  assert.equal(state.resolution, "complete");
  setBrief(form, "ship it");
  const request = submit(form);
  assert.deepEqual(request?.parent, { pane: "p1", workspace: "w1", terminal: "herdr-terminal-9", tab: "t1" });
});

test("submit is refused until the pane's terminal id arrives, and sets busy from the first press", () => {
  const form = openDelegateForm({ parent: pane("tui:p1", "alpha") });
  setBrief(form, "ship it");
  assert.equal(canSubmit(form.getState()), false, "no terminal id, no delegate");
  assert.equal(submit(form), null);
  applyParent(form, "herdr-terminal-9");
  assert.equal(canSubmit(form.getState()), true);
  assert.ok(submit(form));
  assert.equal(form.getState().busy, true, "L9: a second press cannot go out");
  assert.equal(submit(form), null);
});

test("applyOptions after a pick keeps the pick and the label it was picked under", () => {
  const form = openDelegateForm({ parent: pane("tui:p1", "alpha") });
  setThinking(form, "high", "High effort");
  setModel(form, "provider/model-x", "Model X");
  // A roster that arrives late, naming neither: `DelegateDialog.tsx:127-133` rebuilt its levels from a literal list
  // every render, so the display had no memory of the pick at all.
  applyOptions(form, {
    models: [{ value: "provider/model-y", label: "Model Y" }],
    thinking: [{ value: "low", label: "Low effort" }],
  });
  const state = form.getState();
  assert.equal(state.thinking, "high", "the pick is still the pick");
  assert.equal(state.model, "provider/model-x");
  assert.deepEqual(thinkingOptionsOf(state), [{ value: "low", label: "Low effort" }, { value: "high", label: "High effort" }],
    "and it is still drawn, with the label captured at the pick");
  assert.equal(submit(form), null, "still not submittable without the pane's terminal id");
});

test("a worktree branch is checked in the model, and only when the box is ticked", () => {
  const form = openDelegateForm({ parent: pane("tui:p1", "alpha") });
  applyParent(form, "herdr-terminal-9");
  setBrief(form, "ship it");
  setBranch(form, "bad branch name");
  assert.equal(canSubmit(form.getState()), true, "an unticked box sends no branch");
  toggleWorktree(form, true);
  assert.equal(canSubmit(form.getState()), false);
  setBranch(form, "feat/x");
  assert.equal(canSubmit(form.getState()), true);
  assert.equal(submit(form)?.branch, "feat/x");
});

test("holdUp names why submit waits: no pane, a herdr-core pane that has no Herdr id coming, the id on its way, then nothing", () => {
  const none = openDelegateForm({ parent: null });
  assert.equal(holdUp(none.getState()), "no-parent");
  const core = openDelegateForm({ parent: { ...pane("hc:h1", "deploy"), backend: "hc" } });
  assert.equal(holdUp(core.getState()), "core-host", "herdr-core's inventory has no terminal id: no wait ends");
  const form = openDelegateForm({ parent: pane("tui:p1", "kit-first") });
  assert.equal(holdUp(form.getState()), "pending");
  applyParent(form, "term-p1");
  assert.equal(holdUp(form.getState()), null);
  assert.equal(canSubmit(form.getState()), false, "a ready form still waits for its brief");
});
