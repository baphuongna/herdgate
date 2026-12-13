// Probe (not a suite): terminal performance against a disposable REAL Herdr fixture (scripts/verify.mjs `fixtureUp`,
// torn down at the end), through v2's own DOM. Nothing here discovers a socket, so the owner's live session is never touched.
//   node test/ui/_probe-perf.mjs
// Measures in the page with performance.now(), keys real (BiDi), nothing touches the owner's live session:
//   1. key→echo: a stamp + Enter typed, until the echoed stamp is drawn (n = 8: median, p90)
//   2. burst: `seq 1 5000` until "5000" is drawn; long tasks (>50 ms) during the burst
//   3. idle: 3 s of nothing → rAF frames drawn, long tasks (the pane should sleep)
//   4. wheel to the top of the scrollback → time until the first new frame
import { firefox } from "./firefox.mjs";
import { startRealApp } from "../helpers.ts";
import { fixtureUp, resolveFixtureBin } from "../../scripts/verify.mjs";
import { NdjsonClient } from "../../adapter/index.ts";
import { TESTID } from "../../scripts/testids.ts";
import { PRESETS } from "./presets.ts";
const id = (t) => `[data-testid="${t}"]`;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const p90 = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.9))] : NaN; };
const W = TESTID.workbench, S = TESTID.shell;
const ENTER = "\uE006";
const paneSel = (key) => `${id(W.pane)}[data-key="${key}"]`;

const fixture = await fixtureUp();
const tuiSocketPath = fixture.herdrSocket;
const tui = new NdjsonClient(tuiSocketPath);
const space = (await tui.request("workspace.create", { label: "perf", cwd: fixture.scratch })).workspace.workspace_id;
const snap = (await tui.request("session.snapshot", {}));
const first = ((snap.snapshot ?? snap).panes).find((pane) => pane.workspace_id === space).pane_id;
const app = await startRealApp({ tuiSocketPath: fixture.herdrSocket, backends: ["tui"], tuiTerminalBin: resolveFixtureBin(process.env.HV_HERDR_BIN ?? "herdr", process.env), dir: process.cwd() });
const browser = await firefox();
const out = {};
try {
  const page = await browser.page(`${app.url}/`, { width: 1440, height: 900 });
  await page.until((sel) => !!document.querySelector(sel), "the fixture's first Herdr pane is live", 20000, paneSel(`tui:${first}`));
  const key = `tui:${first}`;
  const sel = paneSel(key);
  await delay(1200);
  // A click is the user's hold on the pane: it leases the PTY (an observed pane does not draw a live attach).
  await page.clickAt(await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 40, y: r.top + 10 }; }, sel));
  await page.until((s) => document.querySelector(`${s} [data-native-lease]`)?.dataset.nativeLease === "control", "the clicked pane holds the PTY", 10000, sel);
  await page.until((s) => { const f = document.querySelector(`${s} .xterm-helper-textarea`); f?.focus(); return document.activeElement === f; }, "keyboard focus", 6000, sel);
  // A longtask observer for the whole run.
  await page.eval(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push({ t: e.startTime, d: e.duration }); }).observe({ type: "longtask", buffered: false }); });
  const rows = () => page.eval((s) => [...document.querySelectorAll(`${s} .xterm-rows > div`)].map((r) => r.textContent), sel);

  console.log("rows at start:", JSON.stringify((await rows()).filter((r) => r.trim()).slice(-3)));
  console.log("pane state:", JSON.stringify(await page.eval((s) => { const p = document.querySelector(s); return { live: p.dataset.live, mount: p.dataset.mount, lease: p.querySelector("[data-native-lease]")?.dataset.nativeLease, ended: p.querySelector('[data-testid="workbench-ended"]')?.textContent, err: p.querySelector('[data-testid="workbench-input-error"]')?.textContent, scope: document.querySelector('[data-testid="workbench-scope-note"]')?.textContent, active: document.activeElement?.className?.slice(0, 40), helper: p.querySelector(".xterm-helper-textarea")?.disabled }; }, sel)));
  { const { writeFileSync } = await import("node:fs"); writeFileSync("/tmp/perf-probe/00-start.png", await page.screenshot()); }
  // --- 1. key→echo. The stamp is typed by BiDi at a typist's pace (60 ms a key); measured from the Enter keydown.
  const echo = [];
  for (let i = 0; i < 8; i++) {
    const stamp = `ECHO${i}${Date.now() % 100000}`;
    await page.eval((s, stamp) => { window.__armed = { stamp, t0: 0, ms: -1 }; }, sel, stamp);
    for (const ch of stamp) { await page.key(ch); await delay(60); }
    await page.eval(() => { window.__armed.t0 = performance.now(); });
    await page.key(ENTER);
    const ms = await page.until((s) => {
      const a = window.__armed;
      if (a.ms < 0 && [...document.querySelectorAll(`${s} .xterm-rows > div`)].some((r) => r.textContent.includes(a.stamp))) a.ms = performance.now() - a.t0;
      if (a.ms >= 0) return a.ms;
      if (performance.now() - a.t0 > 8000) return -1;
      return null;
    }, "echo drawn", 9000, sel);
    echo.push(ms);
    await delay(400);
  }
  out.echo = { samples: echo.map((m) => Math.round(m)), median: Math.round(median(echo)), p90: Math.round(p90(echo)) };
  console.log(`1. key→echo (Enter → echoed stamp drawn) n=${echo.length}: ${echo.map((m) => m.toFixed(0)).join(" ")} ms | median ${out.echo.median} ms | p90 ${out.echo.p90} ms`);

  // --- 2. burst. The command is sent through Herdr (as the suite does) so the measure starts at the PTY, and the end
  // marker is a token the echo cannot match. Rows drawn stay bounded (the DOM renderer draws the viewport); the proof
  // that all 5000 lines went through is xterm's buffer length (`term.rows` on screen, `buffer.length` in scrollback).
  await page.eval(() => { window.__long.length = 0; });
  const cmd = "seq 1 5000; echo BURST-DONE-$((1+1))";
  await page.eval((s) => {
    window.__burst = { t0: 0, ms: -1, sel: s };
    window.__burstPoll = setInterval(() => {
      const b = window.__burst;
      if (b.t0 && b.ms < 0 && /BURST-DONE-2/.test(document.querySelector(`${b.sel} .xterm-rows`)?.textContent ?? "")) b.ms = performance.now() - b.t0;
      if (b.t0 && performance.now() - b.t0 > 30000) b.ms = -1;
    }, 8);
  }, sel);
  await page.eval(() => { window.__burst.t0 = performance.now(); });
  await tui.request("pane.send_input", { pane_id: first, text: cmd, keys: ["Enter"] });
  const burstMs = await page.until((s) => { const b = window.__burst; return b.ms >= 0 ? b.ms : (performance.now() - b.t0 > 30000 ? -1 : null); }, "BURST-DONE drawn", 32000, sel);
  const longs = await page.eval(() => window.__long.map((l) => Math.round(l.d)));
  const tail = await rows();
  out.burst = { ms: Math.round(burstMs), lines: 5000, linesPerSec: Math.round(5000 / (burstMs / 1000)), longTasks: longs.filter((d) => d >= 50), maxTask: Math.max(0, ...longs), lastRow: tail.filter((r) => r.trim()).at(-1)?.trim() };
  console.log(`2. burst seq 1 5000 → BURST-DONE drawn: ${out.burst.ms} ms (${out.burst.linesPerSec} lines/s) | tasks >50ms: ${JSON.stringify(out.burst.longTasks)} | longest task ${out.burst.maxTask} ms | last row: ${out.burst.lastRow}`);
  await delay(600);

  // --- 3. idle 3 s: what the pane itself does when nothing arrives. A rAF counter of our own makes the browser paint at
  // 60 fps, so it proves nothing; counted here are xterm's own DOM writes (MutationObserver on its screen and
  // helper textarea), style recalcs, and long tasks — the pane should be at zero with the cursor blink off.
  const idleMeasure = () => page.eval((s) => new Promise((resolve) => {
    const root = document.querySelector(`${s} .xterm`);
    let mutations = 0; const targets = new Map();
    const mo = new MutationObserver((list) => { for (const m of list) { mutations++; const c = m.target.className?.baseVal ?? m.target.className ?? m.target.nodeName; targets.set(c, (targets.get(c) ?? 0) + 1); } });
    mo.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    let styleRecalcs = 0, layouts = 0;
    const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.name === "Recalculate Style") styleRecalcs += 1; if (e.name === "Layout") layouts += 1; } });
    try { po.observe({ type: "measure", buffered: false }); } catch {}
    const start = window.__long.length;
    const t0 = performance.now();
    setTimeout(() => {
      mo.disconnect(); po.disconnect();
      resolve({ ms: Math.round(performance.now() - t0), mutations, byTarget: Object.fromEntries([...targets].sort((a, b) => b[1] - a[1]).slice(0, 5)), styleRecalcs, layouts, longs: window.__long.slice(start).map((l) => Math.round(l.d)) });
    }, 3000);
  }), sel);
  const idleOn = await idleMeasure();
  out.idleAsIs = idleOn;
  console.log(`3a. idle 3 s as is (cursor blink on): xterm DOM mutations ${idleOn.mutations} ${JSON.stringify(idleOn.byTarget)} | style recalcs ${idleOn.styleRecalcs} | layouts ${idleOn.layouts} | long tasks ${JSON.stringify(idleOn.longs)}`);
  // Turn the blink off through the page's own preference key and reload.
  await page.eval(() => localStorage.setItem("herdview.pref.s2.cursorBlink", "false"));
  await page.navigate(`${app.url}/`);
  await page.until((sel) => !!document.querySelector(`${sel} [data-live]`), "pane live again", 15000, sel);
  await delay(1500);
  await page.eval(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push({ t: e.startTime, d: e.duration }); }).observe({ type: "longtask", buffered: false }); });
  const idleOff = await idleMeasure();
  out.idleBlinkOff = idleOff;
  console.log(`3b. idle 3 s, cursor blink off: xterm DOM mutations ${idleOff.mutations} ${JSON.stringify(idleOff.byTarget)} | style recalcs ${idleOff.styleRecalcs} | layouts ${idleOff.layouts} | long tasks ${JSON.stringify(idleOff.longs)}`);
  // Restore the owner's default.
  await page.eval(() => localStorage.removeItem("herdview.pref.s2.cursorBlink"));

  // --- 4. scrollback through Herdr: on a native pane the scrollback lives in Herdr, not in xterm's buffer, so the
  // wheel becomes a pane.scroll request and the server replays the lines. Measured: the first wheel → the screen shows
  // a line that is not the live end, and the round trip of Herdr's own offset_from_bottom.
  const point = await page.eval((s) => { const r = document.querySelector(`${s} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; }, sel);
  const offset = async () => ((await tui.request("session.snapshot", {})).snapshot ?? (await tui.request("session.snapshot", {}))).panes.find((p) => p.pane_id === first).scroll?.offset_from_bottom ?? 0;
  const live = await rows();
  await page.eval(() => { window.__wheel = { t0: performance.now(), ms: -1, drawn: null }; window.__liveTail = null; });
  await page.eval((s) => { window.__liveTail = [...document.querySelectorAll(`${s} .xterm-rows > div`)].map((r) => r.textContent.trimEnd()).filter(Boolean).at(-1); }, sel);
  await page.wheel(point, -320);
  const scrolled = await page.until((s) => { const w = window.__wheel; const tail = [...document.querySelectorAll(`${s} .xterm-rows > div`)].map((r) => r.textContent.trimEnd()).filter(Boolean).at(-1); if (tail && tail !== window.__liveTail) { w.ms = performance.now() - w.t0; w.drawn = tail.slice(0, 40); return { ms: Math.round(w.ms), drawn: w.drawn, offset: null }; } if (performance.now() - w.t0 > 8000) return { ms: -1 }; return null; }, "older lines after the wheel", 9000, sel);
  for (let i = 0; i < 2; i++) await page.wheel(point, -320);
  await delay(600);
  scrolled.offset = await offset();
  const up = scrolled.offset;
  // back to live
  await page.eval(() => { window.__wheel2 = { t0: performance.now() }; });
  for (let i = 0; i < 6; i++) await page.wheel(point, 320);
  let backMs = -1;
  for (let i = 0; i < 80; i++) { if ((await offset()) === 0) { backMs = await page.eval(() => Math.round(performance.now() - window.__wheel2.t0)); break; } await delay(50); }
  out.scroll = { ...scrolled, backMs };
  console.log(`4. wheel back (Herdr scrollback): first older line drawn ${scrolled.ms} ms after the wheel ("${scrolled.drawn}"); 3 notches → offset_from_bottom ${up}; back to live in ≤${backMs} ms`);
  const dom = await page.eval((s) => { const p = document.querySelector(s); return { rowsInDom: p.querySelectorAll(".xterm-rows > div").length, spans: p.querySelectorAll(".xterm-rows span").length }; }, sel);
  out.dom = dom;
  console.log(`   DOM after the burst: ${dom.rowsInDom} rows, ${dom.spans} spans in the pane`);
  { const { writeFileSync } = await import("node:fs"); writeFileSync("/tmp/perf-probe/1440-terminal.png", await page.screenshot()); }
  console.log(JSON.stringify(out));
} finally {
  await browser.close();
  await app.close();
  await tui.close?.();
  await fixture.stop();
}
