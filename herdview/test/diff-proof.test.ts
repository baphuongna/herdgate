// O9-1 (O9-review-core.md §1, 02-design-review.md §3.2): luật ghim worktree của request cho DiffProof —
// mô hình thuần, không React, không i18n. baseSha = tree.headAtStart, candidateSha = verification.headSha
// ?? tree.headAtEnd (bằng chứng trước, cây sau); path = hàng RepoRef DUY NHẤT theo nhánh của request —
// 0 hàng → no_worktree, ≥ 2 → ambiguous_worktree, không bao giờ fallback repo đầu hay đoán theo tên repo.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { diffProofTarget, type DiffProofTarget } from "../src/components/agents/evidence/diff-proof.ts";
import type { RepoRef } from "../src/lib/client/git.ts";
import type { SubagentTree, SubagentVerification } from "../src/lib/protocol/subagents.ts";

const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const MOVED = "131dccad4d1e0b6d0e5f4a3b2c1d0e9f8a7b6c5d";
const VERIFIED = "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c";

const repo = (path: string, branch: string | null, extra: Partial<RepoRef> = {}): RepoRef =>
  ({ path, label: path.split("/").at(-1)!, branch, repoKey: "app", repoName: "app", isLinked: false, ...extra });

const tree = (over: Partial<SubagentTree> = {}): SubagentTree => ({ branch: "feat/o9", headAtStart: HEAD, headAtEnd: MOVED, dirtyAtEnd: false, ...over });
const verification = (over: Partial<SubagentVerification> = {}): SubagentVerification =>
  ({ status: "verified", source: "attach", headSha: MOVED, headMatch: true, reportHash: `sha256:${"3".repeat(64)}`, exit: 0, summary: { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 0, total: 2 }, findings: [], ...over });

describe("diffProofTarget — the pinned worktree of a request (O9-review-core.md §1)", () => {
  test("ok: the one worktree holding the request's branch, base from the tree, candidate from the verification first", () => {
    const target = diffProofTarget({ tree: tree(), verification: verification(), repos: [repo("/repo/main", "main"), repo("/repo/wt", "feat/o9", { repoKey: "app2", repoName: "app2", isLinked: true })], online: true });
    assert.deepEqual(target, { ok: true, path: "/repo/wt", baseSha: HEAD, candidateSha: MOVED, repoLabel: "wt", repoName: "app2" });
  });

  test("candidate takes the verification's headSha BEFORE the tree's headAtEnd when the two differ (evidence first, tree second)", () => {
    const target = diffProofTarget({ tree: tree({ headAtEnd: MOVED }), verification: verification({ headSha: VERIFIED }), repos: [repo("/repo/wt", "feat/o9")], online: true }) as Extract<DiffProofTarget, { ok: true }>;
    assert.deepEqual([target.baseSha, target.candidateSha], [HEAD, VERIFIED], "base = the tree's start, candidate = what was verified — not where the tree ended (MOVED)");
  });

  test("no verification: candidate falls back to the tree's headAtEnd — the diff is still between two commits", () => {
    const target = diffProofTarget({ tree: tree(), verification: null, repos: [repo("/repo/wt", "feat/o9")], online: true }) as Extract<DiffProofTarget, { ok: true }>;
    assert.deepEqual([target.ok, target.path, target.baseSha, target.candidateSha], [true, "/repo/wt", HEAD, MOVED]);
  });

  test("two repos can hold the same branch name: that is ambiguous, not unique (contract §0 — Git allows it, the web cannot tell them apart)", () => {
    const rows = [repo("/repo/a", "feat/o9", { repoKey: "a", repoName: "a" }), repo("/repo/b", "feat/o9", { repoKey: "b", repoName: "b" })];
    assert.deepEqual(diffProofTarget({ tree: tree(), verification: null, repos: rows, online: true }), { ok: false, reason: "ambiguous_worktree" }, "pinned by branch name alone: two repos with the same name cannot be told apart");
  });

  test("no matching row: no_worktree — never a fallback to the first repo or a guess by name", () => {
    const repos = [repo("/repo/main", "main", { repoName: "app" }), repo("/repo/other", "other", { repoName: "feat-o9-like" })];
    assert.deepEqual(diffProofTarget({ tree: tree(), verification: null, repos, online: true }), { ok: false, reason: "no_worktree" });
    assert.deepEqual(diffProofTarget({ tree: tree(), verification: null, repos: [], online: true }), { ok: false, reason: "no_worktree" });
  });

  test("two rows hold the same branch: ambiguous_worktree — no diff is fetched under a guess", () => {
    const repos = [repo("/repo/main", "feat/o9"), repo("/repo/wt", "feat/o9", { repoKey: "app", repoName: "app", isLinked: true })];
    assert.deepEqual(diffProofTarget({ tree: tree(), verification: null, repos, online: true }), { ok: false, reason: "ambiguous_worktree" });
  });

  test("a worktree row with no branch never matches (null branch of the tree)", () => {
    assert.deepEqual(diffProofTarget({ tree: tree({ branch: null }), verification: null, repos: [repo("/repo/wt", "feat/o9")], online: true }), { ok: false, reason: "no_tree" });
    assert.deepEqual(diffProofTarget({ tree: tree({ branch: null }), verification: null, repos: [repo("/repo/wt", null)], online: true }), { ok: false, reason: "no_tree" });
  });

  test("no tree at all: no_tree — nothing is pinned", () => {
    assert.deepEqual(diffProofTarget({ tree: null, verification: verification(), repos: [repo("/repo/wt", "feat/o9")], online: true }), { ok: false, reason: "no_tree" });
  });

  test("a missing base (the tree's start) is no_tree; a missing candidate is no_candidate", () => {
    // base = headAtStart của cây: thiếu → không ghim được điểm bắt đầu → no_tree.
    assert.deepEqual(diffProofTarget({ tree: tree({ headAtStart: null }), verification: null, repos: [repo("/repo/wt", "feat/o9")], online: true }), { ok: false, reason: "no_tree" });
    assert.deepEqual(diffProofTarget({ tree: tree({ headAtStart: null, headAtEnd: null }), verification: verification(), repos: [repo("/repo/wt", "feat/o9")], online: true }), { ok: false, reason: "no_tree" }, "the base wins: without a start there is no pair");
    // candidate: không verification và headAtEnd null → no_candidate.
    assert.deepEqual(diffProofTarget({ tree: tree({ headAtEnd: null }), verification: null, repos: [repo("/repo/wt", "feat/o9")], online: true }), { ok: false, reason: "no_candidate" });
  });

  test("offline: offline — no RPC is made to list or read anything", () => {
    assert.deepEqual(diffProofTarget({ tree: tree(), verification: verification(), repos: [repo("/repo/wt", "feat/o9")], online: false }), { ok: false, reason: "offline" });
    assert.deepEqual(diffProofTarget({ tree: tree(), verification: verification(), repos: [], online: false }), { ok: false, reason: "offline" }, "offline wins: no RPC, no row scan question");
    assert.deepEqual(diffProofTarget({ tree: null, verification: null, repos: [], online: false }), { ok: false, reason: "offline" }, "offline is said even with nothing to pin: no tree is read either");
  });

  test("dirty at end is not a refusal: the sheet says the tree was dirty, the diff between commits is still viewable", () => {
    const target = diffProofTarget({ tree: tree({ dirtyAtEnd: true }), verification: null, repos: [repo("/repo/wt", "feat/o9")], online: true }) as Extract<DiffProofTarget, { ok: true }>;
    assert.equal(target.ok, true);
  });

  // Proof của request/worker khác về muộn không bao giờ cấp candidate (đúng tinh thần §2: không vẽ diff như thể đúng cặp).
  test("a proof that names another request or worker is no_candidate — its headSha is never the candidate", () => {
    const own = { ...verification(), request: { workflowId: "wf1", workerId: "w1", requestId: "r1" } };
    const repos = [repo("/repo/wt", "feat/o9")];
    assert.equal(diffProofTarget({ tree: tree(), verification: own, repos, online: true, requestId: "r1", workerId: "w1" }).ok, true, "the same request and worker: ok");
    assert.deepEqual(diffProofTarget({ tree: tree(), verification: own, repos, online: true, requestId: "r2", workerId: "w1" }), { ok: false, reason: "no_candidate" });
    assert.deepEqual(diffProofTarget({ tree: tree(), verification: own, repos, online: true, requestId: "r1", workerId: "w2" }), { ok: false, reason: "no_candidate" });
    // Nơi gọi không biết id thì không kết luận "của người khác": proof coi là của request này (§1).
    assert.equal(diffProofTarget({ tree: tree(), verification: own, repos, online: true }).ok, true, "no ids from the caller: the proof is read as this request's");
  });
});
