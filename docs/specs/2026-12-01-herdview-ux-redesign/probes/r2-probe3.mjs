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
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor: `${HV}/vendor`, scope: "act", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const url = `http://127.0.0.1:${bridge.server.address().port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  browser = await firefox();
  const step = async (name, fn) => { try { await fn(); } catch (e) { console.log(`STEP FAIL ${name}: ${e.message.slice(0, 200)}`); M[`${name}:error`] = e.message.slice(0, 200); } };
  if (WIDE) {
    for (const [tag, size] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 740 }]]) {
      const p = await browser.page(url, size);
      await p.eval(() => { window.rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }; });
      await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("npm test"), "xterm drew", 9000); await sleep(900);
      await step(`${tag}:wide`, async () => {
        M[`${tag}:wide`] = await p.eval(() => ({
          xterms: [...document.querySelectorAll(".xterm")].map((x) => ({ ...window.rect(x), font: getComputedStyle(x.querySelector(".xterm-rows")).fontSize, screen: window.rect(x.querySelector(".xterm-screen")), rows: x.querySelectorAll(".xterm-rows > div").length, firstRowCells: x.querySelector(".xterm-rows > div")?.children.length })),
          size: document.querySelector('[data-testid="s5-tab-toolbar"]')?.innerText.match(/\d+×\d+/)?.[0],
          scroll: (() => { const s = document.querySelector(".hv-term-scroll"); return s ? { scrollTop: s.scrollTop, scrollHeight: s.scrollHeight, clientHeight: s.clientHeight, scrollWidth: s.scrollWidth, clientWidth: s.clientWidth } : null; })(),
        }));
        await writeFile(`${OUT}/${tag}-wide-rest.png`, await p.screenshot()); console.log(`shot ${tag}-wide-rest`);
      });
      await p.close();
    }
  } else {
    const p = await browser.page(url, { width: 390, height: 740 });
    await p.eval(() => { window.rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }; });
    const t0 = Date.now();
    await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("npm test"), "xterm drew", 9000);
    const samples = [];
    for (const at of [0, 400, 1200, 2500, 4000]) { const wait = at - (Date.now() - t0); if (wait > 0) await sleep(wait); samples.push({ at, ...(await p.eval(() => { const s = document.querySelector(".hv-term-scroll"); return { scrollTop: s?.scrollTop, focus: document.activeElement?.tagName + "." + (document.activeElement?.className || "").toString().split(" ")[0] }; })) }); }
    M["mobile:scrollTimeline"] = samples;
    await sleep(1500);
    M["mobile:scrollTimeline"].push({ at: Date.now() - t0, ...(await p.eval(() => { const s = document.querySelector(".hv-term-scroll"); return { scrollTop: s?.scrollTop }; })) });
    await writeFile(`${OUT}/mobile-timeline-rest.png`, await p.screenshot());
    await step("mobile:whiteline2", async () => { M["mobile:whiteline2"] = await p.eval(() => { const out = []; for (const el of document.querySelectorAll("body *")) { const r = el.getBoundingClientRect(); if (r.top > 560 && r.top < 700 && r.height > 0) { const s = getComputedStyle(el); const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g)?.map(Number) ?? []; return m.length >= 3 ? (m[0] + m[1] + m[2]) / 3 : 0; }; if ((s.borderTopWidth !== "0px" && lum(s.borderTopColor) > 200) || (s.borderBottomWidth !== "0px" && lum(s.borderBottomColor) > 200)) out.push({ tag: el.tagName.toLowerCase(), cls: (el.className?.toString?.() || "").slice(0, 60), ...rect(el), bt: s.borderTopWidth + " " + s.borderTopColor, bb: s.borderBottomWidth + " " + s.borderBottomColor, text: (el.innerText || "").trim().slice(0, 20) }); } } return out.slice(0, 15); }); });
    await step("mobile:menubg", async () => { await p.eval(() => document.querySelector('[aria-label="Herdview menu"]')?.click()); await sleep(500); M["mobile:menubg"] = await p.eval(() => { const panel = document.querySelector(".ui-dmc__panel"); const s = getComputedStyle(panel); const item = [...document.querySelectorAll('[role="menuitem"]')].find((m) => m.textContent.includes("Refresh")); const ir = item.getBoundingClientRect(); const under = document.elementsFromPoint(ir.x + 60, ir.y + ir.height / 2).map((e) => (e.tagName.toLowerCase() + "." + (e.className?.toString?.() || "").split(" ")[0]).slice(0, 40)); const row = document.elementFromPoint(ir.x + 60, ir.y + ir.height / 2); return { panelBg: s.backgroundColor, panelBgImage: s.backgroundImage, panelOpacity: s.opacity, panelBoxShadow: s.boxShadow.slice(0, 60), itemBg: getComputedStyle(item).backgroundColor, under, topAtPoint: row?.tagName + "." + (row?.className?.toString?.() || "").split(" ")[0], panelRect: rect(panel) }; }); await p.key("\uE00C"); });
    await step("mobile:scrollbars", async () => { M["mobile:scrollbars"] = await p.eval(() => [...document.querySelectorAll(".hv-keybar, .hv-keybar__row, .hv-terminal-composer *")].filter((el) => { const s = getComputedStyle(el); return (s.overflowX === "auto" || s.overflowX === "scroll") && el.scrollWidth > el.clientWidth + 1; }).map((el) => ({ cls: (el.className?.toString?.() || "").slice(0, 50), sw: el.scrollWidth, cw: el.clientWidth, sbw: getComputedStyle(el).scrollbarWidth, sbc: getComputedStyle(el).scrollbarColor, ...rect(el) }))); });
    await step("mobile:statuschip", async () => { M["mobile:statuschip"] = await p.eval(() => { const el = document.querySelector('[data-testid="s5-statusbar"]'); if (!el) return null; const b = el.querySelector("button") ?? el; return { tag: b.tagName, label: b.getAttribute("aria-label"), text: b.innerText, ...rect(b), html: el.outerHTML.slice(0, 300) }; }); });
    await p.close();
  }
  await writeFile(`/tmp/hv-ux-r2/measure3${WIDE ? "-wide" : ""}.json`, JSON.stringify(M, null, 2));
  console.log("DONE", Object.keys(M).length);
} finally { await browser?.close(); bridge.close(); }
