// O7-1 §2 — VerifyProof: pure functions over a run directory and a request. The plugin recomputes
// the hash (never trusts report.hash), and the binding law holds in order: unbound → dry_run →
// failed → partial → verified.
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { bindVerification, compactVerification, MAX_COMPACT_FINDINGS, MAX_FINDINGS, MAX_SUITES, readRun, sha256Of, SKIP_KINDS, unboundWhy } from "../plugin/agents/server/verify-proof.mjs";

const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const request = { workflowId: "wf-1", workerId: "w-1", requestId: "r-1", tree: { cwd: "/repo", branch: "main", headAtStart: HEAD, headAtEnd: HEAD as string | null, dirtyAtEnd: false } };
const pass = (suite: string) => ({ suite, build: "web", status: "pass", exit: 0, durationMs: 1200, log: `logs/${suite}-web.log` });
const skip = (suite: string, skipKind: string | null) => ({ suite, build: null, status: "skipped", ...(skipKind ? { skipKind } : {}), reason: "why" });

/** A run as `readRun` would return it for a report the runner wrote, with its hash recorded — or not. */
function runOf(report: Record<string, unknown>, { recorded, bytes }: { recorded?: string | null; bytes?: Buffer } = {}) {
  const body = bytes ?? Buffer.from(`${JSON.stringify(report)}\n`);
  const reportHash = sha256Of(body);
  return { dir: "/run", file: "/run/report.json", bytes: body, report, reportHash, recorded: recorded === undefined ? reportHash : (recorded ?? "") };
}
const bind = (run: ReturnType<typeof runOf> | null, extra: Partial<typeof request> = {}, source: string = "attach") =>
  bindVerification({ run, request: { ...request, ...extra }, source, now: 1_700_000_000_000 });

test("readRun: the bytes, the hash recomputed from them and the one recorded; null when a file is missing or the report is not v1", t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-verify-proof-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(readRun(dir), null, "no report.json");
  const bytes = Buffer.from(`${JSON.stringify({ v: 1, exit: 0, jobs: [pass("a")] })}\n`);
  writeFileSync(join(dir, "report.json"), bytes);
  assert.equal(readRun(dir), null, "report.json without report.hash");
  writeFileSync(join(dir, "report.hash"), ` ${sha256Of(bytes)}\n`);
  const run = readRun(dir)!;
  assert.equal(run.reportHash, sha256Of(bytes), "recomputed from the bytes, newline included");
  assert.equal(run.recorded, sha256Of(bytes), "the recorded hash, trimmed");
  assert.equal(run.file, join(dir, "report.json"));
  assert.deepEqual(run.bytes, bytes);
  writeFileSync(join(dir, "report.hash"), "sha256:not-a-hash\n");
  assert.equal(readRun(dir)!.recorded, "sha256:not-a-hash", "a wrong-shaped hash is left for the binding law to refuse");
  writeFileSync(join(dir, "report.json"), "{not json");
  assert.equal(readRun(dir), null, "unparseable");
  writeFileSync(join(dir, "report.json"), JSON.stringify({ v: 2, jobs: [] }));
  assert.equal(readRun(dir), null, "another version");
  writeFileSync(join(dir, "report.json"), "[1]");
  assert.equal(readRun(dir), null, "not an object");
  assert.equal(readRun(join(dir, "report.json")), null, "a file is not a run directory");
});

test("unbound: nothing read, a hash that does not hold, a report with no job, or an exit that is not a whole number", () => {
  assert.equal(bind(null).status, "unbound");
  const report = { v: 1, head: HEAD, dirty: false, exit: 0, startedAt: 1_700_000_000_000, jobs: [pass("a")] };
  const intact = bind(runOf(report));
  assert.equal(intact.status, "verified");
  assert.equal(intact.reportHash, sha256Of(Buffer.from(`${JSON.stringify(report)}\n`)));
  // report.json edited after report.hash was written: the bytes no longer hash to what was recorded.
  const edited = bind(runOf({ ...report, exit: 1 }, { recorded: sha256Of(Buffer.from(`${JSON.stringify(report)}\n`)) }));
  assert.equal(edited.status, "unbound", "a changed report binds nothing, whatever it says");
  assert.equal(edited.exit, 1, "the fields are still read; only the status refuses");
  assert.match(unboundWhy(runOf(report, { recorded: "sha256:" + "0".repeat(64) }))!, /differs from what report\.hash recorded/);
  assert.equal(bind(runOf(report, { recorded: null })).status, "unbound", "an empty report.hash");
  assert.match(unboundWhy(runOf(report, { recorded: "" }))!, /missing or not sha256/);
  assert.equal(bind(runOf({ ...report, jobs: [] })).status, "unbound", "no job at all");
  assert.equal(bind(runOf({ ...report, jobs: "none" })).status, "unbound", "jobs not a list");
  assert.equal(bind(runOf({ ...report, v: 2 })).status, "unbound", "not a v1 report");
  assert.equal(bind(runOf({ ...report, exit: 0.5 })).status, "unbound", "a fractional exit");
  assert.equal(bind(runOf({ ...report, exit: null })).status, "unbound", "no exit");
  assert.match(unboundWhy(runOf({ ...report, exit: null }))!, /exit code is not a whole number/);
  assert.equal(unboundWhy(runOf(report)), null, "an intact report has nothing to explain");
});

test("dry_run: a plan is never a verification, whatever its jobs or exit; queued jobs are listed as skipped without a kind", () => {
  const proof = bind(runOf({ v: 1, head: HEAD, dirty: false, dryRun: true, exit: 0, startedAt: 1_700_000_000_000, jobs: [{ suite: "a", build: "web", status: "queued" }, skip("b", "selected")] }));
  assert.equal(proof.status, "dry_run");
  assert.equal(proof.dryRun, true);
  assert.deepEqual(proof.suites.map(s => [s.name, s.status, s.skipKind]), [["a", "skipped", null], ["b", "skipped", "selected"]]);
  assert.equal(bind(runOf({ v: 1, dryRun: true, exit: null, jobs: [{ suite: "a", status: "queued" }] })).status, "dry_run", "a dry run needs no exit code");
});

test("failed: a non-zero exit, or one job that failed, timed out or was refused; the first failing line is the reason", () => {
  const base = { v: 1, head: HEAD, dirty: true, exit: 0, startedAt: 1_700_000_000_000 };
  const failed = bind(runOf({ ...base, exit: 1, jobs: [pass("a")] }));
  assert.equal(failed.status, "failed");
  assert.deepEqual(failed.findings, []);
  const job = (status: string, extra: object = {}) => ({ suite: "s5", build: "web", status, exit: 1, durationMs: 3000, reason: "not ok 3 - it renders", log: "logs/s5-web.log", ...extra });
  for (const status of ["fail", "timeout", "refused"]) {
    const proof = bind(runOf({ ...base, jobs: [pass("a"), job(status)] }));
    assert.equal(proof.status, "failed", status);
    assert.deepEqual(proof.findings, [{ suite: "s5", build: "web", status, reason: "not ok 3 - it renders", log: "logs/s5-web.log" }]);
    assert.equal(proof.suites[1]!.reason, "not ok 3 - it renders");
    assert.equal(proof.dirty, true);
  }
  assert.deepEqual(failed.summary, { pass: 1, fail: 0, timeout: 0, refused: 0, skipped: 0, total: 1 }, "the summary counts jobs, not the exit");
});

test("partial: a passing run that skipped a suite for a reason of the run (--only, --builds, no change), or for one the report does not name", () => {
  for (const skipKind of ["selected", "builds", "changed"]) {
    const proof = bind(runOf({ v: 1, head: HEAD, dirty: false, exit: 0, startedAt: 1, jobs: [pass("a"), skip("b", skipKind)] }));
    assert.equal(proof.status, "partial", skipKind);
    assert.equal(proof.summary.skipped, 1);
  }
  assert.equal(bind(runOf({ v: 1, head: HEAD, exit: 0, startedAt: 1, jobs: [pass("a"), skip("b", null)] })).status, "partial", "a skip without a machine-readable kind (a report from before O7-1) is not assumed benign");
  assert.equal(bind(runOf({ v: 1, head: HEAD, exit: 0, startedAt: 1, jobs: [pass("a"), skip("b", "something_new")] })).status, "partial", "an unknown kind is not one of the five");
});

test("verified: only known fails and real fixtures left out; headMatch compares the report's HEAD with the request's tree at its end", () => {
  const report = { v: 1, head: HEAD, dirty: false, exit: 0, startedAt: 1_700_000_000_000, finishedAt: 1_700_000_004_000, at: null, worktree: "/repo", runner: { node: "v22.23.5", platform: "linux" }, jobs: [pass("a"), skip("b", "known_fail"), skip("c", "real_fixture")] };
  const proof = bind(runOf(report));
  assert.equal(proof.status, "verified");
  assert.equal(proof.headMatch, true);
  assert.equal(proof.ranAt, new Date(1_700_000_000_000).toISOString());
  assert.equal(proof.finishedAt, new Date(1_700_000_004_000).toISOString());
  assert.deepEqual(proof.runner, { node: "v22.23.5", platform: "linux" });
  assert.equal(proof.worktree, "/repo");
  assert.deepEqual(proof.summary, { pass: 1, fail: 0, timeout: 0, refused: 0, skipped: 2, total: 3 });
  assert.deepEqual(proof.suites.map(s => s.skipKind), [null, "known_fail", "real_fixture"]);
  assert.ok(!("log" in proof.suites[0]!), "suites carry no log; findings do");
  assert.equal(proof.source, "attach");
  assert.equal(proof.boundAt, new Date(1_700_000_000_000).toISOString());
  assert.deepEqual(proof.request, { workflowId: "wf-1", workerId: "w-1", requestId: "r-1" });
  assert.equal(bind(runOf(report), {}, "run").source, "run");
  assert.equal(bind(runOf(report), {}, "elsewhere").source, "attach", "an unknown source reads as attach");
  // HEAD moved between the run and the request's end, or is unknown on either side.
  assert.equal(bind(runOf(report), { tree: { ...request.tree, headAtEnd: "c3b8b3f5" + "0".repeat(32) } }).headMatch, false);
  assert.equal(bind(runOf(report), { tree: { ...request.tree, headAtEnd: null } }).headMatch, null);
  assert.equal(bind(runOf(report), { tree: undefined }).headMatch, null);
  assert.equal(bind(runOf({ ...report, head: null })).headMatch, null);
  assert.equal(bind(runOf({ ...report, head: "595dceb1" })).headSha, null, "a short SHA is not a HEAD");
  // Times: epoch milliseconds (the runner) or ISO text; anything else is null.
  assert.equal(bind(runOf({ ...report, startedAt: "2026-12-06T03:12:00Z", finishedAt: "yesterday" })).ranAt, "2026-12-06T03:12:00.000Z");
  assert.equal(bind(runOf({ ...report, startedAt: "2026-12-06T03:12:00Z", finishedAt: "yesterday" })).finishedAt, null);
  assert.equal(bind(runOf({ ...report, runner: { node: "v22" } })).runner, null);
  assert.equal(bind(runOf({ ...report, at: HEAD })).at, HEAD, "the --at commit is kept when it is a full SHA");
});

test("bounds: 400 suites (cut and said to be), 50 findings in a proof, 20 in the compact form, reasons cut at 240, malformed rows dropped", () => {
  const jobs = [
    { suite: "long", build: "web", status: "fail", exit: 1, durationMs: 1, reason: "not ok ".padEnd(300, "y") },
    null, "junk", { status: "pass" }, { suite: "odd", build: "web", status: "weird", exit: 0 },
    { suite: "odd2", build: "web", status: "pass", exit: "1", durationMs: 1.6 },
    ...Array.from({ length: 500 }, (_, i) => pass(`suite-${i}`)),
    ...Array.from({ length: 60 }, (_, i) => ({ suite: `bad-${i}`, build: "web", status: "fail", exit: 1, durationMs: 1, reason: "✖ " + "x".repeat(400), log: "logs/x.log" })),
  ];
  const proof = bind(runOf({ v: 1, head: HEAD, exit: 1, startedAt: 1, jobs: jobs as object[] }));
  assert.equal(proof.status, "failed");
  assert.equal(proof.suites.length, MAX_SUITES);
  assert.equal(proof.suitesTruncated, true);
  assert.equal(proof.summary.total, 564, "the summary counts every well-formed job, also those the list cuts; null and junk rows are no job");
  assert.equal(proof.findings.length, MAX_FINDINGS);
  assert.equal(proof.findings[0]!.reason!.length, 240, "a reason is cut at 240 characters");
  assert.deepEqual([proof.findings[0]!.suite, proof.findings.at(-1)!.suite], ["long", "bad-48"], "findings follow the jobs in order, cut at 50 like the list is at 400");
  assert.equal(proof.suites.find(s => s.name === "odd")!.status, "skipped", "a status the runner never writes reads as not run");
  assert.equal(proof.suites.find(s => s.name === "odd")!.reason, "not run (weird)");
  assert.equal(proof.suites.find(s => s.name === "odd")!.skipKind, null);
  assert.equal(proof.summary.pass, 502, "500 named, the nameless one and odd2 (a string exit is still a pass)");
  assert.equal(bind(runOf({ v: 1, head: HEAD, exit: 0, startedAt: 1, jobs: [{ status: "pass" }] })).suites[0]!.name, "unknown", "a job without a suite is 'unknown', never invented");
  assert.equal(proof.suites.at(-1)!.name, "suite-395", "the suite list is the first 400 jobs in order");
  assert.equal(proof.suites[0]!.reason!.length, 240);
  const compact = compactVerification(proof)!;
  assert.equal(compact.findings.length, MAX_COMPACT_FINDINGS);
  assert.ok(!("suites" in compact));
  assert.deepEqual(Object.keys(compact), ["status", "source", "headSha", "headMatch", "reportHash", "exit", "summary", "findings"]);
  const whole = bind(runOf({ v: 1, head: HEAD, exit: 0, startedAt: 1, jobs: Array.from({ length: MAX_SUITES }, (_, i) => pass(`s${i}`)) }));
  assert.equal(whole.suites.length, MAX_SUITES);
  assert.ok(!("suitesTruncated" in whole), "exactly 400 is not cut");
});

test("compactVerification: null for anything that is not a proof; a status outside the five reads as unbound; a bad hash as null", () => {
  for (const junk of [null, undefined, "verified", 1, []]) assert.equal(compactVerification(junk), null);
  const compact = compactVerification({ status: "approved", source: "elsewhere", headSha: "abc", headMatch: "yes", reportHash: "sha256:short", exit: 1.5, summary: { pass: 1 }, findings: "none" })!;
  assert.deepEqual(compact, { status: "unbound", source: null, headSha: null, headMatch: null, reportHash: null, exit: null, summary: null, findings: [] });
  assert.deepEqual(compactVerification({ status: "partial", findings: [{ suite: "a", status: "fail" }, { suite: "", status: "fail" }, { suite: "b", status: "pass" }, "x"] })!.findings, [{ suite: "a", build: null, status: "fail", reason: null, log: null }]);
  assert.deepEqual(compactVerification({ status: "verified", summary: { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 1, total: 3 }, findings: [] })!.summary, { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 1, total: 3 });
  assert.equal(compactVerification({ status: "verified", summary: { pass: 2, fail: -1, timeout: 0, refused: 0, skipped: 0, total: 1 } })!.summary, null);
});

test("the five skip kinds are exactly those select() writes", () => {
  assert.deepEqual([...SKIP_KINDS].sort(), ["builds", "changed", "known_fail", "real_fixture", "selected"]);
});
