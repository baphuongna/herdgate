// UX-DESIGN evidence probe: DOM measurements only (this session cannot view images).
// Read-only for the repo: every output lives in /tmp/hv-ux-design.
// Usage: node /tmp/hv-ux-design/probe.mjs <dist> [label]
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const HV = process.env.HV_ROOT ?? "/home/bom/.herdr/worktrees/herdgate/hv-ux-design/herdview";
const { HerdviewCore } = await import(`file://${HV}/adapter/core.ts`);
const { createBridge } = await import(`file://${HV}/server/bridge.ts`);
const { FakeBackend } = await import(`file://${HV}/test/helpers.ts`);
const { firefox } = await import(`file://${HV}/test/ui/firefox.mjs`);

const dist = resolve(process.argv[2] ?? "/tmp/hv-ux-design/build");
const LABEL = process.argv[3] ?? "now";
const OUT = `/tmp/hv-ux-design/probe/${LABEL}`;
await mkdir(OUT, { recursive: true });

/* ---------- fixture: 3 workspaces, 4 tabs, 11 panes (the operator's real density) ---------- */
const mk = (i, ws, tab, extra = {}) => {
  const id = `${ws}:p${i}`;
  return {
    pane_id: id, terminal_id: `term_${String(i).padStart(3, "0")}`, workspace_id: ws, tab_id: tab,
    name: `pane ${i}`, cwd: `/home/demo/projects/app-${i}`, foreground_cwd: `/home/demo/projects/app-${i}`,
    terminal_title: `π - app-${i}`, terminal_title_stripped: `π - app-${i}`,
    agent: "pi", agent_status: "idle", revision: i,
    agent_session: { source: "herdr:pi", agent: "pi", kind: "path", value: `/home/demo/.pi/agent/sessions/example/session-${i}.jsonl` },
    scroll: { offset_from_bottom: 0, max_offset_from_bottom: 40, viewport_rows: 44 },
    ...extra,
  };
};
const PANES = [
  mk(1, "wR", "wR:t1", { focused: true, agent_status: "idle" }),
  mk(2, "wR", "wR:t1", { agent_status: "working" }),
  mk(3, "wR", "wR:t2", { agent_status: "blocked", name: "pi-worker", terminal_title: "π - worker" }),
  mk(4, "wR", "wR:t2", { agent_status: "working" }),
  mk(5, "w8", "w8:t1", { agent_status: "working" }),
  mk(6, "w8", "w8:t1", { agent_status: "idle", agent: null }),
  mk(7, "w8", "w8:t2", { agent_status: "unknown" }),
  mk(8, "w2", "w2:t1", { agent_status: "unknown", agent: null }),
  mk(9, "w2", "w2:t1", { agent_status: "blocked" }),
  mk(10, "w2", "w2:t2", { agent_status: "working" }),
  mk(11, "w2", "w2:t2", { agent_status: "idle" }),
];
const SNAPSHOT = {
  version: "0.9.5", protocol: 22,
  focused_workspace_id: "wR", focused_tab_id: "wR:t1", focused_pane_id: "wR:p1",
  workspaces: [
    { workspace_id: "w2", number: 1, label: "sandbox", focused: false, pane_count: 5, tab_count: 2, active_tab_id: "w2:t1", agent_status: "blocked" },
    { workspace_id: "w8", number: 4, label: "source", focused: false, pane_count: 3, tab_count: 2, active_tab_id: "w8:t1", agent_status: "working" },
    { workspace_id: "wR", number: 7, label: "sample-app", focused: true, pane_count: 3, tab_count: 2, active_tab_id: "wR:t1", agent_status: "working" },
  ],
  tabs: [
    { tab_id: "wR:t1", workspace_id: "wR", number: 1, label: "1", focused: true, pane_count: 2, agent_status: "working" },
    { tab_id: "wR:t2", workspace_id: "wR", number: 2, label: "pi", focused: false, pane_count: 2, agent_status: "blocked" },
    { tab_id: "w8:t1", workspace_id: "w8", number: 1, label: "1", focused: false, pane_count: 2, agent_status: "working" },
    { tab_id: "w8:t2", workspace_id: "w8", number: 2, label: "2", focused: false, pane_count: 1, agent_status: "unknown" },
    { tab_id: "w2:t1", workspace_id: "w2", number: 1, label: "1", focused: false, pane_count: 2, agent_status: "blocked" },
    { tab_id: "w2:t2", workspace_id: "w2", number: 2, label: "2", focused: false, pane_count: 2, agent_status: "working" },
  ],
  panes: PANES,
  agents: PANES.filter((p) => p.agent).map((p) => ({
    terminal_id: p.terminal_id, agent: p.agent, terminal_title: p.terminal_title,
    terminal_title_stripped: p.terminal_title_stripped, agent_status: p.agent_status,
    screen_detection_skipped: true,
  })),
  layouts: [{ workspace_id: "wR", tab_id: "wR:t1", area: { x: 0, y: 0, width: 160, height: 44 },
    panes: [{ pane_id: "wR:p1", focused: true, rect: { x: 0, y: 0, width: 80, height: 44 } },
      { pane_id: "wR:p2", focused: false, rect: { x: 80, y: 0, width: 80, height: 44 } }] }],
};
const BLOCK = ["\x1b[38;5;245m\u276f\x1b[0m npm test", "\x1b[32mon branch main\x1b[0m",
  "$ git status", "running 318 tests", "ok  1 - envelope round-trips", "ok  2 - the pump flushes at once",
  "ok  3 - a pane is a terminal", "ok  4 - scope stays read", "ok  5 - attach budget",
  "ok  6 - roster trust", "ok  7 - the draft survives a view switch", "# tests 318",
  "# pass 318", "# fail 0", "\x1b[38;5;245m\u276f\x1b[0m "];
const line = () => { const out = []; for (let i = 0; i < 44; i++) out.push(BLOCK[i % BLOCK.length]); return out.join("\r\n"); };
const SCREENS = Object.fromEntries(PANES.map((p) => [p.pane_id,
  p.agent_status === "blocked"
    ? "\x1b[1mπ\x1b[0m What should I do with the failing test?\r\n\x1b[33mAgent waiting · pick an answer\x1b[0m\r\n  1) Run it again\r\n  2) Read the log\r\n  3) Explain the failure\r\n\x1b[38;5;245m❯\x1b[0m "
    : line(p)]));
const MANIFESTS = { type: "agent_manifest_status", last_check_unix: 1_796_000_000, last_result: "checked", manifests: [
  { agent: "fixture-one", source: "remote:/fixture/agent-detection/remote/fixture-one.toml", source_kind: "remote", active_version: "2026.10.01.1", cached_remote_version: "2026.10.01.1", local_override_shadowing_remote: false, remote_update_result: "current", remote_last_checked_unix: 1_796_000_000 },
  { agent: "fixture-two", source: "local:/fixture/config/agents/fixture-two.toml", source_kind: "local", local_override_shadowing_remote: true, warning: "local definition shadows the remote one" }] };
const WORKTREES = { type: "worktree_list", worktrees: [
  { workspace_id: "wR", path: "/home/demo/projects/sample-app", branch: "main" },
  { workspace_id: "w8", path: "/home/demo/projects", branch: "feat/s6-machines" }] };

const tui = new FakeBackend("tui");
const tuiRpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: SNAPSHOT }
    : method === "pane.read" ? { pane_id: params?.pane_id, source: params?.source ?? "visible", format: params?.format ?? "text", text: SCREENS[params?.pane_id] ?? "$ " }
    : method === "server.agent_manifests" ? MANIFESTS
    : method === "worktree.list" ? WORKTREES : {};
  return tuiRpc(method, params, scope);
};
const hc = new FakeBackend("hc");
const hcRpc = hc.rpc.bind(hc);
hc.rpc = (method, params, scope) => {
  hc.rpcResult = method === "terminal.list" ? {
    machines: [{ id: "local-a", name: "Build", state: "connected", target: "local" }, { id: "remote-b", name: "Build", state: "disconnected", target: "ssh" }],
    terminals: [{ address: "hc-target", name: "hc target", on: "local-a", status: { state: "blocked" } }],
  } : {};
  return hcRpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor: `${HV}/vendor`, scope: "act", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const url = `http://127.0.0.1:${bridge.server.address().port}/`;

/* ---------------- the in-page measurement library (runs inside Firefox) ---------------- */
const LIB = String.raw`
const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0"; };
const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
const q = (s) => document.querySelector(s);
const dlg = () => firstVis("dialog[open] .ui-dlgc__panel") ?? firstVis("dialog[open]") ?? null;
const qa = (s) => [...document.querySelectorAll(s)];
const firstVis = (s) => qa(s).find(vis) ?? null;
/* oklab/oklch -> sRGB, then WCAG relative luminance */
/* Firefox keeps oklch()/color-mix() in computed styles; the canvas normaliser resolves any CSS
   colour to the srgb bytes the contrast formula needs. */
function parseColor(c) {
  if (!c) return null;
  const box = (parseColor.box ??= document.createElement("canvas").getContext("2d"));
  box.fillStyle = "#000"; box.fillStyle = c;
  const out = String(box.fillStyle);
  if (out.startsWith("#")) {
    const h = out.length === 4 ? out.slice(1).split("").map((x) => x + x).join("") : out.slice(1, 7);
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  const m = out.match(/^rgba?\(([^)]+)\)$/); if (!m) return null;
  const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
  return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
}
const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { if (!a || !b) return null; const l1 = lum(a), l2 = lum(b);
  return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100; };
/* the effective background: walk ancestors until an opaque paint is found */
function bgOf(el) {
  let node = el;
  while (node && node !== document.documentElement) {
    const s = getComputedStyle(node); const c = parseColor(s.backgroundColor);
    if (c && c.a >= 0.999) return c;
    node = node.parentElement;
  }
  const b = parseColor(getComputedStyle(document.body).backgroundColor);
  return b || { r: 17, g: 15, b: 13, a: 1 };
}
/* every text-bearing leaf element, with the contrast of its own colour against its background */
function textChecks() {
  const out = [];
  for (const el of qa("body *")) {
    if (!vis(el)) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own) continue;
    const s = getComputedStyle(el);
    const size = parseFloat(s.fontSize), weight = Number(s.fontWeight) || 400;
    const fg = parseColor(s.color); const bg = bgOf(el);
    const c = contrast(fg, bg);
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    out.push({ tag: el.tagName.toLowerCase(), cls: (el.className || "").toString().slice(0, 40),
      text: (el.textContent || "").trim().slice(0, 34), size, weight, c, need: large ? 3 : 4.5,
      fail: c != null && c < (large ? 3 : 4.5) });
  }
  return out;
}
function fontScale() { const m = {}; for (const el of qa("body *")) { if (!vis(el)) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own) continue; const s = Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10;
    m[s] = (m[s] || 0) + 1; } return m; }
function zStack() { const m = []; for (const el of qa("body *")) { const s = getComputedStyle(el);
    if (s.zIndex !== "auto" && s.position !== "static") { const z = Number(s.zIndex);
      if (!Number.isNaN(z)) m.push({ z, sel: el.tagName.toLowerCase() + (el.className ? "." + (el.className || "").toString().split(" ")[0] : "").toString().slice(0, 48) }); } }
  return m.sort((a, b) => a.z - b.z); }
/* tab order and what each stop can show for focus */
function focusAudit(limit = 70) {
  const out = [];
  const sel = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
  for (const el of qa(sel).slice(0, limit)) {
    if (!vis(el)) continue;
    const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.tagName).trim().slice(0, 30);
    el.focus({ preventScroll: true });
    const s = getComputedStyle(el);
    const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
    const target = rect(el);
    out.push({ label, tag: el.tagName.toLowerCase(), ring, outline: s.outlineStyle + " " + s.outlineWidth,
      w: target?.w ?? 0, h: target?.h ?? 0, small: (target?.h ?? 0) < 44 });
    el.blur();
  }
  return out;
}
/* chrome budget: how much of the viewport the frame occupies, before any pane content */
function chrome() {
  const V = { w: innerWidth, h: innerHeight };
  const box = (s) => rect(firstVis(s));
  const header = box(".hv-workbench-header");
  const tabs = box('[role="tablist"]');
  const paneHeader = box("#hv-terminal > div > header");
  const footer = box("footer");
  const status = box('[data-testid="s5-statusbar"]') || box('[data-testid="s5-statusbar-min"]');
  const composer = box(".hv-terminal-composer");
  const keys = box(".hv-terminal-keys");
  const dock = box(".hv-s7-dock");
  const xterm = box(".xterm");
  const rows = [];
  for (const [k, v] of Object.entries({ header, tabs, paneHeader, status, composer, keys, dock })) if (v) rows.push([k, v.h]);
  const used = rows.reduce((n, [, h]) => n + h, 0);
  return { viewport: V, header, tabs, paneHeader, footer, status, composer, keys, dock, xterm,
    rows, chromePx: used, chromePct: Math.round((used / V.h) * 1000) / 10,
    terminalPct: xterm ? Math.round((xterm.h / V.h) * 1000) / 10 : null };
}
function overflow() { return { docW: document.documentElement.scrollWidth, winW: innerWidth,
  hx: getComputedStyle(document.documentElement).overflowX, bx: getComputedStyle(document.body).overflowX,
  scrollsSideways: document.documentElement.scrollWidth > innerWidth + 1 }; }
function textDump(sel = "body") { const el = q(sel); return (el?.innerText ?? "").split("\n").map((s) => s.trim()).filter(Boolean); }
function pageWords() { return (document.body.innerText.match(/\S+/g) || []).length; }
/* Are the declared faces actually loaded? A family named in a token but never @font-face'd or linked
   silently falls back; the terminal then draws in whatever mono the OS supplies. */
function fontAudit() {
  const faces = ["Inter", "JetBrains Mono", "SF Mono", "Menlo", "System UI"];
  const out = {};
  for (const f of faces) { try { out[f] = document.fonts.check('13px "' + f + '"'); } catch { out[f] = null; } }
  const rows = firstVis(".xterm-rows");
  const measure = (font) => { const c = document.createElement("canvas").getContext("2d"); c.font = font;
    return Math.round(c.measureText("MMMMMMMMMM").width * 100) / 100; };
  return { declared: out, loadedCount: document.fonts.size,
    loaded: [...document.fonts].map((f) => f.family + " " + f.weight + " " + f.status).slice(0, 12),
    cellWidth: { jetbrains: measure('13px "JetBrains Mono"'), menlo: measure('13px Menlo'), generic: measure("13px monospace") },
    rowsComputed: rows ? getComputedStyle(rows).fontFamily : null };
}

/* What is actually painted down the screen: sample the y axis across five x positions and name the
   nearest landmark at each point, then compress into bands. This is the image-free substitute for
   "look at the screenshot". */
var LANDMARKS = [[".xterm-rows", "terminal"], [".xterm", "terminal"], [".hv-terminal-composer", "composer"],
  [".hv-terminal-keys", "keybar"], [".hv-s7-dock", "chat dock"], [".hv-s2-tools", "reading tools"],
  [".hv-s2-popover", "reading popover"], [".hv-s5-statusbar", "statusbar"], [".hv-s5-statusbar-min", "statusbar-min"],
  ["[role='tablist']", "tabstrip"], [".hv-workbench-header", "header"], ["footer", "footer"],
  [".hv-explorer-surface", "explorer"], [".hv-pane-picker", "pane picker"]];
function tokenAt(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el) return "empty";
  for (const [sel, name] of LANDMARKS) { if (el.closest(sel)) return name; }
  const t = el.closest("[data-testid]"); if (t) return "testid:" + t.getAttribute("data-testid");
  return el.tagName.toLowerCase();
}
function columnProfile() {
  const xs = [6, Math.round(innerWidth / 4), Math.round(innerWidth / 2), Math.round(innerWidth * 3 / 4), innerWidth - 6];
  const bands = [];
  for (let y = 0; y < innerHeight; y += 2) {
    const seen = [];
    for (const x of xs) { const t = tokenAt(x, y); if (!seen.includes(t)) seen.push(t); }
    const key = seen.join("|");
    const last = bands[bands.length - 1];
    if (last && last.key === key) last.h += 2; else bands.push({ y, h: 2, key, what: seen });
  }
  return bands.filter((b) => b.h >= 6).map((b) => ({ y: b.y, h: b.h, what: b.what }));
}
function paneBoxes() {
  const one = (s) => { const el = firstVis(s); if (!el) return null; const r = el.getBoundingClientRect();
    // the painted height: clipped by every ancestor that hides overflow, and by the viewport
    let top = r.top, bottom = r.bottom;
    for (let n = el.parentElement; n; n = n.parentElement) { const cs = getComputedStyle(n);
      if (cs.overflow !== "visible" || cs.overflowY !== "visible") { const pr = n.getBoundingClientRect();
        top = Math.max(top, pr.top); bottom = Math.min(bottom, pr.bottom); } }
    top = Math.max(top, 0); bottom = Math.min(bottom, innerHeight);
    return { rawH: Math.round(r.height), paintedH: Math.max(0, Math.round(bottom - top)), y: Math.round(Math.max(r.top, 0)) }; };
  return { xterm: one(".xterm"), composer: one(".hv-terminal-composer"), keys: one(".hv-terminal-keys"),
    dock: one(".hv-s7-dock"), tabstrip: one("[data-testid='s5-tabstrip']"), pane: one("#hv-terminal"),
    explorer: one(".hv-explorer-surface"), docH: document.documentElement.scrollHeight, winH: innerHeight,
    pageScrolls: document.documentElement.scrollHeight > innerHeight + 1 };
}

`;
const lib = (fn, ...args) => `${LIB};\nreturn (${fn})(...${JSON.stringify(args)});`;

/* ---------------- helpers ---------------- */
const M = {};
const shots = [];
const record = (k, v) => { M[k] = v; return v; };
let page;
const run = async (name, fn, ...args) => {
  try {
    return await page.eval(new Function("return (async()=>{" + lib(fn, ...args) + "})()"), ...[]);
  } catch (error) {
    console.log(`  ! ${name} failed: ${error.message}`);
    return null;
  }
};
// The harness wraps the function text; keep one shape for every probe.
const probe = (fn) => `(async () => { ${LIB}; return await (${fn.toString()})(); })()`;
const call = async (name, fn, ...args) => {
  try {
    const source = args.length ? `(async () => { ${LIB}; return await (${fn.toString()})(...${JSON.stringify(args)}); })()`
      : `(async () => { ${LIB}; return await (${fn.toString()})(); })()`;
    return await page.evalRaw(source);
  } catch (error) { console.log(`  ! ${name}: ${error.message}`); return null; }
};

let browser;
try {
  browser = await firefox();
  const xtermReady = (p) => p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("git status"), "xterm drew", 12000);

  /* ---- patch the harness result: we need a raw evaluate for our own function source ---- */
  const peer = async (p) => {
    // `page.eval` stringifies its fn; we must hand it a fn whose args are already bound, so wrap once.
    return p;
  };

  for (const [tag, size] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 740 }]]) {
    const p = await browser.page(url, size);
    // Build a raw evaluator on top of the harness' own protocol: re-implement via page.eval with a
    // wrapper function that embeds the library text and the probe source.
    const raw = async (fn) => p.eval(new Function(`return (async () => { ${LIB}; return await (${fn.toString()})(); })()`));
    page = { eval: p.eval, evalRaw: raw };
    await xtermReady(p);
    await new Promise((r) => setTimeout(r, 900));

    const chromeNow = await raw(() => chrome());
    record(`shell:${tag}:chrome`, chromeNow);
    const shellDump = await raw(() => textDump(".hv-workbench-header"));
    record(`shell:${tag}:header-text`, shellDump);
    record(`shell:${tag}:viewport`, await raw(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio })));
    record(`shell:${tag}:overflow`, await raw(() => overflow()));
    record(`type:${tag}:scale`, await raw(() => fontScale()));
    record(`type:${tag}:fonts`, await raw(() => fontAudit()));
    record(`z:${tag}:stack`, await raw(() => zStack()));
    const texts = await raw(() => textChecks());
    record(`contrast:${tag}`, {
      checked: texts?.length ?? 0,
      failures: (texts ?? []).filter((t) => t.fail).slice(0, 40),
      failCount: (texts ?? []).filter((t) => t.fail).length,
      min: (texts ?? []).reduce((n, t) => (t.c != null && (n == null || t.c < n) ? t.c : n), null),
    });
    record(`layout:${tag}:bands`, await raw(() => columnProfile()));
    record(`layout:${tag}:boxes`, await raw(() => paneBoxes()));
    const focus = await raw(() => focusAudit(90));
    record(`focus:${tag}`, {
      stops: focus?.length ?? 0,
      noRing: (focus ?? []).filter((f) => !f.ring).map((f) => f.label),
      noRingCount: (focus ?? []).filter((f) => !f.ring).length,
      under44: (focus ?? []).filter((f) => f.small).length,
      under44Sample: (focus ?? []).filter((f) => f.small).slice(0, 12).map((f) => `${f.label}=${f.w}x${f.h}`),
    });

    /* --- overlay layout-shift: the sidebar and the terminal rect must not move --- */
    const before = await raw(() => ({ tree: rect(firstVis('[data-testid="s5-tree"]')), xterm: rect(firstVis(".xterm")) }));
    record(`shift:${tag}:before`, before);

    // Settings (a page today; a Dialog after fix-u1)
    const opened = await p.eval(() => { const b = document.querySelector('[data-testid="s8-settings-open"]'); if (b) { b.click(); return true; } return false; });
    if (opened) {
      await p.until(() => !!document.querySelector('[data-testid="s8-settings-layer"]'), "settings", 6000).catch(() => {});
      await new Promise((r) => setTimeout(r, 500));
      const during = await raw(() => ({ layer: rect(firstVis('[data-testid="s8-settings-layer"]')), dialog: rect(firstVis('[role="dialog"]')),
        tree: rect(firstVis('[data-testid="s5-tree"]')), xterm: rect(firstVis(".xterm")), words: pageWords() }));
      record(`shift:${tag}:settings`, during);
      record(`settings:${tag}:dump`, await raw(() => textDump('[data-testid="s8-settings-layer"]')));
      await p.eval(() => { const l = document.querySelector('[data-testid="s8-settings-layer"]');
        const x = l?.querySelector('button[aria-label*="lose" i], button[aria-label*="ack" i], button[aria-label*="Close" i]'); x?.click(); });
      await p.until(() => !document.querySelector('[data-testid="s8-settings-layer"]'), "settings closed", 6000).catch(() => {});
      await new Promise((r) => setTimeout(r, 300));
    }
    const after = await raw(() => ({ tree: rect(firstVis('[data-testid="s5-tree"]')), xterm: rect(firstVis(".xterm")) }));
    record(`shift:${tag}:after`, after);

    // Command palette
    await p.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true })));
    await p.until(() => !!document.querySelector('[role="dialog"], [cmdk-root], .hv-palette'), "palette", 6000).catch(() => {});
    await new Promise((r) => setTimeout(r, 400));
    record(`shift:${tag}:palette`, await raw(() => ({ panel: rect(dlg()), xterm: rect(firstVis(".xterm")),
      input: rect(firstVis('dialog[open] input')), words: pageWords() })));
    record(`palette:${tag}:rows`, await raw(() => qa('[role="option"], [cmdk-item]').length));
    await p.eval(() => document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    await new Promise((r) => setTimeout(r, 300));

    /* --- workbench: tabs, split, the status bar --- */
    record(`workbench:${tag}:tabstrip`, await raw(() => rect(firstVis('[data-testid="s5-tabstrip"]') || firstVis('[role="tablist"]'))));
    record(`workbench:${tag}:tabCount`, await raw(() => qa('[role="tab"]').length));
    record(`workbench:${tag}:dividers`, await raw(() => rect(firstVis('[data-testid="s5-dividers"]'))));
    record(`workbench:${tag}:statusbar`, await raw(() => rect(firstVis('[data-testid="s5-statusbar"]') || firstVis('[data-testid="s5-statusbar-min"]'))));
    record(`workbench:${tag}:statusText`, await raw(() => (firstVis('[data-testid="s5-statusbar"]')?.innerText ?? "").trim()));
    record(`workbench:${tag}:paneHeader`, await raw(() => rect(firstVis("main header"))));

    /* --- explorer: rows, peek, and whether the peek moves the sidebar --- */
    if (tag === "desktop") {
      const t0 = await raw(() => rect(firstVis('[data-testid="s5-tree"]')));
      record("explorer:desktop:tree", t0);
      record("explorer:desktop:rows", await raw(() => qa('[data-testid="s5-tree"] [role="treeitem"]').length));
      record("explorer:desktop:rowH", await raw(() => { const r = qa('[data-testid="s5-tree"] [role="treeitem"]').find(vis); return rect(r); }));
      const hovered = await p.eval(() => {
        const rows = [...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')];
        const row = rows.find((el) => el.dataset.id && el.dataset.id.startsWith("tui:") && el.dataset.id !== "tui:wR:p1") ?? rows[2];
        if (!row) return false;
        row.dispatchEvent(new PointerEvent("pointerover", { pointerType: "mouse", bubbles: true, cancelable: true }));
        row.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        return row.dataset.id ?? true;
      });
      record("explorer:desktop:hoveredRow", hovered);
      await p.until(() => !!document.querySelector('[data-testid="s5-peek"]'), "peek", 4000).catch(() => {});
      await new Promise((r) => setTimeout(r, 700));
      const t1 = await raw(() => rect(firstVis('[data-testid="s5-tree"]')));
      record("explorer:desktop:treeAfterPeek", t1);
      record("explorer:desktop:peek", await raw(() => rect(firstVis('[data-testid="s5-peek"]'))));
      record("explorer:desktop:peekShift", t0 && t1 ? { dw: t1.w - t0.w, dh: t1.h - t0.h, dy: t1.y - t0.y } : null);
      record("explorer:desktop:peekText", await raw(() => (firstVis('[data-testid="s5-peek"]')?.innerText ?? "").trim().slice(0, 200)));
      record("explorer:desktop:treeDump", await raw(() => textDump('[data-testid="s5-tree"]').slice(0, 40)));
    } else {
      record("explorer:mobile:pickerOpen", await p.eval(() => { const b = document.querySelector(".hv-pane-picker"); if (b) { b.click(); return true; } return false; }));
      await p.until(() => !!document.querySelector('[role="dialog"], [cmdk-root]'), "picker", 6000).catch(() => {});
      await new Promise((r) => setTimeout(r, 400));
      record("explorer:mobile:pickerPanel", await raw(() => rect(firstVis('[role="dialog"]'))));
      record("explorer:mobile:pickerRows", await raw(() => qa('[role="dialog"] [role="option"], [cmdk-item]').length));
      await p.eval(() => document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
      await new Promise((r) => setTimeout(r, 250));
      await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click());
      await p.until(() => [...document.querySelectorAll("button")].some((b) => /explorer/i.test(b.textContent)), "menu", 6000).catch(() => {});
      record("explorer:mobile:menu", await raw(() => textDump('[role="menu"]').slice(0, 20)));
      record("explorer:mobile:menuItemH", await raw(() => qa('[role="menuitem"], [role="menu"] button').map((b) => rect(b)?.h).filter(Boolean)));
      await p.eval(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      await new Promise((r) => setTimeout(r, 300));
    }

    /* --- terminal: composer, keybar, reading tools, find --- */
    record(`terminal:${tag}:composer`, await raw(() => rect(firstVis(".hv-terminal-composer"))));
    record(`terminal:${tag}:keys`, await raw(() => rect(firstVis(".hv-terminal-keys"))));
    record(`terminal:${tag}:keyCount`, await raw(() => qa(".hv-terminal-keys button").length));
    record(`terminal:${tag}:keyH`, await raw(() => qa(".hv-terminal-keys button").map((b) => rect(b)?.h).filter(Boolean).slice(0, 12)));
    record(`terminal:${tag}:xtermFont`, await raw(() => { const c = firstVis(".xterm-rows"); if (!c) return null;
      const s = getComputedStyle(c); return { size: s.fontSize, family: s.fontFamily.slice(0, 40), lh: s.lineHeight }; }));
    record(`terminal:${tag}:reading`, await raw(() => rect(firstVis(".hv-s2-tools"))));
    record(`terminal:${tag}:dock`, await raw(() => rect(firstVis(".hv-s7-dock"))));
    record(`terminal:${tag}:dockText`, await raw(() => (firstVis(".hv-s7-dock")?.innerText ?? "").trim().slice(0, 240)));

    /* --- agents + machines views --- */
    await p.eval(() => { const s = [...document.querySelectorAll('[role="radiogroup"] [role="radio"], button')].find((b) => (b.textContent || "").trim() === "Agents"); s?.click(); });
    await p.until(() => /Needs you|Agents/i.test(document.querySelector("main")?.innerText ?? ""), "agents", 8000).catch(() => {});
    await new Promise((r) => setTimeout(r, 500));
    record(`agents:${tag}:dump`, await raw(() => textDump("main").slice(0, 45)));
    record(`agents:${tag}:rowH`, await raw(() => qa("main [role='row'], main li, main article").map((e) => rect(e)?.h).filter((h) => h > 20).slice(0, 14)));
    record(`agents:${tag}:words`, await raw(() => pageWords()));
    const agentsTexts = await raw(() => textChecks());
    record(`agents:${tag}:contrastFail`, (agentsTexts ?? []).filter((t) => t.fail).length);

    /* --- back to the workbench for the mobile chrome budget with the keyboard open --- */
    await p.eval(() => { const s = [...document.querySelectorAll('[role="radiogroup"] [role="radio"], button')].find((b) => (b.textContent || "").trim() === "Workbench"); s?.click(); });
    await xtermReady(p).catch(() => {});
    await new Promise((r) => setTimeout(r, 500));
    if (tag === "mobile") {
      const composer = await p.eval(() => { const c = document.querySelector(".hv-terminal-composer textarea, .hv-terminal-composer"); if (c) { c.focus(); return true; } return false; });
      if (composer) {
        await new Promise((r) => setTimeout(r, 400));
        record("mobile:composerFocused", await raw(() => ({ composer: rect(firstVis(".hv-terminal-composer")),
          xterm: rect(firstVis(".xterm")), vv: visualViewport ? { h: Math.round(visualViewport.height), top: Math.round(visualViewport.offsetTop) } : null,
          docH: document.documentElement.scrollHeight, winH: innerHeight })));
      }
    }
    record(`words:${tag}`, await raw(() => pageWords()));
    const errs = p.err();
    record(`console:${tag}`, errs.slice(0, 10));
    await p.close();
  }

  /* --- phase 2: the modules the first pass did not open (desktop 1440x900 only) --- */
  {
    const p = await browser.page(url, { width: 1440, height: 900 });
    const raw = async (fn) => p.eval(new Function(`return (async () => { ${LIB}; return await (${fn.toString()})(); })()`));
    await xtermReady(p);
    await new Promise((r) => setTimeout(r, 800));

    /* (a) terminal find bar: Ctrl+F inside the terminal */
    await p.eval(() => { const t = document.querySelector(".xterm-helper-textarea"); t?.focus(); });
    await p.eval(() => document.querySelector(".xterm")?.dispatchEvent(new KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true, cancelable: true })));
    await new Promise((r) => setTimeout(r, 600));
    record("find:bar", await raw(() => { const i = firstVis("input[placeholder*='ind' i], input[aria-label*='ind' i]");
      return { input: rect(i), bar: rect(i?.closest(".flex") ?? i?.parentElement?.parentElement), dump: textDump("main").slice(0, 4) }; }));
    record("find:bands", await raw(() => columnProfile().filter((b) => b.y < 260)));

    /* (b) Reading tools popover: the S2 trigger then its popover */
    const readingOpened = await p.eval(() => { const b = document.querySelector(".hv-s2-tools button"); if (b) { b.click(); return true; } return false; });
    if (readingOpened) {
      await new Promise((r) => setTimeout(r, 450));
      record("reading:popover", await raw(() => ({ p: rect(firstVis(".hv-s2-popover")), xterm: rect(firstVis(".xterm")),
        rows: qa(".hv-s2-popover .hv-s2-row").length, dump: textDump(".hv-s2-popover").slice(0, 12) })));
      await p.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    }

    /* (c) the prompt bar (composer) on desktop: hidden by default, opened from the toolbar */
    record("composer:desktop:hidden", await raw(() => ({ c: rect(firstVis(".hv-terminal-composer")), toggle: !!qa("button").find((b) => /Prompt bar|Hide bar/.test(b.textContent || "")) })));
    const words0 = await raw(() => pageWords());
    const opened = await p.eval(() => { const b = [...document.querySelectorAll("button")].find((x) => /^Prompt bar$/.test((x.textContent || "").trim())); if (b) { b.click(); return true; } return false; });
    if (opened) {
      await new Promise((r) => setTimeout(r, 500));
      record("composer:desktop:open", await raw(() => ({ c: rect(firstVis(".hv-terminal-composer")), k: rect(firstVis(".hv-terminal-keys")),
        xterm: paneBoxes().xterm, keys: qa(".hv-terminal-keys button").length, keyH: qa(".hv-terminal-keys button").map((b) => rect(b)?.h).filter(Boolean).slice(0, 10),
        bands: columnProfile().filter((b) => b.y > 500) })));
      record("composer:desktop:wordsDelta", (await raw(() => pageWords())) - words0);
      record("composer:desktop:dump", await raw(() => textDump(".hv-terminal-composer").slice(0, 25)));
    }

    /* (d) chat command menu: the `/` menu inside the dock */
    const cmdOpened = await p.eval(() => {
      const b = [...document.querySelectorAll(".hv-s7-dock button")].find((x) => /^(Advanced|Commands|\/)/i.test((x.textContent || "").trim()));
      if (b) { b.click(); return b.textContent?.trim() ?? true; } return false; });
    record("chat:commandTrigger", cmdOpened);
    await new Promise((r) => setTimeout(r, 500));
    record("chat:menu", await raw(() => ({ items: qa(".hv-s7-dock [role='menuitem'], .hv-s7-dock li button").length,
      dump: textDump(".hv-s7-dock").slice(0, 30), k: rect(firstVis(".hv-s7-keys")) })));

    /* (e) agents + machines views */
    await p.eval(() => { const s = [...document.querySelectorAll('[role="radiogroup"] [role="radio"], button')].find((b) => (b.textContent || "").trim() === "Machines"); s?.click(); });
    await new Promise((r) => setTimeout(r, 900));
    record("machines:dump", await raw(() => textDump("main").slice(0, 40)));
    record("machines:rows", await raw(() => ({ rowH: qa("main li, main [role='row']").map((e) => rect(e)?.h).filter((h) => h > 18).slice(0, 12),
      words: pageWords(), overflow: overflow() })));
    const mtexts = await raw(() => textChecks());
    record("machines:contrastFail", (mtexts ?? []).filter((t) => t.fail).length);

    /* (f) Agents in its compact phone width, for the density comparison */
    await p.viewport({ width: 390, height: 740 });
    await new Promise((r) => setTimeout(r, 700));
    await p.eval(() => { const s = [...document.querySelectorAll('[role="radiogroup"] [role="radio"], button')].find((b) => (b.textContent || "").trim() === "Agents"); s?.click();
      const m = document.querySelector('[aria-label="Herdview menu"]'); });
    await new Promise((r) => setTimeout(r, 800));
    record("agents:phone", await raw(() => ({ bands: columnProfile(), words: pageWords(), overflow: overflow(),
      rowH: qa("main li, main article, main [role='row']").map((e) => rect(e)?.h).filter((h) => h > 18).slice(0, 12),
      h1: q("main h1")?.innerText ?? null })));

    /* (g) the New-terminal and Diagnostics dialogs, measured as overlays: a clean load first */
    await p.viewport({ width: 1440, height: 900 });
    await p.navigate(url);
    await xtermReady(p);
    await new Promise((r) => setTimeout(r, 900));
    const beforeDialogs = await raw(() => ({ tree: rect(firstVis('[data-testid="s5-tree"]')), xterm: paneBoxes().xterm }));
    await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click());
    await p.until(() => [...document.querySelectorAll("button,[role='menuitem']")].some((b) => /New terminal or workspace/.test(b.textContent || "")), "menu:new", 6000).catch(() => {});
    await p.eval(() => { const b = [...document.querySelectorAll("button,[role='menuitem']")].find((x) => /New terminal or workspace/.test(x.textContent || "")); b?.click(); });
    await p.until(() => !!document.querySelector("dialog[open]"), "newTerminal dialog", 6000).catch(() => {});
    await new Promise((r) => setTimeout(r, 500));
    record("dialog:newTerminal", await raw(() => ({ panel: rect(dlg()), words: pageWords(),
      xterm: paneBoxes().xterm, dump: textDump("dialog[open]").slice(0, 22), focus: (document.activeElement?.getAttribute("aria-label") || document.activeElement?.tagName || document.activeElement?.textContent?.trim().slice(0, 20)) })));
    await p.eval(() => { const d = document.querySelector("dialog[open]");
      const b = [...(d?.querySelectorAll("button") ?? [])].find((x) => /^(Cancel|Close)/.test((x.textContent || "").trim()));
      if (b) b.click(); else d?.close(); });
    await p.until(() => !document.querySelector("dialog[open]"), "newTerminal closed", 6000).catch(() => {});
    await new Promise((r) => setTimeout(r, 400));
    await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click());
    await p.until(() => [...document.querySelectorAll("button,[role='menuitem']")].some((b) => /Diagnostics/.test(b.textContent || "")), "menu:diag", 6000).catch(() => {});
    await p.eval(() => { const b = [...document.querySelectorAll("button,[role='menuitem']")].find((x) => /Diagnostics/.test(x.textContent || "")); b?.click(); });
    await p.until(() => !!document.querySelector("dialog[open]"), "diagnostics dialog", 6000).catch(() => {});
    await new Promise((r) => setTimeout(r, 500));
    record("dialog:diagnostics", await raw(() => ({ panel: rect(dlg()), words: pageWords(),
      dump: textDump("dialog[open]").slice(0, 26), focus: (document.activeElement?.getAttribute("aria-label") || document.activeElement?.tagName) })));
    record("dialog:shift", await raw(() => ({ tree: rect(firstVis('[data-testid="s5-tree"]')), xterm: paneBoxes().xterm })));
    record("dialog:before", beforeDialogs);
    await p.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));

    /* (h) the SetupGuide, rendered from Settings */
    await p.eval(() => document.querySelector('[data-testid="s8-settings-open"]')?.click());
    await p.until(() => !!document.querySelector('[data-testid="s8-settings-layer"]'), "settings", 6000).catch(() => {});
    await new Promise((r) => setTimeout(r, 600));
    const guideClicked = await p.eval(() => { const s = [...document.querySelectorAll("[data-section]")].find((e) => /Setup guide/i.test(e.textContent || "")); if (s) { s.click(); return true; } return false; });
    await new Promise((r) => setTimeout(r, 700));
    record("guide:present", await raw(() => ({ guide: rect(firstVis('[data-testid="s8-guide"]')), clicked: true,
      layer: rect(firstVis('[data-testid="s8-settings-layer"]')), xterm: paneBoxes().xterm,
      words: pageWords(), sections: qa("[data-section]").length })));
    record("guide:dump", await raw(() => textDump('[data-testid="s8-settings-layer"]').slice(0, 30)));
    record("guide:sections", await raw(() => qa("[data-section]").map((e) => (e.textContent || "").trim().slice(0, 22))));
    record("console:desktop2", p.err().slice(0, 8));
    await p.close();
  }

  /* --- light theme + Vietnamese: the same nine numbers, twice --- */
  for (const [name, prefs] of [["light", { "s8.theme": "light" }], ["vi", { "s8.lang": "vi" }]]) {
    const p = await browser.page(url, { width: 1440, height: 900 });
    const raw = async (fn) => p.eval(new Function(`return (async () => { ${LIB}; return await (${fn.toString()})(); })()`));
    await xtermReady(p);
    await p.eval((prefs) => { for (const [k, v] of Object.entries(prefs)) localStorage.setItem(`herdview.pref.${k}`, JSON.stringify(v)); }, prefs);
    await p.eval(() => location.reload());
    await xtermReady(p);
    await new Promise((r) => setTimeout(r, 900));
    record(`variant:${name}:chrome`, await raw(() => chrome()));
    const texts = await raw(() => textChecks());
    record(`variant:${name}:contrast`, { checked: texts?.length ?? 0, failCount: (texts ?? []).filter((t) => t.fail).length,
      min: (texts ?? []).reduce((n, t) => (t.c != null && (n == null || t.c < n) ? t.c : n), null),
      failures: (texts ?? []).filter((t) => t.fail).slice(0, 20) });
    record(`variant:${name}:headerText`, await raw(() => textDump(".hv-workbench-header")));
    record(`variant:${name}:tokens`, await raw(() => { const s = getComputedStyle(document.documentElement);
      const out = {}; for (const k of ["--hv-page","--hv-rail","--aui-ink","--aui-muted","--aui-primary","--aui-border","--aui-focus"]) out[k] = s.getPropertyValue(k).trim();
      return out; }));
    await p.close();
  }

  await writeFile(`${OUT}/measurements.json`, JSON.stringify(M, null, 2));
  console.log(JSON.stringify(M, null, 2));
} finally {
  await browser?.close();
  bridge.close();
}
