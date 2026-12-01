// UX round-2 evidence: screenshots + DOM measurements of the current build (operator variant = what the owner sees).
// Usage: HV_ROOT=<herdview> node shots.mjs <operator-dist> [wide]
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const HV = process.env.HV_ROOT ?? "/home/bom/source/herdgate/herdview";
const { HerdviewCore } = await import(`file://${HV}/adapter/core.ts`);
const { createBridge } = await import(`file://${HV}/server/bridge.ts`);
const { FakeBackend } = await import(`file://${HV}/test/helpers.ts`);
const { firefox } = await import(`file://${HV}/test/ui/firefox.mjs`);
const dist = resolve(process.argv[2]);
const WIDE = process.argv[3] === "wide";
const OUT = `/tmp/hv-ux-r2/shots${WIDE ? "-wide" : ""}`;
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
/* the wide variant: one tab of 2 panes × 120 cols × 60 rows, the shape of a real Herdr TUI on a big monitor */
if (WIDE) {
  SNAPSHOT.layouts = [{ workspace_id: "wR", tab_id: "wR:t1", area: { x: 0, y: 0, width: 240, height: 60 },
    panes: [{ pane_id: "wR:p1", focused: true, rect: { x: 0, y: 0, width: 120, height: 60 } }, { pane_id: "wR:p2", focused: false, rect: { x: 120, y: 0, width: 120, height: 60 } }] }];
  for (const p of PANES) p.scroll = { ...p.scroll, viewport_rows: 60 };
  const wide = () => Array.from({ length: 60 }, (_, i) => (BLOCK[i % BLOCK.length] + " ".repeat(120)).slice(0, 118)).join("\r\n");
  for (const p of PANES) SCREENS[p.pane_id] = p.agent_status === "blocked" ? SCREENS[p.pane_id] : wide();
}
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor: `${HV}/vendor`, scope: "act", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const url = `http://127.0.0.1:${bridge.server.address().port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  browser = await firefox();
  const xtermReady = (p) => p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("npm test"), "xterm drew", 9000);
  const step = async (name, fn) => { try { await fn(); } catch (e) { console.log(`STEP FAIL ${name}: ${e.message.slice(0, 200)}`); M[`${name}:error`] = e.message.slice(0, 200); } };
  for (const [tag, size] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 740 }]]) {
    const p = await browser.page(url, size);
    await p.eval(() => { window.rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }; window.words = (s) => (s || "").trim().split(/\s+/).filter(Boolean).length; });
    const save = async (name) => { await writeFile(`${OUT}/${tag}-${name}.png`, await p.screenshot()); console.log(`shot ${tag}-${name}`); };
    const phone = tag === "mobile";
    await xtermReady(p); await sleep(600);
    await step(`${tag}:fonts`, async () => { M[`${tag}:xtermFont`] = await p.eval(() => [...document.querySelectorAll(".xterm")].map((x) => ({ ...rect(x), font: getComputedStyle(x.querySelector(".xterm-rows")).fontSize, cols: x.querySelector(".xterm-rows > div")?.children.length, screenW: rect(x.querySelector(".xterm-screen"))?.w }))); await save("w-01-rest"); });
    if (WIDE) { await p.close(); continue; }
    await step(`${tag}:tabwalk`, async () => {
      await p.eval(() => document.activeElement?.blur());
      const stops = [];
      for (let i = 0; i < (phone ? 30 : 40); i++) {
        await p.key("\uE004");
        const a = await p.eval(() => { const el = document.activeElement; if (!el || el === document.body) return null; const s = getComputedStyle(el); return { t: (el.innerText || el.getAttribute("aria-label") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 28), fv: el.matches(":focus-visible"), outline: s.outlineStyle + " " + s.outlineWidth, shadow: s.boxShadow !== "none", h: Math.round(el.getBoundingClientRect().height) }; });
        if (a) stops.push(a);
      }
      M[`${tag}:tabwalk`] = { stops: stops.length, noRingKb: stops.filter((s) => s.fv && s.outline === "none 0px" && !s.shadow).map((s) => s.t), under44: stops.filter((s) => s.h < 44).length, order: stops.map((s) => s.t) };
    });
    await step(`${tag}:esc`, async () => {
      const out = {};
      for (const [name, open, sel] of [
        ["settings", () => document.querySelector('[data-testid="s8-settings-open"]')?.focus() || document.querySelector('[data-testid="s8-settings-open"]')?.click(), '[data-testid="s8-settings-layer"]'],
        ["palette", () => document.querySelector('[aria-label="Open command palette"]')?.click(), 'dialog[open]'],
        ["sheet", () => document.querySelector('.hv-s7-collapsed, [data-testid="s7-dock"] button[aria-expanded]')?.click(), '[data-testid="s7-sheet"]'],
      ]) {
        await p.eval(open); await sleep(600);
        out[name] = { focused: await p.eval(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.innerText || document.activeElement?.tagName).trim().slice(0, 30)), open: await p.eval((s) => !!document.querySelector(s), sel) };
        await p.key("\uE00C"); await sleep(400);
        out[name].closedByEsc = !(await p.eval((s) => !!document.querySelector(s), sel));
        out[name].focusAfter = await p.eval(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.innerText || document.activeElement?.tagName).trim().slice(0, 30));
      }
      M[`${tag}:esc`] = out;
    });
    await step(`${tag}:promptbar`, async () => { M[`${tag}:promptbar`] = await p.eval(() => { const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === "Prompt bar"); const pane = el?.closest('[data-testid="s5-tab-pane"], .hv-tab-layout, main'); return { label: rect(el), parent: rect(el?.parentElement), pane: rect(pane), parentText: el?.parentElement?.innerText?.slice(0, 40), siblings: [...(el?.parentElement?.children ?? [])].map((c) => ({ tag: c.tagName, ...rect(c) })) }; }); });
    if (!phone) {
      await step("desktop:views", async () => {
        for (const v of ["Agents", "Machines"]) {
          await p.eval((v) => { const r = [...document.querySelectorAll('[aria-label="Primary view"] [role="radio"], [aria-label="Primary view"] button')].find((b) => b.textContent.trim() === v); r?.click(); }, v);
          await sleep(700);
          M[`desktop:view:${v}`] = await p.eval(() => { const m = document.querySelector("main"); return { words: words(m?.innerText), rows: [...m.querySelectorAll("tbody tr, li, article")].filter((r) => r.getBoundingClientRect().height > 0).map((r) => ({ t: r.innerText.trim().replace(/\s+/g, " ").slice(0, 44), ...rect(r) })).slice(0, 16), text: m?.innerText.slice(0, 500) }; });
          await save(`v-${v.toLowerCase()}`);
        }
        await p.eval(() => [...document.querySelectorAll('[aria-label="Primary view"] [role="radio"], [aria-label="Primary view"] button')].find((b) => b.textContent.trim() === "Workbench")?.click()); await sleep(500);
      });
    } else {
      await step("mobile:scroll", async () => {
        M["mobile:scroll"] = await p.eval(() => { const s = document.querySelector(".hv-term-scroll") ?? document.querySelector(".xterm-viewport"); const rows = document.querySelector(".xterm-rows"); const last = rows?.lastElementChild; const lr = last?.getBoundingClientRect(); const sr = s?.getBoundingClientRect(); return { cls: s?.className, scrollTop: s?.scrollTop, scrollHeight: s?.scrollHeight, clientHeight: s?.clientHeight, box: rect(s), lastRow: rect(last), lastRowVisible: lr && sr ? lr.bottom <= sr.bottom + 1 && lr.top >= sr.top : null }; });
        await sleep(2500);
        M["mobile:scrollLater"] = await p.eval(() => { const s = document.querySelector(".hv-term-scroll") ?? document.querySelector(".xterm-viewport"); return { scrollTop: s?.scrollTop }; });
      });
      await step("mobile:keybars", async () => { M["mobile:keybars"] = await p.eval(() => { const keys = [...document.querySelectorAll(".hv-key")]; const groups = new Map(); for (const k of keys) { const c = k.parentElement; const g = groups.get(c) ?? { count: 0, rect: rect(c), chain: [] }; g.count++; let n = c; for (let i = 0; i < 6 && n; i++) { g.chain.push((n.tagName.toLowerCase() + (n.getAttribute("data-testid") ? "#" + n.getAttribute("data-testid") : "") + "." + (n.className?.toString?.() || "").split(" ").slice(0, 2).join(".")).slice(0, 60)); n = n.parentElement; } groups.set(c, g); } return [...groups.values()]; }); });
      await step("mobile:whiteline", async () => { M["mobile:whiteline"] = await p.eval(() => { const out = []; for (const el of document.querySelectorAll("body *")) { const r = el.getBoundingClientRect(); if (r.width > 80 && r.height <= 3 && r.top > 590 && r.top < 650) { const s = getComputedStyle(el); out.push({ tag: el.tagName, cls: (el.className?.toString?.() || "").slice(0, 50), ...rect(el), bg: s.backgroundColor, border: s.borderBottom + " | " + s.borderTop, z: s.zIndex }); } } return out.slice(0, 12); }); });
      await step("mobile:menuz", async () => { await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click()); await sleep(500); M["mobile:menuz"] = await p.eval(() => { const item = [...document.querySelectorAll('[role="menuitem"]')].find((m) => m.textContent.includes("Refresh")); const r = item.getBoundingClientRect(); const stack = document.elementsFromPoint(r.x + 40, r.y + r.height / 2).slice(0, 6).map((e) => (e.tagName.toLowerCase() + "." + (e.className?.toString?.() || "").split(" ")[0]).slice(0, 50)); const menu = item.closest('[role="menu"]'); const ms = getComputedStyle(menu); return { stack, menuBg: ms.backgroundColor, menuZ: ms.zIndex, menuPos: ms.position, menuRect: rect(menu), chain: (() => { const c = []; let n = menu; for (let i = 0; i < 8 && n && n !== document.body; i++) { const s = getComputedStyle(n); c.push({ tag: n.tagName.toLowerCase(), cls: (n.className?.toString?.() || "").split(" ").slice(0, 2).join("."), z: s.zIndex, pos: s.position, tf: s.transform, f: s.filter, op: s.opacity, bs: s.backdropFilter }); n = n.parentElement; } return c; })() }; }); await p.key("\uE00C"); await sleep(300); });
      await step("mobile:explorer", async () => { await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click()); await sleep(400); await p.textClick("Open workspace explorer…", '[role="menuitem"]'); await sleep(700); await save("v-explorer"); M["mobile:explorer"] = await p.eval(() => { const d = document.querySelector('dialog[open]'); const surf = document.querySelector(".hv-explorer-surface"); return { dialog: rect(d), surface: rect(surf), rows: [...(surf ?? d)?.querySelectorAll('[role="treeitem"]') ?? []].slice(0, 14).map((r) => ({ lvl: r.getAttribute("aria-level"), t: (r.innerText || "").replace(/\s+/g, " ").trim().slice(0, 26), ...rect(r) })), buttons: [...(surf ?? d)?.querySelectorAll("button") ?? []].map((b) => ({ t: (b.getAttribute("aria-label") || b.innerText).trim().slice(0, 24), ...rect(b) })).slice(0, 14), head: (surf ?? d)?.innerText.split("\n").slice(0, 10) }; }); await p.key("\uE00C"); await sleep(300); });
      await step("mobile:views", async () => { await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click()); await sleep(400); await p.textClick("Agents", '[role="menuitem"]'); await sleep(700); M["mobile:view:Agents"] = await p.eval(() => { const m = document.querySelector("main"); return { words: words(m?.innerText), rows: [...m.querySelectorAll("tbody tr, li, article")].filter((r) => r.getBoundingClientRect().height > 0).map((r) => ({ t: r.innerText.trim().replace(/\s+/g, " ").slice(0, 44), ...rect(r) })).slice(0, 16), text: m?.innerText.slice(0, 400) }; }); await save("v-agents"); await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click()); await sleep(400); await p.textClick("Machines", '[role="menuitem"]').catch(() => {}); await sleep(700); M["mobile:view:Machines"] = await p.eval(() => { const m = document.querySelector("main"); return { words: words(m?.innerText), text: m?.innerText.slice(0, 300) }; }); await save("v-machines"); });
      await step("mobile:statuschip", async () => { M["mobile:statuschip"] = await p.eval(() => { const c = document.querySelector('[data-testid="s5-statusbar"]'); const b = c?.querySelector("button, [role=button]") ?? c; const r = b.getBoundingClientRect(); return { tag: b.tagName, label: b.getAttribute("aria-label"), ...rect(b) }; }); const at = await p.eval(() => { const c = document.querySelector('[data-testid="s5-statusbar"]'); const b = c?.querySelector("button, [role=button]") ?? c; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await p.clickAt(at); await sleep(500); await save("v-statuschip"); M["mobile:statuschipAfter"] = await p.eval(() => ({ bar: rect(document.querySelector('[data-testid="s5-statusbar"]')), text: document.querySelector('[data-testid="s5-statusbar"]')?.innerText, expanded: document.querySelector('[data-testid="s5-statusbar"]')?.className })); });
      await step("mobile:slash", async () => { await p.eval(() => [...document.querySelectorAll('[role="tab"]')].find((b) => b.innerText.includes("pi"))?.click()); await sleep(600); await p.eval(() => document.querySelector('.hv-s7-collapsed, [data-testid="s7-dock"] button[aria-expanded]')?.click()); await sleep(600); const t = await p.eval(() => { const el = document.querySelector('textarea[aria-label="Prompt or command"]'); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; }); if (!t) throw new Error("no prompt textarea"); await p.clickAt(t); await p.key("/"); await sleep(700); M["mobile:slash"] = await p.eval(() => ({ templates: !!document.querySelector('[data-testid="s7b-templates"]'), items: [...document.querySelectorAll('[data-testid="s7b-templates"] [role="option"], [data-testid="s7b-templates"] li, [data-testid="s7b-templates"] button')].map((el) => ({ t: el.innerText.trim().replace(/\s+/g, " ").slice(0, 40), ...rect(el) })).slice(0, 10), text: document.querySelector('[data-testid="s7b-templates"]')?.innerText.slice(0, 300) })); await save("v-slash"); await p.key("\uE00C"); });
    }
    await p.close();
  }
  await writeFile(`/tmp/hv-ux-r2/measure2${WIDE ? "-wide" : ""}.json`, JSON.stringify(M, null, 2));
  console.log("DONE", Object.keys(M).length);
} finally { await browser?.close(); bridge.close(); }
