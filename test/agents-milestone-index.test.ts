// The milestone index of a host (O9-5, plugin/agents/server/milestone-index.mjs; D13
// `04-decisions.md:572–588`): one row per moment the records actually date — the dispatch of a
// request, the parent's verdict on it, the end of a verification run — and nothing else. What this
// file pins, beyond the field lists:
//   • `at` is only a time someone wrote: a proof without `finishedAt` makes no row, and `verification.at`
//     (the HEAD a run measured) is never read as a moment — the flaw that would put a milestone in 1970;
//   • the rows are a whitelist: no path, no verdict note, no reply, no brief ever travels;
//   • a live request wins over the file that describes the same request, so one moment is one row.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { milestonesOf, milestoneId, milestoneLine, MILESTONE_KINDS } from "../plugin/agents/server/milestone-index.mjs";
import { controller } from "../plugin/agents/server/control.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";

const T0 = Date.parse("2026-12-06T01:00:00.000Z");
const ms = (n: number) => T0 + n;
const iso = (at: number) => new Date(at).toISOString();
const W1 = "e89bf7e3-f6f4-49b3-a3e4-d8a37c222710";
const W2 = "0f6d3f4e-6b1e-4a7e-9d5e-2f1f6f8e9a1b";
const R1 = "3711595e-c865-431a-94aa-e63acde63758";
const R2 = "4e691948-0000-4000-8000-000000000002";
const WF = "5b7d1b5c-0000-4000-8000-000000000005";
const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const HEAD2 = "131dccad4d1e0b6d0e5f4a3b2c1d0e9f8a7b6c5d";
const HASH = `sha256:${"3".repeat(64)}`;

/** A report as `reportRecord` writes it. */
function report(extra: object = {}) {
  return { v: 1, workflowId: WF, workerId: W1, requestId: R1, startedAt: ms(1000), phaseAt: ms(20_000), phase: "settled",
    result: { status: "reply", reply: "SECRET REPLY" }, delivery: { phase: "accepted" }, brief: "SECRET BRIEF",
    cwd: "/home/someone/repo", transcriptDir: "/home/someone/transcripts", mode: "advisor", role: "advisor", ...extra };
}
/** A verification as `bindVerification` writes it: `at` is the HEAD the run measured, `finishedAt` a time. */
const verification = (extra: object = {}) => ({ v: 1, request: { workflowId: WF, workerId: W1, requestId: R1 }, source: "run",
  reportHash: HASH, headSha: HEAD, dirty: false, at: HEAD2, exit: 0, dryRun: false, ranAt: iso(ms(2000)), finishedAt: iso(ms(30_000)),
  runner: { node: "v22.23.5", platform: "linux" }, summary: { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 0, total: 2 },
  suites: [{ name: "roster", build: "web", status: "pass", exit: 0, durationMs: 1200, skipKind: null, reason: null }], findings: [],
  status: "verified", headMatch: true, boundAt: iso(ms(31_000)), ...extra });

test("three kinds from one report: the dispatch, the parent's verdict, and the end of a verification run", () => {
  const { rows, source } = milestonesOf({ reports: [report({ verdict: { decision: "accept", note: "SECRET NOTE", at: ms(40_000), by: "parent" }, verification: verification(), tree: { branch: "main", headAtEnd: HEAD, dirtyAtEnd: false } })] });
  assert.deepEqual(rows.map((row: { kind: string }) => row.kind), ["request", "verify", "verdict"], "oldest first: dispatch, then the run's end, then the verdict");
  assert.deepEqual(rows[0], { at: ms(1000), kind: "request", workflowId: WF, workerId: W1, requestId: R1, sourceRef: HEAD, status: "reply", label: null, environment: null, id: `request:${R1}` });
  assert.deepEqual(rows[1], { at: ms(30_000), kind: "verify", workflowId: WF, workerId: W1, requestId: R1, sourceRef: HEAD, status: "verified", label: null, environment: null, id: `verify:${R1}` });
  assert.deepEqual(rows[2], { at: ms(40_000), kind: "verdict", workflowId: WF, workerId: W1, requestId: R1, sourceRef: null, status: "accept", label: null, environment: null, id: `verdict:${R1}` });
  assert.deepEqual(source, { workers: 0, reports: 1, skipped: 0 }, "one report read, three rows made, nothing skipped");
  assert.doesNotMatch(JSON.stringify(rows), /SECRET|someone|transcripts|note|brief|reply":/, "a row is ids, a time and a code");
});

test("at is only a moment someone wrote: no verdict.at and no verification.finishedAt makes no row, and `at` of a proof is never read as a time", () => {
  // `at` on a bound proof is the HEAD the run measured (`bindVerification`), so reading it as a time
  // would put the milestone in 1970 — and `verification.at: null` in the measured records is the norm.
  const { rows, source } = milestonesOf({ reports: [
    report({ verdict: { decision: "accept", note: "no stamp", at: null, by: "parent" }, verification: verification({ finishedAt: null }) }),
  ] });
  assert.deepEqual(rows.map((row: { kind: string }) => row.kind), ["request"], "only the dispatch is dated");
  assert.deepEqual(source, { workers: 0, reports: 1, skipped: 0 }, "a report that made a row is not skipped, even if its later moments are undated");
  // A verification that carries no `finishedAt` at all (a hand-attached proof) is the same: no row.
  const attached = milestonesOf({ reports: [report({ verification: { v: 1, reportHash: HASH, headSha: HEAD, status: "verified", at: null, exit: 0, dryRun: false } })] });
  assert.deepEqual(attached.rows.map((row: { kind: string }) => row.kind), ["request"]);
  // A `finishedAt` that is not a date is no date either.
  const junk = milestonesOf({ reports: [report({ verification: verification({ finishedAt: "yesterday" }) })] });
  assert.deepEqual(junk.rows.map((row: { kind: string }) => row.kind), ["request"]);
  // `at` của một bằng chứng là HEAD đã đo, KHÔNG phải thời gian — nhưng một proof gắn tay có thể mang `at`
  // là SỐ. Đọc số đó như mili-giây là đặt mốc verify vào 1970: không có dòng nào là câu trả lời đúng.
  const numeric = milestonesOf({ reports: [report({ verification: verification({ finishedAt: null, at: 1_796_000_000_000 }) })] });
  assert.deepEqual(numeric.rows.map((row: { kind: string }) => row.kind), ["request"], "`verification.at` không bao giờ được đọc như một mốc thời gian");
  // Cùng luật cho `verdict.at`: một chuỗi ngày không phải `at` dạng số của plugin → không có dòng verdict.
  const stringAt = milestonesOf({ reports: [report({ verdict: { decision: "accept", at: "2026-12-06T01:00:00.000Z", by: "parent" } })] });
  assert.deepEqual(stringAt.rows.map((row: { kind: string }) => row.kind), ["request"]);
  // A report that cannot make any row at all is counted, never silent.
  const none = milestonesOf({ reports: [null, {}, "junk", { requestId: R1 }, { workerId: W1, requestId: R1, startedAt: "later" }] });
  assert.deepEqual([none.rows.length, none.source], [0, { workers: 0, reports: 0, skipped: 5 }]);
});

test("a request with no verdict yet still has its dispatch row; a result still running has no status", () => {
  const { rows } = milestonesOf({ reports: [report({ requestId: R2, phase: "working", phaseAt: ms(3000), result: null })] });
  assert.deepEqual(rows.map((row: { kind: string; status: string | null }) => [row.kind, row.status]), [["request", null]]);
  // 12 request còn sống trên máy này mang `startedAt: null` (từ 26/11, trước khi plugin ghi nó): không dòng
  // nào — không đoán bằng `phaseAt`. Đếm vào `source.skipped`, để "175/187" đọc ra được.
  const undated = milestonesOf({ live: [{ requestId: R2, workerId: W1, phase: "settled", phaseAt: ms(3000), startedAt: null }] });
  assert.deepEqual([undated.rows.length, undated.source], [0, { workers: 0, reports: 0, skipped: 1 }], "`startedAt: null` không phải một mốc");
});

test("sourceRef: the proof's HEAD, else the tree's HEAD at the end, else the branch, else null", () => {
  const refOf = (extra: object) => milestonesOf({ reports: [report(extra)] }).rows[0].sourceRef;
  assert.equal(refOf({ verification: verification({ headSha: HEAD2 }), tree: { branch: "main", headAtEnd: HEAD } }), HEAD2, "the proof's HEAD wins");
  assert.equal(refOf({ tree: { branch: "main", headAtEnd: HEAD } }), HEAD, "no proof: the tree's HEAD at the end");
  assert.equal(refOf({ tree: { branch: "task/x", headAtEnd: null } }), "task/x", "no HEAD: the branch names the source");
  assert.equal(refOf({ tree: null }), null, "223 of the 270 reports on this machine carry no tree at all");
  assert.equal(refOf({ verification: verification({ headSha: "not-a-sha" }), tree: { branch: null, headAtEnd: "0".repeat(40) } }), "0".repeat(40), "a 40-hex tree HEAD is still a commit");
});

test("a live request wins over the file that describes it, moment by moment: one row per id, never two", () => {
  const onFile = report({ requestId: R1, verification: verification({ finishedAt: iso(ms(30_000)) }) });
  // The live record is the fresher copy of the same request, and it carries no verification of its own
  // (this file's proof was attached to the report alone): the dispatch is the live one, the run's end is
  // the file's, and neither is doubled.
  const live = report({ requestId: R1, result: { status: "reply" } });
  const { rows, source } = milestonesOf({ reports: [onFile], live: [live] });
  assert.deepEqual(rows.map((row: { kind: string }) => row.kind), ["request", "verify"], "one dispatch, one run's end");
  assert.deepEqual(source, { workers: 1, reports: 1, skipped: 0 }, "both were read; the superseded file still counts as read");
  // A live record that carries the same verification gives one row, not two: the id is the same row.
  const both = milestonesOf({ reports: [onFile], live: [report({ requestId: R1, verification: verification({ finishedAt: iso(ms(30_000)) }) })] });
  assert.deepEqual(both.rows.map((row: { id: string }) => row.id), [`request:${R1}`, `verify:${R1}`], "the same moment read twice is still one row");
  // And when the two disagree about the run's end, the live record's time is the one that stands.
  const fresher = milestonesOf({ reports: [onFile], live: [report({ requestId: R1, verification: verification({ finishedAt: iso(ms(33_000)) }) })] });
  assert.deepEqual(fresher.rows.map((row: { at: number }) => row.at), [ms(1000), ms(33_000)], "the live record supersedes the file's copy of the same moment");
  // Two different requests keep their own moments even at the same millisecond.
  const same = milestonesOf({ reports: [report({ requestId: R1, startedAt: ms(5000) }), report({ workerId: W2, requestId: R2, startedAt: ms(5000) })] });
  assert.deepEqual(same.rows.map((row: { id: string }) => row.id), [`request:${R1}`, `request:${R2}`], "the id, not the position, tells two moments apart");
  assert.equal(new Set(same.rows.map(milestoneId)).size, 2);
});

test("ids are stable and unique per kind; the line names the request, never a path", () => {
  const { rows } = milestonesOf({ reports: [report({ verdict: { decision: "defer", at: ms(40_000), by: "parent" }, verification: verification() })] });
  assert.deepEqual(rows.map(milestoneId), rows.map((row: { id: string }) => row.id), "the id is on the row");
  assert.deepEqual(MILESTONE_KINDS, ["request", "verdict", "verify"]);
  assert.equal(milestoneLine(rows[2]), `   ${iso(ms(40_000))} verdict 3711595e · defer`);
  assert.equal(milestoneLine(rows[1]), `   ${iso(ms(30_000))} verify 3711595e · verified`);
});

test("the same reports give the same index, and the sort is by time then id", () => {
  const reports = [report({ requestId: R1, startedAt: ms(9000) }), report({ requestId: R2, startedAt: ms(1000) }), report({ workerId: W2, requestId: "0".repeat(8) + "-0000-4000-8000-000000000009", startedAt: ms(1000) })];
  const once = milestonesOf({ reports });
  const twice = milestonesOf({ reports: JSON.parse(JSON.stringify(reports)) });
  assert.deepEqual(once, twice);
  assert.deepEqual(once.rows.map((row: { at: number }) => row.at), [ms(1000), ms(1000), ms(9000)]);
  assert.deepEqual(once.rows.map((row: { id: string }) => row.id), [`request:${"0".repeat(8)}-0000-4000-8000-000000000009`, `request:${R2}`, `request:${R1}`], "a tie breaks on the id, so two pages never swap rows");
});

// ---- the controller: the same gather as the review index, Herdr never asked ----

test("the controller reads every report file and the live requests of the registry, asks Herdr nothing, and makes the same rows", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hg-milestone-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(join(state, "reports", W1), { recursive: true });
  const file = (requestId: string, extra: object = {}) => JSON.stringify(report({ requestId, ...extra }), null, 2) + "\n";
  writeFileSync(join(state, "reports", W1, `${R1}.json`), file(R1, { verdict: { decision: "accept", at: ms(40_000), by: "parent" }, verification: verification() }));
  writeFileSync(join(state, "reports", W1, `${R2}.json`), "{ not json");
  const herdrCalls: string[] = [];
  const herdr = { snapshot: () => { herdrCalls.push("snapshot"); throw new Error("Herdr is not asked by the milestone index"); } };
  const store = new Store(databasePath(state));
  store.add([{ id: W2, workflowId: WF, mode: "advisor", role: "advisor", status: "idle", createdAt: ms(0),
    parent: { paneId: "w1:p1", terminalId: "term_parent", workspaceId: "w1", tabId: "w1:t1" }, log: [],
    request: { id: R1 + "-live", startedAt: ms(2000), at: ms(9000), phase: "settled", delivery: { phase: "accepted", outcome: "reply", acceptedAt: ms(10_000) }, result: { status: "reply" } } }] as never[]);
  try {
    const control = controller(herdr as never, store, { state, config: join(dir, "config") } as never, {} as never);
    const { rows, source } = control.milestoneIndex();
    assert.deepEqual(rows.map((row: { kind: string; workerId: string }) => [row.kind, row.workerId]),
      [["request", W1], ["request", W2], ["verify", W1], ["verdict", W1]], "oldest first, across both workers");
    assert.deepEqual(source, { workers: 1, reports: 1, skipped: 1 }, "the unreadable file is counted, not silent");
    assert.doesNotMatch(JSON.stringify(rows), /SECRET|cwd|someone|paneId|transcripts/);
    assert.deepEqual(herdrCalls, [], "files and the registry only: no Herdr call, nothing written");
  } finally { store.close(); }
});

test("a state with no reports and no workers is an empty index, not an error; the review index is unchanged beside it", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hg-milestone-empty-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state, { recursive: true });
  const store = new Store(databasePath(state));
  try {
    const control = controller({ snapshot: () => { throw new Error("not asked"); } } as never, store, { state, config: join(dir, "config") } as never, {} as never);
    assert.deepEqual(control.milestoneIndex(), { rows: [], source: { workers: 0, reports: 0, skipped: 0 } });
    assert.deepEqual(control.reviewIndex(), { rows: [], nextCursor: null, sourceState: { reports: 0, skipped: 0, live: 0, since: "0.11.0" } }, "the review index still answers exactly as before");
  } finally { store.close(); }
});

test("the CLI dispatch knows nothing about milestones: the index is an adapter call, not a herdrgate agents subcommand", () => {
  const root = join(import.meta.dirname, "..");
  const index = readFileSync(join(root, "plugin/agents/server/index.mjs"), "utf8");
  assert.equal(/milestone/i.test(index), false, "the plugin's CLI surface is unchanged by O9-5");
});
