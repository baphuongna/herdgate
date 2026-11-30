import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceAlerts,
  ALERT_KINDS,
  dismissAlert,
  emptyAlerts,
  MAX_ALERTS,
  parseAlertKinds,
  shownAlerts,
  type AlertInput,
} from "../src/lib/client/alerts.ts";

const terminal = (key: string, state: string | null, title = key, backend = "hc") => ({ key, backend, title, state });
const input = (at: number, terminals: ReturnType<typeof terminal>[], extra: Partial<AlertInput> = {}): AlertInput => ({
  at, terminals, inventory: { hc: "current", tui: "current" }, notices: [], ...extra,
});

test("a confirmed edge into blocked or done raises one alert, and nothing is read from output", () => {
  let state = advanceAlerts(emptyAlerts(), input(1_000, [terminal("hc:a", "working")]), 1_000);
  assert.deepEqual(state.alerts, [], "the first sight of a row is no edge");
  state = advanceAlerts(state, input(2_000, [terminal("hc:a", "blocked")]), 2_000);
  assert.deepEqual(state.alerts.map((a) => [a.kind, a.terminalKey]), [["blocked", "hc:a"]]);
  state = advanceAlerts(state, input(3_000, [terminal("hc:a", "working")]), 3_000);
  state = advanceAlerts(state, input(4_000, [terminal("hc:a", "idle")]), 4_000);
  assert.deepEqual(state.alerts.map((a) => a.kind), ["blocked"], "idle is not a finish");
  state = advanceAlerts(state, input(5_000, [terminal("hc:a", "working")]), 5_000);
  state = advanceAlerts(state, input(6_000, [terminal("hc:a", "done")]), 6_000);
  assert.deepEqual(state.alerts.map((a) => a.kind), ["done", "blocked"]);
});

test("an edge seen only while the source is not current is not an alert", () => {
  let state = advanceAlerts(emptyAlerts(), input(1_000, [terminal("hc:a", "working")]), 1_000);
  state = advanceAlerts(state, input(2_000, [terminal("hc:a", "blocked")], { inventory: { hc: "revalidating" } }), 2_000);
  assert.deepEqual(state.alerts, []);
  state = advanceAlerts(state, input(3_000, [terminal("hc:a", "blocked")]), 3_000);
  assert.deepEqual(state.alerts.map((a) => a.kind), ["blocked"], "the confirmed read that follows does raise it");
});

test("a row that left a current inventory ends; a source that went away ends nothing", () => {
  let state = advanceAlerts(emptyAlerts(), input(1_000, [terminal("hc:a", "idle"), terminal("tui:b", "idle", "b", "tui")]), 1_000);
  state = advanceAlerts(state, input(2_000, [terminal("hc:a", "idle")], { inventory: { hc: "current", tui: "unavailable" } }), 2_000);
  assert.deepEqual(state.alerts, [], "a backend that went away is not an ended pane");
  state = advanceAlerts(state, input(3_000, [terminal("hc:a", "idle"), terminal("tui:b", "idle", "b", "tui")]), 3_000);
  state = advanceAlerts(state, input(4_000, [terminal("hc:a", "idle")]), 4_000);
  assert.deepEqual(state.alerts.map((a) => [a.kind, a.terminalKey]), [["ended", "tui:b"]]);
});

test("the session's own blocked notices seed a chip, and one chip per pane and kind is kept", () => {
  let state = advanceAlerts(emptyAlerts(), input(1_000, [terminal("hc:a", "blocked")], {
    notices: [{ terminalKey: "hc:a", title: "a is waiting", at: 900, badge: "Needs you" }],
  }), 1_000);
  assert.deepEqual(state.alerts.map((a) => [a.kind, a.title]), [["blocked", "a is waiting"]]);
  state = advanceAlerts(state, input(2_000, [terminal("hc:a", "working")]), 2_000);
  state = advanceAlerts(state, input(3_000, [terminal("hc:a", "blocked")]), 3_000);
  assert.equal(state.alerts.filter((a) => a.kind === "blocked").length, 1);
  assert.deepEqual(advanceAlerts(state, { ...input(4_000, []), at: null }, 4_000), state, "no settled snapshot changes nothing");
});

test("the chips are capped, newest first", () => {
  let state = emptyAlerts();
  for (let i = 0; i < MAX_ALERTS + 3; i++) {
    state = advanceAlerts(state, input(i * 1_000, [terminal(`hc:t${i}`, "working")]), i * 1_000);
    state = advanceAlerts(state, input(i * 1_000 + 1, [terminal(`hc:t${i}`, "blocked")]), i * 1_000 + 1);
  }
  assert.equal(state.alerts.length, MAX_ALERTS);
  assert.equal(state.alerts[0]?.terminalKey, `hc:t${MAX_ALERTS + 2}`);
});

test("kinds are filtered by preference, muted rows are hidden, and a chip can be dismissed", () => {
  let state = advanceAlerts(emptyAlerts(), input(1_000, [terminal("hc:a", "working"), terminal("hc:b", "working")]), 1_000);
  state = advanceAlerts(state, input(2_000, [terminal("hc:a", "blocked"), terminal("hc:b", "done")]), 2_000);
  assert.deepEqual(shownAlerts(state, [...ALERT_KINDS], []).map((a) => a.kind), ["blocked", "done"]);
  assert.deepEqual(shownAlerts(state, ["done"], []).map((a) => a.kind), ["done"]);
  assert.deepEqual(shownAlerts(state, [...ALERT_KINDS], ["hc:a"]).map((a) => a.terminalKey), ["hc:b"]);
  assert.deepEqual(shownAlerts(state, [], []), []);
  assert.deepEqual(parseAlertKinds(["done", "bogus", "ended"]), ["done", "ended"], "documented order, unknown words dropped");
  const id = state.alerts[0]!.id;
  state = dismissAlert(state, id);
  assert.equal(state.alerts.some((alert) => alert.id === id), false);
});
