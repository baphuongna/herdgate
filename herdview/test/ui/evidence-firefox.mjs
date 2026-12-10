// node test/ui/evidence-firefox.mjs <isolated build>
// O7-4a (02-design-evidence.md §3.1, §3.3, §7): the Subagents detail shows the evidence of ONE request.
// Fixture: one worker, three requests — R3 (current) verified, R2 partial with a skipped suite and its
// reason, R1 with no verification whose report answers 300 ms LATE. Checked on desktop (1440×900) and
// on the phone preset (390×740, coarse): the panel of R3 reads "Verified at <sha>"; picking R2 leaves
// no word of R3 and names the skipped suite and its reason; picking R1 then at once R3, the late R1
// report never shows; every control is ≥ 44×44 on the phone; nothing scrolls sideways; text contrast
// ≥ 4.5:1 in both themes; no page error; nothing is written to any backend.
// O7-4b (02-design-evidence.md §3.2, 02-design-delegate.md §5, §7): after the metrics come the request's
// timeline (`agents.timeline`, read lazily once, "More" follows the source cursor forward only; R2 has
// `no_proof`, R1's trace answers 300 ms late and must never show under R3, R0's source answers for
// another request and is refused) and the handoff lanes drawn from `history.handoffs` (16 edges modelled
// on the real 19-edge worker: 4 requests, 3 `resumed`, one `taken_over` to an unknown id; the old
// requests' `accepted` has no time and is flagged). Phone: Report | Evidence | Timeline, each 44×44,
// the timeline read only once its tab is chosen, lanes stacked under it.
// O9-1 (O9-review-core.md §3, 02-design-review.md §3.3): the DiffProof sheet — the base → candidate diff of the
// selected request, in the one worktree holding its branch (fixture `worktree.list` + `git.diffRange`, the adapter
// bypassed): read only when the sheet opens, closed when the request changes, both full SHAs readable, a cut patch
// said to be cut (never "clean"), a request whose branch no worktree holds shows one reason line and asks for no
// diff; on the phone the sheet stacks over the detail sheet at 44×44 with nothing scrolling sideways and Esc closing
// only the diff.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { AdapterError } from "../../adapter/types.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const shots = process.env.HV_EVIDENCE_SHOTS;
// The O7-4b step writes shots before the first mkdir below: the folder is made here, once.
if (shots) await mkdir(shots, { recursive: true });

const W = "3f2a91c1-1111-4111-8111-111111111111";
const R0 = "99999999-0000-4000-8000-000000000000";   // a report the plugin cannot read (gone file): an error, never a fallback
const R1 = "aaaaaaaa-0000-4000-8000-000000000001";
const R2 = "bbbbbbbb-0000-4000-8000-000000000002";
const R3 = "cccccccc-0000-4000-8000-000000000003";
const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const MOVED = "131dccad4d1e0b6d0e5f4a3b2c1d0e9f8a7b6c5d";
// O9-1 (DiffProof): commit lúc R3 bắt đầu — khác HEAD để có một patch thật giữa base → candidate.
const BASE = "e4c2d1b0a3f5e6d7c8b9a0f1e2d3c4b5a6978869";
const HASH_R3 = `sha256:${"3".repeat(64)}`;
const HASH_R2 = `sha256:${"2".repeat(64)}`;
const HASH_OTHER = `sha256:${"9".repeat(64)}`;   // worker.evidence's hash: not this request's — must not paint green
const PARENT = "parent:term_5294c291", SELF = `worker:${W}`, STRANGER = "worker:deadbeef-0000-4000-8000-0000000000ff";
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
    retirement: null, retiredBy: null, autoRetireAt: null, autoRetireHeld: null, retry: null, verdict: null, tree: { branch: "main", headAtStart: BASE, headAtEnd: HEAD, dirtyAtEnd: false },
    verification: { status: "verified", source: "attach", headSha: HEAD, headMatch: true, reportHash: HASH_R3, exit: 0, summary: summary(2, 0), findings: [] } },
};
// A second worker in the same pane, in another workflow, waiting for a permission: the tree's one
// "Needs you" badge, and a node with no evidence (no ring). It answers no report, so the desktop steps
// that read R3 are unaffected.
const WAITER = "7c1d0000-0000-4000-8000-000000000009";
const waiter = {
  ...worker, id: WAITER, workflowId: "wf2", mode: "handoff", role: "handoff", status: "blocked", createdAt: T0 + 1000,
  evidence: null, branch: null,
  request: { id: "dddddddd-0000-4000-8000-000000000004", phase: "working", startedAt: T0 + 1000, outcome: null, errorClass: null, resetAt: null,
    model: null, delivery: null, waiting: null, retirement: null, retiredBy: null, autoRetireAt: null, autoRetireHeld: null, retry: null, verdict: null, tree: null, verification: null },
};
const history = { events: [
  { at: T0, kind: "spawn", mode: "advisor", role: "advisor", profile: null },
  { at: T0 + 500, kind: "request", requestId: R0, current: false, endedAt: T0 + 900, phase: "settled", outcome: "reply" },
  { at: T0 + 1000, kind: "request", requestId: R1, current: false, endedAt: T0 + 90_000, phase: "settled", outcome: "reply" },
  { at: T0 + 100_000, kind: "request", requestId: R2, current: false, endedAt: T0 + 190_000, phase: "settled", outcome: "reply" },
  { at: T0 + 200_000, kind: "request", requestId: R3, current: true, endedAt: T0 + 290_000, phase: "settled", outcome: "reply" },
], handoffs: handoffs() };

// Handoff edges as the plugin joins them (plugin/agents/server/handoffs.mjs): R3 dispatched→replied→accepted;
// R2 also closed; R1 dispatched only (its request ended: no `replied` edge → not confirmed); R0 waits
// with `parent_gone`; three `resumed` at worker level; `taken_over` to and from an id `agents.list` does not know.
function handoffs() {
  const edge = (phase, requestId, fromId, toId, extra = {}) => ({ eventId: `${phase}:${extra.at ?? "-"}:${requestId ?? "-"}`, workflowId: "wf1", workerId: W, requestId, fromId, toId, phase, at: at(0), origin: "plugin", waiting: null, outcome: null, note: null, reason: null, forced: false, ...extra });
  const m = (min) => at(min * 60);
  return [
    edge("resumed", null, PARENT, SELF, { at: m(1), origin: "cli", note: "resume" }),
    edge("dispatched", R0, PARENT, SELF, { at: m(2), origin: "cli" }),
    edge("replied", R0, SELF, PARENT, { at: m(2.5), outcome: "reply" }),
    edge("dispatched", R1, PARENT, SELF, { at: m(3), origin: "cli" }),
    edge("resumed", null, PARENT, SELF, { at: m(4), origin: "cli", note: "restore" }),
    edge("dispatched", R2, PARENT, SELF, { at: m(5), origin: "cli" }),
    edge("replied", R2, SELF, PARENT, { at: m(6), outcome: "reply" }),
    edge("closed", R2, SELF, PARENT, { at: m(7), origin: "cli", reason: "retire" }),
    edge("resumed", null, PARENT, SELF, { at: m(8), origin: "cli", note: "send" }),
    edge("dispatched", R3, PARENT, SELF, { at: m(200), origin: "cli" }),
    edge("replied", R3, SELF, PARENT, { at: m(290), outcome: "reply" }),
    edge("accepted", R3, SELF, PARENT, { at: m(291) }),
    edge("taken_over", null, SELF, STRANGER, { at: m(295), origin: "cli" }),
    edge("taken_over", null, STRANGER, SELF, { at: m(296), origin: "auto" }),
    edge("delivery_waiting", R0, SELF, PARENT, { at: null, waiting: "parent_gone" }),
    edge("accepted", R2, SELF, PARENT, { at: null }),
  ];
}

// Timeline pages as the plugin returns them (plugin/agents/server/run-trace.mjs): ids, times, tool names,
// statuses only; the prompt's parent is the lineage entry before the request; one tool fails, one is
// still running (no end, no duration → "unknown", never 0); page 2 behind the cursor `next`.
const ev = (eventId, kind, extra = {}) => ({ eventId, kind, role: null, toolName: null, status: "ok", startAt: at(210), endAt: at(210.5), durationMs: 500, parentEventId: null, detailRef: `transcript.jsonl#${eventId}`, ...extra });
const page1 = { events: [
  ev("ev-prompt", "message", { role: "user", startAt: at(210), endAt: at(210.012), durationMs: 12, parentEventId: "4992c3d9-0000-4000-8000-000000000000" }),
  ev("ev-turn1", "message", { role: "assistant", startAt: at(211), endAt: at(213), durationMs: 2000, parentEventId: "ev-prompt" }),
  ev("ev-tool-read", "tool", { role: "toolResult", toolName: "read", startAt: at(211.5), endAt: at(211.6), durationMs: 100, parentEventId: "ev-turn1" }),
  ev("ev-compact", "compaction", { startAt: at(214), endAt: at(214.1), durationMs: 100, tokensBefore: 180000 }),
], next: "ev-turn2", truncated: false, inFlight: false };
const page2 = { events: [
  ev("ev-turn2", "message", { role: "assistant", startAt: at(215), endAt: at(220), durationMs: 5000, parentEventId: "ev-prompt" }),
  ev("ev-tool-bash", "tool", { role: "toolResult", toolName: "bash", status: "error", startAt: at(215.5), endAt: at(216), durationMs: 500, parentEventId: "ev-turn2" }),
  ev("ev-tool-long", "tool", { role: "toolResult", toolName: "write", status: "running", startAt: at(216), endAt: null, durationMs: null, parentEventId: "ev-turn2" }),
  ev("ev-model", "model_change", { startAt: at(221), endAt: at(221), durationMs: 0, model: "zai/glm-5.3" }),
], next: null, truncated: true, inFlight: true };
const trace = (requestId, page, extra = {}) => ({ requestId, workflowId: "wf1", workerId: W, usage: { ...usage(2), observedAt: at(330) }, reason: null, page, ...extra });
const traces = {
  [R3]: { first: trace(R3, page1), more: trace(R3, page2) },
  [R2]: trace(R2, { events: [], next: null, truncated: false, inFlight: false }, { reason: "no_proof", usage: null }),
  // R1's page 2 is a page the source could not read (`reason`, no events): said under the rows of page 1.
  [R1]: { first: trace(R1, { events: [ev("ev-r1", "tool", { role: "toolResult", toolName: "R1-ONLY-TOOL", parentEventId: "4992c3d9-0000-4000-8000-000000000000" })], next: "ev-r1", truncated: false, inFlight: false }),
    more: trace(R1, { events: [], next: null, truncated: false, inFlight: false }, { reason: "busy", usage: null }) },
  // R0's source answers for R3: a mismatch, refused, nothing of it drawn.
  [R0]: trace(R3, page1),
};
const reports = {
  [R3]: { requestId: R3, phase: "settled", outcome: "reply", reply: "R3 REPLY TEXT: the panel is wired.", truncated: false, errorClass: null, progress: null, verdict: null,
    verification: proof(R3, "verified", HASH_R3, { suites: [suite("roster"), suite("fleet")] }), tree: { branch: "main", headAtStart: BASE, headAtEnd: HEAD, dirtyAtEnd: false }, usage: usage(2) },
  [R2]: { requestId: R2, phase: "settled", outcome: "reply", reply: "R2 REPLY TEXT: partial run.", truncated: true, errorClass: null, progress: null, verdict: null,
    verification: proof(R2, "partial", HASH_R2, { headMatch: true, suites: [suite("roster"), suite("fleet"), suite("terminal-real", { status: "skipped", exit: null, durationMs: null, skipKind: "real_fixture", reason: null }), suite("s6-rpc-count", { status: "skipped", exit: null, durationMs: null, skipKind: "selected", reason: "not selected (--only)" })] }),
    tree: { branch: "handoff/r2", headAtStart: MOVED, headAtEnd: MOVED, dirtyAtEnd: false }, usage: usage(1, { model: "zai/glm-5.3", thinking: "low" }) },
  [R1]: { requestId: R1, phase: "settled", outcome: "reply", reply: "R1 REPLY TEXT: never under another request's name.", truncated: false, errorClass: null, progress: null, verdict: null, verification: null, tree: null, usage: null },
};

// ---- O9-1 (DiffProof): worktree inventory và các đáp án `git.diffRange` của backend giả ----
// Adapter thật bị bypass (FakeBackend tui): đây là dạng phẳng adapter sẽ gửi sau khi resolve SHA.
// Chỉ MỘT worktree, nhánh `main`: R3 ghim được; R2 (nhánh `handoff/r2`) không có worktree khớp.
const WORKTREE = { path: "/repo/app-main", label: "app-main", branch: "main", repo_key: "app", repo_name: "app", is_linked_worktree: false };
const PATCH_R3 = "diff --git a/src/lib/answer.ts b/src/lib/answer.ts\nindex 1111111..2222222 100644\n--- a/src/lib/answer.ts\n+++ b/src/lib/answer.ts\n@@ -1,2 +1,3 @@\n keep\n-old line\n+new line\n+DP-ADDED-LINE\n";
// Một kịch bản `truncated` nói "không khẳng định đủ": lần hỏi thứ hai của cùng cặp (sau khi đóng và mở lại) trả bản cắt.
const TRUNCATED_PATCH = "diff --git a/src/lib/wide.ts b/src/lib/wide.ts\n@@ -0,0 +1,2 @@\n+DP-TRUNCATED-BODY\n+another line\n";
const RANGES = new Map([
  [`${BASE}:${HEAD}`, { baseSha: BASE, candidateSha: HEAD, text: PATCH_R3, truncated: false }],
]);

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
  let moreAsks = 0;
  let rangeAsks = 0;
  tui.rpc = async (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot" ? { snapshot: { focused_pane_id: "start", panes, agents: panes.map((pane) => ({ ...pane, agent: "pi", terminal_title: pane.label, terminal_title_stripped: pane.label })), workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }] } }
      : method === "pane.read" ? { text: "Output\r\n$ " } : {};
    // The base rpc records every call (the suite asserts on them); the agents.* answers replace its result.
    const recorded = rpc(method, params, scope);
    // O9-1: Herdr's own worktree list (read when the detail opens) and the base→candidate diff the adapter would send.
    if (method === "worktree.list") return { worktrees: [WORKTREE] };
    if (method === "git.diffRange") {
      const key = `${params.baseSha}:${params.candidateSha}`;
      const answer = RANGES.get(key);
      if (!answer) throw new Error("no such range");
      // The second ask of the same pair answers with a cut patch: the sheet must say so, never "clean";
      // the third fails the way the adapter does (git's own words under a code); the fourth answers for
      // ANOTHER pair (SHAs moved since the pin): said, and its patch is never drawn as the pinned pair.
      const ask = rangeAsks++;
      if (ask === 1) return { ...answer, text: TRUNCATED_PATCH, truncated: true };
      if (ask === 2) throw new AdapterError("git_failed", "fatal: bad revision '595dceb1^{commit}'");
      if (ask === 3) return { baseSha: MOVED, candidateSha: HEAD, text: "+DP-FOREIGN-PAIR-NEVER-DRAWN\n", truncated: false };
      return answer;
    }
    if (method === "agents.list") return { online: true, workers: [worker, waiter] };
    if (method === "agents.history") return history;
    if (method === "agents.report") {
      // R1's report is slow: it lands after a later, faster read of R3.
      if (params.requestId === R1) await new Promise((done) => setTimeout(done, 300));
      if (!(params.requestId in reports)) throw new Error("no such report");
      return reports[params.requestId];
    }
    if (method === "agents.timeline") {
      // R1's trace is slow too: it lands after a later, faster read of R3.
      if (params.requestId === R1) await new Promise((done) => setTimeout(done, 300));
      const t = traces[params.requestId];
      if (!t) throw new Error("no such trace");
      if ("first" in t && params.cursor) {
        // R3's first "More": the source no longer knows the cursor ("read again from the start", run-trace.mjs); later ones answer 300 ms late.
        if (params.requestId === R3 && moreAsks++ === 0) throw new Error("Unknown cursor ev-turn2: no such event in this request's timeline (the request or the file changed); read again from the start");
        await new Promise((done) => setTimeout(done, 300));
        return t.more;
      }
      return "first" in t ? t.first : t;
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
// ---- O7-4b: the request timeline and the handoff lanes ----
const TL = '[data-testid="run-timeline"]';
const LANES = '[data-testid="handoff-lanes"]';
const waitStatus = (page, sel, status, ms = 6000) => page.until((sel, s) => document.querySelector(sel)?.getAttribute("data-status") === s, `${sel} reads ${status}`, ms, sel, status);
const timelineCalls = (tui) => tui.rpcCalls.filter((call) => call.method === "agents.timeline").map((call) => call.params);
const sectionText = (page, sel) => page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", sel);
const statusOf = (page, sel) => page.eval((sel) => document.querySelector(sel)?.getAttribute("data-status") ?? null, sel);
/** One timeline row as drawn: its indent level, whether a duration bar is drawn, the status word and the detail text. */
const row = (page, eventId) => page.eval((eventId) => {
  const el = document.querySelector(`[data-testid="timeline-events"] [data-event-id="${eventId}"]`);
  return el ? { depth: el.getAttribute("data-depth"), bar: !!el.querySelector(".hv-tl__bar"), status: el.querySelector(".hv-tl__status")?.textContent ?? null, detail: el.querySelector(".hv-tl__detail")?.textContent ?? "", unbound: el.hasAttribute("data-unbound") } : null;
}, eventId);
const lanesOfDom = (page) => page.eval((sel) => {
  const el = document.querySelector(sel);
  return {
    status: el?.getAttribute("data-status") ?? null, unlinked: el?.hasAttribute("data-unlinked") ?? false,
    lanes: [...(el?.querySelectorAll('[data-testid="handoff-lane"]') ?? [])].map((lane) => ({ kind: lane.getAttribute("data-lane"), edges: lane.querySelectorAll('[data-testid="handoff-edge"]').length, unknown: lane.querySelectorAll("[data-unknown-time]").length })),
    text: el?.innerText.replace(/\s+/g, " ") ?? "",
  };
}, LANES);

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

// ---- O9-1 (DiffProof): the base → candidate diff of the selected request, pinned by its branch ----
const DP = '[data-testid="diff-proof"]';
const DP_SHEET = '[data-testid="diff-proof-sheet"]';
const rangeCalls = (tui) => tui.rpcCalls.filter((call) => call.method === "git.diffRange").map((call) => call.params);
const dpText = (page) => page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", DP);
const dpState = (page) => page.eval((sel) => {
  const el = document.querySelector(sel);
  return { present: !!el, open: !!document.querySelector('[data-testid="diff-proof-sheet"]'), loading: !!el?.querySelector('[data-testid="diff-proof-loading"]'), error: !!el?.querySelector('[data-testid="diff-proof-error"]'), changed: !!el?.querySelector('[data-testid="diff-proof-changed"]'), truncated: !!el?.querySelector('[data-testid="diff-proof-truncated"]'), empty: !!el?.querySelector('[data-testid="diff-proof-empty"]'), dirty: !!el?.querySelector('[data-testid="diff-proof-dirty"]'), offline: !!el?.querySelector('[data-testid="diff-proof-offline"]') };
}, DP);
/** The two SHAs as drawn in the header row (`@7 → @7`) and the full ones in `<code title>`. */
const dpShas = (page) => page.eval((sel) => ({
  head: document.querySelector(`${sel} [data-testid="diff-proof-head"]`)?.textContent ?? null,
  full: [...document.querySelectorAll(`${sel} [data-testid="diff-proof-full"] code`)].map((code) => [code.textContent, code.getAttribute("title")]),
}), DP_SHEET);
/** Open the sheet the way a person does (the opener focused, as a pointer or Tab press leaves it) and wait for its patch. */
const openDiff = async (page) => {
  await page.eval(() => document.querySelector('[data-testid="diff-proof-open"]')?.focus());
  await page.click('[data-testid="diff-proof-open"]');
  await page.until((sel) => document.querySelector(sel)?.querySelector(".ui-codec__code") != null, "the diff sheet shows the patch", 6000, DP);
};
const closeDiff = async (page) => {
  await page.key("\uE00C");
  await page.until(() => !document.querySelector('[data-testid="diff-proof-sheet"]'), "the diff sheet is gone", 4000);
};
const DP_ROOT = ".hv-dp, .hv-ev__diff";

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
  assert.ok(!seen.some((text) => /R1-ONLY-TOOL/.test(text)), "R1's late trace never appears under R3 either");
  assert.ok(seen.at(-1).includes(stays), "R3's own evidence is what stays");
}

const browser = await firefox({ preset: "desktop" });
try {
  // ---------------- desktop 1440×900, fine pointer, read scope ----------------
  step("desktop: open Subagents and the worker");
  const { hc, tui, bridge, page } = await open(browser, "read", { width: 1440, height: 900 });
  await openSubagentsDesktop(page);
  step("desktop: the tree draws only what agents.list carries — one check ring, 'Needs you' only where it waits, the branch and commit the source named, and one Tab stop for the whole tree");
  // The fixture's one worker settled at R3 with `verification.summary {pass: 2, skipped: 0}` and a request
  // tree: the ring counts 2 of 2, and the branch/commit come from `request.tree`, never from `worker.evidence`.
  const tree = await page.eval(() => {
    const root = document.querySelector('[data-testid="subagents-tree"]');
    const worker = root.querySelector('.ui-agtc__node[data-clickable][data-depth="1"]');
    return {
      rings: [...root.querySelectorAll('.ui-agtc__node .hv-agt-check')].map((ring) => ({ label: ring.getAttribute("aria-label"), bad: ring.hasAttribute("data-bad") })),
      counts: [...root.querySelectorAll('.hv-agt-check-row__text')].map((el) => el.textContent),
      needs: [...root.querySelectorAll('.hv-agt-needs')].map((el) => el.textContent),
      facts: [...worker.querySelectorAll('.hv-agt-fact')].map((el) => ({ kind: el.dataset.kind, text: el.textContent.trim(), title: el.getAttribute("title") })),
      // No step list and no per-step time bars: `Subagent` has only `createdAt`, and the timeline is read on its own.
      steps: root.querySelectorAll("ol, li, .hv-tl__bar, .hv-tl__list").length,
      tabStops: [...root.querySelectorAll('.ui-agtc__node[data-clickable]')].map((node) => node.tabIndex).filter((value) => value === 0).length,
      nodes: root.querySelectorAll('.ui-agtc__node[data-clickable]').length,
    };
  });
  assert.deepEqual(tree.rings.map((ring) => ring.label), ["2/2", "2/2"], "the pane answers with its workers' evidence, and the worker with its own");
  assert.deepEqual(tree.counts, ["2/2", "2/2"], "the number is the summary's pass over its total");
  assert.deepEqual(tree.rings.filter((ring) => ring.bad), [], "nothing failed in the fixture: no red ring");
  assert.deepEqual(tree.needs, ["Needs you"], "only the worker that waits carries the badge — its status word, not a second sentence");
  assert.deepEqual(tree.facts.map((fact) => fact.kind), ["branch", "head", "report"], `only the facts the source named: ${JSON.stringify(tree.facts)}`);
  assert.equal(tree.facts[0].text, "Branch main");
  // The report hash here is the REQUEST's (R3's), cut for the row and whole in the title — not worker.evidence's.
  assert.equal(tree.facts[2].title, HASH_R3);
  assert.ok(!tree.facts.some((fact) => fact.title === HASH_OTHER), "worker.evidence's hash never reaches the row");
  assert.equal(tree.facts[1].text, `Commit ${HEAD.slice(0, 7)}`, "the request's own headAtEnd, not worker.evidence's");
  assert.equal(tree.facts[1].title, HEAD, "the whole sha in the title");
  assert.equal(tree.steps, 0, "no steps and no time bars: agents.list carries neither");
  assert.equal(tree.tabStops, 1, `one Tab stop for the whole tree, not one per node: ${tree.nodes} nodes, ${tree.tabStops} stops`);
  assert.equal(tree.nodes, 3, "the pane, the settled advisor and the waiting handoff are all drawn");
  // ↑ ↓ walk the nodes and move the one Tab stop with the focus; Home and End go to the ends.
  await page.eval(() => document.querySelector('[data-testid="subagents-tree"] .ui-agtc__node[data-clickable]')?.focus());
  const walk = async (key) => page.eval((k) => {
    const root = document.querySelector('[data-testid="subagents-tree"]');
    const at = document.activeElement;
    at.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    return { focus: document.activeElement === at ? "same" : (document.activeElement?.querySelector?.(".ui-agtc__name")?.textContent ?? null), stops: [...root.querySelectorAll('.ui-agtc__node[data-clickable]')].filter((node) => node.tabIndex === 0).length };
  }, key);
  const down = await walk("ArrowDown");
  assert.equal(down.focus, "Advisor · 3f2a", `↓ moves the focus to the next node: ${JSON.stringify(down)}`);
  assert.equal(down.stops, 1, "still exactly one Tab stop after moving");
  assert.equal((await walk("Home")).focus, "Start pane · start", "Home goes to the first node (the pane, named by its terminal)");
  await walk("End");
  assert.equal(await page.eval(() => document.activeElement?.querySelector?.(".ui-agtc__name")?.textContent), "Handoff · 7c1d", "End goes to the last");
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

  step("desktop: after the metrics — R3's timeline (one lazy read, children under parents, no 0 for a missing duration) and the handoff lanes from history");
  await waitStatus(page, TL, "ready");
  await page.until((sel) => (document.querySelector(sel)?.querySelectorAll('[data-testid="handoff-edge"]').length ?? 0) > 0, "the lanes are drawn", 6000, LANES);
  const order = await page.eval(() => {
    const detail = document.querySelector('[data-testid="subagents-detail"]');
    const y = (sel) => detail.querySelector(sel)?.getBoundingClientRect().top ?? Infinity;
    return { metrics: y('[data-testid="run-metrics"]'), timeline: y('[data-testid="run-timeline"]'), lanes: y('[data-testid="handoff-lanes"]'), readOnly: y(".hv-a4-note") };
  });
  assert.ok(order.metrics < order.timeline && order.timeline < order.lanes && order.lanes < order.readOnly, `metrics, then the timeline, then the lanes, then the rest: ${JSON.stringify(order)}`);
  assert.deepEqual(timelineCalls(tui), [{ id: W, requestId: R3, limit: 50 }], "the timeline is read once for the request when the panel opens, 50 per page");
  let tl = await sectionText(page, TL);
  assert.ok(/request timeline cccccccc/i.test(tl) && tl.includes("Source: the worker's Pi transcript, read"), tl.slice(0, 200));
  assert.ok(tl.includes("tool · read") && tl.includes("context compaction") && tl.includes("180,000 tokens before") && !tl.includes("tool · bash"), `page 1 only: ${tl.slice(0, 400)}`);
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.textContent.trim(), '[data-testid="timeline-git"]'), "Git of this request: main e4c2d1b0 → 595dceb1 · the tree was clean", "the Git context is text from the request's own tree (O9-1: R3 starts at another commit than it ends)");
  assert.deepEqual([await row(page, "ev-prompt"), await row(page, "ev-tool-read")], [
    { depth: "0", bar: true, status: null, detail: "12 ms", unbound: false },
    { depth: "1", bar: true, status: null, detail: "100 ms", unbound: false },
  ], "the prompt is a root (its parent is the lineage before the request, not flagged); the tool sits one level under its turn with a bar");
  // The source refuses a cursor it no longer knows (run-trace.mjs: "read again from the start"): the rows already read stay, the failure is said (the backend's own words stay in the herdview log by the adapter's policy), and no dead More button remains.
  await page.click('[data-testid="timeline-more"]');
  await page.until((sel) => !!document.querySelector(sel), "the refused cursor is said", 6000, '[data-testid="timeline-error"]');
  tl = await sectionText(page, TL);
  assert.ok(tl.includes("could not be read") && tl.includes("the detail is in the herdview log") && !tl.includes("another request") && tl.includes("tool · read"), `the failure said, page 1 kept: ${tl.slice(0, 400)}`);
  assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="timeline-events"] > li').length), 4, "the rows already read stay");
  assert.equal(await page.eval((sel) => document.querySelector(sel) ?? null, '[data-testid="timeline-more"]'), null, "no dead More button while the read failed");
  assert.equal(await statusOf(page, TL), "ready");
  assert.ok(!tl.includes("Reading the timeline"), "no loading word beside a failure");
  await page.textClick("Read again", '[data-testid="timeline-error"] button');
  await page.until(() => !document.querySelector('[data-testid="timeline-error"]') && !!document.querySelector('[data-testid="timeline-more"]'), "the first page is read again and More is back", 6000);
  assert.deepEqual(timelineCalls(tui).at(-1), { id: W, requestId: R3, limit: 50 }, "Read again starts over from page 1, no cursor");
  // More is in flight (the source answers 300 ms late) when the person looks at another request and comes back: the list starts over from page 1; page 2 is never glued onto nothing.
  await page.click('[data-testid="timeline-more"]');
  await pick(page, R2);
  await pick(page, R3);
  await waitStatus(page, TL, "ready");
  await page.until(() => !!document.querySelector('[data-testid="timeline-more"]'), "page 1 is back with its More button", 6000);
  assert.ok(await page.eval((sel) => !!document.querySelector(`${sel} [data-event-id="ev-prompt"]`) && !document.querySelector(`${sel} [data-event-id="ev-turn2"]`), TL), "back on R3: page 1 from the start; the late page 2 of the earlier visit never lands alone");
  assert.deepEqual(timelineCalls(tui).slice(-2), [{ id: W, requestId: R2, limit: 50 }, { id: W, requestId: R3, limit: 50 }], "R2 from its page 1, then R3 from its page 1: no cursor carried over from the earlier visit");
  await page.click('[data-testid="timeline-more"]');
  await page.until(() => document.querySelectorAll('[data-testid="timeline-events"] > li').length === 8, "page 2 is appended", 6000);
  assert.deepEqual(timelineCalls(tui).at(-1), { id: W, requestId: R3, cursor: "ev-turn2", limit: 50 }, "More follows the source's cursor forward only");
  assert.equal(await page.eval((sel) => document.querySelector(sel) ?? null, '[data-testid="timeline-more"]'), null, "no next page: no More button");
  assert.ok(!/prev|previous|back/i.test(await page.eval((sel) => [...document.querySelectorAll(`${sel} button`)].map((b) => b.textContent).join("|"), TL)), "no backward control");
  tl = await sectionText(page, TL);
  assert.ok(tl.includes("tool · bash") && tl.includes("tool · write") && tl.includes("model change zai/glm-5.3") && tl.includes("The request is not finished") && tl.includes("The source returned only part of the events"), tl.slice(0, 600));
  const [bash, long] = [await row(page, "ev-tool-bash"), await row(page, "ev-tool-long")];
  assert.deepEqual(bash, { depth: "1", bar: true, status: "failed", detail: "500 ms", unbound: false }, "a failed tool says failed, with its measured duration");
  assert.deepEqual(long, { depth: "1", bar: false, status: "running", detail: "unknown", unbound: false }, "a running tool has no end: no bar, the duration is unknown, never 0");
  assert.ok(tl.includes("zai/glm-5.3 · 0 ms"), "a measured 0 is still 0 ms");
  let lanes = await lanesOfDom(page);
  assert.equal(lanes.status, "delivered");
  assert.equal(lanes.unlinked, true, "the takeover to an unknown id is not confirmed");
  assert.deepEqual(lanes.lanes, [{ kind: "parent", edges: 6, unknown: 0 }, { kind: "worker", edges: 8, unknown: 0 }], "R3's three edges + three resumed on both lanes, the two taken_over on the worker's alone; no invented lane for the stranger");
  assert.ok(/handoffs by current holder/i.test(lanes.text) && lanes.text.includes("Parent received the message; not a verdict") && lanes.text.includes("Handoff link not confirmed") && lanes.text.includes("taken over to deadbeef") && lanes.text.includes("taken over from deadbeef"), `each unconfirmed takeover is said in its own direction: ${lanes.text.slice(0, 400)}`);
  assert.ok(!lanes.text.includes("retire") && !lanes.text.includes("parent pane is gone"), "nothing of R2's or R0's edges under R3");

  step("desktop: a timeline step opens its own detail — every field the event carries, the place to read it again, Copy, and no invented input/output");
  // The contract carries no message text (`src/lib/protocol/subagents.ts`): the panel shows the event's own
  // fields and `detailRef`, and never parses the ref into words.
  assert.equal(await page.eval(() => document.querySelector('[data-testid="timeline-step-panel"], [data-testid="timeline-step-sheet"]')), null, "no step is open until one is picked");
  await page.click('[data-testid="timeline-events"] [data-event-id="ev-tool-bash"] .hv-tl__open');
  await page.until(() => !!document.querySelector('[data-testid="timeline-step-panel"]'), "the step opens in a panel on a wide frame", 6000);
  const stepState = await page.eval(() => {
    const panel = document.querySelector('[data-testid="timeline-step-panel"]');
    const story = [...panel.querySelectorAll('[data-testid="timeline-step-story"] > div')].map((row) => ({ field: row.dataset.field, label: row.querySelector("dt")?.textContent, value: row.querySelector("dd")?.textContent }));
    return {
      kind: panel.querySelector('[data-testid="timeline-step"]')?.dataset.kind,
      status: panel.querySelector('[data-testid="timeline-step"]')?.dataset.status,
      story,
      ref: panel.querySelector('[data-testid="timeline-step-ref"]')?.textContent ?? null,
      expanded: document.querySelector('[data-event-id="ev-tool-bash"] .hv-tl__open')?.getAttribute("aria-expanded"),
      sheet: !!document.querySelector('[data-testid="timeline-step-sheet"]'),
    };
  });
  assert.equal(stepState.kind, "tool");
  assert.equal(stepState.status, "error", "the panel is the event's own: a failed call stays failed here");
  assert.deepEqual(stepState.story.map((line) => line.field), ["eventId", "kind", "role", "toolName", "status", "startAt", "endAt", "durationMs", "parentEventId", "detailRef"], `every field the source sent, in one fixed order: ${JSON.stringify(stepState.story)}`);
  const fieldValue = (name) => stepState.story.find((line) => line.field === name)?.value;
  assert.equal(fieldValue("toolName"), "bash", "the tool's name as the source spelled it");
  assert.equal(fieldValue("durationMs"), "500 ms", "a measured duration reads as a duration, not as raw ms");
  assert.equal(fieldValue("detailRef"), "transcript.jsonl#ev-tool-bash", "the place to read it again, whole and unparsed");
  assert.equal(stepState.ref, "transcript.jsonl#ev-tool-bash");
  assert.equal(stepState.expanded, "true", "the row says it is the step that is open");
  assert.equal(stepState.sheet, false, "no sheet on a wide frame");
  // Copy takes the visible fields and nothing of the interface's own.
  await page.eval(() => { globalThis.__copied = null; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { globalThis.__copied = text; } } }); });
  await page.click('[data-testid="timeline-step-panel"] section[aria-label="What this event carries"] .hv-step__copy');
  const copied = await page.until(() => globalThis.__copied, "the copy lands", 4000);
  assert.equal(copied.split("\n")[0], "eventId: ev-tool-bash", `the copy is the field list, not an interface sentence: ${copied.slice(0, 80)}`);
  assert.ok(copied.includes("toolName: bash") && copied.includes("detailRef: transcript.jsonl#ev-tool-bash"));
  // Moving to another step keeps one panel, and it is the new step's.
  await page.click('[data-testid="timeline-events"] [data-event-id="ev-tool-long"] .hv-tl__open');
  await page.until(() => document.querySelector('[data-testid="timeline-step"]')?.dataset.status === "running", "the panel follows the step that was picked", 4000);
  const missing = await page.eval(() => [...document.querySelectorAll('[data-testid="timeline-step-story"] > div')].map((row) => row.dataset.field));
  assert.deepEqual(missing.filter((field) => ["endAt", "durationMs"].includes(field)), [], "a running call has no end and no duration: neither field is drawn, not as 0 either");
  assert.equal(await page.eval(() => document.querySelector('[data-event-id="ev-tool-bash"] .hv-tl__open')?.getAttribute("aria-expanded")), "false", "the earlier row says it is no longer the open step");
  // Picking another request closes it: no event of R3 under R2's name.
  await pick(page, R2);
  await page.until(() => !document.querySelector('[data-testid="timeline-step-panel"]'), "the step closes with its request", 6000);
  await pick(page, R3);
  await waitStatus(page, TL, "ready");
  for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, ".hv-ev--tl, .hv-ev--lanes", theme), [], `${theme}: timeline and lanes text ≥ 4.5:1`);
  if (shots) {
    // Shots are taken by scrolling the section into view here in the test only; the product never scrolls on its own.
    await page.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "start" }), TL);
    await writeFile(join(shots, "desktop-1440x900-timeline.png"), await page.screenshot());
    await page.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "end" }), LANES);
    await writeFile(join(shots, "desktop-1440x900-lanes.png"), await page.screenshot());
  }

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
  await waitStatus(page, TL, "noSource");
  tl = await sectionText(page, TL);
  assert.ok(tl.includes("No run events from this source.") && tl.includes("no_proof") && !tl.includes("tool · read"), `R2 has no proof: the reason code is said, nothing of R3 remains: ${tl.slice(0, 300)}`);
  assert.equal(await page.eval((sel) => document.querySelector(sel) ?? null, '[data-testid="timeline-more"]'), null, "nothing to page through without a source");
  assert.deepEqual(timelineCalls(tui).at(-1), { id: W, requestId: R2, limit: 50 }, "R2's timeline starts over from page 1 (no cursor carried over)");
  lanes = await lanesOfDom(page);
  assert.equal(lanes.status, "closed", "R2 is closed: said after its delivery");
  assert.ok(lanes.text.includes("Request closed (retire)"), lanes.text.slice(0, 300));
  assert.deepEqual(lanes.lanes.map((lane) => lane.unknown), [1, 1], "R2's accepted has no recorded time: flagged on both lanes, never a made-up time");
  assert.ok(lanes.text.includes("time not recorded"), lanes.text.slice(0, 400));
  for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, NEW, theme), [], `${theme}: every text of the new panel leaves ≥ 4.5:1`);
  if (shots) { await mkdir(shots, { recursive: true }); await writeFile(join(shots, "desktop-1440x900-partial.png"), await page.screenshot()); }
  await pick(page, R3);
  await waitKind(page, "verified");
  // R3 was paged to its end before this visit: coming back reads from page 1 again, never stuck on a cursor that has no next.
  await waitStatus(page, TL, "ready");
  await page.until(() => !!document.querySelector('[data-testid="timeline-more"]'), "R3's page 1 is back with More", 6000);
  assert.ok(await page.eval((sel) => !!document.querySelector(`${sel} [data-event-id="ev-prompt"]`) && document.querySelectorAll('[data-testid="timeline-events"] > li').length === 4, TL), "R3's timeline starts over at page 1, not stuck reading");
  assert.deepEqual(timelineCalls(tui).at(-1), { id: W, requestId: R3, limit: 50 }, "no cursor carried over from the visit that reached the last page");

  step("desktop: pick R1 (slow) then at once R3 — the late R1 report never shows");
  await lateR1NeverShows(page);
  await pick(page, R1);
  await waitKind(page, "unverified");
  text = await detailText(page);
  assert.ok(text.includes("R1 REPLY TEXT") && text.includes("No verification is bound to this request yet.") && text.includes("Missing evidence: verify"), text.slice(0, 300));
  assert.equal(await page.eval((sel) => document.querySelector(sel) ?? null, '[data-testid="evidence-hash"]'), null, "no hash to copy when there is no verification");
  assert.ok(text.includes("No usage data for this request."), "no usage is said, not drawn as 0");
  await page.until((sel) => /R1-ONLY-TOOL/.test(document.querySelector(sel)?.innerText ?? ""), "R1's own trace shows under R1", 6000, TL);
  tl = await sectionText(page, TL);
  assert.ok(tl.includes("Event not bound to this request."), `R1's tool has no loaded parent: flagged unbound, still drawn: ${tl.slice(0, 300)}`);
  lanes = await lanesOfDom(page);
  assert.equal(lanes.status, "heldBy");
  assert.ok(lanes.text.includes(`${W.slice(0, 8)} holds request ${R1.slice(0, 8)}`) && lanes.text.includes("Handoff link not confirmed") && lanes.text.includes("the request ended without a `replied` edge"), `R1 ended without a replied edge: ${lanes.text.slice(0, 400)}`);
  assert.deepEqual(lanes.lanes.map((lane) => lane.edges), [4, 6], "R1's dispatched + three resumed (+ the two worker-level taken_over on its lane), nothing of R3");
  // R1's page 2 is one the source could not read: said with its reason under the rows of page 1, nothing more to ask for.
  await page.click('[data-testid="timeline-more"]');
  await page.until((sel) => !!document.querySelector(sel), "the source's stop reason is said under the rows", 6000, '[data-testid="timeline-stopped"]');
  tl = await sectionText(page, TL);
  assert.ok(tl.includes("stopped reading") && tl.includes("busy") && tl.includes("R1-ONLY-TOOL"), `a page the source could not read: said with its reason, the rows read before stay: ${tl.slice(0, 400)}`);
  assert.equal(await page.eval((sel) => document.querySelector(sel) ?? null, '[data-testid="timeline-more"]'), null, "nothing more to ask for");
  assert.equal(await statusOf(page, TL), "ready");
  if (shots) await writeFile(join(shots, "desktop-1440x900.png"), await page.screenshot());
  step("desktop: pick R0 whose report cannot be read — the error is said for R0, no other report is put in its place, Read again asks for R0 only");
  await pick(page, R0);
  await page.until((sel) => !!document.querySelector(sel), "the read error is shown", 6000, '[data-testid="evidence-error"]');
  text = await detailText(page);
  assert.ok(text.includes("The report of this request could not be read."), text.slice(0, 300));
  assert.ok(!text.includes("Reading the report") && !text.includes("R3 REPLY TEXT") && !text.includes("R1 REPLY TEXT"), "no loading word, no other request's report in its place");
  assert.equal(await page.eval((sel) => document.querySelector(sel) ?? null, '[data-testid="evidence-state"]'), null, "no state word beside an error");
  await page.until((sel) => !!document.querySelector(sel), "the timeline refuses a trace of another request", 6000, '[data-testid="timeline-error"]');
  tl = await sectionText(page, TL);
  assert.ok(tl.includes("The source answered for another request") && !tl.includes("tool · read") && !tl.includes("Reading the timeline"), `R0's source answered for R3: nothing of it is drawn, and no loading word beside the failure: ${tl.slice(0, 300)}`);
  lanes = await lanesOfDom(page);
  assert.equal(lanes.status, "awaitingParent");
  assert.ok(lanes.text.includes("Waiting for the parent to receive the result (the parent pane is gone)"), lanes.text.slice(0, 300));
  const before = reportCalls().length;
  await page.textClick("Read again", '[data-testid="evidence-error"] button');
  const deadline = Date.now() + 4000;
  while (reportCalls().length === before && Date.now() < deadline) await new Promise((done) => setTimeout(done, 25));
  assert.deepEqual(reportCalls().slice(before), [{ id: W, requestId: R0 }], "Read again asks for R0 again, nothing else");
  await page.until(() => !!document.querySelector('[data-testid="evidence-error"]') && !document.querySelector('[data-testid="evidence-state"]'), "the error stays after a re-read (the file is still gone)", 4000);
  await pick(page, R3);
  await waitKind(page, "verified");
  assert.deepEqual(await contrast(page, NEW, "dark"), []);

  step("desktop: O9-1 DiffProof — R3's base → candidate in the worktree pinned by its branch; lazy, one read per open, closed on request change");
  // The inventory was read once when the detail opened (to pin the branch); no diff was asked before the button.
  const worktreeReads = () => tui.rpcCalls.filter((call) => call.method === "worktree.list").length;
  assert.equal(worktreeReads(), 1, "the worktree list is read once for the detail");
  assert.deepEqual(rangeCalls(tui), [], "no git.diffRange before the sheet is opened");
  assert.ok(!(await detailText(page)).includes("No worktree holds"), "R3 pins its branch: no reason line");
  const inspect = await page.eval(() => { const el = document.querySelector('[data-testid="diff-proof-open"]'); const r = el.getBoundingClientRect(); return { text: el.innerText.trim(), w: r.width, h: r.height }; });
  assert.equal(inspect.text, "Inspect verified worktree");
  assert.ok(inspect.h >= 24 && inspect.w >= 44, `the inspect button is a real target on the desk (§7's 44×44 is the phone rule): ${JSON.stringify(inspect)}`);
  await openDiff(page);
  assert.deepEqual(rangeCalls(tui), [{ path: WORKTREE.path, baseSha: BASE, candidateSha: HEAD }], "one read, for the pinned worktree and the pinned pair");
  let shas = await dpShas(page);
  assert.equal(shas.head, `app · app-main · base @${BASE.slice(0, 7)} → candidate @${HEAD.slice(0, 7)}`, `the header row names the repo, the worktree and both @7: ${shas.head}`);
  assert.deepEqual(shas.full, [[BASE, BASE], [HEAD, HEAD]], "both full SHAs are readable, each in <code> with its title");
  let dp = await dpText(page);
  assert.ok(/diff source: base → candidate/i.test(dp), `the source label (headings are uppercased by CSS): ${dp.slice(0, 200)}`);
  assert.ok(dp.includes("+DP-ADDED-LINE") && dp.includes("-old line"), "the patch is the whole base → candidate change");
  assert.equal((await dpState(page)).truncated, false, "a whole patch is not called cut");
  assert.equal((await dpState(page)).dirty, false, "R3's tree was clean: no caveat");
  for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, DP_ROOT, theme), [], `${theme}: diff sheet text ≥ 4.5:1`);
  // The sheet is a modal: the panel behind is inert and Escape closes it with the focus back on the button.
  await closeDiff(page);
  await page.until(() => document.activeElement?.getAttribute("data-testid") === "diff-proof-open", "focus returns to the opener", 3000);
  // Re-open: read again (a fresh look, never a stale patch from the last visit) — this time the host answers with a cut patch.
  await openDiff(page);
  assert.equal(rangeCalls(tui).length, 2, "re-opening reads again");
  await page.until((sel) => !!document.querySelector(sel), "the cut is said", 4000, '[data-testid="diff-proof-truncated"]');
  dp = await dpText(page);
  assert.ok(dp.includes("Cut at 256 KiB — this is not the whole comparison.") && dp.includes("The diff is longer than 256 KB; only the start is shown."), `both cut words: ${dp.slice(-300)}`);
  assert.ok(dp.includes("DP-TRUNCATED-BODY"), "the cut patch itself is still drawn");
  // Changing the request while the sheet is open closes it: no patch of R3 under R2's name.
  await pick(page, R2);
  await page.until(() => !document.querySelector('[data-testid="diff-proof-sheet"]'), "the sheet closes when the request changes", 4000);
  await waitKind(page, "partial");
  assert.ok(!(await detailText(page)).includes("DP-TRUNCATED-BODY") && !(await detailText(page)).includes("DP-ADDED-LINE"), "no patch of R3 remains under R2");
  assert.equal(await page.eval(() => (document.querySelector('[data-testid="diff-proof-open"]')) ?? null), null, "R2's branch has no worktree: no button");
  assert.ok((await detailText(page)).includes("No worktree holds this request's branch."), "the reason is said in one line");
  assert.equal(rangeCalls(tui).length, 2, "no git.diffRange for a request whose worktree cannot be pinned");
  assert.equal(worktreeReads(), 1, "the inventory is not re-read per request");
  await pick(page, R3);
  await waitKind(page, "verified");
  assert.equal(await page.eval(() => (document.querySelector('[data-testid="diff-proof-sheet"]')) ?? null), null, "coming back to R3 does not re-open the sheet");
  assert.equal(rangeCalls(tui).length, 2, "coming back does not read either: lazy until opened");
  // A failed read: the code and git's own words, no patch, no automatic retry — "Read again" asks exactly once more.
  await page.eval(() => document.querySelector('[data-testid="diff-proof-open"]')?.focus());
  await page.click('[data-testid="diff-proof-open"]');
  await page.until((sel) => !!document.querySelector(sel), "the failed read is said", 6000, '[data-testid="diff-proof-error"]');
  dp = await dpText(page);
  assert.ok(dp.includes("The diff between the two commits could not be read.") && dp.includes("git_failed") && dp.includes("fatal: bad revision"), `code and git's words: ${dp.slice(0, 300)}`);
  assert.equal((await dpState(page)).truncated, false, "a failure is not a cut patch");
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.querySelector(".ui-codec__code") ?? null, DP), null, "no patch beside a failure");
  await new Promise((done) => setTimeout(done, 700));
  assert.equal(rangeCalls(tui).length, 3, "no automatic retry while the failure is shown");
  await page.textClick("Read again", '[data-testid="diff-proof-error"] button');
  // This time the host answers for another pair: said with its @7s, and its patch is never drawn as the pinned pair.
  await page.until((sel) => !!document.querySelector(sel), "the moved SHAs are said", 6000, '[data-testid="diff-proof-changed"]');
  assert.equal(rangeCalls(tui).length, 4, "Read again asks exactly once more");
  dp = await dpText(page);
  assert.ok(dp.includes("SHA changed: verify the evidence again.") && dp.includes(`@${MOVED.slice(0, 7)}`), `the moved pair is named: ${dp.slice(0, 300)}`);
  assert.ok(!dp.includes("DP-FOREIGN-PAIR-NEVER-DRAWN") && !dp.includes("DP-ADDED-LINE"), "a patch of another pair is never drawn under this request");
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.querySelector(".ui-codec__code") ?? null, DP), null, "no CodeBlock for a moved pair");
  for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, DP_ROOT, theme), [], `${theme}: failure and moved text ≥ 4.5:1`);
  await closeDiff(page);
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
    // The tree on a 390 px pane: the vendor's narrow layout, the drawn rows inside the card, both themes.
    await page.until(() => [...document.querySelectorAll('[data-testid="subagents-tree"] .ui-agtc__node')].every((n) => getComputedStyle(n).animationName === "none" || n.getAnimations().every((a) => a.playState === "finished")), "the tree settled", 6000);
    const treeFit = await page.eval(() => {
      const root = document.querySelector("[data-testid=\"subagents-tree\"]");
      const right = root.getBoundingClientRect().right;
      return {
        width: root.scrollWidth - root.clientWidth,
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        main: (document.querySelector("main")?.scrollWidth ?? 0) - (document.querySelector("main")?.clientWidth ?? 0),
        wide: root.querySelector(".ui-agtc")?.hasAttribute("data-wide") ?? null,
        ring: root.querySelector(".hv-agt-check")?.getAttribute("aria-label") ?? null,
        needs: [...root.querySelectorAll(".hv-agt-needs")].map((el) => el.getBoundingClientRect().width > 0),
        // A fact row is one line per fact and never drawn past the card's right edge.
        facts: [...root.querySelectorAll(".hv-agt-fact")].map((el) => el.getBoundingClientRect().right <= right + 0.5),
        past: [...root.querySelectorAll(".ui-agtc__node, .ui-agtc__top, .hv-agt-fact")].filter((el) => el.getBoundingClientRect().right > right + 0.5).length,
        stops: [...root.querySelectorAll(".ui-agtc__node[data-clickable]")].filter((node) => node.tabIndex === 0).length,
      };
    });
    assert.ok(treeFit.width <= 0 && treeFit.page <= 0 && treeFit.main <= 0, `nothing scrolls sideways in the tree: ${JSON.stringify(treeFit)}`);
    assert.equal(treeFit.wide, false, "390 px: the vendor's narrow layout (cards down the pane, no side-by-side level)");
    assert.equal(treeFit.ring, "2/2", "the ring's number is its accessible name on the phone too");
    assert.deepEqual(treeFit.needs, [true], "one visible 'Needs you', on the worker that waits");
    assert.deepEqual(treeFit.facts.filter((fits) => !fits), [], "no fact is drawn past the card's edge");
    assert.equal(treeFit.past, 0, "no card or fact leaves the tree's box");
    assert.equal(treeFit.stops, 1, "one Tab stop for the tree on the phone too");
    for (const theme of ["light", "dark"]) {
      const fails = await contrast(page, '[data-testid="subagents-tree"]', theme);
      assert.deepEqual(fails, [], `${theme}: the tree's words clear 4.5:1`);
    }
    await openDetail(page);
    await page.until(() => !!document.querySelector('[data-testid="subagents-detail-sheet"]') && !document.querySelector('aside[data-testid="subagents-panel"]'), "the phone detail is a sheet", 4000);
    await page.until(() => !!document.querySelector('[data-testid="evidence-tabs"] [role="tab"], [data-testid="evidence-tabs"] [role="radio"], [data-testid="evidence-tabs"] .ui-segc__opt'), "the Report | Evidence switch", 4000);
    // Status + request id first: the picker sits above the switch and is a 44 px control. The reply lands with
    // the report, so the four boxes are compared only once all four exist (a loaded machine lands it later).
    await page.until(() => !!document.querySelector('[data-testid="subagents-detail"] .hv-sa-reply'), "the anchored request's reply", 6000);
    const order = await page.eval(() => {
      const detail = document.querySelector('[data-testid="subagents-detail"]');
      const y = (sel) => detail.querySelector(sel)?.getBoundingClientRect().top ?? Infinity;
      return { state: y(".hv-a4-state"), picker: y('[data-testid="evidence-request"]'), tabs: y('[data-testid="evidence-tabs"]'), answer: y(".hv-sa-reply") };
    });
    assert.ok(order.state < order.picker && order.picker < order.tabs && order.picker < order.answer, `status, then the request id, then the switch and the reply: ${JSON.stringify(order)}`);
    const tabs = await page.eval(() => [...document.querySelectorAll('[data-testid="evidence-tabs"] .ui-segc__opt')].map((el) => ({ text: el.innerText.trim(), w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height, active: el.hasAttribute("data-active") })));
    assert.deepEqual(tabs.map((tab) => tab.text), ["Report", "Evidence", "Timeline"], "three tabs, Report first");
    assert.ok(tabs.every((tab) => tab.w >= 44 && tab.h >= 44), `each tab is a 44×44 target: ${JSON.stringify(tabs)}`);
    assert.equal(tabs[0]?.active, true, "Report is the tab shown first");
    assert.deepEqual(timelineCalls(tui2), [], "the timeline is not read before its tab is chosen");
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
    step("phone: the Timeline tab — read once chosen, lanes stacked under it, no bars, nothing sideways");
    await page.textClick("Timeline", '[data-testid="evidence-tabs"] .ui-segc__opt');
    await waitStatus(page, TL, "ready");
    await page.until((sel) => (document.querySelector(sel)?.querySelectorAll('[data-testid="handoff-edge"]').length ?? 0) > 0, "the lanes under the timeline", 6000, LANES);
    assert.deepEqual(timelineCalls(tui2), [{ id: W, requestId: R3, limit: 50 }], "one read, for the request in view, once its tab was chosen");
    const stacked = await page.eval((sel) => {
      const lanes = [...document.querySelectorAll(`${sel} [data-testid="handoff-lane"]`)];
      const first = lanes[0].getBoundingClientRect(), second = lanes[1].getBoundingClientRect();
      const timeline = document.querySelector('[data-testid="run-timeline"]').getBoundingClientRect();
      return { sameLeft: Math.abs(first.left - second.left) < 1, below: second.top >= first.bottom - 1, afterTimeline: first.top >= timeline.bottom - 1, status: document.querySelector(sel).getAttribute("data-status"), bars: [...document.querySelectorAll('[data-testid="timeline-events"] .hv-tl__bar')].filter((el) => el.getClientRects().length > 0).length };
    }, LANES);
    assert.deepEqual(stacked, { sameLeft: true, below: true, afterTimeline: true, status: "delivered", bars: 0 }, "lanes stacked under the timeline, text only on the phone");
    const overflowTimeline = await page.eval(() => {
      const sheet = document.querySelector('[data-testid="subagents-detail-sheet"]');
      const box = sheet?.querySelector(".ui-dlgc__content, .ui-dlgc__body, [class*='content']") ?? sheet;
      const detail = document.querySelector('[data-testid="subagents-detail"]');
      return { sheet: (sheet?.scrollWidth ?? 0) - (sheet?.clientWidth ?? 0), box: (box?.scrollWidth ?? 0) - (box?.clientWidth ?? 0), doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, detail: (detail?.scrollWidth ?? 0) - (detail?.clientWidth ?? 0) };
    });
    assert.ok(Object.values(overflowTimeline).every((n) => n <= 0), `nothing scrolls sideways on the Timeline tab: ${JSON.stringify(overflowTimeline)}`);
    assert.deepEqual(await smallControls(page, DETAIL), [], "every control on the Timeline tab is ≥ 44×44");
    for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, ".hv-ev--tl, .hv-ev--lanes", theme), [], `${theme}: phone timeline and lanes text ≥ 4.5:1`);
    step("phone: a step opens its detail in place under the timeline — fields, the transcript ref, Copy at 44×44, nothing sideways, no second modal to close");
    assert.equal(await page.eval(() => document.querySelector('[data-testid="timeline-step-panel"]')), null, "no step is open until one is picked");
    await page.click('[data-testid="timeline-events"] [data-event-id="ev-tool-read"] .hv-tl__open');
    await page.until(() => !!document.querySelector('[data-testid="timeline-step-panel"]'), "the step opens under the row it belongs to", 6000);
    const stepPanel = await page.eval(() => {
      const panel = document.querySelector('[data-testid="timeline-step-panel"]');
      const rows = document.querySelector('[data-testid="timeline-events"]');
      const sheet = document.querySelector('[data-testid="subagents-detail-sheet"]');
      const box = sheet?.querySelector(".ui-dlgc__content, .ui-dlgc__body, [class*='content']") ?? sheet;
      const controls = [...panel.querySelectorAll("button")].filter((el) => el.getClientRects().length > 0).map((el) => { const r = el.getBoundingClientRect(); return { text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height) }; });
      return {
        kind: panel.querySelector('[data-testid="timeline-step"]')?.dataset.kind,
        ref: panel.querySelector('[data-testid="timeline-step-ref"]')?.textContent ?? null,
        fields: [...panel.querySelectorAll('[data-testid="timeline-step-story"] > div')].map((row) => row.dataset.field),
        underTimeline: panel.getBoundingClientRect().top >= rows.getBoundingClientRect().bottom - 1,
        // One dialog, not two: the step is a panel inside the detail sheet, so Esc closes the detail once.
        dialogs: document.querySelectorAll("dialog").length,
        sheet: (sheet?.scrollWidth ?? 0) - (sheet?.clientWidth ?? 0),
        box: (box?.scrollWidth ?? 0) - (box?.clientWidth ?? 0),
        doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: controls.filter((c) => c.w < 44 || c.h < 44),
      };
    });
    assert.equal(stepPanel.kind, "tool");
    assert.equal(stepPanel.ref, "transcript.jsonl#ev-tool-read", "the place to read it again, whole");
    assert.ok(stepPanel.fields.includes("toolName") && stepPanel.fields.includes("durationMs"), `the panel carries every field the event has: ${stepPanel.fields}`);
    assert.equal(stepPanel.underTimeline, true, "the step opens under the timeline it was picked from");
    assert.equal(stepPanel.dialogs, 1, "no second modal is opened inside the detail sheet");
    assert.ok(stepPanel.sheet <= 0 && stepPanel.box <= 0 && stepPanel.doc <= 0, `nothing scrolls sideways with a step open: ${JSON.stringify(stepPanel)}`);
    assert.deepEqual(stepPanel.small, [], `every control of the step is ≥ 44×44 on the phone: ${JSON.stringify(stepPanel.small)}`);
    for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, '[data-testid="timeline-step"]', theme), [], `${theme}: the step's text ≥ 4.5:1`);
    if (shots) await writeFile(join(shots, "phone-390x740-step.png"), await page.screenshot());
    await page.textClick("Close step", '[data-testid="timeline-step-panel"] button');
    await page.until(() => !document.querySelector('[data-testid="timeline-step-panel"]'), "Close step closes it", 4000);
    assert.ok(await page.eval(() => !!document.querySelector('[data-testid="subagents-detail-sheet"]')), "the detail sheet is untouched underneath");
    step("phone: O9-1 DiffProof — the diff sheet over the detail sheet, 44×44, two SHAs not truncated, nothing sideways, Esc closes");
    // Back on Evidence with R3 in view (lateR1NeverShows left R3 selected).
    await page.textClick("Evidence", '[data-testid="evidence-tabs"] .ui-segc__opt');
    await waitKind(page, "verified");
    await page.until((sel) => !!document.querySelector(sel), "the inspect button on the phone", 4000, '[data-testid="diff-proof-open"]');
    const beforePhone = rangeCalls(tui2).length;
    const phoneInspect = await page.eval(() => { const el = document.querySelector('[data-testid="diff-proof-open"]'); const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    assert.ok(phoneInspect.w >= 44 && phoneInspect.h >= 44, `inspect is 44×44 on the phone: ${JSON.stringify(phoneInspect)}`);
    await openDiff(page);
    assert.deepEqual(rangeCalls(tui2).slice(beforePhone), [{ path: WORKTREE.path, baseSha: BASE, candidateSha: HEAD }], "one read on the phone, for the pinned pair");
    const phoneShas = await dpShas(page);
    assert.equal(phoneShas.head, `app · app-main · base @${BASE.slice(0, 7)} → candidate @${HEAD.slice(0, 7)}`, "the header row is the same on the phone");
    assert.deepEqual(phoneShas.full.map(([text]) => text), [BASE, HEAD], "both full SHAs are whole on 390 px — wrapped, never truncated");
    // Both the kit's ✕ and every control inside are 44×44; the sheet itself does not scroll sideways.
    const sheetBox = await page.eval((sel) => {
      const sheet = document.querySelector(sel);
      const close = sheet?.querySelector(".ui-dlgc__close");
      const r = close?.getBoundingClientRect();
      const body = sheet?.querySelector(".ui-dlgc__body");
      const codes = [...(sheet?.querySelectorAll(".hv-dp code") ?? [])].map((code) => ({ w: code.getBoundingClientRect().width, scroll: code.scrollWidth - code.clientWidth, truncated: code.scrollWidth > code.clientWidth + 1 }));
      return {
        close: r ? { w: r.width, h: r.height } : null,
        box: sheet ? { sheet: sheet.scrollWidth - sheet.clientWidth, body: body ? body.scrollWidth - body.clientWidth : null } : null,
        doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        codes,
        codeScrolls: (sheet?.querySelector(".ui-codec__scroll") ? sheet.querySelector(".ui-codec__scroll").scrollWidth - sheet.querySelector(".ui-codec__scroll").clientWidth : 0),
      };
    }, DP_SHEET);
    assert.deepEqual(sheetBox.close, { w: 44, h: 44 }, `the kit ✕ is a 44×44 square: ${JSON.stringify(sheetBox.close)}`);
    assert.ok(sheetBox.box && sheetBox.box.sheet <= 0 && sheetBox.box.body <= 0 && sheetBox.doc <= 0, `nothing scrolls sideways: ${JSON.stringify(sheetBox.box)} doc=${sheetBox.doc}`);
    assert.ok(sheetBox.codes.every((code) => !code.truncated), `no SHA is cut with overflow: ${JSON.stringify(sheetBox.codes)}`);
    assert.ok(sheetBox.codeScrolls <= 1, `long patch lines wrap rather than scroll the sheet: ${sheetBox.codeScrolls}`);
    assert.deepEqual(await smallControls(page, DP_SHEET), [], "every control in the diff sheet is ≥ 44×44");
    for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, DP_ROOT, theme), [], `${theme}: phone diff sheet text ≥ 4.5:1`);
    if (shots) await writeFile(join(shots, "phone-390x740-diff-proof.png"), await page.screenshot());
    await closeDiff(page);
    await page.until(() => document.activeElement?.getAttribute("data-testid") === "diff-proof-open", "Esc closes only the diff sheet; the detail sheet stays and holds the focus on the opener (not the app shell)", 3000);
    assert.ok(await page.eval(() => !!document.querySelector('[data-testid="subagents-detail-sheet"]')), "the detail sheet is still open");
    await openDiff(page);
    await page.until((sel) => !!document.querySelector(sel), "the second open answers with the cut patch", 4000, '[data-testid="diff-proof-truncated"]');
    assert.ok((await dpText(page)).includes("this is not the whole comparison"), "a cut patch is never presented as whole");
    await closeDiff(page);
    await pick(page, R2);
    await waitKind(page, "partial");
    assert.equal(await page.eval(() => (document.querySelector('[data-testid="diff-proof-open"]')) ?? null), null, "R2 on the phone: no button");
    assert.ok((await detailText(page)).includes("No worktree holds this request's branch."), "the reason line on the phone");
    assert.equal(rangeCalls(tui2).length, beforePhone + 2, "R2 asked for no diff");
    await pick(page, R3);
    await waitKind(page, "verified");
    // Back to Timeline again: the pages already read stay (no second read).
    await page.textClick("Timeline", '[data-testid="evidence-tabs"] .ui-segc__opt');
    await waitStatus(page, TL, "ready");
    assert.equal(timelineCalls(tui2).length, 1, "returning to the tab keeps what was read");
    assert.deepEqual(tui2.rpcCalls.filter(({ scope: used, method }) => used !== "read" || /^agents\.(send|interrupt|close|hold|unhold)$/.test(method)), [], "the phone wrote nothing");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge2.close();
    console.log("phone: Report | Evidence | Timeline tabs 44×44, status + request id first, no sideways scroll, R2 partial, R1 late never under R3, timeline read once its tab is chosen, lanes stacked, contrast ≥ 4.5:1");
  } finally {
    await phone.close();
  }
  console.log(`Firefox ${browser.ver}: O7-4a evidence per request — verified/partial/unverified by request, late reports dropped; O7-4b timeline by cursor with no 0 and lanes from history, phone tabs`);
} finally {
  await browser.close();
}
