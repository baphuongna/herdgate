// UX round-2 evidence: screenshots + DOM measurements of the current build (operator variant = what the owner sees).
// Usage: HV_ROOT=<herdview> node shots.mjs <operator-dist> [wide]
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const HV = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const { HerdviewCore } = await import(`file://${HV}/adapter/core.ts`);
const { createBridge } = await import(`file://${HV}/server/bridge.ts`);
const { FakeBackend } = await import(`file://${HV}/test/helpers.ts`);
const { firefox, openSettings, PANE_TOOLS, SETTINGS_DOOR } = await import(`file://${HV}/test/ui/firefox.mjs`);
if (!process.argv[2]) throw new Error("Pass an absolute or relative build directory");
const dist = resolve(process.argv[2]);
const OUT = process.env.S4_SHOTS ?? "/tmp/S4-fit/shots";
await mkdir(OUT, { recursive: true });
const M = {};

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
/* The pane size follows the device, as it does with a real Herdr lease (519ac615): once the client has asked for
   a pane to be cols×rows, the snapshot and the read answer in that grid — a 44-row fixture in a 390 px-high
   frame would otherwise overflow every short frame, which is the fixture's problem, not the frame's. */
const lease = (pane) => tui.resizes.filter((r) => r.terminal === pane.terminal_id).at(-1);
const leased = (pane) => { const l = lease(pane); return l ? { cols: l.cols, rows: Math.max(1, l.rows) } : null; };
const screen = (pane) => {
  const rows = leased(pane)?.rows;
  if (SCREENS[pane.pane_id] === undefined) return "$ ";
  if (!rows || pane.agent_status === "blocked") return SCREENS[pane.pane_id];
  return Array.from({ length: rows }, (_, i) => BLOCK[i % BLOCK.length]).join("\r\n");
};
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: { ...SNAPSHOT,
    panes: PANES.map((pane) => { const l = leased(pane); return l ? { ...pane, scroll: { ...pane.scroll, viewport_rows: l.rows } } : pane; }),
    layouts: SNAPSHOT.layouts.map((layout) => ({ ...layout, area: { x: 0, y: 0, width: 160, height: Math.max(...layout.panes.map((p) => leased(PANES.find((x) => x.pane_id === p.pane_id))?.rows ?? 44)) },
      panes: layout.panes.map((p) => { const l = leased(PANES.find((x) => x.pane_id === p.pane_id)); return l ? { ...p, rect: { ...p.rect, width: l.cols, height: l.rows } } : p; }) })) } }
    : method === "pane.read" ? { pane_id: params?.pane_id, source: params?.source ?? "visible", format: params?.format ?? "text", text: screen(PANES.find((pane) => pane.pane_id === params?.pane_id) ?? { pane_id: params?.pane_id }) }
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
/* extra: wrap the tui backend to count write RPCs (flows measure "when did the send happen") */
const RPC_COUNT = {};
const tuiRpc0 = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => { RPC_COUNT[method] = (RPC_COUNT[method] ?? 0) + 1; return tuiRpc0(method, params, scope); };
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor: `${HV}/vendor`, scope: "act", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const url = `http://127.0.0.1:${bridge.server.address().port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Coarse-pointer misses (all passes, summed) still open on non-phone frames — see the gate below. */
// 03/12 (b79f0c1c): measured rest + menu + sheets + scrolled: 61 / 110 / 131 on the
// three non-compact widths. This includes the separate mirror toolbar and both thin key rows;
// these remain counted as misses, not reclassified as approved bands.
// 04/12 (D1): the one-row pane header's own controls are 44 px boxes under a coarse pointer (s5.css:
// Details, split, ⋯ and the tool set in the header slot; the row is 53 px, 37 before) — measured on the
// rebuilt 063a3b99: 58 / 107 / 128 and 12 at 640×360 (was 22). What is left is the mirror's own band
// (Reading tools, Find, Copy, Re-read, Keyboard 24×24, Prompt bar 32 px tall, the 40 px view switch),
// the Settings sheet's 36 px rows and options, the Explorer's 28 px rows, the composer's 24 px buttons,
// the touch row's 18 px keys at ≥ 500 px and the sidebar's tree rows.
const KNOWN_COARSE = { '844x390': 58, '640x360': 12, '1024x768': 107, '1440x900': 128 };
const cases = process.env.S4_CASES ? process.env.S4_CASES.split(",").map((c) => c.split("x").map(Number)) : [[390, 740], [360, 640], [844, 390], [640, 360], [1024, 768], [1440, 900]];
const results = {};
const failures = [];
const audit = () => {
  const visible = (el) => {
    if (el.closest('.sr-only')) return false;
    const rect = el.getBoundingClientRect();
    let left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
    let top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
    for (let parent = el; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement && !parent.open && el !== parent && !parent.querySelector(':scope > summary')?.contains(el)) return false;
      const style = getComputedStyle(parent), r = parent.getBoundingClientRect();
      if (style.visibility !== 'visible' || style.display === 'none' || +style.opacity === 0) return false;
      if (parent !== el && /hidden|clip|scroll|auto/.test(style.overflowX)) { left = Math.max(left, r.left); right = Math.min(right, r.right); }
      if (parent !== el && /hidden|clip|scroll|auto/.test(style.overflowY)) { top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
    }
    return right > left && bottom > top;
  };
  const coarse = matchMedia('(pointer: coarse)').matches;
  // S4-B: a control partially clipped by a scrollable ancestor is measured by the scrolled audit
  // after scrollIntoView — the rest pass would only hit-test its unclipped centre and read the
  // scroll container (or the row above). Nothing is dropped: auditScrollableRest re-measures every
  // control under an overflowing scroller, corners included.
  const clippedInScroller = (el) => {
    const r = el.getBoundingClientRect();
    let left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
    let top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
    let scrollable = false;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p), pr = p.getBoundingClientRect();
      if (/hidden|clip|scroll|auto/.test(s.overflowX)) { left = Math.max(left, pr.left); right = Math.min(right, pr.right); }
      if (/hidden|clip|scroll|auto/.test(s.overflowY)) { top = Math.max(top, pr.top); bottom = Math.min(bottom, pr.bottom); }
      if ((/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth) || (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight)) scrollable = true;
    }
    return scrollable && (right - left < r.width - 0.5 || bottom - top < r.height - 0.5);
  };
  const modal = document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]');
  const root = modal ?? document;
  const menus = [...root.querySelectorAll('[role="menu"]')].filter(visible);
  const controls = [...new Set([...root.querySelectorAll('button, summary, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="treeitem"]')]
    .map(el => el.getAttribute('role') === 'treeitem' ? el.querySelector(':scope > .ui-tvc__row') ?? el : el))]
    .filter((el) => {
      if (!visible(el) || el.matches(':disabled, [aria-disabled="true"]') || el.closest('[role="treeitem"][aria-disabled="true"]')) return false;
      if (coarse && clippedInScroller(el)) return false;
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      // Rest has already audited underlying controls. In a menu state don't count controls whose
      // centre is covered by an open menu; never remove uncovered or menu-owned targets.
      return !menus.some(menu => hit && menu.contains(hit) && !menu.contains(el));
    });
  const misses = controls.flatMap((el) => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const corners = [[-21.5, -21.5], [21.5, -21.5], [-21.5, 21.5], [21.5, 21.5]];
    const fails = corners.filter(([dx, dy]) => {
      const hit = document.elementFromPoint(x + dx, y + dy);
      if (!hit || el.contains(hit)) return false;
      // While a dropdown menu is open the controls underneath are not tappable at all (a tap
      // dismisses the menu), so a corner covered by that menu is not this control's geometry.
      // Their own pass is measured by the rest audit with the menu closed.
      return !menus.some(menu => menu.contains(hit));
    }).length;
    return fails ? [{ el, id: el.getAttribute("aria-label") || el.textContent.trim().slice(0, 50) || el.tagName,
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), corners: fails }] : [];
  });
  // S4-B budget tier: in short frames the approved band budget (tabs 28 / composer 32 / keybar
  // 36) makes every control inside those bands shorter than 43 px by design. They are reported
  // separately (ID + box) for the parent to decide with the user; they never count as misses.
  // The 03/12 phone chrome (ba5eeaaf) adds two approved bands at any height: the one-row header
  // (40 px, 32 px actions) and the thin touch row (18 px — a drag never sends a key, keys are 40 wide).
  // 06/12/2026 (D04, D02 E3): on a phone (≤ 560 px) those two are no longer band-limited — the header's
  // boxes are ≥ 44 × 44 and the key cells 44 × 44, asserted below — so this tier now only covers what is
  // left there (the stadiums' cut corners) and the wider compact frames.
  const BANDS = '.hv-s5-tabstrip, .hv-keybar, .hv-composer-stack';
  const PHONE_BANDS = '.hv-keybar, .hv-workbench-header, #hv-landscape-pane-actions';
  // The frozen terminal frame's soft-keyboard button sits beside the touch row, outside .hv-keybar.
  const inKeyStrip = (el) => el.getAttribute('aria-label') === 'Keyboard' && el.getBoundingClientRect().height <= 20;
  const budgetBand = (el) => (innerHeight < 500 && !!el.closest(BANDS)) || inKeyStrip(el)
    // The soft-keyboard button is 18 px tall on every touch frame, compact or not (06/12/2026: it used to
    // count only under a compact shell, which made a landscape tablet's count depend on a menu's position).
    || (!!document.querySelector('.hv-workbench-shell[data-compact]') && !!el.closest(PHONE_BANDS));
  const missed = misses.filter((m) => !budgetBand(m.el)).map(({ id, x, y, w, h, corners }) => ({ id, x, y, w, h, corners }));
  const budgetLimited = misses.filter((m) => budgetBand(m.el)).map((m) => ({
    id: m.id, x: m.x, y: m.y, w: m.w, h: m.h, corners: m.corners,
    band: m.el.closest(`${BANDS}, ${PHONE_BANDS}`)?.className.split(' ')[0] ?? '',
  }));
  const text = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    if (!n.textContent.trim() || !n.parentElement || !visible(n.parentElement)) continue;
    const size = parseFloat(getComputedStyle(n.parentElement).fontSize);
    // Every case asserts UI text (outside the terminal grid, which follows FONT_MIN_BY_SCREEN); 360/390 assert the grid too (blueprint :436).
    if (size < 11) text.push({ text: n.textContent.trim().slice(0, 40), size, ui: !n.parentElement.closest('.xterm') });
  }
  const terminals = [...document.querySelectorAll('.hv-term-scroll')].filter(visible);
  return {
    coarse: matchMedia('(pointer: coarse)').matches,
    font: [...document.querySelectorAll('[data-testid="s5-tab-pane"]')].map(el => ({ focused: el.hasAttribute('data-focused'), size: parseFloat(getComputedStyle(el.querySelector('.xterm-rows')).fontSize) })),
    // A mirror draws the pane's whole grid: xterm's screen must sit inside the pane's scroll box.
    gridFits: [...document.querySelectorAll('[data-testid="s5-tab-pane"]')].map(el => {
      const box = el.querySelector('.hv-term-scroll'), screen = el.querySelector('.xterm-screen');
      if (!box || !screen) return null;
      const b = box.getBoundingClientRect(), r = screen.getBoundingClientRect();
      return { x: Math.round(r.width - b.width), y: Math.round(r.height - b.height) };
    }),
    terminalPct: terminals.length ? Math.round(terminals[0].clientHeight / innerHeight * 1000) / 10 : null,
    keybar: (() => { const e = document.querySelector('.hv-keybar__scroll'), row = document.querySelector('.hv-keybar__row'); if (!e || !row) return null; const enter = row.querySelector('[data-key="Enter"]'), r = enter?.getBoundingClientRect(), hit = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { scroll: e.scrollWidth, client: e.clientWidth, scrollbar: getComputedStyle(e).scrollbarWidth, height: row.getBoundingClientRect().height, enter: !!enter && !!hit && enter.contains(hit), overflow: !!row.querySelector('.hv-keybar__overflow summary') && visible(row.querySelector('.hv-keybar__overflow summary')) }; })(),
    composer: (() => { const e = document.querySelector('.hv-terminal-composer'); return e && visible(e) ? e.getBoundingClientRect().height : null; })(),
    smallText: text, controls: controls.length, missed, budgetLimited,
  };
};
// Visit each enabled action, including controls initially outside a list's scroll viewport.
const auditScrollableRest = async () => {
  const items = [...new Set([...document.querySelectorAll('button, summary, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="treeitem"]')]
    .map(el => el.getAttribute('role') === 'treeitem' ? el.querySelector(':scope > .ui-tvc__row') ?? el : el))].filter(el => {
    if (el.matches(':disabled, [aria-disabled="true"]') || el.closest('.sr-only, dialog:not([open]), [role="treeitem"][aria-disabled="true"]')) return false;
    for (let p = el; p; p = p.parentElement) {
      if (p instanceof HTMLDetailsElement && !p.open && !p.querySelector(':scope > summary')?.contains(el)) return false;
      const s = getComputedStyle(p);
      if (s.display === 'none' || s.visibility !== 'visible' || +s.opacity === 0) return false;
    }
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if ((/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight) || (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth)) return true;
    }
    return false;
  });
  const missed = [];
  const budgetLimited = [];
  for (const el of items) {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(resolve));
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const corners = [[-21.5, -21.5], [21.5, -21.5], [-21.5, 21.5], [21.5, 21.5]];
    const fails = corners.filter(([dx, dy]) => { const hit = document.elementFromPoint(x + dx, y + dy); return !hit || !el.contains(hit); }).length;
    const item = { id: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 50) || el.tagName, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), corners: fails };
    // Budget tier (S4-B): in short frames the band-approved controls stay band-limited here too, and so do
    // the 03/12 phone bands (the one-row header and the thin touch row) on a compact shell.
    const inKeyStrip = (node) => node.getAttribute('aria-label') === 'Keyboard' && node.getBoundingClientRect().height <= 20;
    const budget = (innerHeight < 500 && !!el.closest('.hv-s5-tabstrip, .hv-keybar, .hv-composer-stack')) || inKeyStrip(el)
      || (!!document.querySelector('.hv-workbench-shell[data-compact]') && !!el.closest('.hv-keybar, .hv-workbench-header, #hv-landscape-pane-actions'));
    (fails && budget ? budgetLimited : fails ? missed : []).push(item);
  }
  return { controls: items.length, missed, budgetLimited };
};
// Visit each enabled dialog action, including actions initially clipped by a scroll container.
const auditSheet = async () => {
  const root = document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]');
  if (!root) throw new Error('no open sheet');
  const items = [...root.querySelectorAll('button, summary, a[href], [role="button"], [role="tab"], [role="menuitem"]')]
    .filter(el => !el.matches(':disabled, [aria-disabled="true"]') && !el.closest('.sr-only') && [...(function*(){ for(let p = el; p && p !== root; p = p.parentElement) yield p; })()].every(p => {
      if (p instanceof HTMLDetailsElement && !p.open && !p.querySelector(':scope > summary')?.contains(el)) return false;
      const s = getComputedStyle(p); return s.display !== 'none' && s.visibility === 'visible' && +s.opacity > 0;
    }));
  const missed = [];
  for (const el of items) {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(resolve));
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const corners = [[-21.5, -21.5], [21.5, -21.5], [-21.5, 21.5], [21.5, 21.5]];
    const fails = corners.filter(([dx, dy]) => { const hit = document.elementFromPoint(x + dx, y + dy); return !hit || !el.contains(hit); }).length;
    if (fails) missed.push({ id: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 50) || el.tagName, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), corners: fails });
  }
  return { controls: items.length, missed };
};
let browser;
try {
  for (const pointer of ['fine', 'coarse']) {
    browser = await firefox({ pointer });
    for (const [width, height] of cases) {
      const name = `${pointer}-${width}x${height}`;
      const p = await browser.page(url, { width, height });
      try {
        await p.until(() => document.querySelector('.xterm-rows')?.textContent.includes('npm test'), 'fixture terminal', 12000);
        await sleep(900);
        const toggleComposer = async (name) => {
          const point = async (selector, label) => p.eval((selector, label) => {
            const el = [...document.querySelectorAll(selector)].find(e => e.getClientRects().length && (!label || e.textContent.trim().startsWith(label)));
            if (!el) throw new Error(`no visible ${label || selector}`);
            // 04/12 (D1): the coarse header's 44 px targets made the row 53 px (37), so the ⋯ menu opens 18 px
            // lower; the vendor caps the panel to the viewport and scrolls its list (18 rows × 44 px in a
            // 360 px frame scrolled before too — 13 rows were below the fold on 063a3b99). At 640×360 coarse the
            // "Show prompt bar" row now sits at y=330 (was 312) and its centre, 352, is 4 px past the list's
            // clip (348): a blind centre click lands on the touch key row. Bring the row into the list first.
            el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
            const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }, selector, label);
          // 03/12 (b79f0c1c): the one-row pane header keeps the prompt bar behind the pane ⋯ — the header slot's on a
          // phone (≤ 560 px), the pane header's on wider frames — "Show prompt bar", then "Hide prompt bar". A pane
          // that still draws the reading toolbar as its own band (PaneToolbar's own row) toggles it directly.
          const row = name.startsWith('Hide') ? 'Hide prompt bar' : 'Show prompt bar';
          const bandButton = name.startsWith('Hide') ? 'Hide bar' : 'Prompt bar';
          const band = await p.eval((label) => [...document.querySelectorAll('.hv-pane-toolbar button')].some(e => e.getClientRects().length && e.textContent.trim().startsWith(label)), bandButton);
          if (band) { await p.clickAt(await point('.hv-pane-toolbar button', bandButton)); return; }
          const trigger = '#hv-landscape-pane-actions button[data-testid="pane-tools"], .hv-pane-header button[data-testid="pane-tools"]';
          await p.clickAt(await point(trigger));
          // 03/12 (b79f0c1c): the checked prompt toggle is a menuitemradio, not a menuitem
          // (observed at 640×360); keep its accessible checked state in the selector.
          await p.until((label) => [...document.querySelectorAll('[role="menuitemradio"]')].some(e => e.getClientRects().length && e.textContent.trim().startsWith(label)), 'prompt menu item', 9000, row);
          await p.clickAt(await point('[role="menuitemradio"]', row));
        };
        if (height < 500 && !await p.eval(() => !!document.querySelector('.hv-terminal-composer'))) {
          await toggleComposer('Prompt bar');
          // The touch row is coarse-only (12/03 chrome); the composer is what the prompt bar opens on both pointers.
          await p.until(() => !!document.querySelector('.hv-terminal-composer'), 'landscape composer opened', 5000);
          await sleep(900);
        }
        const rest = await p.eval(audit);
        assert.equal(rest.coarse, pointer === 'coarse', `${name}: actual pointer media`);
        // D04 (06/12/2026): on a phone (≤ 560 px) every header control's box is at least 44 × 44 under either
        // pointer. The two pills are stadiums (their bounding boxes are measured; their cut corners are not).
        if (width <= 560) {
          const header = await p.eval(() => [...document.querySelectorAll('.hv-workbench-header button')]
            .filter((b) => b.getClientRects().length)
            .map((b) => { const r = b.getBoundingClientRect(); return { id: b.getAttribute('aria-label') || b.textContent.trim().slice(0, 30), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; }));
          const small = header.filter((c) => c.w < 44 || c.h < 44);
          if (!header.length || small.length) failures.push(`${name}: header controls under 44 px ${JSON.stringify(small)}`);
        }
        // D02 E3 (06/12/2026): on a phone the touch row's cells are 44 × 44 — every key wholly in view is
        // hit-tested at its centre and its four corners — under either pointer; the drawn face stays the
        // 18 px pill, so the row still reads thin. On a wider frame the row is coarse-only and taller; under a
        // fine pointer on a wide frame there is no row at all. Enter is reachable wherever it sits.
        const keybar = await p.eval(() => {
          const row = document.querySelector('.hv-keybar__row[data-testid="keybar"]');
          if (!row) return null;
          const keys = [...row.querySelectorAll('button')].filter((b) => b.getClientRects().length > 0);
          const rr = row.getBoundingClientRect();
          const cell = (k) => {
            const e = k.getBoundingClientRect();
            const x = e.x + e.width / 2, y = e.y + e.height / 2;
            const hit = (dx, dy) => { const at = document.elementFromPoint(x + dx, y + dy); return !!at && k.contains(at); };
            const whole = e.x >= rr.x - 0.5 && e.right <= rr.right + 0.5;
            return { w: e.width, h: e.height, whole, corners: [[-21.5, -21.5], [21.5, -21.5], [-21.5, 21.5], [21.5, 21.5]].every(([dx, dy]) => hit(dx, dy)) && hit(0, 0) };
          };
          const enter = keys.find((b) => b.getAttribute('aria-label') === 'Enter');
          const e = enter?.getBoundingClientRect();
          const hit = e && document.elementFromPoint(e.x + e.width / 2, e.y + e.height / 2);
          return { height: rr.height, scrollbar: getComputedStyle(row).scrollbarWidth, enter: !!enter && !!hit && enter.contains(hit), cells: keys.map(cell) };
        });
        const narrow = width <= 560;
        const whole = keybar?.cells.filter((c) => c.whole) ?? [];
        const rowOk = keybar == null ? (!narrow && pointer === 'fine')
          : (narrow ? whole.length > 0 && keybar.cells.every((c) => c.w >= 44 && c.h >= 44) && whole.every((c) => c.corners) && keybar.scrollbar === 'none'
            : pointer === 'coarse' && keybar.height >= 18) && keybar.enter;
        if (!rowOk) failures.push(`${name}: touch row geometry ${JSON.stringify(keybar)}`);
        await writeFile(`${OUT}/${name}.png`, await p.screenshot());
        if (pointer === 'fine' && width === 1024 && rest.font.length < 2) failures.push(`${name}: expected two panes`);
        if (pointer === 'fine' && width === 1024 && rest.font.length >= 2) {
          const target = await p.eval(() => {
            window.s4Pane = document.querySelector('[data-testid="s5-tab-pane"][data-focused] .xterm');
            window.s4Pref = localStorage.getItem('herdview.pref.s2.fontSize');
            const el = document.querySelector('[data-testid="s5-tab-pane"]:not([data-focused])');
            el.addEventListener('pointerdown', () => requestAnimationFrame(() => {
              window.s4Frame = [...document.querySelectorAll('[data-testid="s5-tab-pane"]')].map(pane => ({
                focused: pane.hasAttribute('data-focused'),
                size: parseFloat(getComputedStyle(pane.querySelector('.xterm-rows')).fontSize),
              }));
            }), { once: true });
            const r = el.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          });
          await p.clickAt(target);
          await p.until(() => !!window.s4Frame, 'focus frame', 5000);
          const changed = await p.eval(() => ({
            fonts: [...document.querySelectorAll('[data-testid="s5-tab-pane"]')].map(el => ({ focused: el.hasAttribute('data-focused'), size: parseFloat(getComputedStyle(el.querySelector('.xterm-rows')).fontSize) })),
            prefUnchanged: localStorage.getItem('herdview.pref.s2.fontSize') === window.s4Pref,
            notRemounted: document.querySelector('[data-testid="s5-tab-pane"]:not([data-focused]) .xterm') === window.s4Pane,
            frame: window.s4Frame,
          }));
          results.focusChange = changed;
          // Moving the focus names another pane; it never resizes, remounts or re-fonts a terminal.
          const sizes = (list) => list.map(f => f.size).sort((a, b) => a - b).join();
          if (!changed.prefUnchanged || !changed.notRemounted || sizes(changed.frame) !== sizes(rest.font) || sizes(changed.fonts) !== sizes(rest.font)) failures.push(`${name}: focus changes a pane's font`);
        }
        if (height < 500) {
          await toggleComposer('Hide prompt bar');
          await p.until(() => !document.querySelector('.hv-terminal-composer'), 'landscape composer closed', 5000);
          const closed = await p.eval(audit);
          await writeFile(`${OUT}/${name}-closed.png`, await p.screenshot());
          await toggleComposer('Prompt bar');
          await p.until(() => !!document.querySelector('.hv-terminal-composer'), 'landscape composer reopened', 5000);
          results[`${name}-closed`] = closed;
          // Short frames keep ≥ 45% of the frame for the closed terminal (the 03/12 chrome keeps a 36 px band
          // in short wide frames, where the slot used to be), and the composer, when open, still leaves a
          // usable terminal. With a fine pointer there is no key row; with a coarse one it is the 18 px touch
          // row (keys ≥ 40 wide, no scrollbar, Enter reachable) — the 12/01 composer/keybar geometry is gone.
          if (!(closed.terminalPct >= 45)) failures.push(`${name}: closed terminal ${closed.terminalPct}%`);
          if (!(rest.terminalPct >= 10)) failures.push(`${name}: terminal ${rest.terminalPct}% under the open composer`);
          if (!(rest.composer > 0)) failures.push(`${name}: the composer has no height`);
          const point = async (selector) => p.eval((sel) => {
            const el = document.querySelector(sel), r = el?.getBoundingClientRect();
            return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }, selector);
          // An overlay a thumb opens closes on Escape and hands the focus back to its trigger: the reading-tools
          // popover — in the phone's header slot, or in the band on wider frames (the 03/12 chrome replaced the
          // composer's and the key row's <details> overlays).
          const readingTrigger = await p.eval(() => {
            const selectors = ['#hv-landscape-pane-actions button[aria-label="Reading tools"]', '.hv-pane-header button[aria-label="Reading tools"]', '.hv-pane-toolbar button[aria-label="Reading tools"]'];
            return selectors.find(sel => [...document.querySelectorAll(sel)].some(e => e.getClientRects().length > 0)) ?? null;
          });
          const readingTarget = readingTrigger && await point(readingTrigger);
          if (!readingTarget) failures.push(`${name}: no reading-tools trigger`);
          else {
            await p.clickAt(readingTarget);
            await p.until(() => !!document.querySelector('.hv-s2-popover:popover-open'), 'reading tools popover', 4000).catch(() => {});
            const opened = await p.eval(() => !!document.querySelector('.hv-s2-popover:popover-open'));
            await p.key('\uE00C');
            await p.until(() => !document.querySelector('.hv-s2-popover:popover-open'), 'reading tools closed', 4000).catch(() => {});
            const restored = await p.eval((sel) => !document.querySelector('.hv-s2-popover:popover-open') && document.activeElement === document.querySelector(sel), readingTrigger);
            if (!opened || !restored) failures.push(`${name}: reading-tools overlay/Escape/focus ${JSON.stringify({ opened, restored })}`);
          }
          const sessionPoint = await point('#hv-landscape-session button');
          if (!sessionPoint) failures.push(`${name}: no header session trigger`);
          else {
            await p.clickAt(sessionPoint);
            await sleep(200);
            const opened = await p.eval(() => !!document.querySelector('.hv-s7-sheet dialog[open], dialog.hv-s7-sheet[open], .hv-s7-sheet[open]'));
            await p.key('\uE00C');
            const restored = await p.eval(() => document.activeElement === document.querySelector('#hv-landscape-session button'));
            if (!opened || !restored) failures.push(`${name}: session/Escape/focus`);
          }
          // The header slot's pane ⋯ is the phone's (≤ 560 px); wider frames keep the pane header's one ⋯ (03/12).
          const paneButton = width > 560 ? null : await p.eval(() => {
            const el = document.querySelector('#hv-landscape-pane-actions button[data-testid="pane-tools"]');
            const r = el?.getBoundingClientRect();
            return r && r.width && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          });
          if (width > 560) {
            // 03/12: at 844×390 this fixture's mirror uses a separate toolbar: Find in pane
            // lives there, while its header exposes Terminal actions rather than Pane tools.
            const tools = await p.eval(() => [...document.querySelectorAll('.hv-pane-header button, .hv-pane-toolbar button')].filter((e) => e.getClientRects().length).map((e) => e.getAttribute('aria-label') ?? e.textContent.trim()));
            if (!(tools.includes('Find in pane') && (tools.includes('Pane tools') || tools.includes('Terminal actions')))) failures.push(`${name}: pane header/toolbar tools ${JSON.stringify(tools)}`);
          } else if (!paneButton) failures.push(`${name}: no header pane actions`);
          else {
            await p.clickAt(paneButton);
            await sleep(150);
            const open = await p.eval(() => !!document.querySelector('.hv-shell-menu [role="menuitem"]'));
            if (!open) failures.push(`${name}: header pane actions did not open`);
            await p.key('\uE00C');
          }
        }
        const menuButton = await p.eval(() => {
          const el = document.querySelector('[aria-label="Herdview menu"]');
          const r = el?.getBoundingClientRect();
          return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        if (menuButton) { await p.clickAt(menuButton); await sleep(250); }
        if (!await p.eval(() => [...document.querySelectorAll('[role="menuitem"]')].some(el => el.getClientRects().length > 0))) failures.push(`${name}: header menu did not open`);
        const menu = await p.eval(audit);
        await p.key('\uE00C');
        // Settings' door: the header button on wide frames, the HostMenu card's item on phone frames (§14 A2).
        const phone = width <= 560;
        const settingsButton = phone ? null : await p.eval((selector) => {
          const el = document.querySelector(selector);
          const r = el?.getBoundingClientRect();
          return r && r.width && r.height ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
        }, SETTINGS_DOOR.button);
        let sheet = null;
        if (phone || settingsButton) {
          if (phone) await openSettings(p, { compact: true });
          else await p.clickAt(settingsButton);
          await sleep(250);
          const opened = await p.eval(() => !!document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'));
          if (opened) {
            await sleep(900);
            sheet = await p.eval(auditSheet);
            await p.key('\uE00C');
            await p.until(() => !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'), 'settings closed', 5000);
          }
          else failures.push(`${name}: settings dialog did not open`);
        } else failures.push(`${name}: no settings trigger`);
        const extras = {};
        for (const label of ['Setup guide', 'Tips']) {
          if (!menuButton) continue;
          await p.clickAt(menuButton);
          await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some(e => e.getClientRects().length), 'header menu reopened', 5000);
          const item = await p.eval((label) => {
            const el = [...document.querySelectorAll('[role="menuitem"]')].find(e => e.getClientRects().length && e.textContent.trim().startsWith(label));
            el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            const r = el?.getBoundingClientRect(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }, label);
          if (!item) { failures.push(`${name}: no ${label} menu item`); continue; }
          await p.clickAt(item);
          await p.until(() => !!document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'), `${label} opened`, 5000);
          await sleep(900);
          extras[label] = await p.eval(auditSheet);
          await p.key('\uE00C');
          await p.until(() => !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'), `${label} closed`, 5000);
        }
        const scrolled = pointer === 'coarse' ? await p.eval(auditScrollableRest) : null;
        if (pointer === 'fine' && width === 844) {
          try {
            const at = async (selector, text) => p.eval((sel, text) => {
              const el = [...document.querySelectorAll(sel)].find(e => e.getClientRects().length && (!text || e.textContent.includes(text)));
              const r = el?.getBoundingClientRect(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            }, selector, text);
            await p.clickAt(await at('[aria-label="Open command palette"]'));
            await p.until(() => !!document.querySelector('dialog[open] input'), 'compare palette');
            for (const c of 'side by side') await p.key(c);
            await p.until(() => [...document.querySelectorAll('[role="option"]')].some(e => e.textContent.includes('Side by side')), 'compare action');
            await p.clickAt(await at('[role="option"]', 'Side by side'));
            await p.until(() => [...document.querySelectorAll('dialog[open] [role="option"]')].some(e => e.textContent.includes('pane 2')), 'compare pane chooser');
            await p.clickAt(await at('dialog[open] [role="option"]', 'pane 2'));
            await p.until(() => !!document.querySelector('[aria-label="Close split view"]'), 'side by side open');
            // Phone: one pane ⋯ in the header slot; wider frames: the pane header's one ⋯ (at least one per pane).
            const count = await p.eval((phone) => phone
              ? document.querySelectorAll('#hv-landscape-pane-actions button[data-testid="pane-tools"]').length
              : document.querySelectorAll('.hv-pane-header button[data-testid="pane-tools"]').length, width <= 560);
            if (width <= 560 ? count !== 1 : count < 1) failures.push(`${name}: compare has ${count} pane actions`);
            results.compare = { paneActions: count };
          } catch (e) { failures.push(`${name}: compare flow ${e.message}`); }
        }
        results[name] = { rest, menu, sheet, extras, scrolled };
        if (pointer === 'coarse') {
          const counts = [rest.missed.length, menu.missed.length, sheet?.missed.length ?? 0, extras['Setup guide']?.missed.length ?? 0, extras.Tips?.missed.length ?? 0, scrolled?.missed.length ?? 0];
          // §10 under a coarse pointer: a phone must be clean outside its approved bands. Wider frames still carry
          // the frozen terminal frame's 24 px band buttons, the Explorer's 28 px machine rows, the composer's
          // 24 px buttons and the Settings sheet's 28–32 px rows and segmented options — blueprint §14 B-list.
          // Those are counted against the recorded backlog so a regression fails and a fix shows.
          const backlog = KNOWN_COARSE[`${width}x${height}`] ?? 0;
          if (counts.some((n) => n > 0) && (width <= 560 || counts.reduce((a, b) => a + b, 0) > backlog)) failures.push(`${name}: ${rest.missed.length} rest / ${menu.missed.length} menu / ${sheet?.missed.length ?? 'unmeasured'} settings / ${extras['Setup guide']?.missed.length ?? 'unmeasured'} guide / ${extras.Tips?.missed.length ?? 'unmeasured'} tips / ${scrolled?.missed.length ?? 'unmeasured'} scrolled missed (backlog ${backlog})`);
          const budget = { rest: rest.budgetLimited, menu: menu.budgetLimited };
          results[`${name}-budget`] = budget;
          if ((width === 360 || width === 390) && rest.smallText.length) failures.push(`${name}: ${rest.smallText.length} small text nodes`);
          const smallUi = rest.smallText.filter((item) => item.ui);
          if (smallUi.length) failures.push(`${name}: ${smallUi.length} UI text nodes under 11 px ${JSON.stringify(smallUi.slice(0, 5))}`);
          if (height >= 500 && !(rest.terminalPct >= 60)) failures.push(`${name}: terminal ${rest.terminalPct}%`);
        }
        if (pointer === 'fine' && width === 1024 && rest.font.length >= 2) {
          if (rest.font.some(f => f.size < 7) || rest.gridFits.some(g => g && (g.x > 1 || g.y > 1))) failures.push(`${name}: the pane's grid does not fit`);
        }
        console.log(name, JSON.stringify({ font: rest.font, gridFits: rest.gridFits, terminalPct: rest.terminalPct, misses: rest.missed.length, budget: rest.budgetLimited.length, menuMisses: menu.missed.length, menuBudget: menu.budgetLimited.length, sheetMisses: sheet?.missed.length ?? null, smallText: rest.smallText.length }));
      } finally { await p.close(); }
    }
    await browser.close(); browser = undefined;
  }
  await writeFile(`${OUT}/measurements.json`, JSON.stringify(results, null, 2));
  if (failures.length) throw new Error(`S4 acceptance failed:\n${failures.join('\n')}`);
} finally { await browser?.close(); bridge.close(); }
