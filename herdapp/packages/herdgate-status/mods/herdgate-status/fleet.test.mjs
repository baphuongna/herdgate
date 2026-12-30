// node --test packages/herdgate-status/mods/herdgate-status/fleet.test.mjs
//
// `fleet.js` is the one read of `herdgate agents ls` every copy of this mod shares: a read on its
// way is joined, a good answer is reused for FRESH ms, and a read of every record answers a
// caller that asked only for the open ones. Pure — `ask` is a function and `now` a clock — so it
// is tested by calling it.
import test from "node:test";
import assert from "node:assert/strict";
import { fleet, FRESH } from "./fleet.js";

const good = (value) => ({ ok: true, value });
const workers = (ids) => ({ online: true, workers: ids.map((id) => ({ id })) });

// A read that stays open until `release()` is called, so two callers can meet on it.
function held(value) {
  let release;
  const promise = new Promise((resolve) => { release = () => resolve({ ok: true, value }); });
  return { promise, release };
}

test("two callers in the same moment share one CLI call", async () => {
  const calls = [];
  const stay = held(workers(["a"]));
  const f = fleet(async (all) => { calls.push(all); return stay.promise; }, { now: () => 1_000 });
  const first = f.read();
  const second = f.read({ all: false });
  assert.deepEqual(calls, [false]);
  stay.release();
  const [x, y] = await Promise.all([first, second]);
  assert.equal(calls.length, 1);
  assert.equal(x.ok, true);
  assert.equal(x.value, y.value);
  assert.equal(x.seq, 1);
  assert.equal(x.at, 1_000);
});

test("a good answer is reused within FRESH and read again after it", async () => {
  let calls = 0;
  let clock = 5_000;
  const f = fleet(async () => { calls++; return good(workers(["a"])); }, { now: () => clock });
  const first = await f.read();
  clock += FRESH - 1;
  const again = await f.read();
  assert.equal(calls, 1);
  assert.equal(again.seq, first.seq);
  clock += 1;
  const next = await f.read();
  assert.equal(calls, 2);
  assert.equal(next.seq, first.seq + 1);
  assert.equal(next.at, clock);
});

test("a read of every record answers a caller asking for the open ones, not the other way round", async () => {
  const calls = [];
  const f = fleet(async (all) => { calls.push(all); return good(workers(all ? ["a", "b"] : ["a"])); }, { now: () => 1_000 });
  const all = await f.read({ all: true });
  assert.deepEqual(calls, [true]);
  assert.equal(all.all, true);
  const open = await f.read();
  assert.deepEqual(calls, [true]);
  assert.equal(open.all, true);
  assert.deepEqual(open.value.workers.map((w) => w.id), ["a", "b"]);   // gate-cli narrows it to ["a"]
  // An open answer does not cover a read of every record.
  const calls2 = [];
  const g = fleet(async (all) => { calls2.push(all); return good(workers(all ? ["a", "b"] : ["a"])); }, { now: () => 1_000 });
  await g.read();
  await g.read({ all: true });
  assert.deepEqual(calls2, [false, true]);
});

test("a caller asking for every record while the open read is on its way waits for it and then asks", async () => {
  const calls = [];
  const stay = held(workers(["a"]));
  const f = fleet(async (all) => {
    calls.push(all);
    return all ? good(workers(["a", "b"])) : stay.promise;
  }, { now: () => 2_000 });
  const bar = f.read();
  const panel = f.read({ all: true });
  assert.deepEqual(calls, [false]);
  stay.release();
  const [x, y] = await Promise.all([bar, panel]);
  assert.deepEqual(calls, [false, true]);
  assert.equal(x.all, false);
  assert.equal(y.all, true);
  assert.deepEqual(y.value.workers.map((w) => w.id), ["a", "b"]);
  assert.equal(y.seq, 2);
});

test("a failed read is not kept, and the next ask tries again", async () => {
  let calls = 0;
  const f = fleet(async () => {
    calls++;
    if (calls === 1) return { ok: false, why: "herdgate exited 1" };
    if (calls === 3) throw new Error("timed out");
    return good(workers(["a"]));
  }, { now: () => 1_000 });
  const bad = await f.read();
  assert.deepEqual(bad, { ok: false, why: "herdgate exited 1" });
  assert.equal(f.latest(), null);
  const ok = await f.read();
  assert.equal(ok.ok, true);
  assert.equal(calls, 2);
  assert.equal(f.latest().seq, ok.seq);
  // A throw is a failed read, not a rejection, and the last good answer is still there.
  const thrown = await f.read({ force: true });
  assert.deepEqual(thrown, { ok: false, why: "timed out" });
  assert.equal(f.latest().seq, ok.seq);
});

test("force waits for a read on its way and reads again; simultaneous forces share one process", async () => {
  let calls = 0;
  const stay = held(workers(["x"]));
  const g = fleet(async () => { calls++; return calls === 1 ? stay.promise : good(workers(["new"])); }, { now: () => 1_000 });
  const old = g.read();
  const forced = g.read({ force: true });
  assert.equal(calls, 1, "the old process is not duplicated");
  stay.release();
  const [before, after] = await Promise.all([old, forced]);
  assert.equal(calls, 2);
  assert.deepEqual(before.value, workers(["x"]));
  assert.deepEqual(after.value, workers(["new"]));
  assert.ok(after.seq > before.seq);
  // Both refresh buttons clicked during one read wait for the same fresh result.
  const first = held(workers(["again"]));
  const h = fleet(async () => { calls++; return calls === 4 ? first.promise : good(workers(["next"])); }, { now: () => 2_000 });
  calls = 3;
  const aP = h.read({ force: true });
  const bP = h.read({ force: true });
  await new Promise(resolve => setImmediate(resolve));
  first.release();
  const [a, b] = await Promise.all([aP, bP]);
  assert.equal(calls, 4);
  assert.equal(a.seq, b.seq);
});

test("a complete fleet stays separate from a failed read and from a smaller scope", async () => {
  const answers = [
    workers(['open-old', 'closed-old']),
    { online: false, workers: [] },
    workers(['open-new']),
    workers(['open-old', 'closed-new']),
  ];
  const f = fleet(async () => good(answers.shift()), { now: () => 1_234 });
  const old = await f.read({ all: true });
  await f.read({ all: true, force: true });
  const succeeded = await f.read({ all: false, force: true });
  assert.equal(succeeded.ok, true);
  assert.equal(f.latest({ all: false, includeFailure: true }).ok, true);
  assert.equal(f.latest({ all: true, includeFailure: true }).ok, false, "an open-only success cannot clear a full read that failed");
  const restored = await f.read({ all: true, force: true });
  assert.equal(restored.seq, old.seq + 3);
  assert.deepEqual(f.latest({ all: true, includeFailure: true }).value, answers.length === 0 ? workers(['open-old', 'closed-new']) : null);
});

test("a smaller read after a full one keeps the full history available", async () => {
  const f = fleet(async (all) => good(all ? workers(['open', 'closed']) : workers(['open'])), { now: () => 50 });
  const complete = await f.read({ all: true });
  const small = await f.read({ all: false, force: true });
  assert.deepEqual(small.value, workers(['open']));
  assert.equal(f.latest({ all: true }).seq, complete.seq);
  const newer = await f.read({ all: true, force: true });
  assert.ok(newer.seq > small.seq);
});

test("latest is the last good answer for a caller asking for no more records, and null before a read", async () => {
  let clock = 7_000;
  const f = fleet(async (all) => good(workers(all ? ["a", "b"] : ["a"])), { now: () => clock, fresh: 10 });
  assert.equal(f.latest(), null);
  assert.equal(f.latest({ all: true }), null);
  const open = await f.read();
  assert.equal(f.latest().seq, open.seq);
  assert.equal(f.latest({ all: true }), null);
  const all = await f.read({ all: true });
  assert.equal(f.latest().seq, all.seq);
  assert.equal(f.latest({ all: true }).all, true);
  // It is the last answer even when it is older than FRESH: freshness is `read`'s rule.
  clock += 100;
  assert.equal(f.latest().seq, all.seq);
  const again = await f.read();
  assert.equal(again.seq, all.seq + 1);
});

test('offline snapshots and malformed replies never replace a good fleet or mask recovery', async () => {
  for (const invalid of [{ online: false, workers: [] }, {}, null, { workers: [null] }]) {
    const replies = [workers(['old']), invalid, workers(['new'])];
    const f = fleet(async () => good(replies.shift()), { now: () => 100 });
    await f.read();
    const offline = await f.read({ force: true });
    assert.equal(offline.ok, false);
    assert.match(offline.why, /offline|invalid/i);
    assert.deepEqual(f.latest().value, workers(['old']));
    assert.deepEqual((await f.read()).value, workers(['new']));
  }
});

test('a refresh from the status bar also tells the open panel about failure and recovery', async () => {
  const replies = [workers(['old']), { online: false, workers: [] }, workers(['new'])];
  const f = fleet(async () => good(replies.shift()), { now: () => 123 });
  const old = await f.read({ all: true });
  await f.read({ all: true, force: true });
  const problem = f.latest({ all: true, includeFailure: true });
  assert.equal(problem.ok, false);
  assert.match(problem.why, /offline/);
  assert.ok(problem.seq > old.seq);
  assert.equal(f.latest({ all: true }).seq, old.seq);
  const restored = await f.read({ all: true });
  assert.ok(restored.seq > problem.seq);
  assert.deepEqual(f.latest({ all: true, includeFailure: true }), restored);
});

test('a timer joining a manual refresh never replays the previous fresh answer', async () => {
  const next = held(workers(['new']));
  let calls = 0;
  const f = fleet(async () => ++calls === 1 ? good(workers(['old'])) : next.promise);
  await f.read({ all: true });
  const manual = f.read({ all: true, force: true });
  const timer = f.read();
  next.release();
  assert.deepEqual(await timer, await manual);
  assert.equal(calls, 2);
});
