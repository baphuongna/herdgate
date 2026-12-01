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
/* extra: wrap the tui backend to count write RPCs (flows measure "when did the send happen") */
const RPC_COUNT = {};
const tuiRpc0 = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => { RPC_COUNT[method] = (RPC_COUNT[method] ?? 0) + 1; return tuiRpc0(method, params, scope); };
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor: `${HV}/vendor`, scope: "act", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const url = `http://127.0.0.1:${bridge.server.address().port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HELPERS = () => { window.rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }; window.words = (s) => (s || "").trim().split(/\s+/).filter(Boolean).length; window.center = (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }; window.tapText = (txt, sel = "button, [role=menuitem], [role=option], [role=tab], a") => { const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length && (e.innerText || "").trim().replace(/\s+/g, " ").startsWith(txt)); if (!el) throw new Error("no " + txt); el.click(); return true; }; };
let browser;
try {
  browser = await firefox();
  const step = async (name, fn) => { try { await fn(); } catch (e) { console.log(`STEP FAIL ${name}: ${e.message.slice(0, 220)}`); M[`${name}:error`] = e.message.slice(0, 220); } };
  const drew = (p) => p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("npm test"), "xterm drew", 9000);
  /* ---------- viewport matrix ---------- */
  for (const [name, size] of (process.env.FLOWS_ONLY === "1" ? [] : [["1920x1080", { width: 1920, height: 1080 }], ["1440x900", { width: 1440, height: 900 }], ["1024x768", { width: 1024, height: 768 }], ["768x1024", { width: 768, height: 1024 }], ["844x390", { width: 844, height: 390 }], ["390x740", { width: 390, height: 740 }], ["360x640", { width: 360, height: 640 }]])) {
    const p = await browser.page(url, size);
    await p.eval(HELPERS);
    await step(`vp:${name}`, async () => {
      await drew(p); await sleep(900);
      M[`vp:${name}`] = await p.eval(() => {
        const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
        const header = document.querySelector(".hv-workbench-header");
        const tabs = document.querySelector('[data-testid="s5-tabstrip"]');
        const band = document.querySelector('[data-testid="s5-tab-toolbar"]');
        const scroll = document.querySelector(".hv-term-scroll");
        const composer = [...document.querySelectorAll(".hv-terminal-composer")].find(vis);
        const dock = document.querySelector('[data-testid="s7-dock"]');
        const status = document.querySelector('[data-testid="s5-statusbar"]');
        const buttons = [...document.querySelectorAll("button, [role=tab], a[href], select, input:not([type=hidden])")].filter(vis);
        const small = buttons.filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44; });
        const xt = document.querySelector(".xterm");
        return {
          viewport: [innerWidth, innerHeight], docScrollX: document.documentElement.scrollWidth > innerWidth, docScrollY: document.documentElement.scrollHeight > innerHeight,
          header: rect(header), headerItems: header?.innerText.replace(/\s+/g, " ").trim().slice(0, 120), tabs: rect(tabs), band: rect(band), bandRows: band ? Math.round(band.getBoundingClientRect().height) : null,
          terminalVisible: scroll ? scroll.clientHeight : null, terminalPct: scroll ? Math.round(scroll.clientHeight / innerHeight * 100) : null, xtermFont: xt ? getComputedStyle(xt.querySelector(".xterm-rows")).fontSize : null,
          composer: rect(composer), dock: rect(dock), status: rect(status),
          targets: { visible: buttons.length, under44: small.length }, tabBarVisible: !!tabs && tabs.getBoundingClientRect().width > 0,
        };
      });
      await writeFile(`${OUT}/vp-${name}.png`, await p.screenshot());
    });
    await p.close();
  }
  /* ---------- flows ---------- */
  for (const [tag, size] of [["phone", { width: 390, height: 740 }], ["desktop", { width: 1440, height: 900 }]]) {
    const p = await browser.page(url, size);
    await p.eval(HELPERS);
    const phone = tag === "phone";
    const tap = async (label) => { await p.eval((l) => window.tapText(l), label); await sleep(450); };
    const tapSel = async (sel) => { const at = await p.eval((s) => { const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length); return el ? window.center(el) : null; }, sel); if (!at) throw new Error("no " + sel); await p.clickAt(at); await sleep(450); };
    await drew(p); await sleep(700);
    await step(`${tag}:F1-reply`, async () => {
      const t0 = Date.now(); const taps = []; const before = { ...RPC_COUNT };
      if (phone) { await tapSel('.hv-workbench-header button[aria-haspopup="dialog"]'); taps.push("picker"); M[`${tag}:F1:pickerOpened`] = await p.eval(() => !!document.querySelector('dialog[open], [role=dialog]'));
        await tap("pi-worker"); taps.push("pi-worker"); }
      else { await p.eval(() => { const row = [...document.querySelectorAll('[role="treeitem"]')].find((r) => (r.getAttribute("aria-label") || r.innerText).includes("pi-worker")); row?.click(); }); await sleep(500); taps.push("explorer row pi-worker"); }
      await sleep(400);
      M[`${tag}:F1:afterSelect`] = await p.eval(() => ({ banner: !!document.querySelector('.hv-s2-banner, [aria-label*="Reply" i], button[aria-label^="Reply"]'), dock: document.querySelector('[data-testid="s7-dock"]')?.innerText.replace(/\s+/g, " ").slice(0, 80), tabs: document.querySelector('[data-testid="s5-tabstrip"]')?.innerText.replace(/\s+/g, " ") }));
      const replyBtn = await p.eval(() => { const b = [...document.querySelectorAll("button")].find((e) => e.getClientRects().length && /^Reply/.test((e.innerText || e.getAttribute("aria-label") || "").trim())); return b ? window.center(b) : null; });
      if (replyBtn) { await p.clickAt(replyBtn); await sleep(600); taps.push("Reply…"); }
      else { const row = await p.eval(() => { const b = document.querySelector('.hv-s7-collapsed, [data-testid="s7-dock"] button[aria-expanded]'); return b && b.getClientRects().length ? window.center(b) : null; }); if (row) { await p.clickAt(row); await sleep(600); taps.push("dock row"); } }
      M[`${tag}:F1:sheet`] = await p.eval(() => { const s = document.querySelector('[data-testid="s7-sheet"]'); return s ? rect(s) : null; });
      await tap("yes"); taps.push("chip yes");
      M[`${tag}:F1:afterChip`] = await p.eval(() => ({ composer: [...document.querySelectorAll("textarea")].map((t) => ({ label: t.getAttribute("aria-label"), value: t.value.slice(0, 40) })), dock: document.querySelector('[data-testid="s7-dock"]')?.innerText.replace(/\s+/g, " ").slice(0, 80) }));
      const send = await p.eval(() => { const b = [...document.querySelectorAll("button")].find((e) => e.getClientRects().length && /^(Send|Gửi)/.test((e.innerText || e.getAttribute("aria-label") || "").trim())); return b ? window.center(b) : null; });
      if (send) { await p.clickAt(send); await sleep(700); taps.push("Send"); }
      const after = { ...RPC_COUNT }; const writes = Object.fromEntries(Object.entries(after).filter(([k, v]) => v !== before[k] && /send|input|write|put/.test(k)));
      M[`${tag}:F1`] = { taps: taps.length, steps: taps, ms: Date.now() - t0, writes };
      await p.key("\uE00C"); await sleep(300);
    });
    await step(`${tag}:F2-switch`, async () => { const t0 = Date.now(); if (phone) { await tapSel('.hv-workbench-header button[aria-haspopup="dialog"]'); await tap("pane 2"); } else { await p.eval(() => [...document.querySelectorAll('[role="treeitem"]')].find((r) => (r.getAttribute("aria-label") || r.innerText).includes("pane 2"))?.click()); } await sleep(600); M[`${tag}:F2`] = { taps: phone ? 2 : 1, ms: Date.now() - t0, now: await p.eval(() => document.querySelector(".hv-workbench-header")?.innerText.replace(/\s+/g, " ").slice(0, 60)) }; });
    await step(`${tag}:F8-find`, async () => { const t0 = Date.now(); const taps = []; const btn = await p.eval(() => { const b = document.querySelector('[aria-label="Find in pane"]'); return b && b.getClientRects().length ? window.center(b) : null; }); if (!btn) throw new Error("no find button"); if (phone) await p.clickAt(btn); else await p.click(btn); await sleep(400); taps.push("find icon"); await p.key("t"); await p.key("e"); await p.key("s"); await p.key("t"); await sleep(400); taps.push("type test"); M[`${tag}:F8`] = { taps: taps.length + 1, ms: Date.now() - t0, bar: await p.eval(() => { const i = document.querySelector('input[aria-label="Find in pane…"]'); return { count: document.querySelector('[role="search"]')?.innerText.replace(/\s+/g, " ").slice(0, 60), input: rect(i) }; }) }; await p.key("\uE00C"); });
    if (phone) {
      await step("phone:F4-machines", async () => { const t0 = Date.now(); await tapSel('[aria-label="Herdview menu"]'); const hasMachines = await p.eval(() => [...document.querySelectorAll('[role="menuitem"]')].some((m) => /Machines/.test(m.innerText))); await p.key("\uE00C"); await sleep(300); let via = "menu"; if (!hasMachines) { via = "palette"; await tapSel('[aria-label="Herdview menu"]'); await tap("Command palette"); await p.key("m"); await p.key("a"); await p.key("c"); await sleep(300); const opt = await p.eval(() => [...document.querySelectorAll('[role="option"], [cmdk-item]')].map((o) => o.innerText.replace(/\s+/g, " ").slice(0, 40)).filter(Boolean).slice(0, 6)); M["phone:F4:paletteMatches"] = opt; await p.key("\uE007"); await sleep(500); } M["phone:F4"] = { via, taps: via === "menu" ? 2 : 5, ms: Date.now() - t0, view: await p.eval(() => document.querySelector("main")?.innerText.replace(/\s+/g, " ").slice(0, 80)) }; await writeFile(`${OUT}/phone-F4-machines.png`, await p.screenshot()); });
      await step("phone:F6-newtab", async () => { const t0 = Date.now(); const taps = []; await tapSel('[aria-label="Herdview menu"]'); taps.push("menu"); await tap("Open workspace explorer"); taps.push("explorer"); const plus = await p.eval(() => { const s = document.querySelector('dialog[open] .hv-explorer-surface, .hv-explorer-surface') ?? document.querySelector('dialog[open]'); const b = s && [...s.querySelectorAll('button')].find((b) => b.getClientRects().length && b.getBoundingClientRect().width > 0 && /new space|create|^\+$/i.test(b.getAttribute("aria-label") || b.innerText)); return b ? { label: b.getAttribute("aria-label") || b.innerText, ...window.center(b) } : null; }); M["phone:F6:plus"] = plus; if (plus) { await p.clickAt({ x: plus.x, y: plus.y }); await sleep(600); taps.push(plus.label); M["phone:F6:dialog"] = await p.eval(() => { const d = document.querySelector('dialog[open]'); return d ? { text: d.innerText.replace(/\s+/g, " ").slice(0, 300), fields: [...d.querySelectorAll("input, select, textarea")].map((f) => f.getAttribute("aria-label") || f.name || f.placeholder) } : null; }); await writeFile(`${OUT}/phone-F6-newtab.png`, await p.screenshot()); const name = await p.eval(() => { const i = document.querySelector('dialog[open] input'); return i ? window.center(i) : null; }); if (name) { await p.clickAt(name); await p.key("r"); await p.key("e"); await p.key("v"); await p.key("i"); await p.key("e"); await sleep(300); taps.push("type name"); } await tap("Create"); taps.push("Create"); await sleep(700); M["phone:F6:after"] = await p.eval(() => ({ tabs: document.querySelector('[data-testid="s5-tabstrip"]')?.innerText.replace(/\s+/g, " "), dialog: !!document.querySelector('dialog[open]'), error: document.querySelector('[role="alert"]')?.innerText?.slice(0, 120) })); await p.key("\uE00C"); } M["phone:F6"] = { taps: taps.length, steps: taps, ms: Date.now() - t0, writes: Object.fromEntries(Object.entries(RPC_COUNT).filter(([k]) => /tab|pane|workspace/.test(k))) }; });
    }
    await step(`${tag}:settings-inventory`, async () => {
      if (phone) await tapSel('[data-testid="s8-settings-open"]'); else await tapSel('[data-testid="s8-settings-open"]');
      await sleep(600);
      M[`${tag}:settings`] = await p.eval(() => {
        const layer = document.querySelector('[data-testid="s8-settings-layer"]');
        const sections = [...layer.querySelectorAll('[data-section]')].map((s) => s.getAttribute("data-section"));
        const idx = [...layer.querySelectorAll('[data-testid="s8-settings-sections"] [data-section], nav [data-section]')].map((s) => s.innerText.replace(/\s+/g, " ").trim().slice(0, 60));
        const controls = [...layer.querySelectorAll("input, select, textarea, button[role=switch], [role=slider], [role=radiogroup]")].filter((c) => c.getClientRects().length).map((c) => ({ tag: c.tagName.toLowerCase(), type: c.getAttribute("type"), label: (c.getAttribute("aria-label") || c.labels?.[0]?.innerText || c.closest("label")?.innerText || "").replace(/\s+/g, " ").slice(0, 40), ...rect(c) }));
        return { sections, idx, controls: controls.length, under44: controls.filter((c) => c.h < 44).length, small: controls.filter((c) => c.h < 36).map((c) => c.label).slice(0, 10), words: words(layer.innerText), text: layer.innerText.replace(/\s+/g, " ").slice(0, 600) };
      });
      await p.key("\uE00C"); await sleep(300);
    });
    await step(`${tag}:palette-commands`, async () => {
      if (phone) { await tapSel('[aria-label="Herdview menu"]'); await tap("Command palette"); } else await tapSel('[aria-label="Open command palette"]');
      await sleep(600);
      M[`${tag}:palette`] = await p.eval(() => { const d = document.querySelector('dialog[open]'); const lines = d.innerText.split("\n").map((l) => l.trim()).filter(Boolean); return { count: lines.length, lines: lines.slice(0, 80) }; });
      await p.key("\uE00C"); await sleep(300);
    });
    await step(`${tag}:terminal-actions`, async () => {
      await tapSel('[aria-label="Terminal actions"]');
      await sleep(400);
      M[`${tag}:terminalActions`] = await p.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((m) => ({ t: m.innerText.replace(/\s+/g, " ").trim().slice(0, 50), disabled: m.getAttribute("aria-disabled") === "true", ...rect(m) })));
      await writeFile(`${OUT}/${tag}-terminal-actions.png`, await p.screenshot());
      await p.key("\uE00C"); await sleep(300);
    });
    await p.close();
  }
  await writeFile(`/tmp/hv-ux-r2/measure4.json`, JSON.stringify(M, null, 2));
  console.log("DONE", Object.keys(M).length);
} finally { await browser?.close(); bridge.close(); }
