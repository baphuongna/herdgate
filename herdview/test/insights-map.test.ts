import assert from "node:assert/strict";
import { test } from "node:test";
import type { Clock } from "../src/lib/client/agent-clock.ts";
import {
  compareCounts,
  countFleet,
  eventAction,
  fleetStatus,
  pageOf,
  recommendations,
  setupSteps,
  statusReport,
  toDecisions,
  toFindings,
  toFleetRows,
  toLedgerRows,
  toRecapEvents,
  toTimeSlices,
  namedOn,
  toToolCalls,
} from "../src/lib/client/insights-map.ts";
import { mergedKey, splitMergedKey } from "../src/lib/client/insights-merge.ts";
import { laneOfState } from "../src/lib/client/pane-lane.ts";
import type { Terminal } from "../src/lib/model.ts";

const pane = (key: string, state: string | null, msg?: string, extra: Partial<Terminal> = {}): Terminal => ({
  key,
  backend: "hc",
  id: key.split(":")[1] ?? key,
  label: key,
  status: state ? { state: state as NonNullable<Terminal["status"]>["state"], ...(msg ? { msg } : {}) } : null,
  attachable: true,
  ...extra,
});

const clockOf = (rows: Clock["rows"]): Clock => ({ at: 1_000, rows });
const row = (state: Clock["rows"][string]["state"], since: number, workingMs = 0) =>
  ({ state, since, workingMs, turns: 0, current: true, confirmedState: state });

test("fleetStatus maps the five herdview states; a pane with no agent status is stopped, never queued", () => {
  assert.equal(fleetStatus("working"), "running");
  assert.equal(fleetStatus("blocked"), "waiting");
  assert.equal(fleetStatus("done"), "done");
  assert.equal(fleetStatus("idle"), "stopped");
  assert.equal(fleetStatus("unknown"), "stopped");
  assert.equal(fleetStatus(null), "stopped");
});

test("toFleetRows puts the panes that need you first and fills only what herdview knows", () => {
  const rows = toFleetRows(
    [pane("hc:a", "working", "Running tests"), pane("hc:b", "blocked", "Allow rm?"), pane("hc:c", null, undefined, { cwd: "/w/proj" })],
    { "hc:a": { key: "hc:a", name: "Builder", agentName: "claude" } },
    clockOf({ "hc:b": row("blocked", 500) }),
  );
  assert.deepEqual(rows.map((r) => r.id), ["hc:b", "hc:a", "hc:c"]);
  assert.equal(rows[0]?.ask, "Allow rm?");
  assert.equal(rows[0]?.started, 500);
  assert.equal(rows[1]?.name, "Builder");
  assert.equal(rows[1]?.model, "claude");
  assert.equal(rows[1]?.ask, undefined, "only a waiting pane asks");
  assert.equal(rows[2]?.task, "In proj");
  assert.equal(rows[2]?.model, undefined, "no agent name is guessed");
});

test("toTimeSlices counts a plain shell (unknown state) as idle, like the fleet shows it stopped", () => {
  const slices = toTimeSlices(clockOf({ shell: row("unknown", 2_000) }), 5_000);
  assert.deepEqual(slices.map((s) => [s.id, s.ms]), [["work", 0], ["wait", 0], ["done", 0], ["idle", 3_000]]);
});

test("toTimeSlices sums confirmed work and the open stretch of each resting state", () => {
  const slices = toTimeSlices(clockOf({
    a: row("working", 0, 4_000),
    b: row("blocked", 7_000),
    c: row("idle", 9_000),
    d: row("done", 11_000),
  }), 10_000);
  assert.deepEqual(slices.map((s) => [s.id, s.ms]), [["work", 4_000], ["wait", 3_000], ["done", 0], ["idle", 1_000]]);
  // D05: a slice is named by its pane lane's word key, never an English literal of its own.
  assert.deepEqual(slices.map((s) => s.wordKey), ["pane.lane.running", "pane.lane.waiting", "pane.lane.done", "pane.lane.idle"]);
  assert.equal("label" in slices[0]!, false, "no untranslated label travels with the slice");
});

test("eventAction reads a backend event type as a sentence", () => {
  assert.equal(eventAction("pane.created"), "Pane created");
  assert.equal(eventAction("workspace_focus-changed"), "Workspace focus changed");
  assert.equal(eventAction("..."), "Event");
});

test("toLedgerRows is newest first, capped, and never offers an undo", () => {
  const rows = toLedgerRows([
    { id: 1, at: 10, backend: "hc", type: "pane.created", target: "hc:a" },
    { id: 2, at: 30, backend: "tui", type: "pane.closed", summary: "closed by user" },
    { id: 3, at: 20, backend: "hc", type: "x" },
  ], 2);
  assert.deepEqual(rows.map((r) => r.id), ["ev-2", "ev-3"]);
  assert.equal(rows[0]?.system, "Herdr");
  assert.equal(rows[0]?.detail, "closed by user");
  assert.ok(rows.every((r) => r.reversible === false));
  assert.deepEqual(toLedgerRows([], -1), []);
});

test("toToolCalls marks failures as errors", () => {
  const calls = toToolCalls([
    { id: 1, at: 1, backend: "hc", type: "pane.exited" },
    { id: 2, at: 2, backend: "hc", type: "pane.created", target: "hc:a" },
  ]);
  assert.deepEqual(calls.map((c) => c.status), ["error", "success"]);
  assert.deepEqual(calls[1]?.args, { backend: "hc", target: "hc:a" });
});

test("toFindings ranks restore errors, waiting panes and notices", () => {
  const findings = toFindings({
    terminals: [pane("tui:p1", "blocked", "Pick a branch", { backend: "tui", id: "p1" })],
    metaByKey: {},
    notices: [{ id: "n1", badge: "Info", title: "Synced", text: "All good", at: 5 }],
    restoreErrors: { p1: "shell missing", gone: "cwd removed" },
    now: 99,
  });
  assert.deepEqual(findings.map((f) => f.severity), ["critical", "critical", "warning", "note"]);
  assert.equal(findings[0]?.agentId, "tui:p1");
  assert.equal(findings[1]?.location, "gone", "an unknown pane keeps its id");
  assert.equal(findings[3]?.at, 5);
});

test("toRecapEvents lists needs, done and failures since a time, newest first", () => {
  const recap = toRecapEvents(
    [pane("hc:a", "blocked"), pane("hc:b", "done"), pane("hc:c", "working")],
    {},
    [{ id: 7, at: 50, backend: "hc", type: "pane.exit_error", summary: "Exited 1" }, { id: 8, at: 1, backend: "hc", type: "pane.crash" }],
    10,
    clockOf({ "hc:a": row("blocked", 40), "hc:b": row("done", 20) }),
  );
  assert.deepEqual(recap.map((r) => [r.kind, r.at]), [["failed", 50], ["needs", 40], ["done", 20]]);
});

test("toDecisions offers to open or snooze, never to answer", () => {
  const decisions = toDecisions([pane("hc:a", "blocked", "Approve?"), pane("hc:b", "working")], {});
  assert.equal(decisions.length, 1);
  assert.deepEqual([decisions[0]?.primary, decisions[0]?.secondary, decisions[0]?.detail], ["Open pane", "Later", "Approve?"]);
});

test("Đợt 5: with the fleet's rows a decision and a recap line say whose pane it is; with one host they say no host", () => {
  const panes = [pane("0:hc:a", "blocked", "Approve?"), pane("1:tui:b", "blocked"), pane("1:tui:c", "done")];
  const where = (key: string) => ({ "0:hc:a": "This machine", "1:tui:b": "Second TUI", "1:tui:c": "Second TUI" })[key];
  // The pane's name is its label — here the merged key itself, as the helper builds it.
  assert.deepEqual(toDecisions(panes, {}, where).map((r) => r.title), ["0:hc:a on This machine needs you", "1:tui:b on Second TUI needs you"]);
  assert.deepEqual(toDecisions(panes, {}).map((r) => r.title), ["0:hc:a needs you", "1:tui:b needs you"], "no `where`: the line is as it was");
  const recap = toRecapEvents(panes, {}, [], 0, undefined, where);
  assert.deepEqual(recap.map((r) => r.title), ["0:hc:a (This machine) needs you", "1:tui:b (Second TUI) needs you", "1:tui:c (Second TUI) finished"]);
  assert.equal(namedOn("build", undefined), "build");
});

test("Đợt 5: a merged key carries its host's seat and the pane's own key, colons inside included", () => {
  assert.equal(mergedKey(2, "tui:w1:p1"), "2:tui:w1:p1");
  assert.deepEqual(splitMergedKey("2:tui:w1:p1"), { n: 2, key: "tui:w1:p1" });
  assert.equal(splitMergedKey("12:"), null, "no pane key is empty");
  assert.equal(splitMergedKey("tui:p1"), null, "a pane key that merely contains a colon is not a merged key");
  assert.equal(splitMergedKey("x:tui:p1"), null);
});

test("countFleet and compareCounts report only what changed, with a tone", () => {
  const before = countFleet([pane("hc:a", "blocked"), pane("hc:b", "working")], []);
  const after = countFleet([pane("hc:b", "done")], [{ id: "m", name: "m" }]);
  assert.deepEqual(after, { panes: 1, working: 0, waiting: 0, done: 1, idle: 0, unknown: 0, machines: 1 });
  const changes = compareCounts(before, after);
  assert.deepEqual(changes.map((c) => [c.label, c.change, c.tone]), [
    ["Panes that need you", "−1", "good"],
    ["Panes running", "−1", "neutral"],
    ["Panes finished", "+1", "neutral"],
    ["Panes open", "−1", "neutral"],
    ["herdr-core machines", "+1", "neutral"],
  ]);
  assert.deepEqual(compareCounts(after, after), []);
});

test("countFleet keeps the five lanes apart: idle is not done, and no reported state is unknown (D05)", () => {
  const counts = countFleet([pane("hc:a", "done"), pane("hc:b", "idle"), pane("hc:c", ""), pane("hc:d", "unknown")], []);
  assert.deepEqual([counts.done, counts.idle, counts.unknown, counts.working, counts.waiting], [1, 1, 2, 0, 0]);
  // The Agents board's lanes and Insights read one table: the same state gives the same lane.
  assert.deepEqual([laneOfState("done"), laneOfState("idle"), laneOfState(null), laneOfState("unknown")], ["done", "idle", "unknown", "unknown"]);
});

test("setupSteps and recommendations read the session, strongest signal first", () => {
  const base = { online: true, inventory: { hc: "current", tui: "unavailable" }, machines: 0, panes: 2, manifests: 0 };
  // D05: with a host online the machine step is done and nothing suggests adding one (it used to).
  assert.deepEqual(setupSteps(base).map((s) => s.done), [true, true, true, true, false]);
  const recs = recommendations({ ...base, waiting: 1, restoreErrors: 0, manifestErrors: 1 });
  assert.deepEqual(recs.map((r) => r.id), ["answer", "manifests"]);
  assert.deepEqual(recommendations({ ...base, online: false, waiting: 0, restoreErrors: 0, manifestErrors: 0 }).map((r) => r.id), ["machine"], "no host online, the machine step is still offered");
  assert.deepEqual(recommendations({ ...base, online: false, inventory: { hc: "offline", tui: "unavailable" }, waiting: 0, restoreErrors: 0, manifestErrors: 0 }).map((r) => r.id), ["backend", "machine"], "no backend and no host: both steps");
  assert.deepEqual(setupSteps({ ...base, online: false }).map((s) => s.done), [false, true, false, true, false], "offline: neither the connection nor the machine step is done");
  assert.equal(recommendations({ ...base, machines: 1, waiting: 0, restoreErrors: 0, manifestErrors: 0 }).length, 0);
  assert.ok(recommendations({ ...base, inventory: { hc: "offline" }, machines: 1, waiting: 0, restoreErrors: 0, manifestErrors: 0 })
    .some((r) => r.id === "backend"));
});

test("pageOf clamps the page and never divides by zero", () => {
  const items = [1, 2, 3, 4, 5];
  assert.deepEqual(pageOf(items, 2, 2), { rows: [3, 4], page: 2, pages: 3 });
  assert.deepEqual(pageOf(items, 9, 2).page, 3);
  assert.deepEqual(pageOf(items, Number.NaN, 0), { rows: [1], page: 1, pages: 5 });
  assert.deepEqual(pageOf([], 1, 10), { rows: [], page: 1, pages: 1 });
});

test("statusReport lists counts and the panes waiting on an answer", () => {
  const rows = toFleetRows([pane("hc:a", "blocked", "Allow?")], {});
  const text = statusReport(countFleet([pane("hc:a", "blocked")], []), rows, new Date(0));
  assert.match(text, /1 pane: 0 running, 1 need you, 0 finished, 0 idle\./);
  assert.match(text, /herdr-core machines: unconfirmed/, "an unconfirmed count is said, not written as 0");
  assert.match(statusReport(countFleet([], []), [], new Date(0), 0), /herdr-core machines: 0/, "a confirmed zero is a zero");
  assert.match(statusReport(countFleet([pane("hc:b", "")], []), [], new Date(0), 2), /1 pane: 0 running, 0 need you, 0 finished, 0 idle, 1 with no reported state\./);
  assert.match(text, /- hc:a: Allow\?/);
});
