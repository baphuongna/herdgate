/*
 * learn-09: Settings search finds a row (L6). The registry is pure data, the matcher is pure, and every name in the
 * registry is checked against the two dictionaries and against the preferences the Settings sections actually write —
 * a row whose label key does not exist would render a key to the reader, and a row whose pref key no section writes
 * would claim a preference that is not there.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { messageKeys } from "../src/lib/i18n.ts";
import { VI } from "../src/lib/i18n.vi.ts";
import { DENSITY_KEY, STYLE_KEY, THEME_KEY, UI_SCALE_KEY } from "../src/lib/client/back-layers.ts";
import { CHAT_DISPLAY_PREF } from "../src/lib/client/chat-display.ts";
import { WAKE_LOCK_PREF } from "../src/lib/client/input-mode.ts";
import { BINDINGS_PREF } from "../src/lib/client/key-bindings.ts";
import { KEY_BAR_PREF } from "../src/lib/client/keys.ts";
import { FONT_KEYS } from "../src/lib/client/read-options.ts";
import { QUICK_REPLIES_PREF, SEND_SHORTCUT_PREF } from "../src/lib/client/s7-prefs.ts";
import { NOTIFY_KEYS, SETTINGS_KEYS } from "../src/lib/client/settings-data.ts";
import { PUSH_PREF_KEYS } from "../src/lib/client/push-client.ts";
import { matchSettings, SETTING_META, settingById, settingValue } from "../src/lib/client/settings-meta.ts";

const ids = (query: string): string[] => matchSettings(query).map((meta) => meta.id);

test("a query finds the row, not only its section: “font” and “chữ” both name the terminal font size first", () => {
  assert.equal(ids("font")[0], "terminal.fontSize");
  assert.equal(ids("font size")[0], "terminal.fontSize");
  assert.equal(ids("chữ")[0], "terminal.fontSize", "the Vietnamese word finds the same row");
  assert.equal(ids("FONT")[0], "terminal.fontSize", "case is folded");
  assert.equal(ids("chu")[0], "terminal.fontSize", "the folded spelling finds the row its accents name");
});

test("“giao diện” names the General rows, and only them", () => {
  const found = matchSettings("giao diện");
  assert.ok(found.length >= 6, `the General rows: ${found.map((meta) => meta.id).join(", ")}`);
  assert.deepEqual([...new Set(found.map((meta) => meta.section))], ["appearance"]);
  assert.ok(found.some((meta) => meta.id === "appearance.theme"));
});

test("an unknown query names nothing, not the whole page", () => {
  assert.deepEqual(matchSettings("zzzzzz"), []);
  assert.deepEqual(matchSettings("   "), [], "a blank query is not a search");
  assert.deepEqual(matchSettings(""), []);
});

test("every word of the query has to land, in any order", () => {
  assert.ok(ids("size font").includes("terminal.fontSize"));
  assert.ok(!ids("font zzzz").includes("terminal.fontSize"));
});

test("every id is unique and dotted by its section", () => {
  const seen = new Set<string>();
  for (const meta of SETTING_META) {
    assert.ok(!seen.has(meta.id), `duplicate id ${meta.id}`);
    seen.add(meta.id);
    assert.ok(meta.id.startsWith(`${meta.section}.`), `${meta.id} is not named under ${meta.section}`);
  }
});

test("every labelKey exists in English and in Vietnamese", () => {
  const en = new Set<string>(messageKeys("en"));
  const vi = new Set<string>(Object.keys(VI));
  for (const meta of SETTING_META) {
    assert.ok(en.has(meta.labelKey), `${meta.id}: no English text for ${meta.labelKey}`);
    assert.ok(vi.has(meta.labelKey), `${meta.id}: no Vietnamese text for ${meta.labelKey}`);
  }
});

/* The fixture the sections read and write: their own literals, plus the keys the modules they call own. A registry entry
 * whose prefKey is not in here would name a preference no row on the page changes. */
const SETTINGS_FILES = [
  "src/components/settings/AppearanceSection.tsx",
  "src/components/settings/TerminalAlertsSections.tsx",
  "src/components/settings/MachinesKeysRepliesSections.tsx",
  "src/components/settings/DataAboutSections.tsx",
  "src/components/settings/settings-ui.tsx",
  "src/lib/client/read-options.ts",
  "src/lib/client/s7-prefs.ts",
  "src/lib/client/keys.ts",
  "src/lib/client/key-bindings.ts",
  "src/lib/client/input-mode.ts",
  "src/lib/client/chat-display.ts",
];

const REPO = fileURLToPath(new URL("..", import.meta.url));

function prefKeysTheSectionsWrite(): Set<string> {
  const written = new Set<string>([
    ...FONT_KEYS,
    THEME_KEY, DENSITY_KEY, STYLE_KEY, UI_SCALE_KEY, CHAT_DISPLAY_PREF, SEND_SHORTCUT_PREF, QUICK_REPLIES_PREF,
    KEY_BAR_PREF, WAKE_LOCK_PREF, BINDINGS_PREF,
    ...Object.values(SETTINGS_KEYS), ...Object.values(NOTIFY_KEYS), ...Object.values(PUSH_PREF_KEYS),
    "s8.lang",
  ]);
  // The literals a section passes to the store itself: `setPref("s2.cursor", …)`, `prefKey="s2.cursorBlink"`, `usePrefState<…>("chat.display")`.
  const literal = /(?:setPref|clearPref|getPref|usePrefState)(?:<[^>]*>)?\(\s*"([^"]+)"|prefKey="([^"]+)"/g;
  for (const file of SETTINGS_FILES) {
    const source = readFileSync(join(REPO, file), "utf8");
    for (const match of source.matchAll(literal)) {
      const key = match[1] ?? match[2];
      if (key) written.add(key);
    }
  }
  return written;
}

test("every prefKey in the registry is one the Settings sections write", () => {
  const written = prefKeysTheSectionsWrite();
  for (const meta of SETTING_META) {
    assert.ok(written.has(meta.prefKey), `${meta.id}: no Settings section writes ${meta.prefKey}`);
  }
});

test("settingById answers the row, and null for an id no row carries", () => {
  assert.equal(settingById("terminal.fontSize")?.section, "terminal");
  assert.equal(settingById("terminal.nope"), null);
  assert.equal(settingById(""), null);
});

test("a result states the value only when it is cheap, and never a default the reader did not choose", () => {
  const theme = settingById("appearance.theme")!;
  assert.deepEqual(settingValue(theme, "dark"), { kind: "label", labelKey: "theme.dark" });
  assert.equal(settingValue(theme, null), null, "nothing stored yet: no label invented");
  assert.equal(settingValue(theme, "chartreuse"), null, "a value the row does not offer says nothing");

  const font = settingById("terminal.fontSize")!;
  assert.deepEqual(settingValue(font, 13), { kind: "unit", value: 13, unit: "px" });
  assert.equal(settingValue(font, "13"), null, "a string where a number belongs is not a value");
  assert.equal(settingValue(font, null), null);

  const autoReconnect = settingById("machines.autoReconnect")!;
  assert.deepEqual(settingValue(autoReconnect, null), { kind: "switch", on: true }, "a switch states its default");
  assert.deepEqual(settingValue(autoReconnect, false), { kind: "switch", on: false });

  assert.equal(settingValue(settingById("replies.list")!, ["ship it"]), null, "a list is not cheap to state");
  assert.equal(settingValue(settingById("alerts.quietStart")!, "22:00"), null, "a time is not cheap to state");
});
