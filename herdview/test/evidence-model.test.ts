// Mô hình bằng chứng theo request (components/agents/evidence/evidence-model.ts) — thuần, trên dữ liệu
// dựng tay theo đúng hình biên đã lọc (protocol/subagents.ts). Luật: chỉ xanh khi plugin nói verified VÀ
// mọi trường bắt buộc còn đủ; thiếu hash, khác HEAD, suite bắt buộc bị bỏ qua, exit không rõ → không
// "đã xác minh". R1 trả về muộn dưới tên R2 là mismatch, không bao giờ là báo cáo của R2.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { evidenceOf, formatCost, groupSuites, headOf, metricsOf, requestFacts, requiredSkip } from "../src/components/agents/evidence/evidence-model.ts";
import type { Subagent, SubagentEvent, SubagentReport, SubagentRequest, SubagentRunUsage, SubagentVerificationFull, VerifySuite } from "../src/lib/protocol/subagents.ts";

const WORKER = "3f2a91c1-0000-4000-8000-000000000001";
const R1 = "11111111-0000-4000-8000-000000000001";
const R2 = "22222222-0000-4000-8000-000000000002";
const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const OTHER_HEAD = "595dceb141a038788efa5578fa73f428de97f50e";
const HASH = `sha256:${"a".repeat(64)}`;
const HASH_LAST_CHAR = `sha256:${"a".repeat(63)}b`;
const ISO = "2026-12-06T03:12:00.000Z";

function suite(extra: Partial<VerifySuite> = {}): VerifySuite {
  return { name: "roster", build: "web", status: "pass", exit: 0, durationMs: 1200, skipKind: null, reason: null, ...extra };
}
function proof(extra: Partial<SubagentVerificationFull> = {}): SubagentVerificationFull {
  return {
    status: "verified", source: "attach", headSha: HEAD, headMatch: true, reportHash: HASH, exit: 0,
    summary: { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 0, total: 2 }, findings: [],
    v: 1, request: { workflowId: "wf1", workerId: WORKER, requestId: R2 }, dirty: false, at: null, dryRun: false,
    ranAt: ISO, finishedAt: ISO, runner: { node: "v22", platform: "linux" }, suites: [suite(), suite({ name: "fleet" })], suitesTruncated: false, boundAt: ISO,
    ...extra,
  };
}
function report(extra: Partial<SubagentReport> = {}): SubagentReport {
  return {
    requestId: R2, phase: "settled", outcome: "reply", reply: "Xong.", truncated: false, errorClass: null, progress: null, verdict: null,
    verification: proof(), tree: { branch: "main", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: false }, usage: null, ...extra,
  };
}
const request = (extra: Partial<SubagentRequest> = {}): SubagentRequest => ({
  id: R2, phase: "settled", startedAt: 1_700_000_000_000, outcome: "reply", errorClass: null, resetAt: null, model: null, delivery: "accepted", waiting: null,
  retirement: null, retiredBy: null, autoRetireAt: null, autoRetireHeld: null, retry: null, verdict: null, tree: null, verification: null, ...extra,
});
const usage = (extra: Partial<SubagentRunUsage> = {}): SubagentRunUsage => ({
  v: 1, complete: true, model: "zai/glm-5.4", thinking: "high", turns: 2, turnsWithoutUsage: 0, inputTokens: 10, outputTokens: 5, cacheReadTokens: 100,
  cacheWriteTokens: 20, reasoningTokens: 3, totalTokens: 135, cost: { total: 0.0123, basis: "pi-price-table", fromProvider: false }, contextUsed: 135,
  contextLimit: 1000, toolCalls: 1, toolErrors: 0, compactions: 0, startedAt: ISO, endedAt: ISO, observedAt: ISO, ...extra,
});

describe("evidenceOf — the state of one request's evidence", () => {
  test("no report yet is loading; a report of another request is a requestId mismatch, whatever it says", () => {
    const loading = evidenceOf({ report: null, requestId: R2 });
    assert.deepEqual([loading.kind, loading.missing, loading.verification], ["loading", [], null]);
    // R1 trả về muộn sau khi đã chọn R2: báo cáo của R1 (đã verified) không đọc thành bằng chứng của R2.
    const late = evidenceOf({ report: report({ requestId: R1 }), requestId: R2, request: request() });
    assert.deepEqual([late.kind, late.missing], ["mismatch", ["requestId"]], "a verified report under the wrong id is a mismatch, never verified");
    assert.equal(evidenceOf({ report: report({ requestId: null }), requestId: R2 }).kind, "mismatch", "a report without an id is no evidence either");
  });

  test("verified needs the plugin's word and every required field: hash (full, well-formed), exit 0, head, summary, no failed or required-skipped suite, HEAD matching", () => {
    const ok = evidenceOf({ report: report(), requestId: R2, request: request(), current: true, workerId: WORKER });
    assert.deepEqual([ok.kind, ok.missing, ok.truncated, ok.historical, ok.head, ok.suites.ran.length, ok.suites.skipped.length, ok.suites.failed.length],
      ["verified", [], false, false, { sha: HEAD, match: "match" }, 2, 0, 0]);
    assert.equal(ok.verification?.reportHash, HASH);
    // hash khác ở ký tự cuối so với phần gọn của request (agents.list): không phải cùng một report.
    const lastChar = evidenceOf({ report: report(), requestId: R2, request: request({ verification: { status: "verified", source: "attach", headSha: HEAD, headMatch: true, reportHash: HASH_LAST_CHAR, exit: 0, summary: null, findings: [] } }) });
    assert.deepEqual([lastChar.kind, lastChar.missing], ["mismatch", ["reportHash"]], "hashes are compared whole, not by prefix");
    // thiếu reportHash / exit / head trên một proof "verified"
    for (const [field, broken] of [
      ["reportHash", { reportHash: null }], ["reportHash", { reportHash: "sha256:abc" }], ["exit", { exit: null }], ["exit", { exit: 1 }],
      ["head", { headSha: null }], ["summary", { summary: null }], ["dryRun", { dryRun: true }],
    ] as const) {
      const state = evidenceOf({ report: report({ verification: proof(broken) }), requestId: R2 });
      assert.deepEqual([state.kind, state.missing], ["mismatch", [field]], `${field}: ${JSON.stringify(broken)}`);
    }
    // HEAD vừa đổi: headMatch false của plugin, hoặc tree.headAtEnd khác headSha — kể cả khi plugin nói true
    const moved = evidenceOf({ report: report({ verification: proof({ headMatch: false }) }), requestId: R2 });
    assert.deepEqual([moved.kind, moved.missing, moved.head.match], ["mismatch", ["head"], "differ"]);
    const recomputed = evidenceOf({ report: report({ tree: { branch: "main", headAtStart: HEAD, headAtEnd: OTHER_HEAD, dirtyAtEnd: true } }), requestId: R2 });
    assert.deepEqual([recomputed.kind, recomputed.missing, recomputed.head], ["mismatch", ["head"], { sha: HEAD, match: "differ" }], "the panel compares headSha with the request's own tree too");
    // cây của request không biết: headMatch null → vẫn verified (luật của plugin), head "unknown"
    const unknownTree = evidenceOf({ report: report({ tree: null, verification: proof({ headMatch: null }) }), requestId: R2 });
    assert.deepEqual([unknownTree.kind, unknownTree.head], ["verified", { sha: HEAD, match: "unknown" }]);
  });

  test("the plugin's other statuses are shown as they are: unbound → mismatch, failed, dry_run, partial with the skipped suites and their reasons", () => {
    const unbound = evidenceOf({ report: report({ verification: proof({ status: "unbound", reportHash: null, exit: null, headSha: null }) }), requestId: R2 });
    assert.deepEqual([unbound.kind, unbound.missing], ["mismatch", ["reportHash", "exit", "head"]]);
    assert.deepEqual(evidenceOf({ report: report({ verification: proof({ status: "unbound" }) }), requestId: R2 }).missing, ["reportHash"], "unbound with every field present still blames the hash");
    const failed = evidenceOf({ report: report({ verification: proof({ status: "failed", exit: 1, suites: [suite(), suite({ status: "fail", exit: 1 }), suite({ name: "fit", status: "timeout", exit: null })], findings: [{ suite: "roster", build: "web", status: "fail", reason: "expected 2, got 1", log: null }] }) }), requestId: R2 });
    assert.deepEqual([failed.kind, failed.suites.ran.length, failed.suites.failed.map((s) => s.name), failed.findings[0]?.reason], ["failed", 1, ["roster", "fit"], "expected 2, got 1"]);
    assert.equal(evidenceOf({ report: report({ verification: proof({ status: "dry_run", dryRun: true, exit: 0 }) }), requestId: R2 }).kind, "dry_run");
    const partial = evidenceOf({ report: report({ verification: proof({ status: "partial", summary: { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 3, total: 5 }, suites: [suite(), suite({ name: "fleet" }), suite({ name: "terminal-real", status: "skipped", exit: null, durationMs: null, skipKind: "real_fixture", reason: null }), suite({ name: "s6", status: "skipped", exit: null, durationMs: null, skipKind: "selected", reason: "not selected (--only)" }), suite({ name: "fit", status: "skipped", exit: null, durationMs: null, skipKind: null, reason: null })] }) }), requestId: R2 });
    assert.equal(partial.kind, "partial");
    assert.deepEqual(partial.suites.skipped.map((s) => [s.name, s.skipKind, s.reason]), [["terminal-real", "real_fixture", null], ["s6", "selected", "not selected (--only)"], ["fit", null, null]]);
    assert.deepEqual(partial.suites.skipped.map((s) => requiredSkip(s)), [false, true, true], "a skip without a kind (an old runner's report) counts as required");
    // một proof "verified" còn suite bắt buộc bị bỏ qua hoặc suite lỗi: web không nói đã xác minh
    assert.deepEqual(evidenceOf({ report: report({ verification: proof({ suites: [suite(), suite({ status: "skipped", skipKind: "builds" })] }) }), requestId: R2 }), { kind: "mismatch", missing: ["suites"], truncated: false, historical: false, head: { sha: HEAD, match: "match" }, suites: { ran: [suite()], skipped: [suite({ status: "skipped", skipKind: "builds" })], failed: [] }, findings: [], summary: proof().summary, verification: proof({ suites: [suite(), suite({ status: "skipped", skipKind: "builds" })] }) });
    assert.deepEqual(evidenceOf({ report: report({ verification: proof({ suites: [suite({ status: "refused", exit: null })] }) }), requestId: R2 }).missing, ["suites"]);
  });

  test("without a verification: progress, truncated, or unverified — and the same requestId on another worker is a workerId mismatch", () => {
    const flying = evidenceOf({ report: report({ verification: null, reply: null, progress: "đang đọc file 3/5" }), requestId: R2, current: true });
    assert.deepEqual([flying.kind, flying.missing, flying.verification], ["progress", ["verify"], null]);
    const cut = evidenceOf({ report: report({ verification: null, truncated: true }), requestId: R2 });
    assert.deepEqual([cut.kind, cut.missing, cut.truncated], ["truncated", ["verify"], true]);
    const none = evidenceOf({ report: report({ verification: null }), requestId: R2, current: false });
    assert.deepEqual([none.kind, none.missing, none.historical], ["unverified", ["verify"], true], "an earlier request is a historical record, not a defect");
    // Bị cắt vẫn có thể đã xác minh: hash là của report.json, không phải của reply.
    const cutVerified = evidenceOf({ report: report({ truncated: true }), requestId: R2 });
    assert.deepEqual([cutVerified.kind, cutVerified.truncated], ["verified", true]);
    const elsewhere = evidenceOf({ report: report({ verification: proof({ request: { workflowId: "wf1", workerId: "99999999-0000-4000-8000-000000000009", requestId: R2 } }) }), requestId: R2, workerId: WORKER });
    assert.deepEqual([elsewhere.kind, elsewhere.missing], ["mismatch", ["workerId"]]);
    const otherId = evidenceOf({ report: report({ verification: proof({ request: { workflowId: "wf1", workerId: WORKER, requestId: R1 } }) }), requestId: R2, workerId: WORKER });
    assert.deepEqual([otherId.kind, otherId.missing], ["mismatch", ["requestId"]], "the proof itself names another request");
  });

  test("groupSuites and headOf are pure helpers over the boundary's shapes", () => {
    const groups = groupSuites([suite(), suite({ status: "skipped" }), suite({ status: "timeout" }), suite({ status: "refused" }), suite({ status: "fail" })]);
    assert.deepEqual([groups.ran.length, groups.skipped.length, groups.failed.length], [1, 1, 3]);
    assert.deepEqual(headOf(report({ tree: null }), proof({ headMatch: false })), { sha: HEAD, match: "differ" }, "the plugin's word counts when the tree is not on the report");
    assert.deepEqual(headOf(report(), proof({ headMatch: null })), { sha: HEAD, match: "match" }, "the report's own tree settles it");
  });
});

describe("metricsOf — usage of one request, 0 ≠ unknown, a context bar only with a real limit", () => {
  test("no source, incomplete, unknown and measured; the bar needs both numbers and a limit > 0", () => {
    const none = metricsOf(null);
    assert.deepEqual([none.kind, none.rows.length, none.rows.every((row) => row.value === null), none.context, none.cost], ["none", 10, true, null, null]);
    const partial = metricsOf(usage({ complete: false }));
    assert.equal(partial.kind, "partial");
    assert.equal(metricsOf(usage({ turnsWithoutUsage: 1, totalTokens: null })).kind, "partial", "a turn without usage leaves the totals unknown");
    const unknown = metricsOf(usage({ turns: 0, inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheWriteTokens: null, reasoningTokens: null, totalTokens: null, contextUsed: null }));
    assert.deepEqual([unknown.kind, unknown.rows.find((row) => row.key === "turns")?.value, unknown.context], ["unknown", 0, null], "0 turns was measured; its tokens are not 0 but unknown");
    const measured = metricsOf(usage());
    assert.deepEqual([measured.kind, measured.context, measured.cost, measured.model], ["measured", { used: 135, limit: 1000, ratio: 0.135 }, { total: 0.0123, basis: "pi-price-table", fromProvider: false }, "zai/glm-5.4"]);
    assert.deepEqual([metricsOf(usage({ contextLimit: 0 })).context, metricsOf(usage({ contextLimit: null })).context, metricsOf(usage({ contextUsed: null })).context], [null, null, null], "no bar without a real limit");
    assert.equal(metricsOf(usage({ contextUsed: 2000, contextLimit: 1000 })).context?.ratio, 1, "over the limit the bar is full, not off-scale");
    const zero = metricsOf(usage({ toolErrors: 0, cost: { total: 0, basis: "provider", fromProvider: true } }));
    assert.deepEqual([zero.rows.find((row) => row.key === "toolErrors")?.value, zero.cost], [0, { total: 0, basis: "provider", fromProvider: true }], "a measured 0 stays 0");
  });

  test("cost text keeps small numbers and never rounds to 0", () => {
    assert.deepEqual([formatCost(14.52), formatCost(0.012345), formatCost(0.0000004), formatCost(0), formatCost(3)], ["14.52", "0.012345", "4.00e-7", "0", "3"]);
  });
});

// Cha (06/12): xem một request cũ, hàng Model/Nhánh phải là của CHÍNH request đó — không phải model và nhánh
// của request hiện tại. Trước sửa: `Facts` đọc `worker.request.model`/`worker.branch` cho mọi request.
describe("requestFacts — dữ kiện của chính request đang xem", () => {
  const worker = {
    id: WORKER, request: request({ model: "zai/glm-5.4" }), model: "zai/glm-5.4", thinking: "high", profileModel: "anthropic/claude", branch: "main", worktree: null,
  } as unknown as Subagent;
  const event = (model: string | null): SubagentEvent => ({ at: 1, kind: "request", requestId: R1, current: false, endedAt: 2, phase: "settled", outcome: "reply", model, verdict: null, errorClass: null, source: null });

  test("a request gone by carries its own model, thinking and branch, never the current request's", () => {
    const earlier = report({ requestId: R1, usage: usage({ model: "zai/glm-5.3", thinking: "low" }), tree: { branch: "handoff/r1", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: false } });
    assert.deepEqual(requestFacts({ report: earlier, event: null, worker, current: false }), { model: "zai/glm-5.3", thinking: "low", branch: "handoff/r1" });
  });

  test("without usage the model comes from the history row; with neither it is unknown — still never the worker's", () => {
    assert.deepEqual(requestFacts({ report: report({ requestId: R1 }), event: event("zai/glm-5.2"), worker, current: false }), { model: "zai/glm-5.2", thinking: null, branch: "main" });
    assert.deepEqual(requestFacts({ report: report({ requestId: R1, tree: null }), event: event(null), worker, current: false }), { model: null, thinking: null, branch: null });
  });

  test("the current request keeps the panel's order: the request's model on the worker, then the session's, then the profile's; the worktree's branch", () => {
    assert.deepEqual(requestFacts({ report: null, event: null, worker, current: true }), { model: "zai/glm-5.4", thinking: "high", branch: "main" });
    const bare = { ...worker, request: null, thinking: null } as Subagent;
    assert.deepEqual(requestFacts({ report: report({ requestId: R2, usage: usage({ model: "zai/glm-4.6", thinking: "medium" }) }), event: null, worker: bare, current: true }), { model: "zai/glm-4.6", thinking: "medium", branch: "main" });
    assert.deepEqual(requestFacts({ report: null, event: null, worker: bare, current: true }), { model: "zai/glm-5.4", thinking: null, branch: "main" });
    assert.equal(requestFacts({ report: null, event: null, worker: { ...bare, model: null } as Subagent, current: true }).model, "anthropic/claude", "the profile's model is the last resort for the current request");
  });
});
