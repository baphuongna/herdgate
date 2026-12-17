// learn-orca-paseo-4 ticket 06 — the agent CLIs on the machine page, over the real bridge with a fake Herdr:
//   1. the local host's page shows claude / codex / pi with the fixture's versions, and the section asked
//      `agent.cli` once for that read (no poll, no per-agent calls);
//   2. claude's newer latest is offered once: "Update available: 2.1.351", its Update button's title names the
//      exact fixed line, and the memory pref carries the day;
//   3. "Not now" hides claude's offer for that version only and the pref records the dismissal;
//   4. the Update tap creates a tab and types `claude update` + Enter into the NEW pane only (tab.create then
//      pane.send_input with the new pane's id), never into the pane that was selected;
//   5. the diagnostics Copy button is a ghost labelled "Copy" with testid diagnosticsCopy, writes the report to
//      the clipboard and says "Copied";
//   6. 390px: no sideways scroll.
// Shots (1440×900 and 390×844, dark) go to HV_LEARN_SHOTS or ~/.cache/hv-learn/shots/learn4-06.
import { mkdirSync, writeFileSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { PHONE, click, count, text } from "./machines-harness.mjs";
import { startApp } from "../helpers.ts";
import { TESTID } from "../../scripts/testids.ts";
import assert from "node:assert/strict";

const SHOTS = process.env.HV_LEARN_SHOTS ?? `${process.env.HOME ?? ""}/.cache/hv-learn/shots/learn4-06`;
mkdirSync(SHOTS, { recursive: true });
const M2 = TESTID.machines;
const S = TESTID.settings;
const T = (key) => `[data-testid="${key}"]`;

const VERSIONS = {
  readAt: Date.now(),
  versions: [
    { agent: "claude", installed: "2.1.348", missing: false },
    { agent: "codex", installed: "0.178.0", missing: false },
    { agent: "pi", installed: null, missing: true },
  ],
};
const LATEST = {
  checked: true,
  latest: [
    { agent: "claude", latest: "2.1.351", at: Date.now(), lastAttemptAt: Date.now() },
    { agent: "codex", latest: "0.178.0", at: Date.now(), lastAttemptAt: Date.now() },
    { agent: "pi", latest: "1.10.0", at: Date.now(), lastAttemptAt: Date.now() },
  ],
};

const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    const answer = (method) => {
      if (method === "session.snapshot") return { snapshot: { focused_pane_id: "w1:p1", workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }], tabs: [{ workspace_id: "w1", tab_id: "t1", label: "1", focused: true }], panes: [
        { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "api", focused: true, cwd: "/home/me/api" },
      ], layouts: [] } };
      if (method === "agent.list") return { agents: [] };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.cli") return VERSIONS;
      if (method === "agent.cliLatest") return LATEST;
      if (method === "tab.create") return { root_pane: { pane_id: "w1:p7" }, tab_id: "t7" };
      if (method === "pane.send_input") return null;
      return null;
    };
    tui.rpcHandler = answer;
  },
});
const tui = app.tui;
const cliRow = (agent) => `${T(M2.cliVersion)}[data-agent="${agent}"]`;

const browser = await firefox();
try {
  const openLocal = async (p) => {
    await p.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); });
    await p.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await p.until((sel) => [...document.querySelectorAll(sel)].some((a) => /host%3Aactive/.test(a.getAttribute("href") ?? "")), "the local host's row", 15000, `${T(M2.rowName)} a`);
    await p.eval((sel) => { const a = [...document.querySelectorAll(sel)].find((el) => /host%3Aactive/.test(el.getAttribute("href") ?? "")); a.click(); }, `${T(M2.rowName)} a`);
  };
  const page = await browser.page(`${app.url}/machines`, { width: 1440, height: 900 }, { firstRun: true });
  await openLocal(page);

  // 1. the three rows, read once
  await page.until((sel) => document.querySelector(sel)?.dataset.state === "ok", "the CLIs read", 15000, T(M2.cli));
  await page.until((sel) => document.querySelectorAll(sel).length === 3, "three rows", 8000, T(M2.cliVersion));
  assert.match(await text(page, cliRow("claude")), /claude 2\.1\.348/, "claude with its measured version");
  assert.match(await text(page, cliRow("codex")), /codex 0\.178\.0/);
  assert.match(await text(page, cliRow("pi")), /pi — Not installed/, "a missing CLI is said in words, never 0");
  const readCalls = tui.rpcCalls.filter((c) => c.method === "agent.cli").length;
  assert.equal(readCalls, 1, `one agent.cli on mount (${readCalls})`);
  assert.equal(tui.rpcCalls.filter((c) => c.method === "agent.cliLatest").length, 1, "one registry read, shared by the three rows");

  // 2. claude's offer: the newer version, once; its Update title names the exact line
  await page.until((sel) => document.querySelector(sel) !== null, "the claude offer", 8000, `${cliRow("claude")} ${T(M2.cliUpdate)}`);
  assert.equal(await count(page, T(M2.cliUpdate)), 1, "one offer: codex and pi are not newer, pi is not installed");
  assert.equal(await page.eval((s) => document.querySelector(s)?.dataset.latest, `${cliRow("claude")} ${T(M2.cliUpdate)}`), "2.1.351");
  assert.match(await text(page, `${cliRow("claude")} ${T(M2.cliUpdate)}`), /Update available: 2\.1\.351/);
  const title = await page.eval((s) => document.querySelector(s)?.getAttribute("title"), `${cliRow("claude")} ${T(M2.cliUpdateNow)}`);
  assert.equal(title, "Will type: claude update", "the exact static line is shown before the tap");
  const memoryRaw = await page.eval(() => localStorage.getItem("herdview.pref.s9.update.local.claude"));
  const memory = JSON.parse(JSON.parse(memoryRaw ?? "null") ?? "null");
  assert.ok(memory && typeof memory.at === "number" && memory.at > 0 && memory.latest === "2.1.351", `the offer's day is remembered: ${memoryRaw}`);

  // 3. Not now hides that version only; the pref records it
  await click(page, `${cliRow("claude")} ${T(M2.cliUpdateDismiss)}`);
  await page.until((sel) => document.querySelector(sel) === null, "claude's offer gone", 5000, `${cliRow("claude")} ${T(M2.cliUpdate)}`);
  const dismissed = JSON.parse(JSON.parse(await page.eval(() => localStorage.getItem("herdview.pref.s9.update.local.claude"))));
  assert.deepEqual(dismissed.dismissed, ["2.1.351"], `the version is dismissed: ${JSON.stringify(dismissed)}`);
  assert.equal(await count(page, T(M2.cliUpdateDismiss)), 0);

  // the same read again (Check again) does not bring it back
  await click(page, T(M2.cliCheck));
  await page.until((sel) => document.querySelector(sel)?.dataset.state === "ok", "read again", 8000, T(M2.cli));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await count(page, T(M2.cliUpdate)), 0, "the dismissed version does not offer again");

  // 4. the Update tap: a tab, then the line into the NEW pane with Enter (the offer needs a fresh version, so
  //    the fixture moves on and Check again finds it)
  await page.eval(() => { const raw = JSON.parse(JSON.parse(localStorage.getItem("herdview.pref.s9.update.local.claude"))); raw.at = 0; localStorage.setItem("herdview.pref.s9.update.local.claude", JSON.stringify(JSON.stringify(raw))); });
  tui.rpcHandler = (method) => {
    if (method === "agent.cli") return VERSIONS;
    if (method === "agent.cliLatest") return { checked: true, latest: LATEST.latest.map((row) => (row.agent === "claude" ? { ...row, latest: "2.1.360" } : row)) };
    if (method === "session.snapshot") return { snapshot: { focused_pane_id: "w1:p1", workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }], tabs: [{ workspace_id: "w1", tab_id: "t1", label: "1", focused: true }], panes: [
      { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "api", focused: true, cwd: "/home/me/api" },
      ...(tui.rpcCalls.some((c) => c.method === "tab.create") ? [{ workspace_id: "w1", tab_id: "t7", pane_id: "w1:p7", label: "claude", cwd: "/home/me/api" }] : []),
    ], layouts: [] } };
    if (method === "tab.create") return { root_pane: { pane_id: "w1:p7" }, tab_id: "t7" };
    if (method === "pane.send_input") return null;
    if (method === "agent.list") return { agents: [] };
    return null;
  };
  await click(page, T(M2.cliCheck));
  await page.until((sel) => document.querySelector(sel) !== null, "the newer offer", 8000, `${cliRow("claude")} ${T(M2.cliUpdate)}`);
  assert.match(await text(page, `${cliRow("claude")} ${T(M2.cliUpdate)}`), /2\.1\.360/);
  await click(page, `${cliRow("claude")} ${T(M2.cliUpdateNow)}`);
  await page.until((calls) => calls.some((c) => c.method === "pane.send_input"), "the typed line", 8000, tui.rpcCalls);
  const create = tui.rpcCalls.filter((c) => c.method === "tab.create").at(-1);
  assert.deepEqual(create?.params, { workspace_id: "w1", label: "claude" }, "a tab in the current workspace, named for the agent");
  const sent = tui.rpcCalls.filter((c) => c.method === "pane.send_input").at(-1);
  assert.deepEqual(sent?.params, { pane_id: "w1:p7", text: "claude update", keys: ["Enter"] }, "the new pane only, the fixed line, Enter");
  assert.equal(tui.rpcCalls.some((c) => c.method === "pane.send_input" && c.params?.pane_id === "w1:p1"), false, "never the pane that was selected");
  await page.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "start" }), T(M2.cli));
  await new Promise((r) => setTimeout(r, 300));
  writeFileSync(`${SHOTS}/machine-cli-1440-dark.png`, await page.screenshot());

  // 5. diagnostics: the ghost Copy writes the report and says Copied
  const diag = await browser.page(`${app.url}/settings#settings/about`, { width: 1440, height: 900 }, { firstRun: true });
  await diag.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); window.__copied = []; navigator.clipboard.writeText = (t) => { window.__copied.push(t); return Promise.resolve(); }; });
  await diag.until((sel) => document.querySelector(sel) !== null, "the diagnostics opener", 10000, T(S.diagnosticsOpen));
  await click(diag, T(S.diagnosticsOpen));
  await diag.until((sel) => document.querySelector(sel) !== null, "the diagnostics dialog", 8000, T(S.diagnostics));
  const copy = `${T(S.diagnosticsCopy)}`;
  assert.equal(await text(diag, copy), "Copy", "the button says Copy");
  assert.equal(await diag.eval((s) => document.querySelector(s)?.getAttribute("data-variant"), copy), "ghost", "the kit Button, ghost");
  await click(diag, copy);
  await diag.until(() => window.__copied.length === 1, "the report copied", 5000);
  const report = await diag.eval(() => window.__copied[0]);
  assert.match(report ?? "", /Herdview|hv|version/i, "the same report the dialog shows");
  await diag.until(() => document.body.textContent?.includes("Copied") === true, "the toast", 5000);

  // 6. 390px: the rows fit, no sideways scroll
  const phone = await browser.page(`${app.url}/machines`, PHONE, { firstRun: true });
  await openLocal(phone);
  await phone.until((section, rows) => document.querySelector(section)?.dataset.state === "ok" && document.querySelectorAll(rows).length === 3, "phone rows", 15000, T(M2.cli), T(M2.cliVersion));
  assert.match(await text(phone, cliRow("claude")), /claude 2\.1\.348/);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  await phone.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "start" }), T(M2.cli));
  await new Promise((r) => setTimeout(r, 300));
  writeFileSync(`${SHOTS}/machine-cli-390-dark.png`, await phone.screenshot());
  assert.deepEqual(page.err().filter((e) => !/favicon/.test(e)), [], "no page errors");
  assert.deepEqual(diag.err().filter((e) => !/favicon/.test(e)), [], "no errors on the diagnostics page");
  console.log(`machine-cli ok — shots ${SHOTS}/machine-cli-{1440,390}-dark.png`);
} finally {
  await browser.close();
  await app.close();
}
