import assert from "node:assert/strict";
import { test } from "node:test";
import type { MachineNode, PaneLeaf, SpaceNode } from "../src/lib/client/explorer-model.ts";
import {
  MAX_SPLIT_RATIO, MIN_SPLIT_RATIO, MACHINE_LOOK, PILL_LOOK, ROW_STATES, hostOptions, intentMatches, nextTabId, parseTreeId,
  ratioOfSizes, rowIds, rowsOfMachines, sizesOfRatio, tabAfterClose, treeId, type TreeNaming,
} from "../src/components/kit/model.ts";

const tabs = [{ id: "a" }, { id: "b" }, { id: "c" }];

test("every row state has a look, and only running is live", () => {
  assert.deepEqual(Object.keys(PILL_LOOK).sort(), [...ROW_STATES].sort());
  assert.deepEqual(ROW_STATES.filter((s) => PILL_LOOK[s].live), ["running"]);
  assert.equal(PILL_LOOK.waiting.tone, "warning");
  assert.equal(MACHINE_LOOK.connecting.live, true);
});

test("nextTabId: arrows wrap, Home/End jump, other keys and empty lists give null", () => {
  assert.equal(nextTabId(tabs, "a", "ArrowRight"), "b");
  assert.equal(nextTabId(tabs, "c", "ArrowRight"), "a");
  assert.equal(nextTabId(tabs, "a", "ArrowLeft"), "c");
  assert.equal(nextTabId(tabs, "b", "Home"), "a");
  assert.equal(nextTabId(tabs, "b", "End"), "c");
  assert.equal(nextTabId(tabs, null, "ArrowRight"), "a");
  assert.equal(nextTabId(tabs, null, "ArrowLeft"), "c");
  assert.equal(nextTabId(tabs, "a", "x"), null);
  assert.equal(nextTabId([], "a", "Home"), null);
});

test("tabAfterClose keeps the active tab unless it was the one closed", () => {
  assert.equal(tabAfterClose(tabs, "c", "a"), "a");
  assert.equal(tabAfterClose(tabs, "b", "b"), "c");
  assert.equal(tabAfterClose(tabs, "c", "c"), "b");
  assert.equal(tabAfterClose([{ id: "a" }], "a", "a"), null);
});

test("split ratio: sizes <-> ratio round trip, clamped, bad input falls back", () => {
  assert.equal(ratioOfSizes([30, 70]), 0.3);
  assert.equal(ratioOfSizes([0, 100]), MIN_SPLIT_RATIO);
  assert.equal(ratioOfSizes([100, 0]), MAX_SPLIT_RATIO);
  assert.equal(ratioOfSizes([50]), null);
  assert.equal(ratioOfSizes([0, 0]), null);
  assert.deepEqual(sizesOfRatio(0.25), [25, 75]);
  assert.deepEqual(sizesOfRatio(Number.NaN), [50, 50]);
  assert.deepEqual(sizesOfRatio(0), [10, 90]);
});

const leaf = (key: string, state: string | null = null, waiting = false): PaneLeaf =>
  ({ key, label: key, detail: key === "p1" ? "~/app" : null, untitled: false, backend: "tui", state, waiting }) as PaneLeaf;
const space = (id: string, tabsIn: SpaceNode["tabs"], panes: PaneLeaf[]): SpaceNode => ({ id, label: id, tabs: tabsIn, panes, waiting: 1 });
const machine = (id: string, spaces: SpaceNode[], terminals: PaneLeaf[] = []): MachineNode =>
  ({ id, kind: "herdr", name: id, transport: "local", address: null, state: "online", lastKnown: false, lastSeenAt: null, waiting: 1, spaces, terminals, summary: { spaces: 1, panes: 2, waiting: 1 }, versions: [], saved: null, fleetName: null, hostId: id }) as MachineNode;
const naming: TreeNaming = {
  machineLabel: (m) => m.name, spaceLabel: (s) => s.label, tabLabel: (t) => t.label, paneLabel: (p) => p.label,
  laneOf: (p) => (p.waiting ? "waiting" : p.state === "working" ? "running" : undefined),
};

test("rowsOfMachines: host -> space -> pane, tabs only when the space has them, ids unique across machines", () => {
  const rows = rowsOfMachines(
    [
      machine("h1", [space("s1", [], [leaf("p1", "working"), leaf("p2", null, true)]), space("s2", [{ id: "t1", label: "t1", panes: [leaf("p3")], waiting: 0 }, { id: "t2", label: "t2", panes: [], waiting: 0 }], [])], [leaf("hc1")]),
      machine("h2", [space("s1", [], [leaf("p1")])]),
    ],
    naming,
  );
  assert.equal(rows.length, 2);
  const h1 = rows[0]!;
  assert.deepEqual(h1.children?.map((c) => c.kind), ["space", "space", "pane"]);
  assert.deepEqual(h1.children?.[0]?.children?.map((c) => [c.kind, c.lane]), [["pane", "running"], ["pane", "waiting"]]);
  assert.equal(h1.children?.[0]?.children?.[0]?.meta, "~/app");
  assert.deepEqual(h1.children?.[1]?.children?.map((c) => c.kind), ["tab", "tab"]);
  const ids = rowIds(rows);
  assert.equal(new Set(ids).size, ids.length, "same space id and pane key under two machines must not collide");
});

test("treeId round-trips ids with separators and unicode, and rejects strangers", () => {
  const id = treeId.pane("host:1/a b", "tui:p\u001f1ê");
  assert.deepEqual(parseTreeId(id), { kind: "pane", keys: ["host:1/a b", "tui:p\u001f1ê"] });
  assert.deepEqual(parseTreeId(treeId.machine("m")), { kind: "machine", keys: ["m"] });
  assert.equal(parseTreeId("zzz"), null);
  assert.equal(parseTreeId("x:abc"), null);
  assert.equal(parseTreeId("p:%E0%A4%A"), null);
});

test("hostOptions: state word, then the address when there is one", () => {
  const words = { online: "Connected", connecting: "Connecting…", offline: "Not connected", saved: "Saved" };
  assert.deepEqual(hostOptions([{ id: "a", name: "A", state: "online", address: "10.0.0.2" }, { id: "b", name: "B", state: "saved" }], words), [
    { value: "a", label: "A", description: "Connected · 10.0.0.2", state: "online" },
    { value: "b", label: "B", description: "Saved", state: "saved" },
  ]);
});

test("intentMatches is exact, trims, and an empty intent never matches", () => {
  assert.equal(intentMatches("reset", "reset"), true);
  assert.equal(intentMatches("  reset ", "reset"), true);
  assert.equal(intentMatches("Reset", "reset"), false);
  assert.equal(intentMatches("rese", "reset"), false);
  assert.equal(intentMatches("", ""), false);
});
