import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRoster } from "../src/lib/client/roster.ts";
import { fromHcList, fromHcListDetails, fromTuiSnapshot } from "../src/lib/model.ts";

const hc = {
  machines: [
    { id: "a", name: "Build", host: "not-for-display.internal", target: "local", state: "connected" },
    { id: "b", name: "Build", target: "ssh", state: "disconnected" },
    { id: "c", name: "Unknown", target: "some-host", state: "new-state" },
  ],
  terminals: [
    { address: "a", on: "a", status: { state: "blocked" } },
    { address: "b", on: "b", status: { state: "blocked" } },
    { address: "c", machine: "missing", status: { state: "blocked" } },
    { address: "d", status: { state: "blocked" } },
  ],
};
const terminals = [...fromHcList(hc), ...fromTuiSnapshot({ panes: [{ pane_id: "a", agent_status: "blocked" }] }).terminals];
const { machines } = fromHcListDetails(hc);

test("roster uses machine IDs, keeps TUI separate, and does not infer an unknown target or expose a raw host", () => {
  const roster = buildRoster({ machines, terminals, inventory: { hc: "current", tui: "current" } });
  assert.deepEqual(roster.groups.map((g) => [g.key, g.reachability, g.terminals.map((t) => t.key)]), [
    ["hc:machine:a", "Online", ["hc:a"]],
    ["hc:machine:b", "Offline", ["hc:b"]],
    ["hc:machine:c", "Unverified", []],
    ["tui:source", "Online", ["tui:a"]],
    ["hc:unverified:missing", "Unverified", ["hc:c"]],
    ["hc:source", "Online", ["hc:d"]],
  ]);
  assert.deepEqual([...roster.waitingKeys], ["hc:a", "hc:c", "hc:d", "tui:a"]);
  assert.equal(roster.openableKeys.has("hc:b"), false);
  assert.doesNotMatch(JSON.stringify(roster.groups), /not-for-display\.internal|some-host/);
});

test("cached hc inventory never contributes a waiting count or overrides healthy TUI", () => {
  const roster = buildRoster({ machines, terminals, inventory: { hc: "stale", tui: "current" } });
  assert.equal(roster.groups.find((g) => g.key === "hc:machine:a")?.reachability, "Unverified");
  assert.deepEqual([...roster.waitingKeys], ["tui:a"]);
  assert.deepEqual([...roster.openableKeys], ["tui:a"]);
  assert.equal(roster.groups.find((g) => g.key === "hc:machine:a")?.terminals[0]?.key, "hc:a");
});

test("duplicate machine IDs are listed once and do not assert reachability", () => {
  const roster = buildRoster({ machines: [...machines, { id: "a", name: "Conflict", state: "offline" }], terminals,
    inventory: { hc: "current", tui: "unavailable" } });
  const duplicates = roster.groups.filter((g) => g.key === "hc:machine:a");
  assert.equal(duplicates.length, 1);
  assert.equal(duplicates[0]?.reachability, "Unverified");
});

test("re-checking keeps the last reported reachability and rows but never opens or counts them", () => {
  const roster = buildRoster({ machines, terminals, inventory: { hc: "revalidating", tui: "current" } });
  assert.equal(roster.groups.find((g) => g.key === "hc:machine:a")?.reachability, "Online");
  assert.deepEqual([...roster.recheckingKeys], ["hc:a", "hc:c", "hc:d"], "hc:b sits on an Offline machine");
  assert.deepEqual([...roster.openableKeys], ["tui:a"]);
  assert.deepEqual([...roster.waitingKeys], ["tui:a"]);
  assert.equal(buildRoster({ machines, terminals, inventory: { hc: "current", tui: "current" } }).recheckingKeys.size, 0);
});

test("pending, offline and unavailable sources open nothing; a source the host lacks has no group", () => {
  const pending = buildRoster({ machines, terminals, inventory: { hc: "pending", tui: "unavailable" } });
  assert.equal(pending.groups.some((g) => g.key === "tui:source"), false);
  assert.equal(pending.groups.find((g) => g.key === "hc:machine:a")?.reachability, "Unverified");
  assert.equal(pending.openableKeys.size + pending.waitingKeys.size + pending.recheckingKeys.size, 0);
  const offline = buildRoster({ machines, terminals, inventory: { hc: "offline", tui: "offline" } });
  assert.equal(offline.groups.find((g) => g.key === "hc:machine:a")?.reachability, "Unverified");
  assert.equal(offline.groups.find((g) => g.key === "tui:source")?.reachability, "Offline");
  assert.equal(offline.openableKeys.size, 0);
  const gone = buildRoster({ machines: [], terminals: [], inventory: { hc: "unavailable", tui: "unavailable" } });
  assert.deepEqual(gone.groups, []);
});
