// The team core's tables (plugin/agents/server/tables.mjs; herdgate-teams 02 §2): added beside
// `workers` without a new user_version, each with its small accessors, and `turns` dual-written
// from the legacy `request` field on every registry write.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { reportFile } from "../plugin/agents/server/report.mjs";
import { sessionDir } from "../plugin/agents/server/transcript.mjs";
import {
  artifactsOf, codeMatches, decideApproval, decisionsOf, expiredArtifacts, getApproval, getEvent, getMessage, getTurn, labelOf, leaseEvent,
  lessons, lockHolder, markExecuted, memberProcesses, moveMessage, notesOf, NOTE_MAX, proposeLesson, putMessage, raiseEvent, recordArtifact,
  recordDecision, recordProcess, releaseLock, requestApproval, setLessonState, syncTurn, takeLock, turnOf, turnsOf, writeNote, finishEvent, releaseEvent,
} from "../plugin/agents/server/tables.mjs";

function registry(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-core-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new Store(databasePath(dir));
  t.after(() => { try { store.close(); } catch { /* closed by the test */ } });
  return { dir, store, db: store.db };
}

test("the new tables are added without a new user_version, and an existing registry opens unchanged", t => {
  const { dir, store, db } = registry(t);
  assert.equal((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 1);
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(r => r.name);
  for (const name of ["workers", "turns", "messages", "approvals", "events", "artifacts", "locks", "lessons", "team_decisions", "notes", "member_processes"]) {
    assert.ok(tables.includes(name), `${name} exists`);
  }
  store.close();
  // A registry an older plugin made (only `workers`, version 1) gains the tables on open, keeps its rows and its version.
  const old = join(dir, "old");
  mkdirSync(old);
  const raw = new DatabaseSync(databasePath(old));
  raw.exec(`CREATE TABLE workers (id TEXT PRIMARY KEY, body TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0, token TEXT, holder INTEGER);
    INSERT INTO workers (id, body) VALUES ('w1', '{"id":"w1","role":"handoff","createdAt":1}'); PRAGMA user_version=1;`);
  raw.close();
  const reopened = new Store(databasePath(old));
  t.after(() => reopened.close());
  assert.equal(reopened.get("w1").worker.id, "w1");
  assert.equal((reopened.db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 1);
  assert.ok(reopened.db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'events'").get());
});

test("events are unique on (kind, subject, epoch): a second scanner raising one gets false", t => {
  const { db } = registry(t);
  assert.equal(raiseEvent(db, { kind: "gate", subject: "turn-1", epoch: 1, payload: { a: 1 } }), true);
  assert.equal(raiseEvent(db, { kind: "gate", subject: "turn-1", epoch: 1, payload: { a: 2 } }), false);
  assert.equal(raiseEvent(db, { kind: "gate", subject: "turn-1", epoch: 2 }), true, "a new epoch is a new event");
  assert.equal(raiseEvent(db, { kind: "merge", subject: "turn-1", epoch: 1 }), true, "another kind is another event");
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM events").get() as { n: number }).n, 3);
});

test("an event is leased by one holder at a time, taken again only once the lease lapses, and finished only by its holder", t => {
  const { db } = registry(t);
  raiseEvent(db, { kind: "probe", subject: "s", now: 0 });
  const a = leaseEvent(db, { holder: "a", kinds: ["probe"], leaseMs: 1_000, now: 10 });
  assert.ok(a);
  assert.equal(a.attempts, 1);
  assert.equal(leaseEvent(db, { holder: "b", kinds: ["probe"], leaseMs: 1_000, now: 500 }), null, "held");
  assert.equal(leaseEvent(db, { holder: "b", kinds: ["other"], now: 2_000 }), null, "only the kinds asked for");
  const b = leaseEvent(db, { holder: "b", kinds: ["probe"], leaseMs: 1_000, now: 1_010 });
  assert.equal(b?.id, a.id, "a lapsed lease is taken again");
  assert.equal(b?.attempts, 2);
  assert.equal(finishEvent(db, a.id, "a", { result: { late: true } }), false, "the old holder cannot finish it");
  assert.equal(finishEvent(db, a.id, "b", { result: { ok: true }, now: 1_100 }), true);
  assert.deepEqual(getEvent(db, a.id)?.result, { ok: true });
  assert.equal(leaseEvent(db, { holder: "c", kinds: ["probe"], now: 99_999 }), null, "a handled event is never leased");
  // A released event waits out its retry delay.
  raiseEvent(db, { kind: "probe", subject: "t", now: 0 });
  const c = leaseEvent(db, { holder: "c", kinds: ["probe"], now: 0 })!;
  assert.equal(releaseEvent(db, c.id, "c", { error: "boom", retryMs: 100, now: 0 }), true);
  assert.equal(leaseEvent(db, { holder: "d", kinds: ["probe"], now: 50 }), null);
  assert.equal(leaseEvent(db, { holder: "d", kinds: ["probe"], now: 100 })?.id, c.id);
});

test("messages move only along 02 §2.1; a sent message never goes back to queued", t => {
  const { db } = registry(t);
  const id = putMessage(db, { from: "lead", to: "peer", kind: "question", now: 1 });
  assert.equal(getMessage(db, id)?.state, "queued");
  assert.equal(getMessage(db, id)?.chain, id, "a new message starts its own chain");
  assert.equal(moveMessage(db, id, "queued", "sent"), true);
  assert.equal(moveMessage(db, id, "queued", "sent"), false, "compare-and-set: no longer queued");
  assert.throws(() => moveMessage(db, id, "sent", "queued"), /cannot move/);
  assert.equal(moveMessage(db, id, "sent", "proven"), true);
  assert.equal(moveMessage(db, id, "proven", "answered"), true);
  assert.throws(() => putMessage(db, { from: "a", to: "b", kind: "shout" }), /Unknown message kind/);
});

test("an approval is pinned to its action's hash, keeps only the hash of its code, and expires", t => {
  const { db } = registry(t);
  const action = { verb: "accept", member: "m1", note: "ok" };
  const id = requestApproval(db, { action, requestedBy: "lead-1", code: "AB12CD", now: 0 });
  const row = getApproval(db, id)!;
  assert.equal(row.state, "pending");
  assert.ok(!JSON.stringify(db.prepare("SELECT * FROM approvals").all()).includes("AB12CD"), "the code itself is not stored");
  assert.equal(codeMatches(db, id, "AB12CD"), true);
  assert.equal(codeMatches(db, id, "AB12CE"), false);
  assert.throws(() => decideApproval(db, id, { approve: true, action: { ...action, member: "m2" }, by: "owner", via: "herdview", now: 1 }), /action changed/);
  assert.equal(decideApproval(db, id, { approve: true, action: { note: "ok", member: "m1", verb: "accept" }, by: "owner", via: "herdview", now: 1 }), "approved", "key order does not matter");
  assert.equal(markExecuted(db, id), true);
  assert.equal(getApproval(db, id)?.state, "executed");
  const late = requestApproval(db, { action, requestedBy: "lead-1", now: 0, ttlMs: 10 });
  assert.equal(decideApproval(db, late, { approve: true, action, by: "owner", via: "code", now: 10 }), "expired");
});

test("artifacts are recorded once per (kind, ref); only expired, unkept ones are collectable", t => {
  const { db } = registry(t);
  const a = recordArtifact(db, { kind: "worktree", ref: "/tmp/x", member: "m1", retainUntil: 100, now: 1 });
  assert.equal(recordArtifact(db, { kind: "worktree", ref: "/tmp/x", member: "m1", retainUntil: 200, now: 2 }), a, "same row");
  recordArtifact(db, { kind: "snap_ref", ref: "refs/herdgate/snap/m1/1", member: "m1", retainUntil: 50, keep: true, now: 1 });
  recordArtifact(db, { kind: "branch", ref: "hg/m1", member: "m1", retainUntil: 50, now: 1 });
  assert.equal(artifactsOf(db, "m1").length, 3);
  assert.deepEqual(expiredArtifacts(db, 150).map(x => x.ref), ["hg/m1"]);
  assert.throws(() => recordArtifact(db, { kind: "home", ref: "~" }), /Unknown artifact kind/);
});

test("a lock has one holder until it expires; its holder can renew and release it", t => {
  const { db } = registry(t);
  assert.equal(takeLock(db, "merge:repo", "a", { ttlMs: 100, now: 0 }), true);
  assert.equal(takeLock(db, "merge:repo", "b", { ttlMs: 100, now: 50 }), false);
  assert.equal(takeLock(db, "merge:repo", "a", { ttlMs: 100, now: 50 }), true, "re-entrant for its holder");
  assert.equal(lockHolder(db, "merge:repo", 60), "a");
  assert.equal(releaseLock(db, "merge:repo", "b"), false);
  assert.equal(takeLock(db, "merge:repo", "b", { ttlMs: 100, now: 151 }), true, "expired");
  assert.equal(releaseLock(db, "merge:repo", "b"), true);
  assert.equal(lockHolder(db, "merge:repo", 152), null);
});

test("a lock held by a process that is gone is free at once, whatever its expiry; a live process's stays held, and a holder that names no process is not judged", t => {
  const { db } = registry(t);
  const alive = (pid: number) => pid === 4242;
  assert.equal(takeLock(db, "watcher", "watcher:4242:u1", { ttlMs: 60_000, now: 0, alive }), true);
  assert.equal(lockHolder(db, "watcher", 1_000, alive), "watcher:4242:u1", "alive: held");
  assert.equal(lockHolder(db, "watcher", 1_000, () => false), null, "gone: free before its expiry");
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM locks WHERE name = 'watcher'").get() as { n: number }).n, 0, "its row went");
  assert.equal(takeLock(db, "watcher", "watcher:4243:u2", { ttlMs: 60_000, now: 1_000, alive: () => false }), true, "the successor takes it without waiting");
  assert.equal(takeLock(db, "merge:repo", "lead-id", { ttlMs: 100, now: 0, alive: () => false }), true);
  assert.equal(lockHolder(db, "merge:repo", 50, alive), "lead-id", "no pid in the holder: expiry alone decides");
});

test("lessons, team decisions and notes: capped writes are refused, never cut", t => {
  const { db } = registry(t);
  const id = proposeLesson(db, { kind: "W", text: "The registry stays at user_version 1", evidence: "state.mjs:26", scope: "project", sourceMember: "p1", now: 1 });
  assert.throws(() => proposeLesson(db, { kind: "W", text: "x".repeat(401), evidence: "a", scope: "task" }), /1-400/);
  assert.throws(() => proposeLesson(db, { kind: "W", text: "x", evidence: " ", scope: "task" }), /evidence/);
  assert.equal(lessons(db, { state: "pending" }).length, 1);
  assert.equal(setLessonState(db, id, "promoted", { by: "owner" }), true);
  assert.equal(lessons(db, { state: "promoted" })[0].approvedBy, "owner");
  for (let i = 0; i < 30; i++) recordDecision(db, { team: "hv", text: `decision ${i}`, by: "lead", now: i });
  recordDecision(db, { team: "other", text: "elsewhere", by: "lead2", now: 99 });
  const recent = decisionsOf(db, "hv");
  assert.equal(recent.length, 25);
  assert.equal(recent[0].text, "decision 5");
  assert.equal(recent.at(-1)!.text, "decision 29");
  writeNote(db, { owner: "lead", text: "plan", now: 1 });
  writeNote(db, { owner: "lead", text: "old", now: 1, expiresAt: 5 });
  assert.throws(() => writeNote(db, { owner: "lead", text: "x".repeat(NOTE_MAX + 1) }), /at most/);
  assert.deepEqual(notesOf(db, "lead", 10).map(n => n.text), ["plan"]);
});

test("a member's process record keeps its known pid when a later record has none", t => {
  const { db } = registry(t);
  recordProcess(db, { member: "w1", role: "handoff", pid: 42, startTime: "100", now: 1 });
  recordProcess(db, { member: "w1", role: "handoff", shellPid: 41, shellStart: "90", now: 2 });
  assert.deepEqual(memberProcesses(db).map(({ member, pid, startTime, shellPid }) => ({ member, pid, startTime, shellPid })),
    [{ member: "w1", pid: 42, startTime: "100", shellPid: 41 }]);
});

// ---- turns: dual write from the legacy request ----

test("a turn row describes the request: cause, state, label, proof and delivery", () => {
  const base = { id: "w1", request: { id: "r1", phase: "working", startedAt: 5, at: 6, proof: { prompt: "h", offset: 1, text: "typed" }, reportPath: "/r" } };
  assert.deepEqual({ ...turnOf(base), proof: undefined }, { id: "r1", member: "w1", cause: "assign", causeMsgs: [], state: "open", outcome: null, label: null,
    proof: undefined, replyRef: "/r", delivery: null, snapshot: null, startedAt: 5, endedAt: null });
  assert.deepEqual(turnOf(base)?.proof, { prompt: "h", offset: 1 }, "a pane prompt's own text is not copied");
  const settled = turnOf({ id: "w1", request: { id: "r1", phase: "settled", source: "pane", at: 9, result: { status: "reply", reply: "**CANDIDATE** done" }, delivery: { phase: "pending", outcome: "reply" } } });
  assert.equal(settled?.state, "settled");
  assert.equal(settled?.cause, "owner");
  assert.equal(settled?.label, "CANDIDATE");
  assert.deepEqual(settled?.delivery, { phase: "pending", outcome: "reply" });
  assert.equal(turnOf({ id: "w1", request: { id: "r", phase: "settled", retry: { phase: "attempt" }, result: { status: "provider_error" } } })?.state, "provider_error");
  assert.equal(turnOf({ id: "w1", request: { id: "r", phase: "settled", retry: { phase: "attempt" } } })?.cause, "retry");
  assert.equal(turnOf({ id: "w1", request: { id: "r", phase: "unverified" } })?.state, "uncertain");
  assert.equal(turnOf({ id: "w1", request: { id: "r", phase: "rejected", result: { status: "dispatch_rejected" } } })?.state, "rejected");
  assert.equal(turnOf({ id: "w1" }), null);
  assert.equal(labelOf("FINDINGS: x"), "FINDINGS");
  assert.equal(labelOf("I found CANDIDATE"), null);
});

test("every registry write keeps the request's turn in `turns`; a new request is the member's next turn", async t => {
  const { store, db } = registry(t);
  const worker = { id: "w1", role: "handoff", createdAt: 1, request: { id: "r1", phase: "submitted", startedAt: 1, at: 1 } };
  store.add([worker]);
  assert.equal(getTurn(db, "r1")?.state, "open");
  // A controlled write (dispatch, close…) settles it.
  await store.control("w1", (current: any, save: any) => save({ ...current, request: { ...current.request, phase: "settled", at: 2, result: { status: "reply", reply: "FINDINGS ok" } } }));
  assert.equal(getTurn(db, "r1")?.state, "settled");
  assert.equal(getTurn(db, "r1")?.label, "FINDINGS");
  // An observation (no token) replaces it with a new request: a second turn, the first kept as it ended.
  const row = store.get("w1");
  store.observe(row, { ...row.worker, request: { id: "r2", phase: "working", startedAt: 3, at: 3 } }, { report: false });
  assert.deepEqual(turnsOf(db, "w1").map(x => [x.id, x.seq, x.state]), [["r1", 1, "settled"], ["r2", 2, "open"]]);
  // The worker's request field is untouched by the copy.
  assert.equal(store.get("w1").worker.request.id, "r2");
});

test("the inbox's acknowledgement reaches the turn's delivery too", t => {
  const { store, db } = registry(t);
  const worker = { id: "w1", role: "handoff", createdAt: 1, parent: { terminalId: "t" },
    request: { id: "r1", phase: "settled", at: 1, result: { status: "reply", reply: "x" }, delivery: { phase: "pending", outcome: "reply", result: { status: "reply", reply: "x" } } } };
  store.add([worker]);
  const row = store.get("w1");
  assert.ok(store.claimReturn(row));
  assert.equal(getTurn(db, "r1")?.delivery?.phase, "sending");
  assert.ok(store.finishReturn("w1", "r1", "accepted"));
  assert.equal(getTurn(db, "r1")?.delivery?.phase, "accepted");
});

test("an older revision never overwrites the turn a newer one wrote", t => {
  const { store, db } = registry(t);
  store.add([{ id: "w1", role: "handoff", createdAt: 1, request: { id: "r1", phase: "settled", at: 2, result: { status: "reply", reply: "x" } } }]);
  const rev = (db.prepare("SELECT rev FROM workers WHERE id='w1'").get() as { rev: number }).rev;
  db.prepare("UPDATE workers SET rev = rev + 5 WHERE id='w1'").run();
  store.syncTurn("w1");
  assert.equal(syncTurn(db, { id: "w1", request: { id: "r1", phase: "working", at: 1 } }, rev), false, "a stale write is ignored");
  assert.equal(getTurn(db, "r1")?.state, "settled");
});

// ---- the controller's own observations write turns (the dual write in its real path) ----

test("a turn typed in a worker's pane and settled by the controller is recorded in `turns`", async t => {
  const dir = mkdtempSync(join(tmpdir(), "hg-core-ctl-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  const config = join(dir, "config");
  mkdirSync(config, { recursive: true });
  const id = randomUUID();
  mkdirSync(sessionDir(state, id), { recursive: true });
  const file = join(sessionDir(state, id), `2026-08-12T07-35-00_${id}.jsonl`);
  const stamp = (n: number) => new Date(Date.parse("2026-08-12T07:35:00.000Z") + n * 1_000).toISOString();
  const BRIEF = "the brief the parent sent";
  const rows = [
    { type: "message", id: "u1", parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: "a1", parentId: "u1", timestamp: stamp(2), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "done" }] } },
    { type: "message", id: "u2", parentId: "a1", timestamp: stamp(90), message: { role: "user", content: "continue" } },
    { type: "message", id: "a2", parentId: "u2", timestamp: stamp(91), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "QUESTION which branch?" }] } },
  ];
  writeFileSync(file, [{ type: "session", version: 3, id }, ...rows].map(r => JSON.stringify(r)).join("\n") + "\n");
  const parentId = randomUUID();
  const snapshot = {
    workspaces: [{ workspace_id: "w1" }],
    panes: [{ pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", cwd: dir },
      { pane_id: "w1:p2", terminal_id: "term_worker", workspace_id: "w1", tab_id: "w1:t2", cwd: dir }],
    agents: [
      { pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", name: "parent", agent: "pi", agent_status: "idle", agent_session: { agent: "pi", kind: "id", value: parentId } },
      { pane_id: "w1:p2", terminal_id: "term_worker", workspace_id: "w1", tab_id: "w1:t2", name: "worker", agent: "pi", agent_status: "working", state_change_seq: 5 } as Record<string, unknown>,
    ],
  };
  const store = new Store(databasePath(state));
  t.after(() => store.close());
  const requestId = randomUUID();
  store.add([{ id, workflowId: randomUUID(), name: "worker", role: "handoff", mode: "handoff", createdAt: 1, status: "idle", cwd: "/tmp",
    paneId: "w1:p2", tabId: "w1:t2", workspaceId: "w1", terminalId: "term_worker",
    parent: { paneId: "w1:p1", terminalId: "term_parent", workspaceId: "w1", tabId: "w1:t1" }, profile: {}, log: [],
    request: { id: requestId, phase: "settled", at: 2, startedAt: 2, floor: 1, reportPath: reportFile(state, id, requestId),
      proof: { prompt: createHash("sha256").update(BRIEF).digest("hex"), offset: 0, leaf: null }, brief: BRIEF,
      result: { status: "reply", reply: "done" }, delivery: { session: { kind: "id", value: "x" }, phase: "accepted" } } }]);
  const controlModule = "../plugin/agents/server/control.mjs";
  const { controller } = await import(controlModule) as { controller: (...args: unknown[]) => { status(ref?: string): Promise<{ workers: Record<string, any>[] }> } };
  const control = controller({ snapshot: async () => JSON.parse(JSON.stringify(snapshot)) }, store, { state, config }, {});
  const [seen] = (await control.status(id)).workers;
  snapshot.agents[1].agent_status = "idle";
  snapshot.agents[1].completion_seq = 5;
  await control.status(id);
  const turns = turnsOf(store.db, id);
  assert.deepEqual(turns.map(x => [x.id, x.seq]), [[requestId, 1], [seen.request.id, 2]]);
  assert.equal(turns[1].cause, "owner", "typed by hand in the pane");
  assert.equal(turns[1].state, "settled");
  assert.equal(turns[1].label, "QUESTION");
});
