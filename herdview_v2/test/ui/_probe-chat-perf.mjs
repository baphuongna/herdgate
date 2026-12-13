// Probe (not a suite): Chat view performance on a BIG real-shaped session file, through v2's own DOM.
//   node test/ui/_probe-chat-perf.mjs
// A synthetic pi session: 200 entries (user/assistant prose, bash/edit/read tool calls), the last 10 of which are
// `read` of a REAL 1440×900 PNG (one of the owner's own shots, ~150 KB base64). Measured in the page:
//   1. click Chat → transcript ready (the read round trip through the adapter + parse of 200 entries)
//   2. ready → all rows painted (one rAF after the list is in the DOM), long tasks during
//   3. open a row with an image → thumbnail painted (chunks fetched by id), for 1 row and for all 10 rows
//   4. the whole chat view's DOM weight (nodes, spans)
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { startApp } from "../helpers.ts";
import { createTranscript } from "../../adapter/transcript.ts";

const PNG = readFileSync("/home/bom/source/herdgate-kit/docs/specs/2026-12-12-herdview-v2-kit-first/tickets/05-shots/settings-1440-light.png").toString("base64");
console.log(`fixture image: ${(PNG.length / 1024).toFixed(0)} KiB base64`);
const root = mkdtempSync(join(tmpdir(), "hv-chat-perf-"));
const dir = join(root, "sessions", "--herdgate--");
mkdirSync(dir, { recursive: true });
const file = join(dir, "s.jsonl");
const line = (message, t) => JSON.stringify({ type: "message", id: "x", timestamp: t, message });
const out = [];
let t = Date.parse("2026-12-11T10:00:00Z");
const push = (m) => out.push(line(m, new Date(t += 1500).toISOString()));
for (let i = 0; i < 40; i++) {
  push({ role: "user", content: [{ type: "text", text: `Làm tiếp phần ${i}: sửa lỗi hiển thị ở sidebar và chạy test.` }] });
  push({ role: "assistant", content: [{ type: "text", text: "Mình xem lại **sidebar** rồi sửa. Các bước:\n- đọc `Sidebar.tsx`\n- sửa\n- chạy test" }] });
  push({ role: "assistant", content: [{ type: "toolCall", id: `b${i}`, name: "bash", arguments: { command: `npm test -- --only s${i}` } }] });
  push({ role: "toolResult", toolCallId: `b${i}`, toolName: "bash", content: [{ type: "text", text: "ok 1 - suite\n# pass 120\n# fail 0" }], isError: false, durationMs: 1200 });
  push({ role: "assistant", content: [{ type: "toolCall", id: `e${i}`, name: "edit", arguments: { path: "/home/bom/source/herdgate/herdview_v2/src/components/shell/Sidebar.tsx", oldText: "a\n", newText: "a\nb\n" } }] });
  push({ role: "toolResult", toolCallId: `e${i}`, toolName: "edit", content: [{ type: "text", text: "The file has been updated." }], isError: false, durationMs: 30 });
}
for (let i = 0; i < 10; i++) {
  push({ role: "assistant", content: [{ type: "toolCall", id: `r${i}`, name: "read", arguments: { path: `/docs/specs/shots/settings-1440-light-${i}.png` } }] });
  push({ role: "toolResult", toolCallId: `r${i}`, toolName: "read", content: [{ type: "image", data: PNG, mimeType: "image/png" }], isError: false, durationMs: 15 });
}
writeFileSync(file, out.join("\n") + "\n");

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "kit-first", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "kit-first", focused: true, cwd: "/home/bom/source/herdgate" }],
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
const browser = await firefox();
const result = {};
try {
  const page = await browser.page(`${app.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  await page.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench", 15000);
  await page.eval(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: false }); });
  // 1. click → ready
  await page.eval(() => { window.__t0 = performance.now(); document.querySelector('[data-testid="workbench-view-chat"]').click(); });
  await page.until(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === "ready", "transcript ready", 20000);
  await page.eval(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const t1 = await page.eval(() => ({ ready: Math.round(performance.now() - window.__t0), rows: document.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded]').length, bubbles: document.querySelectorAll('[data-testid="workbench-chat-view"] .self-end').length, nodes: document.querySelector('[data-testid="workbench-chat-view"]').querySelectorAll("*").length, longs: window.__long.splice(0) }));
  result.open = t1;
  console.log(`1. click Chat → ready + 2 rAF: ${t1.ready} ms | ${t1.bubbles} bubbles, ${t1.rows} tool rows, ${t1.nodes} DOM nodes | long tasks ${JSON.stringify(t1.longs)}`);
  // 2. scroll from top to bottom (layout of the whole list) → time
  const scr = await page.eval(() => new Promise((resolve) => {
    const v = document.querySelector('[data-testid="workbench-chat-view"] [data-testid="workbench-chat-transcript"], [data-testid="workbench-chat-view"] [class*="overflow-y-auto"]');
    if (!v) return resolve({ found: false });
    const el = v; const t0 = performance.now(); el.scrollTop = 0;
    let n = 0; const tick = () => { n++; if (n >= 6) { const t1 = performance.now(); el.scrollTop = el.scrollHeight; resolve({ found: true, frames6: Math.round(t1 - t0), toBottom: Math.round(performance.now() - t1), height: el.scrollHeight }); } else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }));
  result.scroll = scr;
  console.log(`2. scroll to top, 6 frames, back to bottom: ${JSON.stringify(scr)}`);
  // 3. open the last row (one image) → thumbnail painted
  const t0 = await page.eval(() => { const rows = [...document.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded]')]; const last = rows.at(-1); last.scrollIntoView({ block: "center" }); last.click(); window.__t0 = performance.now(); return rows.length; });
  await page.until(() => { const imgs = [...document.querySelectorAll('[data-testid="workbench-chat-view"] button[aria-label="Open image 1"] img')]; return imgs.some((i) => i.complete && i.naturalWidth > 0) || null; }, "first thumbnail painted", 20000);
  const one = await page.eval(() => Math.round(performance.now() - window.__t0));
  result.oneImage = one;
  console.log(`3. open a row with a 1440×900 image → thumbnail decoded and painted: ${one} ms`);
  // 4. open the other 9 image rows at once → all painted
  await page.eval(() => { const rows = [...document.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded]')]; window.__t0 = performance.now(); for (const r of rows.slice(-10, -1)) r.click(); });
  await page.until(() => document.querySelectorAll('[data-testid="workbench-chat-view"] button[aria-label="Open image 1"] img').length === 10 && [...document.querySelectorAll('[data-testid="workbench-chat-view"] button[aria-label="Open image 1"] img')].every((i) => i.complete && i.naturalWidth > 0) || null, "ten thumbnails painted", 30000);
  const ten = await page.eval(() => ({ ms: Math.round(performance.now() - window.__t0), imgs: document.querySelectorAll('[data-testid="workbench-chat-view"] img').length, nodes: document.querySelector('[data-testid="workbench-chat-view"]').querySelectorAll("*").length, longs: window.__long.splice(0), mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }));
  result.tenImages = ten;
  console.log(`4. open 9 more image rows → 10 thumbnails painted: ${ten.ms} ms (${Math.round(ten.ms / 9)} ms each) | ${ten.imgs} <img>, ${ten.nodes} DOM nodes | long tasks ${JSON.stringify(ten.longs)} | JS heap ${ten.mem} MB`);
  // 5. a re-read while rows are open (the 4 s poll while a tool runs): ids are stable, so the open rows stay open
  await page.eval(() => { window.__t0 = performance.now(); window.dispatchEvent(new Event("hv-probe-reread")); });
  const write = await import("node:fs").then(() => null);
  await page.eval(() => { const v = document.querySelector('[data-testid="workbench-chat-view"]'); return { open: v.querySelectorAll('button[aria-expanded="true"]').length, imgs: v.querySelectorAll("img").length }; }).then((s) => { result.afterOpen = s; console.log(`5. open rows now: ${s.open}, images in DOM: ${s.imgs}`); });
  await page.screenshot().then((b) => writeFileSync("/tmp/perf-probe/1440-chat-images.png", b));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
  await app.close();
}
