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
const { firefox } = await import(`file://${HV}/test/ui/firefox.mjs`);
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
/* extra: wrap the tui backend to count write RPCs (flows measure "when did the send happen") */
const RPC_COUNT = {};
const tuiRpc0 = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => { RPC_COUNT[method] = (RPC_COUNT[method] ?? 0) + 1; return tuiRpc0(method, params, scope); };
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor: `${HV}/vendor`, scope: "act", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const url = `http://127.0.0.1:${bridge.server.address().port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cases = [[390, 740], [360, 640], [844, 390], [640, 360], [1024, 768], [1440, 900]];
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
  const budgetBand = (el) => innerHeight < 500 && el.closest('.hv-s5-tabstrip, .hv-keybar, .hv-composer-stack');
  const missed = misses.filter((m) => !budgetBand(m.el)).map(({ id, x, y, w, h, corners }) => ({ id, x, y, w, h, corners }));
  const budgetLimited = misses.filter((m) => budgetBand(m.el)).map((m) => ({
    id: m.id, x: m.x, y: m.y, w: m.w, h: m.h, corners: m.corners,
    band: m.el.closest('.hv-s5-tabstrip, .hv-keybar, .hv-composer-stack').className.split(' ')[0],
  }));
  const text = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    if (!n.textContent.trim() || !n.parentElement || !visible(n.parentElement)) continue;
    const size = parseFloat(getComputedStyle(n.parentElement).fontSize);
    if (size < 11) text.push({ text: n.textContent.trim().slice(0, 40), size });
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
    // Budget tier (S4-B): in short frames the band-approved controls stay band-limited here too.
    const budget = innerHeight < 500 && el.closest('.hv-s5-tabstrip, .hv-keybar, .hv-composer-stack');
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
            const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }, selector, label);
          await p.clickAt(await point('#hv-landscape-pane-actions [data-testid="pane-actions"]'));
          await p.clickAt(await point('[role="menuitem"]', 'Reading and input'));
          await p.until((label) => [...document.querySelectorAll('[role="menuitem"]')].some(e => e.getClientRects().length && e.textContent.trim().startsWith(label)), 'prompt menu item', 4000, name);
          await p.clickAt(await point('[role="menuitem"]', name));
        };
        if (height < 500 && !await p.eval(() => !!document.querySelector('.hv-terminal-composer'))) {
          await toggleComposer('Prompt bar');
          await p.until(() => !!document.querySelector('.hv-terminal-composer') && !!document.querySelector('.hv-keybar__row'), 'landscape composer opened', 5000);
          await sleep(900);
        }
        const rest = await p.eval(audit);
        assert.equal(rest.coarse, pointer === 'coarse', `${name}: actual pointer media`);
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
          if (!(closed.terminalPct >= 60)) failures.push(`${name}: closed terminal ${closed.terminalPct}%`);
          if (Math.abs((rest.composer ?? 0) - 32) > 1 || Math.abs((rest.keybar?.height ?? 0) - 36) > 1 || !rest.keybar?.enter || !rest.keybar?.overflow || rest.keybar?.scrollbar !== 'none') failures.push(`${name}: composer/keybar geometry ${JSON.stringify({ composer: rest.composer, keybar: rest.keybar })}`);
          const point = async (selector) => p.eval((sel) => {
            const el = document.querySelector(sel), r = el?.getBoundingClientRect();
            return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }, selector);
          for (const selector of ['.hv-composer-controls > summary', '.hv-keybar__overflow > summary']) {
            const target = await point(selector);
            if (!target) { failures.push(`${name}: missing ${selector}`); continue; }
            await p.clickAt(target);
            const opened = await p.eval((sel) => document.querySelector(sel)?.parentElement?.open === true, selector);
            await p.key('\uE00C');
            const restored = await p.eval((sel) => !document.querySelector(sel)?.parentElement?.open && document.activeElement === document.querySelector(sel), selector);
            if (!opened || !restored) failures.push(`${name}: overlay/Escape/focus ${selector}`);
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
          const paneButton = await p.eval(() => {
            const el = document.querySelector('#hv-landscape-pane-actions [data-testid="pane-actions"]');
            const r = el?.getBoundingClientRect();
            return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          });
          if (!paneButton) failures.push(`${name}: no header pane actions`);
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
        const settingsButton = await p.eval(() => {
          const el = document.querySelector('[data-testid="s8-settings-open"]');
          const r = el?.getBoundingClientRect();
          return r && r.width && r.height ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
        });
        let sheet = null;
        if (settingsButton) {
          await p.clickAt(settingsButton);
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
            const count = await p.eval(() => document.querySelectorAll('#hv-landscape-pane-actions [data-testid="pane-actions"]').length);
            if (count !== 1) failures.push(`${name}: compare has ${count} pane actions`);
            results.compare = { paneActions: count };
          } catch (e) { failures.push(`${name}: compare flow ${e.message}`); }
        }
        results[name] = { rest, menu, sheet, extras, scrolled };
        if (pointer === 'coarse') {
          if (rest.missed.length || menu.missed.length || sheet?.missed.length || scrolled?.missed.length || Object.values(extras).some(x => x.missed.length)) failures.push(`${name}: ${rest.missed.length} rest / ${menu.missed.length} menu / ${sheet?.missed.length ?? 'unmeasured'} settings / ${extras['Setup guide']?.missed.length ?? 'unmeasured'} guide / ${extras.Tips?.missed.length ?? 'unmeasured'} tips / ${scrolled?.missed.length ?? 'unmeasured'} scrolled missed`);
          const budget = { rest: rest.budgetLimited, menu: menu.budgetLimited };
          results[`${name}-budget`] = budget;
          if ((width === 360 || width === 390) && rest.smallText.length) failures.push(`${name}: ${rest.smallText.length} small text nodes`);
          if (height < 500 && !(rest.terminalPct >= 60)) failures.push(`${name}: terminal ${rest.terminalPct}%`);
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
