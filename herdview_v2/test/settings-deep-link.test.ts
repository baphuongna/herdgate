/*
 * learn-09: `#settings/<section>?setting=<row id>` names a row; the row decides its section, an id no row carries falls
 * back to the section as written, and `?setting=` alone still opens the section the row lives in. The old forms
 * (`#settings`, `#settings/<section>`, the legacy section ids) read exactly as they did.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDeepLink, settingsLink } from "../src/lib/client/back-layers.ts";
import { settingById } from "../src/lib/client/settings-meta.ts";

test("a link that names a row answers the section and the row", () => {
  assert.deepEqual(parseDeepLink("#settings/terminal?setting=terminal.fontSize"), { kind: "settings", section: "terminal", setting: "terminal.fontSize" });
  assert.deepEqual(parseDeepLink("#settings/appearance?setting=appearance.theme"), { kind: "settings", section: "appearance", setting: "appearance.theme" });
});

test("an id no row carries falls back to the section as written, with no error", () => {
  assert.deepEqual(parseDeepLink("#settings/terminal?setting=terminal.nope"), { kind: "settings", section: "terminal" });
  assert.deepEqual(parseDeepLink("#settings/terminal?setting="), { kind: "settings", section: "terminal" });
  assert.deepEqual(parseDeepLink("#settings/terminal?setting=%E0%A4%A"), { kind: "settings", section: "terminal" }, "a broken escape names no row");
});

test("a row decides its own section: `?setting=` alone opens where that row lives", () => {
  assert.deepEqual(parseDeepLink("#settings?setting=terminal.fontSize"), { kind: "settings", section: "terminal", setting: "terminal.fontSize" });
  // A link that names one section and a row of another lands on the row's section: the row is what the reader followed.
  assert.deepEqual(parseDeepLink("#settings/appearance?setting=alerts.quiet"), { kind: "settings", section: "alerts", setting: "alerts.quiet" });
});

test("the settings link the app writes is the one it reads back", () => {
  for (const meta of [settingById("terminal.fontSize")!, settingById("alerts.quiet")!, settingById("shortcuts.global")!]) {
    const hash = settingsLink(meta.section, meta.id);
    assert.equal(hash, `#settings/${meta.section}?setting=${meta.id}`);
    assert.deepEqual(parseDeepLink(hash), { kind: "settings", section: meta.section, setting: meta.id });
  }
  assert.equal(settingsLink("terminal"), "#settings/terminal");
  assert.equal(settingsLink(null), "#settings");
  assert.deepEqual(parseDeepLink("#settings/terminal"), { kind: "settings", section: "terminal" }, "no setting, no query");
});

test("the rows the Tips buttons name exist and round-trip (learn-09 step 4)", () => {
  // `GuideTips.tsx` sends "Open key bar settings" to `shortcuts.keyBar` and "Open key bindings" to `shortcuts.terminal`
  // (the group holding `pane.find`, Ctrl F). An id that no row carries would silently drop the reader at the section top.
  for (const [id, section] of [["shortcuts.keyBar", "shortcuts"], ["shortcuts.terminal", "shortcuts"]] as const) {
    assert.equal(settingById(id)?.section, section, `${id} is a row of ${section}`);
    assert.deepEqual(parseDeepLink(settingsLink(section, id)), { kind: "settings", section, setting: id });
  }
});

test("a legacy section id still opens the section it was folded into", () => {
  assert.deepEqual(parseDeepLink("#settings/setup"), { kind: "settings", section: "about" });
  assert.deepEqual(parseDeepLink("#settings/terminal/extra"), null, "only one path segment");
});
