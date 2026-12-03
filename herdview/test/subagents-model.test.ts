/*
 * Màn Subagents (đợt 5) — phần thuần: worker → trạng thái cây, nhóm theo pane cha và workflow,
 * thao tác hợp lệ, số đếm tóm tắt. Không DOM, không RPC.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Subagent } from "../src/lib/protocol/subagents.ts";
import {
  buildSubagentTrees,
  groupStatus,
  subagentAbilities,
  subagentCounts,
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
