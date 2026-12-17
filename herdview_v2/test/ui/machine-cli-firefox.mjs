// learn-orca-paseo-4 ticket 06 — the agent CLIs on the machine page, over the real bridge with a fake Herdr:
//   1. the local host's page shows claude / codex / pi with the fixture's versions, and the section asked
//      `agent.cli` once for that read (no poll, no per-agent calls);
//   2. claude's newer latest is offered once: "Update available: 2.1.351", the fixed line "Will type: claude update"
//      is readable text in the row (and in the button's title), and the memory pref carries the day;
//   3. "Not now" hides claude's offer for that version only and the pref records the dismissal;
//   4. the Update tap creates a tab and types `claude update` + Enter into the NEW pane only (exactly one
//      tab.create, then exactly one pane.send_input with the new pane's id), never into the selected pane;
//   5. a failed `agent.cli` read draws no rows and no offer (nothing says "Not installed" on a guess), and a
//      malformed `agent.cliLatest` draws no offer even though a previous latest is cached;
//   6. the diagnostics Copy button is a ghost labelled "Copy", writes the report and says "Copied"; a rejected
//      clipboard says "Could not copy — select the text instead";
//   7. 390px: the offer and its command are visible, nothing clips inside the row, no sideways scroll.
// Both shots (1440×900 and 390×844, dark) are taken with the offer visible, before either tap, and go to
// HV_LEARN_SHOTS or ~/.cache/hv-learn/shots/learn4-06.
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
const latestOf = (claude) => ({
  checked: true,
  latest: [
    { agent: "claude", latest: claude, at: Date.now(), lastAttemptAt: Date.now() },
    { agent: "codex", latest: "0.178.0", at: Date.now(), lastAttemptAt: Date.now() },
    { agent: "pi", latest: "1.10.0", at: Date.now(), lastAttemptAt: Date.now() },
  ],
});

const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.cliClaude = "2.1.351";
    tui.cliLatestMalformed = false;
    tui.failCli = false;
    const answer = (method) => {
      if (method === "session.snapshot") return { snapshot: { focused_pane_id: "w1:p1", workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }], tabs: [{ workspace_id: "w1", tab_id: "t1", label: "1", focused: true }], panes: [
        { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "api", focused: true, cwd: "/home/me/api" },
        ...(tui.rpcCalls.some((c) => c.method === "tab.create") ? [{ workspace_id: "w1", tab_id: "t7", pane_id: "w1:p7", label: "claude", cwd: "/home/me/api" }] : []),
      ], layouts: [] } };
      if (method === "agent.list") return { agents: [] };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.cli") {
        if (tui.failCli) throw new Error("herdr away");
        return VERSIONS;
      }
      if (method === "agent.cliLatest") return tui.cliLatestMalformed ? { latest: [] } : latestOf(tui.cliClaude);
      if (method === "tab.create") return { root_pane: { pane_id: "w1:p7" }, tab_id: "t7" };
      if (method === "pane.send_input") return null;
      return null;
    };
    tui.rpcHandler = answer;
  },
});
const tui = app.tui;
const cliRow = (agent) => `${T(M2.cliVersion)}[data-agent="${agent}"]`;
const claudeOffer = () => `${cliRow("claude")} ${T(M2.cliUpdate)}`;
const callsOf = (method) => tui.rpcCalls.filter((call) => call.method === method);

/** Wait on the fixture's live call log (Node state), never on a snapshot serialized into the page. */
const untilCalls = async (predicate, what, ms = 8000) => {
  const deadline = Date.now() + ms;
  while (!predicate(tui.rpcCalls)) {
    if (Date.now() >= deadline) throw new Error(`never observed ${what}`);
    await new Promise((r) => setTimeout(r, 60));
  }
};

const browser = await firefox();
try {
  const openLocal = async (p) => {
    await p.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); });
    await p.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await p.until((sel) => [...document.querySelectorAll(sel)].some((a) => /host%3Aactive/.test(a.getAttribute("href") ?? "")), "the local host's row", 15000, `${T(M2.rowName)} a`);
    await p.eval((sel) => { const a = [...document.querySelectorAll(sel)].find((el) => /host%3Aactive/.test(el.getAttribute("href") ?? "")); a.click(); }, `${T(M2.rowName)} a`);
  };
  const showOffer = async (p) => {
    await p.until((sel) => document.querySelector(sel)?.dataset.state === "ok", "the CLIs read", 15000, T(M2.cli));
    await p.until((sel) => document.querySelectorAll(sel).length === 3, "three rows", 8000, T(M2.cliVersion));
    await p.until((sel) => document.querySelector(sel) !== null, "the claude offer", 8000, claudeOffer());
    await p.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "start" }), T(M2.cli));
    await new Promise((r) => setTimeout(r, 250));
  };
  const visible = (p, sel) => p.eval((s) => {
    const node = document.querySelector(s);
    if (node === null) return false;
    const area = node.getBoundingClientRect();
    return area.width > 0 && area.height > 0;
  }, sel);

  const page = await browser.page(`${app.url}/machines`, { width: 1440, height: 900 }, { firstRun: true });
  await openLocal(page);
  await showOffer(page);

  // 1. the three rows, read once
  assert.match(await text(page, cliRow("claude")), /claude 2\.1\.348/, "claude with its measured version");
  assert.match(await text(page, cliRow("codex")), /codex 0\.178\.0/);
  assert.match(await text(page, cliRow("pi")), /pi — Not installed/, "a missing CLI is said in words, never 0");
  const readCalls = callsOf("agent.cli").length;
  assert.equal(readCalls, 1, `one agent.cli on mount (${readCalls})`);
  assert.equal(callsOf("agent.cliLatest").length, 1, "one registry read, shared by the three rows");

  // 2. claude's offer: the newer version once, the fixed line readable BEFORE the tap, the day remembered
  assert.equal(await count(page, T(M2.cliUpdate)), 1, "one offer: codex and pi are not newer, pi is not installed");
  assert.equal(await page.eval((s) => document.querySelector(s)?.dataset.latest, claudeOffer()), "2.1.351");
  assert.match(await text(page, claudeOffer()), /Update available: 2\.1\.351/);
  assert.match(await text(page, claudeOffer()), /Will type: claude update/, "the exact static line is readable text in the row");
  assert.equal(await visible(page, `${claudeOffer()} ${T(M2.cliUpdateNow)}`), true, "the Update button is visible");
  assert.equal(await visible(page, `${claudeOffer()} ${T(M2.cliUpdateDismiss)}`), true, "the Not now button is visible");
  const title = await page.eval((s) => document.querySelector(s)?.getAttribute("title"), `${claudeOffer()} ${T(M2.cliUpdateNow)}`);
  assert.equal(title, "Will type: claude update", "and the title still names the exact line");
  const memoryRaw = await page.eval(() => localStorage.getItem("herdview.pref.s9.update.local.claude"));
  const memory = JSON.parse(JSON.parse(memoryRaw ?? "null") ?? "null");
  assert.ok(memory && typeof memory.at === "number" && memory.at > 0 && memory.latest === "2.1.351", `the offer's day is remembered: ${memoryRaw}`);
  assert.equal(callsOf("tab.create").length, 0, "no tab before the tap");
  assert.equal(callsOf("pane.send_input").length, 0, "nothing typed before the tap");
  writeFileSync(`${SHOTS}/machine-cli-1440-dark.png`, await page.screenshot());

  // 3. Not now hides that version only; the pref records it
  await click(page, `${claudeOffer()} ${T(M2.cliUpdateDismiss)}`);
  await page.until((sel) => document.querySelector(sel) === null, "claude's offer gone", 5000, claudeOffer());
  const dismissed = JSON.parse(JSON.parse(await page.eval(() => localStorage.getItem("herdview.pref.s9.update.local.claude"))));
  assert.deepEqual(dismissed.dismissed, ["2.1.351"], `the version is dismissed: ${JSON.stringify(dismissed)}`);
  assert.equal(await count(page, T(M2.cliUpdateDismiss)), 0);

  // the same read again (Check again) does not bring it back
  await click(page, T(M2.cliCheck));
  await page.until((sel) => document.querySelector(sel)?.dataset.state === "ok", "read again", 8000, T(M2.cli));
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(await count(page, T(M2.cliUpdate)), 0, "the dismissed version does not offer again");

  // 4. the Update tap: exactly one tab, then exactly one send into the NEW pane with Enter (the offer needs a
  //    fresh day, so the fixture moves on and Check again finds it)
  await page.eval(() => { const raw = JSON.parse(JSON.parse(localStorage.getItem("herdview.pref.s9.update.local.claude"))); raw.at = 0; localStorage.setItem("herdview.pref.s9.update.local.claude", JSON.stringify(JSON.stringify(raw))); });
  tui.cliClaude = "2.1.360";
  await click(page, T(M2.cliCheck));
  await page.until((sel) => document.querySelector(sel) !== null, "the newer offer", 8000, claudeOffer());
  assert.match(await text(page, claudeOffer()), /2\.1\.360/);
  assert.equal(callsOf("tab.create").length, 0, "still no tab before the tap");
  await click(page, `${claudeOffer()} ${T(M2.cliUpdateNow)}`);
  await untilCalls((calls) => calls.some((call) => call.method === "pane.send_input"), "the typed line");
  const creates = callsOf("tab.create");
  const sends = callsOf("pane.send_input");
  assert.equal(creates.length, 1, `exactly one tab.create (${creates.length})`);
  assert.equal(sends.length, 1, `exactly one pane.send_input (${sends.length})`);
  assert.ok(tui.rpcCalls.indexOf(creates[0]) < tui.rpcCalls.indexOf(sends[0]), "the tab is created before the line is typed");
  assert.deepEqual(creates[0]?.params, { workspace_id: "w1", label: "claude" }, "a tab in the current workspace, named for the agent");
  assert.deepEqual(sends[0]?.params, { pane_id: "w1:p7", text: "claude update", keys: ["Enter"] }, "the new pane only, the fixed line, Enter");
  assert.equal(tui.rpcCalls.some((call) => call.method === "pane.send_input" && call.params?.pane_id === "w1:p1"), false, "never the pane that was selected");

  // 5. a failed read draws no rows and no offer; a malformed registry answer draws no cached offer
  tui.failCli = true;
  await click(page, T(M2.cliCheck));
  await page.until((sel) => document.querySelector(sel)?.dataset.state === "failed", "the failed read", 8000, T(M2.cli));
  await page.until((sel) => document.querySelector(sel) !== null, "the read error", 5000, T(M2.cliError));
  assert.match(await text(page, T(M2.cliError)), /Could not read the agent CLIs/, "the failure is said in words");
  assert.equal(await count(page, T(M2.cliVersion)), 0, "no row is drawn, so nothing is called Not installed on a guess");
  assert.equal(await count(page, T(M2.cliUpdate)), 0, "no offer from a failed read");

  tui.failCli = false;
  tui.cliLatestMalformed = true;
  await page.eval(() => { const raw = JSON.parse(JSON.parse(localStorage.getItem("herdview.pref.s9.update.local.claude"))); raw.at = 0; localStorage.setItem("herdview.pref.s9.update.local.claude", JSON.stringify(JSON.stringify(raw))); });
  await click(page, T(M2.cliCheck));
  await page.until((sel) => document.querySelector(sel)?.dataset.state === "ok", "a good read with a bad registry answer", 8000, T(M2.cli));
  await page.until((sel) => document.querySelectorAll(sel).length === 3, "the rows are back", 8000, T(M2.cliVersion));
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(await count(page, T(M2.cliUpdate)), 0, "a malformed registry answer never revives the cached latest");
  tui.cliLatestMalformed = false;

  // 6. diagnostics: the ghost Copy writes the report and says Copied; a rejected clipboard says so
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
  await diag.eval(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("denied")); });
  await click(diag, copy);
  await diag.until(() => document.body.textContent?.includes("Could not copy — select the text instead") === true, "the clipboard refusal", 5000);
  assert.equal(await diag.eval(() => window.__copied.length), 1, "a rejected clipboard wrote nothing");

  // 7. 390px: the offer, its command and both controls are visible; nothing clips inside the row; no sideways scroll
  const phone = await browser.page(`${app.url}/machines`, PHONE, { firstRun: true });
  await openLocal(phone);
  await showOffer(phone);
  assert.match(await text(phone, claudeOffer()), /Will type: claude update/, "the command is readable at 390");
  assert.equal(await visible(phone, `${claudeOffer()} ${T(M2.cliUpdateNow)}`), true, "Update is visible at 390");
  assert.equal(await visible(phone, `${claudeOffer()} ${T(M2.cliUpdateDismiss)}`), true, "Not now is visible at 390");
  const clip = await phone.eval((sel) => {
    const row = document.querySelector(sel);
    const frame = row.getBoundingClientRect();
    const spills = [...row.querySelectorAll("*")]
      .map((node) => ({ node, box: node.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.height > 0)
      .filter(({ box }) => box.right > frame.right + 1 || box.left < frame.left - 1)
      .map(({ node }) => `${node.tagName.toLowerCase()}:${(node.textContent ?? "").trim().slice(0, 24)}`);
    return { fits: row.scrollWidth <= row.clientWidth + 1, spills, width: frame.width, viewport: window.innerWidth };
  }, cliRow("claude"));
  assert.deepEqual(clip.spills, [], `nothing spills out of the row at 390 (${JSON.stringify(clip)})`);
  assert.equal(clip.fits, true, `the row does not scroll sideways (${JSON.stringify(clip)})`);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  assert.equal(callsOf("tab.create").length, 1, "the phone never created a tab (the desktop's one is the only one)");
  assert.equal(callsOf("pane.send_input").length, 1, "the phone never typed (the desktop's one is the only one)");
  writeFileSync(`${SHOTS}/machine-cli-390-dark.png`, await phone.screenshot());

  assert.deepEqual(page.err().filter((e) => !/favicon/.test(e)), [], "no page errors");
  assert.deepEqual(diag.err().filter((e) => !/favicon/.test(e)), [], "no errors on the diagnostics page");
  assert.deepEqual(phone.err().filter((e) => !/favicon/.test(e)), [], "no errors on the phone page");
  console.log(`machine-cli ok — shots ${SHOTS}/machine-cli-{1440,390}-dark.png`);
} finally {
  await browser.close();
  await app.close();
}
