// Probe (not a suite): herdview's layout budgets, measured in the page, and the shots the UX rubric reviews.
//   npm run build && FIREFOX_BIN=firefox node test/ui/_probe-budgets.mjs
// Writes /tmp/hv-learn-11/budgets.json (every number) and /tmp/hv-learn-11/shots/<what>-<width>-<theme>.png.
// Modelled on _probe-chat-perf.mjs: startApp({ fixture: "fake", seed, seedTui }) + the firefox.mjs helper, one
// fake pane with a session transcript, so the chat view is real. Every number is getBoundingClientRect(), a
// computed style, or elementFromPoint in the page; nothing is inferred from the code.
//
// "On screen" for a shell region: the app shell (src/screens/app-shell) turns the sidebar and the right bar into
// off-canvas drawers at ≤ 900 px of its own container (`@container ui-as (max-width: 900px)`). A drawer is
// translated out of the viewport and is `visibility: hidden` until opened; the probe reports it as `off-canvas`.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { execFileSync } from "node:child_process";
import { firefox } from "./firefox.mjs";
import { startApp } from "../helpers.ts";
import { createTranscript } from "../../adapter/transcript.ts";

const OUT = "/tmp/hv-learn-11";
const SHOTS = join(OUT, "shots");
mkdirSync(SHOTS, { recursive: true });
const REPO = new URL("../../..", import.meta.url).pathname;
const ONLY = process.env.PROBE_ONLY; // "budgets" | "shots" | unset = both

// ---- one fake pane with a transcript: prose, bash calls and a read of a real PNG (an owner shot) ----
const PNG = readFileSync("/home/bom/source/herdgate-kit/docs/specs/2026-12-12-herdview-v2-kit-first/tickets/05-shots/settings-1440-light.png").toString("base64");
const root = mkdtempSync(join(tmpdir(), "hv-budgets-"));
const dir = join(root, "sessions", "--herdgate--");
mkdirSync(dir, { recursive: true });
const file = join(dir, "s.jsonl");
const line = (message, t) => JSON.stringify({ type: "message", id: "x", timestamp: t, message });
const rows = [];
let clock = Date.parse("2026-12-11T10:00:00Z");
const push = (m) => rows.push(line(m, new Date(clock += 1500).toISOString()));
for (let i = 0; i < 6; i++) {
  push({ role: "user", content: [{ type: "text", text: `Làm tiếp phần ${i}: sửa lỗi hiển thị ở sidebar và chạy test.` }] });
  push({ role: "assistant", content: [{ type: "text", text: "Mình xem lại **sidebar** rồi sửa. Các bước:\n- đọc `Sidebar.tsx`\n- sửa\n- chạy test" }] });
  push({ role: "assistant", content: [{ type: "toolCall", id: `b${i}`, name: "bash", arguments: { command: `npm test -- --only s${i}` } }] });
  push({ role: "toolResult", toolCallId: `b${i}`, toolName: "bash", content: [{ type: "text", text: "ok 1 - suite\n# pass 120\n# fail 0" }], isError: false, durationMs: 1200 });
}
push({ role: "assistant", content: [{ type: "toolCall", id: "r0", name: "read", arguments: { path: "/docs/specs/shots/settings-1440-light.png" } }] });
push({ role: "toolResult", toolCallId: "r0", toolName: "read", content: [{ type: "image", data: PNG, mimeType: "image/png" }], isError: false, durationMs: 15 });
writeFileSync(file, rows.join("\n") + "\n");

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "learn-11", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "learn-11", focused: true, cwd: REPO }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "done", msg: "Done" }],
  layouts: [],
};
const agentsOf = () => ({ agents: [{ agent: "pi", pane_id: "w1:p1", agent_session: { agent: "pi", kind: "path", source: "herdr:pi", value: file } }] });
const adapter = createTranscript({ listAgents: async () => agentsOf(), roots: () => [join(root, "sessions")] });
const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.list") return agentsOf();
      if (method === "transcript.read" || method === "transcript.entry" || method === "transcript.image") return adapter.call(method, params ?? {});
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await origOpen(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
  },
});

// Page-side readers. Each is passed to page.eval as a function, so it is self-contained.
const READ_SHELL = () => {
  const q = (s) => document.querySelector(s);
  const vw = window.innerWidth;
  const r2 = (n) => Math.round(n * 10) / 10;
  const box = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: r2(b.x), y: r2(b.y), w: r2(b.width), h: r2(b.height) }; };
  const shown = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    if (getComputedStyle(el).visibility === "hidden" || b.right <= 0 || b.left >= vw || b.width <= 0) return "off-canvas";
    return box(el);
  };
  const frame = q(".ui-as-app");
  const cs = frame ? getComputedStyle(frame) : null;
  // the centre's width from the grid (the middle track) and from its box: a drawer layout reserves a track it does not show
  const tracks = cs ? cs.gridTemplateColumns.split(" ").map((v) => parseFloat(v)) : [];
  return {
    vw,
    frame: frame ? { drawer: frame.hasAttribute("data-drawer"), panel: frame.getAttribute("data-panel"), gridTracks: tracks, sideVar: cs.getPropertyValue("--side-w").trim(), panelVar: cs.getPropertyValue("--panel-w").trim() } : null,
    sidebar: shown(q(".ui-as-side")),
    rightBar: shown(q(".ui-as-panel")),
    centre: shown(q(".ui-as-main")),
    centreFrame: box(q(".ui-as-main")),
    // what is under the pointer at x (a drawer covers what is behind it)
    under: [4, 200, 400, 600, 760].map((x) => { const el = document.elementFromPoint(x, Math.min(vw > 0 ? 200 : 200, innerHeight - 1)); const c = el?.closest(".ui-as-side, .ui-as-panel, .ui-as-main"); return [x, c ? c.className.toString().split(" ")[0] : (el ? el.tagName.toLowerCase() : "none")]; }),
    keyRow: shown(q('[data-testid="workbench-key-row"]')),
    keyRowOverflow: (() => { const k = q('[data-testid="workbench-key-row"]'); return k ? { scrollWidth: k.scrollWidth, clientWidth: k.clientWidth } : null; })(),
    keyScroll: { left: !!q('button[aria-label="Scroll keys left"]'), right: !!q('button[aria-label="Scroll keys right"]') },
    chatView: shown(q('[data-testid="workbench-chat-view"]')),
    toolsBar: shown(q('[data-testid="workbench-chat-tools-bar"]')),
    toolsFirstRow: (() => { const bar = q('[data-testid="workbench-chat-tools-bar"]'); const row = bar?.children[0]; return row ? { h: Math.round(row.getBoundingClientRect().height), buttons: row.children.length } : null; })(),
    chatInput: shown(q('[data-testid="workbench-chat-input"]')),
  };
};

const READ_SETTINGS = () => {
  const q = (s) => document.querySelector(s);
  const r2 = (n) => Math.round(n * 10) / 10;
  const box = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: r2(b.x), w: r2(b.width), y: r2(b.y), h: r2(b.height) }; };
  const main = q('[data-testid="settings-screen"] main');
  // The section body is the column the 760 px cap (SettingsContent.tsx:169) applies to: the first one is measured.
  const body = q('[data-testid="settings-screen"] [data-section-body]');
  const column = body?.parentElement ?? null;
  const nav = q('[data-testid="settings-nav"]');
  const h2 = q('[data-testid="settings-screen"] h2');
  const mainCs = main ? getComputedStyle(main.firstElementChild) : null;
  return {
    vw: innerWidth,
    main: box(main),
    frameInner: box(main?.firstElementChild),
    gutters: mainCs ? { left: parseFloat(mainCs.paddingLeft), right: parseFloat(mainCs.paddingRight) } : null,
    indexNav: nav ? { shown: getComputedStyle(nav).display !== "none", box: box(nav) } : null,
    contentColumn: box(column),
    sectionBody: box(body),
    contentMaxWidth: column ? getComputedStyle(column).maxWidth : null,
    settingsTitle: box(h2),
    phoneChips: box(q('[data-testid="settings-screen"] main nav.lg\\:hidden')),
  };
};

const READ_NEEDS = () => {
  const q = (s) => document.querySelector(s);
  const r2 = (n) => Math.round(n * 10) / 10;
  const box = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: r2(b.x), w: r2(b.width), y: r2(b.y), h: r2(b.height) }; };
  const header = q('[data-testid="agents-screen"] > header');
  const body = q('[data-testid="agents-screen"] > div');
  const column = body?.firstElementChild;
  return { vw: innerWidth, header: box(header), headerPadding: header ? getComputedStyle(header).paddingLeft : null, body: box(body), bodyPadding: body ? getComputedStyle(body).padding : null, column: box(column), columnMaxWidth: column ? getComputedStyle(column).maxWidth : null };
};

const READ_TOPNAV = () => {
  const q = (s) => document.querySelector(s);
  const r2 = (n) => Math.round(n * 10) / 10;
  const box = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: r2(b.x), w: r2(b.width), y: r2(b.y), h: r2(b.height) }; };
  const nav = q('[data-testid="shell-secondary-nav"]');
  return { vw: innerWidth, secondaryNav: box(nav) };
};

const KEY_SHRINK = () => { const q = (s) => document.querySelector(s); const k = q('[data-testid="workbench-key-row"]'); return { vw: innerWidth, centre: Math.round(q(".ui-as-main")?.getBoundingClientRect().width ?? 0), keyRowW: Math.round(k?.getBoundingClientRect().width ?? 0), scrollBtn: !!q('button[aria-label="Scroll keys right"]') || !!q('button[aria-label="Scroll keys left"]') }; };
const TOOLS_SHRINK = () => { const bar = document.querySelector('[data-testid="workbench-chat-tools-bar"]'); if (!bar) return { vw: innerWidth, found: false }; const first = bar.children[0]; const h = Math.round(first.getBoundingClientRect().height); return { vw: innerWidth, found: true, barW: Math.round(bar.getBoundingClientRect().width), firstRowH: h, lines: Math.round(h / 24) }; };

// The theme is a per-device pref (`herdview.pref.s8.theme`, back-layers.ts:32); the app reads it on boot.
const browser = await firefox();
const result = { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO }).toString().trim(), measuredAt: new Date().toISOString(), viewports: [[1440, 900], [1024, 768], [768, 740], [390, 844]], workbench: {}, keyRowShrink: [], toolsShrink: [], settings: {}, needs: {}, topNav: {}, notes: [] };
const shotPath = (what, width, theme) => join(SHOTS, `${what}-${width}-${theme}.png`);
const save = async (page, file) => writeFileSync(file, await page.screenshot());
// Open `url` at (w, h) in a theme. The theme is a per-device pref on the app's origin (back-layers.ts:32), so it is
// written before the view loads: a first open on the origin sets it, then the view is opened in that theme.
const openThemed = async (url, w, h, theme) => {
  const warm = await browser.page(`${app.url}/icon-192.png`, { width: w, height: h }, { firstRun: true, guide: true });
  await warm.eval((value) => { try { localStorage.setItem("herdview.pref.s8.theme", JSON.stringify(value)); } catch {} }, theme);
  await warm.close?.();
  return browser.page(url, { width: w, height: h }, { firstRun: true });
};
try {
  if (ONLY !== "shots") {
    // ---- 1. workbench, every budget at the four widths (dark) ----
    for (const [w, h] of result.viewports) {
      const page = await browser.page(`${app.url}/w`, { width: w, height: h }, { firstRun: true });
      await page.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench", 15000);
      await delay(900);
      result.workbench[w] = await page.eval(READ_SHELL);
      await page.close?.();
    }
    // ---- 2. the key row: a scroll button appears at which centre width? (8 px steps, 1440 → 360) ----
    {
      const page = await browser.page(`${app.url}/w`, { width: 1440, height: 900 }, { firstRun: true });
      await page.until(() => !!document.querySelector('[data-testid="workbench-key-row"]'), "key row", 15000);
      await delay(600);
      for (let w = 1440; w >= 360; w -= 8) { await page.viewport({ width: w, height: 900 }); await delay(160); result.keyRowShrink.push(await page.eval(KEY_SHRINK)); }
      await page.close?.();
    }
    // ---- 3. the chat tools bar: the first row's line count, 1440 → 320 in 8 px steps (chat view, tools open) ----
    {
      const page = await browser.page(`${app.url}/w`, { width: 1440, height: 900 }, { firstRun: true });
      await page.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench", 15000);
      await page.eval(() => document.querySelector('[data-testid="workbench-view-chat"]').click());
      await page.until(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === "ready", "transcript", 15000);
      await page.eval(() => document.querySelector('[data-testid="workbench-chat-tools-toggle"]').click());
      await delay(400);
      for (let w = 1440; w >= 320; w -= 8) { await page.viewport({ width: w, height: 900 }); await delay(160); result.toolsShrink.push(await page.eval(TOOLS_SHRINK)); }
      await page.close?.();
    }
    // ---- 4. Settings page, Needs you, Machines and Activity headers at the four widths (dark) ----
    for (const [w, h] of result.viewports) {
      const s = await browser.page(`${app.url}/settings`, { width: w, height: h }, { firstRun: true });
      await s.until(() => !!document.querySelector('[data-testid="settings-screen"]'), "settings", 15000);
      await delay(500);
      result.settings[w] = await s.eval(READ_SETTINGS);
      await s.close?.();
      const n = await browser.page(`${app.url}/needs-you`, { width: w, height: h }, { firstRun: true });
      await n.until(() => !!document.querySelector('[data-testid="agents-screen"]'), "needs you", 15000);
      await delay(500);
      result.needs[w] = await n.eval(READ_NEEDS);
      await n.close?.();
      const m = await browser.page(`${app.url}/machines`, { width: w, height: h }, { firstRun: true });
      await m.until(() => !!document.querySelector('[data-testid="machines-screen"]'), "machines", 15000);
      await delay(400);
      result.topNav[`machines-${w}`] = await m.eval(READ_TOPNAV);
      await m.close?.();
      const a = await browser.page(`${app.url}/activity`, { width: w, height: h }, { firstRun: true });
      await a.until(() => !!document.querySelector('[data-testid="insights-screen"]'), "activity", 15000);
      await delay(400);
      result.topNav[`activity-${w}`] = await a.eval(READ_TOPNAV);
      await a.close?.();
    }
  }
  if (ONLY !== "budgets") {
    // ---- 5. shots: the chat view (Chat mode, the fake transcript), the Settings page and layer, Needs you ----
    // 1440×900 and 390×844, dark and light. Each file is named <what>-<width>-<theme>.png.
    for (const theme of ["dark", "light"]) {
      for (const [w, h] of [[1440, 900], [390, 844]]) {
        // Chat: /w, the chat view open on the pane, the transcript ready, the tools bar closed (the default)
        const c = await openThemed(`${app.url}/w`, w, h, theme);
        await c.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench", 15000);
        await c.eval(() => document.querySelector('[data-testid="workbench-view-chat"]').click());
        await c.until(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === "ready", "transcript", 20000);
        await delay(500);
        await save(c, shotPath("chat", w, theme));
        await c.close?.();
        // Settings page (desktop) and the Settings layer (phone, opened on #settings from the shell)
        if (w === 1440) {
          const s = await openThemed(`${app.url}/settings`, w, h, theme);
          await s.until(() => !!document.querySelector('[data-testid="settings-screen"]'), "settings", 15000);
          await delay(500);
          await save(s, shotPath("settings-page", w, theme));
          await s.close?.();
        } else {
          const l = await openThemed(`${app.url}/w#settings`, w, h, theme);
          await l.until(() => !!document.querySelector('[data-testid="settings-layer"]'), "settings layer", 15000);
          await delay(500);
          await save(l, shotPath("settings-layer", w, theme));
          await l.close?.();
        }
        // Needs you
        const n = await openThemed(`${app.url}/needs-you`, w, h, theme);
        await n.until(() => !!document.querySelector('[data-testid="agents-screen"]'), "needs you", 15000);
        await delay(500);
        await save(n, shotPath("needs-you", w, theme));
        await n.close?.();
      }
    }
  }
} finally {
  await browser.close?.();
  await app.close();
}
writeFileSync(join(OUT, "budgets.json"), JSON.stringify(result, null, 2));
console.log(`wrote ${join(OUT, "budgets.json")}`);
