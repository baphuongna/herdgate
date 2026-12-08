// node test/ui/review-queue-firefox.mjs <isolated build>
// O9-2 (D11-C1, O9-review-core.md §4; 02-design-review.md §3.1, §5–§7): the review queue of the
// Agents view — one row per request the host holds a record of, the parent's verdict pending first
// (newest first) then the judged ones. Fixture: `agents.review` answers 2 pages (3 rows + the cursor,
// then 1 row and no cursor) with `skipped: 1`; `agents.report` answers per request (one late, one
// answering for ANOTHER request). Checked on desktop (1440×900) and the phone preset (390×740,
// coarse): the queue is lazy (nothing read before the Agents view opens), the rows show 8 hex · role
// · delivery · verify · verdict in the source's order, "More" follows the source's cursor and the
// partial line says so, the skipped line is said, selecting a row opens the request it names (full
// ids in the RPC, no fallback: a report answering for another request is refused, a late one never
// shows under the next row), Esc closes the sheet and the focus comes back to the row; every control
// is ≥ 44×44 on the phone, nothing scrolls sideways, text contrast ≥ 4.5:1 in both themes, no page
// error, and nothing is written to any backend (read scope throughout).
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox, typeText } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const shots = process.env.HV_REVIEW_SHOTS;
if (shots) await mkdir(shots, { recursive: true });

const W1 = "3f2a91c1-1111-4111-8111-111111111111";
const W2 = "0f6d3f4e-2222-4222-8222-222222222222";
const PEND2 = "aaaaaaaa-0000-4000-8000-000000000002";   // pending, the newest
const PEND1 = "bbbbbbbb-0000-4000-8000-000000000001";   // pending, older; its report is verified on branch main
const VERD1 = "cccccccc-0000-4000-8000-000000000003";   // judged: accept
const OLD1 = "dddddddd-0000-4000-8000-000000000004";    // page 2: judged defer, another worker; its "report" answers for PEND1
const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const BASE = "e4c2d1b0a3f5e6d7c8b9a0f1e2d3c4b5a6978869";
const HASH = `sha256:${"3".repeat(64)}`;
const T0 = Date.parse("2026-12-06T03:00:00.000Z");
const at = (s) => new Date(T0 + s * 1000).toISOString();
const summary = (pass, skipped) => ({ pass, fail: 0, timeout: 0, refused: 0, skipped, total: pass + skipped });
const suite = (name, extra = {}) => ({ name, build: "web", status: "pass", exit: 0, durationMs: 1200, skipKind: null, reason: null, ...extra });

/** A review row as the adapter sends it (already filtered, flat): `readReviewPage` reads this shape. */
const row = (requestId, workerId, extra = {}) => ({
  requestRef: { workflowId: "wf1", workerId, requestId },
  asOf: T0 + 999_000, startedAt: T0 + 200_000, endedAt: T0 + 290_000, outcome: "reply", mode: "advisor", role: "advisor",
  delivery: { phase: "accepted", outcome: "reply", acceptedAt: T0 + 300_000 }, verdict: null,
  proof: { status: "verified", headSha: HEAD, headMatch: true, reportHash: HASH, exit: 0, source: "attach" },
  candidateSha: HEAD, dirtyAtEnd: false, worktreeRef: { branch: "main" }, retired: false, ...extra,
});
const page1 = {
  rows: [
    row(PEND2, W1, { startedAt: T0 + 300_000, endedAt: null, outcome: null, delivery: { phase: "pending", outcome: null, acceptedAt: null },
      proof: { status: "partial", headSha: HEAD, headMatch: true, reportHash: HASH, exit: 0, source: "run" } }),
    row(PEND1, W1),
    row(VERD1, W1, { startedAt: T0 + 100_000, verdict: { decision: "accept", note: "scoped as asked", at: T0 + 350_000, by: "parent" }, retired: true }),
  ],
  nextCursor: `${T0 + 100_000}:${VERD1}`,
  sourceState: { reports: 246, skipped: 1, live: 2, since: "0.11.0" },
};
const page2 = {
  rows: [row(OLD1, W2, { startedAt: T0 + 50_000, role: "rca", mode: "committee", delivery: { phase: "uncertain", outcome: null, acceptedAt: null },
    verdict: { decision: "defer", note: null, at: T0 + 60_000, by: "parent" }, proof: null, candidateSha: null, worktreeRef: null, dirtyAtEnd: null, retired: false })],
  nextCursor: null,
  sourceState: { reports: 246, skipped: 1, live: 2, since: "0.11.0" },
};

/** The proof as the adapter sends it (flat, whole): `readSubagentReport` reads this shape. */
const proof = (requestId) => ({ v: 1, request: { workflowId: "wf1", workerId: W1, requestId }, source: "attach", reportHash: HASH, headSha: HEAD, headMatch: true,
  exit: 0, dryRun: false, dirty: false, at: null, ranAt: at(300), finishedAt: at(320), runner: { node: "v22", platform: "linux" },
  summary: summary(2, 0), suites: [suite("roster"), suite("fleet")], findings: [], status: "verified", boundAt: at(330) });
const usage = { v: 1, complete: true, model: "zai/glm-5.4", thinking: "high", turns: 2, turnsWithoutUsage: 0, inputTokens: 20, outputTokens: 10, cacheReadTokens: 100,
  cacheWriteTokens: 20, reasoningTokens: 3, totalTokens: 270, cost: { total: 0.0246, basis: "pi-price-table", fromProvider: false }, contextUsed: 270, contextLimit: 1_000_000,
  toolCalls: 2, toolErrors: 0, compactions: 0, startedAt: at(200), endedAt: at(290), observedAt: at(330) };
/** PEND1's report: verified on branch main, its own reply. OLD1's source answers for PEND1 — a foreign ref, refused. */
const pend1Report = { requestId: PEND1, phase: "settled", outcome: "reply", reply: "PEND1 REPLY TEXT: the queue opens its own request.", truncated: false, errorClass: null, progress: null,
  verdict: null, verification: proof(PEND1), tree: { branch: "main", headAtStart: BASE, headAtEnd: HEAD, dirtyAtEnd: false }, usage };
const reports = {
  [PEND1]: pend1Report,
  [OLD1]: { ...pend1Report, reply: "FOREIGN REPLY NEVER DRAWN" },
  [PEND2]: { ...pend1Report, requestId: PEND2, reply: "PEND2 REPLY TEXT: LATE, NEVER UNDER ANOTHER ROW" },
};

const WORKTREE = { path: "/repo/app-main", label: "app-main", branch: "main", repo_key: "app", repo_name: "app", is_linked_worktree: false };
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
    const recorded = rpc(method, params, scope);
    if (method === "worktree.list") return { worktrees: [WORKTREE] };
    if (method === "agents.review") {
      if (params.cursor === page1.nextCursor) return page2;
      if (params.cursor) throw new Error(`Unknown cursor ${params.cursor}`);
      return page1;
    }
    if (method === "agents.report") {
      // PEND2's report is slow: it lands after a later, faster read of another row.
      if (params.requestId === PEND2) await new Promise((done) => setTimeout(done, 300));
      const report = reports[params.requestId];
      if (!report) throw new Error("no such report");
      return report;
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
const QUEUE = '[data-testid="review-queue"]';
const SHEET = '[data-testid="review-request-sheet"]';
const REQUEST = '[data-testid="review-request"]';
const queueText = (page) => page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", QUEUE);
const reviewCalls = (tui) => tui.rpcCalls.filter((call) => call.method === "agents.review").map((call) => call.params);
const reportCalls = (tui) => tui.rpcCalls.filter((call) => call.method === "agents.report").map((call) => call.params);
const openAgents = async (page) => {
  await page.eval(() => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "2", metaKey: true, bubbles: true })));
  await page.until((sel) => !!document.querySelector(sel), "the Agents view with its review queue", 8000, QUEUE);
};
/** The request ids of the drawn rows, in DOM order. */
const rowIds = (page) => page.eval((sel) => [...document.querySelectorAll(`${sel} [data-testid="review-row"]`)].map((el) => el.getAttribute("data-request")), QUEUE);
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
/** Every control under `root` that a person can hit is at least 44×44 (phone, coarse). */
const smallControls = (page, root) => page.eval((root) => [...document.querySelectorAll(`${root} button, ${root} select, ${root} summary, ${root} [role="tab"], ${root} [role="radio"]`)]
  .filter((el) => el.getClientRects().length > 0)
  .map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName.toLowerCase(), text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 24), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; })
  .filter((c) => c.w < 44 || c.h < 44), root);
const factText = (page, fact) => page.eval((sel) => document.querySelector(sel)?.textContent.trim() ?? null, `[data-fact="${fact}"]`);

const browser = await firefox({ preset: "desktop" });
try {
  // ---------------- desktop 1440×900, fine pointer, read scope ----------------
  step("desktop: lazy — nothing read before the Agents view opens, then one page");
  const { hc, tui, bridge, page } = await open(browser, "read", { width: 1440, height: 900 });
  await new Promise((done) => setTimeout(done, 400));
  assert.deepEqual(reviewCalls(tui), [], "the queue reads nothing while another view is open");
  await openAgents(page);
  await page.until((sel) => document.querySelectorAll(`${sel} [data-testid="review-row"]`).length === 3, "the first page of rows", 8000, QUEUE);
  assert.deepEqual(reviewCalls(tui), [{ limit: 50 }], "one read, page 1, no cursor");

  step("desktop: the order is the source's law — no verdict first (newest first), then the judged; each row names its three facts");
  assert.deepEqual(await rowIds(page), [PEND2, PEND1, VERD1], "pending newest first, then pending older, then the judged one");
  const groups = await page.eval((sel) => [...document.querySelectorAll(`${sel} [data-testid="review-group"]`)].map((el) => el.textContent.trim()), QUEUE);
  assert.deepEqual(groups, ["Awaiting your verdict", "Your verdicts"], "two group headings, pending first");
  let text = await queueText(page);
  assert.ok(text.includes("No verdict for request aaaaaaaa yet") && text.includes("No verdict for request bbbbbbbb yet"), `each pending row says so with its own 8 hex: ${text.slice(0, 300)}`);
  assert.ok(text.includes("Parent verdict: accept") && text.includes("scoped as asked"), "the verdict row carries the parent's own words");
  const rowFacts = await page.eval((sel) => {
    const row = [...document.querySelectorAll(`${sel} [data-testid="review-row"]`)].find((el) => el.getAttribute("data-request") === "bbbbbbbb-0000-4000-8000-000000000001");
    return [...row.querySelectorAll("[data-fact]")].map((el) => [el.getAttribute("data-fact"), el.textContent.trim()]);
  }, QUEUE);
  assert.deepEqual(rowFacts, [
    ["delivery", "Parent received the message; this is not a verdict."],
    ["verify", "Verified"],
    ["verdict", "No verdict for request bbbbbbbb yet"],
  ], `the row's three independent facts: delivery carries its caveat, verify is the evidence word, verdict is the parent's own or pending: ${JSON.stringify(rowFacts)}`);
  const partial = await page.eval(() => ({
    text: document.querySelector('[data-testid="review-partial"]')?.innerText.replace(/\s+/g, " ") ?? null,
    more: !!document.querySelector('[data-testid="review-more"]'),
  }));
  assert.ok(partial.text?.includes("Showing loaded requests only.") && partial.more, `the partial line and its More button: ${JSON.stringify(partial)}`);
  assert.ok(text.includes("1 report(s) could not be read"), "the skipped count is said, never silent");

  step("desktop: More follows the source's cursor forward only, and the page that ends the list drops the button");
  await page.click('[data-testid="review-more"]');
  await page.until((sel) => document.querySelectorAll(`${sel} [data-testid="review-row"]`).length === 4, "page 2 is appended", 8000, QUEUE);
  assert.deepEqual(reviewCalls(tui).at(-1), { cursor: page1.nextCursor, limit: 50 }, "More asked for the source's own cursor");
  assert.deepEqual(await rowIds(page), [PEND2, PEND1, VERD1, OLD1], "the deferred row joins the judged group, older");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="review-more"]') ?? null), null, "no next page: no More button, no partial line");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="review-partial"]') ?? null), null);

  step("desktop: selecting a row opens the request it names — full ids in the RPC, its own report, no fallback");
  // The opener focused the way a pointer or Tab press leaves it (a programmatic click does not).
  await page.eval(() => document.querySelector('[data-request="bbbbbbbb-0000-4000-8000-000000000001"]')?.focus());
  await page.click('[data-request="bbbbbbbb-0000-4000-8000-000000000001"]');
  await page.until((sel) => !!document.querySelector(sel), "the request sheet", 6000, REQUEST);
  assert.deepEqual(reportCalls(tui), [{ id: W1, requestId: PEND1 }], "agents.report is asked with the row's own worker and request ids");
  const sheet = await page.eval((sel) => ({
    request: document.querySelector(sel)?.getAttribute("data-request") ?? null,
    full: [...document.querySelectorAll(`${sel} .hv-rqs__full code`)].map((code) => code.textContent),
    facts: [...document.querySelectorAll(`${sel} [data-fact]`)].map((li) => [li.getAttribute("data-fact"), li.textContent.trim()]),
  }), REQUEST);
  assert.equal(sheet.request, PEND1, "the sheet's own data-request is the full id");
  assert.ok(sheet.full.includes(PEND1) && sheet.full.some((code) => code.includes(W1.slice(0, 8))), `the full request and worker ids are readable, never truncated: ${JSON.stringify(sheet.full)}`);
  assert.deepEqual(sheet.facts, [
    ["role", "Advisor"],
    ["delivery", "Parent received the message; this is not a verdict."],
    ["verify", "Verified"],
    ["verdict", "No verdict for request bbbbbbbb yet"],
  ], "the sheet carries the row's own three facts");
  // The reply text comes with the report, a moment after the sheet opens: under load (a full verify
  // run, 08/12) the sheet was read once before it had rendered. Wait for it, on the sheet's own budget.
  await page.until((sel) => (document.querySelector(sel)?.innerText ?? "").includes("PEND1 REPLY TEXT"), "the request's own reply in the sheet", 6000, REQUEST);
  const sheetText = await page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", REQUEST);
  assert.ok(sheetText.includes("PEND1 REPLY TEXT"), "the request's own reply");
  await page.until((sel) => document.querySelector(sel)?.getAttribute("data-kind") === "verified", "the evidence panel of this request", 6000, '[data-testid="evidence-panel"]');
  assert.ok(sheetText.includes("Context: 270/1,000,000 tokens"), "the request's own metrics");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="diff-proof-open"]') != null), true, "the DiffProof pin of this request's branch is offered");
  assert.equal(tui.rpcCalls.filter((call) => call.method === "git.diffRange").length, 0, "the diff itself stays lazy: the sheet was not asked for it");
  // A modal sheet: the row behind it cannot be picked while it is open — close it the way a person must.
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(sel), "the sheet is closed before another row is picked", 4000, SHEET);
  await page.until((id) => document.activeElement?.getAttribute("data-request") === id, "the focus comes back to the row that opened it", 3000, PEND1);

  step("desktop: a report answering for ANOTHER request is refused — nothing of it drawn; Esc gives the focus back");
  await page.eval(() => document.querySelector('[data-request="dddddddd-0000-4000-8000-000000000004"]')?.focus());
  await page.click('[data-request="dddddddd-0000-4000-8000-000000000004"]');
  await new Promise((done) => setTimeout(done, 400));
  assert.deepEqual(reportCalls(tui).at(-1), { id: W2, requestId: OLD1 }, "the ids are the row's, not the first row's");
  await page.until((sel) => document.querySelector(sel)?.getAttribute("data-kind") === "mismatch", "the foreign report is named a mismatch", 6000, '[data-testid="evidence-panel"]');
  const foreign = await page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", REQUEST);
  assert.ok(!foreign.includes("PEND1 REPLY TEXT") && !foreign.includes("FOREIGN REPLY NEVER DRAWN"), `a report of another request is never drawn as this one's: ${foreign.slice(0, 300)}`);
  assert.ok(foreign.includes("requestId mismatch; verify again."), "the mismatch is said in one line");
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(sel), "Esc closes the sheet", 4000, SHEET);
  await page.until((id) => document.activeElement?.getAttribute("data-request") === id, "the focus comes back to the row that opened it", 3000, OLD1);

  step("desktop: a report that lands after its row was left never shows under the next one");
  // PEND2's report answers 300 ms late; the sheet is closed before it lands, then PEND1's fast one is read.
  await page.eval(() => document.querySelector('[data-request="aaaaaaaa-0000-4000-8000-000000000002"]')?.focus());
  await page.click('[data-request="aaaaaaaa-0000-4000-8000-000000000002"]');
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(sel), "the sheet is closed before the late report lands", 2000, SHEET);
  await page.eval(() => document.querySelector('[data-request="bbbbbbbb-0000-4000-8000-000000000001"]')?.focus());
  await page.click('[data-request="bbbbbbbb-0000-4000-8000-000000000001"]');
  await page.until((sel) => document.querySelector(sel)?.getAttribute("data-kind") === "verified", "PEND1's own fast report", 6000, '[data-testid="evidence-panel"]');
  await new Promise((done) => setTimeout(done, 600));
  const late = await page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", REQUEST);
  assert.ok(!late.includes("PEND2 REPLY TEXT") && late.includes("PEND1 REPLY TEXT"), "the late report of another row never lands here; PEND1's own stays");
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(sel), "Esc closes the sheet again", 4000, SHEET);
  await page.until((id) => document.activeElement?.getAttribute("data-request") === id, "the focus comes back to the row again", 3000, PEND1);

  step("desktop: the local filter narrows the view without touching the source's order or verdicts");
  // Types the way a person does: the input's own key events, one character at a time.
  await page.eval(() => document.querySelector('[data-testid="review-filter"]')?.focus());
  await typeText(page, "defer");
  const filtered = await page.until(() => {
    const ids = [...document.querySelectorAll('[data-testid="review-queue"] [data-testid="review-row"]')].map((el) => el.getAttribute("data-request"));
    return ids.length === 1 ? ids : null;
  }, "the filter leaves the deferred row", 6000);
  assert.deepEqual(filtered, [OLD1], "the local filter keeps the source's order and says nothing else");
  await page.eval(() => {
    const input = document.querySelector('[data-testid="review-filter"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.until(() => document.querySelectorAll('[data-testid="review-queue"] [data-testid="review-row"]').length === 4, "clearing the filter brings every row back", 4000);
  assert.deepEqual(reviewCalls(tui), [{ limit: 50 }, { cursor: page1.nextCursor, limit: 50 }], "the filter asked for no page: it is local");
  // No poll (Cha, acceptance of O9-2): the queue sits idle for 5.5 s after its last read and asks for nothing —
  // a timer slower than the flow (a 5 s poll survived the earlier assertions) is caught here.
  await new Promise((done) => setTimeout(done, 5500));
  assert.deepEqual(reviewCalls(tui), [{ limit: 50 }, { cursor: page1.nextCursor, limit: 50 }], "no read while the queue sits idle for 5.5 s: it does not poll");

  step("desktop: nothing was written");
  assert.deepEqual(tui.rpcCalls.filter(({ scope: used, method }) => used !== "read" || /^agents\.(send|interrupt|close|hold|unhold)$/.test(method)), [], "a read connection wrote nothing");
  assert.deepEqual(hc.rpcCalls.filter(({ scope: used }) => used !== "read"), []);
  assert.deepEqual(page.err(), []);
  await page.close();
  bridge.close();
  console.log("desktop: lazy read, the source's order, More by cursor, the right request by full ids, foreign and late reports refused, nothing written");

  // ---------------- phone 390×740, coarse, read scope ----------------
  step("phone: the queue under the board, one column, 44×44, nothing sideways");
  const phone = await firefox({ preset: "phone" });
  try {
    const opened = await open(phone, "read", { width: 390, height: 740 });
    const { page, tui: tui2, bridge: bridge2 } = opened;
    await openAgents(page);
    await page.until((sel) => document.querySelectorAll(`${sel} [data-testid="review-row"]`).length === 3, "the first page on the phone", 8000, QUEUE);
    const overflow = await page.eval((sel) => {
      const queue = document.querySelector(sel);
      return { queue: queue.scrollWidth - queue.clientWidth, doc: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    }, QUEUE);
    assert.ok(overflow.queue <= 0 && overflow.doc <= 0, `nothing scrolls sideways: ${JSON.stringify(overflow)}`);
    const columns = await page.eval((sel) => [...document.querySelectorAll(`${sel} [data-testid="review-row"]`)].map((row) => row.getBoundingClientRect().width <= window.innerWidth + 1), QUEUE);
    assert.ok(columns.every((fits) => fits), "every row fits the one column");
    assert.deepEqual(await smallControls(page, QUEUE), [], "every control in the queue is ≥ 44×44");
    for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, QUEUE, theme), [], `${theme}: queue text ≥ 4.5:1`);
    if (shots) await writeFile(join(shots, "phone-390x740-queue.png"), await page.screenshot());

    step("phone: a row opens its request as a sheet — full ids, 44×44, Esc closes and gives the focus back");
    const rowButton = '[data-request="bbbbbbbb-0000-4000-8000-000000000001"]';
    // The opener focused the way a pointer or Tab press leaves it.
    await page.eval(() => document.querySelector('[data-request="bbbbbbbb-0000-4000-8000-000000000001"]')?.focus());
    await page.click(rowButton);
    await page.until((sel) => !!document.querySelector(sel), "the request sheet on the phone", 6000, REQUEST);
    await page.until((sel) => document.querySelector(sel)?.getAttribute("data-kind") === "verified", "the evidence of this request", 6000, '[data-testid="evidence-panel"]');
    assert.deepEqual(reportCalls(tui2), [{ id: W1, requestId: PEND1 }], "the phone asks with the row's full ids too");
    const sheetBox = await page.eval((sel) => {
      const sheet = document.querySelector(sel);
      const body = sheet?.querySelector(".ui-dlgc__body");
      const codes = [...(sheet?.querySelectorAll(".hv-rqs__full code") ?? [])].map((code) => ({ text: code.textContent, truncated: code.scrollWidth > code.clientWidth + 1 }));
      return { doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, body: body ? body.scrollWidth - body.clientWidth : null, codes };
    }, SHEET);
    assert.ok(sheetBox.doc <= 0 && (sheetBox.body ?? 0) <= 0, `nothing scrolls sideways in the sheet: ${JSON.stringify(sheetBox)}`);
    assert.ok(sheetBox.codes.every((code) => !code.truncated && code.text === PEND1 || code.text.includes("worker")), `the full ids wrap rather than truncate: ${JSON.stringify(sheetBox.codes)}`);
    assert.deepEqual(await smallControls(page, SHEET), [], "every control in the sheet is ≥ 44×44");
    for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, REQUEST, theme), [], `${theme}: sheet text ≥ 4.5:1`);
    if (shots) await writeFile(join(shots, "phone-390x740-request.png"), await page.screenshot());
    await page.key("\uE00C");
    await page.until((sel) => !document.querySelector(sel), "Esc closes the sheet on the phone", 4000, SHEET);
    await page.until((id) => document.activeElement?.getAttribute("data-request") === id, "the focus comes back to the row", 3000, PEND1);
    assert.deepEqual(tui2.rpcCalls.filter(({ scope: used, method }) => used !== "read" || /^agents\.(send|interrupt|close|hold|unhold)$/.test(method)), [], "the phone wrote nothing");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge2.close();
    console.log("phone: one column, 44×44, the row's own request by full ids, Esc back to the row, nothing written");
  } finally {
    await phone.close();
  }
  console.log(`Firefox ${browser.ver}: O9-2 review queue — order by verdict, cursor pages, the right request by id, nothing written`);
} finally {
  await browser.close();
}
