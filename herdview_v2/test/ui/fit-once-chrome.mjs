// Spec 2026-12-19-herdview-v2-performance, ticket 05 — an observed Herdr pane's fits: searched, not walked; a fit that
// reads nothing new measures nothing; the grid at the open is the settled one. Over the real bridge with a FAKE Herdr
// TUI that draws an observer's frame at the size asked for (as observed-pane-firefox.mjs's does), in headless Chrome
// with its classic scrollbars shown — the box's scrollbar is one of the checks. Nothing here touches a real Herdr.
// Run: CHROME_BIN=... node test/ui/fit-once-chrome.mjs   (manifest: suite "fit-once", browser "chrome")
// Checks, desk 1440x900, a pane of 89 rows (the live pane's shape) in a box of ~25 rows, the page's layout held
// still (the right panel closed, the Explorer open, both stored before the first load):
//   1. the grid at the open is the settled one: every resize after the open asks for the open's grid. A fit that
//      measured without the scrollbar its answer brings asked two columns wide of it first (measured 2026-12-20 on
//      the live pane and on a 150 ms / 1.6 Mbit/s link: the first frame was dropped on arrival, the right one came
//      760 ms later);
//   2. a preference written while the pane is drawn — the scrollback of Reading tools — measures nothing: the fit it
//      runs reads nothing new (a measure is a character measure of xterm's; counted through the canvas). (Measured 2026-12-20 on the live pane: two fits of fourteen measures
//      each after one write, 1.8 s of a blocked main thread). The grid is still told, as every fit does (the
//      adapter takes a repeated ask as the retry of an observer it could not open). The suite's own page writes two
//      preferences on its own — the composer's mode at the mount, the attention's "seen" a second later — and both
//      are fitted the same way;
//   3. a fit that does run — the viewport widens — is a search: at most `fontSearchCalls(13)` character measures
//      (three for this pane: the reading size and the floor do not hold its rows, the columns once more with the
//      scrollbar; the walk measured once a half pixel: fourteen);
//   4. a box that starts to scroll because of the fit tells one grid: a leased pane is at the browser's rows (they
//      fit, no scrollbar); the lease let go, the pane's 89 rows are taller than the box. Exactly one grid is asked,
//      the scrollbar already in its columns.
// Each check prints its numbers. Shot: the pane at rest.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { TESTID } from "../../scripts/testids.ts";
import { fontSearchCalls } from "../../src/lib/client/observe-grid.ts";
import { startApp } from "../helpers.ts";
import { chrome } from "./chrome.mjs";

const W = TESTID.workbench;
const SHOTS = new URL("../../../docs/specs/2026-12-19-herdview-v2-performance/tickets/05-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const bytesOf = (text) => new TextEncoder().encode(text);
const ROWS = 89;
const id = (testid) => `[data-testid="${testid}"]`;
const PANE = `${id(W.paneTerminal)}[data-key="tui:w1:p1"]`;
/** xterm's own element inside the pane; its parent is the box that scrolls. */
const XTERM = `${PANE} ${id("herdr-native-terminal")}`;
/** The default desk's reading size (13 px) over its floor (7 px): thirteen sizes on the half-pixel grid. */
const READING = 13;

const until = async (check, label, ms = 8000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "deploy", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate", scroll: { viewport_rows: ROWS } }],
  layouts: [{ workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 }, panes: [{ pane_id: "w1:p1", focused: true, rect: { x: 0, y: 0, width: 100, height: 40 } }], splits: [] }],
};

/** The app with a fake Herdr that draws an observer's frame at the asked size, and a log of every open and resize. */
const app = await startApp({ fixture: "fake", seed: (hc) => { hc.online = false; }, seedTui: (tui) => {
  tui.nativeTerminal = true;
  tui.rpcHandler = (method) => (method === "session.snapshot" ? { snapshot } : null);
  // One full frame at the size asked for: numbered lines on every row (text from the first row), blank rows padded.
  const render = () => {
    const open = tui.attachOpens.at(-1);
    if (!open) return;
    const asked = tui.resizes.at(-1) ?? open.params;
    const lines = [];
    for (let r = 1; r <= asked.rows; r++) lines.push(`\x1b[${r};1H${`ROW-${String(r).padStart(2, "0")} the pane's own line ${r}`.slice(0, asked.cols).padEnd(asked.cols)}`);
    tui.streamOf(open.device, open.params.terminal).push(bytesOf(lines.join("") + (asked.rows >= 2 ? `\x1b[${asked.rows - 1};26H` : "")));
  };
  const events = [];
  const openAttach = tui.openAttach.bind(tui);
  tui.openAttach = async (device, params, stream) => { await openAttach(device, params, stream); events.push({ kind: "open", cols: params.cols, rows: params.rows }); render(); };
  const resizeAttach = tui.resizeAttach.bind(tui);
  tui.resizeAttach = (device, terminal, cols, rows) => { resizeAttach(device, terminal, cols, rows); events.push({ kind: "resize", cols, rows }); render(); };
  tui.fitEvents = events;
} });
const events = app.tui.fitEvents;

const browser = await chrome({ mobile: false, width: 1440, height: 900, scrollbars: true });
const p = browser.page;
const viewport = (width, height) => p.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
try {
  // The page's layout held still: the right panel stays closed (its opening animates the shell's columns for 420 ms),
  // the Explorer open as the first paint has it.
  // Every character measure xterm makes (its TextMetrics strategy asks the canvas to measure "W"; a fit measures once a size).
  await p.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("herdview.pref.s1.agentPanelOpen", "false"); } catch {}
    globalThis.__measures = 0; const measureText = OffscreenCanvasRenderingContext2D.prototype.measureText;
    OffscreenCanvasRenderingContext2D.prototype.measureText = function (...args) { globalThis.__measures += 1; return measureText.apply(this, args); };
    // The grids the page tells Herdr (the fake backend hears a resize only when the grid changes).
    globalThis.__told = 0; const wsSend = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) { if (String(data).slice(0, 300).includes('"kind":"attach.resize"')) globalThis.__told += 1; return wsSend.call(this, data); };` });
  await p.goto(`${app.url}/w#pane=tui%3Aw1%3Ap1`);

  /** What the page shows: rows, the grid's font, the box's scrollbar in px, the grid's width against the container's. */
  const shown = () => p.eval((xtermSel) => {
    const el = document.querySelector(xtermSel);
    const box = el?.parentElement;
    const screen = el?.querySelector(".xterm-screen");
    const rows = el ? [...el.querySelectorAll(".xterm-rows > div")] : [];
    const rowsEl = el?.querySelector(".xterm-rows");
    return {
      rows: rows.length, text: rows.filter((x) => (x.textContent ?? "").trim()).length,
      font: rowsEl ? parseFloat(getComputedStyle(rowsEl).fontSize) : 0,
      scrollbar: box ? box.offsetWidth - box.clientWidth : -1,
      screenW: screen?.getBoundingClientRect().width ?? 0, boxW: box?.clientWidth ?? 0,
    };
  }, XTERM);
  await until(async () => (await shown()).text > 0, "the pane's first frame is drawn");
  const s = await shown();
  assert.equal(s.rows, ROWS, `the grid has the pane's ${ROWS} rows (got ${s.rows})`);
  assert.ok(s.scrollbar > 0, `the box scrolls and has a classic scrollbar (${s.scrollbar} px)`);
  await delay(1500); // the layout's own settling (the sidebar restored after mount) is over

  // 1. The open's grid is the settled one.
  const open = events.find((e) => e.kind === "open");
  const gridsAfter = [...new Set(events.filter((e) => e.kind === "resize").map((e) => `${e.cols}x${e.rows}`))];
  const other = gridsAfter.filter((grid) => grid !== `${open.cols}x${open.rows}`);
  console.log(`1. open ${open.cols}x${open.rows}; grids told after it: ${gridsAfter.join(", ") || "(none)"}; scrollbar ${s.scrollbar} px`);
  assert.deepEqual(other, [], `1. every resize after the open asks for the open's grid (others told: ${other.join(", ")})`);
  assert.ok(s.screenW <= s.boxW + 0.5, `1. the grid's width (${s.screenW}) is within the box's (${s.boxW})`);
  await p.shot(new URL("fit-once-1440x900.png", SHOTS).pathname);

  // 2. A preference written changes no font size: the fit it runs reads nothing new.
  const changes = () => p.eval(() => globalThis.__fontChanges ?? -1);
  // A reading preference that changes nothing the fit reads: the pane menu's "Reading tools" has the Scrollback select
  // (a native pane keeps no scrollback; its box does not move for it). Every preference written runs a fit.
  await p.eval((sel) => { const b = [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length); b?.click(); }, id(W.paneMenu));
  await until(() => p.eval(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length && el.innerText.trim() === "Reading tools")), "Reading tools in the pane menu");
  await p.eval(() => [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.innerText.trim() === "Reading tools")?.click());
  await until(() => p.eval(() => !!document.querySelector('[data-testid="workbench-reading"] select')), "the Reading tools dialog");
  await delay(700); // the dialog's own change to the page (its layer takes the page's scrollbar) is fitted by now
  const measures = () => p.eval(() => globalThis.__measures ?? -1);
  const told = () => p.eval(() => globalThis.__told ?? -1);
  assert.ok(await measures() > 0, `the page's xterm measures its characters through the canvas (${await measures()} so far; the count is how this suite sees a measure)`);
  // A reading preference that changes nothing the fit reads: the pane menu's "Reading tools" has the Scrollback select
  // (a native pane keeps no scrollback; its box does not move for it). Every preference written runs a fit.
  await p.eval((sel) => { const b = [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length); b?.click(); }, id(W.paneMenu));
  await until(() => p.eval(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length && el.innerText.trim() === "Reading tools")), "Reading tools in the pane menu");
  await p.eval(() => [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.innerText.trim() === "Reading tools")?.click());
  await until(() => p.eval(() => !!document.querySelector('[data-testid="workbench-reading"] select')), "the Reading tools dialog");
  await delay(700); // the dialog's own change to the page (its layer takes the page's scrollbar) is fitted by now
  await p.eval((paneSel) => {
    const pane = document.querySelector(paneSel);
    // xterm re-injects its style sheet for each size it is measured at; the terminal's font size is in the rule for its rows.
    const fontOf = (el) => /\.xterm-rows \{[^}]*font-size: ([\d.]+)px/.exec(el.textContent)?.[1];
    const sheets = [...pane.querySelectorAll("style")];
    globalThis.__fontChanges = 0; globalThis.__lastFont = sheets.map(fontOf).find((size) => size !== undefined) ?? null;
    new MutationObserver((list) => {
      for (const m of list) {
        const el = m.target.nodeType === 3 ? m.target.parentElement : m.target;
        if (el?.tagName !== "STYLE") continue;
        const size = /\.xterm-rows \{[^}]*font-size: ([\d.]+)px/.exec(el.textContent)?.[1];
        if (size !== undefined && size !== globalThis.__lastFont) { globalThis.__fontChanges += 1; globalThis.__lastFont = size; }
      }
    }).observe(pane, { subtree: true, childList: true, characterData: true });
  }, PANE);
  const boxBefore = await shown();
  const measureBefore2 = await measures();
  const toldBefore2 = await told();
  const changed = await p.eval(() => {
    const select = [...document.querySelectorAll('[data-testid="workbench-reading"] select')].find((el) => el.closest("label")?.textContent.includes("Scrollback"));
    if (!select) return "no Scrollback select";
    const next = [...select.options].find((o) => o.value !== select.value)?.value;
    if (next === undefined) return "one option only";
    const was = select.value;
    select.value = next;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return `${was} -> ${select.value} (stored ${localStorage.getItem("herdview.pref.s2.historyLines")})`;
  });
  await delay(1200);
  const boxAfter = await shown();
  const typed = (await measures()) - measureBefore2;
  const toldAfter2 = (await told()) - toldBefore2;
  console.log(`2. the scrollback preference written: ${changed}; character measures in the pane ${typed}; attach.resize told ${toldAfter2} time(s); the page's own two writes before it (the composer's mode, the attention's seen) were fitted the same way`);
  assert.match(String(changed), /^\d+ -> \d+ \(stored \d+\)$/, "2. the preference was written");
  assert.equal(typed, 0, `2. a fit that reads nothing new measures nothing (${typed} measures)`);
  // The fit still tells the controller its grid, as every fit does: the adapter takes a repeated ask as the retry of an
  // observer it could not open (adapter/tui-terminal.ts, `resize`).
  assert.ok(toldAfter2 >= 1, `2. and the grid is still told, as every fit does (${toldAfter2})`);
  assert.equal(boxAfter.boxW, boxBefore.boxW, `2. (the dialog changed nothing the fit reads: the box is ${boxAfter.boxW} px wide, as before)`);
  await p.eval(() => document.querySelector('[data-testid="workbench-reading"] button[aria-label]')?.click()); // the dialog's close

  // 3. A fit that runs is a search.
  const before3 = await measures();
  await viewport(1500, 900);
  await delay(700);
  const searched = (await measures()) - before3;
  const bound = fontSearchCalls(READING);
  console.log(`3. the viewport widened to 1500: character measures ${searched} (at most ${bound}: ${fontSearchCalls(READING)} for 13 sizes; the walk was 14); grid now ${(await shown()).screenW.toFixed(0)} px in a box of ${(await shown()).boxW}`);
  assert.ok(searched > 0, "3. the fit ran (the box changed)");
  assert.ok(searched <= bound, `3. searched, not walked: ${searched} measures, at most ${bound}`);

  // 4. A box that starts to scroll because of the fit tells one grid: a leased pane is drawn at the browser's rows
  //    (they fit: no scrollbar); the lease let go, the pane's 89 rows are back, taller than the box — the scrollbar
  //    comes with that grid. Exactly one grid is asked for it, the scrollbar already in its columns.
  // Clicked in the box that scrolls (xterm's element is the pane's 89 rows tall, scrolled up out of the box).
  const center = await p.eval((sel) => { const r = document.querySelector(sel).parentElement.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(60, r.height / 2)) }; }, XTERM);
  await p.send("Input.dispatchMouseEvent", { type: "mousePressed", ...center, button: "left", buttons: 1, clickCount: 1 });
  await p.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...center, button: "left", buttons: 0, clickCount: 1 });
  await until(async () => { const now = await shown(); return now.rows !== ROWS && now.scrollbar === 0; }, "the pane is leased: the browser's rows, no scrollbar");
  const leased = await shown();
  console.log(`4. leased: grid ${leased.rows} rows at ${leased.font} px, scrollbar ${leased.scrollbar} px`);
  await delay(600);
  const mark = events.length;
  await p.eval(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null)?.blur()); // the pane loses the focus: the lease is let go
  await until(async () => { const now = await shown(); return now.rows === ROWS && now.scrollbar > 0; }, "the pane is observed again: its 89 rows, the box scrolls", 10000);
  await delay(900);
  const grids = [...new Set(events.slice(mark).map((e) => `${e.cols}x${e.rows}`))];
  const back = await shown();
  console.log(`4. the lease let go: grids told ${grids.join(", ")} (${events.length - mark} frames); scrollbar ${back.scrollbar} px; grid ${back.screenW.toFixed(0)} px in a box of ${back.boxW}; font ${back.font} px`);
  assert.equal(grids.length, 1, `4. exactly one grid is asked for the pane's own rows, the scrollbar already in it (asked: ${grids.join(", ")})`);
  assert.ok(back.screenW <= back.boxW + 0.5, `4. the grid's width (${back.screenW}) is within the box's (${back.boxW})`);

  assert.deepEqual(p.errors().filter((text) => !/manifest\.webmanifest/.test(text)), [], "no page errors");
  console.log("fit-once: all checks passed");
} finally {
  await browser.close();
  await app.close();
}
process.exit(0);
