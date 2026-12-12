import assert from "node:assert/strict";
import test from "node:test";
import { isFirstRun } from "../src/lib/client/first-run.ts";
import { Hosts } from "../src/lib/client/hosts.ts";

test("isFirstRun is false before boot so server builds never flash First Run", () => {
  assert.equal(isFirstRun({ started: false, nodeCount: 0, savedCount: 0, cachedCount: 0 }), false);
});

test("isFirstRun is true once booted with zero live, saved, and cached machines", () => {
  assert.equal(isFirstRun({ started: true, nodeCount: 0, savedCount: 0, cachedCount: 0 }), true);
});

test("isFirstRun is false when any live, saved, or cached machine exists", () => {
  assert.equal(isFirstRun({ started: true, nodeCount: 1, savedCount: 0, cachedCount: 0 }), false);
  assert.equal(isFirstRun({ started: true, nodeCount: 0, savedCount: 1, cachedCount: 0 }), false);
  assert.equal(isFirstRun({ started: true, nodeCount: 0, savedCount: 0, cachedCount: 1 }), false);
});

test("Hosts.snapshot().started transitions false -> true on start()", () => {
  const fleet = new Hosts();
  assert.equal(fleet.snapshot().started, false);
  fleet.start({ localUrl: null, saved: [], openCloud: () => {}, offline: true });
  assert.equal(fleet.snapshot().started, true);
  assert.equal(fleet.local.state.status, "idle");
});
