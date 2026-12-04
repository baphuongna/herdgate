// node test/ui/palette-firefox.mjs /absolute/path/to/herdview-build
// PALETTE_BASELINE=1 captures the same fixture's pre-slice measurements without asserting the new UI.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const baseline = process.env.PALETTE_BASELINE === "1";
const shots = process.env.PALETTE_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const tabs = ["sample-app", "source", "sandbox"].flatMap((space, i) => [1, 2].map((tab) => ({
  workspace_id: `w${i}`, tab_id: `w${i}:t${tab}`, label: String(tab), space,
})));
const panes = Array.from({ length: 11 }, (_, i) => {
  const n = i + 1;
  const { workspace_id, tab_id } = tabs[Math.floor(i / 2)];
  return {
    workspace_id, tab_id, pane_id: `${workspace_id}:p${n}`, name: n === 11 ? "Zulu" : `pane ${n}`,
    cwd: `/home/demo/projects/app-${n}`, focused: n === 1,
    agent: "pi", agent_status: n === 3 || n === 9 ? "blocked" : "idle",
  };
});
const tui = new FakeBackend("tui");
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: {
    focused_pane_id: panes[0].pane_id,
    workspaces: tabs.filter((_, i) => i % 2 === 0).map(({ workspace_id, space }) => ({ workspace_id, label: space })),
    tabs, panes, agents: panes,
  } } : method === "pane.read" ? { text: `Palette fixture: ${params.pane_id}` } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist: resolve(process.argv[2]), vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "act", token: null, loopback: true });
bridge.server.listen(0, "127.0.0.1");
const seedSavedHost = (page) => page.eval(() => {
  const gate = "ws://127.0.0.1:1/v1/device/ws";
  const id = "fake-device";
  const key = `${gate}\u0000${id}`;
  localStorage.setItem(`herdview.cloud.device.v1:${encodeURIComponent(gate)}:${id}`, JSON.stringify({
    gate, id, roomId: "fake-room", name: "Backup", scope: "read", secret: "fake-fixture-only",
  }));
  localStorage.setItem("herdview.pref.s6.cachedHosts", JSON.stringify([JSON.stringify({
    key, gate, deviceId: id, deviceName: "Backup", at: Date.now(), machines: [],
    panes: [{ key: "hc:archived", id: "archived", label: "Archived pane", backend: "hc", workspace: "Archive", tab: "1" }],
  })]));
});
const input = 'dialog[open] input[role="combobox"]';
const options = 'dialog[open] [role="option"]';
const keys = { enter: "\uE007", tab: "\uE004", escape: "\uE00C", up: "\uE013", down: "\uE015", pageUp: "\uE00E", pageDown: "\uE00F", backspace: "\uE003" };
const activeIndex = (page) => page.eval((options, input) => {
  const rows = [...document.querySelectorAll(options)];
  const selected = rows.filter((row) => row.getAttribute("aria-selected") === "true");
  if (selected.length !== 1 || document.querySelector(input).getAttribute("aria-activedescendant") !== selected[0].id) return -1;
  return rows.indexOf(selected[0]);
}, options, input);
const groupsIn = (page) => page.eval(() => [...document.querySelectorAll('dialog[open] [role="group"]')].map((group) => group.getAttribute("aria-label")));
const closed = (page) => page.until(() => !document.querySelector("dialog[open]"), "palette closes");
const typeQuery = async (page, text) => {
  const old = await page.eval((input) => document.querySelector(input).value, input);
  for (const _ of old) await page.key(keys.backspace);
  for (const key of text) await page.key(key);
};
const open = async (page, compact) => {
  if (compact) {
    await page.eval(() => document.querySelector('[aria-label="Herdview menu"]').focus());
    await page.key(keys.enter);
    await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((item) => item.innerText.trim() === "Command palette…"), "header menu opens");
    await page.textClick("Command palette…", '[role="menuitem"]');
  } else {
    await page.eval(() => document.querySelector('[aria-label="Open command palette"]').focus());
    await page.key(keys.enter);
  }
  await page.until(() => !!document.activeElement?.matches('dialog[open] input[role="combobox"]'), "search gets initial focus").catch(async (error) => {
    throw new Error(`${error.message}: ${JSON.stringify(await page.eval(() => ({
      active: document.activeElement?.outerHTML.slice(0, 250), dialog: document.querySelector('dialog[open]')?.getAttribute('aria-label'),
    })))}`);
  });
};
const measure = (page) => page.eval(() => {
  const dialog = document.querySelector("dialog[open]");
  const rows = [...dialog.querySelectorAll('[role="option"]')];
  const groupLabels = [...dialog.querySelectorAll('[role="group"], [role="presentation"] > div[aria-hidden="true"]')];
  const text = dialog.innerText.trim();
  return {
    lines: text.split("\n").filter((line) => line.trim()).length,
    words: (text.match(/[\p{L}\p{N}]+(?:[-’][\p{L}\p{N}]+)*/gu) ?? []).length,
    groups: groupLabels.map((g) => g.getAttribute("aria-label") ?? g.innerText),
    groupPx: groupLabels.map((g) => g.firstElementChild?.classList.contains("hv-palette-group-label") ? getComputedStyle(g.firstElementChild).fontSize : null),
    rowPx: [...new Set(rows.map((r) => (r.querySelector(".hv-palette-row") ?? r).getBoundingClientRect().height))],
    hitPx: [...new Set(rows.map((r) => r.getBoundingClientRect().height))],
    text,
  };
});
let browser;
try {
  await once(bridge.server, "listening");
  browser = await firefox();
  for (const [width, height] of [[1440, 900], [390, 740]]) {
    const compact = width === 390;
    const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width, height });
    await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Palette fixture:"), "seed pane painted");
    await open(page, compact);
    await page.eval(() => Promise.all(document.querySelector('dialog[open] .ui-dlgc__panel').getAnimations().map((animation) => animation.finished)));
    const { text, ...numbers } = await measure(page);
    if (shots) await writeFile(`${shots}/${baseline ? "before" : "after"}-${width}.png`, await page.screenshot());
    console.log(`Firefox ${browser.ver} ${width}×${height}: ${JSON.stringify(numbers)}`);
    if (!baseline) {
      assert.ok(numbers.lines <= 20, "at most 20 opening lines");
      assert.ok(numbers.words <= 60, "at most 60 opening words");
      assert.deepEqual(numbers.groups, ["Needs you", "Panes", "Actions"]);
      assert.deepEqual(numbers.groupPx, ["11px", "11px", "11px"]);
      assert.deepEqual(numbers.rowPx, [compact ? 40 : 26]);
      assert.deepEqual(numbers.hitPx, [compact ? 44 : 26]);
      assert.match(text, /sample-app\s*›\s*1\s*›\s*pane 2/);
      assert.match(text, /Herdr/);
      assert.doesNotMatch(text, /:\d{2,5}\b|wR:|w\d+:|\/home\/|Split with|Current pane/);
      assert.equal(await page.eval((input) => document.querySelector(input).closest("dialog").getAttribute("aria-label"), input), "Command palette");
      assert.equal(await page.eval((input) => document.querySelector(input).closest("dialog").getAttribute("role"), input), "dialog");
      assert.equal(await page.eval(() => document.querySelector('[role="option"][title$="app-2"]')?.title), "/home/demo/projects/app-2");
      if (compact) {
        const hitTargets = await page.eval((input) => [document.querySelector(input), document.querySelector('dialog[open] button[aria-label="Close"]')].map((el) => el.getBoundingClientRect().height), input);
        assert.deepEqual(hitTargets, [44, 44], "search and close also have 44px targets");
      }
      await page.key(keys.tab);
      assert.equal(await page.eval(() => document.activeElement?.getAttribute("aria-label")), "Close", "Tab stays in the dialog");
      await page.key(keys.tab);
      assert.ok(await page.eval((input) => document.activeElement?.matches(input), input), "second Tab cycles back to search");
      assert.equal(await activeIndex(page), 0);
      await page.key(keys.down);
      assert.equal(await activeIndex(page), 1);
      await page.key(keys.up);
      assert.equal(await activeIndex(page), 0);
      await page.key(keys.pageDown);
      assert.ok(await activeIndex(page) > 1, "Page Down skips multiple options");
      await page.key(keys.pageUp);
      assert.equal(await activeIndex(page), 0);
      await page.key(">");
      // Firefox 152: > now also exposes eight Settings destinations alongside Actions and Views.
      assert.deepEqual(await groupsIn(page), ["Actions", "Views", "Settings"], "> shows actions, views and settings");
      // Catalog and host connection are part of the one app, on both desktop and phone.
      assert.equal(await page.eval((options) => document.querySelectorAll(options).length, options), compact ? 18 : 19);
      await page.key(keys.backspace);
      assert.deepEqual(await groupsIn(page), numbers.groups);
      await page.key("#");
      assert.deepEqual(await groupsIn(page), ["Needs you", "Panes"]);
      assert.equal(await page.eval((options) => document.querySelectorAll(options).length, options), 11);
      // Fuzzy word runs (S2c): "go" surfaces the Views group, "sap" floats a sample-app row,
      // "p2" floats pane 2 — the top option row is the ranked first hit.
      const topRow = async () => page.eval((options) => document.querySelector(options)?.innerText ?? "", options);
      for (const _ of ["#"]) await page.key(keys.backspace);
      await typeQuery(page, "go");
      assert.ok((await groupsIn(page)).includes("Views"), "typing 'go' surfaces the Views group");
      await typeQuery(page, "sap");
      assert.match(await topRow(), /sample-app/, "fuzzy 'sap' puts a sample-app row on top");
      await typeQuery(page, "p2");
      assert.match(await topRow(), /pane 2/, "fuzzy 'p2' puts pane 2 on top");
      await typeQuery(page, "");
      await page.key(keys.escape);
      await closed(page);
      assert.equal(await page.eval(() => document.activeElement?.getAttribute("aria-label")), compact ? "Herdview menu" : "Open command palette");

      await open(page, compact);
      assert.equal(await page.eval((input) => document.querySelector(input).value, input), "");
      await page.textClick("Show all panes (11)…", options);
      assert.equal(await page.eval(() => document.querySelectorAll('dialog[open] [role="option"][title]').length), 11);
      await page.key(keys.escape);
      await closed(page);
      await page.until(() => document.activeElement?.getAttribute("aria-label") === (innerWidth < 768 ? "Herdview menu" : "Open command palette"), "opener restored after expansion");
      await open(page, compact);
      for (const key of ["#", "z", keys.enter]) await page.key(key);
      await closed(page);
      await page.until(() => [...document.querySelectorAll(".xterm-rows")].some((r) => r.textContent.includes("Palette fixture: w2:p11")), "three keys select the previously hidden pane");
      if (compact) {
        await page.eval(() => document.querySelector('[aria-label^="Switch pane"]').focus());
        await page.click('[aria-label^="Switch pane"]');
        await page.until(() => document.activeElement?.matches('dialog[aria-label="Switch pane"] input'), "compact picker focuses search");
        assert.deepEqual(await groupsIn(page), ["Needs you", "Panes"]);
        await page.key(keys.escape);
        await closed(page);
        assert.match(await page.eval(() => document.activeElement?.getAttribute("aria-label")), /^Switch pane/);
      } else {
        // S2c: "Side by side…" picks its pane through the same Picker engine (blueprint §8.6),
        // stacked over the palette — one combobox + listbox, no second menu engine.
        const chooser = 'dialog[data-testid="split-chooser"]';
        const choose = async () => {
          await open(page, false);
          for (const key of [">", "s", "i", "d", "e"]) await page.key(key);
          assert.equal(await page.eval((options) => document.querySelectorAll(options).length, options), 1);
          await page.key(keys.enter);
          await page.until(() => document.activeElement?.matches('dialog[data-testid="split-chooser"] input[role="combobox"]'), "split chooser is a picker that focuses its search");
        };
        await choose();
        assert.equal(await page.eval((chooser) => document.querySelectorAll(`${chooser} [role="option"]`).length, chooser), 10, "the chooser lists every pane except the current one");
        assert.equal(await page.eval(() => document.querySelectorAll('dialog[open] [role="menuitem"]').length), 0, "no separate menu engine for choosing a pane");
        await page.key(keys.escape);
        await page.until(() => document.activeElement?.matches('dialog[open] input[role="combobox"]'), "Escape from split chooser returns to search");
        await page.key(keys.enter);
        await page.until(() => document.activeElement?.matches('dialog[data-testid="split-chooser"] input[role="combobox"]'), "split chooser reopens");
        await page.key(keys.enter);
        await closed(page);
        await page.until(() => !!document.querySelector('[aria-label="Resize split terminals"]'), "side-by-side view opens");
        await choose();
        assert.equal(await page.eval((chooser) => document.querySelector(`${chooser} [role="option"][aria-selected="true"]`)?.textContent.trim(), chooser), "Show one pane");
        await page.key(keys.enter);
        await closed(page);
        await page.until(() => !document.querySelector('[aria-label="Resize split terminals"]'), "side-by-side view closes");
      }
      await seedSavedHost(page);
      // The fleet learns a saved device from this tab's pairing and Forget paths, or from another
      // tab's storage event; a raw localStorage write is the latter, so say it the way a browser would.
      await page.eval(() => { for (const key of Object.keys(localStorage)) window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage })); });
      await page.until(() => [...document.querySelectorAll('[data-testid="x4-explorer"] .hv-x4-node')].some((node) => node.innerText.includes("Backup")), "the saved host joined the fleet");
      await open(page, compact);
      assert.deepEqual(await groupsIn(page), numbers.groups, "the saved inventory doesn't change the opening preview");
      await typeQuery(page, "local");
      assert.ok((await groupsIn(page)).includes("Hosts"), "unprefixed search includes the connected host");
      await typeQuery(page, "backup");
      // Firefox 152: the Settings group also matches "backup".
      assert.deepEqual(await groupsIn(page), ["Settings", "Hosts", "Last reported"]);
      assert.match((await measure(page)).text, /Archived pane Open host/);
      assert.doesNotMatch((await measure(page)).text, /127\.0\.0\.1|:\d{2,5}\b/);
      await typeQuery(page, "#arc");
      assert.deepEqual(await groupsIn(page), ["Last reported"], "pane prefix also finds cached panes, not hosts");
      await page.key(keys.escape);
      await closed(page);
      await page.eval(() => {
        for (const key of Object.keys(localStorage)) if (key.includes("fake-device") || key === "herdview.pref.s6.cachedHosts") localStorage.removeItem(key);
      });
      assert.equal(tui.rpcCalls.filter(({ method }) => method === "pane.split").length, 0, "side by side is local, not a Herdr split");
      // Đợt 5: the seeded device's Gate (ws://127.0.0.1:1) is unreachable by design; the fleet opens
      // every saved host by itself, so Firefox reports that refused socket. Nothing else may be logged.
      assert.deepEqual(page.err().filter((text) => !/ws:\/\/127\.0\.0\.1:1\/v1\/device\/ws/.test(text)), []);
    }
    await page.close();
  }
} finally {
  await browser?.close();
  bridge.close();
}
