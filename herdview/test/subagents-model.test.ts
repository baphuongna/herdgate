/*
 * Màn Subagents (đợt 5) — phần thuần: worker → trạng thái cây, nhóm theo pane cha và workflow,
 * thao tác hợp lệ, số đếm tóm tắt. Không DOM, không RPC.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Subagent } from "../src/lib/protocol/subagents.ts";
import {
  buildSubagentTrees,
  checksOf,
  groupStatus,
  subagentAbilities,
  subagentCounts,
  sumChecks,
  treeStatus,
  workerOfNode,
  type SubagentWords,
} from "../src/lib/client/subagents.ts";

/** Worker tối thiểu; mỗi test chỉ ghi đè trường nó quan tâm. */
function worker(overrides: Partial<Subagent> = {}): Subagent {
  return {
    id: "aaaa1111",
    workflowId: "wf-1",
    mode: "advisor",
    role: "advisor",
    status: "idle",
    paneId: "w1-2",
    tabId: null,
    workspaceId: null,
    parentPaneId: "w1-1",
    parentTabId: null,
    createdAt: 1000,
    model: null,
    thinking: null,
    modelSource: null,
    profileModel: null,
    branch: null,
    worktree: null,
    hold: null,
    keep: false,
    attention: null,
    error: null,
    errorStage: null,
    stale: false,
    evidence: null,
    takesOver: null,
    handedOff: null,
    request: null,
    ...overrides,
  };
}

const words: SubagentWords = {
  parent: (pane) => `Pane ${pane}`,
  role: (role) => role.toUpperCase(),
  mode: (mode) => `Mode ${mode}`,
  task: (w) => (w.attention ? `attn:${w.attention}` : undefined),
};
const label = (paneId: string | null): string => paneId ?? "?";

test("treeStatus maps plugin worker states to tree statuses", () => {
  const cases: Array<[Partial<Subagent>, string]> = [
    [{ status: "closed" }, "stopped"],
    [{ status: "launch_failed" }, "failed"],
    [{ status: "gone" }, "failed"],
    [{ status: "blocked" }, "waiting"],
    [{ status: "working", attention: "request_too_long" }, "waiting"],
    [{ status: "working" }, "running"],
    [{ status: "starting" }, "queued"],
    [{ status: "unknown" }, "queued"],
    [{ status: "done" }, "done"],
    [{ status: "idle", error: "boom" }, "failed"],
  ];
  for (const [overrides, expected] of cases) {
    assert.equal(treeStatus(worker(overrides)), expected, JSON.stringify(overrides));
  }
});

test("groupStatus lets the state that needs a person win", () => {
  assert.equal(groupStatus(["done", "running", "waiting"]), "waiting");
  assert.equal(groupStatus(["done", "failed", "running"]), "failed");
  assert.equal(groupStatus(["stopped", "done"]), "done");
  assert.equal(groupStatus([]), "done");
});

test("buildSubagentTrees groups one tree per parent pane and a node per multi-worker workflow", () => {
  const workers = [
    worker({ id: "rca00001", workflowId: "wf-c", mode: "committee", role: "rca", status: "working", createdAt: 2000 }),
    worker({ id: "crit0002", workflowId: "wf-c", mode: "committee", role: "critic", status: "done", createdAt: 2100 }),
    worker({ id: "advi0003", workflowId: "wf-a", role: "advisor", status: "idle", createdAt: 1500 }),
  ];
  const [tree, ...rest] = buildSubagentTrees(workers, words, label);
  assert.equal(rest.length, 0);
  assert.equal(tree!.root.id, "parent:w1-1");
  assert.equal(tree!.root.name, "Pane w1-1");
  assert.equal(tree!.root.status, "running");
  // Workflow cũ nhất đứng trước; advisor một mình treo thẳng dưới gốc.
  const [advisor, flow] = tree!.root.children;
  assert.equal(advisor!.id, "advi0003");
  assert.equal(advisor!.name, "ADVISOR · advi");
  assert.equal(flow!.id, "flow:wf-c");
  assert.equal(flow!.name, "Mode committee");
  assert.deepEqual(flow!.children.map((kid) => kid.id), ["rca00001", "crit0002"]);
});

test("buildSubagentTrees starts the clock only for live workers and puts the newest tree first", () => {
  const workers = [
    worker({ id: "old00001", parentPaneId: "w1-1", status: "done", createdAt: 100 }),
    worker({ id: "new00002", parentPaneId: "w2-1", status: "working", createdAt: 900, attention: null }),
    worker({ id: "orph0003", parentPaneId: null, status: "blocked", createdAt: 500, attention: "parent_gone" }),
  ];
  const trees = buildSubagentTrees(workers, words, label);
  assert.deepEqual(trees.map((tree) => tree.parentPaneId), ["w2-1", null, "w1-1"]);
  assert.equal(trees[0]!.root.children[0]!.started, 900);
  assert.equal(trees[1]!.root.name, "Pane ?");
  assert.equal(trees[1]!.root.children[0]!.task, "attn:parent_gone");
  assert.equal(trees[2]!.root.children[0]!.started, undefined);
});

test("workerOfNode finds workers but not root or group nodes", () => {
  const workers = [worker()];
  assert.equal(workerOfNode("aaaa1111", workers)?.id, "aaaa1111");
  assert.equal(workerOfNode("parent:w1-1", workers), undefined);
  assert.equal(workerOfNode("flow:wf-1", workers), undefined);
});

test("subagentAbilities only offers controls that make sense for the state", () => {
  assert.deepEqual(subagentAbilities(worker({ status: "idle" })), { send: true, interrupt: false, hold: true, unhold: false, close: true });
  assert.deepEqual(subagentAbilities(worker({ status: "working", hold: { mode: "manual", until: null } })),
    { send: false, interrupt: true, hold: false, unhold: true, close: true });
  assert.deepEqual(subagentAbilities(worker({ status: "closed" })), { send: false, interrupt: false, hold: false, unhold: false, close: false });
});

test("subagentCounts counts the states the summary line names", () => {
  const counts = subagentCounts([
    worker({ status: "working" }),
    worker({ status: "blocked" }),
    worker({ status: "exited" }),
    worker({ status: "done" }),
  ]);
  assert.deepEqual(counts, { total: 4, running: 1, waiting: 1, failed: 1 });
});

/** A request with only what these tests read; `SubagentRequest`'s other fields stay null. */
function request(overrides: Partial<NonNullable<Subagent["request"]>> = {}): NonNullable<Subagent["request"]> {
  return {
    id: "req00001", phase: "settled", startedAt: null, outcome: null, errorClass: null, resetAt: null, model: null,
    delivery: null, waiting: null, retirement: null, retiredBy: null, autoRetireAt: null, autoRetireHeld: null,
    retry: null, verdict: null, ...overrides,
  };
}
const proof = (status: string, summary: { pass: number; fail: number; timeout: number; refused: number; skipped: number; total: number } | null) =>
  ({ status, source: "run", headSha: null, headMatch: null, reportHash: null, exit: null, summary, findings: [] }) as NonNullable<NonNullable<Subagent["request"]>["verification"]>;

test("checksOf draws only a verification the request actually ran", () => {
  const ran = proof("verified", { pass: 42, fail: 0, timeout: 0, refused: 0, skipped: 6, total: 48 });
  assert.deepEqual(checksOf(worker({ request: request({ verification: ran }) })), { pass: 42, fail: 0, timeout: 0, refused: 0, skipped: 6, total: 48 });
  // `unbound` has no suites to count: no ring, rather than an empty or a 0/0 one.
  assert.equal(checksOf(worker({ request: request({ verification: proof("unbound", null) }) })), undefined);
  // A summary the plugin did not send is not a zero.
  assert.equal(checksOf(worker({ request: request({ verification: proof("verified", null) }) })), undefined);
  assert.equal(checksOf(worker({ request: request() })), undefined, "no request, no evidence");
  assert.equal(checksOf(worker()), undefined, "a worker without a request has nothing to check");
});

test("a node carries the check ring, the scheduled attempt, and only the facts the source named", () => {
  const ran = proof("partial", { pass: 30, fail: 0, timeout: 0, refused: 0, skipped: 2, total: 32 });
  const node = buildSubagentTrees([worker({
    status: "blocked",
    branch: "feat/x",
    request: request({
      phase: "settled", verification: ran,
      retry: { phase: "scheduled", n: 2, of: 3 },
      tree: { branch: "feat/x", headAtStart: "a".repeat(40), headAtEnd: "b".repeat(40), dirtyAtEnd: false },
    }),
  })], words, label)[0]!.root.children[0]!;
  assert.deepEqual(node.checks, { pass: 30, fail: 0, timeout: 0, refused: 0, skipped: 2, total: 32 });
  assert.deepEqual(node.attempt, { n: 2, of: 3 });
  assert.deepEqual(node.facts, [
    { kind: "branch", value: "feat/x", title: "feat/x" },
    { kind: "head", value: "bbbbbbb", title: "b".repeat(40) },
  ], "the commit of this request's own tree, cut for the row but whole in the title");
  assert.equal(node.status, "waiting");
});

test("a settled worker gets no attempt number; a retry that is not scheduled is not 'attempt n of m'", () => {
  const node = (retry: NonNullable<Subagent["request"]>["retry"]) =>
    buildSubagentTrees([worker({ request: request({ retry }) })], words, label)[0]!.root.children[0]!;
  assert.equal(node(null).attempt, undefined);
  assert.equal(node({ phase: "attempt", n: 2, of: 3 }).attempt, undefined, "a number nobody promised is not drawn");
  assert.equal(node({ phase: "scheduled", n: null, of: 3 }).attempt, undefined);
  assert.deepEqual(node({ phase: "scheduled", n: 1, of: null }).attempt, { n: 1, of: null });
});

test("a group node and the root add up the evidence of the workers under them", () => {
  const summary = (pass: number, total: number, skipped = 0) => proof("verified", { pass, fail: 0, timeout: 0, refused: 0, skipped, total });
  const trees = buildSubagentTrees([
    worker({ id: "rca00001", workflowId: "wf-c", mode: "committee", role: "rca", request: request({ verification: summary(3, 4, 1) }) }),
    worker({ id: "crit0002", workflowId: "wf-c", mode: "committee", role: "critic", request: request({ verification: summary(5, 6, 1) }) }),
    worker({ id: "advi0003", workflowId: "wf-a", role: "advisor" }),
  ], words, label)[0]!;
  const flow = trees.root.children.find((child) => child.id === "flow:wf-c")!;
  assert.deepEqual(flow.checks, { pass: 8, fail: 0, timeout: 0, refused: 0, skipped: 2, total: 10 }, "the group answers for its members");
  assert.deepEqual(trees.root.checks, flow.checks, "the root answers for the tree");
  // The advisor has no evidence: it must not drag the sum toward 0.
  assert.equal(trees.root.children.find((child) => child.id === "advi0003")!.checks, undefined);
  const empty = buildSubagentTrees([worker({ id: "advi0003" })], words, label)[0]!;
  assert.equal(empty.root.checks, undefined, "no worker has evidence: no ring anywhere");
});

test("sumChecks adds every field and gives up when there is nothing to add", () => {
  assert.equal(sumChecks([]), undefined);
  assert.deepEqual(sumChecks([
    { pass: 1, fail: 1, timeout: 0, refused: 0, skipped: 2, total: 4 },
    { pass: 3, fail: 0, timeout: 1, refused: 1, skipped: 0, total: 5 },
  ]), { pass: 4, fail: 1, timeout: 1, refused: 1, skipped: 2, total: 9 });
});
