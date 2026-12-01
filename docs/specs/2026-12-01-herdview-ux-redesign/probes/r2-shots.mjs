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
const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
const words = (s) => (s || "").trim().split(/\s+/).filter(Boolean).length;
let browser;
try {
  browser = await firefox();
  const xtermReady = (p) => p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("npm test"), "xterm drew", 9000);
  for (const [tag, size] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 740 }]]) {
    const p = await browser.page(url, size);
    await p.eval(() => { window.rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }; window.words = (s) => (s || "").trim().split(/\s+/).filter(Boolean).length; });
    const save = async (name) => { await writeFile(`${OUT}/${tag}-${name}.png`, await p.screenshot()); console.log(`shot ${tag}-${name}`); };
    const step = async (name, fn) => { try { await fn(); } catch (e) { console.log(`STEP FAIL ${tag}-${name}: ${e.message.slice(0, 160)}`); M[`${tag}:${name}:error`] = e.message.slice(0, 200); } };
    await xtermReady(p); await sleep(800);
    const phone = tag === "mobile";
    await step("rest", async () => {
      M[`${tag}:header`] = await p.eval(() => rect(document.querySelector(".hv-workbench-header")));
      M[`${tag}:headerText`] = await p.eval(() => document.querySelector(".hv-workbench-header")?.innerText);
      M[`${tag}:tabstrip`] = await p.eval(() => rect(document.querySelector('[data-testid="s5-tabstrip"]')));
      M[`${tag}:toolbarBand`] = await p.eval(() => rect(document.querySelector('[data-testid="s5-tab-toolbar"]')));
      M[`${tag}:toolbarText`] = await p.eval(() => document.querySelector('[data-testid="s5-tab-toolbar"]')?.innerText);
      M[`${tag}:statusText`] = await p.eval(() => document.querySelector('[data-testid="s5-statusbar"]')?.innerText);
      M[`${tag}:statusChip`] = await p.eval(() => rect(document.querySelector('[data-testid="s5-statusbar"]')));
      M[`${tag}:composer`] = await p.eval(() => { const c = document.querySelector('[aria-label="Terminal input"]'); if (!c) return null; const box = rect(c.closest("form, section, div[class*='composer'], .hv-s3-composer") ?? c.parentElement); return { input: rect(c), box, boxClass: (c.closest("form, section, div[class*='composer'], .hv-s3-composer") ?? c.parentElement)?.className?.toString().slice(0, 80) }; });
      M[`${tag}:composerAnatomy`] = await p.eval(() => { const c = document.querySelector('[aria-label="Terminal input"]'); if (!c) return null; let top = c; for (let i = 0; i < 6 && top.parentElement && !top.parentElement.classList.contains("hv-term-body") && top.parentElement.tagName !== "MAIN"; i++) top = top.parentElement; return [...top.querySelectorAll("*")].filter((el) => el.children.length === 0 || el.tagName === "TEXTAREA" || el.tagName === "BUTTON").filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((el) => ({ tag: el.tagName.toLowerCase(), text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 28), ...rect(el) })); });
      M[`${tag}:keybar`] = await p.eval(() => [...document.querySelectorAll('button')].filter((b) => /^(Esc|Tab|Ctrl|Enter|←|↑|↓|→|PgUp|PgDn|Home|End)$/i.test(b.innerText.trim())).map((b) => ({ t: b.innerText.trim(), ...rect(b) })));
      M[`${tag}:xterms`] = await p.eval(() => [...document.querySelectorAll(".xterm")].map((x) => ({ ...rect(x), font: getComputedStyle(x.querySelector(".xterm-rows")).fontSize, rows: x.querySelectorAll(".xterm-rows > div").length, screen: rect(x.querySelector(".xterm-screen")) })));
      M[`${tag}:dock`] = await p.eval(() => rect(document.querySelector('[data-testid="s7-dock"]')));
      M[`${tag}:dockText`] = await p.eval(() => document.querySelector('[data-testid="s7-dock"]')?.innerText);
      M[`${tag}:smallText`] = await p.eval(() => { const m = {}; for (const el of document.querySelectorAll("body *")) { if (!el.getClientRects().length) continue; const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1); if (!own) continue; const s = Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10; (m[s] ??= []).push((el.innerText || "").trim().slice(0, 24)); } return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { n: v.length, sample: v.slice(0, 6) }])); });
      M[`${tag}:dots`] = await p.eval(() => [...document.querySelectorAll("body *")].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.includes("·"))).map((el) => el.innerText.trim().slice(0, 40)).filter(Boolean).slice(0, 20));
      M[`${tag}:middleDotCount`] = (M[`${tag}:dots`] || []).length;
      await save("01-rest");
    });
    if (!phone) {
      await step("explorer", async () => {
        M["desktop:tree"] = await p.eval(() => rect(document.querySelector('[data-testid="s5-tree"]')));
        M["desktop:rowH"] = await p.eval(() => [...document.querySelectorAll('[role="treeitem"]')].map((r) => ({ lvl: r.getAttribute("aria-level"), label: (r.getAttribute("aria-label") || r.innerText || "").trim().slice(0, 30), ...rect(r) })));
        M["desktop:rowFonts"] = await p.eval(() => { const s = new Set(); for (const r of document.querySelectorAll('[role="treeitem"]')) s.add(getComputedStyle(r).fontSize); return [...s]; });
        const hovered = await p.eval(() => { const row = [...document.querySelectorAll('[role="treeitem"]')].find((el) => (el.dataset.id || el.getAttribute("data-key") || "").includes("w2:p8") || (el.getAttribute("aria-label") || "").includes("pane 8")); if (!row) return null; const r = row.getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; });
        if (hovered) { await p.hover(hovered); await sleep(700); M["desktop:peek"] = await p.eval(() => rect(document.querySelector('[data-testid="s5-peek"]'))); await save("02-peek"); await p.hover({ x: 700, y: 500 }); await sleep(300); }
        await save("02-explorer");
      });
      await step("tabmenu", async () => {
        const at = await p.eval(() => { const t = document.querySelector('[role="tab"]'); const r = t.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
        await p.eval(() => document.querySelector("[role=\"tab\"]")?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 100, clientY: 60 })));
        await sleep(400); await save("03-tabmenu"); M["desktop:tabmenu"] = await p.eval(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menuitem"]')].map((m) => ({ t: m.innerText.trim().slice(0, 30), ...rect(m) })));
        await p.key("\uE00C"); await sleep(200);
      });
      await step("composerFocus", async () => {
        await p.textClick("", 'textarea[aria-label="Terminal input"]').catch(() => p.eval(() => document.querySelector('textarea[aria-label="Terminal input"]')?.focus()));
        await p.eval(() => document.querySelector('textarea[aria-label="Terminal input"]')?.focus());
        await p.key("h"); await p.key("i"); await sleep(300); await save("04-composer");
        M["desktop:composerFocused"] = await p.eval(() => rect(document.querySelector('textarea[aria-label="Terminal input"]')));
        await p.key("\uE00C");
      });
      await step("find", async () => { await p.eval(() => document.querySelector('[aria-label="Find in pane"]')?.click()); await sleep(400); await save("05-find"); await p.key("\uE00C"); await sleep(200); });
      await step("reading", async () => { await p.eval(() => document.querySelector('[aria-label="Reading tools"], button[aria-label*="Reading" i]')?.click()); await sleep(400); await save("06-reading"); await p.key("\uE00C"); });
    } else {
      await step("picker", async () => { await p.eval(() => document.querySelector('.hv-workbench-header button[aria-haspopup="dialog"]')?.click()); await sleep(500); await save("07-picker"); M["mobile:picker"] = await p.eval(() => { const d = document.querySelector('dialog[open], [role="dialog"]'); return d ? { ...rect(d), items: [...d.querySelectorAll("button, [role='option']")].map((b) => ({ t: (b.innerText || b.getAttribute("aria-label") || "").trim().slice(0, 30), ...rect(b) })).slice(0, 14) } : null; }); await p.key("\uE00C"); await sleep(300); });
      await step("menu", async () => { await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click()); await sleep(500); await save("08-menu"); M["mobile:menu"] = await p.eval(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menuitem"]')].map((m) => ({ t: m.innerText.trim().slice(0, 30), ...rect(m) }))); await p.key("\uE00C"); await sleep(300); });
      await step("explorer", async () => { await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click()); await sleep(400); await p.textClick("Open workspace explorer…"); await sleep(600); await save("09-explorer"); M["mobile:explorer"] = await p.eval(() => { const d = document.querySelector('dialog[open], [role="dialog"]'); return d ? { ...rect(d), rows: [...d.querySelectorAll('[role="treeitem"]')].slice(0, 12).map((r) => ({ t: (r.getAttribute("aria-label") || r.innerText || "").trim().slice(0, 26), ...rect(r) })), header: d.innerText.split("\n").slice(0, 8) } : null; }); await p.key("\uE00C"); await sleep(400); });
      await step("composer", async () => { const t = await p.eval(() => { const el = document.querySelector('textarea[aria-label="Terminal input"]'); const r = el.getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2 }; }); await p.clickAt(t); await p.key("h"); await p.key("i"); await sleep(400); await save("10-composer-focused"); M["mobile:composerFocused"] = await p.eval(() => ({ input: rect(document.querySelector('textarea[aria-label="Terminal input"]')), anatomy: [...document.querySelectorAll('.hv-term-body *')].filter((el) => el.tagName === "TEXTAREA" || el.tagName === "BUTTON").map((el) => ({ tag: el.tagName.toLowerCase(), t: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 24), ...rect(el) })) })); await p.key("\uE00C"); await p.eval(() => { const el = document.querySelector('textarea[aria-label="Terminal input"]'); el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); el.blur(); }); await sleep(300); });
      await step("keybarFocus", async () => { await p.eval(() => document.querySelector('textarea[aria-label="Terminal input"]')?.focus()); for (let i = 0; i < 25; i++) { await p.key("\uE004"); const a = await p.eval(() => { const el = document.activeElement; const s = getComputedStyle(el); return { t: (el.innerText || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 20), outline: s.outlineStyle + " " + s.outlineWidth + " " + s.outlineColor, shadow: s.boxShadow, fv: el.matches(":focus-visible") }; }); if (/^(Esc|Tab|Ctrl|Enter|←|↑|↓|→|PgUp|PgDn|Home|End)$/.test(a.t)) { M["mobile:keybarFocus"] = a; break; } } await p.eval(() => document.activeElement?.blur()); });
      await step("statuschip", async () => { await p.eval(() => document.querySelector('[data-testid="s5-statusbar"] button, [data-testid="s5-statusbar"]')?.click()); await sleep(400); await save("11-statuschip"); M["mobile:statusAfterTap"] = await p.eval(() => document.querySelector('[data-testid="s5-statusbar"]')?.innerText); await p.key("\uE00C"); });
    }
    /* the blocked pane: chat sheet + slash menu */
    await step("chat", async () => {
      await p.eval(() => [...document.querySelectorAll('[role="tab"]')].find((b) => b.innerText.trim().startsWith("2") || b.innerText.includes("pi"))?.click());
      await sleep(700);
      M[`${tag}:dockBlocked`] = await p.eval(() => document.querySelector('[data-testid="s7-dock"]')?.innerText);
      await p.eval(() => document.querySelector('.hv-s7-collapsed, [data-testid="s7-dock"] button[aria-expanded]')?.click());
      await sleep(600); await save("12-chat-sheet");
      M[`${tag}:sheet`] = await p.eval(() => { const s = document.querySelector('[data-testid="s7-sheet"]'); return s ? { ...rect(s), words: s.innerText.trim().split(/\s+/).length, rows: [...s.querySelectorAll("button, .hv-s7-chip, h2, h3, summary")].map((b) => ({ t: (b.innerText || "").trim().slice(0, 24), ...rect(b) })).slice(0, 30), text: s.innerText.slice(0, 500) } : null; });
      await p.key("\uE00C"); await sleep(400);
    });
    await step("slash", async () => {
      const t = await p.eval(() => { const el = document.querySelector('textarea[aria-label="Terminal input"], textarea[aria-label="Prompt or command"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; });
      if (!t) throw new Error("no composer");
      await p.clickAt(t); await p.key("/"); await sleep(600);
      M[`${tag}:slashMenu`] = await p.eval(() => ({ items: [...document.querySelectorAll('[role="option"], [role="menuitem"], [cmdk-item]')].filter((el) => el.getClientRects().length).map((el) => ({ t: el.innerText.trim().slice(0, 30), ...rect(el) })).slice(0, 12), active: document.activeElement?.tagName }));
      await save("13-slash");
      await p.eval(() => { const el = document.querySelector('textarea[aria-label="Terminal input"], textarea[aria-label="Prompt or command"]'); el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); el.blur(); }); await p.key("\uE00C"); await sleep(300);
    });
    await step("palette", async () => { await p.eval(() => document.querySelector('[aria-label="Open command palette"]')?.click() || window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true }))); await sleep(600); await save("14-palette"); M[`${tag}:palette`] = await p.eval(() => { const d = document.querySelector('dialog[open], [role="dialog"]'); return d ? { ...rect(d), words: d.innerText.trim().split(/\s+/).length, rows: d.querySelectorAll('[role="option"], [cmdk-item], li').length, head: d.innerText.split("\n").slice(0, 14) } : null; }); await p.key("\uE00C"); await sleep(300); });
    await step("settings", async () => { await p.eval(() => document.querySelector('[data-testid="s8-settings-open"]')?.click()); await sleep(600); await save("15-settings"); M[`${tag}:settings`] = await p.eval(() => { const l = document.querySelector('[data-testid="s8-settings-layer"]'); const d = document.querySelector('dialog[open]'); return { layer: rect(l), dialog: rect(d), words: words(l?.innerText), sections: l?.querySelectorAll('[data-section]').length, head: l?.innerText.split("\n").slice(0, 16) }; }); await p.eval(() => document.querySelector('[data-section]')?.click()); await sleep(400); await save("15b-settings-section"); await p.key("\uE00C"); await sleep(300); });
    await step("agents", async () => { await p.eval(() => document.querySelector('[aria-label="Agents"]')?.click()); await sleep(600); await save("16-agents"); M[`${tag}:agents`] = await p.eval(() => { const m = document.querySelector("main"); return { words: words(m?.innerText), rows: [...m.querySelectorAll("tbody tr, li, article")].map((r) => ({ t: r.innerText.trim().slice(0, 40), ...rect(r) })).slice(0, 14), text: m?.innerText.slice(0, 400) }; }); });
    await step("machines", async () => { await p.eval(() => document.querySelector('[aria-label="Machines"]')?.click()); await sleep(600); await save("17-machines"); M[`${tag}:machines`] = await p.eval(() => { const m = document.querySelector("main"); return { words: words(m?.innerText), rows: [...m.querySelectorAll("tbody tr, li, article")].map((r) => ({ t: r.innerText.trim().slice(0, 40), ...rect(r) })).slice(0, 14), text: m?.innerText.slice(0, 300) }; }); await p.eval(() => document.querySelector('[aria-label="Workbench"], [aria-label="Primary view"]')?.click()); await sleep(500); });
    await step("newterminal", async () => { await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click()); await sleep(400); await p.textClick("New terminal or workspace…"); await sleep(600); await save("18-newterminal"); M[`${tag}:newTerminal`] = await p.eval(() => { const d = document.querySelector('dialog[open]'); return d ? { ...rect(d), words: words(d.innerText), fields: [...d.querySelectorAll("select, input, textarea")].map((f) => ({ tag: f.tagName.toLowerCase(), ...rect(f) })), head: d.innerText.split("\n").slice(0, 24) } : null; }); await p.key("\uE00C"); await sleep(300); });
    await p.close();
  }
  /* variants */
  for (const [name, prefs, size] of [["light-desktop", { "s8.theme": "light" }, { width: 1440, height: 900 }], ["vi-mobile", { "s8.lang": "vi" }, { width: 390, height: 740 }]]) {
    const p = await browser.page(url, size);
    try {
      await xtermReady(p);
      await p.eval((prefs) => { for (const [k, v] of Object.entries(prefs)) localStorage.setItem(`herdview.pref.${k}`, JSON.stringify(v)); }, prefs);
      await p.navigate(url); await xtermReady(p); await sleep(700);
      await writeFile(`${OUT}/${name}.png`, await p.screenshot()); console.log(`shot ${name}`);
      M[`${name}:headerText`] = await p.eval(() => document.querySelector(".hv-workbench-header")?.innerText);
    } catch (e) { console.log(`VARIANT FAIL ${name}: ${e.message.slice(0, 120)}`); }
    await p.close();
  }
  await writeFile(`/tmp/hv-ux-r2/measure${WIDE ? "-wide" : ""}.json`, JSON.stringify(M, null, 2));
  console.log("DONE", Object.keys(M).length, "keys");
} finally { await browser?.close(); bridge.close(); }
