import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceClock,
  BLIND_MS,
  clockTotals,
  emptyClock,
  formatDuration,
  formatSince,
  groupByState,
  indicatorGlyph,
  indicatorStyleOf,
  INDICATOR_STYLES,
  isTurnEnd,
  sinceOf,
  STATE_ORDER,
  STATE_WORD_KEY,
  stateWordKey,
  type ClockSnapshot,
} from "../src/lib/client/agent-clock.ts";
import { LANE_WORD_KEY, laneOfState } from "../src/lib/client/pane-lane.ts";

const term = (key: string, state: string | null, backend = "hc") => ({ key, backend, status: state === null ? null : { state } });
const snapshot = (at: number, terminals: ReturnType<typeof term>[], inventory: Record<string, string> = { hc: "current", tui: "current" }): ClockSnapshot => ({ at, terminals, inventory });

test("a confirmed row is stamped when first seen, and holds its stamp while the state stands", () => {
  let clock = advanceClock(emptyClock(), snapshot(1_000, [term("hc:a", "blocked")]), 1_000);
  assert.equal(clock.rows["hc:a"]?.since, 1_000);
  assert.equal(clock.rows["hc:a"]?.current, true);
  clock = advanceClock(clock, snapshot(2_000, [term("hc:a", "blocked")]), 61_000);
  assert.equal(clock.rows["hc:a"]?.since, 1_000, "an unchanged state keeps the stamp");
  assert.equal(sinceOf(clock, "hc:a", 121_000), 120_000);
  clock = advanceClock(clock, snapshot(3_000, [term("hc:a", "working")]), 121_000);
  assert.equal(clock.rows["hc:a"]?.since, 121_000, "a change begins now");
});

test("working time accrues only while a current snapshot says working, and only across a watched gap", () => {
  let clock = advanceClock(emptyClock(), snapshot(1_000, [term("hc:a", "working")]), 0);
  clock = advanceClock(clock, snapshot(2_000, [term("hc:a", "working")]), 10_000);
  assert.equal(clock.rows["hc:a"]?.workingMs, 10_000);
  clock = advanceClock(clock, snapshot(3_000, [term("hc:a", "working")]), 20_000);
  assert.equal(clock.rows["hc:a"]?.workingMs, 20_000);
  // A page that was not running: the interval is not claimed as watched time.
  clock = advanceClock(clock, snapshot(4_000, [term("hc:a", "working")]), 20_000 + BLIND_MS + 1);
  assert.equal(clock.rows["hc:a"]?.workingMs, 20_000, "a gap beyond BLIND_MS adds nothing");
  clock = advanceClock(clock, snapshot(5_000, [term("hc:a", "idle")]), 20_000 + BLIND_MS + 2_000);
  assert.equal(clock.rows["hc:a"]?.workingMs, 21_999, "only the watched interval after the gap counts, not the gap");
});

test("confirmedState is the last state a current snapshot reported; a re-checking source leaves it (§14 A5)", () => {
  let clock = advanceClock(emptyClock(), snapshot(1_000, [term("hc:a", "blocked"), term("tui:b", "working", "tui")], { hc: "current", tui: "revalidating" }), 1_000);
  assert.equal(clock.rows["hc:a"]?.confirmedState, "blocked");
  assert.equal(clock.rows["tui:b"]?.confirmedState, null, "a row first seen while its source re-checks is confirmed as nothing");
  clock = advanceClock(clock, snapshot(2_000, [term("hc:a", "working"), term("tui:b", "idle", "tui")], { hc: "revalidating", tui: "current" }), 2_000);
  assert.equal(clock.rows["hc:a"]?.state, "working", "the reported state moves");
  assert.equal(clock.rows["hc:a"]?.current, false);
  assert.equal(clock.rows["hc:a"]?.confirmedState, "blocked", "the confirmed state does not");
  assert.equal(clock.rows["tui:b"]?.confirmedState, "idle", "a current snapshot confirms what it reports");
  clock = advanceClock(clock, snapshot(3_000, [term("hc:a", "working"), term("tui:b", "idle", "tui")], { hc: "current", tui: "current" }), 3_000);
  assert.equal(clock.rows["hc:a"]?.confirmedState, "working");
});

test("a turn is a confirmed working → at-rest edge, and nothing else", () => {
  assert.equal(isTurnEnd("working", "blocked"), true);
  assert.equal(isTurnEnd("working", "idle"), true);
  assert.equal(isTurnEnd("working", "done"), true);
  assert.equal(isTurnEnd("working", "working"), false);
  assert.equal(isTurnEnd("idle", "blocked"), false);
  let clock = advanceClock(emptyClock(), snapshot(1_000, [term("hc:a", "working")]), 1_000);
  clock = advanceClock(clock, snapshot(2_000, [term("hc:a", "blocked")]), 2_000);
  assert.equal(clock.rows["hc:a"]?.turns, 1);
  clock = advanceClock(clock, snapshot(3_000, [term("hc:a", "working")]), 3_000);
  clock = advanceClock(clock, snapshot(4_000, [term("hc:a", "done")]), 4_000);
  assert.equal(clock.rows["hc:a"]?.turns, 2);
  clock = advanceClock(clock, snapshot(5_000, [term("hc:a", "blocked")]), 5_000);
  assert.equal(clock.rows["hc:a"]?.turns, 2, "rest → rest is no turn");
});

test("an unconfirmed source keeps its stamp and totals but is marked unconfirmed, and counts no turn", () => {
  let clock = advanceClock(emptyClock(), snapshot(1_000, [term("hc:a", "working"), term("tui:b", "blocked", "tui")]), 1_000);
  clock = advanceClock(clock, snapshot(2_000, [term("hc:a", "working"), term("tui:b", "blocked", "tui")], { hc: "revalidating", tui: "current" }), 11_000);
  assert.equal(clock.rows["hc:a"]?.current, false);
  assert.equal(clock.rows["hc:a"]?.workingMs, 10_000, "the confirmed interval before the re-check still counts");
  assert.equal(clock.rows["hc:a"]?.since, 1_000, "a re-checking row is not re-stamped");
  assert.equal(clock.rows["tui:b"]?.current, true);
  clock = advanceClock(clock, snapshot(3_000, [term("hc:a", "blocked")], { hc: "revalidating" }), 12_000);
  assert.equal(clock.rows["hc:a"]?.turns, 0, "a state seen only while re-checking is not confirmed");
  const totals = clockTotals(clock);
  assert.deepEqual([totals.turns, totals.unconfirmed], [0, 1]);
});

test("a snapshot that has not settled changes nothing; a row that is gone is dropped", () => {
  const first = advanceClock(emptyClock(), snapshot(1_000, [term("hc:a", "working")]), 1_000);
  assert.equal(advanceClock(first, { at: null, terminals: [], inventory: {} }, 9_000), first, "no snapshot yet: the clock stands");
  const after = advanceClock(first, snapshot(2_000, []), 2_000);
  assert.deepEqual(after.rows, {}, "a row the snapshot no longer lists is not carried forward");
});

test("groups read waiting first, longest-held first inside a state, and unknown last", () => {
  let clock = advanceClock(emptyClock(), snapshot(1_000, [
    term("hc:idle", "idle"), term("hc:blocked-old", "blocked"), term("hc:working", "working"),
    term("hc:none", null), term("hc:done", "done"), term("hc:blocked-new", "blocked"),
  ]), 1_000);
  clock = advanceClock(clock, snapshot(2_000, [
    term("hc:idle", "idle"), term("hc:blocked-old", "blocked"), term("hc:working", "working"),
    term("hc:none", null), term("hc:done", "done"), term("hc:blocked-new", "blocked"),
  ]), 3_000);
  clock = { ...clock, rows: { ...clock.rows, "hc:blocked-new": { ...clock.rows["hc:blocked-new"]!, since: 3_000 } } };
  const groups = groupByState(clock, 5_000).map((group) => [group.wordKey, group.keys]);
  assert.deepEqual(groups, [
    ["pane.lane.waiting", ["hc:blocked-old", "hc:blocked-new"]],
    ["pane.lane.running", ["hc:working"]],
    ["pane.lane.done", ["hc:done"]],
    ["pane.lane.idle", ["hc:idle"]],
    ["pane.lane.unknown", ["hc:none"]],
  ]);
  assert.deepEqual(groupByState(clock, 5_000, ["hc:idle"]).map((group) => group.keys), [["hc:idle"]], "a subset keeps only its rows");
});

test("badges are short and rounded down; the session total names two units", () => {
  assert.equal(formatSince(null), "—");
  assert.equal(formatSince(0), "0s");
  assert.equal(formatSince(59_999), "59s");
  assert.equal(formatSince(60_000), "1m");
  assert.equal(formatSince(3_599_000), "59m");
  assert.equal(formatSince(3_600_000), "1h");
  assert.equal(formatSince(86_400_000), "1d");
  assert.equal(formatSince(-5), "0s", "a clock that stepped back does not say a negative time");
  assert.equal(formatDuration(0), "0s");
  assert.equal(formatDuration(90_000), "1m 30s");
  assert.equal(formatDuration(3_900_000), "1h 05m");
  // D05: the clock's words are the shared pane-lane table's, one key per lane; nothing is guessed.
  assert.equal(stateWordKey("blocked"), "pane.lane.waiting");
  assert.equal(stateWordKey("idle"), "pane.lane.idle");
  assert.equal(stateWordKey("weird"), "pane.lane.unknown");
  assert.equal(stateWordKey(null), "pane.lane.unknown");
  assert.deepEqual(STATE_ORDER.map((state) => STATE_WORD_KEY[state]), [LANE_WORD_KEY.waiting, LANE_WORD_KEY.running, LANE_WORD_KEY.done, LANE_WORD_KEY.idle, LANE_WORD_KEY.unknown]);
  assert.deepEqual(STATE_ORDER.map((state) => laneOfState(state)), ["waiting", "running", "done", "idle", "unknown"]);
});

test("F01: the three indicator sets draw a mark per state, and an unknown stored value is the plain one", () => {
  assert.deepEqual(INDICATOR_STYLES, ["classic", "dots", "symbols"]);
  assert.equal(indicatorStyleOf(undefined), "classic");
  assert.equal(indicatorStyleOf("nonsense"), "classic");
  assert.equal(indicatorStyleOf("dots"), "dots");
  assert.equal(indicatorStyleOf("symbols"), "symbols");
  assert.equal(indicatorGlyph("blocked", "classic"), "?");
  assert.equal(indicatorGlyph("idle", "classic"), "", "the plain set draws nothing at rest");
  assert.deepEqual(
    STATE_ORDER.map((state) => indicatorGlyph(state, "symbols")),
    ["\u00D7", "\u25D0", "\u2713", "\u25CB", "\u00B7"],
    "symbols follow herdr's set in state order");
  assert.equal(indicatorGlyph("nonsense", "dots"), "\u00B7", "a row with no state still has the unknown mark");
});
