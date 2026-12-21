// The owner lends approve/reject to one agent process for a while (owner's word, 2026-12-16: "khi test thì bạn tự
// duyệt được luôn"). Enforced by code: granted only from the owner's own shell, bound to a pid and its start time,
// with an end; a /herd typed in a pane still confirms nothing.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { AGENT_COMMANDS, resolveCaller } from "../plugin/agents/server/identity.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { activeApprovers, getApproval, memberProcesses, recordProcess } from "../plugin/agents/server/tables.mjs";
import { actorOf } from "../plugin/agents/server/team.mjs";
import { teamCommand } from "../plugin/agents/server/team-cli.mjs";
import { ownerCommand } from "../plugin/agents/server/team-context.mjs";
import { AGENT_KINDS, DEFAULTS, saveTeams } from "../plugin/agents/server/teams-config.mjs";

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

test("approver: a grant to a recorded agent — the parent Pi, the legacy lead — is honoured for that process alone, not for what it starts (found on real panes)", async t => {
  const w = world(t);
  // The parent Pi (700) is this registry's legacy lead, as pi-inbox records it at session start.
  recordProcess(w.db, { member: "legacy:s1", role: "legacy_lead", pid: 700, startTime: "s700", session: "s1", terminal: "term_1" });
  assert.equal((await w.run(owner, "approver", ["grant"], { pid: "700", hours: "1" }, { readStat })).ok, true);
  const caller = resolveCaller({ pid: 702, readStat, env: {}, delegates: activeApprovers(w.db), members: memberProcesses(w.db) });
  assert.equal(caller.kind, "member");
  const actor = actorOf(w.db, caller);
  assert.equal(actor.kind, "legacy");
  assert.ok((actor as any).delegate, "the grant names this very process");
  // Before the fix the grant was accepted and never used: the parent Pi's approve was refused like any agent pane's.
  const asked = await w.run(agent, "config", ["set", "quotas.peers_per_lead", "3"]);
  assert.equal(asked.pending, true);
  const done = await w.run(actor, "approve", [asked.approval]);
  assert.equal(done.ok, true, done.output);
  assert.equal(getApproval(w.db, asked.approval)?.decidedVia, "delegate");
  // Not passed on: a worker Pi the granted parent starts is a member of its own, without the grant.
  stats[710] = { pid: 710, ppid: 700, start: "s710", comm: "pi" };
  stats[711] = { pid: 711, ppid: 710, start: "s711", comm: "node" };
  t.after(() => { delete stats[710]; delete stats[711]; });
  recordProcess(w.db, { member: "w-1", role: "member", pid: 710, startTime: "s710", session: "w-1", terminal: "term_2" });
  const worker = actorOf(w.db, resolveCaller({ pid: 711, readStat, env: {}, delegates: activeApprovers(w.db), members: memberProcesses(w.db) }));
  assert.equal(worker.kind, "legacy");
  assert.equal((worker as any).delegate, undefined);
  const other = await w.run(agent, "config", ["set", "quotas.peers_per_lead", "4"]);
  assert.equal((await w.run(worker, "approve", [other.approval])).ok, false, "a delegate does not pass it on");
  assert.equal((await w.run(actor, "approve", [other.approval])).ok, true);
  // A Pi restarted in the granted pane is a new process: the grant does not follow the pane.
  const restarted = (pid: number) => pid === 700 ? { ...stats[700], pid: 709, start: "s709" } : readStat(pid);
  assert.equal(actorOf(w.db, resolveCaller({ pid: 702, readStat: restarted, env: {}, delegates: activeApprovers(w.db), members: memberProcesses(w.db) })).delegate, undefined);
});

test("identity: every agent kind in AGENT_KINDS and Herdr's canonical agents (agy, opencode, gemini, cursor…) is never resolved as the owner", () => {
  for (const kind of [...AGENT_KINDS, "gemini", "cursor", "droid", "amp"]) {
    assert.ok(AGENT_COMMANDS.has(kind), `${kind} must be in AGENT_COMMANDS`);
    const table: Record<number, { pid: number; ppid: number; start: string; comm: string }> = {
      1: { pid: 1, ppid: 0, start: "1", comm: "systemd" },
      10: { pid: 10, ppid: 1, start: "s10", comm: "herdr" },
      20: { pid: 20, ppid: 10, start: "s20", comm: "bash" },
      30: { pid: 30, ppid: 20, start: "s30", comm: kind },
      40: { pid: 40, ppid: 30, start: "s40", comm: "node" },
    };
    const caller = resolveCaller({ pid: 40, readStat: p => table[p] ?? null, env: {} });
    assert.equal(caller.kind, "unknown", `${kind} must never resolve as owner`);
    assert.equal(caller.reason, "unrecorded_agent");
  }
});

test("approver CLI: index.mjs lists every team command, ownerCommand runs approver grant/list/revoke, and a plain shell finds Herdr's socket via status --json", async t => {

  const w = world(t);
  const ownerStats: Record<number, { pid: number; ppid: number; start: string; comm: string }> = {
    ...stats,
    800: { pid: 800, ppid: 1, start: "s800", comm: "bash" },
    801: { pid: 801, ppid: 800, start: "s801", comm: "node" },
  };
  const ownerReadStat = (pid: number) => ownerStats[pid] ?? null;
  const refused = await ownerCommand("approver", ["grant", "--pid", "700"], { state: w.state, pid: 702, env: {}, via: "cli", readStat: ownerReadStat });
  assert.equal(refused.ok, false);
  const granted = await ownerCommand("approver", ["grant", "--pid", "700", "--hours", "2"], { state: w.state, pid: 801, env: {}, via: "cli", readStat: ownerReadStat });
  assert.equal(granted.ok, true, granted.output);
  const listed = await ownerCommand("approver", ["list"], { state: w.state, pid: 801, env: {}, via: "cli", readStat: ownerReadStat });
  assert.equal(listed.ok, true);
  assert.match(listed.output, /pid 700 \(claude\)/);
  const revoked = await ownerCommand("approver", ["revoke", "--pid", "700"], { state: w.state, pid: 801, env: {}, via: "cli", readStat: ownerReadStat });
  assert.equal(revoked.ok, true);
  assert.equal(activeApprovers(w.db).length, 0);

  // Plain shell outside Herdr (neither HERDR_PANE_ID nor HERDR_SOCKET_PATH set): index.mjs discovers the socket from `herdr status --json`.
  const dir = mkdtempSync(join(tmpdir(), "hg-plain-shell-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const socket = join(dir, "herdr.sock");
  const key = createHash("sha256").update(socket).digest("hex");
  const configDir = join(dir, "config");
  const baseState = join(dir, "base-state");
  const sessionState = join(baseState, "sessions", key);
  mkdirSync(configDir, { recursive: true });
  mkdirSync(sessionState, { recursive: true });
  writeFileSync(join(configDir, `session-${key}.json`), JSON.stringify({ v: 1, state: baseState }) + "\n");
  const sessionStore = new Store(databasePath(sessionState));
  saveTeams(sessionStore.db, sessionState, { ...DEFAULTS, enabled: true }, { by: "owner", now: Date.now() });
  sessionStore.close();
  const pluginRoot = join(import.meta.dirname, "../plugin/agents");
  const fakeHerdr = join(dir, "herdr");
  writeFileSync(fakeHerdr, `#!/usr/bin/env node
const args = process.argv.slice(2).join(" ");
if (args === "status --json") console.log(JSON.stringify({ server: { running: true, socket: ${JSON.stringify(socket)} } }));
else if (args === "plugin list --plugin dev.herdgate.agents --json") console.log(JSON.stringify({ result: { plugins: [{ plugin_id: "dev.herdgate.agents", enabled: true, plugin_root: ${JSON.stringify(pluginRoot)}, actions: [{ id: "inbox-scan" }] }] } }));
else if (args === "plugin config-dir dev.herdgate.agents") console.log(${JSON.stringify(configDir)});
else { console.error("unexpected:", args); process.exit(1); }
`);
  chmodSync(fakeHerdr, 0o755);
  const indexEntry = join(pluginRoot, "server", "index.mjs");
  const cleanEnv = { PATH: process.env.PATH, HOME: process.env.HOME, HERDR_BIN_PATH: fakeHerdr };
  const approvalsOut = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", indexEntry, "approvals"], { env: cleanEnv, encoding: "utf8" });
  assert.equal(approvalsOut.status, 0, approvalsOut.stderr || approvalsOut.stdout);
  assert.match(approvalsOut.stdout, /No approval is waiting/);
  const approverOut = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", indexEntry, "approver", "list"], { env: cleanEnv, encoding: "utf8" });
  assert.doesNotMatch(`${approverOut.stdout}\n${approverOut.stderr}`, /keybinding in Herdr TUI/, "approver list reaches team-cli, never nativeOnly");
  assert.match(approverOut.stdout, /No approver|Refused: only the owner (confirms|lends approve\/reject)/);
});

test("approver: --always lends until the owner revokes it — no end time, still bound to the process's start time; never with --hours", async t => {
  const w = world(t);
  assert.equal((await w.run(owner, "approver", ["grant"], { pid: "700", always: true, hours: "2" }, { readStat })).ok, false, "not both");
  const granted = await w.run(owner, "approver", ["grant"], { pid: "700", always: true }, { readStat });
  assert.equal(granted.ok, true, granted.output);
  assert.match(granted.output, /until approver revoke ends it/);
  const far = Date.now() + 400 * 24 * 3_600_000;
  const [grant] = activeApprovers(w.db, far);
  assert.equal(grant.forever, true, "in force over a year out");
  assert.ok((actorOf(w.db, resolveCaller({ pid: 702, readStat, env: {}, delegates: activeApprovers(w.db, far) })) as any).delegate, "its shell's child approves as the owner, over a year out");
  assert.match((await w.run(owner, "approver", ["list"], {}, { readStat })).output, /until revoked/);
  assert.equal((await w.run(owner, "approver", ["revoke"], { pid: "700" })).ok, true);
  assert.equal(activeApprovers(w.db, far).length, 0, "revoked ends it");
  assert.doesNotMatch((await w.run(owner, "approver", ["grant"], { pid: "700", hours: "2" }, { readStat })).output, /until revoked/);
});
