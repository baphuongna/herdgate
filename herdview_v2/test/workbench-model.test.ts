import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FOLD_MIN_COLS } from "../src/lib/client/read-options.ts";
import { clampRatio, firstAttachable, layoutOfTab, median, paneBox, splitBounds, workbenchTabs } from "../src/components/workbench/workbench-model.ts";
import type { Terminal } from "../src/lib/model.ts";

const term = (over: Partial<Terminal>): Terminal => ({ key: "hc:a", backend: "hc", id: "a", label: "a", status: null, attachable: true, ...over });

describe("splitBounds: the floor of a divider (client/read-options.ts)", () => {
  it("keeps FOLD_MIN_COLS columns on each side of a side-by-side split", () => {
    const bounds = splitBounds({ direction: "right", area: { x: 0, y: 0, width: 100, height: 40 } });
    assert.equal(bounds.min, 0.2);
    assert.equal(bounds.max, 0.8);
    assert.equal(FOLD_MIN_COLS, 20);
  });
  it("never goes past Herdr's 0.1..0.9, however wide the split is", () => {
    const bounds = splitBounds({ direction: "right", area: { x: 0, y: 0, width: 1000, height: 40 } });
    assert.deepEqual(bounds, { min: 0.1, max: 0.9 });
  });
  it("a stacked split keeps three rows on each side", () => {
    const bounds = splitBounds({ direction: "down", area: { x: 0, y: 0, width: 100, height: 20 } });
    assert.equal(bounds.min, 0.15);
    assert.equal(bounds.max, 0.85);
  });
  it("a split too small for two floors falls back to Herdr's range", () => {
    assert.deepEqual(splitBounds({ direction: "right", area: { x: 0, y: 0, width: 30, height: 40 } }), { min: 0.1, max: 0.9 });
    assert.deepEqual(splitBounds({ direction: "right", area: { x: 0, y: 0, width: 0, height: 0 } }), { min: 0.1, max: 0.9 });
  });
  it("clampRatio pins a drag to the bounds and a NaN to the middle", () => {
    const bounds = { min: 0.2, max: 0.8 };
    assert.equal(clampRatio(0.01, bounds), 0.2);
    assert.equal(clampRatio(0.99, bounds), 0.8);
    assert.equal(clampRatio(0.5, bounds), 0.5);
    assert.equal(clampRatio(Number.NaN, bounds), 0.5);
  });
});

describe("workbenchTabs", () => {
  const tabs = [
    { id: "t1", workspaceId: "w1", label: "one", focused: true, paneCount: 2 },
    { id: "t2", workspaceId: "w1", label: "two", focused: false, paneCount: 1, agentStatus: "working" },
    { id: "t3", workspaceId: "w2", label: "other", focused: false, paneCount: 1 },
  ];
  const terminals = [
    term({ key: "tui:p1", tabId: "t1", status: { state: "blocked" } as Terminal["status"] }),
    term({ key: "tui:p2", tabId: "t1", status: { state: "idle" } as Terminal["status"] }),
    term({ key: "tui:p3", tabId: "t2" }),
  ];
  it("lists only the workspace's tabs, worst lane first", () => {
    const rows = workbenchTabs(tabs, terminals, "w1");
    assert.deepEqual(rows.map((row) => [row.id, row.lane, row.waiting]), [["t1", "waiting", 1], ["t2", "running", 0]]);
  });
  it("lists every tab when no workspace is chosen", () => {
    assert.equal(workbenchTabs(tabs, terminals, null).length, 3);
  });
});

describe("layout and boxes", () => {
  const layout = { workspaceId: "w1", tabId: "t1", zoomed: false, width: 100, height: 40, panes: [
    { paneId: "p1", focused: true, x: 0, y: 0, width: 60, height: 40 },
    { paneId: "p2", focused: false, x: 60, y: 0, width: 40, height: 40 },
  ] };
  it("a tab with two panes has a layout; a zoomed or single-pane one does not", () => {
    assert.equal(layoutOfTab([layout], "t1", "w1"), layout);
    assert.equal(layoutOfTab([{ ...layout, zoomed: true }], "t1", "w1"), null);
    assert.equal(layoutOfTab([{ ...layout, panes: [layout.panes[0]!] }], "t1", "w1"), null);
    assert.equal(layoutOfTab([layout], undefined, "w1"), null);
  });
  it("paneBox turns cells into percentages", () => {
    assert.deepEqual(paneBox(layout.panes[1]!, layout), { left: "60%", top: "0%", width: "40%", height: "100%" });
    assert.equal(paneBox({ x: 1, y: 1, width: 1, height: 1 }, { width: 0, height: 0 }).width, "0%");
  });
});

describe("median", () => {
  it("odd, even, empty and non-finite", () => {
    assert.equal(median([5, 1, 3]), 3);
    assert.equal(median([4, 1, 3, 2]), 2.5);
    assert.equal(median([]), null);
    assert.equal(median([Number.NaN, 7]), 7);
  });
});

describe("firstAttachable", () => {
  it("prefers a pane with a live stream", () => {
    assert.equal(firstAttachable([term({ key: "tui:a", attachable: false }), term({ key: "hc:b" })]), "hc:b");
    assert.equal(firstAttachable([term({ key: "tui:a", attachable: false })]), "tui:a");
    assert.equal(firstAttachable([]), null);
  });
});
