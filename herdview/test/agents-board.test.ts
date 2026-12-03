// Agents board (blueprint §13.6): roster rows → board items, the filter menu's groups, and the
// filter + search that narrow the rows. Pure functions only; the view composes them.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  applyFilter, boardStateOf, decodeFilter, detailOf, encodeFilter, filterGroups, historyOf, isFilterActive,
  laneOf, sortRows, toBoardItem, whereOf, type AgentRowInput, type FilterLabels,
} from "../src/lib/client/agents-board.ts";

const LABELS: FilterLabels = {
  groups: { state: "State", machine: "Machine", space: "Space" },
  lanes: { needs: "Needs you", running: "Running", done: "Done" },
};

function row(overrides: Partial<AgentRowInput> & { key: string }): AgentRowInput {
  return { title: overrides.key, state: "idle", machineId: "m1", machineLabel: "Laptop", space: "herdgate", ...overrides };
}

const ROWS: AgentRowInput[] = [
  row({ key: "hc:a", title: "builder", state: "working", since: 300 }),
  row({ key: "hc:b", title: "reviewer", state: "blocked", msg: "Apply the patch?", since: 200 }),
  row({ key: "hc:c", title: "docs", state: "done", machineId: "m2", machineLabel: "Server", space: "site", since: 100 }),
  row({ key: "tui:d", title: "old wait", state: "blocked", rechecking: true, since: 50 }),
];

describe("state mapping", () => {
  test("blocked and re-checking rows wait; working runs; everything else rests", () => {
    assert.equal(boardStateOf("blocked"), "waiting");
    assert.equal(boardStateOf("idle", true), "waiting");
    assert.equal(boardStateOf("working"), "working");
    assert.equal(boardStateOf("done"), "idle");
    assert.equal(boardStateOf(undefined), "idle");
  });

  test("each board state falls in exactly one lane", () => {
    assert.equal(laneOf("waiting"), "needs");
    assert.equal(laneOf("error"), "needs");
    assert.equal(laneOf("working"), "running");
    assert.equal(laneOf("idle"), "done");
  });
});

describe("toBoardItem", () => {
  test("maps a waiting row with its question, place and start", () => {
    const item = toBoardItem(ROWS[1]!);
    assert.deepEqual(item, { id: "hc:b", title: "reviewer", state: "waiting", detail: "Apply the patch?", where: "Laptop › herdgate", since: 200 });
  });

  test("a waiting row without a message gets the fallback; a resting one gets none", () => {
    assert.equal(toBoardItem(row({ key: "x", state: "blocked" }), { waitingFallback: "Waiting for input" }).detail, "Waiting for input");
    assert.equal(detailOf(row({ key: "y", state: "done" }), "Waiting for input"), undefined);
  });

  test("history is attached only when there is some", () => {
    assert.equal(toBoardItem(ROWS[0]!, { history: [] }).history, undefined);
    assert.deepEqual(toBoardItem(ROWS[0]!, { history: [{ label: "Started", time: "1m" }] }).history, [{ label: "Started", time: "1m" }]);
  });

  test("where skips empty parts and a space that repeats the machine", () => {
    assert.equal(whereOf({ machineLabel: "Laptop", space: "" }), "Laptop");
    assert.equal(whereOf({ machineLabel: "Herdr", space: "Herdr" }), "Herdr");
    assert.equal(whereOf({ machineLabel: " ", space: "" }), "");
  });
});

describe("sortRows", () => {
  test("needs first, longest held first inside a lane", () => {
    assert.deepEqual(sortRows(ROWS).map((r) => r.key), ["tui:d", "hc:b", "hc:a", "hc:c"]);
  });

  test("does not reorder its input", () => {
    const input = [...ROWS];
    sortRows(input);
    assert.deepEqual(input, ROWS);
  });
});

describe("filterGroups", () => {
  test("state is always offered; machines and spaces come from the rows, unique and sorted", () => {
    const groups = filterGroups(ROWS, LABELS);
    assert.deepEqual(groups.map((group) => group.id), ["state", "machine", "space"]);
    assert.deepEqual(groups[0]!.options.map((option) => option.id), ["needs", "running", "done"]);
    assert.deepEqual(groups[1]!.options, [{ id: "m1", label: "Laptop" }, { id: "m2", label: "Server" }]);
    assert.deepEqual(groups[2]!.options.map((option) => option.id), ["herdgate", "site"]);
  });

  test("no rows: only the state group", () => {
    assert.deepEqual(filterGroups([], LABELS).map((group) => group.id), ["state"]);
  });
});

describe("applyFilter", () => {
  test("an empty filter and query keep every row", () => {
    assert.equal(applyFilter(ROWS, {}).length, ROWS.length);
    assert.equal(isFilterActive({ state: [] }), false);
  });

  test("options OR inside a group, groups AND together", () => {
    assert.deepEqual(applyFilter(ROWS, { state: ["needs", "done"] }).map((r) => r.key), ["hc:b", "hc:c", "tui:d"]);
    assert.deepEqual(applyFilter(ROWS, { state: ["needs"], machine: ["m1"] }).map((r) => r.key), ["hc:b", "tui:d"]);
    assert.deepEqual(applyFilter(ROWS, { space: ["site"], state: ["running"] }), []);
    assert.equal(isFilterActive({ space: ["site"] }), true);
  });

  test("the query searches title, question, machine and space, case-insensitively", () => {
    assert.deepEqual(applyFilter(ROWS, {}, "PATCH").map((r) => r.key), ["hc:b"]);
    assert.deepEqual(applyFilter(ROWS, {}, "server").map((r) => r.key), ["hc:c"]);
    assert.deepEqual(applyFilter(ROWS, { state: ["running"] }, "  builder ").map((r) => r.key), ["hc:a"]);
  });
});

describe("filter preference", () => {
  test("round-trips through a flat string list", () => {
    const filter = { state: ["needs"], machine: ["m1", "m2"], space: [] };
    assert.deepEqual(decodeFilter(encodeFilter(filter)), { state: ["needs"], machine: ["m1", "m2"] });
  });

  test("drops unknown groups, malformed entries, duplicates and non-strings", () => {
    const stored = ["state\u0000needs", "state\u0000needs", "color\u0000red", "nonsense", "\u0000x", "space\u0000", 7];
    assert.deepEqual(decodeFilter(stored), { state: ["needs"] });
  });
});

describe("historyOf", () => {
  test("keeps one pane's events, oldest first, at most the limit", () => {
    const events = [
      { terminalKey: "a", kind: "done", at: 30 },
      { terminalKey: "b", kind: "blocked", at: 20 },
      { terminalKey: "a", kind: "blocked", at: 10 },
      { terminalKey: "a", kind: "ended", at: 40 },
    ];
    assert.deepEqual(historyOf("a", events), [{ kind: "blocked", at: 10 }, { kind: "done", at: 30 }, { kind: "ended", at: 40 }]);
    assert.deepEqual(historyOf("a", events, 2), [{ kind: "done", at: 30 }, { kind: "ended", at: 40 }]);
    assert.deepEqual(historyOf("z", events), []);
  });
});
