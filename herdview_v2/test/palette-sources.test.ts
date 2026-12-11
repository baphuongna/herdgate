// Ticket 11: 08 and 09 hand over plain data; the shell turns it into palette actions with i18n keys and unique ids.
import assert from "node:assert/strict";
import { test } from "node:test";
import { agentsPaletteActions } from "../src/components/agents/paletteActions.ts";
import { agentsToPalette, registerScreenPaletteActions, settingsToPalette } from "../src/components/shell/palette-sources.ts";
import { clearPaletteSources, listPaletteActions } from "../src/lib/client/palette-registry.ts";

const settings = [
  { id: "settings.appearance", label: "nav.settings" as const, run: () => {} },
  { id: "settings.about", label: "nav.settings" as const, run: () => {} },
];

test("agents actions keep their ids and go to their href", () => {
  const went: string[] = [];
  const actions = agentsToPalette(agentsPaletteActions, (href) => went.push(href));
  assert.deepEqual(actions.map((a) => a.id), agentsPaletteActions.map((a) => a.id));
  assert.ok(actions.every((a) => a.group === "agents"));
  actions[1]!.run();
  assert.deepEqual(went, [agentsPaletteActions[1]!.href]);
});

test("settings actions run their own opener and sit in the settings group", () => {
  let ran = 0;
  const [first] = settingsToPalette([{ ...settings[0]!, run: () => { ran += 1; } }]);
  assert.equal(first!.group, "settings");
  first!.run();
  assert.equal(ran, 1);
});

test("registering lists both sources with unique ids, and the returned function removes them", () => {
  clearPaletteSources();
  const off = registerScreenPaletteActions(() => {}, settings);
  const ids = listPaletteActions().map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes("agents.open") && ids.includes("settings.about"));
  off();
  assert.equal(listPaletteActions().length, 0);
});
