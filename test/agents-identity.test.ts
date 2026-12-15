// Member identity by process ancestry (plugin/agents/server/identity.mjs; herdgate-teams 02 §3).
// The process table is injected, so every case is a pure function of a fake /proc.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { issueToken, legacyLeadId, procStat, recordLaunchProcess, recordPiSelf, resolveCaller, tokenHash, type ProcStat } from "../plugin/agents/server/identity.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { memberProcesses } from "../plugin/agents/server/tables.mjs";

/** A process table: pid → [ppid, comm, start]. */
function table(rows: Record<number, [number, string, string?]>) {
  return (pid: number): ProcStat | null => rows[pid] ? { pid, ppid: rows[pid][0], comm: rows[pid][1], start: rows[pid][2] ?? `s${pid}` } : null;
}
// init ← herdr ← pane shell ← pi (worker) ← bash (tool) ← node (herdgate CLI)
const tree = table({ 1: [0, "systemd"], 10: [1, "herdr"], 20: [10, "bash"], 30: [20, "pi"], 40: [30, "bash"], 50: [40, "node"],
  // the owner's own shell in another pane
  21: [10, "zsh"], 51: [21, "node"] });
const worker = { member: "w1", role: "handoff", pid: 30, startTime: "s30", shellPid: 20, shellStart: "s20", tokenHash: null as string | null };

test("a command run under a member's Pi is that member, found by walking the parents", () => {
  const caller = resolveCaller({ pid: 50, readStat: tree, members: [worker] });
  assert.equal(caller.kind, "member");
  assert.equal(caller.kind === "member" && caller.member, "w1");
  assert.equal(caller.kind === "member" && caller.via, "pid");
  assert.deepEqual(caller.chain, [50, 40, 30]);
});

test("a Pi restarted in the member's pane under a new pid is still found through the pane's shell", () => {
  const caller = resolveCaller({ pid: 50, readStat: tree, members: [{ ...worker, pid: 99, startTime: "s99" }] });
  assert.equal(caller.kind === "member" && caller.via, "shell");
  assert.equal(caller.kind === "member" && caller.member, "w1");
});

test("a reused pid (another start time) matches no member", () => {
  const caller = resolveCaller({ pid: 50, readStat: tree, members: [{ ...worker, startTime: "older", shellPid: null }] });
  assert.notEqual(caller.kind, "member");
  assert.equal(caller.kind, "unknown", "and the unrecorded Pi in the chain keeps it from being the owner");
});

test("the owner is a caller whose ancestry reaches init without any agent", () => {
  const caller = resolveCaller({ pid: 51, readStat: tree, members: [worker] });
  assert.equal(caller.kind, "owner");
  assert.deepEqual(caller.chain, [51, 21, 10, 1]);
});

test("a missing environment never makes a member the owner: unsetting HERDGATE_MEMBER changes nothing", () => {
  assert.equal(resolveCaller({ pid: 50, readStat: tree, members: [worker], env: {} }).kind, "member");
  // A Pi with no record at all is never the owner either.
  const unrecorded = resolveCaller({ pid: 50, readStat: tree, members: [], env: {} });
  assert.equal(unrecorded.kind, "unknown");
  assert.equal(unrecorded.kind === "unknown" && unrecorded.reason, "unrecorded_agent");
});

test("the environment only cross-checks: a contradicting or unproven claim is refused", () => {
  const hashed = { ...worker, tokenHash: tokenHash("secret") };
  assert.equal(resolveCaller({ pid: 50, readStat: tree, members: [hashed], env: { HERDGATE_MEMBER: "w1", HERDGATE_TOKEN: "secret" } }).kind, "member");
  const other = resolveCaller({ pid: 50, readStat: tree, members: [hashed], env: { HERDGATE_MEMBER: "w2" } });
  assert.equal(other.kind === "refused" && other.reason, "member_mismatch");
  const token = resolveCaller({ pid: 50, readStat: tree, members: [hashed], env: { HERDGATE_TOKEN: "guess" } });
  assert.equal(token.kind === "refused" && token.reason, "token_mismatch");
  // From the owner's shell, a claimed identity the ancestry does not bear out is refused, not honoured.
  const claimed = resolveCaller({ pid: 51, readStat: tree, members: [worker], env: { HERDGATE_MEMBER: "w1" } });
  assert.equal(claimed.kind === "refused" && claimed.reason, "unproven_claim");
});

test("an unreadable ancestry is unknown, never the owner", () => {
  const broken = table({ 50: [40, "node"], 40: [77, "bash"] });
  const caller = resolveCaller({ pid: 50, readStat: broken, members: [] });
  assert.equal(caller.kind === "unknown" && caller.reason, "ancestry_unreadable");
});

test("the legacy lead is a member like any other, flagged as such", () => {
  const lead = { member: legacyLeadId("sess-1"), role: "legacy_lead", pid: 30, startTime: "s30" };
  const caller = resolveCaller({ pid: 50, readStat: tree, members: [lead] });
  assert.equal(caller.kind === "member" && caller.legacyLead, true);
  assert.equal(caller.kind === "member" && caller.member, "legacy:sess-1");
});

test("a token is issued once and only its hash is kept", () => {
  const { token, hash } = issueToken();
  assert.equal(hash, tokenHash(token));
  assert.notEqual(token, hash);
  assert.match(hash, /^[0-9a-f]{64}$/);
});

test("procStat reads ppid, start time and a command name with spaces and parentheses", t => {
  const root = mkdtempSync(join(tmpdir(), "hg-proc-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "42"));
  const after = ["S", "7", ...Array.from({ length: 17 }, (_, i) => String(i)), "123456", "0"];
  writeFileSync(join(root, "42", "stat"), `42 (my (odd) cmd) ${after.join(" ")}\n`);
  assert.deepEqual(procStat(42, root), { pid: 42, ppid: 7, start: "123456", comm: "my (odd) cmd" });
  assert.equal(procStat(43, root), null);
  // The real table: this process's own parent is readable.
  if (process.platform === "linux") assert.equal(procStat(process.pid)?.ppid, process.ppid);
});

function registry(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-identity-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new Store(databasePath(dir));
  t.after(() => store.close());
  return store;
}

test("the extension records its Pi: a worker's conversation as that worker, any other as the legacy lead", t => {
  const store = registry(t);
  store.add([{ id: "w1", role: "advisor", createdAt: 1 }]);
  assert.equal(recordPiSelf(store.db, { id: "w1" }, "term_w", { pid: 30, shellPid: 20, readStat: tree }), "w1");
  assert.equal(recordPiSelf(store.db, { id: "sess-1" }, "term_p", { pid: 31, shellPid: 21, readStat: table({ 31: [21, "pi"], 21: [10, "zsh"] }) }), "legacy:sess-1");
  const rows = Object.fromEntries(memberProcesses(store.db).map(r => [r.member, r]));
  assert.deepEqual([rows.w1.role, rows.w1.pid, rows.w1.startTime, rows.w1.shellPid], ["advisor", 30, "s30", 20]);
  assert.deepEqual([rows["legacy:sess-1"].role, rows["legacy:sess-1"].pid, rows["legacy:sess-1"].shellPid], ["legacy_lead", 31, null],
    "the parent's shell is not recorded: it may outlive Pi as the owner's own shell");
});

test("a launch records the pane's agent and shell from Herdr's process-info, and never fails on an error", async t => {
  const store = registry(t);
  const info = { pane_id: "w1:p2", shell_pid: 20, foreground_process_group_id: 30, foreground_processes: [{ pid: 30, name: "pi" }] };
  const herdr = { json: async (args: string[]) => { assert.deepEqual(args, ["pane", "process-info", "--pane", "w1:p2"]); return { process_info: info }; } };
  const row = await recordLaunchProcess(herdr, store.db, { id: "w1", role: "handoff", terminalId: "term_w" }, "w1:p2", "pi", { readStat: tree });
  assert.deepEqual([row?.pid, row?.startTime, row?.shellPid, row?.shellStart], [30, "s30", 20, "s20"]);
  const failing = { json: async () => { throw new Error("pane_not_found"); } };
  assert.equal(await recordLaunchProcess(failing, store.db, { id: "w2" }, "w1:p3", "pi"), null);
  assert.deepEqual(memberProcesses(store.db).map(r => r.member), ["w1"]);
});
