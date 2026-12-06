// node test/ui/evidence-firefox.mjs <isolated build>
// O7-4a (02-design-evidence.md §3.1, §3.3, §7): the Subagents detail shows the evidence of ONE request.
// Fixture: one worker, three requests — R3 (current) verified, R2 partial with a skipped suite and its
// reason, R1 with no verification whose report answers 300 ms LATE. Checked on desktop (1440×900) and
// on the phone preset (390×740, coarse): the panel of R3 reads "Verified at <sha>"; picking R2 leaves
// no word of R3 and names the skipped suite and its reason; picking R1 then at once R3, the late R1
// report never shows; every control is ≥ 44×44 on the phone; nothing scrolls sideways; text contrast
// ≥ 4.5:1 in both themes; no page error; nothing is written to any backend.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const shots = process.env.HV_EVIDENCE_SHOTS;

const W = "3f2a91c1-1111-4111-8111-111111111111";
const R0 = "99999999-0000-4000-8000-000000000000";   // a report the plugin cannot read (gone file): an error, never a fallback
const R1 = "aaaaaaaa-0000-4000-8000-000000000001";
const R2 = "bbbbbbbb-0000-4000-8000-000000000002";
const R3 = "cccccccc-0000-4000-8000-000000000003";
const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const MOVED = "131dccad4d1e0b6d0e5f4a3b2c1d0e9f8a7b6c5d";
const HASH_R3 = `sha256:${"3".repeat(64)}`;
const HASH_R2 = `sha256:${"2".repeat(64)}`;
const HASH_OTHER = `sha256:${"9".repeat(64)}`;   // worker.evidence's hash: not this request's — must not paint green
const T0 = Date.parse("2026-12-06T03:00:00.000Z");
const at = (s) => new Date(T0 + s * 1000).toISOString();
const summary = (pass, skipped) => ({ pass, fail: 0, timeout: 0, refused: 0, skipped, total: pass + skipped });
const suite = (name, extra = {}) => ({ name, build: "web", status: "pass", exit: 0, durationMs: 1200, skipKind: null, reason: null, ...extra });

/** The proof as the adapter sends it (already filtered, flat): `readSubagentReport` reads this shape. */
const proof = (requestId, status, reportHash, extra = {}) => ({
  v: 1, request: { workflowId: "wf1", workerId: W, requestId }, source: "attach", reportHash, headSha: status === "verified" ? HEAD : MOVED, headMatch: status === "verified",
  exit: status === "failed" ? 1 : 0, summary: summary(2, status === "partial" ? 2 : 0), findings: [], dirty: false, at: null, dryRun: false,
  ranAt: at(300), finishedAt: at(320), runner: { node: "v22", platform: "linux" }, suitesTruncated: false, boundAt: at(330), status, ...extra,
});
const usage = (turns, extra = {}) => ({
  v: 1, complete: true, model: "zai/glm-5.4", thinking: "high", turns, turnsWithoutUsage: 0, inputTokens: 10 * turns, outputTokens: 5 * turns, cacheReadTokens: 100, cacheWriteTokens: 20,
  reasoningTokens: 3, totalTokens: 135 * turns, cost: { total: 0.0123 * turns, basis: "pi-price-table", fromProvider: false }, contextUsed: 135 * turns, contextLimit: 1000000,
  toolCalls: turns, toolErrors: 0, compactions: 0, startedAt: at(100), endedAt: at(200), observedAt: at(330), ...extra,
});

const worker = {
  // The flat shape the adapter sends (what the device reader reads): no `parent{}` of the plugin, `parentPaneId` instead.
  id: W, workflowId: "wf1", mode: "advisor", role: "advisor", name: "hg-advisor-3f2a91c1", status: "idle", paneId: "same", tabId: "t", workspaceId: "w",
  parentPaneId: "start", parentTabId: "t", createdAt: T0, model: "zai/glm-5.4", thinking: "high", modelSource: "session", profileModel: null,
  branch: "main", worktree: null, hold: null, keep: false, attention: null, error: null, errorStage: null, stale: false,
  // Worker-level "latest evidence": another hash and another head — the panel must not paint from it.
  evidence: { head: MOVED, reportHash: HASH_OTHER, exit: 0 },
  request: { id: R3, phase: "settled", startedAt: T0 + 200_000, outcome: "reply", errorClass: null, resetAt: null, model: "zai/glm-5.4", delivery: "accepted", waiting: null,
    retirement: null, retiredBy: null, autoRetireAt: null, autoRetireHeld: null, retry: null, verdict: null, tree: { branch: "main", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: false },
    verification: { status: "verified", source: "attach", headSha: HEAD, headMatch: true, reportHash: HASH_R3, exit: 0, summary: summary(2, 0), findings: [] } },
};
const history = { events: [
  { at: T0, kind: "spawn", mode: "advisor", role: "advisor", profile: null },
  { at: T0 + 500, kind: "request", requestId: R0, current: false, endedAt: T0 + 900, phase: "settled", outcome: "reply" },
  { at: T0 + 1000, kind: "request", requestId: R1, current: false, endedAt: T0 + 90_000, phase: "settled", outcome: "reply" },
  { at: T0 + 100_000, kind: "request", requestId: R2, current: false, endedAt: T0 + 190_000, phase: "settled", outcome: "reply" },
  { at: T0 + 200_000, kind: "request", requestId: R3, current: true, endedAt: T0 + 290_000, phase: "settled", outcome: "reply" },
], handoffs: [] };
const reports = {
  [R3]: { requestId: R3, phase: "settled", outcome: "reply", reply: "R3 REPLY TEXT: the panel is wired.", truncated: false, errorClass: null, progress: null, verdict: null,
    verification: proof(R3, "verified", HASH_R3, { suites: [suite("roster"), suite("fleet")] }), tree: { branch: "main", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: false }, usage: usage(2) },
  [R2]: { requestId: R2, phase: "settled", outcome: "reply", reply: "R2 REPLY TEXT: partial run.", truncated: true, errorClass: null, progress: null, verdict: null,
    verification: proof(R2, "partial", HASH_R2, { headMatch: true, suites: [suite("roster"), suite("fleet"), suite("terminal-real", { status: "skipped", exit: null, durationMs: null, skipKind: "real_fixture", reason: null }), suite("s6-rpc-count", { status: "skipped", exit: null, durationMs: null, skipKind: "selected", reason: "not selected (--only)" })] }),
    tree: { branch: "handoff/r2", headAtStart: MOVED, headAtEnd: MOVED, dirtyAtEnd: false }, usage: usage(1, { model: "zai/glm-5.3", thinking: "low" }) },
  [R1]: { requestId: R1, phase: "settled", outcome: "reply", reply: "R1 REPLY TEXT: never under another request's name.", truncated: false, errorClass: null, progress: null, verdict: null, verification: null, tree: null, usage: null },
};

const panes = [{ pane_id: "start", label: "Start pane" }, { pane_id: "same", label: "TUI target", agent_status: "idle" }].map((pane) => ({ ...pane, workspace_id: "w", tab_id: "t" }));

function fakeHc() {
  const hc = new FakeBackend("hc");
  const rpc = hc.rpc.bind(hc);
  hc.rpc = (method, params, scope) => {
    hc.rpcResult = method === "terminal.list" ? { machines: [{ id: "local", name: "This PC", state: "connected", target: "local" }], terminals: panes.map((pane) => ({ address: pane.pane_id, on: "local", name: `hc ${pane.pane_id}`, status: { state: "idle", app: "pi" } })) }
      : method === "terminal.get" ? { address: params.terminal, name: `hc ${params.terminal}`, turn: 1, labels: {}, state: "live", status: { state: "idle", app: "pi" } }
      : method === "doc.get" ? { version: 0, value: null } : {};
    return rpc(method, params, scope);
  };
  return hc;
}

/** The tui backend answers `agents.*` itself (the adapter is bypassed): the fixture is the plugin's filtered data. */
function fakeTui() {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot" ? { snapshot: { focused_pane_id: "start", panes, agents: panes.map((pane) => ({ ...pane, agent: "pi", terminal_title: pane.label, terminal_title_stripped: pane.label })), workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }] } }
      : method === "pane.read" ? { text: "Output\r\n$ " } : {};
    // The base rpc records every call (the suite asserts on them); the agents.* answers replace its result.
    const recorded = rpc(method, params, scope);
    if (method === "agents.list") return { online: true, workers: [worker] };
    if (method === "agents.history") return history;
    if (method === "agents.report") {
      // R1's report is slow: it lands after a later, faster read of R3.
      if (params.requestId === R1) await new Promise((done) => setTimeout(done, 300));
      if (!(params.requestId in reports)) throw new Error("no such report");
      return reports[params.requestId];
    }
    return recorded;
  };
  return tui;
}

async function open(browser, scope, size) {
  const hc = fakeHc();
  const tui = fakeTui();
  const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: dist, scope, loopback: true, token: null });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, size);
  await page.until(() => !!document.querySelector("button"), "app ready", 12_000);
  return { hc, tui, bridge, page };
}

const step = (name) => console.log(`step: ${name}`);
const DETAIL = '[data-testid="subagents-detail"]';
const PANEL = '[data-testid="evidence-panel"]';
const detailText = (page) => page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", DETAIL);
/** The value shown beside a Details row (`dt` label → its `dd`). */
const fact = (page, label) => page.eval((label) => {
  const dt = [...document.querySelectorAll('[data-testid="subagents-detail"] dl.hv-a4-where dt')].find((el) => el.textContent.trim() === label);
  return dt?.nextElementSibling?.textContent.trim() ?? null;
}, label);
const kindOf = (page) => page.eval((sel) => document.querySelector(sel)?.getAttribute("data-kind") ?? null, PANEL);
/** Picks a request the way a person does: the native select's own change event. */
const pick = (page, requestId) => page.eval((sel, id) => {
  const select = document.querySelector(sel);
  if (!select) throw new Error("No request picker");
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, id);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}, '[data-testid="evidence-request"]', requestId);
const waitKind = (page, kind, ms = 6000) => page.until((sel, k) => document.querySelector(sel)?.getAttribute("data-kind") === k, `the evidence panel reads ${kind}`, ms, PANEL, kind);

/** Blueprint §14 A6, as s4-agents measures it: every visible text leaf under `root`, against its first opaque background. */
const contrast = (page, root, theme) => page.eval(async (root, theme) => {
  const top = document.documentElement, before = top.dataset.theme;
  top.dataset.theme = theme;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await new Promise((done) => setTimeout(done, 250));
  const parse = (c) => {
    if (!c) return null;
    const box = (parse.box ??= document.createElement("canvas").getContext("2d"));
    box.fillStyle = "#000"; box.fillStyle = c;
    const out = String(box.fillStyle);
    if (out.startsWith("#")) { const h = out.length === 4 ? out.slice(1).split("").map((x) => x + x).join("") : out.slice(1, 7); return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 }; }
    const m = out.match(/^rgba?\(([^)]+)\)$/); if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const bgOf = (el) => { for (let node = el; node && node !== top; node = node.parentElement) { const c = parse(getComputedStyle(node).backgroundColor); if (c && c.a >= 0.999) return c; } return parse(getComputedStyle(document.body).backgroundColor) ?? { r: 17, g: 15, b: 13, a: 1 }; };
  const fails = [];
  for (const host of document.querySelectorAll(root)) for (const el of host.querySelectorAll("*")) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0 || s.visibility === "hidden" || s.display === "none" || s.opacity === "0") continue;
    if (el.closest(":disabled, [aria-disabled=\"true\"]")) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)) continue;
    const fg = parse(s.color), bg = bgOf(el);
    const size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && (Number(s.fontWeight) || 400) >= 700);
    const c = fg && bg ? Math.round(ratio(fg, bg) * 100) / 100 : null;
    if (c == null || c < (large ? 3 : 4.5)) fails.push({ where: el.tagName.toLowerCase() + "." + String(el.className).split(/\s+/)[0], text: el.textContent.trim().slice(0, 30), c });
  }
  top.dataset.theme = before;
  return fails;
}, root, theme);
const NEW = ".hv-ev, .hv-ev-picker";

/** Every control under `root` that a person can hit is at least 44×44 (phone, coarse). */
const smallControls = (page, root) => page.eval((root) => [...document.querySelectorAll(`${root} button, ${root} select, ${root} summary, ${root} [role="tab"], ${root} [role="radio"]`)]
  .filter((el) => el.getClientRects().length > 0)
  .map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName.toLowerCase(), text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 24), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; })
  .filter((c) => c.w < 44 || c.h < 44), root);

async function openSubagentsDesktop(page) {
  await page.eval(() => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "2", metaKey: true, bubbles: true })));
  await page.until(() => !!document.querySelector('[data-testid="agents4-view"] .ui-segc__opt'), "the Agents view", 8000);
  await page.textClick("Subagents", '[data-testid="agents4-view"] .ui-segc__opt');
  await page.until(() => !!document.querySelector('[data-testid="subagents-tree"] .ui-agtc__node[data-clickable][data-depth="1"]'), "the subagents tree", 8000);
}
async function openDetail(page) {
  // The root (depth 0) is the parent pane, not a worker; the worker hangs under it at depth 1.
  await page.click('[data-testid="subagents-tree"] .ui-agtc__node[data-clickable][data-depth="1"]');
  await page.until((sel) => !!document.querySelector(sel), "the worker's detail", 6000, DETAIL);
}
/** R1 then at once R3: R1's slow report (300 ms) must never show, whoever answers last; `stays` is what R3 shows on the tab in view. */
async function lateR1NeverShows(page, stays = "R3 REPLY TEXT") {
  await pick(page, R1);
  await pick(page, R3);
  const seen = [];
  const deadline = Date.now() + 800;
  while (Date.now() < deadline) {
    seen.push(await detailText(page));
    await new Promise((done) => setTimeout(done, 25));
  }
  assert.ok(seen.length >= 10, `sampled ${seen.length} times`);
  assert.ok(!seen.some((text) => /R1 REPLY TEXT/.test(text)), "R1's late report never appears under R3");
  assert.ok(seen.at(-1).includes(stays), "R3's own evidence is what stays");
}

const browser = await firefox({ preset: "desktop" });
try {
  // ---------------- desktop 1440×900, fine pointer, read scope ----------------
  step("desktop: open Subagents and the worker");
  const { hc, tui, bridge, page } = await open(browser, "read", { width: 1440, height: 900 });
  await openSubagentsDesktop(page);
  await openDetail(page);
  await page.until(() => !!document.querySelector('aside[data-testid="subagents-panel"]'), "the detail is the side panel", 4000);
  await waitKind(page, "verified");
  let text = await detailText(page);
  assert.ok(text.includes(`Verified at ${HEAD}; not a verdict.`), `R3's panel says verified at the full sha: ${text.slice(0, 200)}`);
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.textContent, '[data-testid="evidence-hash"]'), HASH_R3, "the whole reportHash, not a prefix, and not worker.evidence's");
  assert.ok(!text.includes(HASH_OTHER) && !text.includes(MOVED.slice(0, 8)), "nothing is painted from the worker's own evidence");
  assert.ok(text.includes("R3 REPLY TEXT"), "the reply is R3's");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="evidence-request"]')?.value), R3, "the picker defaults to the current request");
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('[data-testid="evidence-request"] option')].map((option) => option.value)), [R3, R2, R1, R0], "current request first, then the earlier ones newest first");
  const reportCalls = () => tui.rpcCalls.filter((call) => call.method === "agents.report").map((call) => call.params);
  assert.deepEqual(reportCalls(), [{ id: W, requestId: R3 }], "agents.report is asked for the selected request by id");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="subagents-detail"] [data-testid="agents4-detail-sheet"]') ?? null), null);
  assert.equal(tui.rpcCalls.filter((call) => call.method === "agents.history").length, 1, "history is read once for the worker");
  // Headings are uppercased by CSS, which innerText reflects; compare them case-insensitively.
  assert.ok(text.toLowerCase().includes("request metrics") && text.includes("Context: 270/1,000,000 tokens"), `the metrics of R3: ${text.slice(-300)}`);
  assert.ok(text.toLowerCase().includes(`evidence · request ${R3.slice(0, 8)}`), "the heading carries the request id");
  assert.ok(text.includes("by Pi's price table, not a bill"), "the cost carries its basis");
  assert.deepEqual([await fact(page, "Model"), await fact(page, "Branch")], ["zai/glm-5.4 · high", "main"], "the current request shows the worker's request model and branch");

  step("desktop: pick R2 — partial, the skipped suites and their reasons, no word of R3");
  await pick(page, R2);
  await waitKind(page, "partial");
  text = await detailText(page);
  assert.ok(!text.includes("R3 REPLY TEXT") && !text.includes(HASH_R3) && !text.includes("Verified at"), "nothing of R3 remains");
  assert.ok(text.includes("R2 REPLY TEXT") && text.includes("Passed, but a required suite was skipped."), text.slice(0, 300));
  assert.ok(text.includes("terminal-real") && text.includes("needs a real fixture"), "a skipped suite with its skip kind as the reason");
  assert.ok(text.includes("s6-rpc-count") && text.includes("not selected (--only)"), "a skipped suite with the runner's reason");
  assert.ok(text.includes("Displayed report is truncated"), "the cut-short flag is shown, not hidden");
  assert.ok(text.includes("An earlier request of this worker"), "an earlier request says so");
  assert.ok(text.includes(HASH_R2), "R2's own hash");
  assert.deepEqual([await fact(page, "Model"), await fact(page, "Branch")], ["zai/glm-5.3 · low", "handoff/r2"], "an earlier request shows its OWN model and branch, never the current request's");
  assert.deepEqual(reportCalls().at(-1), { id: W, requestId: R2 });
  for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, NEW, theme), [], `${theme}: every text of the new panel leaves ≥ 4.5:1`);
  if (shots) { await mkdir(shots, { recursive: true }); await writeFile(join(shots, "desktop-1440x900-partial.png"), await page.screenshot()); }
  await pick(page, R3);
  await waitKind(page, "verified");

  step("desktop: pick R1 (slow) then at once R3 — the late R1 report never shows");
  await lateR1NeverShows(page);
  await pick(page, R1);
  await waitKind(page, "unverified");
  text = await detailText(page);
  assert.ok(text.includes("R1 REPLY TEXT") && text.includes("No verification is bound to this request yet.") && text.includes("Missing evidence: verify"), text.slice(0, 300));
  assert.equal(await page.eval((sel) => document.querySelector(sel) ?? null, '[data-testid="evidence-hash"]'), null, "no hash to copy when there is no verification");
  assert.ok(text.includes("No usage data for this request."), "no usage is said, not drawn as 0");
  if (shots) await writeFile(join(shots, "desktop-1440x900.png"), await page.screenshot());
  step("desktop: pick R0 whose report cannot be read — the error is said for R0, no other report is put in its place, Read again asks for R0 only");
  await pick(page, R0);
  await page.until((sel) => !!document.querySelector(sel), "the read error is shown", 6000, '[data-testid="evidence-error"]');
  text = await detailText(page);
  assert.ok(text.includes("The report of this request could not be read."), text.slice(0, 300));
  assert.ok(!text.includes("Reading the report") && !text.includes("R3 REPLY TEXT") && !text.includes("R1 REPLY TEXT"), "no loading word, no other request's report in its place");
  assert.equal(await page.eval((sel) => document.querySelector(sel) ?? null, '[data-testid="evidence-state"]'), null, "no state word beside an error");
  const before = reportCalls().length;
  await page.textClick("Read again", '[data-testid="evidence-error"] button');
  const deadline = Date.now() + 4000;
  while (reportCalls().length === before && Date.now() < deadline) await new Promise((done) => setTimeout(done, 25));
  assert.deepEqual(reportCalls().slice(before), [{ id: W, requestId: R0 }], "Read again asks for R0 again, nothing else");
  await page.until(() => !!document.querySelector('[data-testid="evidence-error"]') && !document.querySelector('[data-testid="evidence-state"]'), "the error stays after a re-read (the file is still gone)", 4000);
  await pick(page, R3);
  await waitKind(page, "verified");
  assert.deepEqual(await contrast(page, NEW, "dark"), []);
  // Nothing was written: every call rode the read scope, and none is a write of the plugin (`pane.read` is the mirror's own read).
  assert.deepEqual(tui.rpcCalls.filter(({ scope: used, method }) => used !== "read" || /^agents\.(send|interrupt|close|hold|unhold)$/.test(method)), [], "a read connection wrote nothing");
  assert.deepEqual(hc.rpcCalls.filter(({ scope: used }) => used !== "read"), []);
  assert.deepEqual(page.err(), []);
  await page.close();
  bridge.close();
  console.log("desktop: R3 verified at the full sha, R2 partial with skipped suites and reasons, R1 late never under R3, contrast ≥ 4.5:1 in both themes");

  // ---------------- phone 390×740, coarse, read scope ----------------
  step("phone: ⋯ → Subagents → the worker's sheet with Report | Evidence");
  const phone = await firefox({ preset: "phone" });
  try {
    const opened = await open(phone, "read", { width: 390, height: 740 });
    const { page, tui: tui2, bridge: bridge2 } = opened;
    await page.click('.hv-workbench-header button[aria-label="Herdview menu"]');
    await page.until(() => !!document.querySelector('[role="menu"] [role="menuitem"]'), "the app ⋯ opens", 4000);
    await page.textClick("Subagents", '[role="menuitem"]');
    await page.until(() => !!document.querySelector('[data-testid="subagents-tree"] .ui-agtc__node[data-clickable][data-depth="1"]'), "the subagents tree", 8000);
    await openDetail(page);
    await page.until(() => !!document.querySelector('[data-testid="subagents-detail-sheet"]') && !document.querySelector('aside[data-testid="subagents-panel"]'), "the phone detail is a sheet", 4000);
    await page.until(() => !!document.querySelector('[data-testid="evidence-tabs"] [role="tab"], [data-testid="evidence-tabs"] [role="radio"], [data-testid="evidence-tabs"] .ui-segc__opt'), "the Report | Evidence switch", 4000);
    // Status + request id first: the picker sits above the switch and is a 44 px control.
    const order = await page.eval(() => {
      const detail = document.querySelector('[data-testid="subagents-detail"]');
      const y = (sel) => detail.querySelector(sel)?.getBoundingClientRect().top ?? Infinity;
      return { state: y(".hv-a4-state"), picker: y('[data-testid="evidence-request"]'), tabs: y('[data-testid="evidence-tabs"]'), answer: y(".hv-sa-reply") };
    });
    assert.ok(order.state < order.picker && order.picker < order.tabs && order.picker < order.answer, `status, then the request id, then the switch and the reply: ${JSON.stringify(order)}`);
    const tabs = await page.eval(() => [...document.querySelectorAll('[data-testid="evidence-tabs"] .ui-segc__opt')].map((el) => ({ text: el.innerText.trim(), w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height, active: el.hasAttribute("data-active") })));
    assert.deepEqual(tabs.map((tab) => tab.text), ["Report", "Evidence"], "two tabs, Report first");
    assert.ok(tabs.every((tab) => tab.w >= 44 && tab.h >= 44), `each tab is a 44×44 target: ${JSON.stringify(tabs)}`);
    assert.equal(tabs[0]?.active, true, "Report is the tab shown first");
    await page.until((sel) => /R3 REPLY TEXT/.test(document.querySelector(sel)?.innerText ?? ""), "the Report tab carries R3's reply", 4000, DETAIL);
    text = await detailText(page);
    assert.ok(!text.includes("Verified at"), "the evidence waits behind its tab");
    const small = await smallControls(page, DETAIL);
    assert.deepEqual(small, [], `every control in the sheet is ≥ 44×44: ${JSON.stringify(small)}`);
    await page.textClick("Evidence", '[data-testid="evidence-tabs"] .ui-segc__opt');
    await waitKind(page, "verified");
    await page.until((sel) => /Verified at/.test(document.querySelector(sel)?.innerText ?? ""), "the Evidence tab shows R3's panel", 4000, DETAIL);
    if (shots) await writeFile(join(shots, "phone-390x740.png"), await page.screenshot());
    step("phone: pick R2 in the sheet — partial, nothing sideways");
    await pick(page, R2);
    await waitKind(page, "partial");
    text = await detailText(page);
    assert.ok(!text.includes("R3 REPLY TEXT") && text.includes("s6-rpc-count") && text.includes("not selected (--only)") && text.includes("Displayed report is truncated"), text.slice(0, 400));
    const overflow = await page.eval(() => {
      const sheet = document.querySelector('[data-testid="subagents-detail-sheet"]');
      const box = sheet?.querySelector(".ui-dlgc__content, .ui-dlgc__body, [class*='content']") ?? sheet;
      return { sheet: (sheet?.scrollWidth ?? 0) - (sheet?.clientWidth ?? 0), box: (box?.scrollWidth ?? 0) - (box?.clientWidth ?? 0), doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, detail: (document.querySelector('[data-testid="subagents-detail"]')?.scrollWidth ?? 0) - (document.querySelector('[data-testid="subagents-detail"]')?.clientWidth ?? 0) };
    });
    assert.ok(Object.values(overflow).every((n) => n <= 0), `nothing scrolls sideways: ${JSON.stringify(overflow)}`);
    assert.deepEqual(await smallControls(page, DETAIL), [], "still every control ≥ 44×44 with the hash's copy button shown");
    for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, NEW, theme), [], `${theme}: phone text ≥ 4.5:1`);
    if (shots) await writeFile(join(shots, "phone-390x740-partial.png"), await page.screenshot());
    step("phone: pick R1 (slow) then at once R3");
    await lateR1NeverShows(page, "Verified at");
    assert.deepEqual(tui2.rpcCalls.filter(({ scope: used, method }) => used !== "read" || /^agents\.(send|interrupt|close|hold|unhold)$/.test(method)), [], "the phone wrote nothing");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge2.close();
    console.log("phone: Report | Evidence tabs 44×44, status + request id first, no sideways scroll, R2 partial, R1 late never under R3, contrast ≥ 4.5:1");
  } finally {
    await phone.close();
  }
  console.log(`Firefox ${browser.ver}: O7-4a evidence per request — verified/partial/unverified by request, late reports dropped, phone tabs`);
} finally {
  await browser.close();
}
