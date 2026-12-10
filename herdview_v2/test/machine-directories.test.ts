/*
 * The two directories the Machines view draws (10/12/2026 UI rebuild, learned from
 * `screens/integrations/index.tsx:29–36`): the saved pairings of the Gate in the connection dialog,
 * and the Herdr TUI's own SSH machines. Both are pure selections over rows already in hand — a tab
 * narrows by state, a search matches the words a person uses — so they are tested here without a
 * browser. The dialogs' own behaviour (one read per action, the stepper, Forget asking first) is the
 * browser suites' business: `s6-machines`, `cloud`, `credentials`, `herdr-machines`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { herdrMachineState, herdrMachinesShown, pairingsOf, type SavedPairing } from "../src/lib/client/machine-directories.ts";
import type { HerdrMachine } from "../src/lib/protocol/herdr-machines.ts";

const PAIRINGS: SavedPairing[] = [
  { id: "d_home", name: "Herdview laptop", roomName: "", roomId: "r_home", scope: "read" },
  { id: "d_work", name: "Work browser", roomName: "office-tui", roomId: "r_work", scope: "act" },
];
const LIVE = { deviceId: "d_work", gate: "wss://gate.example.com/v1/device/ws" };
const base = { pairings: PAIRINGS, filter: "all" as const, query: "", live: null, gateHost: "gate.example.com" };

test("pairings: All is every pairing, Connected is only the live one, Available is the rest", () => {
  assert.deepEqual(pairingsOf({ ...base, live: LIVE }).map((row) => row.id), ["d_home", "d_work"]);
  assert.deepEqual(pairingsOf({ ...base, live: LIVE, filter: "connected" }).map((row) => row.id), ["d_work"]);
  assert.deepEqual(pairingsOf({ ...base, live: LIVE, filter: "available" }).map((row) => row.id), ["d_home"]);
});

test("pairings: with nothing connected, Connected is empty and Available is everything", () => {
  assert.deepEqual(pairingsOf({ ...base, filter: "connected" }), []);
  assert.equal(pairingsOf({ ...base, filter: "available" }).length, 2);
});

test("pairings: the search matches the device, the host, the room id and the Gate", () => {
  const ids = (query: string) => pairingsOf({ ...base, query }).map((row) => row.id);
  assert.deepEqual(ids("work"), ["d_work"], "the device's name");
  assert.deepEqual(ids("office"), ["d_work"], "the host's name");
  assert.deepEqual(ids("r_home"), ["d_home"], "the room id, for a pairing saved before names were kept");
  assert.deepEqual(ids("GATE.EXAMPLE.COM"), ["d_home", "d_work"], "the Gate, case-insensitively");
  assert.deepEqual(ids("  work  "), ["d_work"], "surrounding space does not defeat it");
  assert.deepEqual(ids("nothing-like-this"), []);
});

test("pairings: a tab and a search apply together, and neither adds a row", () => {
  assert.deepEqual(pairingsOf({ ...base, live: LIVE, filter: "available", query: "work" }), [], "the live pairing is not Available");
  assert.deepEqual(pairingsOf({ ...base, live: LIVE, filter: "connected", query: "work" }).map((row) => row.id), ["d_work"]);
});

const MACHINES: HerdrMachine[] = [
  { id: "m1", label: "laptop", target: "herdgate-laptop", session: "default", enabled: true, selected: false, status: "reachable", error: null },
  { id: "m2", label: "old-pc", target: "old-pc.local", session: "work", enabled: true, selected: false, status: "unreachable", error: "No route to host" },
  { id: "m3", label: "retired", target: "retired.local", session: "default", enabled: false, selected: false, status: "error", error: "Connection closed by UNKNOWN port 65535" },
];

test("herdr machines: `error` is its own state, and a machine turned off is off whatever its last check said", () => {
  assert.equal(herdrMachineState(MACHINES[0]!), "reachable");
  assert.equal(herdrMachineState(MACHINES[2]!), "disabled", "enabled: false wins over the check's own word");
  assert.equal(herdrMachineState({ enabled: true, status: "error" }), "failed", "a check that did not finish is not `unreachable`");
  assert.equal(herdrMachineState({ enabled: true, status: null }), "unchecked");
});

test("herdr machines: Reachable is Herdr's own word — a disabled machine is never folded into it", () => {
  const ids = (filter: "all" | "reachable" | "unreachable") => herdrMachinesShown(MACHINES, filter, "").map((row) => row.id);
  assert.deepEqual(ids("all"), ["m1", "m2", "m3"]);
  assert.deepEqual(ids("reachable"), ["m1"]);
  // `error` is "the check did not finish", which is not "reachable" — it is listed under Not reachable.
  assert.deepEqual(ids("unreachable"), ["m2", "m3"]);
});

test("herdr machines: the search matches the label, the target and Herdr's own reason", () => {
  const labels = (query: string) => herdrMachinesShown(MACHINES, "all", query).map((row) => row.label);
  assert.deepEqual(labels("old"), ["old-pc"], "the label");
  assert.deepEqual(labels("herdgate-laptop"), ["laptop"], "the target");
  assert.deepEqual(labels("unknown port"), ["retired"], "the reason, so a pasted error finds its machine");
  assert.deepEqual(labels("zzz"), []);
});
