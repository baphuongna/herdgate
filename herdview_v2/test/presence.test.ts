// learn-orca-paseo-3 ticket 03: the presence table (`adapter/presence.ts`) — what a heartbeat may say and how it is kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPresence, parseHeartbeat } from "../adapter/presence.ts";

const NOW = 1_700_000_000_000;
const beat = { appVisible: true, focus: { paneKey: "tui:w1:p1" }, seen: [{ paneKey: "tui:w1:p2" }], muted: [{ paneKey: "tui:w1:p3" }] };

test("a heartbeat is read field by field; a future activity stamp is clamped to now, a negative one to zero", () => {
  assert.deepEqual(parseHeartbeat({ ...beat, lastActivityAt: NOW + 5_000 }, NOW), {
    lastActivityAt: NOW, appVisible: true, focus: { paneKey: "tui:w1:p1" }, seen: [{ paneKey: "tui:w1:p2" }], muted: [{ paneKey: "tui:w1:p3" }],
  });
  assert.equal(parseHeartbeat({ ...beat, lastActivityAt: -5 }, NOW).lastActivityAt, 0);
  assert.equal(parseHeartbeat({ ...beat, lastActivityAt: null }, NOW).lastActivityAt, null, "a page never touched says so");
  assert.equal(parseHeartbeat({ appVisible: false }, NOW).focus, null);
  assert.deepEqual(parseHeartbeat({ appVisible: false }, NOW).seen, []);
});

test("anything else is refused with the field named, never stored", () => {
  assert.throws(() => parseHeartbeat("yes", NOW), /object/);
  assert.throws(() => parseHeartbeat({ focus: { paneKey: "x" } }, NOW), /appVisible/);
  assert.throws(() => parseHeartbeat({ ...beat, lastActivityAt: "soon" }, NOW), /lastActivityAt/);
  assert.throws(() => parseHeartbeat({ ...beat, seen: [{ hostId: "" }] }, NOW), /seen/);
  assert.throws(() => parseHeartbeat({ ...beat, muted: new Array(201).fill({ paneKey: "p" }) }, NOW), /200/);
});

test("the table keeps the last beat per device with the server's stamp, hands `seen` back, and forgets on drop", () => {
  let clock = NOW;
  const table = createPresence(() => clock);
  assert.deepEqual(table.heartbeat("dev-1", beat), { ok: true, seen: 1 });
  clock += 15_000;
  assert.deepEqual(table.heartbeat("dev-1", { appVisible: false }), { ok: true, seen: 0 });
  assert.equal(table.get("dev-1")?.at, NOW + 15_000, "the latest beat wins");
  assert.equal(table.get("dev-1")?.appVisible, false);
  assert.equal(table.get("dev-1")?.lastActivityAt, null);
  assert.deepEqual(table.heartbeat("dev-2", { ...beat, appVisible: 7 }), { ok: false, error: "appVisible: true or false" });
  assert.equal(table.get("dev-2"), undefined, "a refused beat is not stored");
  assert.deepEqual(Object.keys(table.all()).sort(), ["dev-1"]);
  table.forget("dev-1");
  assert.deepEqual(table.all(), {});
});
