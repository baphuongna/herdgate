// Ticket 01 (kit-first, Sketch A): the frame, left sidebar, centre workbench (Terminal | Chat),
// right Agent panel, ⌘K command menu, user Language/Theme menu, error state, deep-link chooser,
// New dialog, phone layout (390) and contrast audit over a real /ws to fake Herdr + hc backends.
//   FIREFOX_BIN=/usr/bin/firefox node test/ui/shell-firefox.mjs
// Shots saved to docs/specs/2026-12-12-herdview-v2-kit-first/tickets/01-shots/.
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, PRESETS, settle } from "./firefox.mjs";
import { bytesOf, startApp } from "../helpers.ts";
import { createTranscript } from "../../adapter/transcript.ts";

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [
    { workspace_id: "w1", label: "herdgate", focused: true },
    { workspace_id: "w2", label: "herdview_v2" },
  ],
  tabs: [
    { workspace_id: "w1", tab_id: "t1", label: "kit-first", focused: true },
    { workspace_id: "w1", tab_id: "t2", label: "tests" },
    { workspace_id: "w1", tab_id: "t3", label: "shell" },
    { workspace_id: "w2", tab_id: "t4", label: "docs", focused: true },
  ],
  panes: [
    { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "kit-first", focused: true, cwd: "/home/bom/source/herdgate" },
    { workspace_id: "w1", tab_id: "t2", pane_id: "w1:p2", label: "tests", cwd: "/home/bom/source/herdgate/herdview_v2" },
    { workspace_id: "w1", tab_id: "t3", pane_id: "w1:p3", label: "shell", cwd: "/home/bom/source/herdgate" },
    { workspace_id: "w2", tab_id: "t4", pane_id: "w2:p1", label: "docs", cwd: "/home/bom/source/herdgate/docs" },
  ],
  agents: [
    { pane_id: "w1:p1", agent: "claude", app: "claude", agent_status: "blocked", msg: "Run npm test -- --only s4-agents? Do you want to proceed?" },
    { pane_id: "w1:p2", agent: "codex", app: "codex", agent_status: "working", msg: "Running unit tests" },
    { pane_id: "w2:p1", agent: "pi", app: "pi", agent_status: "done", msg: "Docs updated" },
  ],
  layouts: [],
};

const subagentWorkers = [
  {
    id: "aa1100",
    workflowId: "wf-1",
    mode: "advisor",
    role: "Explore · kit screens",
    status: "done",
    paneId: "w2:p1",
    parentPaneId: "w1:p1",
    model: "claude-sonnet-4-5",
    branch: "herdview-v2-kit-first",
  },
  {
    id: "bb2200",
    workflowId: "wf-1",
    mode: "committee",
    role: "Plan · tickets",
    status: "working",
    paneId: "w1:p2",
    parentPaneId: "w1:p1",
    model: "claude-sonnet-4-5",
    branch: "herdview-v2-kit-first",
  },
  {
    id: "cc3300",
    workflowId: "wf-1",
    mode: "handoff",
    role: "kit-first",
    status: "blocked",
    paneId: "w1:p1",
    parentPaneId: null,
    model: "claude-sonnet-4-5",
    branch: "herdview-v2-kit-first",
    request: { id: "req-1", state: "blocked" },
  },
];

const timelineTrace = {
  requestId: "req-1",
  workerId: "cc3300",
  page: {
    events: [
      { eventId: "e1", kind: "tool", role: "assistant", toolName: "Update", status: "ok", durationMs: 420, detailRef: "t#1" },
      { eventId: "e2", kind: "tool", role: "assistant", toolName: "Read", status: "ok", durationMs: 120, detailRef: "t#2" },
      { eventId: "e3", kind: "tool", role: "assistant", toolName: "Bash", status: "ok", durationMs: 11200, detailRef: "t#3" },
    ],
    next: null,
    truncated: false,
    inFlight: false,
  },
  usage: null,
};

/** Word-wraps a single plain prose line to `cols` (simulating a real CLI obeying PTY TIOCSWINSZ). */
function wrapProse(text, cols) {
  const limit = Math.max(24, Number(cols) || 80);
  const words = text.split(" ");
  const out = [];
  let line = "";
  for (const word of words) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= limit) line += ` ${word}`;
    else { out.push(line); line = `  ${word}`; }
  }
  if (line) out.push(line);
  return out.join("\r\n");
}

const renderSampleTerm = (cols) => [
  "\x1b[2m~/source/herdgate\x1b[0m \x1b[35m❯\x1b[0m claude\r\n",
  `\r\n${wrapProse("● I'll move the kit-first selectors onto the new board, then run the suite.", cols)}\r\n`,
  "\r\n\x1b[32m●\x1b[0m Update(herdview_v2/test/ui/s4-agents.mjs)\r\n",
  "\x1b[2m  ⎿  Updated with 14 additions and 9 removals\x1b[0m\r\n",
  "\r\n\x1b[32m●\x1b[0m Bash(npm run typecheck)\r\n",
  "\x1b[2m  ⎿  ✓ 0 errors · 11.2s\x1b[0m\r\n",
  "\r\n\x1b[33mBash command\x1b[0m\r\n",
  "  npm test -- --only s4-agents\r\n",
  "Do you want to proceed?\r\n",
  "  \x1b[36m❯ 1. Yes\x1b[0m\r\n",
  "    2. Yes, and don't ask again\r\n",
  "    3. No\r\n",
].join("");

const SAMPLE_TERM = renderSampleTerm(100);
/** learn-08: the changed files the fake `git.status` reports, so the Git tab's badge has a number to show. */
const GIT_CHANGED_FILES = ["src/components/kit/PageFrame.tsx", "src/components/kit/model.ts", "src/components/kit/index.ts"].map((file) => ({ file, unstaged: "M" }));
const attachOpens = [];
const sentWrites = [];

// Ticket 18: a real session file (pi's shape) under a temp session root, named by the fake `agent.list` for w1:p1
// and read through the REAL transcript adapter (the fence included). `sessionOn` flips the fake between
// "no session" (the worker timeline case) and this file.
const transcriptRoot = mkdtempSync(join(tmpdir(), "hv-shell-tr-"));
const sessionDir = join(transcriptRoot, "sessions", "--herdgate--");
mkdirSync(sessionDir, { recursive: true });
const sessionFile = join(sessionDir, "s.jsonl");
const sessionLine = (message, timestamp) => JSON.stringify({ type: "message", id: "x", timestamp, message });
const PNG_1X1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
writeFileSync(sessionFile, [
  sessionLine({ role: "user", content: [{ type: "text", text: "pull code mới nhánh main về" }] }, "2026-12-11T11:59:08.579Z"),
  sessionLine({ role: "assistant", content: [{ type: "text", text: "Mình pull ngay. Sau đó **chạy test** rồi làm phần còn tồn đọng." }] }, "2026-12-11T11:59:10.000Z"),
  sessionLine({ role: "assistant", content: [{ type: "toolCall", id: "c1", name: "bash", arguments: { command: "git pull --ff-only" } }] }, "2026-12-11T11:59:11.000Z"),
  sessionLine({ role: "toolResult", toolCallId: "c1", toolName: "bash", content: [{ type: "text", text: "Already up to date." }], isError: false, durationMs: 318 }, "2026-12-11T11:59:11.318Z"),
  sessionLine({ role: "assistant", content: [{ type: "toolCall", id: "c2", name: "edit", arguments: { path: "/home/bom/source/herdgate/src/lib/i18n.ts", oldText: "a\n", newText: "a\nb\nc\nd\n" } }] }, "2026-12-11T11:59:20.000Z"),
  sessionLine({ role: "toolResult", toolCallId: "c2", toolName: "edit", content: [{ type: "text", text: "The file has been updated." }], isError: false, durationMs: 41 }, "2026-12-11T11:59:20.041Z"),
  // A 1×1 PNG the agent `read` (a screenshot): the row opens to a thumbnail, fetched in chunks by id.
  sessionLine({ role: "assistant", content: [{ type: "toolCall", id: "c3", name: "read", arguments: { path: "/home/bom/source/herdgate/docs/specs/05-shots/settings-1440-light.png" } }] }, "2026-12-11T11:59:30.000Z"),
  sessionLine({ role: "toolResult", toolCallId: "c3", toolName: "read", content: [{ type: "image", data: PNG_1X1, mimeType: "image/png" }], isError: false, durationMs: 12 }, "2026-12-11T11:59:30.012Z"),
].join("\n") + "\n");
let sessionOn = false;
// `now` jumps a minute a call: the fixture flips `agent.list` mid-suite, so the adapter's 3 s cache must never serve the old answer.
let fakeNow = 0;
const transcriptAdapter = createTranscript({ listAgents: async () => ({ agents: sessionOn ? [{ agent: "pi", pane_id: "w1:p1", agent_session: { agent: "pi", kind: "path", source: "herdr:pi", value: sessionFile } }] : [] }), roots: () => [join(transcriptRoot, "sessions")], now: () => (fakeNow += 60_000) });

const app = process.env.HERDVIEW_V2_URL ? null : await startApp({
  fixture: "fake",
  seed: (hc) => {
    hc.rpcHandler = (method, params) => {
      if (method === "terminal.list") {
        return {
          machines: [
            { id: "build-box", name: "build-box", state: "connected" },
            { id: "gpu-01", name: "gpu-01", state: "offline" },
          ],
          terminals: [
            { address: "build-box/deploy", name: "deploy", on: "build-box", status: { state: "blocked", app: "claude", msg: "Choose target cluster to deploy" } },
            { address: "build-box/htop", name: "htop", on: "build-box" },
          ],
        };
      }
      if (method === "terminal.read") {
        return { text: "Choose target cluster to deploy\r\n", complete: true };
      }
      if (method === "terminal.send" || method === "terminal.keys") {
        sentWrites.push({ backend: "hc", method, params });
        return { ok: true };
      }
      return null;
    };
  },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") return { online: true, workers: subagentWorkers };
      if (method === "agents.timeline") return timelineTrace;
      if (method === "agent.list") return sessionOn ? { agents: [{ agent: "pi", pane_id: "w1:p1", agent_session: { agent: "pi", kind: "path", source: "herdr:pi", value: sessionFile } }] } : null;
      if (method === "transcript.read" || method === "transcript.entry" || method === "transcript.image") return transcriptAdapter.call(method, params ?? {});
      if (method === "pane.read") return { text: SAMPLE_TERM };
      // learn-08: the repo the panes sit in and three changed files, so the right bar's Git tab has a count.
      if (method === "worktree.list") return { worktrees: [{ path: "/home/bom/source/herdgate", label: "herdgate", branch: "learn-08-page-frame", repo_name: "herdgate", repo_key: "/home/bom/source/herdgate" }] };
      if (method === "git.status") return { branch: "learn-08-page-frame", files: GIT_CHANGED_FILES };
      if (method === "pane.send_keys" || method === "pane.send_input" || method === "pane.send" || method === "pane.keys" || method === "agent.prompt") {
        sentWrites.push({ backend: "tui", method, params });
        return { ok: true };
      }
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => {
      attachOpens.push({ cols: params.cols, rows: params.rows, terminal: params.terminal });
      await origOpen(device, params, stream);
      setTimeout(() => {
        try { stream.push(bytesOf(renderSampleTerm(params.cols))); } catch { /* closed */ }
      }, 80);
    };
  },
});

const origin = process.env.HERDVIEW_V2_URL ?? app.url;
const SHOTS = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/01-shots/", import.meta.url);
const SHOTS_10 = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/10-shots/", import.meta.url);
const SHOTS_04 = new URL("../../../docs/specs/2026-12-14-herdview-v2-learn-orca-paseo/tickets/04-shots/", import.meta.url);
const SHOTS_05 = new URL("../../../docs/specs/2026-12-14-herdview-v2-learn-orca-paseo/tickets/05-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
mkdirSync(SHOTS_10, { recursive: true });
mkdirSync(SHOTS_04, { recursive: true });
mkdirSync(SHOTS_05, { recursive: true });
const shot = async (page, name) => writeFileSync(new URL(name, SHOTS), await page.screenshot());
const shot10 = async (page, name) => writeFileSync(new URL(name, SHOTS_10), await page.screenshot());
const shot04 = async (page, name) => writeFileSync(new URL(name, SHOTS_04), await page.screenshot());
const shot05 = async (page, name) => writeFileSync(new URL(name, SHOTS_05), await page.screenshot());
const SHOTS_07 = new URL("../../../docs/specs/2026-12-14-herdview-v2-learn-orca-paseo/tickets/07-shots/", import.meta.url);
mkdirSync(SHOTS_07, { recursive: true });
const shot07 = async (page, name) => writeFileSync(new URL(name, SHOTS_07), await page.screenshot());
const SHOTS_08 = new URL("../../../docs/specs/2026-12-14-herdview-v2-learn-orca-paseo/tickets/08-shots/", import.meta.url);
mkdirSync(SHOTS_08, { recursive: true });
const shot08 = async (page, name) => writeFileSync(new URL(name, SHOTS_08), await page.screenshot());

/** The fit rule: nothing scrolls sideways and every visible interactive box lies inside the viewport. */
async function fit(page, where) {
  const report = await page.eval(() => {
    const doc = document.documentElement;
    const out = [...document.querySelectorAll("a[href], button, input, select, textarea, [role=button]")]
      .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden" && !el.closest("[inert]"))
      .flatMap((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return [];
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
          const ox = getComputedStyle(up).overflowX;
          if ((ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") && up.scrollWidth > up.clientWidth) return [];
        }
        return r.right > innerWidth + 1 || r.left < -1
          ? [`${el.tagName}[${el.getAttribute("data-testid") ?? el.textContent.trim().slice(0, 20)}] ${Math.round(r.left)}..${Math.round(r.right)}`]
          : [];
      });
    return { sideways: doc.scrollWidth - doc.clientWidth, body: document.body.scrollWidth - document.body.scrollWidth, out };
  });
  assert.ok(report.sideways <= 0, `${where}: scrolls sideways by ${report.sideways}`);
  assert.deepEqual(report.out, [], `${where}: controls outside viewport: ${report.out.join(", ")}`);
}

/** Alpha-composited WCAG AA contrast check on visible text nodes (reports counts and checks >= 11px & AA), read
 *  once the colors have stopped moving: `settle` first (herdview-verify-flakes 01 — the light audits were the ones
 *  that went red under load). */
const auditContrast = async (page, root) => {
  await settle(page);
  return page.eval((rootSel) => {
  const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const parse = (css) => {
    const m = css.match(/[\d.]+/g);
    if (!m) return [0, 0, 0, 1];
    return [Number(m[0]), Number(m[1]), Number(m[2]), m[3] !== undefined ? Number(m[3]) : 1];
  };
  const blend = ([fr, fg, fb, fa], [br, bg, bb]) => [
    fr * fa + br * (1 - fa),
    fg * fa + bg * (1 - fa),
    fb * fa + bb * (1 - fa),
  ];
  const lum = ([r, g, b]) => 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  const backdrop = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 0.99) break;
    }
    let rgb = document.documentElement.dataset.theme === "light" ? [247, 247, 248] : [17, 17, 19];
    for (let i = layers.length - 1; i >= 0; i--) rgb = blend(layers[i], rgb);
    return rgb;
  };
  let checked = 0, minInk = Infinity, worst = "", sub11 = [];
  for (const el of document.querySelectorAll(`${rootSel} *`)) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || el.closest("[aria-hidden=true]") || el.closest(".xterm") || el.closest("[inert]") || el.offsetParent === null) continue;
    const st = getComputedStyle(el);
    const size = parseFloat(st.fontSize);
    if (size < 10.9) sub11.push(`${el.tagName} "${el.textContent.trim().slice(0, 20)}" ${size}px`);
    const bg = backdrop(el);
    const fg = blend(parse(st.color), bg);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    checked += 1;
    // Measure primary/ink text (alpha >= 0.7) for AA >= 4.5 (kit O1 muted is intentionally .45/.46).
    if (parse(st.color)[3] >= 0.7 && ratio < minInk) {
      minInk = ratio;
      worst = `${el.tagName} "${el.textContent.trim().slice(0, 24)}" fg=${st.color} bg=rgb(${bg.map(Math.round).join(",")})`;
    }
  }
  return { checked, minInk: Number(minInk.toFixed(2)), worst, sub11 };
  }, root);
};

const browser = await firefox();
let failures = 0;
const step = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (error) { failures += 1; console.log(`FAIL ${name}\n     ${error.message.split("\n")[0]}\n     ${(error.stack ?? "").split("\n").slice(1, 4).join("\n     ")}`); }
};

try {
  const page = await browser.page(`${origin}/`, { width: 1440, height: 900 }, { firstRun: true });
  await page.until(() => !!document.querySelector('[data-testid="shell-sidebar"]'), "sidebar mounted", 20000);
  await page.until(() => !!document.querySelector('[data-testid="shell-needs-you-row"]'), "needs-you populated", 15000);
  await page.until(() => !!document.querySelector('[data-testid="workbench-agent-panel"]'), "agent panel shown", 15000);
  await delay(600);

  await step("no kit sample data leaks anywhere in the initial shell", async () => {
    const text = await page.eval(() => document.body.innerText);
    for (const banned of ["Acme", "Alex Morgan", "Pro · 8 members", "Write an email", "Billing", "Log out"]) {
      assert.ok(!text.includes(banned), `found leaked kit sample text: ${banned}`);
    }
  });

  await step("sidebar shows Needs you · N with answer hints, Machine → Space → Pane tree, offline machine, footer", async () => {
    const info = await page.eval(() => ({
      // Ticket 16: Needs you is a footer button whose name carries the count, and a block that shows only when someone waits.
      needsHeader: document.querySelector('[data-testid="shell-needs-you"]')?.getAttribute("aria-label"),
      needsBlock: document.querySelector('[data-testid="shell-needs-you-block"]')?.textContent?.trim().replace(/\s+/g, " "),
      paneSubs: [...document.querySelectorAll('[data-testid="shell-pane-row"] [data-part="sub"]')].map((e) => e.textContent.trim()),
      needsRows: [...document.querySelectorAll('[data-testid="shell-needs-you-row"]')].map((e) => e.textContent.trim().replace(/\s+/g, " ")),
      machines: [...document.querySelectorAll('[data-testid="shell-machine-row"]')].map((e) => ({ text: e.textContent.trim().replace(/\s+/g, " "), state: e.dataset.state })),
      spaces: [...document.querySelectorAll('[data-testid="shell-space-row"]')].map((e) => e.textContent.trim().replace(/\s+/g, " ")),
      panes: [...document.querySelectorAll('[data-testid="shell-pane-row"]')].map((e) => e.textContent.trim().replace(/\s+/g, " ")),
      activity: !!document.querySelector('[data-testid="shell-activity"]'),
      settings: !!document.querySelector('[data-testid="shell-settings-open"]'),
    }));
    assert.match(info.needsHeader, /Needs you.*2/i, `needs header: ${info.needsHeader}`);
    assert.ok(info.needsRows.some((r) => /y\/n/i.test(r)), `expected y/n hint in ${JSON.stringify(info.needsRows)}`);
    assert.ok(info.needsRows.some((r) => /choose/i.test(r)), `expected choose hint in ${JSON.stringify(info.needsRows)}`);
    assert.ok(info.machines.some((m) => m.state === "offline" && /gpu-01/i.test(m.text)), `expected offline gpu-01 in ${JSON.stringify(info.machines)}`);
    // Ticket 16: herdgate (3 panes) keeps its header; herdview_v2 (1 pane) is a single row named after the space.
    assert.ok(info.spaces.some((s) => s.startsWith("herdgate")), `expected the herdgate space, got ${JSON.stringify(info.spaces)}`);
    assert.ok(!info.spaces.some((s) => s.startsWith("herdview_v2")), `a one-pane space has no header row: ${JSON.stringify(info.spaces)}`);
    assert.ok(info.panes.some((p) => p.startsWith("herdview_v2")), `the lone pane takes its space's name: ${JSON.stringify(info.panes)}`);
    assert.ok(info.panes.length >= 4, `expected panes, got ${JSON.stringify(info.panes)}`);
    assert.match(info.needsBlock ?? "", /Needs you/i, `needs block: ${info.needsBlock}`);
    assert.ok(info.paneSubs.some((sub) => sub.includes("…/herdgate/herdview_v2")), `pane second lines show the folder: ${JSON.stringify(info.paneSubs)}`);
    assert.ok(info.activity && info.settings, "footer Activity and Settings present");
  });

  await step("shots: 1440 desktop Terminal dark & light + contrast audit + terminal palette tokens", async () => {
    const checkTermTokens = async (label) => {
      const pal = await page.eval(() => {
        const resolveColor = (v) => {
          const s = document.createElement("span");
          s.style.color = v;
          document.body.appendChild(s);
          const out = getComputedStyle(s).color;
          s.remove();
          return out;
        };
        const root = getComputedStyle(document.documentElement);
        const rows = document.querySelector(".xterm-rows");
        const scroller = document.querySelector(".xterm-scrollable-element") ?? document.querySelector(".xterm-viewport");
        return {
          fg: getComputedStyle(rows).color,
          bg: getComputedStyle(scroller).backgroundColor,
          wantFg: resolveColor(root.getPropertyValue("--aui-term-fg").trim()),
          wantBg: resolveColor(root.getPropertyValue("--aui-term-bg").trim()),
        };
      });
      assert.equal(pal.fg, pal.wantFg, `${label} xterm fg matches --aui-term-fg`);
      assert.equal(pal.bg, pal.wantBg, `${label} xterm bg matches --aui-term-bg`);
    };

    await fit(page, "desktop 1440 dark");
    await checkTermTokens("1440 dark");
    await shot(page, "home-1440-dark.png");
    const darkAudit = await auditContrast(page, '[data-testid="shell-frame"]');
    console.log(`     contrast 1440 dark: ${darkAudit.checked} nodes, min ink ratio ${darkAudit.minInk}, <11px: ${darkAudit.sub11.length}`);
    assert.deepEqual(darkAudit.sub11, [], `text under 11px in dark: ${darkAudit.sub11.join(", ")}`);
    assert.ok(darkAudit.minInk >= 4.5, `dark ink contrast ${darkAudit.minInk} < 4.5`);

    await page.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(250);
    await checkTermTokens("1440 light");
    await shot(page, "home-1440-light.png");
    const lightAudit = await auditContrast(page, '[data-testid="shell-frame"]');
    console.log(`     contrast 1440 light: ${lightAudit.checked} nodes, min ink ratio ${lightAudit.minInk} (${lightAudit.worst}), <11px: ${lightAudit.sub11.length}`);
    assert.deepEqual(lightAudit.sub11, [], `text under 11px in light: ${lightAudit.sub11.join(", ")}`);
    assert.ok(lightAudit.minInk >= 4.5, `light ink contrast ${lightAudit.minInk} < 4.5`);

    await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(200);
  });

  await step("centre breadcrumb, Terminal ⇄ Chat toggle (no terminal remount), folded tools, parsed prompt choices, send into pane", async () => {
    const crumb = await page.eval(() => document.querySelector('[data-testid="workbench-breadcrumb"]')?.textContent?.trim());
    assert.match(crumb, /herdgate.*kit-first/i, `breadcrumb: ${crumb}`);
    const mountsBefore = await page.eval(() => document.querySelector('[data-testid="workbench-pane-terminal"]')?.dataset.mount);

    // Switch to Chat view
    await page.eval(() => document.querySelector('[data-testid="workbench-view-chat"]').click());
    await page.until(() => !!document.querySelector('[data-testid="workbench-chat-view"]'), "chat view shown", 5000);
    await page.until(() => document.querySelector('[data-testid="workbench-chat-view"] [data-testid="workbench-agent-choice"]')?.dataset.choiceKind === "number", "chat waiting choices parsed from screen", 5000);
    await delay(300);
    await shot(page, "home-chat-1440-dark.png");
    const chatText = await page.eval(() => document.querySelector('[data-testid="workbench-chat-view"]').innerText);
    assert.match(chatText, /Update|Read|Bash/, "folded tool calls rendered from agents.timeline");
    assert.match(chatText, /npm test -- --only s4-agents/, "waiting question shown in chat card");

    const chatChoices = await page.eval(() => [...document.querySelectorAll('[data-testid="workbench-chat-view"] [data-testid="workbench-agent-choice"]')].map((el) => ({
      label: el.querySelector("span")?.textContent?.trim(),
      choice: el.dataset.choice,
      kind: el.dataset.choiceKind,
    })));
    assert.deepEqual(chatChoices, [
      { label: "Yes", choice: "1", kind: "number" },
      { label: "Yes, and don't ask again", choice: "2", kind: "number" },
      { label: "No", choice: "3", kind: "number" },
    ], "chat waiting card shows Claude Code's parsed numbered choices");

    // Clicking option 2 in Chat sends number key "2" via pane.send_keys (NOT typing text)
    const beforeChoice = sentWrites.length;
    await page.eval(() => document.querySelector('[data-testid="workbench-chat-view"] [data-testid="workbench-agent-choice"][data-choice="2"]').click());
    await delay(250);
    assert.equal(sentWrites.length, beforeChoice + 1, "one RPC for numbered choice");
    assert.deepEqual(sentWrites.at(-1), { backend: "tui", method: "pane.send_keys", params: { pane_id: "w1:p1", keys: ["2"] } });

    // Light shot of Chat view
    await page.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(200);
    await shot(page, "home-chat-1440-light.png");
    await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(200);

    // Send a message from Chat view -> types into the pane
    const beforeWrites = sentWrites.length;
    await page.eval(() => {
      const input = document.querySelector('[data-testid="workbench-chat-input"]'); // learn-01: the shared field is a textarea
      const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set;
      set.call(input, "run the suite");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.eval(() => document.querySelector('[data-testid="workbench-chat-send"]').click());
    await page.until(() => document.querySelector('[data-testid="workbench-chat-view"]').innerText.includes("run the suite"), "sent bubble visible", 5000);
    assert.ok(sentWrites.length > beforeWrites, "chat send wrote to pane backend");

    // Switch back to Terminal: terminal NEVER remounted
    await page.eval(() => document.querySelector('[data-testid="workbench-view-terminal"]').click());
    await page.until(() => !document.querySelector('[data-testid="workbench-chat-view"]'), "back to terminal", 5000);
    const mountsAfter = await page.eval(() => document.querySelector('[data-testid="workbench-pane-terminal"]')?.dataset.mount);
    assert.equal(mountsAfter, mountsBefore, "Terminal ⇄ Chat did not remount xterm");
  });

  await step("ticket 18: Chat view draws the pane's real session file through the adapter fence; a tool row opens to input and output", async () => {
    sessionOn = true;
    await page.eval(() => document.querySelector('[data-testid="workbench-view-chat"]').click());
    await page.until(() => !!document.querySelector('[data-testid="workbench-chat-view"]'), "chat view", 5000);
    await page.until(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === "ready", "transcript read", 8000);
    await delay(300);
    const view = await page.eval(() => {
      const v = document.querySelector('[data-testid="workbench-chat-view"]');
      return {
        bubbles: [...v.querySelectorAll(".self-end")].map((el) => el.textContent.trim()),
        cards: v.querySelectorAll('[data-testid="chat-tool-card"]').length,
        rows: [...v.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded]')].map((el) => el.innerText.trim().replace(/\s+/g, " ")),
        text: v.innerText,
      };
    });
    assert.deepEqual(view.bubbles, ["pull code mới nhánh main về"], "the user's line is a bubble on the right");
    assert.match(view.text, /Mình pull ngay/, "the assistant's prose is drawn");
    assert.match(view.text, /chạy test/, "inline **bold** lost its markers");
    assert.equal(view.cards, 1, "consecutive tool calls share one card");
    assert.deepEqual(view.rows, ["Bash git pull --ff-only 318ms", "Edit lib/i18n.ts +3 41ms", "Read 05-shots/settings-1440-light.png 12ms"], "one row per call: summary, diff, duration");
    assert.ok(!/agents\.timeline|No transcript|no agent session/i.test(view.text), "no fallback text while the file answers");
    // A row opens to its input and output; the transcript did not need `agents.timeline` for this pane.
    await page.eval(() => document.querySelector('[data-testid="chat-tool-card"] button[aria-expanded]').click());
    await page.until(() => document.querySelector('[data-testid="workbench-chat-view"] pre')?.textContent?.includes("git pull --ff-only"), "tool input shown", 3000);
    assert.match(await page.eval(() => document.querySelector('[data-testid="workbench-chat-view"]').innerText), /Already up to date\./, "tool output shown");
    await shot(page, "home-chat-transcript-1440-dark.png");
    // The device never named a file: the only transcript.read the adapter saw named the pane.
    const reads = app.tui.rpcCalls.filter((c) => c.method === "transcript.read").map((c) => c.params);
    assert.ok(reads.length >= 1 && reads.every((p) => p.pane === "w1:p1" && !("file" in p) && !("path" in p)), `transcript.read params: ${JSON.stringify(reads)}`);
    // The body came apart, by id, for the same pane: the list itself never carried input/output (the 256 KiB frame).
    const bodyCalls = app.tui.rpcCalls.filter((c) => c.method === "transcript.entry").map((c) => c.params);
    assert.equal(bodyCalls.length, 1, "one entry fetch for the one row opened");
    assert.deepEqual(Object.keys(bodyCalls[0]).sort(), ["id", "pane"], "the fetch names a pane and an entry id, nothing else");
    assert.equal(bodyCalls[0].pane, "w1:p1");
    assert.match(bodyCalls[0].id, /^t:\d+$/, "the id is the adapter's own, not a path");
    await shot(page, "home-chat-transcript-1440-dark.png");
    // A tool that read an image: the row opens to a thumbnail, fetched by id in chunks (the list carried only a count).
    const row = await page.eval(() => [...document.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded]')].map((el) => el.innerText.trim().replace(/\s+/g, " ")));
    assert.match(row.at(-1), /^Read 05-shots\/settings-1440-light\.png 12ms/, `the Read row is drawn: ${JSON.stringify(row)}`);
    const before = app.tui.rpcCalls.filter((c) => c.method === "transcript.image").length;
    assert.equal(before, 0, "nothing fetched an image before the row opened: the list carried only the count");
    await page.eval(() => [...document.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded]')].at(-1).click());
    await page.until(() => !!document.querySelector('[data-testid="workbench-chat-view"] button[aria-label="Open image 1"] img'), "thumbnail drawn", 5000);
    const img = await page.eval(() => { const i = document.querySelector('[data-testid="workbench-chat-view"] button[aria-label="Open image 1"] img'); return { src: i.src.slice(0, 5), w: i.naturalWidth, h: i.naturalHeight }; });
    assert.deepEqual(img, { src: "data:", w: 1, h: 1 }, "the thumbnail is a data URL assembled from the chunks, decoded (1×1), and the list never carried it");
    const imageCalls = app.tui.rpcCalls.filter((c) => c.method === "transcript.image").map((c) => c.params);
    assert.ok(imageCalls.length >= 1, "chunks were fetched");
    assert.ok(imageCalls.every((p) => Object.keys(p).sort().join() === "id,n,offset,pane" && p.pane === "w1:p1" && p.offset % 4 === 0), `every chunk names a pane, an entry id, an image number and a 4-aligned offset: ${JSON.stringify(imageCalls)}`);
    assert.ok(imageCalls.every((p) => /^t:\d+$/.test(p.id)), "ids are the adapter's own, not paths");
    await page.eval(() => document.querySelector('[data-testid="workbench-chat-view"] button[aria-label="Open image 1"]').click());
    await page.until(() => !!document.querySelector('[data-testid="workbench-chat-lightbox"] img'), "lightbox open", 3000);
    await shot(page, "home-chat-lightbox-1440-dark.png");
    await page.key("\uE00C");
    await page.until(() => !document.querySelector('[data-testid="workbench-chat-lightbox"]'), "lightbox closed on Escape", 3000);
    await page.eval(() => document.querySelector('[data-testid="workbench-view-terminal"]').click());
    await page.until(() => !document.querySelector('[data-testid="workbench-chat-view"]'), "back to terminal", 5000);
    sessionOn = false;
  });

  // ---- learn-04: chat display levels (Full / Collapse tool calls / Collapse turns) over a three-turn session; the last turn live ----
  // page functions are serialized: selectors and regexes travel as arguments (the harness law)
  const CHAT_VIEW = '[data-testid="workbench-chat-view"]', SUMMARY = '[data-testid="workbench-turn-summary"]', LEVEL_ROW = '[data-testid="settings-chat-display"]';
  const levelShape = (p) => p.eval((viewSel, sumSel, cardSel) => {
    const v = document.querySelector(viewSel);
    const summaries = [...v.querySelectorAll(sumSel)].map((el) => ({ text: el.innerText.trim().replace(/\s+/g, " "), expanded: el.getAttribute("aria-expanded"), failed: !!el.querySelector('[data-tone="danger"]') }));
    const cards = [...v.querySelectorAll(cardSel)];
    return {
      summaries,
      cards: cards.length,
      rows: cards.flatMap((c) => [...c.querySelectorAll("button[aria-expanded]")].map((el) => el.innerText.trim().replace(/\s+/g, " "))),
    };
  }, CHAT_VIEW, SUMMARY, '[data-testid="chat-tool-card"]');
  const setLevel = async (p, label) => {
    await p.eval(() => { location.hash = "#settings/appearance"; });
    await p.until((sel) => !!document.querySelector(sel), "settings layer", 6000, '[data-testid="settings-layer"]');
    await delay(250);
    await p.eval((sel, re) => { const el = [...document.querySelectorAll(`${sel} [role="radio"]`)].find((el) => new RegExp(re).test(el.innerText)); el?.click(); }, LEVEL_ROW, label);
    await p.until((sel, re) => [...document.querySelectorAll(`${sel} [role="radio"]`)].some((el) => new RegExp(re).test(el.innerText) && el.getAttribute("aria-checked") === "true"), `level ${label}`, 4000, LEVEL_ROW, label);
    await p.eval(() => { history.replaceState(null, "", location.pathname + location.search); window.dispatchEvent(new HashChangeEvent("hashchange")); });
    await p.until((sel) => !document.querySelector(sel), "settings closed", 4000, '[data-testid="settings-layer"]');
    // the "Saved" toast covers the composer for a few seconds; the shots are of the transcript, so let it go
    await p.until(() => !/Saved: Chat display|Đã lưu: Hiển thị chat/.test(document.body.innerText), "the saved toast gone", 8000);
    await delay(200);
  };
  // the scroller's first visible row: its stable key and where it sits on screen
  const firstVisible = (p) => p.eval((viewSel) => {
    const v = document.querySelector(viewSel);
    const anyRow = v.querySelector("[data-row-key]");
    const list = anyRow.parentElement;
    const scroller = list.closest(".overflow-y-auto");
    const edge = scroller.getBoundingClientRect().top;
    const first = [...list.children].find((el) => el.getBoundingClientRect().bottom > edge);
    return { scrollTop: Math.round(scroller.scrollTop), key: first?.dataset.rowKey ?? null, turn: first?.dataset.turn ?? null, top: Math.round(first?.getBoundingClientRect().top ?? -1), edge: Math.round(edge) };
  }, CHAT_VIEW);
  // scroll so the card of a turn (its summary's `data-turn`) is the first visible row
  const parkOn = async (p, nth) => p.eval((viewSel, sumSel, n) => {
    const v = document.querySelector(viewSel);
    const summary = [...v.querySelectorAll(sumSel)][n].closest("[data-row-key]");
    const card = [...v.querySelectorAll('[data-row-key^="tools-"]')].find((el) => el.dataset.turn === summary.dataset.turn);
    const scroller = card.closest(".overflow-y-auto");
    scroller.scrollTop += card.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 1;
    return { key: card.dataset.rowKey, turn: card.dataset.turn };
  }, CHAT_VIEW, SUMMARY, nth);
  let clock04 = Date.parse("2026-12-11T11:59:08.000Z");
  const stamp04 = (ms = 1000) => new Date((clock04 += ms)).toISOString();
  const line04 = (message) => JSON.stringify({ type: "message", id: "x", timestamp: stamp04(), message });
  const user04 = (text) => line04({ role: "user", content: [{ type: "text", text }] });
  const say04 = (text) => line04({ role: "assistant", content: [{ type: "text", text }] });
  /** a finished call: toolCall + toolResult, `durationMs` real */
  const call04 = (id, name, args, durationMs, output, isError = false) => [
    line04({ role: "assistant", content: [{ type: "toolCall", id, name, arguments: args }] }),
    line04({ role: "toolResult", toolCallId: id, toolName: name, content: [{ type: "text", text: output }], isError, durationMs }),
  ];
  // Three turns: the first with two calls (318 + 41 ms), the second with sixteen (12 + 1500 error + 14 × 100 ms; tall enough to scroll),
  // the third live — its last call has no result, so the view polls (every 4 s) until it ends.
  const session04 = [
    user04("pull code mới nhánh main về"), say04("Mình pull ngay."),
    ...call04("c1", "bash", { command: "git pull --ff-only" }, 318, "Already up to date."),
    ...call04("c2", "edit", { path: "/home/bom/source/herdgate/src/lib/i18n.ts", oldText: "a\n", newText: "a\nb\n" }, 41, "The file has been updated."),
    say04("Xong bước một."),
    user04("chạy test"),
    ...call04("c9", "bash", { command: "npm test" }, 12, "1504 pass"),
    ...Array.from({ length: 14 }, (_, i) => call04(`c${11 + i}`, "bash", { command: `npm test -- shard ${i + 1}` }, 100, "ok")).flat(),
    ...call04("c10", "bash", { command: "npm run typecheck" }, 1500, "error TS2322", true), // the turn's last call fails: the summary carries the error
    user04("sửa lại test"), say04("Đang sửa."),
    line04({ role: "assistant", content: [{ type: "toolCall", id: "c5", name: "bash", arguments: { command: "npm test -- chat-display" } }] }),
  ];
  const result04 = {};

  await step("learn-04: Full / Collapse tool calls / Collapse turns from Settings › Appearance; a summary row per ended turn; the live turn stays flat", async () => {
    writeFileSync(sessionFile, session04.join("\n") + "\n");
    assert.equal(await page.eval(() => localStorage.getItem("herdview.pref.chat.display")), null, "nothing stored: the default level");
    sessionOn = true;
    await page.eval(() => document.querySelector('[data-testid="workbench-view-chat"]').click());
    await page.until((sel) => document.querySelector(sel)?.dataset.transcript === "ready", "transcript read", 8000, CHAT_VIEW);
    await delay(300);
    // default = Collapse tool calls = today's look: a card per run, no summary
    const tools = await levelShape(page);
    assert.deepEqual(tools.summaries, [], "no summary rows at the default level");
    assert.equal(tools.cards, 3, "a card per run: two calls, sixteen calls, the running one");
    assert.equal(tools.rows.length, 19, `one row per call: ${JSON.stringify(tools.rows)}`);
    assert.deepEqual(tools.rows.slice(0, 4).map((r) => r.split(" ").slice(0, 2).join(" ")), ["Bash git", "Edit lib/i18n.ts", "Bash npm", "Bash npm"], `rows: ${JSON.stringify(tools.rows)}`);
    await shot04(page, "chat-level-tools-1440-dark.png");
    await page.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(300);
    await shot04(page, "chat-level-tools-1440-light.png");
    await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(200);

    // Full: a card per call
    await setLevel(page, "^Full$");
    const full = await levelShape(page);
    assert.equal(await page.eval(() => JSON.parse(localStorage.getItem("herdview.pref.chat.display"))), "full", "the level is the chat.display pref");
    assert.deepEqual(full.summaries, []);
    assert.equal(full.cards, 19, "Full: every call its own card");
    await shot04(page, "chat-level-full-1440-dark.png");
    await page.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(300);
    await shot04(page, "chat-level-full-1440-light.png");
    await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(200);

    // Collapse turns: the two ended turns are summary rows; the live one is flat
    await setLevel(page, "Collapse turns");
    const turns = await levelShape(page);
    assert.deepEqual(turns.summaries, [
      { text: "2 tools · 359ms", expanded: "false", failed: false },
      { text: "16 tools · 2.9s Error", expanded: "false", failed: true },
    ], `summaries: ${JSON.stringify(turns.summaries)}`);
    assert.equal(turns.cards, 1, "only the live turn's call is a card");
    assert.match(turns.rows[0], /^Bash npm test -- chat-display/, `the live call: ${JSON.stringify(turns.rows)}`);
    await shot04(page, "chat-level-turns-1440-dark.png");
    await page.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(300);
    await shot04(page, "chat-level-turns-1440-light.png");
    await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(200);

    // click a summary: its rows under it; click again: folded
    await page.eval((sel) => document.querySelectorAll(sel)[0].click(), SUMMARY);
    await page.until((sel) => document.querySelectorAll(sel)[0]?.getAttribute("aria-expanded") === "true", "summary 1 expanded", 3000, SUMMARY);
    const opened = await levelShape(page);
    assert.equal(opened.summaries[0].expanded, "true");
    assert.equal(opened.summaries[1].expanded, "false", "the other turn stays folded");
    assert.equal(opened.cards, 2, "turn 1's run as one card under its summary, plus the live call");
    assert.deepEqual(opened.rows.slice(0, 2), ["Bash git pull --ff-only 318ms", "Edit lib/i18n.ts +1 41ms"], `rows under the summary: ${JSON.stringify(opened.rows)}`);
    await shot04(page, "chat-level-turns-open-1440-dark.png");
    await page.eval((sel) => document.querySelectorAll(sel)[0].click(), SUMMARY);
    await page.until((sel) => document.querySelectorAll(sel)[0]?.getAttribute("aria-expanded") === "false", "summary 1 folded", 3000, SUMMARY);
    assert.equal((await levelShape(page)).cards, 1, "folded again");

    // the reader's place across a fold: both turns open, parked on turn 2's card (detached from the end), the level changes above it
    await page.eval((sel) => document.querySelectorAll(sel)[0].click(), SUMMARY);
    await page.eval((sel) => document.querySelectorAll(sel)[1].click(), SUMMARY);
    await page.until((sel) => [...document.querySelectorAll(sel)].every((el) => el.getAttribute("aria-expanded") === "true"), "both summaries expanded", 3000, SUMMARY);
    const parked = await parkOn(page, 1);
    await delay(250);
    const before = await firstVisible(page);
    assert.equal(before.key, parked.key, `parked on turn 2's card (${JSON.stringify({ parked, before })}})`);
    assert.ok(before.top - before.edge <= 2, `the card is the first visible row (${JSON.stringify(before)})`);
    const summaryHeights = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => Math.round(el.closest("[data-row-key]").getBoundingClientRect().height)), SUMMARY);
    await setLevel(page, "^Full$");
    const after = await firstVisible(page);
    assert.equal(after.key, before.key, "Full keeps the run's first call as the card key");
    assert.ok(Math.abs(after.top - before.top) <= 2, `the fold above (two summary rows, ${summaryHeights.reduce((a, b) => a + b, 0)} px) did not move the reading position: ${JSON.stringify({ before, after })}`);
    result04.position = { summaryHeights, before: before.top, after: after.top };
    await setLevel(page, "Collapse turns");
    await page.until((sel) => document.querySelectorAll(sel).length === 2, "two summaries again", 4000, SUMMARY);

    // the live turn ends (the file grows a result): the poll folds it; the reader, parked above, stays put
    const beforeEnd = await firstVisible(page);
    const readsBefore = app.tui.rpcCalls.filter((c) => c.method === "transcript.read").length;
    appendFileSync(sessionFile, line04({ role: "toolResult", toolCallId: "c5", toolName: "bash", content: [{ type: "text", text: "4 pass" }], isError: false, durationMs: 2200 }) + "\n");
    await page.until((sel) => document.querySelectorAll(sel).length === 3, "the live turn folded when its call ended", 15000, SUMMARY);
    assert.ok(app.tui.rpcCalls.filter((c) => c.method === "transcript.read").length > readsBefore, "the running poll re-read the file");
    const afterEnd = await firstVisible(page);
    assert.equal(afterEnd.key, beforeEnd.key, "the row under the reader's eyes is the same");
    assert.ok(Math.abs(afterEnd.top - beforeEnd.top) <= 2 && Math.abs(afterEnd.scrollTop - beforeEnd.scrollTop) <= 2, `a fold below the reader moves nothing: ${JSON.stringify({ beforeEnd, afterEnd })}`);
    const ended = await levelShape(page);
    assert.deepEqual(ended.summaries.map((s) => s.text), ["2 tools · 359ms", "16 tools · 2.9s Error", "1 tool · 2.2s"], `after the fold: ${JSON.stringify(ended.summaries)}`);
    assert.equal(ended.cards, 2, "turns 1 and 2 still open (their cards), the live call folded away");
    await page.eval(() => document.querySelector('[data-testid="workbench-jump-latest"]').click());
    await page.until(() => !document.querySelector('[data-testid="workbench-jump-latest"]'), "back at the end", 4000);
    await page.eval((sel) => document.querySelectorAll(sel)[2].click(), SUMMARY);
    await page.until((sel) => document.querySelectorAll(sel)[2]?.getAttribute("aria-expanded") === "true", "summary 3 expanded", 3000, SUMMARY);
    const third = await levelShape(page);
    assert.deepEqual(third.rows.filter((r) => /chat-display/.test(r)), ["Bash npm test -- chat-display 2.2s"], `the ended call's row: ${JSON.stringify(third.rows)}`);
    await shot04(page, "chat-level-turns-ended-1440-dark.png");
    await page.eval((sel) => document.querySelectorAll(sel)[2].click(), SUMMARY);
    await page.eval(() => document.querySelector('[data-testid="workbench-view-terminal"]').click());
    await page.until((sel) => !document.querySelector(sel), "back to terminal", 5000, CHAT_VIEW);
    console.log("learn-04 desktop:", JSON.stringify(result04));
  });

  // ---- learn-05: the outline rail and find in chat, over the same three-turn session ----
  const OUTLINE = '[data-testid="workbench-chat-outline"]', OUTLINE_LIST = '[data-testid="workbench-chat-outline-list"]', TICK = '[data-testid="workbench-chat-outline-tick"]';
  const FIND = '[data-testid="workbench-chat-find"]', FIND_INPUT = '[data-testid="workbench-chat-find-input"]', FIND_COUNT = '[data-testid="workbench-chat-find-count"]';
  const railShape = (p) => p.eval((railSel, tickSel, viewSel) => {
    const rail = document.querySelector(railSel);
    const scroller = document.querySelector(viewSel).querySelector(".overflow-y-auto");
    const r = rail.getBoundingClientRect(), s = scroller.getBoundingClientRect();
    return {
      ticks: [...document.querySelectorAll(tickSel)].map((el) => ({ index: el.dataset.index, selected: el.getAttribute("aria-selected"), bar: getComputedStyle(el.firstElementChild).backgroundColor })),
      paddingRight: getComputedStyle(scroller).paddingRight, right: Math.round(r.right), scrollerRight: Math.round(s.right), width: Math.round(r.width),
      role: rail.getAttribute("role"), label: rail.getAttribute("aria-label"),
    };
  }, OUTLINE, TICK, CHAT_VIEW);
  const tickStates = (p) => p.eval((tickSel) => [...document.querySelectorAll(tickSel)].map((el) => el.getAttribute("aria-selected")), TICK);
  // a user bubble's place relative to the scroller: `inView` = wholly inside; `atTop` = at the top edge (+ the 48 px bias)
  const bubbleInView = (p, nth) => p.eval((viewSel, n) => {
    const v = document.querySelector(viewSel);
    const scroller = v.querySelector(".overflow-y-auto");
    const bubble = [...v.querySelectorAll('[data-row-key^="u:"]')][n];
    const r = bubble.getBoundingClientRect(), s = scroller.getBoundingClientRect();
    return { top: Math.round(r.top - s.top), bottom: Math.round(r.bottom - s.top), inView: r.top >= s.top - 1 && r.bottom <= s.bottom + 1, atTop: r.top >= s.top - 1 && r.top <= s.top + 48 };
  }, CHAT_VIEW, nth);
  const setFind = (p, value) => p.eval((sel, text) => {
    const el = document.querySelector(sel);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, FIND_INPUT, value);
  const findCount = (p) => p.eval((sel) => document.querySelector(sel)?.textContent.trim(), FIND_COUNT);
  // a count reached: polled from Node (a page function cannot call back into Node)
  const untilCount = async (p, text, ms = 4000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if ((await findCount(p)) === text) return;
      await delay(100);
    }
    throw new Error(`the find count never read "${text}" (last: ${await findCount(p)})`);
  };
  const flashOn = (p) => p.eval((viewSel) => {
    const el = document.querySelector(viewSel).querySelector('[class*="ring-(--aui-focus)"]');
    if (!el) return null;
    const scroller = el.closest(".overflow-y-auto");
    const r = el.getBoundingClientRect(), s = scroller.getBoundingClientRect();
    return { entry: el.dataset.entry ?? el.dataset.rowKey, text: el.innerText.trim().replace(/\s+/g, " ").slice(0, 40), inView: r.top >= s.top - 1 && r.bottom <= s.bottom + 1 };
  }, CHAT_VIEW);

  await step("learn-05: the outline rail — three prompts, three ticks, the one in view inked; the list on hover and on focus; a click or Enter jumps; find in chat — Ctrl+F, n / m, next / prev, Escape", async () => {
    sessionOn = true;
    // Full: every call its own card, so the transcript is taller than the view and the reader scrolls (the tick follows)
    await setLevel(page, "^Full$");
    await page.eval(() => document.querySelector('[data-testid="workbench-view-chat"]').click());
    await page.until((sel) => document.querySelector(sel)?.dataset.transcript === "ready", "transcript read", 8000, CHAT_VIEW);
    await page.until((sel) => !!document.querySelector(sel), "the outline rail", 5000, OUTLINE);
    await delay(600);
    const rail = await railShape(page);
    assert.ok(await page.eval((viewSel) => { const s = document.querySelector(viewSel).querySelector(".overflow-y-auto"); return s.scrollHeight > s.clientHeight && s.scrollTop > 0; }, CHAT_VIEW), "a transcript taller than the view, stuck at the end");
    assert.deepEqual(rail.ticks.map((t) => t.index), ["0", "1", "2"], "three prompts, three ticks");
    assert.deepEqual(rail.ticks.map((t) => t.selected), ["false", "false", "true"], `the prompt in view (the last, at the end) is the inked tick: ${JSON.stringify(rail.ticks)}`);
    assert.notEqual(rail.ticks[0].bar, rail.ticks[2].bar, "the inked tick and the others are different colours");
    assert.equal(rail.paddingRight, "32px", "the scroller's right padding grew by 16 px while the rail is shown");
    assert.ok(rail.right <= rail.scrollerRight && rail.right >= rail.scrollerRight - 12, `the rail sits inside the scroller's right padding: ${rail.right} / ${rail.scrollerRight}`);
    assert.equal(rail.width, 12, "a 12 px rail");
    assert.equal(rail.role, "listbox");
    assert.equal(rail.label, "Outline");

    // a real hover opens the list: the prompts on one line, their age, the active row marked
    await page.hover({ x: rail.right - 6, y: 420 });
    await page.until((sel) => !!document.querySelector(sel), "the outline list", 3000, OUTLINE_LIST);
    const list = await page.eval((listSel) => {
      const l = document.querySelector(listSel);
      const r = l.getBoundingClientRect();
      return { width: Math.round(r.width), maxHeight: getComputedStyle(l).maxHeight, right: Math.round(r.right), rows: [...l.querySelectorAll("button")].map((b) => ({ text: b.innerText.trim().replace(/\s+/g, " "), current: b.getAttribute("aria-current") })) };
    }, OUTLINE_LIST);
    assert.equal(list.width, 320, "the list is 320 px wide");
    assert.equal(list.maxHeight, "320px", "at most eleven 28 px rows");
    assert.ok(list.right <= rail.right, `the list sits left of the rail: ${list.right} / ${rail.right}`);
    assert.deepEqual(list.rows.map((r) => r.text.replace(/\s+\d+[smhd]$/, "")), ["pull code mới nhánh main về", "chạy test", "sửa lại test"], `the prompts: ${JSON.stringify(list.rows)}`);
    assert.ok(list.rows.every((r) => /\d+[smhd]$/.test(r.text)), "each row carries its age");
    assert.deepEqual(list.rows.map((r) => r.current), ["false", "false", "true"], "the active prompt is marked");
    await shot05(page, "outline-list-1440-dark.png");
    await page.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(300);
    await shot05(page, "outline-list-1440-light.png");
    await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(200);

    // click the first prompt: its bubble comes to the top edge (the jump's "start"), the first tick is inked, the list closes
    await page.eval((sel) => document.querySelector(sel).querySelectorAll("button")[0].click(), OUTLINE_LIST);
    await delay(700);
    const first = await bubbleInView(page, 0);
    assert.ok(first.inView && first.atTop, `the first prompt's bubble is in view, at the top edge: ${JSON.stringify(first)}`);
    assert.deepEqual(await tickStates(page), ["true", "false", "false"], "the first tick is the one in view");
    assert.equal(await page.eval((sel) => !!document.querySelector(sel), OUTLINE_LIST), false, "the list closed after the pick");
    // a tick click jumps to its prompt (the third)
    await page.eval((sel) => document.querySelectorAll(sel)[2].click(), TICK);
    await delay(700);
    assert.ok((await bubbleInView(page, 2)).inView, "the third prompt's bubble is in view after its tick");
    assert.deepEqual(await tickStates(page), ["false", "false", "true"]);

    // keyboard: focus opens the list, ArrowUp moves, Enter jumps to that tick's prompt
    await page.eval((sel) => document.querySelector(sel).focus(), OUTLINE);
    await page.until((sel) => !!document.querySelector(sel), "the list on focus", 3000, OUTLINE_LIST);
    await page.key("\uE013");
    await page.key("\uE007");
    await delay(700);
    assert.ok((await bubbleInView(page, 1)).inView, "the second prompt's bubble is in view after ArrowUp + Enter");
    assert.deepEqual(await tickStates(page), ["false", "true", "false"]);
    // the phone has no rail: checked in the phone section
    // the rail goes away with fewer than three prompts? (the fixture has three) — the model's test covers it

    // find in chat: Ctrl+F on the view (the focus is on the view, not a field) opens the bar with the field focused
    await page.eval((sel) => document.querySelector(sel).focus(), CHAT_VIEW);
    await page.chord("\uE009", "f");
    await page.until((sel) => !!document.querySelector(sel), "the find bar", 3000, FIND);
    assert.equal(await page.eval((sel) => document.activeElement?.closest(sel) !== null, FIND), true, "the field has the focus");
    await setFind(page, "npm test");
    await untilCount(page, "1 / 16");
    const flash = await flashOn(page);
    assert.ok(flash && flash.inView, `the first match's row is in view and flashes: ${JSON.stringify(flash)}`);
    assert.match(flash.text, /^Bash npm test/, `the first match is the "npm test" call: ${flash.text}`);
    assert.equal(await page.eval((sel) => /in the last/.test(document.querySelector(sel).innerText), FIND), false, "no scope note: this session is whole");
    await delay(500); // the buttons fade back in from disabled (the kit's transition)
    const buttons = await page.eval(() => ["workbench-chat-find-prev", "workbench-chat-find-next"].map((id) => { const b = document.querySelector(`[data-testid="${id}"]`); const cs = getComputedStyle(b); return { id, disabled: b.disabled, color: cs.color, bg: cs.backgroundColor, opacity: cs.opacity, text: b.innerText, w: Math.round(b.getBoundingClientRect().width) }; }));
    console.log("find buttons:", JSON.stringify(buttons));
    assert.ok(buttons.every((b) => !b.disabled && b.opacity === "1" && b.color !== "rgba(0, 0, 0, 0)" && b.w > 20), `the buttons are legible: ${JSON.stringify(buttons)}`);
    await shot05(page, "find-1440-dark.png"); // after the buttons' fade-in
    // Enter = next, Shift+Enter = previous; the buttons agree
    const scrollBefore = await page.eval((viewSel) => document.querySelector(viewSel).querySelector(".overflow-y-auto").scrollTop, CHAT_VIEW);
    await page.key("\uE007");
    await untilCount(page, "2 / 16");
    await delay(700); // the reveal scrolls smoothly
    assert.notEqual(await page.eval((viewSel) => document.querySelector(viewSel).querySelector(".overflow-y-auto").scrollTop, CHAT_VIEW), scrollBefore, "next scrolled to the second match");
    await page.chord("\uE008", "\uE006");
    await untilCount(page, "1 / 16");
    await page.click('[data-testid="workbench-chat-find-next"]');
    await untilCount(page, "2 / 16");
    await page.click('[data-testid="workbench-chat-find-prev"]');
    await untilCount(page, "1 / 16");
    // diacritics: "chay" finds "chạy"
    await setFind(page, "chay");
    await untilCount(page, "1 / 1");
    // nothing: 0 / 0, the buttons disabled, no jump
    await setFind(page, "zzz-nothing");
    await untilCount(page, "0 / 0");
    assert.equal(await page.eval(() => document.querySelector('[data-testid="workbench-chat-find-next"]').disabled && document.querySelector('[data-testid="workbench-chat-find-prev"]').disabled), true, "nothing to step through");
    assert.equal(await flashOn(page), null, "nothing flashes");
    // Escape closes; the focus returns to the view
    await page.key("\uE00C");
    await page.until((sel) => !document.querySelector(sel), "the bar closed on Escape", 3000, FIND);
    assert.equal(await page.eval((sel) => document.activeElement?.getAttribute("data-testid") === "workbench-chat-view", CHAT_VIEW), true, "the focus is back on the view");
    // the pane menu says "Find in chat" in Chat view and opens the bar (the phone's only way)
    await page.click('[data-testid="workbench-pane-menu"]');
    await page.until(() => document.querySelectorAll('[role="menuitem"]').length > 0, "pane menu", 4000);
    const labels = await page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent.trim()));
    assert.ok(labels.includes("Find in chat") && !labels.includes("Find in pane"), `Find in chat, not Find in pane: ${JSON.stringify(labels)}`);
    await page.textClick("Find in chat", '[role="menuitem"]');
    await page.until((sel) => !!document.querySelector(sel), "the bar from the menu", 3000, FIND);
    await page.key("\uE00C");
    await page.until((sel) => !document.querySelector(sel), "closed again", 3000, FIND);
    // with the focus in the composer's field, Ctrl+F is not the chat's (a field keeps its own chords)
    await page.eval(() => document.querySelector('[data-testid="workbench-chat-input"]').focus());
    await page.chord("\uE009", "f");
    await delay(400);
    assert.equal(await page.eval((sel) => !!document.querySelector(sel), FIND), false, "no bar while the composer's field has the focus");
    await page.eval(() => document.querySelector('[data-testid="workbench-view-terminal"]').click());
    await page.until((sel) => !document.querySelector(sel), "back to terminal", 5000, CHAT_VIEW);
    await page.click('[data-testid="workbench-pane-menu"]');
    await page.until(() => document.querySelectorAll('[role="menuitem"]').length > 0, "pane menu in Terminal view", 4000);
    assert.ok((await page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent.trim()))).includes("Find in pane"), "in Terminal view the item is the pane's find");
    await page.key("\uE00C");
    await setLevel(page, "Collapse tools");
    sessionOn = false;
  });

  await step("learn-07: a pane finishes while another is selected — Finished · 1 in the sidebar, the row's dot, the card on Needs you; opening the pane clears it; Mute {machine} hides the next finish and never a wait", async () => {
    // The fixture: w1:p2 (codex) is working; w1:p1 (claude, selected) is blocked. A status changes only on a reconnect.
    const P2 = '[data-testid="shell-pane-row"][data-key="tui:w1:p2"]', P1 = '[data-testid="shell-pane-row"][data-key="tui:w1:p1"]';
    const FINISHED = '[data-testid="shell-needs-finished"]', DOT = '[data-testid="attention-finished-dot"]', NEEDS = '[data-testid="shell-needs-you"]';
    const codex = () => snapshot.agents.find((agent) => agent.pane_id === "w1:p2");
    const flip = async (status, msg) => {
      codex().agent_status = status;
      codex().msg = msg;
      app.dropConnections();
    };
    const sidebarState = () => page.eval(([finishedSel, needsSel, p2Sel]) => ({
      finished: document.querySelector(finishedSel)?.textContent?.trim().replace(/\s+/g, " ") ?? null,
      needs: document.querySelector(needsSel)?.getAttribute("aria-label") ?? null,
      dot: !!document.querySelector(p2Sel)?.closest('[role="treeitem"]')?.querySelector('[data-testid="attention-finished-dot"]'),
      bell: document.querySelector(p2Sel)?.closest('[role="treeitem"]')?.querySelector('[data-testid="attention-finished-dot"], [data-muted]') !== null,
      muted: document.querySelector(p2Sel)?.closest('[role="treeitem"]')?.querySelector('[data-muted]')?.getAttribute("data-muted") ?? null,
    }), [FINISHED, NEEDS, P2]);
    // Back on the workbench with p1 selected (Terminal view), the sidebar open.
    await page.eval(() => document.querySelector('[data-testid="workbench-view-terminal"]')?.click());
    await page.until((sel) => !!document.querySelector(sel), "the pane rows", 8000, P2);
    await delay(300);
    const before = await sidebarState();
    assert.equal(before.finished, null, `no Finished header while codex works: ${JSON.stringify(before)}`);
    assert.equal(before.dot, false);

    // working → done while p1 is selected
    await flip("done", "Unit tests passed");
    await page.until((sel) => !!document.querySelector(sel), "Finished · 1 in the sidebar", 20000, FINISHED);
    await delay(300);
    const after = await sidebarState();
    assert.equal(after.finished, "Finished · 1", `the header: ${after.finished}`);
    assert.equal(after.dot, true, "the p2 row carries the finished dot");
    assert.equal(after.needs, before.needs, `the waiting count did not move: ${before.needs} → ${after.needs}`);
    assert.equal(after.muted, null, "nothing is muted");
    await shot07(page, "sidebar-finished-1440-dark.png");
    await page.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(300);
    await shot07(page, "sidebar-finished-1440-light.png");
    await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(200);

    // Needs you: the header opens the view (a client navigation keeps the store); the card under Running, the quiet Done lane without p2
    await page.click(FINISHED);
    await page.until(() => !!document.querySelector('[data-testid="agents-finished-card"]'), "the finished card", 8000);
    const lane = await page.eval(() => ({
      header: document.querySelector('[data-testid="agents-finished-header"]')?.textContent?.trim().replace(/\s+/g, " "),
      card: document.querySelector('[data-testid="agents-finished-card"]')?.textContent?.trim().replace(/\s+/g, " "),
      cardKey: document.querySelector('[data-testid="agents-finished-card"]')?.dataset.key,
      doneKeys: [...document.querySelectorAll('[data-testid="agents-done-row"]')].map((row) => row.dataset.key),
      running: document.querySelectorAll('[data-testid="agents-running-row"]').length,
    }));
    assert.match(lane.header ?? "", /^Finished · 1\s+While you were away/, `the lane header: ${lane.header}`);
    assert.equal(lane.cardKey, "tui:w1:p2", "the card is codex's");
    assert.match(lane.card ?? "", /tests.*Finished (just now|\d+s? ago|\d+m ago)/, `the card: ${lane.card}`);
    assert.equal(await page.eval(() => document.querySelector('[data-testid="agents-finished-line"]')?.textContent?.trim()), "Unit tests passed", "no session file for codex: the status's own message is the line");
    assert.ok(!lane.doneKeys.includes("tui:w1:p2"), `p2 left the quiet Done lane: ${lane.doneKeys}`);
    assert.equal(lane.running, 0, "nothing runs now");
    await shot07(page, "needs-you-finished-1440-dark.png");
    // Opening the card opens the pane: after the stay the finish is seen — header and dot go.
    await page.click('[data-testid="agents-finished-card"] button');
    await page.until((sel) => !document.querySelector(sel), "the finish cleared by viewing", 8000, FINISHED);
    await page.until((sel) => !document.querySelector(sel), "the dot gone", 8000, DOT);
    assert.equal(await page.eval(() => location.pathname.startsWith("/w")), true, "the pane opened in the workbench");
    assert.equal((await sidebarState()).dot, false);

    // Mute: select p1 again (a client navigation), make codex finish again, mute the machine from p1's row menu.
    await page.click(P1);
    await page.until(() => document.querySelector('[data-testid="workbench-header"]')?.textContent?.includes("kit-first"), "p1 selected", 8000);
    await flip("working", "Running unit tests");
    // A positive wait: the row itself says codex works (the dot was already gone after the visit).
    await page.until((sel) => /working/.test(document.querySelector(sel)?.textContent ?? ""), "codex working again", 20000, P2);
    await delay(500);
    await flip("done", "Unit tests passed");
    await page.until((sel) => !!document.querySelector(sel), "Finished · 1 again", 20000, FINISHED);
    await page.eval((sel) => document.querySelector(sel).closest('[role="treeitem"]').querySelector('[data-testid="explorer-row-menu"]').click(), P1);
    await page.until(() => !!document.querySelector('[data-testid="explorer-actions"]'), "the row menu", 5000);
    const items = await page.eval(() => [...document.querySelectorAll('[data-testid="explorer-actions"] button')].map((b) => `${b.dataset.testid}:${b.textContent.trim()}`));
    assert.ok(items.some((item) => item.startsWith("attention-mute-machine:Mute ")), `a Mute {machine} item: ${JSON.stringify(items)}`);
    assert.ok(items.some((item) => item.startsWith("attention-mute-space:Mute ")), `a Mute {space} item: ${JSON.stringify(items)}`);
    await delay(600); // the dialog's enter animation: the items fade in
    await shot07(page, "row-menu-mute-1440-dark.png");
    await page.click('[data-testid="attention-mute-machine"]');
    await page.until((sel) => !document.querySelector(sel), "the finish hidden by the mute", 5000, FINISHED);
    const muted = await sidebarState();
    assert.equal(muted.needs, before.needs, `the wait on the same machine still shows: ${muted.needs}`);
    assert.equal(muted.muted, "true", "the p2 row shows the muted bell");
    assert.equal(await page.eval((sel) => document.querySelector(sel)?.closest('[role="treeitem"]')?.querySelector('[data-muted]') !== null, P1), true, "the p1 row too (same machine)");
    // Unmute from the same menu: the finish is news again.
    await page.eval((sel) => document.querySelector(sel).closest('[role="treeitem"]').querySelector('[data-testid="explorer-row-menu"]').click(), P1);
    await page.until(() => !!document.querySelector('[data-testid="explorer-actions"]'), "the row menu again", 5000);
    assert.match(await page.eval(() => document.querySelector('[data-testid="attention-mute-machine"]')?.textContent ?? ""), /^Unmute /);
    await page.click('[data-testid="attention-mute-machine"]');
    await page.until((sel) => !!document.querySelector(sel), "the finish back", 5000, FINISHED);
    assert.equal((await sidebarState()).muted, null, "no bell after the unmute");

    // Restore the fixture: codex works again (the mark clears).
    await flip("working", "Running unit tests");
    await page.until((sel) => /working/.test(document.querySelector(sel)?.textContent ?? ""), "codex working at the end", 20000, P2);
    await page.until((sel) => !document.querySelector(sel), "no Finished header at the end", 8000, FINISHED);
    await page.until((sel) => !document.querySelector(sel), "no dot at the end", 8000, DOT);
  });

  await step("inline Shell / Text / Key composer sends to the pane", async () => {
    const beforeWrites = sentWrites.length;
    await page.eval(() => {
      const input = document.querySelector('[data-testid="workbench-inline-input"]');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(input, "echo hi");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.eval(() => document.querySelector('[data-testid="workbench-inline-send"]').click());
    await page.until(() => document.querySelector('[data-testid="workbench-inline-input"]').value === "", "inline draft cleared", 5000);
    assert.ok(sentWrites.length > beforeWrites, "inline composer sent to backend");
  });

  await step("right Agent panel shows parsed numbered choices (sends number key), falls back to Quick Replies when unnumbered, hides for plain shell", async () => {
    await page.until(() => document.querySelector('[data-testid="workbench-agent-panel"] [data-testid="workbench-agent-choice"]')?.dataset.choiceKind === "number", "panel choices parsed", 5000);
    const panelText = await page.eval(() => document.querySelector('[data-testid="workbench-agent-panel"]').innerText);
    assert.match(panelText, /Needs your answer/i);
    assert.match(panelText, /Subagents/i);
    assert.match(panelText, /This session/i);
    assert.match(panelText, /herdview-v2-kit-first/);

    const panelChoices = await page.eval(() => [...document.querySelectorAll('[data-testid="workbench-agent-panel"] [data-testid="workbench-agent-choice"]')].map((el) => ({
      label: el.querySelector("span")?.textContent?.trim(),
      choice: el.dataset.choice,
      kind: el.dataset.choiceKind,
    })));
    assert.deepEqual(panelChoices, [
      { label: "Yes", choice: "1", kind: "number" },
      { label: "Yes, and don't ask again", choice: "2", kind: "number" },
      { label: "No", choice: "3", kind: "number" },
    ], "agent panel renders Claude Code's real choices, not Quick Replies");

    const beforeWrites = sentWrites.length;
    await page.eval(() => document.querySelector('[data-testid="workbench-agent-panel"] [data-testid="workbench-agent-choice"][data-choice="1"]').click());
    await delay(250);
    assert.equal(sentWrites.length, beforeWrites + 1, "agent choice sent one RPC");
    assert.deepEqual(sentWrites.at(-1), { backend: "tui", method: "pane.send_keys", params: { pane_id: "w1:p1", keys: ["1"] } }, "clicking choice 1 sends key '1', never types 'yes'");

    // Select hc waiting pane ("deploy") with no numbered choices -> falls back to Quick Replies
    await page.eval(() => {
      const rows = [...document.querySelectorAll('[data-testid="shell-pane-row"]')];
      rows.find((r) => /deploy/.test(r.textContent))?.click();
    });
    await page.until(() => document.querySelector('[data-testid="workbench-agent-panel"] [data-testid="workbench-agent-choice"]')?.dataset.choiceKind === "quick", "quick replies fallback on unnumbered prompt", 5000);
    const quickLabels = await page.eval(() => [...document.querySelectorAll('[data-testid="workbench-agent-panel"] [data-testid="workbench-agent-choice"]')].map((el) => el.querySelector("span")?.textContent?.trim()));
    assert.deepEqual(quickLabels, ["yes", "no", "continue", "stop", "explain"], "unnumbered prompt keeps Quick Replies");

    // Select plain shell pane ("shell"): right agent panel hides
    await page.eval(() => {
      const rows = [...document.querySelectorAll('[data-testid="shell-pane-row"]')];
      rows.find((r) => r.querySelector('[data-part="title"]')?.textContent.trim() === "shell")?.click();
    });
    await page.until(() => !document.querySelector('[data-testid="workbench-agent-panel"]'), "agent panel hidden for plain shell", 5000);

    // Switch back to agent pane
    await page.eval(() => {
      const rows = [...document.querySelectorAll('[data-testid="shell-pane-row"]')];
      rows.find((r) => /kit-first/.test(r.textContent))?.click();
    });
    await page.until(() => !!document.querySelector('[data-testid="workbench-agent-panel"]'), "agent panel restored", 5000);
  });

  await step("⌘K command menu lists herdview panes/machines/actions (no kit demo commands) and runs actions", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-palette-open"]').click());
    await page.until(() => !!document.querySelector('[data-testid="shell-palette"]'), "palette open", 5000);
    await delay(300);
    await shot(page, "palette-1440-dark.png");
    const palText = await page.eval(() => document.querySelector('[data-testid="shell-palette"]').innerText);
    assert.match(palText, /kit-first/i, "lists panes");
    assert.match(palText, /gpu-01|build-box/i, "lists machines");
    assert.ok(!/Write an email|Gmail|Billing/i.test(palText), "zero kit demo commands");
    await page.key("\uE00C");
    await page.until(() => !document.querySelector('[data-testid="shell-palette"]'), "palette closed by Escape", 5000);
  });

  await step("user menu Language (EN default, VI opt-in) and Appearance (Theme) really act; no Log out / Billing", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-user-menu"]').click());
    await page.until(() => !!document.querySelector('.ui-as-menu'), "user menu open", 5000);
    const menuText = await page.eval(() => document.querySelector('.ui-as-menu').innerText);
    assert.ok(!/Log out|Billing|Download apps/i.test(menuText), `unexpected items in user menu: ${menuText}`);
    assert.match(menuText, /Language/i);
    assert.match(menuText, /Appearance/i);

    // Trigger Appearance -> Light
    await page.eval(() => {
      const btn = [...document.querySelectorAll('.ui-as-menu [role="menuitem"]')].find((el) => /Appearance/i.test(el.textContent));
      btn.dispatchEvent(new PointerEvent("pointerenter", { bubbles: true }));
      btn.click();
    });
    await page.until(() => [...document.querySelectorAll('.ui-as-menu [role="menuitemradio"], .ui-as-menu [role="menuitem"]')].some((el) => /^Light$/i.test(el.textContent.trim())), "appearance submenu", 5000);
    await page.eval(() => [...document.querySelectorAll('.ui-as-menu [role="menuitemradio"], .ui-as-menu [role="menuitem"]')].find((el) => /^Light$/i.test(el.textContent.trim())).click());
    await page.until(() => document.documentElement.dataset.theme === "light", "theme switched to light", 5000);

    // Switch back to Dark
    await page.eval(() => document.querySelector('[data-testid="shell-user-menu"]').click());
    await page.until(() => !!document.querySelector('.ui-as-menu'), "user menu open 2", 5000);
    await page.eval(() => {
      const btn = [...document.querySelectorAll('.ui-as-menu [role="menuitem"]')].find((el) => /Appearance/i.test(el.textContent));
      btn.dispatchEvent(new PointerEvent("pointerenter", { bubbles: true }));
      btn.click();
    });
    await page.until(() => [...document.querySelectorAll('.ui-as-menu [role="menuitemradio"], .ui-as-menu [role="menuitem"]')].some((el) => /^Dark$/i.test(el.textContent.trim())), "dark option", 5000);
    await page.eval(() => [...document.querySelectorAll('.ui-as-menu [role="menuitemradio"], .ui-as-menu [role="menuitem"]')].find((el) => /^Dark$/i.test(el.textContent.trim())).click());
    await page.until(() => document.documentElement.dataset.theme === "dark", "theme back to dark", 5000);

    // Switch Language -> Tiếng Việt and back to English
    await page.eval(() => document.querySelector('[data-testid="shell-user-menu"]').click());
    await page.until(() => !!document.querySelector('.ui-as-menu'), "user menu open 3", 5000);
    await page.eval(() => {
      const btn = [...document.querySelectorAll('.ui-as-menu [role="menuitem"]')].find((el) => /Language/i.test(el.textContent));
      btn.dispatchEvent(new PointerEvent("pointerenter", { bubbles: true }));
      btn.click();
    });
    await page.until(() => [...document.querySelectorAll('.ui-as-menu [role="menuitemradio"], .ui-as-menu [role="menuitem"]')].some((el) => /Tiếng Việt/i.test(el.textContent)), "vi option", 5000);
    await page.eval(() => [...document.querySelectorAll('.ui-as-menu [role="menuitemradio"], .ui-as-menu [role="menuitem"]')].find((el) => /Tiếng Việt/i.test(el.textContent)).click());
    await page.until(() => document.documentElement.lang === "vi", "switched to vi", 8000);

    await page.eval(() => document.querySelector('[data-testid="shell-user-menu"]').click());
    await page.until(() => !!document.querySelector('.ui-as-menu'), "user menu open 4", 5000);
    await page.eval(() => {
      const btn = [...document.querySelectorAll('.ui-as-menu [role="menuitem"]')].find((el) => /Ngôn ngữ|Language/i.test(el.textContent));
      btn.dispatchEvent(new PointerEvent("pointerenter", { bubbles: true }));
      btn.click();
    });
    await page.until(() => [...document.querySelectorAll('.ui-as-menu [role="menuitemradio"], .ui-as-menu [role="menuitem"]')].some((el) => /English/i.test(el.textContent)), "en option", 5000);
    await page.eval(() => [...document.querySelectorAll('.ui-as-menu [role="menuitemradio"], .ui-as-menu [role="menuitem"]')].find((el) => /English/i.test(el.textContent)).click());
    await page.until(() => document.documentElement.lang === "en", "back to en", 8000);
  });

  await step("New dialog opens from sidebar + button and closes on Escape", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-new-open"]').click());
    await page.until(() => !!document.querySelector('[data-testid="shell-new"]'), "new dialog", 5000);
    await page.key("\uE00C");
    await page.until(() => !document.querySelector('[data-testid="shell-new"]'), "new closed", 5000);
  });

  await step("learn-12: the New dialog is built once per open — cancel, reopen, and the first frame is the view's default kind with the label typed in the last open gone from it", async () => {
    const DIALOG = '[data-testid="shell-new"]', OPEN = '[data-testid="shell-new-open"]';
    // What the dialog looks like the moment it lands in the DOM: the kind and the first field's value. This is the frame
    // the old one-instance dialog painted with the previous open's kind and label (`NewDialog.tsx:92-98` reset them in an
    // effect, after that commit), so it is read with no delay on purpose.
    const readFrame = async () => page.eval((dialog) => {
      const el = document.querySelector(dialog);
      return el ? { kind: el.dataset.kind, value: el.querySelector("input")?.value ?? null } : null;
    }, DIALOG);
    await page.eval((open) => document.querySelector(open).click(), OPEN);
    const fresh = await page.until((dialog) => {
      const el = document.querySelector(dialog);
      return el ? { kind: el.dataset.kind, value: el.querySelector("input")?.value ?? null } : false;
    }, "the New dialog", 5000, DIALOG);
    // A kind that draws a Name field (the Workbench default, Pane, has none), and a label typed into it.
    await page.textClick("Tab", `${DIALOG} [role="radio"], ${DIALOG} button`);
    await page.until((dialog) => document.querySelector(dialog)?.dataset.kind === "tab", "the Tab kind", 4000, DIALOG);
    await page.eval((dialog) => {
      const input = document.querySelector(`${dialog} input`);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "stale label");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, DIALOG);
    await delay(200);
    assert.equal(await page.eval((dialog) => document.querySelector(`${dialog} input`)?.value, DIALOG), "stale label", "the label is in the field");
    await page.textClick("Cancel", `${DIALOG} button`);
    await page.until((dialog) => !document.querySelector(dialog), "the New dialog closed", 5000, DIALOG);

    // Reopen and read the frame that paints first: the click, then one requestAnimationFrame inside the page, so no round
    // trip stands between the open and the read. A stale reset would be visible in exactly this frame.
    const reopened = await page.eval((open, dialog) => new Promise((resolve) => {
      document.querySelector(open).click();
      requestAnimationFrame(() => {
        const el = document.querySelector(dialog);
        resolve(el ? { kind: el.dataset.kind, value: el.querySelector("input")?.value ?? null } : null);
      });
    }), OPEN, DIALOG) ?? await readFrame();
    assert.ok(reopened, `the New dialog is in the DOM as soon as it is opened: ${JSON.stringify(reopened)}`);
    assert.equal(reopened.kind, fresh.kind, `the reopen starts on the view's default kind (${fresh.kind}), not on the last pick`);
    assert.ok(reopened.value === null || reopened.value === "", `no label is left over from the last open: ${JSON.stringify(reopened.value)}`);
    await delay(300);
    assert.deepEqual(await readFrame(), reopened, "and no effect re-derives it after the open: this form resets nothing");
    await page.key("\uE00C");
    await page.until((dialog) => !document.querySelector(dialog), "the New dialog closed", 5000, DIALOG);
  });

  await step("mod+b collapses and expands sidebar; mod+1..4 navigate views", async () => {
    await page.eval(() => document.body.focus());
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true })));
    await page.until(() => document.querySelector('.ui-as-app')?.hasAttribute("data-collapsed"), "collapsed", 5000);
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true })));
    await page.until(() => !document.querySelector('.ui-as-app')?.hasAttribute("data-collapsed"), "expanded", 5000);

    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "3", ctrlKey: true, bubbles: true })));
    await page.until(() => location.pathname.startsWith("/machines"), "mod+3 -> /machines", 8000);
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "4", ctrlKey: true, bubbles: true })));
    await page.until(() => location.pathname.startsWith("/activity"), "mod+4 -> /activity", 8000);
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "1", ctrlKey: true, bubbles: true })));
    await page.until(() => location.pathname.startsWith("/w"), "mod+1 -> /w", 8000);
  });

  await step("render error keeps sidebar chrome working, offers report + retry, and recovers", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-palette-open"]').click());
    await page.until(() => !!document.querySelector('[data-testid="shell-palette"]'), "palette", 5000);
    await page.eval(() => [...document.querySelectorAll('[data-testid="shell-palette"] [role=option]')].find((el) => /error page/i.test(el.textContent))?.click());
    await page.until(() => !!document.querySelector('[data-testid="shell-error"]'), "error box", 8000);
    assert.ok(await page.eval(() => !!document.querySelector('[data-testid="shell-sidebar"]')), "sidebar survives error");
    await page.eval(() => document.querySelector('[data-testid="shell-error-report"]').click());
    await page.until(() => !!document.querySelector(".ui-tsc [data-kind]"), "toast feedback", 8000);
    await page.eval(() => document.querySelector('[data-testid="shell-error-retry"]').click());
    await page.until(() => !document.querySelector('[data-testid="shell-error"]'), "retry recovers", 5000);
  });

  await step("deep-link chooser asks for an unknown host and never guesses", async () => {
    await page.navigate(`${origin}/agents#host=0123456789ab&pane=w1:p1`);
    await page.until(() => !!document.querySelector('[data-testid="shell-link-chooser"]'), "deep-link chooser", 15000);
    const text = await page.eval(() => document.querySelector('[data-testid="shell-link-chooser"]').textContent);
    assert.match(text, /not in your fleet/i);
    await page.key("\uE00C");
    await page.until(() => !document.querySelector('[data-testid="shell-link-chooser"]'), "chooser closed", 5000);
  });

  await step("learn-08: the right bar counts on its tabs — Git shows the repo's changed files, Files none, Agent the waits; the three pages wear the frame's bands and the bar's toggle is gone off the workbench", async () => {
    const GIT_TAB = '[data-testid="rightbar-tab-git"]', AGENT_TAB = '[data-testid="rightbar-tab-agent"]', FILES_TAB = '[data-testid="rightbar-tab-files"]';
    // The three framed pages: the path, the screen's own testid, its title, and the name its shots are written under.
    const FRAME_PAGES = [
      ["/needs-you", "agents-screen", "Needs you", "needs-you"],
      ["/machines", "machines-screen", "Machines", "machines"],
      ["/activity", "insights-screen", "Activity", "activity"],
    ];
    const tabState = (sel) => page.eval((sel) => {
      const el = document.querySelector(sel);
      return el ? { count: el.getAttribute("data-count"), text: el.textContent.trim().replace(/\s+/g, " "), width: Math.round(el.getBoundingClientRect().width) } : null;
    }, sel);
    // The workbench, p1 selected, the bar open on the Git tab (its own header button opens the dock on that tab).
    await page.navigate(`${origin}/w`);
    await page.until(() => !!document.querySelector('[data-testid="workbench-pane-terminal"]'), "the terminal", 20000);
    await page.eval(() => document.querySelector('[data-testid="workbench-view-terminal"]')?.click());
    await delay(300);
    const widthBefore = (await tabState(FILES_TAB))?.width ?? null;
    await page.click('[data-testid="workbench-header-git"]');
    await page.until((sel) => !!document.querySelector(sel), "the Git tab", 8000, GIT_TAB);
    // A count arrives from `git.status`; the badge's box was reserved, so the tab keeps its width (L9).
    await page.until((sel) => document.querySelector(sel)?.getAttribute("data-count") !== "", "the Git count", 15000, GIT_TAB);
    await delay(500);
    const git = await tabState(GIT_TAB);
    assert.equal(git.count, String(GIT_CHANGED_FILES.length), `the Git tab counts the fixture's changed files: ${JSON.stringify(git)}`);
    assert.equal(git.text.replace(/^Git/, "").trim(), String(GIT_CHANGED_FILES.length), `the badge sits in the tab: ${git.text}`);
    assert.equal(widthBefore, (await tabState(FILES_TAB))?.width, "the count did not shift the neighbouring tab");
    const agent = await tabState(AGENT_TAB);
    assert.match(agent?.count ?? "", /^[1-9]\d*$/, `the Agent tab counts the panes that wait: ${JSON.stringify(agent)}`);
    assert.equal(agent.count, agent.text.replace(/^Agent\s*/, ""), "the number in the badge is the number in data-count");
    assert.equal((await tabState(FILES_TAB)).count, "", "Files has no count, and its data-count says so");
    await shot08(page, "workbench-rightbar-git-count-1440-dark.png");
    assert.equal(await page.eval(() => !!document.querySelector('[data-testid="workbench-agent-panel-toggle"]')), true, "on the workbench the bar's toggle is always there");

    // Needs you: the frame's bands, and no right-bar toggle — the bar has nothing to show on this page.
    await page.navigate(`${origin}/needs-you`);
    await page.until((sel) => !!document.querySelector(sel), "the Needs you page", 20000, '[data-testid="agents-screen"]');
    await delay(700);
    const bands = await page.eval(() => {
      const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { h: Math.round(b.height), pad: Math.round(parseFloat(getComputedStyle(el).paddingLeft)) }; };
      return {
        header: box('[data-testid="page-frame-header"]'),
        toolbar: box('[data-testid="page-frame-toolbar"]'),
        notice: box('[data-testid="page-frame-notice"]'),
        title: document.querySelector('[data-testid="page-frame-header"] h1')?.textContent ?? null,
        toggle: !!document.querySelector('[data-testid="workbench-agent-panel-toggle"]'),
        floating: !!document.querySelector(".ui-as-panel-open"),
      };
    });
    assert.equal(bands.title, "Needs you", `the frame's title: ${bands.title}`);
    assert.equal(bands.header?.h, 52, "the desktop header band is 52 px");
    assert.equal(bands.header?.pad, 24, `the header pads with the page gutter: ${bands.header?.pad}`);
    assert.equal(bands.toolbar?.h, 42, `the toolbar band is 42 px: ${JSON.stringify(bands.toolbar)}`);
    assert.equal(bands.notice, null, "Needs you has no notice, so the band is not rendered at all");
    assert.equal(bands.toggle, false, "no right-bar toggle on Needs you");
    assert.equal(bands.floating, false, "and no floating panel button either");

    // All three wear the same frame (same bands, their own toolbar).
    for (const [path, screen, title, shotName] of FRAME_PAGES) {
      await page.navigate(`${origin}${path}`);
      await page.until((sel) => !!document.querySelector(sel), path, 15000, `[data-testid="${screen}"]`);
      await delay(700);
      const seen = await page.eval((screen) => ({
        header: Math.round(document.querySelector('[data-testid="page-frame-header"]')?.getBoundingClientRect().height ?? 0),
        toolbar: Math.round(document.querySelector('[data-testid="page-frame-toolbar"]')?.getBoundingClientRect().height ?? 0),
        title: document.querySelector('[data-testid="page-frame-header"] h1')?.textContent ?? null,
        sameRoot: document.querySelector(`[data-testid="${screen}"]`) === document.querySelector('[data-testid="page-frame-header"]')?.parentElement,
        links: [...document.querySelectorAll('[data-testid="shell-secondary-nav"] a, [data-testid="shell-secondary-nav"] button')].map((el) => el.textContent.trim()),
      }), screen);
      assert.equal(seen.title, title, `${path}: the frame's title`);
      assert.equal(seen.header, 52, `${path}: a 52 px header band`);
      assert.equal(seen.toolbar, 42, `${path}: a 42 px toolbar band`);
      assert.equal(seen.sameRoot, true, `${path}: the frame is the page's root, so the screen's own testid stays on it`);
      // Needs you has no secondary nav of its own (its siblings live in the sidebar); the other two keep one band.
      const expectedLinks = path === "/needs-you" ? [] : ["Machines", "Activity", "Settings"];
      assert.deepEqual(seen.links, expectedLinks, `${path}: the cross-page links: ${JSON.stringify(seen.links)}`);
      await shot08(page, `${shotName}-frame-1440-dark.png`);
    }

    // Light: the same bands and the same gutter on all three pages — a band's colours come from the page tokens, so a
    // theme switch changes nothing about the frame's measurements.
    for (const [path, screen, , shotName] of FRAME_PAGES) {
      await page.navigate(`${origin}${path}`);
      await page.until((sel) => !!document.querySelector(sel), `${path} in light`, 15000, `[data-testid="${screen}"]`);
      // The attribute is set by hand; a document still committing its navigation (or the boot script) can put the
      // stored theme back once, so set it again until it holds for 500 ms — the measurement below is what matters.
      for (let attempt = 0; attempt < 3; attempt++) {
        await page.eval(() => { document.documentElement.dataset.theme = "light"; });
        await delay(500);
        if ((await page.eval(() => document.documentElement.dataset.theme)) === "light") break;
      }
      const lit = await page.eval(() => {
        const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { h: Math.round(b.height), pad: Math.round(parseFloat(getComputedStyle(el).paddingLeft)) }; };
        return {
          theme: document.documentElement.dataset.theme,
          header: box('[data-testid="page-frame-header"]'),
          gutter: getComputedStyle(document.querySelector('[data-testid="page-frame-header"]').parentElement).getPropertyValue("--page-gutter").trim(),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      assert.equal(lit.theme, "light", `${path}: the theme switch landed`);
      assert.equal(lit.header?.h, 52, `${path}: a 52 px header band in light`);
      assert.equal(lit.header?.pad, 24, `${path}: the 24 px gutter in light`);
      assert.equal(lit.gutter, "1.5rem", `${path}: --page-gutter is the same in light`);
      assert.ok(lit.overflow <= 0, `${path}: no sideways scroll in light: ${lit.overflow}`);
      await shot08(page, `${shotName}-frame-1440-light.png`);
    }

    // The phone: the same frame at 48 px with a 16 px gutter, the drawer toggle still top-left, both themes.
    const phone08 = await browser.page(`${origin}/needs-you`, { width: 390, height: 844 }, { dpr: PRESETS.phone.dpr, firstRun: true });
    try {
      for (const [path, screen, , shotName] of FRAME_PAGES) {
        if (path !== "/needs-you") await phone08.navigate(`${origin}${path}`);
        await phone08.until((sel) => !!document.querySelector(sel), `${path} on the phone`, 20000, `[data-testid="${screen}"]`);
        await delay(700);
        const phoneBands = await phone08.eval(() => {
          const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { h: Math.round(b.height), pad: Math.round(parseFloat(getComputedStyle(el).paddingLeft)), sw: el.scrollWidth, cw: el.clientWidth }; };
          return {
            header: box('[data-testid="page-frame-header"]'),
            toolbar: box('[data-testid="page-frame-toolbar"]'),
            gutter: getComputedStyle(document.querySelector('[data-testid="page-frame-header"]').parentElement).getPropertyValue("--page-gutter").trim(),
            drawer: !!document.querySelector('[data-testid="shell-sidebar-toggle"]'),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        assert.equal(phoneBands.header.h, 48, `${path}: the phone header band is 48 px`);
        assert.equal(phoneBands.header.pad, 16, `${path}: the phone gutter is 16 px: ${phoneBands.header.pad}`);
        assert.equal(phoneBands.gutter, "1rem", `${path}: --page-gutter on the phone: ${phoneBands.gutter}`);
        // The band wraps on the phone (tabs, then search) instead of scrolling sideways — one row of 42 px when it fits.
        assert.ok(phoneBands.toolbar === null || (phoneBands.toolbar.h >= 42 && phoneBands.toolbar.sw <= phoneBands.toolbar.cw), `${path}: the phone toolbar band, when there is one, is at least 42 px and never a sideways scroller: ${JSON.stringify(phoneBands.toolbar)}`);
        assert.equal(phoneBands.drawer, true, `${path}: the phone still opens the sidebar from the header's leading button`);
        assert.ok(phoneBands.overflow <= 0, `${path}: the phone page does not scroll sideways: ${phoneBands.overflow}`);
        await shot08(phone08, `${shotName}-frame-390-dark.png`);
        await phone08.eval(() => { document.documentElement.dataset.theme = "light"; });
        await delay(400);
        const inLight = await phone08.eval(() => ({
          pad: Math.round(parseFloat(getComputedStyle(document.querySelector('[data-testid="page-frame-header"]')).paddingLeft)),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }));
        assert.equal(inLight.pad, 16, `${path}: the 16 px phone gutter in light`);
        assert.ok(inLight.overflow <= 0, `${path}: the phone page does not scroll sideways in light: ${inLight.overflow}`);
        await shot08(phone08, `${shotName}-frame-390-light.png`);
        await phone08.eval(() => { document.documentElement.dataset.theme = "dark"; });
        await delay(200);
      }
    } finally {
      await phone08.close?.();
    }

    // Back on the workbench the toggle returns.
    await page.navigate(`${origin}/w`);
    await page.until((sel) => !!document.querySelector(sel), "the workbench again", 15000, '[data-testid="workbench-agent-panel-toggle"]');
  });

  await step("phone (390x844): compact bottom row, ⌨ input toggle, no bottom tab bar, drawer badge, top ⋯ nav, Chat & contrast", async () => {
    // Every open tab re-attaches on each `dropConnections()` below, and the tabs share one device, so an
    // attach record cannot say which page made it: whichever reconnected last was the one measured at
    // "attach cols fitted to 390px" — the desktop's 105 cols when it reconnected after the phone
    // (herdview-verify-flakes ticket 01). The main tab is done by here — only its error log is read after,
    // and the harness keeps that on this side — so close it: every attach from here on is the phone's.
    await page.close();
    const opensBefore = attachOpens.length;
    const phone = await browser.page(`${origin}/`, { width: 390, height: 844 }, { dpr: PRESETS.phone.dpr, firstRun: true });
    await phone.until(() => !!document.querySelector('[data-testid="workbench-header"]'), "phone header", 20000);
    await phone.until(() => !!document.querySelector('[data-testid="workbench-phone-bar"]'), "phone bottom row", 15000);
    await phone.until(() => document.querySelector(".xterm-rows")?.textContent?.includes("Do you want to proceed?"), "phone terminal painted", 15000);
    await delay(500);

    // Bottom tab bar is gone; idle Workbench has ONE compact bottom row only (no inline input yet)
    const idleChrome = await phone.eval(() => ({
      phoneTabBar: document.querySelectorAll('[data-testid="shell-phone-bar"], [data-testid="shell-phone-tab"]').length,
      inlineInput: document.querySelectorAll('[data-testid="workbench-inline-input"]').length,
      barHeight: Math.round(document.querySelector('[data-testid="workbench-phone-bar"]').getBoundingClientRect().height),
      kbRect: (() => {
        const r = document.querySelector('[data-testid="workbench-phone-keyboard"]')?.getBoundingClientRect();
        return r ? { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) } : null;
      })(),
      badge: document.querySelector('[data-testid="shell-drawer-badge"]')?.textContent?.trim() ?? null,
    }));
    assert.equal(idleChrome.phoneTabBar, 0, "bottom tab bar is gone at 390");
    assert.equal(idleChrome.inlineInput, 0, "inline input is hidden when idle at 390");
    assert.ok(idleChrome.barHeight <= 47, `idle phone bottom row height ${idleChrome.barHeight}px <= 47px (v1)`);
    assert.ok(idleChrome.kbRect && idleChrome.kbRect.w >= 44 && idleChrome.kbRect.h >= 44 && idleChrome.kbRect.r <= 390, `⌨ button at row end: ${JSON.stringify(idleChrome.kbRect)}`);
    assert.equal(idleChrome.badge, "2", "top-left drawer button carries Needs-you count badge 2");

    // learn-07: the badge counts a finish too (waiting + finished, a muted machine's excluded): codex ends while p1 is on screen.
    {
      const codex = snapshot.agents.find((agent) => agent.pane_id === "w1:p2");
      codex.agent_status = "done";
      codex.msg = "Unit tests passed";
      app.dropConnections();
      await phone.until(() => document.querySelector('[data-testid="shell-drawer-badge"]')?.textContent?.trim() === "3", "badge 2 + 1 finished", 20000);
      await phone.eval(() => document.querySelector('[data-testid="shell-sidebar-toggle"]').click());
      await phone.until(() => !!document.querySelector('[data-testid="shell-needs-finished"]'), "Finished · 1 in the drawer", 5000);
      const drawerFinished = await phone.eval(() => document.querySelector('[data-testid="shell-needs-finished"]')?.textContent?.trim().replace(/\s+/g, " "));
      assert.equal(drawerFinished, "Finished · 1", `the drawer's header: ${drawerFinished}`);
      await delay(300);
      await shot07(phone, "drawer-finished-390-dark.png");
      await phone.key("\uE00C");
      await phone.until(() => !document.querySelector('.ui-as-app')?.hasAttribute("data-drawer"), "phone drawer closed", 5000);
      codex.agent_status = "working";
      codex.msg = "Running unit tests";
      app.dropConnections();
      await phone.until(() => document.querySelector('[data-testid="shell-drawer-badge"]')?.textContent?.trim() === "2", "badge back to 2 (codex works)", 20000);
      // Each reconnect re-attaches the pane: the sample screen is pushed again; wait for the repaint.
      await phone.until(() => document.querySelector(".xterm-rows")?.textContent?.includes("then run the suite."), "phone terminal repainted after the reconnects", 20000);
    }

    // Terminal cols fitted to 390px viewport and no mid-word wrap
    const phoneOpen = attachOpens.slice(opensBefore).at(-1);
    assert.ok(phoneOpen && phoneOpen.cols >= 30 && phoneOpen.cols <= 64, `phone attach cols fitted to 390px: ${JSON.stringify(phoneOpen)}`);
    const termFit = await phone.eval(() => {
      const inner = document.querySelector('[data-testid="herdr-native-terminal"]')?.getBoundingClientRect();
      const screen = document.querySelector(".xterm-screen")?.getBoundingClientRect();
      const rows = [...document.querySelectorAll(".xterm-rows > div")].map((r) => r.textContent.trimEnd()).filter(Boolean);
      return { innerW: Math.round(inner?.width ?? 0), screenW: Math.round(screen?.width ?? 0), rows };
    });
    assert.ok(termFit.screenW <= termFit.innerW + 1, `phone xterm screen ${termFit.screenW}px fits inside ${termFit.innerW}px`);
    assert.ok(termFit.rows.some((r) => r.includes("then run the suite.")), `no mid-word wrap on 390: ${JSON.stringify(termFit.rows.slice(0, 4))}`);

    // Shared horizontal scroll reaches End AND joined 1/2/3 completely inside viewport
    const keyReach = await phone.eval(() => {
      const scroll = document.querySelector('[data-testid="workbench-phone-key-scroll"]');
      const keys = [...scroll.querySelectorAll('[data-testid="workbench-key"]')];
      const quick = [...scroll.querySelectorAll('[data-testid="workbench-quick-key"]')];
      const canScroll = scroll.scrollWidth > scroll.clientWidth;
      scroll.scrollLeft = scroll.scrollWidth;
      const scrollRect = scroll.getBoundingClientRect();
      const lastKey = keys.at(-1);
      const lastRect = lastKey?.getBoundingClientRect();
      const quickRects = quick.map((b) => {
        const r = b.getBoundingClientRect();
        return { d: b.dataset.key, l: Math.round(r.left), r: Math.round(r.right), inside: r.left >= scrollRect.left - 1 && r.right <= scrollRect.right + 1 };
      });
      scroll.scrollLeft = 0;
      return {
        canScroll,
        lastKey: lastKey?.dataset.key,
        lastVisible: Boolean(lastRect && lastRect.left >= scrollRect.left - 1 && lastRect.right <= scrollRect.right + 1),
        quickRects,
      };
    });
    assert.equal(keyReach.canScroll, true, "phone key scroll overflows and scrolls horizontally");
    assert.equal(keyReach.lastKey, "End");
    assert.equal(keyReach.lastVisible, true, "scrolling reaches End inside shared scroll");
    assert.deepEqual(keyReach.quickRects.map((q) => q.d), ["1", "2", "3"], "1/2/3 joined into the same scroll");
    for (const q of keyReach.quickRects) {
      assert.equal(q.inside, true, `quick number reachable inside shared scroll: ${JSON.stringify(q)}`);
    }

    // Idle Workbench shots + fit + contrast (dark & light)
    await fit(phone, "phone 390 idle dark");
    await shot(phone, "home-390-dark.png");
    await shot10(phone, "workbench-idle-390-dark.png");
    const pDark = await auditContrast(phone, '[data-testid="shell-frame"]');
    console.log(`     contrast 390 idle dark: ${pDark.checked} nodes, min ink ratio ${pDark.minInk}, <11px: ${pDark.sub11.length}`);
    assert.deepEqual(pDark.sub11, [], `phone <11px dark: ${pDark.sub11.join(", ")}`);
    assert.ok(pDark.minInk >= 4.5, `phone dark ink contrast ${pDark.minInk} < 4.5`);

    await phone.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(250);
    await shot(phone, "home-390-light.png");
    await shot10(phone, "workbench-idle-390-light.png");
    const pLight = await auditContrast(phone, '[data-testid="shell-frame"]');
    console.log(`     contrast 390 idle light: ${pLight.checked} nodes, min ink ratio ${pLight.minInk} (${pLight.worst}), <11px: ${pLight.sub11.length}`);
    assert.deepEqual(pLight.sub11, [], `phone <11px light: ${pLight.sub11.join(", ")}`);
    assert.ok(pLight.minInk >= 4.5, `phone light ink contrast ${pLight.minInk} < 4.5`);

    // ⌨ opens input above the key row and focuses it; Shell/Text/Key live in input's "⋯" menu with mode label in input
    await phone.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(150);
    await phone.click('[data-testid="workbench-phone-keyboard"]');
    await phone.until(() => !!document.querySelector('[data-testid="workbench-inline-input"]'), "phone input opened via ⌨", 5000);
    const opened = await phone.eval(() => {
      const input = document.querySelector('[data-testid="workbench-inline-input"]');
      const inputRect = document.querySelector('[data-testid="workbench-phone-input-bar"]').getBoundingClientRect();
      const keyRect = document.querySelector('[data-testid="workbench-phone-key-scroll"]').getBoundingClientRect();
      const mode = document.querySelector('[data-testid="workbench-inline-mode"]');
      return {
        focused: document.activeElement === input,
        aboveKeyRow: inputRect.bottom <= keyRect.top + 1,
        modeText: mode?.textContent?.trim(),
        modeAttr: mode?.dataset.mode,
      };
    });
    assert.equal(opened.focused, true, "⌨ focuses the inline input");
    assert.equal(opened.aboveKeyRow, true, "input opens above the key row");
    assert.equal(opened.modeText, "Shell", "current mode label visible in input");
    assert.equal(opened.modeAttr, "shell");

    await fit(phone, "phone 390 input open dark");
    await shot10(phone, "workbench-input-390-dark.png");
    const inDark = await auditContrast(phone, '[data-testid="workbench-phone-bar"]');
    assert.deepEqual(inDark.sub11, [], `phone input <11px dark: ${inDark.sub11.join(", ")}`);
    assert.ok(inDark.minInk >= 4.5, `phone input dark ink contrast ${inDark.minInk} < 4.5`);
    await phone.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(200);
    await shot10(phone, "workbench-input-390-light.png");
    const inLight = await auditContrast(phone, '[data-testid="workbench-phone-bar"]');
    assert.deepEqual(inLight.sub11, [], `phone input <11px light: ${inLight.sub11.join(", ")}`);
    assert.ok(inLight.minInk >= 4.5, `phone input light ink contrast ${inLight.minInk} < 4.5`);
    await phone.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await delay(150);

    // Switch Shell -> Text -> Key -> Shell via input's "⋯" menu
    for (const [label, expected] of [["Text", "text"], ["Key", "key"], ["Shell", "shell"]]) {
      await phone.click('[data-testid="workbench-chat-row"] button');
      await phone.until((txt) => [...document.querySelectorAll('[role="menuitemradio"], [role="menuitem"]')].some((el) => el.textContent.trim() === txt), `input ⋯ has ${label}`, 4000, label);
      await phone.eval((txt) => [...document.querySelectorAll('[role="menuitemradio"], [role="menuitem"]')].find((el) => el.textContent.trim() === txt).click(), label);
      await phone.until((m) => document.querySelector('[data-testid="workbench-inline-mode"]')?.dataset.mode === m, `mode switched to ${expected}`, 4000, expected);
      assert.equal(await phone.eval(() => document.querySelector('[data-testid="workbench-inline-mode"]')?.textContent?.trim()), label);
    }

    // Close on Esc
    await phone.eval(() => document.querySelector('[data-testid="workbench-inline-input"]').focus());
    await phone.key("\uE00C");
    await phone.until(() => !document.querySelector('[data-testid="workbench-inline-input"]'), "input closes on Esc", 4000);

    // Close on ⌨ again
    await phone.click('[data-testid="workbench-phone-keyboard"]');
    await phone.until(() => !!document.querySelector('[data-testid="workbench-inline-input"]'), "input reopened via ⌨", 4000);
    await phone.click('[data-testid="workbench-phone-keyboard"]');
    await phone.until(() => !document.querySelector('[data-testid="workbench-inline-input"]'), "input closes on ⌨ again", 4000);

    // Close on send-and-empty
    await phone.click('[data-testid="workbench-phone-keyboard"]');
    await phone.until(() => !!document.querySelector('[data-testid="workbench-inline-input"]'), "input reopened for send", 4000);
    const writesBefore = sentWrites.length;
    await phone.eval(() => {
      const el = document.querySelector('[data-testid="workbench-inline-input"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "git status");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await phone.click('[data-testid="workbench-inline-send"]');
    await phone.until(() => !document.querySelector('[data-testid="workbench-inline-input"]'), "input closes after send-and-empty", 5000);
    assert.ok(sentWrites.slice(writesBefore).some((w) => JSON.stringify(w).includes("git status")), "phone inline send wrote command");

    // Top "⋯" lists Needs you, Machines, Activity, Settings one tap away
    await phone.click('[data-testid="workbench-pane-menu"]');
    await phone.until(() => document.querySelectorAll('[role="menuitem"]').length >= 4, "top ⋯ menu open", 4000);
    const topMenuLabels = await phone.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent.trim()));
    for (const nav of ["Needs you", "Machines", "Activity", "Settings"]) {
      assert.ok(topMenuLabels.some((lbl) => lbl.includes(nav)), `top ⋯ includes ${nav}: ${JSON.stringify(topMenuLabels)}`);
    }
    await phone.key("\uE00C");
    await delay(150);

    // Phone Chat toggle: one compact input row, no tab bar, dark & light shots
    await phone.click('[data-testid="workbench-view-chat"]');
    await phone.until(() => !!document.querySelector('[data-testid="workbench-chat-view"]'), "phone chat view", 5000);
    await delay(300);
    const chatCheck = await phone.eval(() => {
      const form = document.querySelector('[data-testid="workbench-chat-input"]')?.closest("form");
      const footer = form?.parentElement;
      return {
        phoneTabs: document.querySelectorAll('[data-testid="shell-phone-bar"], [data-testid="shell-phone-tab"]').length,
        footerHeight: footer ? Math.round(footer.getBoundingClientRect().height) : null,
        hasFootnote: Boolean(footer?.querySelector("p")),
      };
    });
    assert.equal(chatCheck.phoneTabs, 0, "no bottom tab bar in phone Chat view");
    assert.equal(chatCheck.hasFootnote, false, "no footnote under compact Chat input on phone");
    assert.ok(chatCheck.footerHeight !== null && chatCheck.footerHeight <= 48, `compact phone Chat bar height ${chatCheck.footerHeight}px <= 48px`);
    await shot(phone, "home-chat-390-dark.png");
    await shot10(phone, "chat-390-dark.png");
    await phone.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(200);
    await shot10(phone, "chat-390-light.png");

    // learn-04: the three levels on the phone, over the same three-turn session (its live call has ended by now)
    sessionOn = true;
    await phone.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await phone.eval(() => document.querySelector('[data-testid="workbench-view-terminal"]').click());
    await delay(200);
    await phone.eval(() => document.querySelector('[data-testid="workbench-view-chat"]').click());
    await phone.until((sel) => document.querySelector(sel)?.dataset.transcript === "ready", "phone transcript", 8000, CHAT_VIEW);
    await delay(300);
    for (const [label, name] of [["^Full$", "full"], ["Collapse tools", "tools"], ["Collapse turns", "turns"]]) {
      await setLevel(phone, label);
      const shape = await levelShape(phone);
      assert.equal(shape.summaries.length, name === "turns" ? 3 : 0, `${name} on the phone: ${JSON.stringify(shape.summaries)}`);
      assert.equal(shape.cards, name === "full" ? 19 : name === "tools" ? 3 : 0, `${name} on the phone: cards`);
      for (const theme of ["dark", "light"]) {
        await phone.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
        await delay(300);
        await shot04(phone, `chat-level-${name}-390-${theme}.png`);
      }
    }
    await phone.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await setLevel(phone, "Collapse tools");
    // learn-05: no rail on the phone; the top "⋯" menu's "Find in chat" opens the bar
    assert.equal(await phone.eval((sel) => !!document.querySelector(sel), OUTLINE), false, "no outline rail at 390 px");
    await phone.click('[data-testid="workbench-pane-menu"]');
    await phone.until(() => document.querySelectorAll('[role="menuitem"]').length > 0, "phone pane menu", 4000);
    await phone.textClick("Find in chat", '[role="menuitem"]');
    await phone.until((sel) => !!document.querySelector(sel), "the find bar on the phone", 4000, FIND);
    await setFind(phone, "test");
    await untilCount(phone, "1 / 18");
    await delay(500); // the buttons fade back in from disabled
    await shot05(phone, "find-390-dark.png");
    await phone.key("\uE00C");
    await phone.until((sel) => !document.querySelector(sel), "closed on the phone", 3000, FIND);
    await phone.eval(() => document.querySelector('[data-testid="workbench-view-terminal"]').click());
    await delay(150);
    sessionOn = false;
    await delay(200);

    // Phone sidebar drawer opens from header button and lists Needs you, Machines, Activity, Settings
    await phone.eval(() => document.querySelector('[data-testid="shell-sidebar-toggle"]').click());
    await phone.until(() => document.querySelector('.ui-as-app')?.hasAttribute("data-drawer"), "phone drawer open", 5000);
    await delay(400);
    const drawerNav = await phone.eval(() => ({
      needsYou: !!document.querySelector('[data-testid="shell-needs-you"]'),
      machines: !!document.querySelector('[data-testid="shell-machines-list"]'),
      activity: !!document.querySelector('[data-testid="shell-activity"]'),
      settings: !!document.querySelector('[data-testid="shell-settings-open"]'),
    }));
    assert.deepEqual(drawerNav, { needsYou: true, machines: true, activity: true, settings: true }, "drawer lists Needs you, Machines, Activity, Settings");
    await shot(phone, "drawer-390-dark.png");
    await shot10(phone, "drawer-390-dark.png");
    await phone.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(200);
    await shot10(phone, "drawer-390-light.png");
    await phone.close();
  });

  const errs = page.err();
  // Firefox's own line for a socket the suite cut on purpose (learn-07 drops the connections to deliver a new status).
  assert.deepEqual(errs.filter((text) => !/manifest|favicon|Test error thrown by the palette|interrupted while the page was loading/i.test(text)), [], `page errors: ${errs.join("; ")}`);
} catch (error) {
  failures += 1;
  console.log(`FAIL ${error.stack}`);
} finally {
  await browser.close();
  await app?.close?.();
}
process.exit(failures ? 1 : 0);
