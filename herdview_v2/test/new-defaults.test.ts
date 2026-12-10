import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultKind } from "../src/lib/client/new-defaults.ts";

test("S2e defaultKind: the Workbench with a writable Herdr pane opens on Pane", () => {
  assert.equal(defaultKind({ view: "workbench", spaces: 2, canSplit: true, hcOnline: true }), "pane");
  assert.equal(defaultKind({ view: "workbench", spaces: 1, canSplit: true, hcOnline: false }), "pane");
});

test("S2e defaultKind: no Space yet (an empty Explorer) opens on Space, from any view", () => {
  for (const view of ["workbench", "agents", "machines", "catalog"] as const) {
    assert.equal(defaultKind({ view, spaces: 0, canSplit: false, hcOnline: true }), "space");
  }
});

test("S2e defaultKind: Terminal defaults only on Machines with herdr-core online", () => {
  assert.equal(defaultKind({ view: "machines", spaces: 2, canSplit: true, hcOnline: true }), "terminal");
  assert.equal(defaultKind({ view: "machines", spaces: 2, canSplit: true, hcOnline: false }), "tab");
  assert.equal(defaultKind({ view: "workbench", spaces: 2, canSplit: false, hcOnline: true }), "tab");
  assert.equal(defaultKind({ view: "agents", spaces: 2, canSplit: true, hcOnline: true }), "tab");
});

test("S2e defaultKind: a Workbench without a splittable pane falls back to a Tab", () => {
  assert.equal(defaultKind({ view: "workbench", spaces: 3, canSplit: false, hcOnline: false }), "tab");
});

test("S2e defaultKind: the catalogue view has no creation context of its own", () => {
  assert.equal(defaultKind({ view: "catalog", spaces: 1, canSplit: true, hcOnline: true }), "tab");
});
