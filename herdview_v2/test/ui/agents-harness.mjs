// Shared by the Agents suites (ticket 08): the app over the real bridge and adapter, with a fake hc that lists three panes
// (one waiting, one running, one done) and a fake tui that answers the plugin's `agents.*`, the worktree, git and release
// reads with already-filtered data (the adapter's own filters are bypassed, as in the old suites). Not a suite itself.
import { mkdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { startApp } from "../helpers.ts";
import { releaseStatusOf, summarizeRelease, whitelistReleaseRecord } from "../../src/lib/protocol/release.ts";

export const id = (value) => `[data-testid="${value}"]`;
export const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/08-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
export const DESKTOP = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };

/**
 * Every scroller in the shell's content (the Agents view's own and any inside it) that is wider inside than the room it
 * has, with the widest boxes poking out of each: a sideways scrollbar the document's own width does not show. The kit's
 * segmented control is left out: its track is a sideways scroller by design (hidden bar, edge fades).
 */
export const sidewaysScrollers = (page) => page.eval(() => {
  const content = document.querySelector('[data-testid="shell-content"]');
  if (!content) return [{ missing: "shell-content" }];
  const out = [];
  for (const el of [content, ...content.querySelectorAll("*")]) {
    const style = getComputedStyle(el);
    if (!/auto|scroll/.test(style.overflowX) || el.classList.contains("ui-segc__scroller")) continue;
    if (el.scrollWidth <= el.clientWidth) continue;
    const edge = el.getBoundingClientRect().left + el.clientLeft + el.clientWidth;
    // A box clipped by a scroller between it and `el` does not widen `el`: only the unclipped ones are named.
    const clipped = (d) => { for (let up = d.parentElement; up && up !== el; up = up.parentElement) if (getComputedStyle(up).overflowX !== "visible") return true; return false; };
    const wide = [...el.querySelectorAll("*")].filter((d) => d.getBoundingClientRect().right > edge + 0.5 && !clipped(d)).slice(0, 6)
      .map((d) => `${d.tagName.toLowerCase()}.${String(d.className).slice(0, 80)} ${Math.round(d.getBoundingClientRect().width)}px`);
    out.push({ scroller: `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)}`, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, wide });
  }
  return out;
});

export const W = "3f2a91c1-1111-4111-8111-111111111111";
export const R1 = "aaaaaaaa-0000-4000-8000-000000000001";
export const R2 = "bbbbbbbb-0000-4000-8000-000000000002";
export const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
export const BASE = "e4c2d1b0a3f5e6d7c8b9a0f1e2d3c4b5a6978869";
export const HASH = `sha256:${"3".repeat(64)}`;
const T0 = Date.parse("2026-12-06T03:00:00.000Z");
const at = (s) => new Date(T0 + s * 1000).toISOString();
const summary = (pass, skipped) => ({ pass, fail: 0, timeout: 0, refused: 0, skipped, total: pass + skipped });
const suite = (name) => ({ name, build: "web", status: "pass", exit: 0, durationMs: 1200, skipKind: null, reason: null });

const verification = {
  status: "verified", source: "attach", headSha: HEAD, headMatch: true, reportHash: HASH, exit: 0, summary: summary(2, 0), findings: [],
};
export const worker = {
  id: W, workflowId: "wf1", mode: "advisor", role: "advisor", name: "hg-advisor-3f2a91c1", status: "idle", paneId: "same", tabId: "t", workspaceId: "w",
  parentPaneId: "start", parentTabId: "t", createdAt: T0, model: "zai/glm-5.4", thinking: "high", modelSource: "session", profileModel: null,
  branch: "main", worktree: null, hold: null, keep: false, attention: null, error: null, errorStage: null, stale: false, evidence: null,
  request: { id: R2, phase: "settled", startedAt: T0 + 200_000, outcome: "reply", errorClass: null, resetAt: null, model: "zai/glm-5.4", delivery: "accepted", waiting: null,
    retirement: null, retiredBy: null, autoRetireAt: null, autoRetireHeld: null, retry: null, verdict: null,
    tree: { branch: "main", headAtStart: BASE, headAtEnd: HEAD, dirtyAtEnd: false }, verification },
};
/** learn-usage 03: a settled request whose provider error is a usage limit, resetting two hours from now. Opt-in:
 *  `agentsApp({ workers: [worker, failedWorker] })` — every other suite keeps the default single worker. */
export const LIMIT_WORKER_ID = "7c4e9a20-3333-4333-8333-333333333333";
export const LIMIT_REQUEST_ID = "cccccccc-0000-4000-8000-000000000003";
export const failedWorker = {
  ...worker,
  id: LIMIT_WORKER_ID,
  workflowId: "wf2",
  name: "hg-worker-limit",
  status: "idle",
  request: {
    ...worker.request,
    id: LIMIT_REQUEST_ID,
    phase: "settled",
    outcome: "provider_error",
    errorClass: "usage_limit",
    resetAt: new Date(Date.now() + 2 * 3_600_000 - 10_000).toISOString(),
    delivery: null,
    verdict: null,
    tree: null,
    verification: null,
  },
};
const proof = (requestId) => ({ v: 1, request: { workflowId: "wf1", workerId: W, requestId }, source: "attach", reportHash: HASH, headSha: HEAD, headMatch: true,
  exit: 0, dryRun: false, dirty: false, at: null, ranAt: at(300), finishedAt: at(320), runner: { node: "v22", platform: "linux" },
  summary: summary(2, 0), suites: [suite("roster"), suite("fleet")], findings: [], status: "verified", boundAt: at(330) });
/** learn-usage 02: the measured fixture of one request; `agentsApp({ usage })` swaps it for the four other states. */
export const USAGE = { v: 1, complete: true, model: "zai/glm-5.4", thinking: "high", turns: 2, turnsWithoutUsage: 0, inputTokens: 20, outputTokens: 10, cacheReadTokens: 100,
  cacheWriteTokens: 20, reasoningTokens: 3, totalTokens: 270, cost: { total: 0.0246, basis: "pi-price-table", fromProvider: false }, contextUsed: 270, contextLimit: 1_000_000,
  toolCalls: 2, toolErrors: 0, compactions: 0, startedAt: at(200), endedAt: at(290), observedAt: at(330) };
export const REPLY = "REPLY TEXT: the evidence panel draws this request's own reply.";
export const REPORT = { requestId: R2, phase: "settled", outcome: "reply", reply: REPLY, truncated: false, errorClass: null, progress: null, verdict: null,
  verification: proof(R2), tree: { branch: "main", headAtStart: BASE, headAtEnd: HEAD, dirtyAtEnd: false }, usage: USAGE };
/** learn-usage 04: the trace `agents.timeline` answers for the request — the ended request's `SubagentRunTrace` with a
 *  `usage` at 80 % of its context limit (the kit's `warn` tone), a known cost and the observation instant (the
 *  fixture's own clock, read when this module loads). `agentsApp({ trace })` swaps it; a suite swaps per page load
 *  through `tui.answer` and no suite that never opens the Timeline fold sees it. */
const TRACE_AT = new Date();
export const TRACE = {
  requestId: R2, workflowId: "wf1", workerId: W, reason: null,
  usage: { ...USAGE, contextUsed: 800_000, contextLimit: 1_000_000, observedAt: TRACE_AT.toISOString() },
  page: {
    next: null, truncated: false, inFlight: false,
    events: [
      { eventId: "trace-1", kind: "message", role: "user", status: "ok", startAt: at(200), endAt: at(200) },
      { eventId: "trace-2", kind: "message", role: "assistant", status: "ok", startAt: at(202), endAt: at(235) },
      { eventId: "trace-3", kind: "tool", role: "assistant", toolName: "Read", status: "ok", startAt: at(235), endAt: at(258), parentEventId: "trace-2", detailRef: "session.jsonl#3" },
    ],
  },
};
/** learn-usage 04: the same request still in flight — `usage.complete: false`, a later `observedAt`, `inFlight`. */
export const TRACE_RUNNING = {
  ...TRACE,
  usage: { ...TRACE.usage, complete: false, endedAt: null, observedAt: new Date(TRACE_AT.getTime() + 1500).toISOString() },
  page: { ...TRACE.page, inFlight: true },
};
/** learn-usage 05: a third request of the worker, on the other model (the `agents.usage` fixtures below). */
export const RU = "dddddddd-0000-4000-8000-000000000004";
const usageOf = (model, extra = {}) => ({ ...USAGE, model, ...extra });
/** learn-usage 05: the usage across a worker's requests — two requests on zai/glm-5.4 (1 000 tokens, 0.02 each) and
 *  one on zai/glm-4.7 (500 tokens, 0.05, the last request's context), cost known on one basis, `partial: null`,
 *  `sum.complete: true`. `agentsApp({ usageList })` swaps it; a suite swaps per page load through `tui.answer`. */
export const USAGE_LIST = {
  workerId: W,
  requests: [
    { requestId: R1, startedAt: at(100), endedAt: at(190), usage: usageOf("zai/glm-5.4", { totalTokens: 1_000, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } }), reason: null },
    { requestId: R2, startedAt: at(200), endedAt: at(290), usage: usageOf("zai/glm-5.4", { totalTokens: 1_000, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } }), reason: null },
    { requestId: RU, startedAt: at(300), endedAt: at(390), usage: usageOf("zai/glm-4.7", { totalTokens: 500, cost: { total: 0.05, basis: "pi-price-table", fromProvider: false }, contextUsed: 400_000 }), reason: null },
  ],
  sum: { ...USAGE, model: "zai/glm-4.7", turns: 6, totalTokens: 2_500, cost: { total: 0.09, basis: "pi-price-table", fromProvider: false }, contextUsed: 400_000, contextLimit: 1_000_000 },
  partial: null,
};
/** learn-usage 05: the same read with a request nothing could be read from — one row `usage: null` whose reason is
 *  `no_proof`, counted by `partial`; the sum is over the readable request alone and is therefore incomplete. */
export const USAGE_LIST_PARTIAL = {
  workerId: W,
  requests: [
    { requestId: R1, startedAt: at(100), endedAt: at(190), usage: usageOf("zai/glm-5.4", { totalTokens: 1_000, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } }), reason: null },
    { requestId: R2, startedAt: at(200), endedAt: null, usage: null, reason: "no_proof" },
  ],
  sum: { ...USAGE, model: "zai/glm-5.4", totalTokens: 1_000, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false }, complete: false },
  partial: { requests: 1, reason: "no_proof" },
};
const history = { events: [{ at: T0, kind: "spawn", mode: "advisor", role: "advisor", profile: null }], handoffs: [
  { workflowId: "wf1", workerId: W, eventId: "e1", at: at(10), phase: "dispatched", origin: "cli", fromId: "parent:start", toId: `worker:${W}`, requestId: R2, forced: false },
  { workflowId: "wf1", workerId: W, eventId: "e2", at: at(20), phase: "replied", origin: "cli", fromId: `worker:${W}`, toId: "parent:start", requestId: R2, forced: false },
] };

const row = (requestId, extra = {}) => ({
  requestRef: { workflowId: "wf1", workerId: W, requestId }, asOf: T0 + 999_000, startedAt: T0 + 200_000, endedAt: T0 + 290_000, outcome: "reply", mode: "advisor", role: "advisor",
  delivery: { phase: "accepted", outcome: "reply", acceptedAt: T0 + 300_000 }, verdict: null,
  proof: { status: "verified", headSha: HEAD, headMatch: true, reportHash: HASH, exit: 0, source: "attach" }, candidateSha: HEAD, dirtyAtEnd: false, worktreeRef: { branch: "main" }, retired: false, ...extra,
});
export const REVIEW = {
  rows: [row(R1, { startedAt: T0 + 100_000, verdict: { decision: "accept", note: "scoped as asked", at: T0 + 350_000, by: "parent" } }), row(R2)],
  nextCursor: null, sourceState: { reports: 2, skipped: 1, live: 1, since: "0.11.0" },
};

const step = (over) => ({ durationMs: 12, expected: null, observed: null, note: null, facts: {}, ...over });
const COMMIT = "101a7193c0d61f0c0c6f2c5b1c8e3b9a2d4f6a70";
export const RELEASE_ID = "rel_101a719_0.17.0";
const releaseRecord = whitelistReleaseRecord({
  schema: "herdgate.release-proof.v1", releaseId: RELEASE_ID,
  repo: { origin: "https://github.com/baphuongna/herdgate.git", commit: COMMIT, tag: "v0.17.0", package: "@bom0792/herdgate", version: "0.17.0" },
  firstRecordedAt: "2026-12-09T00:00:00.000Z", updatedAt: "2026-12-09T00:10:00.000Z",
  steps: [
    step({ step: "bump", status: "pass", at: "2026-12-09T00:00:00.000Z", expected: "0.17.0", observed: "0.17.0", source: { kind: "git", ref: COMMIT } }),
    step({ step: "tag", status: "pass", at: "2026-12-09T00:01:00.000Z", expected: COMMIT, observed: COMMIT, source: { kind: "git", ref: "v0.17.0" } }),
    step({ step: "package", status: "fail", at: "2026-12-09T00:02:00.000Z", expected: "exit 0; 0 fail", observed: "exit 1; 2 fail", source: { kind: "suite", ref: "root-unit" } }),
  ],
  deploys: [],
});
if (releaseRecord === null) throw new Error("the release fixture is not a valid record");

/** The three panes the board shows: one needs you, one runs, one finished. */
export const PANES = [
  { address: "t1", name: "Build agent", status: { state: "blocked", msg: "Allow npm test? (y/n)", app: "pi" } },
  { address: "t2", name: "Docs agent", status: { state: "working", app: "pi" } },
  { address: "t3", name: "Lint agent", status: { state: "done", app: "pi" } },
];

const PANES_TUI = [{ pane_id: "start", label: "Start pane" }, { pane_id: "same", label: "TUI target" }].map((pane) => ({ ...pane, workspace_id: "w", tab_id: "t" }));

/** Starts the app; `calls` records every rpc of both backends by name, `app.hc` is the hc backend. `tui.answer`, when it
 *  returns something other than undefined for a tui call, answers it instead of the fixture (a suite changes a reply). */
export async function agentsApp({ scope = "act", workers = [worker], review = REVIEW, releases = [releaseRecord], panes = PANES, usage = USAGE, trace = TRACE, usageList = USAGE_LIST } = {}) {
  const tuiAnswer = { answer: null };
  const report = { ...REPORT, usage };
  let hcBackend;
  const calls = [];
  const app = await startApp({
    fixture: "fake",
    scope,
    seed: (hc) => {
      hcBackend = hc;
      hc.rpcHandler = (method, params) => {
        calls.push({ backend: "hc", method, params });
        return method === "terminal.list" ? { machines: [{ id: "local", name: "This PC", state: "connected", target: "local" }], terminals: panes.map((pane) => ({ ...pane, on: "local" })) } : null;
      };
    },
    seedTui: (tui) => {
      tui.rpcHandler = (method, params) => {
        calls.push({ backend: "tui", method, params });
        const own = tuiAnswer.answer?.(method, params);
        if (own !== undefined) return own;
        switch (method) {
          case "session.snapshot": return { snapshot: { focused_pane_id: "start", panes: PANES_TUI, agents: [], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }] } };
          case "pane.read": return { text: "Output\r\n$ " };
          case "agents.list": return { online: true, workers };
          case "agents.report": return report;
          case "agents.timeline": return trace;
          case "agents.usage": return usageList;
          case "agents.history": return history;
          case "agents.review": return review;
          case "worktree.list": return { worktrees: [{ path: "/repo/app-main", label: "app-main", branch: "main", repo_key: "app", repo_name: "app", is_linked_worktree: false }] };
          case "git.diffRange": return { baseSha: BASE, candidateSha: HEAD, text: "diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old line\n+new line\n", truncated: false };
          case "release.list": return { ok: true, records: releases.map((record) => summarizeRelease(record)), nextCursor: null, skipped: 0, source: releases.length === 0 ? "missing" : "store" };
          case "release.read": {
            const found = releases.find((record) => record.releaseId === params?.releaseId);
            return found === undefined ? { ok: false, error: "not_found" } : { ok: true, record: { ...found, status: releaseStatusOf(found) } };
          }
          default: return null;
        }
      };
    },
  });
  return { app, calls, hc: hcBackend, tui: tuiAnswer, url: app.url, close: () => app.close() };
}

export const waitFor = async (page, selector, ms = 15000) => {
  for (let waited = 0; waited < ms; waited += 150) {
    if (await page.eval((s) => document.querySelector(s) !== null, selector)) return;
    await delay(150);
  }
  throw new Error(`timed out waiting for ${selector}`);
};
export const count = (page, selector) => page.eval((s) => document.querySelectorAll(s).length, selector);
export const text = (page, selector) => page.eval((s) => document.querySelector(s)?.textContent ?? null, selector);

/** Click the first element whose text matches (buttons, tabs): the base segmented control has no per-option testid. */
export const clickText = (page, label, scope = "body") => page.eval((word, root) => {
  const el = [...document.querySelector(root).querySelectorAll("button,[role=radio],[role=tab]")].find((node) => node.textContent.trim().startsWith(word));
  if (!el) throw new Error(`no control "${word}"`);
  el.click();
}, label, scope);

/** Type into the (React-controlled) input inside `selector`. */
export const typeInto = (page, selector, value) => page.eval((sel, v) => {
  const el = document.querySelector(`${sel} input, input${sel}`) ?? document.querySelector(sel);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, selector, value);

/** Contrast ratio (WCAG) of the text colour of `selector` over the first opaque background above it. */
export const contrastOf = (page, selector) => page.eval((sel) => {
  const el = document.querySelector(sel);
  const parse = (value) => value.match(/[\d.]+/g).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const fg = parse(getComputedStyle(el).color);
  let node = el, bg = [255, 255, 255];
  for (; node; node = node.parentElement) { const color = getComputedStyle(node).backgroundColor; const parts = parse(color); if (parts.length === 3 || parts[3] > 0.9) { bg = parts; break; } }
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
}, selector);

// Sets the theme with transitions switched off: the kit eases `background-color` over 140 ms and a headless tab that
// is not painting never finishes the ease, so a shot taken right after showed a half-dark input in light mode.
export const theme = (page, value) => page.eval((v) => {
  if (!document.getElementById("hv-no-transition")) {
    const style = document.createElement("style");
    style.id = "hv-no-transition";
    style.textContent = "*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }";
    document.head.appendChild(style);
  }
  document.documentElement.dataset.theme = v;
}, value);
