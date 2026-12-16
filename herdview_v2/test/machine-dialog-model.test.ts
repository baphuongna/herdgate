// Ticket 12, step 4 (and the audit's cells 8–10): the machine dialog's model. The one that matters most: after an add has
// settled and its identity is on screen, a rename request must never draw that identity panel — the old code kept `added`
// outside the mode and let it outrank it in the body and the footer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BLANK_MACHINE_DRAFT, openMachineForm } from "../src/lib/client/machine-dialog-model.ts";
import type { HcMachineView } from "../src/lib/client/s6-machines-rpc.ts";

const rohan: HcMachineView = {
  name: "rohan", target: "can@10.0.0.7:2222", id: "core-1", host: "rohan.example", version: "0.1.21",
  state: "connected", session: null, sinceMs: null, temporary: false, via: false, why: null,
  keepsRunningAfterLogout: true, logoutLingerUser: "can",
};

test("add: the draft starts blank, and what is typed is the instance's own — a second open cannot inherit it", () => {
  const first = openMachineForm({ mode: "add" });
  assert.deepEqual(first.getState().draft, BLANK_MACHINE_DRAFT);
  assert.equal(first.getState().phase, "form");
  first.setDraft({ ...BLANK_MACHINE_DRAFT, target: "can@10.0.0.9", temporary: true });

  const second = openMachineForm({ mode: "add" });
  assert.deepEqual(second.getState().draft, BLANK_MACHINE_DRAFT, "one open's draft never reaches the next");
  assert.deepEqual(first.getState().draft.target, "can@10.0.0.9", "and the first is untouched by the second");
});

test("after machine.add answered, the identity panel is a phase of the add form — and a rename request can never reach it", () => {
  const add = openMachineForm({ mode: "add" });
  add.setAdded(rohan);
  assert.equal(add.getState().phase, "added");
  assert.equal(add.getState().added?.name, "rohan");

  const rename = openMachineForm({ mode: "rename", machine: rohan });
  assert.equal(rename.getState().phase, "form", "a rename opens on its own form");
  assert.equal(rename.getState().added, null);
  rename.setAdded(rohan);
  assert.equal(rename.getState().phase, "form", "and an identity answer cannot take the rename form's place");
  assert.equal(rename.getState().added, null);

  const remove = openMachineForm({ mode: "remove", machine: rohan });
  remove.setAdded(rohan);
  assert.equal(remove.getState().phase, "form", "nor the remove ask's");
});

test("the rename field starts empty and the machine comes from the request, not from a previous instance", () => {
  const add = openMachineForm({ mode: "add" });
  add.setNewName("left over from an add");
  const rename = openMachineForm({ mode: "rename", machine: rohan });
  assert.equal(rename.getState().newName, "");
  assert.equal(rename.getState().machine?.name, "rohan", "the name drawn as the field's placeholder comes from the snapshot");
  rename.setNewName("rohan2");
  assert.equal(rename.getState().newName, "rohan2");
});

test("one write at a time: beginWrite answers false while one runs, and a refusal keeps its words", () => {
  const model = openMachineForm({ mode: "add" });
  assert.equal(model.beginWrite(), true);
  assert.equal(model.getState().busy, true);
  assert.equal(model.beginWrite(), false, "the old inFlight ref, as a value");
  model.failWrite("hc says no");
  assert.deepEqual([model.getState().busy, model.getState().error], [false, "hc says no"]);
  assert.equal(model.beginWrite(), true, "a refused write can be tried again");
  model.endWrite();
  assert.equal(model.getState().busy, false);
  assert.equal(model.getState().error, null, "starting a write clears the last refusal");
});

test("close() ends the model: nothing a later call writes reaches it", () => {
  const model = openMachineForm({ mode: "add" });
  let heard = 0;
  model.subscribe(() => { heard += 1; });
  model.close();
  model.setDraft({ ...BLANK_MACHINE_DRAFT, name: "after close" });
  model.setAdded(rohan);
  assert.equal(heard, 0);
  assert.equal(model.getState().draft.name, "");
  assert.equal(model.getState().phase, "form");
});
