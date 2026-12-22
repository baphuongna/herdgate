// The system runner (plugin/agents/server/runner.mjs; herdgate-teams 02 §5): a detached process
// with a scrubbed environment that takes `events` rows by lease. Step 1: mechanism + `probe`.
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test, { type TestContext } from "node:test";
import { drain, MAX_ATTEMPTS, RUNNER_LOCK, runNow, runOnce, scrubbedEnv, spawnRunner } from "../plugin/agents/server/runner.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { getEvent, leaseEvent, raiseEvent, takeLock } from "../plugin/agents/server/tables.mjs";

function registry(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-runner-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new Store(databasePath(dir));
  t.after(() => store.close());
  return { file: databasePath(dir), store, db: store.db };
}

test("the runner's environment has no member, Herdr or Pi session variables", () => {
  const env = scrubbedEnv({ PATH: "/bin", HOME: "/h", HERDGATE_TOKEN: "t", HERDGATE_MEMBER: "m", HERDR_SOCKET_PATH: "/s", HERDR_PANE_ID: "p",
    HG_AGENTS_PANE: "x", PI_SESSION_FILE: "f", PI_CODING_AGENT: "1", HERDGATE_AGENTS_INBOX: "i", UNSET: undefined });
  assert.deepEqual(env, { PATH: "/bin", HOME: "/h" });
});

test("drain runs each open event once, records its result, and leaves other kinds alone", async t => {
  const { db } = registry(t);
  raiseEvent(db, { kind: "probe", subject: "a" });
  raiseEvent(db, { kind: "probe", subject: "b" });
  raiseEvent(db, { kind: "override", subject: "c" });
  const done = await drain(db, { holder: "h" });
  assert.deepEqual(done.map(d => [d.kind, d.ok]), [["probe", true], ["probe", true]]);
  const a = getEvent(db, 1)!;
  assert.ok(a.handledAt);
  assert.equal(a.result.subject, "a");
  assert.deepEqual(await drain(db, { holder: "h" }), [], "nothing runs twice");
  assert.equal(getEvent(db, 3)?.handledAt, null, "no job for `override`: it is a record, not work");
});

test("runNow raises a job and runs it inline, once per (kind, subject, epoch); busy gives it back; leased elsewhere is busy", async t => {
  const { db } = registry(t);
  let calls = 0;
  let busy = true;
  const jobs = { merge: (event: any, ctx: any) => { calls++; assert.equal(ctx.state, "/s"); return busy ? { ok: false, reason: "busy" } : { ok: true, n: event.payload.n }; } };
  assert.deepEqual(await runNow(db, { kind: "merge", subject: "x", epoch: "1", payload: { n: 7 } }, { jobs, state: "/s" }), { ok: false, reason: "busy" });
  busy = false;
  assert.deepEqual(await runNow(db, { kind: "merge", subject: "x", epoch: "1", payload: { n: 7 } }, { jobs, state: "/s" }), { ok: true, n: 7 });
  assert.deepEqual(await runNow(db, { kind: "merge", subject: "x", epoch: "1", payload: { n: 7 } }, { jobs, state: "/s" }), { ok: true, n: 7 }, "recorded, not run again");
  assert.equal(calls, 2);
  const id = raiseEvent(db, { kind: "merge", subject: "y", epoch: "1", payload: { n: 1 } });
  assert.ok(leaseEvent(db, { holder: "other", kinds: ["merge"] }));
  assert.equal((await runNow(db, { kind: "merge", subject: "y", epoch: "1", payload: { n: 1 } }, { jobs })).reason, "busy");
  assert.ok(id);
});

test("runNow: a refusal is not an outcome — asked again under the same (kind, subject, epoch) the job runs against the state of now; an outcome stays recorded", async t => {
  const { db } = registry(t);
  let passed = false;
  let calls = 0;
  const jobs = { merge: () => { calls++; return passed ? { ok: true, kind: "fast-forward", commit: "c2" } : { ok: false, reason: "gate", detail: "task t-1 has not passed the gate" }; } };
  const job = { kind: "merge", subject: "lead:t-1", epoch: "c2:c1", payload: { op: "task" } };
  // The Lead accepts before the gate has run: refused, and recorded as handled (the old code's row too).
  assert.deepEqual(await runNow(db, job, { jobs }), { ok: false, reason: "gate", detail: "task t-1 has not passed the gate" });
  assert.equal(getEvent(db, 1)!.handledAt !== null, true);
  assert.deepEqual(await drain(db, { jobs }), [], "a refusal is not left open for a runner to take as work");
  passed = true;
  // Found on real panes: the gate passed at the same head and int, and every accept was answered with the recorded refusal.
  assert.deepEqual(await runNow(db, job, { jobs }), { ok: true, kind: "fast-forward", commit: "c2" }, "asked again, it runs");
  assert.deepEqual(await runNow(db, job, { jobs }), { ok: true, kind: "fast-forward", commit: "c2" }, "an outcome is returned as recorded");
  assert.equal(calls, 2);
  assert.equal(getEvent(db, 1)!.attempts, 1, "a refusal is not a failed attempt");
  // A merge that conflicted is an outcome: recorded, not attempted again.
  let conflicts = 0;
  const conflicting = { merge: () => { conflicts++; return { ok: false, reason: "conflict", conflicts: ["src/x/f.txt"] }; } };
  const other = { kind: "merge", subject: "lead:t-2", epoch: "c9:c1", payload: { op: "task" } };
  assert.equal((await runNow(db, other, { jobs: conflicting })).reason, "conflict");
  assert.equal((await runNow(db, other, { jobs: conflicting })).reason, "conflict");
  assert.equal(conflicts, 1);
});

test("a failing job gives its lease back and is recorded as failed after its last attempt", async t => {
  const { db } = registry(t);
  raiseEvent(db, { kind: "flaky", subject: "x" });
  let calls = 0;
  const jobs = { flaky: () => { calls++; throw new Error("boom"); } };
  for (let i = 0; i < MAX_ATTEMPTS; i++) await drain(db, { holder: `h${i}`, jobs, limit: 1 });
  assert.equal(calls, MAX_ATTEMPTS);
  const event = getEvent(db, 1)!;
  assert.ok(event.handledAt, "given up");
  assert.equal(event.error, "boom");
  assert.equal(event.attempts, MAX_ATTEMPTS);
});

test("an event another runner holds is not run; a lapsed lease is taken over", async t => {
  const { db } = registry(t);
  raiseEvent(db, { kind: "probe", subject: "held", now: 0 });
  assert.ok(leaseEvent(db, { holder: "dead-runner", kinds: ["probe"], leaseMs: 1_000, now: 0 }));
  assert.deepEqual(await drain(db, { holder: "h", now: () => 500 }), []);
  const taken = await drain(db, { holder: "h", now: () => 1_000 });
  assert.equal(taken.length, 1);
  assert.equal(getEvent(db, 1)?.attempts, 2);
});

test("one runner per registry: a second one finds the lock taken and runs nothing", async t => {
  const { db } = registry(t);
  raiseEvent(db, { kind: "probe", subject: "a" });
  assert.ok(takeLock(db, RUNNER_LOCK, "other", { ttlMs: 60_000 }));
  assert.deepEqual(await runOnce(db), { ran: false, done: [] });
  assert.equal(getEvent(db, 1)?.handledAt, null);
});

test("a spawned runner is detached, sees none of the caller's secrets, and handles the probe", async t => {
  const { file, db } = registry(t);
  raiseEvent(db, { kind: "probe", subject: "spawned" });
  const child = spawnRunner(file, { env: { ...process.env, HERDGATE_TOKEN: "secret", HERDGATE_MEMBER: "w1", HERDR_SOCKET_PATH: "/tmp/sock", HERDR_PANE_ID: "p1" } });
  assert.ok(child.pid);
  const deadline = Date.now() + 15_000;
  let event = getEvent(db, 1);
  while (!event?.handledAt && Date.now() < deadline) { await delay(50); event = getEvent(db, 1); }
  assert.ok(event?.handledAt, "the runner handled the event");
  assert.equal(event.error, null);
  assert.notEqual(event.result.pid, process.pid, "in a process of its own");
  assert.deepEqual(event.result.inherited, [], "no HERDGATE_*, HERDR_* or Pi session variable reached it");
  // The runner is detached and outlives its answer: `handledAt` is written before its own store is closed
  // (runner.mjs: runOnce, then store.close()), and the directory goes away under it at cleanup - one
  // ENOTEMPTY in the gate on 7534fcec, alone 5 / 5. So it is waited for, bounded, not assumed gone.
  await Promise.race([once(child, "exit"), delay(15_000)]);
});

test("a spawned runner asks Herdr for one inbox-scan after its jobs, and only then; the socket stays out of what a job inherits", async t => {
  const { file, db } = registry(t);
  const calls = join(dirname(file), "herdr-calls.log");
  const fake = join(dirname(file), "herdr");
  writeFileSync(fake, `#!/bin/sh\nprintf '%s\\n' "$*" >> "${calls}"\nprintf '{"result":{"ok":true}}'\n`, { mode: 0o700 });
  const env = { ...process.env, HERDR_SOCKET_PATH: "/tmp/herdr.sock", HERDR_BIN_PATH: fake };
  // Nothing to run: nothing is due, Herdr is not asked.
  await once(spawnRunner(file, { env }), "exit");
  assert.equal(existsSync(calls), false);
  // A gate's inform or steer waits for a pass of the controller, which no pane event wakes once the
  // recipient's turn is over (found on real Herdr: queued for 60 s, the watcher's round is 5 minutes).
  raiseEvent(db, { kind: "probe", subject: "spawned" });
  await once(spawnRunner(file, { env }), "exit");
  assert.equal(readFileSync(calls, "utf8"), "plugin action invoke dev.herdgate.agents.inbox-scan\n");
  assert.deepEqual(getEvent(db, 1)?.result?.inherited, [], "the socket and the binary travelled as arguments");
});
