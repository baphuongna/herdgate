// "Worth a look" rows (blueprint §13.6): what a person has to look at, drawn from what the page really
// knows — a pane Herdr could not restore, a pane waiting on an answer, a machine the fleet does not call
// online, a notice. The order is the cost of ignoring the row, and a machine that reported nothing is not
// the same fact as one that said it is away.
import assert from "node:assert/strict";
import { test } from "node:test";
import { compareWorth, milestoneFinding, worthRows } from "../src/lib/client/insights-worth.ts";
import type { Terminal } from "../src/lib/model.ts";

const pane = (key: string, state: string | null, msg?: string): Terminal => ({
  key,
  backend: "hc",
  id: key.split(":")[1] ?? key,
  label: key,
  status: state ? { state: state as NonNullable<Terminal["status"]>["state"], ...(msg ? { msg } : {}) } : null,
  attachable: true,
});

const tr = (key: string) => (key === "kit.worth.waiting" ? "Waiting for your answer" : key);

test("worthRows ranks restore errors over waiting panes over machines and notices", () => {
  const rows = worthRows({
    terminals: [pane("hc:a", "blocked", "Which branch?"), pane("hc:b", "working"), pane("hc:c", "blocked")],
    metaByKey: {},
    restoreErrors: { a: "No restore" },
    notices: [{ id: "n1", badge: "info", title: "Herdr reconnected", text: "Twice today", at: 5 }],
    machines: [{ id: "m1", name: "Second TUI", state: "away" }],
    machinesKnown: true,
    now: 10,
    tr,
  });
  assert.deepEqual(rows.map((r) => [r.kind, r.line]), [
    ["critical", "No restore"],
    // Both waiting panes first, then the machine, then the notice: the machines and notices are `warning`
    // and `note`, so they come after every waiting pane.
    ["warning", "Which branch?"],
    ["warning", "Waiting for your answer"],
    ["warning", "Second TUI"],
    ["note", "Herdr reconnected"],
  ]);
});

test("a machine that never reported is a note, not 'away'; an unconfirmed inventory judges no machine", () => {
  const base = {
    terminals: [] as Terminal[],
    metaByKey: {},
    restoreErrors: {},
    notices: [],
    machines: [{ id: "m1", name: "Quiet" }, { id: "m2", name: "Away", state: "away" }, { id: "m3", name: "Here", state: "online" }],
    now: 1,
    tr,
  };
  const known = worthRows({ ...base, machinesKnown: true });
  assert.deepEqual(known.map((r) => [r.line, r.kind]), [["Away", "warning"], ["Quiet", "note"]],
    "online is not a finding; no state at all is only a note");
  assert.deepEqual(known[0]?.detail, "away", "a machine that said its state says which one");
  assert.equal(known[1]?.detail, undefined, "a machine with no state has no state to name");
  assert.deepEqual(worthRows({ ...base, machinesKnown: false }), [], "an unconfirmed inventory proves nothing");
});

test("a row names the pane it is about, so only those rows get an action", () => {
  const rows = worthRows({
    terminals: [pane("hc:a", "blocked", "Which branch?")],
    metaByKey: { "hc:a": { key: "hc:a", name: "pi-worker" } },
    restoreErrors: { gone: "Pane retired by the backend" },
    notices: [{ id: "n1", badge: "info", title: "Reconnected", text: "…", terminalKey: "hc:a", at: 2 }],
    machines: [],
    machinesKnown: true,
    now: 3,
    tr,
  });
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.equal(byId["blocked-hc:a"]?.paneKey, "hc:a");
  assert.equal(byId["blocked-hc:a"]?.detail, "pi-worker", "the second line names the pane");
  assert.equal(byId["restore-gone"]?.paneKey, undefined, "a pane not in this snapshot is named by its reason only");
  assert.equal(byId["notice-n1"]?.paneKey, "hc:a", "a notice about a pane can open it");
});

test("the second line names the pane's host only while several hosts are connected", () => {
  const input = {
    terminals: [pane("1:hc:a", "blocked", "Which branch?")],
    metaByKey: { "1:hc:a": { key: "1:hc:a", name: "pi-worker" } },
    restoreErrors: {},
    notices: [],
    machines: [],
    machinesKnown: true,
    now: 1,
    tr,
  };
  assert.equal(worthRows(input)[0]?.detail, "pi-worker", "one host: naming it is noise");
  assert.equal(worthRows({ ...input, where: () => "Second TUI" })[0]?.detail, "pi-worker · Second TUI");
});

// A milestone's own word decides whether it is a finding. The mapping is explicit, not a fuzzy match: a
// release step that passed and a status this build has never seen are both "not a finding", because a
// "worth a look" that lists everything is not a filter.
test("milestoneFinding reads Herdr's own status words, and nothing else", () => {
  assert.equal(milestoneFinding("failed"), "critical", "a failed verify lost a suite");
  assert.equal(milestoneFinding("reject"), "critical", "a rejected verdict lost the work");
  assert.equal(milestoneFinding("Reject"), "critical", "the wire's casing is not a second word");
  assert.equal(milestoneFinding("partial"), "warning");
  assert.equal(milestoneFinding("defer"), "warning");
  assert.equal(milestoneFinding("need evidence"), "warning");
  for (const fine of ["verified", "accept", "open", "pass", "recorded", null, "", "something new"]) {
    assert.equal(milestoneFinding(fine), null, `${JSON.stringify(fine)} is not a finding`);
  }
});

// Two tabs of one view must not order the same fact differently. Milestones builds its rows from the
// milestone wire, so it ranks with the same exported comparator — this pins the rule both use.
test("compareWorth ranks by cost of ignoring, then newest first", () => {
  const rows = [
    { kind: "note" as const, at: 100 },
    { kind: "critical" as const, at: 50 },
    { kind: "warning" as const, at: 90 },
    { kind: "critical" as const, at: 80 },
  ];
  assert.deepEqual([...rows].sort(compareWorth).map((r) => [r.kind, r.at]), [
    ["critical", 80], ["critical", 50], ["warning", 90], ["note", 100],
  ]);
});
