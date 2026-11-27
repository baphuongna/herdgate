#!/usr/bin/env node
// Offline Chrome + disposable Herdr frontend + synthetic SSH target. No real host is contacted.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { Chrome } from "./f3-browser.mjs";
import { fixtureFrontend, fixtureHerdr, scope, until } from "./fixture-runtime.mjs";

assert.ok(process.env.HERDR_TEST_LIVE !== "1" && isAbsolute(process.env.TEST_HERDR_BIN ?? ""));
const run = scope(100_000);
const digest = text => createHash("sha256").update(text).digest("hex");
const row = { id: "a".repeat(32), target: "fixture.example.invalid", session: "named-fixture", label: "Saved fixture", enabled: true };
const catalog = "/api/herdgate/machine-catalog";
const tree = `${catalog}/${digest(row.id)}/tree`;
const target = ".saved-tree-toggle";
let phase = "boot";
const report = { roles: {}, cleanup: false };
try {
  const herdr = await fixtureHerdr(run, { name: "remotetree" });
  // The local server is real; only main process's remote reader CLI is a fixture.
  const bin = join(herdr.root, "bin", "herdr");
  const remote = join(herdr.root, "remote.json");
  writeFileSync(bin, `#!/bin/sh
case "$*" in
  'machine list --json') printf '%s\\n' '${JSON.stringify([row])}' ;;
  '--machine ${row.id} api snapshot') exec /usr/bin/cat '${remote}' ;;
  *) exec '${process.env.TEST_HERDR_BIN}' "$@" ;;
esac\n`, { mode: 0o700 });
  const image = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR ?? new URL("../../frontend/ovis/", import.meta.url).pathname;
  for (const role of ["drive", "watch"]) {
    phase = `${role}:boot`;
    writeFileSync(remote, JSON.stringify({ result: { snapshot: { protocol: 22,
      workspaces: [{ workspace_id: "w1", label: "Remote project", worktree: { is_linked_worktree: true } }],
      tabs: [{ workspace_id: "w1", tab_id: "w1:t1", label: "Remote tab" }],
      panes: [{ workspace_id: "w1", tab_id: "w1:t1", agent: "Fixture agent", agent_status: "working" }],
    } } }), { mode: 0o600 });
    const service = await fixtureFrontend(run, herdr, role, { ovis: image, localLogin: true,
      remoteRead: digest(JSON.stringify([row.id, row.target, row.session])) });
    const profile = join(run.root, `chrome-${role}`);
    mkdirSync(profile, { mode: 0o700 });
    const chrome = new Chrome(run, profile);
    const tab = await chrome.target();
    await chrome.send("Page.navigate", { url: service.origin }, tab);
    phase = `${role}:login`;
    await until(run, () => chrome.eval(tab, () => !!document.querySelector("form input[name=code]")));
    await chrome.eval(tab, (code) => {
      const field = document.querySelector("form input[name=code]");
      field.value = code;
      field.form.requestSubmit();
    }, await service.issueLoginCode());
    if (role === "watch") {
      await chrome.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }, tab);
      await until(run, () => chrome.eval(tab, () => !!document.querySelector("#drawer-toggle")));
      if (!await chrome.eval(tab, () => document.querySelector("#drawer-toggle").getAttribute("aria-expanded") === "true")) {
        assert.ok(await chrome.click(tab, "#drawer-toggle"));
      }
    }
    phase = `${role}:closed`;
    const isOpen = (value) => chrome.eval(tab, (selector, open) => document.querySelector(selector)?.getAttribute("aria-expanded") === String(open), target, value);
    const calls = () => chrome.facts(tab).requests.filter(({ path }) => path === tree).length;
    await until(run, () => isOpen(false));
    assert.equal(calls(), 0);
    phase = `${role}:open`;
    await chrome.eval(tab, (selector) => document.querySelector(selector).scrollIntoView({ block: "nearest" }), target);
    await until(run, () => chrome.eval(tab, (selector) => {
      const button = document.querySelector(selector);
      const { x, y, width, height } = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(x + width / 2, y + Math.min(height / 2, 36)));
    }, target));
    assert.ok(await chrome.click(tab, target));
    await until(run, () => isOpen(true));
    phase = `${role}:grouping`;
    const grouped = await until(run, () => chrome.eval(tab, () => {
      const branch = document.querySelector(".saved-tree-branches");
      const workspace = branch?.querySelector(":scope > ul > li");
      const tab = workspace?.querySelector(":scope > ul > li");
      return !!workspace && !branch.hidden && workspace.firstElementChild.textContent === "Remote project" &&
        workspace.textContent.includes("Worktree") && tab?.firstElementChild.textContent === "Remote tab" &&
        tab.querySelector(":scope > ul > li")?.textContent.includes("Fixture agent") &&
        [...branch.querySelectorAll("button")].every(b => b.textContent === "Refresh");
    }));
    assert.equal(calls(), 1);
    phase = `${role}:refresh`;
    writeFileSync(remote, "invalid fixture");
    await new Promise(resolve => setTimeout(resolve, 2600)); // wait for the documented reader cooldown
    await chrome.eval(tab, () => document.querySelector(".saved-tree-branches .btn").scrollIntoView({ block: "nearest" }));
    assert.ok(await chrome.click(tab, ".saved-tree-branches .btn"));
    const failedCleared = await until(run, () => chrome.eval(tab, () => {
      const branch = document.querySelector(".saved-tree-branches");
      return !branch.querySelector("ul") && branch.querySelector("[role=status]")?.textContent === "Could not read the remote Herdr session" && branch.querySelector("button")?.textContent === "Retry";
    }));
    assert.equal(calls(), 2);
    phase = `${role}:collapse`;
    await chrome.eval(tab, (selector) => document.querySelector(selector).scrollIntoView({ block: "nearest" }), target);
    assert.ok(await chrome.click(tab, target));
    await until(run, () => isOpen(false));
    assert.equal(calls(), 2);
    report.roles[role] = { grouped, failedCleared, requests: calls() };
    await service.stop();
  }
} catch { report.failedAt = phase; }
finally { report.cleanup = await run.close(); }
console.log(JSON.stringify(report));
if (report.failedAt || !report.cleanup) process.exitCode = 1;
