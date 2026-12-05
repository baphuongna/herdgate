// What Herdview costs, measured end to end on one pane — the page (Chrome, CDP), the view server and the
// children it starts, the Herdr session server behind them — per phase of the pane's output:
//   idle → log (200 lines/s) → flood (a 118×45 screen 20 times/s) → idle again.
//   node /tmp/hv-res/measure.mjs <view worker pid> <herdr session server pid>
// Everything it drives is throwaway (sandbox view on 127.0.0.1:7947, a named Herdr session, a private Chrome).
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const [VIEW_PID, HERDR_PID] = process.argv.slice(2).map(Number);
const ORIGIN = "http://127.0.0.1:7947";
const RDP = 9333;
const MODE = "/tmp/hv-res/mode";
const Ticks = 100;
const out = (s) => process.stdout.write(s + "\n");

// ---- processes ---------------------------------------------------------------------------------------
const procTable = () => {
  const m = new Map();
  for (const d of execFileSync("ls", ["/proc"]).toString().split("\n").filter((n) => /^\d+$/.test(n))) {
    try {
      const stat = readFileSync(`/proc/${d}/stat`, "utf8");
      const rest = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      const cmdline = readFileSync(`/proc/${d}/cmdline`, "utf8").replace(/\0/g, " ").trim();
      m.set(Number(d), { pid: Number(d), ppid: Number(rest[1]), cpu: (Number(rest[11]) + Number(rest[12])) / Ticks, cmdline });
    } catch {}
  }
  return m;
};
const tree = (root) => {
  const t = procTable(); const kids = new Map();
  for (const p of t.values()) { if (!kids.has(p.ppid)) kids.set(p.ppid, []); kids.get(p.ppid).push(p.pid); }
  const acc = []; const walk = (pid) => { const p = t.get(pid); if (!p) return; acc.push(p); for (const k of kids.get(pid) ?? []) walk(k); };
  walk(root); return acc;
};
const mem = (pid) => { try { const s = readFileSync(`/proc/${pid}/status`, "utf8"); const pss = /^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/smaps_rollup`, "utf8")); return { rss: Number(/^VmRSS:\s+(\d+)/m.exec(s)?.[1] ?? 0) / 1024, pss: Number(pss?.[1] ?? 0) / 1024 }; } catch { return { rss: 0, pss: 0 }; } };
const sockets = () => {
  // bytes the view server sent to / received from its clients on its port, summed over the connections
  const lines = execFileSync("ss", ["-tin", "sport", "=", ":7947"]).toString().split("\n");
  let acked = 0, received = 0, conns = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*ESTAB/.test(lines[i])) {
      conns++;
      const a = /bytes_acked:(\d+)/.exec(lines[i + 1] ?? ""), r = /bytes_received:(\d+)/.exec(lines[i + 1] ?? "");
      acked += Number(a?.[1] ?? 0); received += Number(r?.[1] ?? 0);
    }
  }
  return { conns, acked, received };
};
const snapshot = (chromeRoot) => {
  const view = tree(VIEW_PID).map((p) => ({ ...p, ...mem(p.pid) }));
  const herdr = tree(HERDR_PID).map((p) => ({ ...p, ...mem(p.pid) }));
  const chrome = tree(chromeRoot).map((p) => ({ ...p, ...mem(p.pid) }));
  return { t: Date.now() / 1000, view, herdr, chrome, sock: sockets() };
};

// ---- CDP ---------------------------------------------------------------------------------------------
class Cdp {
  constructor(url) { this.ws = new WebSocket(url); this.id = 0; this.pending = new Map(); this.ready = new Promise((r) => (this.ws.onopen = r)); this.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && this.pending.has(m.id)) { const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } }; }
  send(method, params = {}) { return this.ready.then(() => new Promise((res, rej) => { const id = ++this.id; this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); })); }
  async eval(expression) { const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "eval failed"); return r.result.value; }
  async until(expression, what, ms = 15000) { const end = Date.now() + ms; while (Date.now() < end) { try { if (await this.eval(expression)) return; } catch {} await sleep(250); } throw new Error("timed out waiting for " + what); }
}

// ---- run ---------------------------------------------------------------------------------------------
const chromeRootPid = (pid) => pid;
let chrome;
const results = { phases: [], load: null, page: null };
try {
  mkdirSync("/tmp/hv-res/chrome", { recursive: true });
  chrome = spawn("/usr/bin/google-chrome", ["--headless=new", `--remote-debugging-port=${RDP}`, "--user-data-dir=/tmp/hv-res/chrome", "--no-first-run", "--no-default-browser-check", "--window-size=1440,900", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--force-device-scale-factor=1", "about:blank"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${RDP}/json/version`)).ok) break; } catch {} await sleep(250); }
  const version = await (await fetch(`http://127.0.0.1:${RDP}/json/version`)).json();
  const browser = new Cdp(version.webSocketDebuggerUrl);
  // A brand-new profile delays its very first navigation by 19–25 s (Chrome's own first run: measured 19.0 s and
  // 25.3 s while the server answers in 1.4 ms). One throwaway navigation absorbs it; the second is the page's.
  await sleep(4000);
  const warm = new Cdp((await (await fetch(`http://127.0.0.1:${RDP}/json/new?about:blank`, { method: "PUT" })).json()).webSocketDebuggerUrl);
  await warm.send("Page.navigate", { url: ORIGIN + "/" }); await sleep(6000); await warm.send("Page.close"); await warm.ws.close();
  const target = await (await fetch(`http://127.0.0.1:${RDP}/json/new?about:blank`, { method: "PUT" })).json();
  const page = new Cdp(target.webSocketDebuggerUrl);
  await page.send("Page.enable"); await page.send("Performance.enable"); await page.send("Network.enable"); await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await page.send("Page.bringToFront");
  let shellAt = -1;
  const tNav = Date.now();
  await page.send("Page.navigate", { url: ORIGIN + "/" });
  for (let i = 0; i < 300 && shellAt < 0; i++) { try { if (await page.eval(`!!document.querySelector('button[aria-label="Herdview menu"]')`)) shellAt = Date.now() - tNav; } catch {} if (shellAt < 0) await sleep(100); }
  await sleep(1500);
  const nav = await page.eval(`(() => { const r = performance.getEntriesByType("resource"); const sum = (k) => r.reduce((a, e) => a + (e[k] || 0), 0); const n = performance.getEntriesByType("navigation")[0]; return { resources: r.length, transferBytes: sum("transferSize") + (n?.transferSize || 0), encodedBytes: sum("encodedBodySize") + (n?.encodedBodySize || 0), decodedBytes: sum("decodedBodySize") + (n?.decodedBodySize || 0), domContentLoadedMs: Math.round(n?.domContentLoadedEventEnd || 0), loadMs: Math.round(n?.loadEventEnd || 0), byType: Object.entries(r.reduce((a, e) => { const k = e.initiatorType; a[k] = (a[k] || 0) + e.encodedBodySize; return a; }, {})).map(([k, v]) => k + "=" + Math.round(v / 1024) + "KiB").join(" ") }; })()`);
  const metrics = async () => Object.fromEntries((await page.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const dom = async () => await page.send("Memory.getDOMCounters");
  const m0 = await metrics(); const d0 = await dom();
  results.load = { ...nav, shellVisibleMs: shellAt, nav: await page.eval(`(() => { const n = performance.getEntriesByType("navigation")[0]; const f = (k) => Math.round(n[k] || 0); return { responseEndMs: f("responseEnd"), domInteractiveMs: f("domInteractive"), dclMs: f("domContentLoadedEventEnd"), loadMs: f("loadEventEnd") }; })()`), chrome: version.Browser, firstPaint: await page.eval(`performance.getEntriesByType("paint").map((p) => p.name + "=" + Math.round(p.startTime)).join(" ")`) };
  results.page = { heapUsedMiB: m0.JSHeapUsedSize / 1048576, heapTotalMiB: m0.JSHeapTotalSize / 1048576, nodes: m0.Nodes, documents: m0.Documents, listeners: d0.jsEventListeners, viewport: await page.eval(`innerWidth + "x" + innerHeight + "@" + devicePixelRatio`) };
  out(`load: ${JSON.stringify(results.load)}`); out(`page after load: ${JSON.stringify(results.page)}`);

  // open the generator's pane in the workbench
  await page.until(`[...document.querySelectorAll('[role="treeitem"]')].some((el) => !el.querySelector('[role="treeitem"]') && /res-probe|node|HV_RES|~/.test(el.textContent))`, "the pane's row in the explorer", 30000);
  await sleep(1500);
  await page.eval(`(() => { const leaf = [...document.querySelectorAll('[role="treeitem"]')].find((el) => !el.querySelector('[role="treeitem"]') && /res-probe|node|HV_RES|~/.test(el.textContent)); leaf.querySelector(".ui-tvc__row").dispatchEvent(new MouseEvent("click", { bubbles: true })); return leaf.textContent.replace(/\\s+/g, " ").trim(); })()`);
  await page.until(`[...document.querySelectorAll(".xterm-rows")].some((r) => r.textContent.includes("HV_RES"))`, "the pane's output in the page", 30000);
  await sleep(2500);
  results.pane = { picker: await page.eval(`document.querySelector("button.hv-pane-picker")?.textContent.replace(/\\s+/g, " ").trim()`), terms: await page.eval(`document.querySelectorAll(".xterm-rows").length`), grid: await page.eval(`(() => { const r = [...document.querySelectorAll(".xterm-rows")].find((x) => x.textContent.includes("HV_RES")); return r ? r.children.length + "x" + (r.children[0]?.children.length ?? "?") : ""; })()`), renderer: await page.eval(`(() => { const t = [...document.querySelectorAll(".xterm")].find((x) => x.textContent.includes("HV_RES")); if (!t) return ""; const cs = [...t.querySelectorAll("canvas")].map((c) => c.className.split(" ")[0] + "@" + c.width + "x" + c.height); const rowsVisible = [...t.querySelectorAll(".xterm-rows > div")].slice(0, 3).some((r) => r.getClientRects().length && getComputedStyle(r).visibility !== "hidden" && r.textContent.trim()); return (cs.length ? cs.join(",") : "no-canvas") + " rows-drawn=" + rowsVisible + " box=" + Math.round(t.getBoundingClientRect().width) + "x" + Math.round(t.getBoundingClientRect().height); })()`) };
  out(`pane open: ${JSON.stringify(results.pane)}`);

  const raf = (ms) => page.eval(`new Promise((res) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < ${ms}) requestAnimationFrame(f); else res({ frames: n, ms: Math.round(performance.now() - s) }); }; requestAnimationFrame(f); })`);
  const fmt = (procs) => procs.map((p) => `${p.pid}:${p.cmdline.replace(/.*\//, "").slice(0, 44)} rss=${p.rss.toFixed(0)} pss=${p.pss.toFixed(0)}`).join(" | ");
  const phase = async (name, mode, seconds) => {
    writeFileSync(MODE, mode + "\n");
    await sleep(2500);
    const a = snapshot(chromeRootPid(chrome.pid)); const ma = await metrics(); const da = await dom();
    const frames = await raf(seconds * 1000);
    const b = snapshot(chromeRootPid(chrome.pid)); const mb = await metrics(); const db = await dom();
    const dt = b.t - a.t;
    const cpu = (procs) => procs.reduce((s, p) => s + p.cpu, 0);
    const byPid = (procs) => new Map(procs.map((p) => [p.pid, p]));
    const vb = byPid(b.view), ha = byPid(a.herdr), hb = byPid(b.herdr);
    const kind = (procs, re) => procs.filter((p) => (typeof re === "function" ? re(p) : re.test(p.cmdline)));
    const cpuDelta = (pa, pb) => { const a1 = byPid(pa); let s = 0; for (const p of pb) s += Math.max(0, p.cpu - (a1.get(p.pid)?.cpu ?? p.cpu)); return s; };
    const chromeKind = (re) => { const pa = kind(a.chrome, re), pb = kind(b.chrome, re); return { cpuPct: 100 * cpuDelta(pa, pb) / dt, rss: pb.reduce((s, p) => s + p.rss, 0), pss: pb.reduce((s, p) => s + p.pss, 0), n: pb.length }; };
    const row = {
      phase: name, seconds: +dt.toFixed(1),
      viewServer: { cpuPct: +(100 * (cpuDelta(kind(a.view, (p) => p.pid === VIEW_PID), kind(b.view, (p) => p.pid === VIEW_PID))) / dt).toFixed(1), rss: vb.get(VIEW_PID)?.rss, pss: vb.get(VIEW_PID)?.pss },
      viewChildren: { cpuPct: +(100 * cpuDelta(a.view.filter((p) => p.pid !== VIEW_PID), b.view.filter((p) => p.pid !== VIEW_PID)) / dt).toFixed(1), pss: b.view.filter((p) => p.pid !== VIEW_PID).reduce((s, p) => s + p.pss, 0), list: fmt(b.view.filter((p) => p.pid !== VIEW_PID)) },
      herdrSessionServer: { cpuPct: +(100 * (Math.max(0, (hb.get(HERDR_PID)?.cpu ?? 0) - (ha.get(HERDR_PID)?.cpu ?? 0))) / dt).toFixed(1), rss: hb.get(HERDR_PID)?.rss, pss: hb.get(HERDR_PID)?.pss },
      toBrowser: { kibPerSec: +((b.sock.acked - a.sock.acked) / 1024 / dt).toFixed(1), kibFromBrowserPerSec: +((b.sock.received - a.sock.received) / 1024 / dt).toFixed(1), conns: b.sock.conns },
      chrome: { renderer: chromeKind(/--type=renderer/), gpu: chromeKind(/--type=gpu-process/), utility: chromeKind(/--type=utility/), all: { cpuPct: +(100 * cpuDelta(a.chrome, b.chrome) / dt).toFixed(1), pss: b.chrome.reduce((s, p) => s + p.pss, 0) } },
      page: { frames, framesPerSec: +(frames.frames / (frames.ms / 1000)).toFixed(1), heapUsedMiB: +((mb.JSHeapUsedSize) / 1048576).toFixed(1), heapDeltaMiB: +((mb.JSHeapUsedSize - ma.JSHeapUsedSize) / 1048576).toFixed(1), nodes: mb.Nodes, listeners: db.jsEventListeners, taskMs: Math.round(1000 * (mb.TaskDuration - ma.TaskDuration)), scriptMs: Math.round(1000 * (mb.ScriptDuration - ma.ScriptDuration)), layoutMs: Math.round(1000 * (mb.LayoutDuration - ma.LayoutDuration)), layouts: mb.LayoutCount - ma.LayoutCount, recalcs: mb.RecalcStyleCount - ma.RecalcStyleCount } };
    results.phases.push(row);
    out(`${name.padEnd(11)} ${row.seconds}s  view ${(row.viewServer.cpuPct + "%").padStart(6)} (pss ${row.viewServer.pss?.toFixed(0)} MiB)  children ${row.viewChildren.cpuPct}%  herdr ${row.herdrSessionServer.cpuPct}% (pss ${row.herdrSessionServer.pss?.toFixed(0)})  →browser ${row.toBrowser.kibPerSec} KiB/s  chrome renderer ${row.chrome.renderer.cpuPct}% (pss ${row.chrome.renderer.pss.toFixed(0)}) gpu ${row.chrome.gpu.cpuPct}% all ${row.chrome.all.cpuPct}% (pss ${row.chrome.all.pss.toFixed(0)})  page ${row.page.framesPerSec} fps heap ${row.page.heapUsedMiB} MiB task ${row.page.taskMs} ms (script ${row.page.scriptMs}, layout ${row.page.layoutMs}) nodes ${row.page.nodes}`);
    return row;
  };
  await phase("idle-1", "idle", 15);
  await phase("log", "log", 30);
  await phase("flood", "flood", 30);
  await phase("idle-2", "idle", 20);
} catch (e) {
  out("ERROR: " + (e.stack ?? e));
  process.exitCode = 1;
} finally {
  writeFileSync("/tmp/hv-res/measure.json", JSON.stringify(results, null, 1));
  try { chrome?.kill("SIGKILL"); } catch {}
  try { execFileSync("pkill", ["-9", "-f", "^/opt/google/chrome/chrome"]); } catch {}
}
