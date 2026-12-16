// The owner lends approve/reject to one agent process for a while (owner's word, 2026-12-16: "khi test thì bạn tự
// duyệt được luôn"). Enforced by code: granted only from the owner's own shell, bound to a pid and its start time,
// with an end; a /herd typed in a pane still confirms nothing.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { resolveCaller } from "../plugin/agents/server/identity.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { activeApprovers, getApproval } from "../plugin/agents/server/tables.mjs";
import { actorOf } from "../plugin/agents/server/team.mjs";
import { teamCommand } from "../plugin/agents/server/team-cli.mjs";
import { DEFAULTS, saveTeams } from "../plugin/agents/server/teams-config.mjs";

const owner = { kind: "owner", id: "owner" } as const;
const agent = { kind: "unknown", reason: "unrecorded_agent" } as const;

function world(t: test.TestContext) {
  const state = mkdtempSync(join(tmpdir(), "hg-approver-"));
  const store = new Store(databasePath(state));
  t.after(() => { store.close(); rmSync(state, { recursive: true, force: true }); });
  saveTeams(store.db, state, { ...DEFAULTS, enabled: true }, { by: "owner", now: Date.now() });
  const run = (actor: any, command: string, positionals: string[], options: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
    teamCommand(command, positionals, options, { db: store.db, state, actor, control: null, ...extra });
  return { state, db: store.db, run };
}

// A pane: init → the agent (claude, granted or not) → its shell → this command.
const stats: Record<number, { pid: number; ppid: number; start: string; comm: string }> = {
  1: { pid: 1, ppid: 0, start: "1", comm: "systemd" },
  700: { pid: 700, ppid: 1, start: "s700", comm: "claude" },
  701: { pid: 701, ppid: 700, start: "s701", comm: "bash" },
  702: { pid: 702, ppid: 701, start: "s702", comm: "node" },
};
const readStat = (pid: number) => stats[pid] ?? null;

test("approver: only the owner grants; the granted process approves and rejects as the owner, recorded as delegated", async t => {
  const w = world(t);
  assert.equal((await w.run(agent, "approver", ["grant"], { pid: "700" })).ok, false, "an agent does not grant itself");
  const granted = await w.run(owner, "approver", ["grant"], { pid: "700", hours: "2" }, { readStat });
  assert.equal(granted.ok, true, granted.output);
  const caller = resolveCaller({ pid: 702, readStat, env: {}, delegates: activeApprovers(w.db) });
  assert.equal(caller.kind, "unknown", "still not the owner");
  const actor = actorOf(w.db, caller);
  assert.ok((actor as any).delegate);
  // What it asks is still queued (it is not the owner)…
  const asked = await w.run(actor, "config", ["set", "quotas.peers_per_lead", "3"]);
  assert.equal(asked.pending, true);
  // …and it confirms it itself.
  const done = await w.run(actor, "approve", [asked.approval]);
  assert.equal(done.ok, true, done.output);
  assert.equal(getApproval(w.db, asked.approval)?.decidedVia, "delegate");
  const other = await w.run(agent, "config", ["set", "quotas.peers_per_lead", "4"]);
  assert.equal((await w.run(actor, "reject", [other.approval])).ok, true);
  // A /herd typed in a pane confirms nothing, delegated or not.
  const again = await w.run(agent, "config", ["set", "quotas.peers_per_lead", "5"]);
  assert.equal((await w.run(actor, "approve", [again.approval], {}, { via: "herd" })).ok, false);
  // It cannot pass the grant on.
  assert.equal((await w.run(actor, "approver", ["grant"], { pid: "701" }, { readStat })).ok, false);
});

test("approver: a grant binds the process's start time, ends on time, and is revoked by the owner", async t => {
  const w = world(t);
  assert.equal((await w.run(owner, "approver", ["grant"], { pid: "700", hours: "30" }, { readStat })).ok, false, "at most 24 hours");
  assert.equal((await w.run(owner, "approver", ["grant"], { pid: "999" }, { readStat })).ok, false, "no such process");
  const at = Date.now();
  assert.equal((await w.run(owner, "approver", ["grant"], { pid: "700", hours: "1" }, { readStat, now: at })).ok, true);
  // A new process under the same pid (a reboot, a restart) is not the one granted.
  const reused = (pid: number) => pid === 700 ? { ...stats[700], start: "other" } : readStat(pid);
  assert.equal(resolveCaller({ pid: 702, readStat: reused, env: {}, delegates: activeApprovers(w.db) }).delegate, undefined);
  assert.ok(resolveCaller({ pid: 702, readStat, env: {}, delegates: activeApprovers(w.db, at + 59 * 60_000) }).delegate);
  assert.equal(resolveCaller({ pid: 702, readStat, env: {}, delegates: activeApprovers(w.db, at + 61 * 60_000) }).delegate, undefined, "ended");
  assert.match((await w.run(owner, "approver", ["list"], {})).output, /700/);
  assert.equal((await w.run(owner, "approver", ["revoke"], {})).ok, true);
  assert.equal(activeApprovers(w.db).length, 0);
});
