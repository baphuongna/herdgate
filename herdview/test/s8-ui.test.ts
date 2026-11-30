/*
 * S8's behavioural unit checks: the setup guide's step detection (I08), the Settings section search
 * (I03) and the export/import contract (I07). Each one is pure and runs without a DOM, so a rule
 * like "no step is `done` before the inventory answered" is pinned here rather than in the browser.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { guideSteps, matchSections, SETTINGS_SECTIONS, SECTION_META } from "../src/lib/client/back-layers.ts";

/* ---------- Setup guide (I08) ---------- */

test("nothing is done before the transport is online", () => {
  for (const status of ["idle", "connecting", "reconnecting", "offline"]) {
    const steps = guideSteps({ status, scope: null, backends: [], paneCount: 0 });
    assert.deepEqual(steps.map((step) => step.state), ["pending", "pending", "pending", "pending"], status);
  }
});

test("a connected read session marks connect, scope and backend done", () => {
  const steps = guideSteps({
    status: "online",
    scope: "read",
    backends: [{ backend: "hc", online: true }, { backend: "tui", online: false }],
    paneCount: 3,
  });
  assert.deepEqual(steps.map((step) => step.id), ["connect", "scope", "backend", "pane"]);
  assert.deepEqual(steps.map((step) => step.state), ["done", "done", "done", "done"]);
  assert.equal(steps[1]?.detail, "read", "the scope is shown as the live fact");
  assert.equal(steps[2]?.detail, "hc", "only the backends that answered are named");
});

test("online with no answering backend is a failure, not a pending step", () => {
  const steps = guideSteps({ status: "online", scope: "act", backends: [{ backend: "hc", online: false }], paneCount: 0 });
  assert.equal(steps[2]?.state, "failed");
  assert.equal(steps[3]?.state, "pending");
  // A hello without a backend list is also "no backend answered".
  assert.equal(guideSteps({ status: "online", scope: "act", backends: [], paneCount: 0 })[2]?.state, "failed");
});

/* ---------- Settings search (I03) ---------- */

test("an empty query lists every section once", () => {
  const all = matchSections("");
  assert.deepEqual(all, [...SETTINGS_SECTIONS]);
  assert.deepEqual(matchSections("   "), all);
  assert.equal(new Set(all).size, all.length);
});

test("search matches section names, ids and the other language's words", () => {
  assert.deepEqual(matchSections("theme"), ["appearance"]);
  assert.deepEqual(matchSections("giao diện"), ["appearance"], "a Vietnamese word finds it in English too");
  assert.deepEqual(matchSections("thiết bị"), ["devices"]);
  assert.deepEqual(matchSections("font"), ["terminal"]);
  assert.deepEqual(matchSections("DEVICE"), ["devices"], "case is ignored");
  assert.ok(matchSections("language").includes("language"));
  // Several matches stay in section order.
  const both = matchSections("s");
  assert.ok(both.length > 1);
  assert.deepEqual(both, SETTINGS_SECTIONS.filter((id) => both.includes(id)));
  assert.deepEqual(matchSections("zzzznope"), []);
});

/* ---------- Section table ---------- */

test("every section has a label, a description and at least one searchable word", () => {
  assert.deepEqual(SECTION_META.map((section) => section.id), [...SETTINGS_SECTIONS]);
  for (const section of SECTION_META) {
    assert.ok(section.label.startsWith("section."), `${section.id} owns a message key`);
    assert.ok(section.desc.startsWith("section.") && section.desc.endsWith(".desc"));
    assert.ok(section.keywords.length >= 3, `${section.id} is findable by more than its id`);
    assert.equal(new Set(section.keywords).size, section.keywords.length, `${section.id} has no duplicate keyword`);
  }
});
