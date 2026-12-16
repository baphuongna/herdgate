// The review index of a host (plugin/agents/server/review-index.mjs, O.9 §4, D11-C1): one row per
// request the host holds a record of — every readable report file, plus the current request of every
// worker still in the registry — with the parent's own verdict pending first. The rows name ids,
// phases, times and codes only: no path, no reply, no brief ever travels (the detail sheet reads its
// own report). The records here copy the shapes `reportRecord` and the registry keep; the controller
// part reads hand-made report files and a Store in a temp state directory, the way `history()` does.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reviewIndexOf, reviewLine } from "../plugin/agents/server/review-index.mjs";
import { controller } from "../plugin/agents/server/control.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { readFileSync } from "node:fs";
// The public CLI dispatch in `server/index.mjs` has an allow-list (`agentCommands`); a `case` added to
// `delegate.mjs` but not to that list is unreachable from `herdgate agents <cmd>` — the CLI `review` of
// O9-2 shipped that way and only a run against the real plugin showed it ("The dashboard opens from a
// Herdgate Agents keybinding…"). Every case label of the delegate's switch must be a public command.
test("CLI dispatch: every delegate case label is a public agent command in index.mjs", () => {
  const root = join(import.meta.dirname, "..");
  const index = readFileSync(join(root, "plugin/agents/server/index.mjs"), "utf8");
  const delegate = readFileSync(join(root, "plugin/agents/server/delegate.mjs"), "utf8");
  const listed = new Set([...index.match(/const agentCommands = new Set\(\[([^\]]*)\]\)/)![1].matchAll(/"([a-z-]+)"/g)].map((m) => m[1]));
  const cases = new Set([...delegate.matchAll(/^\s+case "([a-z-]+)":/gm)].map((m) => m[1]));
  assert.ok(cases.size >= 10, `parse found only ${cases.size} cases`);
  assert.deepEqual([...cases].filter((name) => !listed.has(name)), [], "delegate cases missing from index.mjs agentCommands");
});

const T0 = Date.parse("2026-12-06T01:00:00.000Z");
const ms = (n: number) => T0 + n;
const W1 = "e89bf7e3-f6f4-49b3-a3e4-d8a37c222710";
const W2 = "0f6d3f4e-6b1e-4a7e-9d5e-2f1f6f8e9a1b";
const W3 = "cea23b70-9ea5-47fc-a5a5-f80c6fe34df3";
const R1 = "3711595e-c865-431a-94aa-e63acde63758";
const R2 = "4e691948-0000-4000-8000-000000000002";
const R3 = "51d3f2a6-0000-4000-8000-000000000003";
const R4 = "6a7e0c95-0000-4000-8000-000000000004";
const WF = "5b7d1b5c-0000-4000-8000-000000000005";
const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const HEAD2 = "131dccad4d1e0b6d0e5f4a3b2c1d0e9f8a7b6c5d";
const HASH = `sha256:${"3".repeat(64)}`;
const clock = (at: number) => new Date(at).toISOString();

/** A report as `reportRecord` writes it (and as the current request's report is built). */
function report(extra: object = {}) {
  return { v: 1, workflowId: WF, workerId: W1, requestId: R1, startedAt: ms(1000), phaseAt: ms(20_000), phase: "settled",
    result: { status: "reply", reply: "SECRET REPLY" }, delivery: { phase: "accepted" }, brief: "SECRET BRIEF",
    cwd: "/home/someone/repo", transcriptDir: "/home/someone/transcripts", mode: "advisor", role: "advisor", ...extra };
}
/** A registry worker whose current request is `request`. */
function worker(id: string, request: object | null, extra: object = {}) {
  return { id, workflowId: WF, mode: "advisor", role: "advisor", status: "idle", createdAt: ms(0),
    parent: { paneId: "w1:p1", terminalId: "term_parent", workspaceId: "w1", tabId: "w1:t1" }, log: [], request, ...extra };
}
const verification = (extra: object = {}) => ({ v: 1, request: { workflowId: WF, workerId: W1, requestId: R1 }, source: "run",
  reportHash: HASH, headSha: HEAD, dirty: false, at: null, exit: 0, dryRun: false, ranAt: null, finishedAt: null, runner: null,
  summary: { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 0, total: 2 },
  suites: [{ name: "roster", build: "web", status: "pass", exit: 0, durationMs: 1200, skipKind: null, reason: null }], findings: [],
  status: "verified", headMatch: true, boundAt: null, ...extra });

test("one row per request: every field the queue needs, and no path, reply or brief ever travels", () => {
  const { rows, nextCursor, sourceState } = reviewIndexOf({ reports: [report({ verification: verification(), tree: { branch: "main", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: false }, retirement: { phase: "closed", by: "auto", reason: "pane_gone", at: ms(60_000) } })], now: T0 });
  assert.equal(rows.length, 1);
  assert.equal(nextCursor, null, "one row: the page is the whole index");
  assert.deepEqual(rows[0], {
    requestRef: { workflowId: WF, workerId: W1, requestId: R1 },
    asOf: T0, startedAt: ms(1000), endedAt: ms(20_000), outcome: "reply", mode: "advisor", role: "advisor",
    delivery: { phase: "accepted" },
    proof: { status: "verified", headSha: HEAD, headMatch: true, reportHash: HASH, exit: 0, source: "run" },
    candidateSha: HEAD, dirtyAtEnd: false, worktreeRef: { branch: "main" }, retired: true,
  }, "the row is the queue's own shape, not the report's");
  assert.deepEqual(sourceState, { reports: 1, skipped: 0, live: 0, since: "0.11.0" });
  assert.doesNotMatch(JSON.stringify(rows), /SECRET|brief|reply":|cwd|transcript|retirement/, "ids, phases, times and codes only");
});

test("unverdicted rows first, then verdicted; within each group startedAt descending; the same records give the same index", () => {
  const reports = [
    report({ requestId: R1, startedAt: ms(5000), phaseAt: ms(9000), verdict: { decision: "accept", note: "ok", at: ms(9500), by: "parent" } }),
    report({ requestId: R2, startedAt: ms(3000), phaseAt: ms(8000) }),
    report({ workerId: W2, requestId: R3, startedAt: ms(4000), phaseAt: ms(8500) }),
    report({ requestId: R4, startedAt: ms(4500), phaseAt: ms(8600), verdict: { note: "cannot say yet", at: ms(8900), by: "parent" } }),
    report({ requestId: R1, startedAt: ms(2000), phaseAt: ms(7000), verdict: { decision: "defer", note: null, at: ms(7500), by: "parent" } }),
  ];
  const once = reviewIndexOf({ reports, limit: 10, now: T0 });
  assert.deepEqual(once.rows.map((row: { requestRef: { requestId: string; workerId: string } }) => [row.requestRef.requestId, row.requestRef.workerId]),
    [[R4, W1], [R3, W2], [R2, W1], [R1, W1], [R1, W1]], "no verdict first (newest first), then the verdicted ones; a verdict without a decision is no verdict yet");
  assert.deepEqual(once.rows.map((row: { verdict?: unknown }) => row.verdict ?? null),
    [null, null, null, { decision: "accept", note: "ok", at: ms(9500), by: "parent" }, { decision: "defer", note: null, at: ms(7500), by: "parent" }],
    "the verdict is the parent's own words, note and all; a record that decided nothing stays pending");
  const twice = reviewIndexOf({ reports: JSON.parse(JSON.stringify(reports)), limit: 10, now: T0 });
  assert.deepEqual(once, twice, "the same data gives the same index");
});

test("the cursor is the last row's <startedAt>:<requestId>; it continues after that row; a page that ends the list says null", () => {
  const reports = [report({ requestId: R1, startedAt: ms(5000) }), report({ requestId: R2, startedAt: ms(4000) }), report({ requestId: R3, workerId: W2, startedAt: ms(3000) })];
  const first = reviewIndexOf({ reports, limit: 2, now: T0 });
  assert.equal(first.nextCursor, `${ms(4000)}:${R2}`, "the cursor names the last row shown");
  const second = reviewIndexOf({ reports, cursor: first.nextCursor, limit: 2, now: T0 });
  assert.deepEqual(second.rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R3]);
  assert.equal(second.nextCursor, null, "the index is exhausted");
  // A page that lands exactly on the last row has nothing after it: null, not a cursor to an empty page.
  const whole = reviewIndexOf({ reports, limit: 3, now: T0 });
  assert.equal(whole.nextCursor, null);
  const exact = reviewIndexOf({ reports, cursor: `${ms(3000)}:${R3}`, limit: 2, now: T0 });
  assert.deepEqual([exact.rows.length, exact.nextCursor], [0, null], "the cursor after the last row is an empty page, and it says so");
  assert.deepEqual(second.sourceState, { reports: 3, skipped: 0, live: 0, since: "0.11.0" }, "sourceState describes the whole scan, not the page");
});

test("a cursor the index no longer holds is refused, so the client reads again from the start; junk is not tried", () => {
  assert.throws(() => reviewIndexOf({ reports: [], cursor: `${ms(1000)}:${R1}` }), (error: Error) =>
    /Unknown cursor .*: no such request in the index \(the report changed\); read again from the start/.test(error.message));
  for (const bad of ["", "x", `${ms(1000)}`, `${ms(1000)}:`, `:${R1}`, "not-a-cursor"]) {
    assert.throws(() => reviewIndexOf({ reports: [], cursor: bad }), (error: Error) => /cursor must be <startedAt>:<requestId>/.test(error.message), JSON.stringify(bad));
  }
});

test("limit: 50 by default; 1 to 200 accepted; anything else is refused before any row is read", () => {
  const reports = Array.from({ length: 51 }, (_, i) => report({ requestId: `${R1.slice(0, 7)}${String(i).padStart(5, "0")}`, startedAt: ms(i * 1000), phaseAt: ms(i * 1000 + 1) }));
  const page = reviewIndexOf({ reports, now: T0 });
  assert.deepEqual([page.rows.length, page.nextCursor], [50, `${ms(1000)}:${R1.slice(0, 7)}00001`], "the default page is 50 rows, newest first, the cursor on the last one shown");
  assert.equal(reviewIndexOf({ reports: reports.slice(0, 3), limit: 1, now: T0 }).rows.length, 1);
  assert.equal(reviewIndexOf({ reports: reports.slice(0, 3), limit: 200, now: T0 }).rows.length, 3);
  for (const bad of [0, -1, 201, 2.5, "5", null, true]) {
    assert.throws(() => reviewIndexOf({ reports: [], limit: bad }), (error: Error) => /limit must be a whole number from 1 to 200/.test(error.message), String(bad));
  }
});

test("a live current request wins over its report file; its delivery carries phase, outcome and acceptedAt; a file's keeps the phase alone", () => {
  const onFile = report({ requestId: R4, startedAt: ms(2000), phaseAt: ms(9000), delivery: { phase: "pending" } });
  const live = report({ requestId: R4, startedAt: ms(2000), phaseAt: ms(9000), delivery: { phase: "accepted", outcome: "reply", acceptedAt: ms(30_000), session: { id: "s1" }, result: { status: "reply" } } });
  const earlier = report({ requestId: R2, startedAt: ms(1000), phaseAt: ms(8000), delivery: { phase: "accepted" } });
  const { rows, sourceState } = reviewIndexOf({ reports: [onFile, earlier], live: [live], now: T0 });
  assert.deepEqual(rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R4, R2]);
  const current = rows[0]!;
  assert.deepEqual(current.delivery, { phase: "accepted", outcome: "reply", acceptedAt: ms(30_000) }, "the live record's delivery: three fields, nothing of its session or result");
  assert.equal(rows[1]!.delivery!.phase, "accepted");
  assert.equal("outcome" in (rows[1]!.delivery ?? {}), false, "a file's report keeps the phase alone, as reportRecord writes it");
  assert.deepEqual(sourceState, { reports: 2, skipped: 0, live: 1, since: "0.11.0" }, "the superseded file was read (counted), the live request indexed");
  assert.doesNotMatch(JSON.stringify(current), /session|SECRET/, "no session, no reply text");
});

test("entries that cannot make a row are counted in skipped, never silent — unreadable files and malformed records alike", () => {
  const { rows, nextCursor, sourceState } = reviewIndexOf({ reports: [null, {}, "junk", { requestId: R1 }, { workerId: W1, requestId: R1 }, report({ startedAt: "later" })], live: [null, { workerId: W1 }], now: T0 });
  assert.deepEqual([rows.length, nextCursor], [0, null]);
  assert.deepEqual(sourceState, { reports: 0, skipped: 8, live: 0, since: "0.11.0" });
});

test("endedAt is the end of a final phase (never startedAt itself); a request still running has none; the row says who retired it", () => {
  const rows = reviewIndexOf({ reports: [
    report({ phase: "settled", phaseAt: ms(20_000) }),
    report({ requestId: R2, phase: "working", phaseAt: ms(21_000) }),
    report({ requestId: R3, workerId: W2, phase: "unverified", phaseAt: ms(1000), startedAt: ms(1000) }),
    report({ requestId: R4, phase: "response_observed", phaseAt: null, retirement: null }),
  ], now: T0 }).rows;
  assert.deepEqual(rows.map((row: { endedAt: number | null }) => row.endedAt), [ms(20_000), null, null, null]);
  assert.equal(rows[3]!.retired, false, "no retirement on record: false, not absent");
});

test("the proof is the compact verification without suites or findings; candidateSha is the proof's headSha, else the tree's headAtEnd", () => {
  const rows = reviewIndexOf({ reports: [
    report({ requestId: R1, verification: verification({ status: "partial", headSha: HEAD2, headMatch: false, exit: 1 }), tree: { branch: "task/x", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: true } }),
    report({ requestId: R2, verification: verification({ status: "unbound", reportHash: "not-a-hash", headSha: null, headMatch: null, exit: null }), tree: { branch: "main", headAtStart: HEAD, headAtEnd: HEAD2, dirtyAtEnd: false } }),
    report({ requestId: R3, workerId: W2, verification: "junk", tree: { branch: null, headAtStart: null, headAtEnd: HEAD2, dirtyAtEnd: null } }),
    report({ requestId: R4, tree: null }),
  ], now: T0 }).rows;
  assert.deepEqual(rows[0]!.proof, { status: "partial", headSha: HEAD2, headMatch: false, reportHash: HASH, exit: 1, source: "run" }, "six fields, no suites, no findings");
  assert.equal(rows[0]!.candidateSha, HEAD2, "the proof's headSha wins");
  assert.deepEqual(rows[1]!.proof, { status: "unbound", headSha: null, headMatch: null, reportHash: null, exit: null, source: "run" }, "a hash that is not sha256:<64 hex> is null");
  assert.equal(rows[1]!.candidateSha, HEAD2, "no proof head: the tree's headAtEnd");
  assert.equal(rows[2]!.proof, null, "junk verification is no proof");
  assert.equal(rows[2]!.candidateSha, HEAD2);
  assert.deepEqual([rows[2]!.dirtyAtEnd, rows[2]!.worktreeRef], [null, null], "a tree without a branch pins no worktree");
  assert.deepEqual([rows[3]!.proof, rows[3]!.candidateSha, rows[3]!.worktreeRef], [null, null, null]);
  assert.equal(rows[0]!.dirtyAtEnd, true);
});

test("reviewLine: one CLI line — time, 8 hex of the request, role, the three facts and the verdict", () => {
  const row = reviewIndexOf({ reports: [report({ verdict: { decision: "need evidence", note: "no proof of the merge", at: ms(95_000), by: "parent" } })], now: T0 }).rows[0]!;
  assert.equal(reviewLine(row, clock), `   ${new Date(ms(1000)).toISOString()} request ${R1.slice(0, 8)} advisor · delivery accepted · verify none · verdict need evidence — no proof of the merge · ended ${new Date(ms(20_000)).toISOString()}`);
  const bare = reviewIndexOf({ reports: [report({ requestId: R2, result: null, delivery: null, phase: "working", phaseAt: ms(21_000) })], now: T0 }).rows[0]!;
  assert.equal(reviewLine(bare, clock), `   ${new Date(ms(1000)).toISOString()} request ${R2.slice(0, 8)} advisor · delivery — · verify none · verdict pending`);
});

// ---- the controller: every report file of the host + the live requests of its registry ----

/** A temp state directory with hand-made report files, and a Store holding `workers`. */
function stateWith(t: import("node:test").TestContext, files: [string, string, string | null][], workers: object[]) {
  const dir = mkdtempSync(join(tmpdir(), "hg-review-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state, { recursive: true });
  const herdrCalls: string[] = [];
  const herdr = { snapshot: () => { herdrCalls.push("snapshot"); throw new Error("Herdr is not asked by the review index"); } };
  for (const [workerId, requestId, content] of files) {
    mkdirSync(join(state, "reports", workerId), { recursive: true });
    if (content !== null) writeFileSync(join(state, "reports", workerId, `${requestId}.json`), content);
  }
  const store = new Store(databasePath(state));
  if (workers.length) store.add(workers as never[]);
  const control = controller(herdr as never, store, { state, config: join(dir, "config") } as never, {} as never);
  return { control, herdrCalls: () => herdrCalls, done: () => store.close() };
}
const file = (requestId: string, extra: object = {}) => JSON.stringify(report({ requestId, ...extra }), null, 2) + "\n";

test("the controller reads every report file and the live requests of the registry; a file it cannot read is counted, never silent; Herdr is not asked", (t) => {
  const live = { ...report({ requestId: R4, startedAt: ms(2500), phaseAt: ms(9500), delivery: { phase: "accepted", outcome: "reply", acceptedAt: ms(30_000) } }) };
  const { control, herdrCalls, done } = stateWith(t, [
    [W1, R1, file(R1, { startedAt: ms(1000), phaseAt: ms(9000), delivery: { phase: "accepted" }, verdict: { decision: "accept", note: "good", at: ms(92_000), by: "parent" } })],
    [W1, R2, "{ not json"],
    [W1, R4, file(R4, { startedAt: ms(2500), phaseAt: ms(9500), delivery: { phase: "pending" } })],
    [W2, R3, file(R3, { workerId: W2, startedAt: ms(1500), phaseAt: ms(8500), result: { status: "reply", reply: "SECRET REPLY" } })],
    ["not-a-uuid", "x.json", "{}"],
  ], [worker(W1, { id: R4, startedAt: ms(2500), at: ms(9500), phase: "settled", delivery: { phase: "accepted", outcome: "reply", acceptedAt: ms(30_000) }, result: { status: "reply" } }), worker(W3, null)]);
  try {
    const { rows, nextCursor, sourceState } = control.reviewIndex({ limit: 10 });
    assert.deepEqual(rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R4, R3, R1], "unverdicted first (newest first), then the verdicted one; R2's unreadable file made no row");
    assert.equal(rows.find((row: { requestRef: { requestId: string } }) => row.requestRef.requestId === R4)!.delivery!.outcome, "reply", "the live request's own delivery");
    assert.equal(nextCursor, null);
    assert.deepEqual(sourceState, { reports: 3, skipped: 2, live: 1, since: "0.11.0" }, "R2 and the non-uuid directory are counted; W3 has no request");
    assert.doesNotMatch(JSON.stringify(rows), /SECRET|cwd|paneId/, "no path, no reply");
    assert.deepEqual(herdrCalls(), [], "the index reads files and the registry only: no Herdr call, no pane, nothing written");
  } finally { done(); }
});

test("the controller pages with the cursor and refuses one the reports no longer hold; a report arriving after page 1 is on page 2", (t) => {
  const { control, done } = stateWith(t, [
    [W1, R1, file(R1, { startedAt: ms(5000), phaseAt: ms(9000) })],
    [W1, R2, file(R2, { startedAt: ms(4000), phaseAt: ms(8000) })],
  ], [worker(W2, { id: R3, startedAt: ms(3000), at: ms(7000), phase: "settled", delivery: { phase: "pending" } })]);
  try {
    const first = control.reviewIndex({ limit: 2 });
    assert.deepEqual(first.rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R1, R2]);
    assert.equal(first.nextCursor, `${ms(4000)}:${R2}`);
    const second = control.reviewIndex({ cursor: first.nextCursor, limit: 2 });
    assert.deepEqual(second.rows.map((row: { requestRef: { requestId: string; workerId: string } }) => [row.requestRef.requestId, row.requestRef.workerId]), [[R3, W2]]);
    assert.equal(second.nextCursor, null);
    assert.throws(() => control.reviewIndex({ cursor: `${ms(1000)}:${R4}` }), /Unknown cursor .*read again from the start/);
    assert.throws(() => control.reviewIndex({ limit: 0 }), /limit must be a whole number from 1 to 200/);
  } finally { done(); }
});

test("a state with no reports and no workers is an empty index, not an error", (t) => {
  const { control, done } = stateWith(t, [], []);
  try {
    assert.deepEqual(control.reviewIndex(), { rows: [], nextCursor: null, sourceState: { reports: 0, skipped: 0, live: 0, since: "0.11.0" } });
  } finally { done(); }
});

// herdgate-teams ticket 01: the queue's order moves a row once the parent gives it a verdict. A cursor
// names where the page ended in that order, so the rows after it are read whatever moved since.
test("a verdict given between two pages does not skip the rows after the cursor: the page continues where the order left off", () => {
  const reports = [file(R1, { startedAt: ms(5000) }), file(R2, { startedAt: ms(4000) }), file(R3, { startedAt: ms(3000) })].map(text => JSON.parse(text));
  const first = reviewIndexOf({ reports, limit: 2, now: T0 });
  assert.deepEqual(first.rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R1, R2]);
  assert.equal(first.nextCursor, `${ms(4000)}:${R2}`, "an unjudged row's cursor is as before");
  // The parent judges R2, the row the cursor names: it moves behind every unjudged row.
  reports[1] = { ...reports[1], verdict: { decision: "accept", note: "", at: ms(9000), by: "parent" } };
  const second = reviewIndexOf({ reports, cursor: first.nextCursor!, limit: 2, now: T0 });
  assert.deepEqual(second.rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R3, R2], "R3 is not skipped; R2 comes again, now judged");
  assert.equal(second.nextCursor, null);
  // A cursor that ends on a judged row continues inside the judged rows.
  const judged = reviewIndexOf({ reports: [...reports, JSON.parse(file(R4, { startedAt: ms(2000), verdict: { decision: "reject", note: "", at: ms(9500), by: "parent" } }))], limit: 2, now: T0 });
  assert.deepEqual(judged.rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R1, R3]);
  const rest = reviewIndexOf({ reports: [...reports, JSON.parse(file(R4, { startedAt: ms(2000), verdict: { decision: "reject", note: "", at: ms(9500), by: "parent" } }))], cursor: judged.nextCursor!, limit: 1, now: T0 });
  assert.deepEqual(rest.rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R2]);
  assert.equal(rest.nextCursor, `${ms(4000)}:${R2}:v`, "a judged row's cursor says it was judged");
  const last = reviewIndexOf({ reports: [...reports, JSON.parse(file(R4, { startedAt: ms(2000), verdict: { decision: "reject", note: "", at: ms(9500), by: "parent" } }))], cursor: rest.nextCursor!, limit: 5, now: T0 });
  assert.deepEqual(last.rows.map((row: { requestRef: { requestId: string } }) => row.requestRef.requestId), [R4]);
});
