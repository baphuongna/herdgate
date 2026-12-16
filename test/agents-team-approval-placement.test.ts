// Regression: an approved `lead` ran where the owner confirmed it, not where it was asked for. Confirmed from a
// shell outside any pane (no pane id), it was refused as "a worker does not start workers", because an old
// launch_failed record without a pane id matched `undefined === undefined`; the throw also left the approval
// `approved` with no result. Found on real panes (2026-12-16).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { getApproval, putMember } from "../plugin/agents/server/tables.mjs";
import { teamCommand } from "../plugin/agents/server/team-cli.mjs";
import { DEFAULTS, saveTeams } from "../plugin/agents/server/teams-config.mjs";

const requester = { kind: "unknown", reason: "unrecorded_agent" } as const;
const owner = { kind: "owner", id: "owner" } as const;
const pane = { pane: "wR:p5C", workspace: "wR", tab: "wR:t1", terminal: "term_requester" };

function world(t: test.TestContext) {
  const state = mkdtempSync(join(tmpdir(), "hg-placement-"));
  const store = new Store(databasePath(state));
  t.after(() => { store.close(); rmSync(state, { recursive: true, force: true }); });
  saveTeams(store.db, state, { ...DEFAULTS, enabled: true }, { by: "owner", now: Date.now() });
  const started: { at: unknown; name: string; options: Record<string, unknown> }[] = [];
  const make = (placement: typeof pane | null, fails?: Error): Record<string, unknown> => ({
    placement,
    at: (place: typeof pane) => make(place, fails),
    team: {
      lead: async (name: string, _brief: string, options: Record<string, unknown>) => {
        if (fails) throw fails;
        started.push({ at: placement, name, options });
        return { ok: true, workers: [{ id: "lead-1" }] };
      },
    },
  });
  return { state, db: store.db, started, make };
}

test("an approved lead opens in the requester's pane, whoever confirms it from wherever", async t => {
  const w = world(t);
  const asked = await teamCommand("lead", ["do it"], { name: "docs", kind: "pi" }, { db: w.db, state: w.state, actor: requester, control: w.make(pane) });
  assert.equal(asked.pending, true);
  assert.deepEqual(asked.action.options.placement, pane, "the requester's pane is pinned in the hashed action");
  // The owner confirms from a shell outside Herdr panes: its own controller has no placement.
  const done = await teamCommand("approve", [asked.approval], {}, { db: w.db, state: w.state, actor: owner, control: w.make(null) });
  assert.equal(done.ok, true, done.output);
  assert.equal(getApproval(w.db, asked.approval)?.state, "executed");
  assert.deepEqual(w.started, [{ at: pane, name: "docs", options: { kind: "pi", model: undefined, thinking: undefined, charter: undefined, chooser: "owner" } }]);
});

test("a typed --placement is not an option: only code pins it", async t => {
  const w = world(t);
  const forged = { pane: "w9:p1", workspace: "w9", tab: "w9:t1", terminal: "term_forged" };
  const asked = await teamCommand("lead", ["x"], { name: "docs", placement: forged }, { db: w.db, state: w.state, actor: requester, control: w.make(pane) });
  assert.deepEqual(asked.action.options.placement, pane);
});

test("an approved action that throws is recorded as failed and stays approved", async t => {
  const w = world(t);
  const asked = await teamCommand("lead", ["x"], { name: "docs" }, { db: w.db, state: w.state, actor: requester, control: w.make(pane, new Error("boom: no pane")) });
  const done = await teamCommand("approve", [asked.approval], {}, { db: w.db, state: w.state, actor: owner, control: w.make(null, new Error("boom: no pane")) });
  assert.equal(done.ok, false);
  assert.match(done.output, /boom: no pane/);
  const row = w.db.prepare("SELECT state, result FROM approvals WHERE id = ?").get(asked.approval) as { state: string; result: string | null };
  assert.equal(row.state, "approved");
  assert.match(String(row.result), /boom: no pane/);
});

test("a Lead approved before the charter it waits on is refused without being used up, and names that charter's approval", async t => {
  const w = world(t);
  const charter = JSON.stringify({ goal: "Write the docs", scope: ["docs/**"], out_of_scope: ["code"], done_when: ["docs written"], test: "agents" });
  saveTeams(w.db, w.state, { ...DEFAULTS, enabled: true, test_commands: { agents: "true" } }, { by: "owner", now: Date.now() });
  const askedCharter = await teamCommand("charter", [charter], { name: "docs" }, { db: w.db, state: w.state, actor: requester, control: w.make(pane) });
  const askedLead = await teamCommand("lead", ["do it"], { name: "docs", kind: "pi" }, { db: w.db, state: w.state, actor: requester, control: w.make(pane) });
  assert.equal(askedCharter.pending, true);
  assert.equal(askedLead.pending, true);
  // Found on real panes (2026-12-16): the owner confirmed the Lead first; it ran, failed "No charter", and was spent.
  const early = await teamCommand("approve", [askedLead.approval], {}, { db: w.db, state: w.state, actor: owner, control: w.make(null) });
  assert.equal(early.ok, false);
  assert.match(early.output, new RegExp(`approve ${askedCharter.approval.slice(0, 8)}`));
  assert.equal(getApproval(w.db, askedLead.approval)?.state, "pending", "still there to confirm");
  assert.deepEqual(w.started, []);
  const stored = await teamCommand("approve", [askedCharter.approval], {}, { db: w.db, state: w.state, actor: owner, control: w.make(null) });
  assert.equal(stored.ok, true, stored.output);
  const done = await teamCommand("approve", [askedLead.approval], {}, { db: w.db, state: w.state, actor: owner, control: w.make(null) });
  assert.equal(done.ok, true, done.output);
  assert.equal(w.started.length, 1);
});

test("a Lead approved while its workstream's Lead is still live is refused without being used up; once that one is closed it starts", async t => {
  const w = world(t);
  const charter = JSON.stringify({ goal: "Write the docs", scope: ["docs/**"], out_of_scope: ["code"], done_when: ["docs written"], test: "agents" });
  saveTeams(w.db, w.state, { ...DEFAULTS, enabled: true, test_commands: { agents: "true" } }, { by: "owner", now: Date.now() });
  const askedCharter = await teamCommand("charter", [charter], { name: "docs" }, { db: w.db, state: w.state, actor: requester, control: w.make(pane) });
  assert.equal((await teamCommand("approve", [askedCharter.approval], {}, { db: w.db, state: w.state, actor: owner, control: w.make(null) })).ok, true);
  // The live Lead of docs: its member and its worker, running.
  putMember(w.db, { member: "lead-old-0000", role: "lead", team: "docs", owner: null, name: "docs" });
  w.db.prepare("INSERT INTO workers (id, body) VALUES (?, ?)").run("lead-old-0000", JSON.stringify({ id: "lead-old-0000", role: "lead", status: "idle", createdAt: 1 }));
  const asked = await teamCommand("lead", ["redo it"], { name: "docs", kind: "claude" }, { db: w.db, state: w.state, actor: requester, control: w.make(pane) });
  // Found on real panes (2026-12-16): two such requests ran, failed "already has a live Lead", and were spent.
  const early = await teamCommand("approve", [asked.approval], {}, { db: w.db, state: w.state, actor: owner, control: w.make(null) });
  assert.equal(early.ok, false);
  assert.match(early.output, /lead-old.*still live/);
  assert.equal(getApproval(w.db, asked.approval)?.state, "pending", "still there to confirm");
  assert.deepEqual(w.started, []);
  w.db.prepare("UPDATE workers SET body = ? WHERE id = ?").run(JSON.stringify({ id: "lead-old-0000", role: "lead", status: "closed", createdAt: 1 }), "lead-old-0000");
  const done = await teamCommand("approve", [asked.approval], {}, { db: w.db, state: w.state, actor: owner, control: w.make(null) });
  assert.equal(done.ok, true, done.output);
  assert.equal(w.started.length, 1);
});
