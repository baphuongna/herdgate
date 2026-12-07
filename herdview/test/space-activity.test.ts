/*
 * O10-1: a Space's activity key and its "active now" mark, read from the raw snapshot, and the order
 * they produce. Pure functions only — the snapshot is a fixture, no socket, no React.
 *
 * The key is Herdr's own `state_change_seq`: a counter that is monotonic *within one session*, so it
 * ranks Spaces on one machine and says nothing across machines. That limit is why the order runs
 * inside a `WorkspaceTree` (one machine) and why no "how long ago" is drawn anywhere.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { spaceActivityOf } from "../src/lib/model.ts";
import { limitSpaces, orderSpaces } from "../src/lib/client/explorer-model.ts";
import { groupByRepository, splitBackground } from "../src/components/workbench/treeMarks.ts";
import { worktreesFrom } from "../src/components/workbench/s5.ts";
import { tuiSnapshot } from "./fixtures/tui-snapshot.ts";

const agent = (workspaceId: string | undefined, state: unknown, seq: unknown) => ({
  ...(workspaceId === undefined ? {} : { workspace_id: workspaceId }),
  ...(state === undefined ? {} : { agent_status: state }),
  ...(seq === undefined ? {} : { state_change_seq: seq }),
});
const snap = (agents: unknown[]) => ({ snapshot: { agents } });

// ---- spaceActivityOf ----

test("O10 activity: the key is the highest state_change_seq under a Space, not the last agent in the list", () => {
  const activity = spaceActivityOf(snap([
    { ...agent("w1", "working", 1607), completion_seq: 8 },
    { ...agent("w1", "idle", 40), completion_seq: 9999 },
    agent("w2", "done", 12),
  ]));
  assert.deepEqual([...activity.entries()], [["w1", { key: 1607, active: true }], ["w2", { key: 12, active: false }]]);
});

test("O10 activity: working or blocked is active now; idle, done and unknown are not", () => {
  const activity = spaceActivityOf(snap([
    agent("work", "working", 1), agent("wait", "blocked", 1),
    agent("idle", "idle", 1), agent("done", "done", 1), agent("unknown", "unknown", 1), agent("bare", undefined, 1),
  ]));
  const active = [...activity].filter(([, row]) => row.active).map(([id]) => id);
  assert.deepEqual(active, ["work", "wait"]);
  assert.equal(activity.get("bare")?.key, 1, "a reported agent with no state still carries its sequence");
});

test("O10 activity: one active agent marks the Space active even when a quieter sibling has the higher sequence", () => {
  const activity = spaceActivityOf(snap([agent("w1", "working", 10), agent("w1", "idle", 900)]));
  assert.deepEqual(activity.get("w1"), { key: 900, active: true });
});

test("O10 activity: a Space with no agent is absent here — a Space with no agents never had a state change", () => {
  const activity = spaceActivityOf(snap([agent("w1", "working", 5)]));
  assert.equal(activity.has("w2"), false);
  assert.equal(activity.size, 1);
});

test("O10 activity: missing or malformed fields degrade to key 0 rather than a guess", () => {
  const activity = spaceActivityOf(snap([
    agent(undefined, "working", 99),       // no workspace_id: nothing to file it under
    "not an object",
    agent("w1", "working", undefined),      // no sequence
    agent("w2", "working", "1607"),         // a string is not a number
    agent("w3", "working", null),
    agent("w4", "working", Number.NaN),
    agent("w5", "working", 3),
  ]));
  assert.equal(activity.has("w1"), true, "a reported status still counts without a key");
  assert.deepEqual(activity.get("w1"), { key: 0, active: true });
  assert.equal(activity.get("w2")?.key, 0);
  assert.equal(activity.get("w3")?.key, 0);
  assert.equal(activity.get("w4")?.key, 0);
  assert.equal(activity.get("w5")?.key, 3);
  assert.equal(activity.size, 5);
});

test("O10 activity: no snapshot, no agents array, a bare root snapshot — an empty map, never a throw", () => {
  assert.deepEqual([...spaceActivityOf(null)], []);
  assert.deepEqual([...spaceActivityOf(undefined)], []);
  assert.deepEqual([...spaceActivityOf({})], []);
  assert.deepEqual([...spaceActivityOf({ snapshot: { agents: "nope" } })], []);
  assert.deepEqual([...spaceActivityOf({ agents: [agent("w1", "working", 7)] })], [["w1", { key: 7, active: true }]], "the snapshot may arrive unwrapped");
});

test("O10 activity: the sanitized Herdr fixture reads w8 at 1607 (working) and wR at 1658 (idle)", () => {
  const activity = spaceActivityOf(tuiSnapshot);
  assert.deepEqual(activity.get("w8"), { key: 1607, active: true });
  assert.deepEqual(activity.get("wR"), { key: 1658, active: false });
  assert.equal(activity.has("w2"), false, "w2's only pane is a shell, so it carries no agent record");
});

test("O10 activity: state_change_seq is read from the agent record, never from the pane", () => {
  // Herdr's panes carry `revision` too; a snapshot where the pane's number is higher must not win.
  const raw = { snapshot: { agents: [agent("w1", "working", 10)], panes: [{ pane_id: "p", workspace_id: "w1", revision: 9999, agent_status: "working" }] } };
  assert.equal(spaceActivityOf(raw).get("w1")?.key, 10);
  assert.deepEqual(spaceActivityOf({ agents: [{ workspace_id: "w2", state: "blocked" }] }).get("w2"), { key: 0, active: true });
});

// ---- orderSpaces ----

const space = (id: string) => ({ id: `ws:${id}`, label: id });
const ids = (nodes: readonly { id: string }[]) => nodes.map((node) => node.id);
const order = (nodes: ReturnType<typeof space>[], patch: Partial<Parameters<typeof orderSpaces>[1]> = {}) =>
  ids(orderSpaces(nodes, { pinned: [], activity: new Map(), savedOrder: [], number: new Map(), ...patch }));

test("O10 order: active Spaces lead, each block by descending key", () => {
  const activity = new Map([
    ["a", { key: 100, active: false }],
    ["b", { key: 50, active: true }],
    ["c", { key: 300, active: true }],
    ["d", { key: 900, active: false }],
  ]);
  const nodes = [space("a"), space("b"), space("c"), space("d")];
  assert.deepEqual(order(nodes, { activity }), ["ws:c", "ws:b", "ws:d", "ws:a"], "working/blocked first (newest first), then the rest (newest first)");
});

test("O10 order: a tie falls to the saved order, then to the Space number", () => {
  const activity = new Map([["a", { key: 7, active: true }], ["b", { key: 7, active: true }], ["c", { key: 7, active: true }]]);
  const nodes = [space("a"), space("b"), space("c")];
  assert.deepEqual(order(nodes, { activity, savedOrder: ["ws:b", "ws:c"] }), ["ws:b", "ws:c", "ws:a"], "saved order wins the tie; an unsaved row keeps its place at the end");
  assert.deepEqual(order(nodes, { activity, number: new Map([["a", 9], ["b", 2], ["c", 5]]) }), ["ws:b", "ws:c", "ws:a"], "with no saved order the Space number decides");
  assert.deepEqual(order(nodes, { activity }), ["ws:a", "ws:b", "ws:c"], "no tie-break at all: the inventory order stands");
});

test("O10 order: pins outrank activity and count toward the first ten Spaces", () => {
  const nodes = Array.from({ length: 12 }, (_, n) => space(String(n + 1)));
  const activity = new Map([["1", { key: 500, active: true }], ["12", { key: 1, active: false }]]);
  const ordered = orderSpaces(nodes, { activity, pinned: ["ws:12"], savedOrder: ["ws:1"], number: new Map() });
  assert.deepEqual(ids(limitSpaces(ordered, false).rows), ["ws:12", ...ids(nodes.slice(0, 9))]);
});

test("O10 order: a row that is not a Space keeps its place; the Spaces fill its slots in the new order", () => {
  const activity = new Map([["b", { key: 9, active: true }], ["a", { key: 0, active: false }]]);
  const nodes = [{ id: "hc", label: "herdr-core" }, space("a"), { id: "s5:background", label: "Background" }, space("b")];
  assert.deepEqual(order(nodes, { activity }), ["hc", "ws:b", "s5:background", "ws:a"]);
});

test("O10 order: a Space nobody reported activity for sorts last but stays in the list", () => {
  const activity = new Map([["a", { key: 3, active: false }]]);
  assert.deepEqual(order([space("ghost"), space("a")], { activity }), ["ws:a", "ws:ghost"]);
});

test("O10 order: C16 preserves activity order and D16 retains worktree-linked background Spaces in that order", () => {
  const nodes = [space("idle"), space("older"), space("busy"), space("recent")];
  const activity = new Map([["idle", { key: 99, active: false }], ["busy", { key: 40, active: true }], ["recent", { key: 5, active: true }]]);
  const worktrees = worktreesFrom({ worktrees: nodes.map(({ label }) => ({
    open_workspace_id: label, repo_key: "/repo", repo_name: "Repo", label, path: `/repo/${label}`, branch: "main",
  })) });
  const ordered = orderSpaces(nodes, { activity, pinned: [], savedOrder: [], number: new Map() });
  const background = ["ws:idle", "ws:busy"];
  const tree = splitBackground(groupByRepository(ordered, worktrees, background), background);
  assert.deepEqual(ids(tree), ["s5:repo:/repo", "s5:background"]);
  assert.deepEqual(ids(tree[0]?.children ?? []), ["ws:recent", "ws:older"]);
  assert.deepEqual(ids(tree[1]?.children ?? []), ["ws:busy", "ws:idle"]);
});
