/*
 * S8's behavioural unit checks: the setup guide's step detection (I08), the Settings section search
 * (I03) and the export/import contract (I07). Each one is pure and runs without a DOM, so a rule
 * like "no step is `done` before the inventory answered" is pinned here rather than in the browser.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  documentTitleFor, faviconGlyph, faviconHref, guideSteps, installHintKey, installStateOf, matchSections, SETTINGS_SECTIONS,
  SECTION_META,
} from "../src/lib/client/back-layers.ts";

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
  assert.deepEqual(matchSections("thiết bị"), ["machines"]);
  assert.deepEqual(matchSections("font"), ["terminal"]);
  assert.deepEqual(matchSections("DEVICE"), ["machines"], "case is ignored");
  assert.ok(matchSections("language").includes("appearance"));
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
    assert.ok(/^(?:set4\.)?section\./.test(section.label), `${section.id} owns a message key`);
    assert.ok(/^(?:set4\.)?section\./.test(section.desc) && section.desc.endsWith(".desc"));
    assert.ok(section.keywords.length >= 3, `${section.id} is findable by more than its id`);
    assert.equal(new Set(section.keywords).size, section.keywords.length, `${section.id} has no duplicate keyword`);
  }
});

/* ---------- Tab identity (G12) ---------- */

test("the tab title names the first workspace, and the favicon carries its initial", () => {
  assert.equal(documentTitleFor([]), "Herdview");
  assert.equal(documentTitleFor([{ label: "  " }]), "Herdview", "a blank name is no name");
  assert.equal(documentTitleFor([{ label: "herdgate" }]), "Herdview · herdgate");
  assert.equal(documentTitleFor([{ label: "a".repeat(120) }]).length <= "Herdview · ".length + 60, true, "the name is capped");
  const spaces = [{ id: "w2", label: "sandbox", focused: false }, { id: "wR", label: "sample-app", focused: true }, { id: "w8", label: "source", focused: false }];
  assert.equal(documentTitleFor(spaces), "Herdview · sample-app", "without an open pane the tab names the space Herdr has focused");
  assert.equal(documentTitleFor(spaces, "w8"), "Herdview · source", "the open pane's space wins");
  assert.equal(documentTitleFor(spaces, "gone"), "Herdview · sample-app", "an unknown space falls back to the focused one");
  assert.equal(faviconGlyph("herdgate"), "H");
  assert.equal(faviconGlyph("  đi"), "Đ".toUpperCase());
  assert.equal(faviconGlyph(""), "H");
  assert.equal(faviconGlyph("★stars"), "H", "a punctuation mark would draw an empty glyph");
  const href = faviconHref("herdgate");
  assert.ok(href.startsWith("data:image/svg+xml,"), "the favicon is a data URL, never a network fetch");
  assert.ok(decodeURIComponent(href).includes(">H</text>"), "the glyph is the initial");
  // `xmlns` is the one http URL a data URL SVG needs; nothing may *load* one.
  assert.ok(!/(?:src|href)\s*=\s*["']?https?:/i.test(decodeURIComponent(href)), "nothing in the SVG loads a remote resource");
  assert.ok(!/script|onload=/i.test(decodeURIComponent(href)), "the SVG carries no script");
});

/* ---------- Install guidance (I01) ---------- */

test("install hints are per platform and only a real prompt event is 'ready'", () => {
  assert.equal(installHintKey("ios"), "install.ios");
  assert.equal(installHintKey("android"), "install.android");
  assert.equal(installHintKey("desktop"), "install.desktop");
  assert.deepEqual(installStateOf(null), { state: "unavailable" });
  assert.deepEqual(installStateOf({}), { state: "unavailable" });
  assert.deepEqual(installStateOf({ prompt: () => Promise.resolve() }), { state: "ready" });
});
