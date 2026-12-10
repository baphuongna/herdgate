// Agents board (blueprint §13.6): roster rows → board items, the filter menu's groups, and the
// filter + search that narrow the rows. Pure functions only; the view composes them.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  applyFilter, boardStateOf, boardStateOfConfirmed, decodeFilter, detailOf, encodeFilter, filterGroups, historyOf, isFilterActive,
  cardLineOf, isAgentRow, laneCounts, laneOf, LANES, oneLane, placeOf, singleLane, sortRows, STATE_OPTIONS, toBoardItem, whereOf,
  type AgentRowInput, type FilterLabels,
} from "../src/lib/client/agents-board.ts";
import { LANE_WORD_KEY, PANE_LANES } from "../src/lib/client/pane-lane.ts";

const LABELS: FilterLabels = {
  groups: { state: "State", machine: "Machine", space: "Space" },
  lanes: { waiting: "Needs you", running: "Running", done: "Finished", idle: "Idle", unknown: "Unknown" },
  rechecking: "Re-checking",
};

function row(overrides: Partial<AgentRowInput> & { key: string }): AgentRowInput {
  return { title: overrides.key, state: "idle", machineId: "m1", machineLabel: "Laptop", space: "herdgate", ...overrides };
}

const ROWS: AgentRowInput[] = [
  row({ key: "hc:a", title: "builder", state: "working", since: 300 }),
  row({ key: "hc:b", title: "reviewer", state: "blocked", msg: "Apply the patch?", since: 200 }),
  row({ key: "hc:c", title: "docs", state: "done", machineId: "m2", machineLabel: "Server", space: "site", since: 100 }),
  // Waiting in the last confirmed snapshot while its source is re-checked: it keeps the needs lane (§14 A5).
  row({ key: "tui:d", title: "old wait", state: "blocked", rechecking: true, knownState: "blocked", since: 50 }),
];

describe("state mapping", () => {
  test("blocked rows wait; working runs; done and idle are two states; a re-checking row is its own state", () => {
    assert.equal(boardStateOf("blocked"), "waiting");
    assert.equal(boardStateOf("working"), "working");
    assert.equal(boardStateOf("done"), "done");
    assert.equal(boardStateOf("idle"), "idle");
    assert.equal(boardStateOf("blocked", true), "rechecking");
    assert.equal(boardStateOf("idle", true), "rechecking");
    assert.equal(boardStateOfConfirmed("done"), "done");
    assert.equal(boardStateOfConfirmed("idle"), "idle");
  });

  test("no reported state is unknown — never guessed idle, never guessed running (D05)", () => {
    assert.equal(boardStateOf(undefined), "unknown");
    assert.equal(boardStateOf(null), "unknown");
    assert.equal(boardStateOf(""), "unknown");
    assert.equal(boardStateOf("something-new"), "unknown", "a word this page does not know is not guessed either");
  });

  test("each board state falls in exactly one lane, and together they cover the five pane lanes", () => {
    assert.equal(laneOf("waiting"), "waiting");
    assert.equal(laneOf("error"), "waiting");
    assert.equal(laneOf("working"), "running");
    assert.equal(laneOf("done"), "done");
    assert.equal(laneOf("idle"), "idle");
    assert.equal(laneOf("unknown"), "unknown");
    const states = ["waiting", "working", "done", "idle", "unknown", "error"] as const;
    assert.deepEqual([...new Set(states.map((state) => laneOf(state)))].sort(), [...PANE_LANES].sort());
  });

  test("the board's lanes are the shared pane-lane table, in its order, with its words", () => {
    assert.deepEqual(LANES, PANE_LANES);
    assert.deepEqual(STATE_OPTIONS, [...PANE_LANES, "rechecking"]);
    assert.deepEqual(PANE_LANES.map((lane) => LANE_WORD_KEY[lane]), ["pane.lane.waiting", "pane.lane.running", "pane.lane.done", "pane.lane.idle", "pane.lane.unknown"]);
  });

  test("a re-checking row keeps the lane of its last confirmed state; one never confirmed is unknown (§14 A5, D05)", () => {
    assert.equal(laneOf("rechecking", "blocked"), "waiting");
    assert.equal(laneOf("rechecking", "working"), "running");
    assert.equal(laneOf("rechecking", "done"), "done");
    assert.equal(laneOf("rechecking", "idle"), "idle");
    assert.equal(laneOf("rechecking", null), "unknown");
    assert.equal(laneOf("rechecking", undefined), "unknown");
  });

  test("blocked → re-checking keeps the row where it was, so the needs count does not move", () => {
    const before = [row({ key: "a", state: "blocked" }), row({ key: "b", state: "blocked" }), row({ key: "c", state: "idle" })];
    const during = [row({ key: "a", state: "blocked", rechecking: true, knownState: "blocked" }), row({ key: "b", state: "blocked" }), row({ key: "c", state: "idle" })];
    const needs = (rows: AgentRowInput[]) => rows.filter((r) => laneOf(boardStateOf(r.state, r.rechecking), r.knownState) === "waiting").length;
    assert.equal(needs(before), 2);
    assert.equal(needs(during), 2, "the re-checking row is still in the lane it was confirmed in");
    assert.equal(boardStateOf(during[0]!.state, during[0]!.rechecking), "rechecking", "and is marked as re-checking, not as a fresh wait");
  });
});

describe("toBoardItem", () => {
  test("maps a waiting row with its question, place and start", () => {
    const item = toBoardItem(ROWS[1]!);
    assert.deepEqual(item, { id: "hc:b", title: "reviewer", state: "waiting", detail: "Apply the patch? — Laptop › herdgate", where: "Laptop › herdgate", since: 200 });
  });

  test("a waiting row without a message gets the fallback; a finished, idle or unknown one gets none", () => {
    assert.equal(toBoardItem(row({ key: "x", state: "blocked" }), { waitingFallback: "Waiting for input" }).detail, "Waiting for input — Laptop › herdgate");
    assert.equal(detailOf(row({ key: "y", state: "done" }), "Waiting for input"), undefined);
    assert.equal(detailOf(row({ key: "i", state: "idle" }), "Waiting for input"), undefined);
    assert.equal(detailOf(row({ key: "u", state: null }), "Waiting for input"), undefined);
  });

  test("a re-checking row carries its last confirmed state, and the waiting fallback only while it keeps the needs lane", () => {
    const kept = toBoardItem(row({ key: "r1", state: "blocked", rechecking: true, knownState: "blocked" }), { waitingFallback: "Waiting for input" });
    assert.equal(kept.state, "rechecking");
    assert.equal(kept.knownState, "blocked");
    assert.equal(kept.detail, "Waiting for input — Laptop › herdgate");
    const fresh = toBoardItem(row({ key: "r2", state: "blocked", rechecking: true }), { waitingFallback: "Waiting for input" });
    assert.equal(fresh.knownState, null);
    assert.equal(fresh.detail, "Laptop › herdgate", "no wait to show: only the place");
    assert.equal(toBoardItem(row({ key: "n", state: "idle" })).knownState, undefined, "a confirmed row does not carry it");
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

describe("agents only", () => {
  test("a terminal with no agent program and no agent state is not an agent", () => {
    assert.equal(isAgentRow({ state: undefined }), false);
    assert.equal(isAgentRow({ state: "idle" }), false);
    assert.equal(isAgentRow({ state: "unknown", agent: " " }), false);
  });

  test("an agent program or an agent state makes it one", () => {
    assert.equal(isAgentRow({ state: "idle", agent: "pi" }), true);
    assert.equal(isAgentRow({ state: "working" }), true);
    assert.equal(isAgentRow({ state: "blocked" }), true);
    assert.equal(isAgentRow({ state: "done" }), true);
  });

  test("a re-checking row stays, so its last wait is never lost", () => {
    assert.equal(isAgentRow({ state: "idle", rechecking: true }), true);
  });
});

describe("card line", () => {
  test("says what the agent does, then where it runs", () => {
    const pi = row({ key: "p", state: "working", agent: "pi", machineLabel: "home-tui", space: "", path: "D:/Ecom", activity: "npm config get cache" });
    assert.equal(cardLineOf(pi), "npm config get cache — home-tui · D:/Ecom");
    assert.equal(placeOf(pi), "home-tui · D:/Ecom");
  });

  test("a message wins over the live title; with neither, only the place", () => {
    assert.equal(cardLineOf(row({ key: "g", state: "done", msg: "All tests pass", activity: "vitest" })), "All tests pass — Laptop › herdgate");
    assert.equal(cardLineOf(row({ key: "h", state: "done", activity: "  " })), "Laptop › herdgate");
    assert.equal(cardLineOf(row({ key: "e", machineLabel: "", space: "" })), undefined);
  });

  test("search also matches the agent, its path and what it does", () => {
    const rows = [row({ key: "a", agent: "codex" }), row({ key: "b", path: "~/source/my_pi" }), row({ key: "c", activity: "cargo test" })];
    assert.deepEqual(applyFilter(rows, {}, "codex").map((r) => r.key), ["a"]);
    assert.deepEqual(applyFilter(rows, {}, "my_pi").map((r) => r.key), ["b"]);
    assert.deepEqual(applyFilter(rows, {}, "cargo").map((r) => r.key), ["c"]);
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
    assert.deepEqual(groups[0]!.options.map((option) => option.id), ["waiting", "running", "done", "idle", "unknown", "rechecking"]);
    assert.deepEqual(groups[0]!.options.slice(0, 5).map((option) => option.label), ["Needs you", "Running", "Finished", "Idle", "Unknown"]);
    assert.equal(groups[0]!.options[5]!.label, "Re-checking");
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
    assert.deepEqual(applyFilter(ROWS, { state: ["waiting", "done"] }).map((r) => r.key), ["hc:b", "hc:c", "tui:d"]);
    assert.deepEqual(applyFilter(ROWS, { state: ["waiting"], machine: ["m1"] }).map((r) => r.key), ["hc:b", "tui:d"]);
    assert.deepEqual(applyFilter(ROWS, { state: ["idle", "unknown"] }), [], "no idle or unknown row in the fixture");
    assert.deepEqual(applyFilter(ROWS, { space: ["site"], state: ["running"] }), []);
    assert.equal(isFilterActive({ space: ["site"] }), true);
  });

  test("the re-checking option matches re-checking rows in any lane, beside their lane's own option", () => {
    const rows = [
      row({ key: "a", state: "blocked", rechecking: true, knownState: "blocked" }),
      row({ key: "b", state: "blocked", rechecking: true }),
      row({ key: "c", state: "blocked" }),
    ];
    assert.deepEqual(applyFilter(rows, { state: ["rechecking"] }).map((r) => r.key), ["a", "b"]);
    assert.deepEqual(applyFilter(rows, { state: ["waiting"] }).map((r) => r.key), ["a", "c"], "the never-confirmed row is not among the needs");
    assert.deepEqual(applyFilter(rows, { state: ["running"] }), [], "a never-confirmed row is not guessed running either");
    assert.deepEqual(applyFilter(rows, { state: ["unknown"] }).map((r) => r.key), ["b"]);
    assert.deepEqual(applyFilter(rows, { state: ["rechecking", "done"] }).map((r) => r.key), ["a", "b"]);
  });

  test("the query searches title, question, machine and space, case-insensitively", () => {
    assert.deepEqual(applyFilter(ROWS, {}, "PATCH").map((r) => r.key), ["hc:b"]);
    assert.deepEqual(applyFilter(ROWS, {}, "server").map((r) => r.key), ["hc:c"]);
    assert.deepEqual(applyFilter(ROWS, { state: ["running"] }, "  builder ").map((r) => r.key), ["hc:a"]);
  });
});

describe("filter preference", () => {
  test("round-trips through a flat string list", () => {
    const filter = { state: ["waiting"], machine: ["m1", "m2"], space: [] };
    assert.deepEqual(decodeFilter(encodeFilter(filter)), { state: ["waiting"], machine: ["m1", "m2"] });
  });

  test("drops unknown groups, malformed entries, duplicates and non-strings", () => {
    const stored = ["state\u0000waiting", "state\u0000waiting", "color\u0000red", "nonsense", "\u0000x", "space\u0000", 7];
    assert.deepEqual(decodeFilter(stored), { state: ["waiting"] });
  });

  test("a filter stored before D05 (three lanes) reads back as the lane it named; nothing else is guessed", () => {
    assert.deepEqual(decodeFilter(["state\u0000needs"]), { state: ["waiting"] });
    assert.deepEqual(decodeFilter(["state\u0000needs", "state\u0000waiting"]), { state: ["waiting"] }, "one lane, once");
    assert.deepEqual(decodeFilter(["state\u0000unknown"]), { state: ["unknown"] });
  });
});

describe("laneCounts", () => {
  test("counts each row once in its lane, and a re-checking row once more in rechecking", () => {
    // The numbers beside the lane words are read from the rows the board draws, so they cannot disagree.
    const counts = laneCounts(ROWS);
    assert.equal(counts.total, ROWS.length);
    assert.equal(counts.waiting, 2, "hc:b waits, and tui:d keeps the lane of the wait it was last confirmed in");
    assert.equal(counts.running, 1);
    assert.equal(counts.done, 1);
    assert.equal(counts.idle, 0);
    assert.equal(counts.rechecking, 1, "a second question, not a sixth lane");
    assert.equal(counts.total, PANE_LANES.reduce((n, lane) => n + counts[lane], 0), "the lanes add up to the whole board");
    assert.deepEqual(laneCounts([]), { waiting: 0, running: 0, done: 0, idle: 0, unknown: 0, rechecking: 0, total: 0 });
  });

  test("a lane's count is the number of rows the same lane filter keeps", () => {
    const counts = laneCounts(ROWS);
    for (const lane of PANE_LANES) assert.equal(applyFilter(ROWS, { state: [lane] }).length, counts[lane], lane);
  });
});

describe("one lane at a time", () => {
  test("singleLane names the lane a filter picks, or null for every lane", () => {
    assert.equal(singleLane({}), null);
    assert.equal(singleLane({ state: [] }), null);
    assert.equal(singleLane({ state: ["waiting"] }), "waiting");
    assert.equal(singleLane({ state: ["rechecking"] }), null, "re-checking is not a lane");
    assert.equal(singleLane({ machine: ["m1"] }), null, "a facet is not a lane");
  });

  test("a stored multi-lane filter collapses to its first lane; a single-lane one is left as it is", () => {
    // An older build could pick several lanes. The radiogroup keeps the first in LANES order and the view
    // writes that back, so the control never says "all" while the board hides rows.
    assert.deepEqual(oneLane({ state: ["running", "waiting"] }), { state: ["running"] });
    const single = { state: ["waiting"], machine: ["m1"] };
    assert.equal(oneLane(single), single, "already one lane: the same object, no needless write");
    const none = { machine: ["m1"] };
    assert.equal(oneLane(none), none, "no lane picked: nothing to write");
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
