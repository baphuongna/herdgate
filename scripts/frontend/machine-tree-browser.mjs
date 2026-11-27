#!/usr/bin/env node
// A real Chrome and Herdr. All machines, workspace data, profiles and processes are private fixtures.
import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { Chrome } from "./f3-browser.mjs";
import { fixtureFrontend, fixtureHerdr, scope, until } from "./fixture-runtime.mjs";

if (process.env.HERDR_TEST_LIVE === "1" || !isAbsolute(process.env.TEST_HERDR_BIN ?? "")) throw new Error("Use an absolute TEST_HERDR_BIN on a disposable fixture");
const run = scope(110_000);
const report = { roles: {}, cleanup: false };
const rows = [
  { id: "a".repeat(32), label: "Enabled fixture", enabled: true, target: "fixture@enabled.example.invalid", session: "private-fixture" },
  { id: "b".repeat(32), label: "Disabled fixture", enabled: false, target: "disabled.example.invalid", session: "default" },
];
const inspect = (drive) => {
  const tree = document.querySelector("#workspace-drawer ul.machine-tree");
  const local = tree?.querySelector(":scope > li .machine-group");
  const rail = local?.querySelector(".machine-branches");
  const rows = Array.from(tree?.querySelectorAll(":scope > .machine-tree-saved") ?? []);
  const title = local?.querySelector(".machine-title");
  const create = local?.querySelector(".machine-new");
  return {
    title: document.getElementById(tree?.getAttribute("aria-labelledby") ?? "")?.textContent === "Machines",
    workspace: !!rail?.querySelector(".workspace-list [data-workspace]"),
    agent: !!rail?.querySelector("[data-workspace] .workspace-agents .workspace-agent"),
    rail: !!rail && Number.parseFloat(getComputedStyle(rail).borderInlineStartWidth) > 0,
    expanded: title?.getAttribute("aria-expanded") === "true",
    createMatchesRole: create?.disabled === !drive,
    saved: rows.length === 2 && rows[0].textContent?.includes("Enabled fixture") && rows[0].textContent?.includes("Not connected to web") && rows[1].textContent?.includes("Disabled fixture") && rows[1].textContent?.includes("Disabled in Herdr"),
    nonInteractive: rows.length === 2 && rows.every(row => !row.querySelector("button, a, [tabindex]")),
    visible: !!tree && tree.getBoundingClientRect().width > 0,
  };
};

let phase = "fixture";
try {
  const herdr = await fixtureHerdr(run, { name: "machinetree" });
  const { root_pane: pane } = herdr.write(["workspace", "create", "--cwd", herdr.root, "--label", "Tree fixture", "--no-focus"]);
  herdr.write(["pane", "report-agent", pane.pane_id, "--source", "fixture", "--agent", "pi", "--state", "working"]);
  const bin = join(herdr.root, "bin", "herdr");
  symlinkSync(process.env.TEST_HERDR_BIN, bin);
  const client = join(herdr.env.XDG_STATE_HOME, "herdr/client");
  mkdirSync(client, { recursive: true, mode: 0o700 });
  const catalog = join(client, "endpoints.json");
  writeFileSync(catalog, JSON.stringify({ version: 1, ssh: rows }), { mode: 0o600 });
  const image = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR ?? new URL("../../frontend/ovis/", import.meta.url).pathname;
  for (const role of ["drive", "watch"]) {
    phase = `${role}:boot`;
    const frontend = await fixtureFrontend(run, herdr, role, { ovis: image });
    const profile = join(run.root, `chrome-${role}`);
    mkdirSync(profile, { mode: 0o700 });
    const chrome = new Chrome(run, profile);
    const tab = await chrome.target();
    await chrome.send("Page.addScriptToEvaluateOnNewDocument", { source: 'if (location.protocol === "http:") localStorage.setItem("ovis:sidebar-filter-shown", "true");' }, tab);
    await chrome.send("Page.navigate", { url: frontend.origin }, tab);
    const observe = async () => { const facts = await chrome.eval(tab, inspect, role === "drive"); return Object.values(facts).every(Boolean) && facts; };
    phase = `${role}:desktop`;
    const desktop = await until(run, observe, 18000);
    phase = `${role}:fold`;
    const title = "#workspace-drawer .machine-tree .machine-title";
    const expanded = (open) => chrome.eval(tab, (selector, open) => document.querySelector(selector)?.getAttribute("aria-expanded") === String(open), title, open);
    assert.ok(await chrome.click(tab, title));
    const folded = await until(run, async () => await expanded(false) && await chrome.eval(tab, () => !document.querySelector("#workspace-drawer .machine-branches")));
    assert.ok(await chrome.click(tab, title));
    await until(run, observe);
    phase = `${role}:filter`;
    await chrome.eval(tab, () => document.querySelector("#workspace-drawer .sidebar-filter-input").focus());
    await chrome.send("Input.insertText", { text: "Disabled fixture" }, tab);
    const filtered = await until(run, () => chrome.eval(tab, () => {
      const saved = document.querySelectorAll("#workspace-drawer .machine-tree-saved");
      return saved.length === 1 && saved[0].textContent.includes("Disabled fixture");
    }));
    await chrome.eval(tab, () => document.querySelector("#workspace-drawer .sidebar-filter-clear").click());
    await until(run, observe);
    phase = `${role}:narrow`;
    await chrome.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }, tab);
    await until(run, () => chrome.eval(tab, () => innerWidth === 390));
    const shown = () => chrome.eval(tab, () => document.querySelector("#drawer-toggle")?.getAttribute("aria-expanded") === "true");
    if (!await shown()) assert.ok(await chrome.click(tab, "#drawer-toggle"));
    await until(run, shown);
    const narrow = await until(run, observe);
    const savedRouteCalls = chrome.facts(tab).requests.filter(({ path }) => /^\/api\/machines\/(?!events(?:[/?]|$)|local(?:[/?]|$))/.test(path)).length;
    assert.equal(savedRouteCalls, 0);
    report.roles[role] = { desktop, narrow, folded, filtered, savedRouteCalls };
    if (role === "watch") {
      phase = "watch:unavailable";
      writeFileSync(catalog, "not JSON");
      report.unavailableClearsRows = await until(run, () => chrome.eval(tab, () =>
        document.querySelector("#workspace-drawer .machine-list")?.textContent.includes("Saved machines unavailable") && !document.querySelector("#workspace-drawer .machine-tree-saved")), 22000);
    }
    await frontend.stop();
  }
} catch { report.failedAt = phase; }
finally { report.cleanup = await run.close(); }
console.log(JSON.stringify(report));
if (report.failedAt || !report.cleanup || !report.unavailableClearsRows || Object.keys(report.roles).length !== 2) process.exitCode = 1;
