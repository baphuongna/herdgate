// O9-2 (D11-C1): model thuần của hàng chờ duyệt (src/components/agents/review/review-model.ts) —
// nhóm theo phán quyết, lọc cục bộ, nhãn của ba dữ kiện độc lập (delivery · verify · verdict).
// Thuần: không import i18n, không gọi gì; nhãn là {key, params} để phần hiển thị tự dịch.
// Luật: chỉ verdict của cha là phán quyết (delivery.accepted không tính); lọc không đổi verdict,
// không đổi thứ tự nguồn; nhóm pending trước rồi verdicted, trong nhóm startedAt giảm dần.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { deliveryLabel, reviewFilter, reviewGroups, roleLabel, shortId, verdictLabel, verifyLabel } from "../src/components/agents/review/review-model.ts";
import type { ReviewSummary } from "../src/lib/protocol/subagents.ts";

const T0 = 1_764_988_400_000;
const row = (requestId: string, extra: Partial<ReviewSummary> = {}): ReviewSummary => ({
  requestRef: { workflowId: "wf1", workerId: "3f2a91c1-0000-4000-8000-000000000001", requestId },
  asOf: T0, startedAt: T0 + 1000, endedAt: T0 + 20_000, outcome: "reply", mode: "advisor", role: "advisor",
  delivery: { phase: "accepted", outcome: "reply", acceptedAt: T0 + 30_000 }, verdict: null,
  proof: { status: "verified", source: "run", headSha: "595dceb141a038788efa5578fa73f428de97f50c", headMatch: true, reportHash: `sha256:${"3".repeat(64)}`, exit: 0 },
  candidateSha: "595dceb141a038788efa5578fa73f428de97f50c", dirtyAtEnd: false, worktreeRef: { branch: "main" }, retired: false, ...extra,
});

describe("reviewGroups", () => {
  test("pending first, then verdicted; within each group newest first; the source's order is not trusted", () => {
    const rows = [
      row("aaaaaaaa-0000-4000-8000-000000000001", { startedAt: T0 + 5000, verdict: { decision: "accept", note: null, at: T0, by: "parent" } }),
      row("bbbbbbbb-0000-4000-8000-000000000002", { startedAt: T0 + 3000 }),
      row("cccccccc-0000-4000-8000-000000000003", { startedAt: T0 + 4000 }),
      row("dddddddd-0000-4000-8000-000000000004", { startedAt: T0 + 2000, verdict: { decision: "defer", note: null, at: T0, by: "parent" } }),
    ];
    const groups = reviewGroups([rows[0]!, rows[1]!, rows[2]!, rows[3]!]);
    assert.deepEqual(groups.map((group) => [group.kind, group.rows.map((r) => r.requestRef.requestId)]), [
      ["pending", ["cccccccc-0000-4000-8000-000000000003", "bbbbbbbb-0000-4000-8000-000000000002"]],
      ["verdicted", ["aaaaaaaa-0000-4000-8000-000000000001", "dddddddd-0000-4000-8000-000000000004"]],
    ]);
    // The same startedAt keeps the source's own tie-break (the plugin's: id ascending).
    const tie = reviewGroups([row("bbbbbbbb-0000-4000-8000-000000000002", { startedAt: T0 }), row("aaaaaaaa-0000-4000-8000-000000000001", { startedAt: T0 })]);
    assert.deepEqual(tie[0]!.rows.map((r) => r.requestRef.requestId), ["aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000002"]);
    assert.deepEqual(reviewGroups([]), [], "no rows: no group heading");
  });

  test("an empty group makes no heading; a verdict with no decision is still a verdict, never pending", () => {
    const judged = row("aaaaaaaa-0000-4000-8000-000000000001", { verdict: { decision: null, note: "hand-written report", at: null, by: null } });
    assert.deepEqual(reviewGroups([judged]).map((group) => group.kind), ["verdicted"]);
    assert.deepEqual(reviewGroups([row("bbbbbbbb-0000-4000-8000-000000000002")]).map((group) => group.kind), ["pending"]);
  });
});

describe("reviewFilter — local, order- and verdict-preserving", () => {
  const rows = [
    row("aaaaaaaa-0000-4000-8000-000000000001", { verdict: { decision: "accept", note: "scoped as asked", at: T0, by: "parent" }, role: "critic" }),
    row("bbbbbbbb-0000-4000-8000-000000000002", { proof: { status: "partial", source: "run", headSha: null, headMatch: null, reportHash: null, exit: 1 } }),
    row("cccccccc-0000-4000-8000-000000000003", { delivery: { phase: "uncertain", outcome: null, acceptedAt: null } }),
  ];
  test("matches the request id (full or 8 hex), role, delivery phase, proof status, decision and note; case-insensitive", () => {
    const pick = (query: string): string[] => reviewFilter(rows, query).map((r) => r.requestRef.requestId ?? "");
    assert.deepEqual(pick("aaaaaaaa"), ["aaaaaaaa-0000-4000-8000-000000000001"]);
    assert.deepEqual(pick("AAAA"), ["aaaaaaaa-0000-4000-8000-000000000001"]);
    assert.deepEqual(pick("critic"), ["aaaaaaaa-0000-4000-8000-000000000001"]);
    assert.deepEqual(pick("uncertain"), ["cccccccc-0000-4000-8000-000000000003"]);
    assert.deepEqual(pick("partial"), ["bbbbbbbb-0000-4000-8000-000000000002"]);
    assert.deepEqual(pick("accept"), ["aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000002"], "a plain substring: the decision, and the delivery phase that contains it");
    assert.deepEqual(pick("scoped"), ["aaaaaaaa-0000-4000-8000-000000000001"], "the verdict's note is searchable");
    assert.deepEqual(pick("  "), ["aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000002", "cccccccc-0000-4000-8000-000000000003"], "a blank query keeps every row");
    assert.deepEqual(pick("nothing-matches-this"), []);
  });

  test("the haystack is lowercased as well as the query: any case matches", () => {
    const capital = row("dddddddd-0000-4000-8000-000000000004", { role: "Advisor", verdict: { decision: "accept", note: "Done as asked", at: T0, by: "parent" } });
    assert.deepEqual(reviewFilter([capital], "advisor").map((r) => r.requestRef.requestId), ["dddddddd-0000-4000-8000-000000000004"], "a capital role is found by a small query");
    assert.deepEqual(reviewFilter([capital], "ADVISOR").map((r) => r.requestRef.requestId), ["dddddddd-0000-4000-8000-000000000004"], "a small role is found by a capital query");
    assert.deepEqual(reviewFilter([capital], "done as").map((r) => r.requestRef.requestId), ["dddddddd-0000-4000-8000-000000000004"], "a capital note is found by a small query");
  });

  test("the filter never reorders or rewrites the rows it keeps", () => {
    const copy = rows.map((r) => ({ ...r }));
    const kept = reviewFilter(copy, "b");
    assert.deepEqual(kept, [copy[1]!]);
    assert.deepEqual(reviewFilter(copy, ""), copy, "an empty query returns the rows themselves, verdict and all");
    assert.deepEqual(copy, rows, "the input rows are not mutated");
  });
});

describe("labels — the three independent facts", () => {
  test("delivery: accepted carries its caveat; pending and uncertain have their own words; an unknown phase stays its own code", () => {
    assert.deepEqual(deliveryLabel({ phase: "accepted", outcome: "reply", acceptedAt: T0 }), { key: "ux.review.delivered" });
    assert.deepEqual(deliveryLabel({ phase: "pending", outcome: null, acceptedAt: null }), { key: "ux.review.delivery.pending" });
    assert.deepEqual(deliveryLabel({ phase: "uncertain", outcome: null, acceptedAt: null }), { key: "ux.review.delivery.uncertain" });
    assert.deepEqual(deliveryLabel({ phase: "queued", outcome: null, acceptedAt: null }), { raw: "queued" });
    assert.deepEqual(deliveryLabel(null), { key: "ux.review.delivery.none" });
  });

  test("verify: the evidence state words, none when there is no proof", () => {
    const proof = (status: "verified" | "partial" | "failed" | "dry_run" | "unbound") => ({ status, source: null, headSha: null, headMatch: null, reportHash: null, exit: null });
    assert.deepEqual(verifyLabel(proof("verified")), { key: "ux.evidence.state.verified" });
    assert.deepEqual(verifyLabel(proof("partial")), { key: "ux.evidence.state.partial" });
    assert.deepEqual(verifyLabel(proof("failed")), { key: "ux.evidence.state.failed" });
    assert.deepEqual(verifyLabel(proof("dry_run")), { key: "ux.evidence.state.dry_run" });
    assert.deepEqual(verifyLabel(proof("unbound")), { key: "ux.evidence.state.unbound" });
    assert.deepEqual(verifyLabel(null), { key: "ux.evidence.state.unverified" });
  });

  test("verdict: the parent's decision, or pending with the request's 8 hex; a decision-less verdict falls back to its note", () => {
    assert.deepEqual(verdictLabel({ decision: "need evidence", note: "no proof of the merge", at: T0, by: "parent" }, "3711595e-c865-431a-94aa-e63acde63758"), { key: "ux.review.parent", params: { decision: "need evidence" } });
    assert.deepEqual(verdictLabel(null, "3711595e-c865-431a-94aa-e63acde63758"), { key: "ux.review.pending", params: { id: "3711595e" } });
    assert.deepEqual(verdictLabel({ decision: null, note: "hand-written", at: null, by: null }, "3711595e-c865-431a-94aa-e63acde63758"), { key: "ux.review.parent", params: { decision: "hand-written" } });
  });

  test("role: the known plugin roles translate, an unknown one stays its own code; shortId is 8 hex", () => {
    assert.deepEqual(roleLabel("advisor"), { key: "agents5.role.advisor" });
    assert.deepEqual(roleLabel("rca"), { key: "agents5.role.rca" });
    assert.deepEqual(roleLabel("something-new"), { raw: "something-new" });
    assert.equal(shortId("3711595e-c865-431a-94aa-e63acde63758"), "3711595e");
    assert.equal(shortId(null), "—");
  });
});
