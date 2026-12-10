// Ticket 11, Explorer: pin / hide / order, 10 spaces then "more", recent activity, move targets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { arrange, movedInOrder, moveTargets, recentSpaces, spaceKey, SPACES_SHOWN, toggled, type Arrangement } from "../src/components/explorer/explorer-arrange.ts";
import type { MachineNode, SpaceNode } from "../src/lib/client/explorer-model.ts";

const space = (id: string): SpaceNode => ({ id, label: id, tabs: [], panes: [], waiting: 0 });
const machine = (id: string, spaces: SpaceNode[], hostId: string | null = "local"): MachineNode => ({
  id, kind: "herdr", name: id, transport: "local", address: null, state: "online", lastKnown: false, lastSeenAt: null, waiting: 0, spaces,
  terminals: [], summary: { spaces: spaces.length, panes: 0, waiting: 0 }, versions: [], saved: null, fleetName: null, hostId,
});
const base = (over: Partial<Arrangement> = {}): Arrangement => ({
  pinned: [], hidden: [], order: [], activity: () => new Map(), expanded: new Set(), showHidden: false, ...over,
});
const ids = (m: MachineNode): string[] => m.spaces.map((s) => s.id);

test("a host with 25 spaces draws 10 and says 15 more; expanding draws all", () => {
  const m = machine("host:a", Array.from({ length: 25 }, (_, i) => space(`w${i}`)));
  const closed = arrange([m], base());
  assert.equal(closed.machines[0]!.spaces.length, SPACES_SHOWN);
  assert.equal(closed.more.get("host:a"), 15);
  const open = arrange([m], base({ expanded: new Set(["host:a"]) }));
  assert.equal(open.machines[0]!.spaces.length, 25);
  assert.equal(open.more.size, 0);
});

test("ten or fewer spaces have no more row", () => {
  const m = machine("host:a", Array.from({ length: 10 }, (_, i) => space(`w${i}`)));
  assert.equal(arrange([m], base()).more.size, 0);
});

test("pinned spaces lead, then active, then the saved order, then the original order", () => {
  const m = machine("host:a", [space("a"), space("b"), space("c"), space("d")]);
  const activity = () => new Map([["c", { key: 9, active: true }], ["d", { key: 20, active: false }]]);
  const out = arrange([m], base({ pinned: [spaceKey("host:a", "b")], activity, order: [spaceKey("host:a", "a")] }));
  assert.deepEqual(ids(out.machines[0]!), ["b", "c", "d", "a"]);
});

test("the saved order breaks a tie between two idle spaces", () => {
  const m = machine("host:a", [space("a"), space("b"), space("c")]);
  const out = arrange([m], base({ order: [spaceKey("host:a", "c"), spaceKey("host:a", "a")] }));
  assert.deepEqual(ids(out.machines[0]!), ["c", "a", "b"]);
});

test("a hidden space is gone and counted; showing hidden brings it back and counts none", () => {
  const m = machine("host:a", [space("a"), space("b")]);
  const arr = base({ hidden: [spaceKey("host:a", "b")] });
  const hiddenOut = arrange([m], arr);
  assert.deepEqual(ids(hiddenOut.machines[0]!), ["a"]);
  assert.equal(hiddenOut.hidden, 1);
  const shownOut = arrange([m], { ...arr, showHidden: true });
  assert.deepEqual(ids(shownOut.machines[0]!), ["a", "b"]);
  assert.equal(shownOut.hidden, 0);
});

test("the same space id on two hosts is two spaces: pinning one does not pin the other", () => {
  const a = machine("host:a", [space("x"), space("y")]);
  const b = machine("host:b", [space("x"), space("y")]);
  const out = arrange([a, b], base({ pinned: [spaceKey("host:b", "y")] }));
  assert.deepEqual(ids(out.machines[0]!), ["x", "y"]);
  assert.deepEqual(ids(out.machines[1]!), ["y", "x"]);
});

test("arrange does not mutate its input", () => {
  const m = machine("host:a", [space("a"), space("b")]);
  arrange([m], base({ pinned: [spaceKey("host:a", "b")] }));
  assert.deepEqual(ids(m), ["a", "b"]);
});

test("toggled adds then removes, returning a new list each time", () => {
  const one: readonly string[] = [];
  const two = toggled(one, "k");
  assert.deepEqual(two, ["k"]);
  assert.deepEqual(one, []);
  assert.deepEqual(toggled(two, "k"), []);
});

test("movedInOrder swaps with the neighbour, keeps absent keys at the end, and stops at the edges", () => {
  assert.deepEqual(movedInOrder(["z"], ["a", "b", "c"], "b", -1), ["b", "a", "c", "z"]);
  assert.deepEqual(movedInOrder([], ["a", "b", "c"], "b", 1), ["a", "c", "b"]);
  assert.deepEqual(movedInOrder(["a"], ["a", "b"], "a", -1), ["a"]);
  assert.deepEqual(movedInOrder(["a"], ["a", "b"], "b", 1), ["a"]);
  assert.deepEqual(movedInOrder(["q"], ["a"], "missing", 1), ["q"]);
});

test("recent activity is newest first across hosts, skips never-changed spaces and honours the limit", () => {
  const a = machine("host:a", [space("a1"), space("a2")], "ha");
  const b = machine("host:b", [space("b1")], "hb");
  const activity: Arrangement["activity"] = (host) => host === "ha"
    ? new Map([["a1", { key: 5, active: false }], ["a2", { key: 0, active: false }]])
    : new Map([["b1", { key: 8, active: true }]]);
  assert.deepEqual(recentSpaces([a, b], activity).map((row) => row.space.id), ["b1", "a1"]);
  assert.equal(recentSpaces([a, b], activity, 1).length, 1);
});

const source = {
  workspaces: [{ id: "w1", label: "Build" }, { id: "w2", label: "Docs" }],
  tabs: [{ id: "t1", workspaceId: "w1", label: "main" }, { id: "t2", workspaceId: "w2", label: "notes" }, { id: "t3", workspaceId: "w2", label: "todo" }],
  terminals: [{ key: "tui:p1", tabId: "t1", workspaceId: "w1" }],
};

test("move targets: every other tab of every space, then a new tab per space; never the pane's own tab", () => {
  const out = moveTargets(source, "tui:p1");
  assert.deepEqual(out.filter((t) => t.kind === "tab").map((t) => t.kind === "tab" && t.tabId), ["t2", "t3"]);
  assert.deepEqual(out.filter((t) => t.kind === "newTab").map((t) => t.kind === "newTab" && t.workspaceId), ["w1", "w2"]);
  assert.ok(!out.some((t) => t.kind === "tab" && t.tabId === "t1"));
});

test("move targets for a pane that is gone is empty", () => {
  assert.deepEqual(moveTargets(source, "tui:nope"), []);
});
