// Ticket 12, step 4 (and the audit's cells 1–5): the New… dialog's model — built once from a snapshot, with the host's
// late answer applied as a value. The model test is the proof the ticket asks for: the user's in-progress input and pick
// survive data that arrives after the open, "the host has not answered" is state, and Create is refused with a reason
// instead of throwing at submit time.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyHostState, openNewForm, resolutionOf,
  type NewHostOutlook,
} from "../src/lib/client/new-dialog-model.ts";

/** A host the dialog was opened on while the bridge was still connecting: nothing asked, nothing known. */
const asking: NewHostOutlook = {
  hostId: "local", status: "connecting", canAct: true,
  spaces: 0, canSplit: false, tuiOnline: false, hcOnline: false,
  resolution: resolutionOf("connecting", false),
};

/** The same host once its hello landed: three spaces, a splittable Herdr pane in front, both backends online. */
const answered: NewHostOutlook = {
  hostId: "local", status: "online", canAct: true,
  spaces: 3, canSplit: true, tuiOnline: true, hcOnline: true,
  resolution: "complete",
};

const kinds = (model: ReturnType<typeof openNewForm>) => model.getState().options.map((option) => option.value);

test("resolutionOf: a silent transport is idle, one that is dialling is pending, and only an online host that said hello is complete", () => {
  assert.equal(resolutionOf("idle", false), "idle");
  assert.equal(resolutionOf("offline", false), "idle");
  assert.equal(resolutionOf("connecting", false), "pending");
  assert.equal(resolutionOf("reconnecting", false), "pending");
  assert.equal(resolutionOf("online", false), "pending", "online without a hello is still waiting for the answer");
  assert.equal(resolutionOf("online", true), "complete");
});

test("opened on a host that has not answered: Space only, Create off with its reason; the answer widens the kinds, re-seeds the unpicked kind, and leaves the typed text alone", () => {
  const model = openNewForm({ ...asking, view: "workbench" });
  const before = model.getState();
  assert.deepEqual(kinds(model), ["space", "tab"], "nothing is known about this host: no split, no worktree, no terminal");
  assert.equal(before.kind, "space", "defaultKind on an empty host: a Space comes first");
  assert.equal(before.canSubmit, false);
  assert.equal(before.refusal, "shell.new.waitingHost", "Create says it is waiting, it does not fail at submit time");

  model.setLabel("typed before the host answered");
  model.setCwd("/work/alpha");

  applyHostState(model, answered);
  const after = model.getState();
  assert.equal(after.label, "typed before the host answered", "late host data never touches what the user typed");
  assert.equal(after.cwd, "/work/alpha");
  assert.deepEqual(kinds(model), ["space", "tab", "pane", "worktree", "terminal"]);
  assert.equal(after.kind, "pane", "the seed is re-derived once, from the host's real answer (Workbench + a splittable pane)");
  assert.equal(after.resolution, "complete");
  assert.equal(after.canSubmit, true);
  assert.equal(after.refusal, null);
});

test("a picked kind is never re-seeded by a later answer, and its label survives the host dropping it", () => {
  const model = openNewForm({ ...asking, view: "machines" });
  model.setKind("terminal");
  applyHostState(model, answered);
  assert.equal(model.getState().kind, "terminal", "the operator's pick outranks the seed");

  applyHostState(model, { ...answered, hcOnline: false });
  const state = model.getState();
  assert.equal(state.kind, "terminal", "the pick keeps its value when the host stops offering it");
  assert.deepEqual(state.options.at(-1), { value: "terminal", label: "shell.new.terminal" }, "and keeps the label it was picked with");
  assert.equal(state.canSubmit, false);
  assert.equal(state.refusal, "shell.new.kindGone", "Create says why instead of failing, and the field set stays drawn");
});

test("a tab with no space to land in is refused with the reason, not thrown at submit", () => {
  const model = openNewForm({ ...asking, view: "workbench" });
  applyHostState(model, { ...answered, spaces: 0, canSplit: false });
  assert.equal(model.getState().kind, "space", "an empty Explorer still seeds Space");
  model.setKind("tab");
  assert.equal(model.getState().refusal, "explorer.emptyNothingBody");
  assert.equal(model.getState().canSubmit, false);
});

test("submit goes only to the host the dialog opened on", () => {
  const model = openNewForm({ ...answered, view: "workbench" });
  assert.equal(model.getState().canSubmit, true);
  applyHostState(model, { ...answered, hostId: "cloud:gate.example:dev-1" });
  const state = model.getState();
  assert.equal(state.openedHost, "local", "the host captured at open is the only target");
  assert.equal(state.canSubmit, false);
  assert.equal(state.refusal, "explorer.creationStale");
});

test("L9: the submit disables at once and a failure keeps its words; close() ends the model, so a late answer changes nothing", () => {
  const model = openNewForm({ ...answered, view: "machines" });
  model.beginSubmit();
  assert.equal(model.getState().busy, true);
  assert.equal(model.getState().canSubmit, false, "no second submit while the first runs");
  model.failSubmit("hc refused the split");
  assert.deepEqual([model.getState().busy, model.getState().error], [false, "hc refused the split"]);

  let heard = 0;
  model.subscribe(() => { heard += 1; });
  model.close();
  applyHostState(model, asking);
  model.setLabel("after close");
  assert.equal(heard, 0, "a closed model publishes nothing");
  assert.equal(model.getState().label, "", "and nothing of the next open's business can be written into it");
});
