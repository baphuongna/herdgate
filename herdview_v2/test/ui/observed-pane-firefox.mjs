// Spec 2026-12-18-herdview-v2-observed-pane, ticket 01 — an observed Herdr pane keeps its rows, over the real bridge
// with FAKE backends whose Herdr draws like the real one: an observer's frame is the top-left part of the pane's screen
// at the size that was asked for (measured on live 2026-12-18: every frame reports the asked width/height). Never the
// real-herdr row — test/ui/terminal-native-firefox.mjs has that one.
// Run: FIREFOX_BIN=... node test/ui/observed-pane-firefox.mjs   (or `npm run verify -- --only observed-pane`)
// Checks, desk 1280x600 (a box of ~25 rows) with a pane of 75 rows:
//   1. Herdr is asked for the box's columns x the pane's rows at the open — never the browser's rows;
//   2. xterm has the pane's 75 rows, the font is at the screen's floor (7 px) and no lower, the box overflows and
//      is pinned to the bottom: the input box's last line (row 75) is inside the visible box;
//   3. the wheel scrolls the box first with NO lease (no attach.focus); past the box's top the wheel is Herdr's and
//      leases; a scroll up shows Jump-to-bottom, which pins the box again;
//   3b. with the browser's scroll events held back, a resize right after a scroll the page did not make (a finger,
//      the scrollbar) does not pin the box back (a scroll is in the box before its event is: measured 700 ms late);
//   4. a scroll the user made is kept across a resize (the rows being read stay put: the box keeps its place from the top);
//   5. a pointer click leases as before: the browser's grid is sent BEFORE attach.focus (the PTY takes that one), the
//      pane is drawn at it; blur releases: attach.focus(false) comes before the pane's rows are asked again, the pane
//      is back at 75 rows, pinned;
//   6. a pane of 30 rows is drawn at the reading size stepped down on the half-pixel grid until its 30 rows fit
//      (10 px in this box), no overflow, 30 rows asked;
//   7. a pane Herdr reports no rows for is drawn at the box's grid, as before;
//   8. a pane that printed twelve lines of its seventy-five rests on row 12 — its input box — not on the blank rows
//      under it, with no Jump-to-bottom; a wheel down still scrolls the box first, with no lease;
//   9. the same with text down to row 60: the box rests on row 60's end, above the grid's blank tail (measured on the
//      live Herdr 2026-12-19: an 89-row pane whose text stopped at row 25 opened on 63 blank rows);
//   11–13. the pane redraws while observed (a live TUI does): a box on its pin follows the text down (short -> full)
//      and up (full -> short) on its own; a box the user scrolled up is left where it is.
// Phone 390x844 coarse: a 60-row pane at the phone's floor (9 px), pinned, no sideways scroll; 10. the live pane's
// shape (89 rows, text down to row 26) rests on row 26.
// Shots go to the spec's tickets/01-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

const W = TESTID.workbench;
const SHOTS = new URL("../../../docs/specs/2026-12-18-herdview-v2-observed-pane/tickets/01-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const bytesOf = (text) => new TextEncoder().encode(text);
const PANE = `[data-testid="${W.paneTerminal}"][data-key="tui:w1:p1"]`;
const SCROLLER = `[data-testid="herdr-native-terminal"]`; // xterm's own box; its parent is the one that scrolls
const until = async (check, label, ms = 8000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};

/** The app's screen for `rows` rows: numbered lines, and an input box on the last three (what the owner missed). */
const appScreen = (rows) => Array.from({ length: rows }, (_, i) => i + 1)
  .map((r) => (r === rows - 2 ? "┌─ input ───────────────────────────────┐"
    : r === rows - 1 ? "│ type here                            │"
      : r === rows ? "└──────────────────────────────────────┘"
        : `ROW-${String(r).padStart(2, "0")} the pane's own line ${r}`));

const snapshotFor = (paneRows) => ({
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "deploy", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate",
    ...(paneRows === undefined ? {} : { scroll: { viewport_rows: paneRows } }) }],
  layouts: [{ workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 }, panes: [{ pane_id: "w1:p1", focused: true, rect: { x: 0, y: 0, width: 100, height: 40 } }], splits: [] }],
});

/** The app with a fake Herdr that crops and pads like the real one, and a log of what the adapter was asked. */
const appFrames = new Map();
const herdrApp = async (paneRows, lines = paneRows ?? 40) => {
  const events = [];
  let leased = false;
  /** Where the app leaves its cursor: its input line (a row inside the screen) or the last row. */
  let cursorAtEnd = false;
  let attached = null;
  /** The app's screen: `lines` lines of text (the input box on the last three of them), blank rows under them. */
  const screenOf = () => { const full = appScreen(lines); return lines >= (paneRows ?? 40) ? full : full.concat(Array((paneRows ?? 40) - lines).fill("")); };
  let screen = screenOf();
  let redraw = () => {};
  let framesSent = 0;
  /** Frames held back (`holdFrames`) until `releaseFrames`: the window between a grid the page asked for and Herdr's frame at it (never a set time). */
  let framesHeld = false;
  let renderNow = () => {};
  /** Snapshots held back (`holdSnapshots`) until `releaseSnapshots`: the window after a lease, before any snapshot carries the pane's new rows. */
  let held = false;
  const waiting = [];
  const holdSnapshots = () => { held = true; };
  const releaseSnapshots = () => { held = false; for (const done of waiting.splice(0)) done({ snapshot: snapshotFor(paneRows) }); };
  const app = await startApp({ fixture: "fake", seed: (hc) => { hc.online = false; }, seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return held ? new Promise((done) => waiting.push(done)) : { snapshot: snapshotFor(paneRows) };
      if (method === "pane.read") return { text: `Peek of ${params.pane_id}\r\n$ ` };
      return null;
    };
    // One full frame at the size asked for: the top-left part of the pane's screen (a leased pane's PTY is the
    // browser's grid, so its app drew itself for that), blank rows where the ask is taller than the screen.
    const render = () => {
      const open = tui.attachOpens.at(-1);
      if (!open || framesHeld) return;
      const asked = tui.resizes.at(-1) ?? open.params;
      const stream = tui.streamOf(open.device, open.params.terminal);
      const source = leased ? screen : screen.slice(0, Math.min(asked.rows, screen.length));
      const lines = [];
      for (let r = 1; r <= asked.rows; r++) lines.push(`\x1b[${r};1H${(source[r - 1] ?? "").slice(0, asked.cols).padEnd(asked.cols)}`);
      // Every row addressed and padded, no line feed, and the cursor left on the app's input line, the row above
      // the screen's last — the shape of a real Herdr frame (measured 2026-12-19: the cursor on a row inside the
      // screen). Where the cursor sits matters: xterm's reflow on a narrower grid keeps one row above the screen
      // for good whenever the cursor is not on the last row (measured on plain xterm 6.0.0, 75 rows: the cursor on
      // row 75 — clean; on row 74, 60 or 6 — 74 rows left visible, and Herdr's next full frame shows the pane's
      // last row first).
      stream.push(bytesOf(lines.join("") + (!cursorAtEnd && asked.rows >= 2 && asked.cols >= 26 ? `\x1b[${asked.rows - 1};26H` : "")));
      framesSent += 1;
    };
    // The app redraws its screen while the pane is observed (a live TUI does, frame after frame).
    renderNow = render;
    redraw = (lines) => { screen = lines; render(); };
    const openAttach = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await openAttach(device, params, stream); attached = stream; events.push({ kind: "open", cols: params.cols, rows: params.rows }); render(); };
    const resizeAttach = tui.resizeAttach.bind(tui);
    // The real control takes no notice of a resize to the grid it already has (adapter/tui-terminal.ts, `resize`): no
    // new observer, no frame. The page re-fits once a second as its snapshots come in, with the same grid every time —
    // a frame for each of those was the fake's own (measured 2026-12-19: one a second), and it re-pinned the box.
    let grid = "";
    tui.resizeAttach = (device, terminal, cols, rows) => {
      resizeAttach(device, terminal, cols, rows);
      const same = grid === `${cols}x${rows}`;
      grid = `${cols}x${rows}`;
      events.push({ kind: "resize", cols, rows, same });
      if (!same) render();
    };
    const focusAttach = tui.focusAttach.bind(tui);
    tui.focusAttach = (device, terminal, focused) => {
      focusAttach(device, terminal, focused);
      events.push({ kind: "focus", focused });
      leased = focused;
      // A lease: the PTY takes the grid sent just before, the app redraws at it. A release: the pane's own size is
      // back; the frame at the pane's rows comes with the resize that follows (as the real adapter hands it over).
      if (focused) { screen = appScreen(tui.resizes.at(-1).rows); render(); } else screen = screenOf();
      // ...and reports who owns the size once the swap is over (the real one: `TuiTerminalControl.lease`).
      attached?.lease?.(focused ? "control" : "observe");
    };
  } });
  return { app, tui: app.tui, events, redraw, cursorAtEnd: (on) => { cursorAtEnd = on; renderNow(); }, holdSnapshots, releaseSnapshots, frames: () => framesSent, holdFrames: () => { framesHeld = true; }, releaseFrames: () => { framesHeld = false; renderNow(); } };
appFrames.set(app.tui, () => framesSent);
};

/** What the page shows of the pane: the grid's rows, the last one, and where the box is scrolled. */
const shown = (page) => page.eval((paneSel, boxSel) => {
  const pane = document.querySelector(paneSel);
  const box = pane.querySelector(boxSel);
  const scroller = box.parentElement;
  const rows = [...pane.querySelectorAll(".xterm-rows > div")];
  const last = rows.at(-1)?.getBoundingClientRect();
  const frame = scroller.getBoundingClientRect();
  const cs = getComputedStyle(scroller);
  const textRows = rows.map((r, i) => ((r.textContent ?? "").trim() ? i : -1)).filter((i) => i >= 0);
  const textRow = rows[textRows.at(-1)]?.getBoundingClientRect();
  return {
    rowCount: rows.length, lastText: rows.at(-1)?.textContent ?? "", firstText: rows[0]?.textContent ?? "",
    lastTop: last?.top ?? 0, lastBottom: last?.bottom ?? 0, frameTop: frame.top, frameBottom: frame.bottom,
    // the last row that shows something (what the box is pinned to) and where it is
    lastTextRow: textRows.at(-1) ?? -1, textTop: textRow?.top ?? 0, textBottom: textRow?.bottom ?? 0,
    scrollTop: Math.round(scroller.scrollTop), gap: Math.round(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight),
    overflow: scroller.scrollHeight - scroller.clientHeight, overflowY: cs.overflowY, scrollbar: scroller.offsetWidth - scroller.clientWidth,
    // what is left of the box's inner width beyond the grid's columns (a kept-back scrollbar gutter would show here)
    waste: scroller.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - box.querySelector(".xterm-screen").getBoundingClientRect().width,
    font: parseFloat(getComputedStyle(pane.querySelector(".xterm-rows")).fontSize), cell: rows[0] ? rows[0].getBoundingClientRect().height : 0,
    cellW: rows[0] ? box.querySelector(".xterm-screen").getBoundingClientRect().width / (rows[0].textContent.length || 1) : 0,
    sideScroll: scroller.scrollWidth - scroller.clientWidth,
    lease: box.dataset.nativeLease ?? "", jump: !!document.querySelector('[data-testid="workbench-jump-bottom"]'),
  };
}, PANE, SCROLLER);

/** The middle of what is visible of the pane: the scroller's frame (the xterm box itself is taller and scrolled). */
const centre = (page) => page.eval((boxSel) => {
  const r = document.querySelector(boxSel).parentElement.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, SCROLLER);

const lastRowIsInput = (page) => page.eval((sel) => [...document.querySelectorAll(sel + " .xterm-rows > div")].at(-1)?.textContent.includes("└") ?? false, PANE);
const rowsAre = (page, count) => page.eval((sel, n) => document.querySelectorAll(sel + " .xterm-rows > div").length === n, PANE, count);
const leasesOf = (tui) => tui.focuses.filter((entry) => entry.focused).length;
const shot = async (page, name) => writeFileSync(new URL(name, SHOTS), await page.screenshot());

// ---- desk, fine pointer, classic scrollbars: a pane taller than its box ----
const desk = await firefox({ classicScrollbars: true });
const phone = await firefox({ preset: "phone", classicScrollbars: true });
const apps = [];
try {
  // every app is started up front: Next's handler in this process is made once, and a second one after a
  // close trips an invariant of its own ("waitUntil() on an AwaiterOnce that was already awaited")
  const { app, tui, events, redraw, cursorAtEnd, holdSnapshots, releaseSnapshots, holdFrames, releaseFrames } = await herdrApp(75);
  const small = await herdrApp(30);
  const unknown = await herdrApp(undefined, undefined, true); // the cursor on the last row: 2d needs it under the grid
  const mobile = await herdrApp(60);
  const shortTop = await herdrApp(75, 12);
  const shortMid = await herdrApp(75, 60);
  const mobileShort = await herdrApp(89, 26);
  const follow = await herdrApp(75, 12);
  const cut = await herdrApp(75, 60);
  apps.push(app, small.app, unknown.app, mobile.app, shortTop.app, shortMid.app, mobileShort.app, follow.app, cut.app);
  const page = await desk.page(`${app.url}/`, { width: 1280, height: 600 });
  await until(() => tui.attachOpens.length === 1, "the pane attached");
  const open = tui.attachOpens[0].params;
  assert.equal(open.rows, 75, "1. Herdr is asked for the pane's 75 rows at the open, not the browser's");
  assert.ok(open.cols >= 80, `1. and the box's columns (${open.cols})`);
  await until(() => rowsAre(page, 75), "2. xterm has the pane's 75 rows", 12000);
  await until(() => lastRowIsInput(page), "2. the input box's last line (row 75) is in the page", 12000);
  let s = await shown(page);
  assert.equal(s.rowCount, 75, "2. the grid is the pane's");
  assert.equal(s.font, 7, `2. the font is the desk's floor, 7 px (got ${s.font})`);
  assert.equal(s.cell, 9, `2. a 9 px row at that size (got ${s.cell})`);
  assert.ok(s.overflow > 0, `2. 75 rows do not fit a ~600 px window: the box overflows by ${s.overflow} px`);
  assert.equal(s.overflowY, "auto", "2. the box scrolls");
  assert.ok(s.scrollbar > 0, `2. the box's own scrollbar is there (classic scrollbars: ${s.scrollbar} px)`);
  assert.ok(s.gap <= 1, `2. pinned to the bottom (gap ${s.gap})`);
  assert.ok(s.lastTop >= s.frameTop - 1 && s.lastBottom <= s.frameBottom + 1, `2. row 75 is inside the visible box (${s.lastTop}..${s.lastBottom} in ${s.frameTop}..${s.frameBottom})`);
  assert.ok(s.frameBottom - s.lastBottom >= 3, `2. the pane's padding under the last row when the box is pinned (not flush with the edge: ${Math.round((s.frameBottom - s.lastBottom) * 10) / 10} px)`);
  assert.equal(s.sideScroll, 0, "2. no sideways scroll");
  assert.equal(s.lease, "observe", "2. observed, not leased");
  assert.equal(leasesOf(tui), 0, "2. no lease was asked for (the ready's attach.focus(false) is the pane's start, as before)");
  await shot(page, "observed-75-desk-1280x600.png");
  // The page re-fits on its own as its snapshots come in (about once a second), with the same grid every time: Herdr
  // sends nothing for those. The pane's top lines must come through them: a fit that shrank the grid to what the box
  // holds at the reading size cut them out of xterm for good (measured 2026-12-19: the last four rows blank).
  await delay(3200);
  await until(() => lastRowIsInput(page), "2. the input box's last line is still in the page after the page's own re-fits", 1000).catch(async () => {
    const now = await shown(page);
    assert.fail(`2. the input box's last line is gone after the page's own re-fits: the last row with text is ${now.lastTextRow + 1} of ${now.rowCount}`);
  });
  assert.equal(events.filter((e) => e.kind === "resize").length >= 2, true, "2. (the re-fits happened: at least two resizes reached Herdr)");

  // 2c. The room is cut under the box and, before the page is told, the box is moved off the end the browser took it
  //     to (a finger in the same frame's time). The scroll event sees the box where it is now, not at the end: that
  //     is a scroll, not the cut — the box stays where it was moved to, off its pin, the button offered.
  const cut2c = await page.eval((boxSel) => {
    const scroller = document.querySelector(boxSel).parentElement;
    const xterm = scroller.querySelector(".xterm");
    const was = xterm.getBoundingClientRect().height;
    xterm.style.overflow = "hidden";
    xterm.style.height = `${was - 100}px`;
    const end = scroller.scrollHeight - scroller.clientHeight;
    scroller.scrollTop = Math.max(0, scroller.scrollTop - 81);
    return { was, end };
  }, SCROLLER);
  assert.ok(cut2c.end < s.overflow - 40, `2c. the room was cut (${s.overflow} → ${cut2c.end} px of range)`);
  await until(async () => { const now = await shown(page); return now.scrollTop === cut2c.end - 81 && now.jump; }, "2c. the box stays where it was moved to, the button offered", 6000);
  await page.eval((boxSel) => { const xterm = document.querySelector(boxSel).parentElement.querySelector(".xterm"); xterm.style.height = ""; xterm.style.overflow = ""; }, SCROLLER);
  await page.click('[data-testid="workbench-jump-bottom"]');
  await until(async () => { const now = await shown(page); return now.gap <= 1 && !now.jump; }, "2c. the button puts it back on its pin", 6000);

  // 2d. The box's range is the grid's, nothing else. Through the frame of a re-fit that makes the cell smaller, xterm's
  //     hidden helper textarea (the keyboard's input, at the cursor's row × the cell height of the last render) is
  //     still at the old cell's place, under the grid, and so is its own scrollbar's track: their next render is
  //     a frame away, and on a still pane it does not come. Measured in that frame — after the fit, before xterm's
  //     render of it: a callback asked for a frame ahead runs after the resize observer's fit and before the render's
  //     own, asked for later — the range was the grid plus those (measured on a real pane 2026-12-19: 546 px of range
  //     for a 351 px grid, the box pinned 195 px under its last row). attach.ts clips xterm's scrollable element for it.
  cursorAtEnd(true); // the cursor on the last row: what sits under the grid is this frame's subject
  await page.viewport({ width: 1280, height: 1300 });
  await until(async () => { const now = await shown(page); return now.cell > 9 && now.overflow <= 0; }, "2d. a taller page: a bigger cell, the whole pane in the box", 8000);
  await until(() => lastRowIsInput(page), "2d. the pane drawn at the tall page", 6000);
  holdFrames(); // the frame for the new grid is Herdr's to send when it will: none comes before the sample
  const bigCell = (await shown(page)).cell;
  const frameOfTheShrink = page.eval((boxSel, big) => new Promise((resolve) => {
    const scroller = document.querySelector(boxSel).parentElement;
    const xterm = scroller.querySelector(".xterm");
    let frames = 0;
    const sample = () => {
      // The frame of the re-fit: the fit has made the cell smaller (measured in Firefox 2026-12-19: the box's room changes
      // a frame before the resize observer's fit does), and xterm's render of it is a frame behind that.
      if (parseFloat(xterm.querySelector(".xterm-rows > div").style.height) >= big) { if (++frames > 400) { resolve({ late: true }); return; } requestAnimationFrame(sample); return; } // styles only: no layout forced ahead of xterm's
      const textarea = xterm.querySelector("textarea");
      const cs = getComputedStyle(scroller);
      resolve({ range: scroller.scrollHeight - scroller.clientHeight, grid: xterm.getBoundingClientRect().height + parseFloat(cs.paddingTop) - scroller.clientHeight, // the scroller's own end padding is not scrolled through (attach.ts, syncTail)
        cell: parseFloat(xterm.querySelector(".xterm-rows > div").style.height), textareaTop: textarea?.style.top ?? "" });
    };
    requestAnimationFrame(sample);
  }), SCROLLER, bigCell);
  await page.viewport({ width: 1280, height: 600 });
  const shrunk = await frameOfTheShrink;
  assert.ok(!shrunk.late, "2d. the re-fit came");
  console.log(`  2d. in the frame of the shrink (${bigCell} → ${shrunk.cell} px cells): range ${shrunk.range}, grid ${shrunk.grid}, the textarea's place ${shrunk.textareaTop}`);
  assert.equal(shrunk.cell, 9, `2d. the frame sampled is the re-fit's: the cell is the floor's again (${shrunk.cell} px)`);
  assert.ok(Math.abs(shrunk.range - shrunk.grid) <= 1, `2d. the box's range is the grid's in that frame too (${shrunk.range} px of range for a grid of ${shrunk.grid} px: nothing under the grid but the pane's padding)`);
  // The frame had what makes the phantom: the textarea is still at the old cell's place, under the grid the fit just
  // made (no frame came to move the cursor and it). A frame without that would prove nothing.
  assert.ok(parseFloat(shrunk.textareaTop) >= 75 * shrunk.cell, `2d. in that frame the textarea is still at the old cell's place (${shrunk.textareaTop})`);
  releaseFrames();
  cursorAtEnd(false); // back on the app's input line
  await until(async () => { const now = await shown(page); return now.gap <= 1 && !now.jump; }, "2d. back at the short page, the box on its pin", 6000);
  // The element is clipped, not hidden: not a scroll container of its own, with the grid in it. And the IME's composition
  // view — a row of the grid, at its lowest here — is inside the clipped box.
  const layer = await page.eval((boxSel) => {
    const xterm = document.querySelector(boxSel).parentElement.querySelector(".xterm");
    const scrollable = xterm.querySelector(".xterm-scrollable-element");
    const screen = xterm.querySelector(".xterm-screen");
    const view = xterm.querySelector(".composition-view");
    view.style.top = `${screen.getBoundingClientRect().height - 9}px`;
    const box = scrollable.getBoundingClientRect();
    const inside = view.getBoundingClientRect().top >= box.top - 0.5 && view.getBoundingClientRect().bottom <= box.bottom + 0.5;
    scrollable.scrollTop = 500;
    const scrolled = scrollable.scrollTop;
    view.style.top = "";
    return { overflow: getComputedStyle(scrollable).overflow, inside, scrolled, box: Math.round(box.height), screen: Math.round(screen.getBoundingClientRect().height) };
  }, SCROLLER);
  assert.equal(layer.overflow, "clip", `2d. xterm's scrollable element is clipped (${layer.overflow})`);
  assert.equal(layer.box, layer.screen, `2d. its box is the screen's (${layer.box} / ${layer.screen} px)`);
  assert.ok(layer.inside, "2d. the IME's composition view, a row of the grid at its lowest, is inside the clipped box");
  assert.equal(layer.scrolled, 0, `2d. not a scroll container: a scroll asked of it moves nothing (scrollTop ${layer.scrolled})`);

  // 2e. A taller page cuts the box's range: the browser clamps the box to its new end at once, and its scroll event is
  //     a frame away. A re-fit or a pane's redraw that comes in that window — a live TUI redraws all the time — must
  //     not read the clamp as a scroll the user made. Measured 2026-12-19 under load: the pin was lost for good, the
  //     button offered over a pane in view. The event is held here through both, and through the page's shrink: the
  //     box is back on its pin by the re-fit and the frame alone (no event could mend it, as one at the top of the
  //     page would by the pin's -1).
  await page.eval(() => { window.__holdScroll = (event) => event.stopImmediatePropagation(); window.addEventListener("scroll", window.__holdScroll, true); });
  await page.viewport({ width: 1280, height: 1300 });
  await delay(300); // the clamp and the re-fit have come; the event is still held
  redraw(appScreen(75).map((line, i) => (i === 2 ? "ROW-03 changed by the app" : line)));
  await page.until((boxSel) => document.querySelector(boxSel).parentElement.querySelector(".xterm-rows").textContent.includes("ROW-03 changed by the app"), "2e. the redraw drawn while the scroll event is held", 6000, SCROLLER);
  await page.viewport({ width: 1280, height: 600 });
  await until(async () => (await shown(page)).gap <= 1, "2e. back at the short page with the event still held: the box on its pin by the re-fit alone", 6000);
  // The event the browser held back arrives now, as it does a frame after the clamp: delivered by hand, the one the
  // blocker took (the box's own listeners hear it: attach.ts and the button's).
  await page.eval((boxSel) => { window.removeEventListener("scroll", window.__holdScroll, true); document.querySelector(boxSel).parentElement.dispatchEvent(new Event("scroll")); }, SCROLLER);
  await delay(500); // the listeners' React state settles a render later
  s = await shown(page);
  assert.equal(s.jump, false, "2e. and no Jump-to-bottom is offered over a pane that is in view");

  // 2f. The window with no re-fit in it. The grid's room is cut by a row's height (xterm's element made shorter by
  //     hand, as step 2c does — anything that shortens the box's range under a box on its pin), the browser clamps the box, and the pane redraws before
  //     the scroll event: the frame must not read the clamp as the user's scroll. Then the room is back and a re-fit
  //     comes — still with the event held: the box is on its pin by what the frame and the re-fit kept.
  const before2f = await shown(page);
  await page.eval(() => { window.__holdScroll = (event) => event.stopImmediatePropagation(); window.addEventListener("scroll", window.__holdScroll, true); });
  await page.eval((boxSel) => { const xterm = document.querySelector(boxSel).parentElement.querySelector(".xterm"); xterm.style.overflow = "hidden"; xterm.style.height = `${xterm.getBoundingClientRect().height - 9}px`; }, SCROLLER);
  await until(async () => (await shown(page)).scrollTop === before2f.scrollTop - 9, `2f. the room cut by a row: the browser clamped the box (${before2f.scrollTop} → ${before2f.scrollTop - 9})`, 6000);
  redraw(appScreen(75).map((line, i) => (i === 2 ? "ROW-03 changed once more" : line)));
  await page.until((boxSel) => document.querySelector(boxSel).parentElement.querySelector(".xterm-rows").textContent.includes("ROW-03 changed once more"), "2f. the redraw drawn before the scroll event", 6000, SCROLLER);
  await page.eval((boxSel) => { const xterm = document.querySelector(boxSel).parentElement.querySelector(".xterm"); xterm.style.height = ""; xterm.style.overflow = ""; }, SCROLLER);
  await page.viewport({ width: 1281, height: 600 }); await page.viewport({ width: 1280, height: 600 }); // a re-fit, the event still held
  await until(async () => (await shown(page)).gap <= 1, "2f. the room back: the box on its pin by the frame and the re-fit, no scroll event to mend it", 6000);
  await page.eval((boxSel) => { window.removeEventListener("scroll", window.__holdScroll, true); document.querySelector(boxSel).parentElement.dispatchEvent(new Event("scroll")); }, SCROLLER);
  await delay(500);
  s = await shown(page);
  assert.equal(s.jump, false, "2f. no Jump-to-bottom is offered over a pane that is in view");

  // 3. the wheel scrolls the box first, with no lease.
  const at = await centre(page);
  await page.wheel(at, -100); // one notch up
  await until(async () => (await shown(page)).gap > 0, "3. the box scrolled up");
  s = await shown(page);
  assert.ok(s.scrollTop > 0, `3. not yet at the top (scrollTop ${s.scrollTop})`);
  assert.equal(leasesOf(tui), 0, "3. and that was no lease");
  assert.equal(s.jump, true, "3. Jump-to-bottom is offered");
  await shot(page, "observed-75-scrolled-up.png");
  // past the top the wheel is Herdr's scrollback: a lease, as before.
  for (let i = 0; i < 40 && (await shown(page)).scrollTop > 0; i++) await page.wheel(at, -100);
  s = await shown(page);
  assert.equal(s.scrollTop, 0, "3. at the top of the box");
  assert.equal(leasesOf(tui), 0, "3. still no lease at the top");
  await page.wheel(at, -100);
  await until(() => leasesOf(tui) === 1, "3. a wheel past the top leases the pane");
  // the leased pane is drawn at the browser's grid (the click's path, 5, proves the order); release it again.
  await page.eval(() => document.activeElement?.blur?.());
  await until(() => tui.focuses.some((entry) => entry.focused === false), "3. released");
  await until(async () => (await shown(page)).rowCount === 75, "3. back at 75 rows");
  await until(async () => (await shown(page)).gap <= 1, "3. pinned to the bottom when observed again");

  // Jump-to-bottom: a scroll up, then the button pins the box again.
  await page.wheel(at, -100);
  await until(async () => (await shown(page)).gap > 64, "3. scrolled up far enough for the button");
  await page.until(() => !!document.querySelector('[data-testid="workbench-jump-bottom"]'), "3. the button is drawn");
  await page.click('[data-testid="workbench-jump-bottom"]');
  await until(async () => { const now = await shown(page); return now.gap <= 1 && !now.jump; }, "3. the button pinned the box and went away");
  assert.equal(tui.focuses.filter((entry) => entry.focused).length, 1, "3. Jump-to-bottom did not lease");

  // 3b. A scroll is in the box before its scroll event is (measured in Firefox under load: 700 ms late). A re-fit
  //     that comes in that window — a resize here — must read the box, not the flag: the scroll's place stays. The
  //     scroll is one the page's own wheel handler did not make (a finger, the scrollbar), so nothing has noted it.
  const colsAt3b = tui.resizes.at(-1)?.cols;
  await page.eval(() => { window.__holdScroll = (event) => event.stopImmediatePropagation(); window.addEventListener("scroll", window.__holdScroll, true); });
  await page.eval((boxSel) => { const scroller = document.querySelector(boxSel).parentElement; scroller.scrollTop = Math.max(0, scroller.scrollTop - 81); }, SCROLLER);
  await until(async () => { const now = await shown(page); return now.scrollTop > 0 && now.scrollTop < now.overflow - 2; }, "3b. the box scrolled up");
  const before3b = await shown(page);
  await page.viewport({ width: 1480, height: 600 });
  await delay(600);
  s = await shown(page);
  assert.ok(s.gap > 0, `3b. still scrolled up after the resize, with no scroll event delivered (gap ${s.gap}; the scroll had left ${before3b.gap})`);
  await page.eval(() => window.removeEventListener("scroll", window.__holdScroll, true));
  await page.viewport({ width: 1280, height: 600 });
  await until(async () => { const now = await shown(page); return now.rowCount === 75 && tui.resizes.at(-1)?.cols === colsAt3b; }, "3b. back at 1280");
  await page.until(() => !!document.querySelector('[data-testid="workbench-jump-bottom"]'), "3b. the button is back with the scroll events");
  await page.click('[data-testid="workbench-jump-bottom"]');
  await until(async () => { const now = await shown(page); return now.gap <= 1 && !now.jump; }, "3b. pinned again");

  // 4. a scroll the user made is kept across a resize: the rows being read stay put — the box keeps its place from
  //    the top of the grid, not its distance from the end (a shorter page used to move the box by what it lost).
  await page.wheel(at, -100);
  await until(async () => (await shown(page)).gap > 0, "4. scrolled up");
  const before = await shown(page);
  const colsBefore = tui.resizes.at(-1).cols; // the box's settled width (the open's grid was taken before the layout settled)
  await page.viewport({ width: 1480, height: 600 });
  await until(async () => { const now = await shown(page); return now.scrollTop === before.scrollTop && now.rowCount === 75; }, "4. the same place after the box widened");
  s = await shown(page);
  assert.equal(s.scrollTop, before.scrollTop, `4. scrollTop ${before.scrollTop} before, ${s.scrollTop} after`);
  assert.notEqual(tui.resizes.at(-1)?.cols, open.cols, "4. the wider box was asked for (a resize went to Herdr)");
  assert.equal(tui.resizes.at(-1)?.rows, 75, "4. still the pane's rows");
  await page.viewport({ width: 1280, height: 500 });
  await until(async () => { const now = await shown(page); return now.scrollTop === before.scrollTop && now.rowCount === 75 && now.frameBottom - now.frameTop < before.frameBottom - before.frameTop - 40; }, "4. a shorter page: the same place from the top");
  s = await shown(page);
  assert.ok(s.gap > before.gap + 40, `4. and so further from the end, by what the box lost (gap ${before.gap} → ${s.gap})`);
  assert.equal(s.jump, true, "4. still scrolled up, the button still offered");
  await page.viewport({ width: 1280, height: 600 });
  await until(async () => (await shown(page)).scrollTop === before.scrollTop, "4. the page's height back: still the same place");
  // the box is back to its first width and Herdr has been told, before the next gesture (a layout still settling
  // would hand the lease a grid that changes again a frame later).
  await until(async () => (await shown(page)).rowCount === 75 && tui.resizes.at(-1)?.cols === colsBefore, "4. back at 1280");
  // xterm 6.0.0's reflow: a narrower box must not wrap a row out of the screen for good (whole-screen.ts) — with
  // the cursor inside the screen, Herdr's next full frames would show the pane's last row first, then rows 1..74
  // (measured on plain xterm 6.0.0, 2026-12-19). Row 1 is the pane's first line again once Herdr's frame at this
  // grid is drawn: the frame arrives a resize after the grid, so it is waited for.
  await until(async () => (await shown(page)).firstText === before.firstText, "4. the pane's first line is on row 1 again, Herdr's frame at this grid drawn", 12000);
  s = await shown(page);
  assert.equal(s.firstText, before.firstText, `4. the pane's first line is still on row 1 (now ${JSON.stringify(s.firstText.slice(0, 24))})`);

  // 5. a pointer click leases as before: the browser's grid first, then attach.focus; blur releases in the other order.
  // The observed box is scrolled up and the button is offered (the state step 4 left); a leased pane's box cannot
  // scroll, so the button goes with the lease.
  s = await shown(page);
  assert.ok(s.gap > 64, `5. before the click: the observed box is scrolled up (gap ${s.gap})`);
  await page.until(() => !!document.querySelector('[data-testid="workbench-jump-bottom"]'), "5. and Jump-to-bottom is offered");
  events.length = 0;
  const clickAt = await centre(page);
  // No snapshot may say the pane's new rows yet: the lease alone must make the box "on its pin".
  holdSnapshots();
  // From the click on: the button goes (a leased pane's box cannot scroll) and must not come back while it is leased.
  await page.eval((testid) => { window.__jump = { gone: false, back: false }; window.__jumpWatch = new MutationObserver(() => { const there = !!document.querySelector(`[data-testid="${testid}"]`); if (!there) window.__jump.gone = true; else if (window.__jump.gone) window.__jump.back = true; }); window.__jumpWatch.observe(document.body, { childList: true, subtree: true }); }, TESTID.workbench.jumpBottom);
  await page.clickAt(clickAt);
  await until(() => events.some((entry) => entry.kind === "focus" && entry.focused), "5. the click leased the pane");
  const focusAt = events.findIndex((entry) => entry.kind === "focus" && entry.focused);
  const lastResizeIndex = events.slice(0, focusAt).map((entry) => entry.kind === "resize").lastIndexOf(true);
  const lastResize = events[lastResizeIndex];
  assert.ok(lastResize, "5. a resize went to the adapter before the focus");
  assert.notEqual(lastResize.rows, 75, `5. and it is the browser's grid (${lastResize.cols}x${lastResize.rows}), not the pane's rows`);
  const leasedRows = lastResize.rows;
  assert.equal(events.slice(lastResizeIndex + 1, focusAt).some((entry) => entry.kind === "resize"), false, `5. nothing between the browser's grid and attach.focus (${JSON.stringify(events.slice(0, focusAt + 1))})`);
  await until(async () => (await shown(page)).rowCount === leasedRows, "5. the pane is drawn at the browser's grid");
  await until(() => lastRowIsInput(page), "5. the app redrew its input box at the leased grid", 12000);
  s = await shown(page);
  assert.equal(s.lease, "control", "5. leased");
  // A re-fit inside that window (the box widens by a pixel) reads the lease, not the scrolled box the pane had.
  await page.viewport({ width: 1281, height: 600 });
  await until(() => events.some((entry) => entry.kind === "resize" && entry.cols !== lastResize.cols), "5. the wider box was asked for while leased", 4000);
  await delay(300);
  await page.eval(() => window.__jumpWatch.disconnect());
  const jump5 = await page.eval(() => window.__jump);
  assert.deepEqual(jump5, { gone: true, back: false }, "5. Jump-to-bottom went with the lease and was not drawn again — not by a re-fit before any snapshot said the pane's new rows — though the observed box was scrolled up before the click: a leased pane's box cannot scroll");
  releaseSnapshots();
  await page.viewport({ width: 1280, height: 600 });
  await until(() => events.some((entry) => entry.kind === "resize" && entry.cols === lastResize.cols), "5. the box is 1280 wide again", 4000);
  assert.equal(s.font, 13, `5. at the reading size (got ${s.font})`);
  assert.equal(s.overflow, 0, "5. the leased pane fits its box: nothing to scroll");
  assert.equal(s.scrollbar, 0, "5. no scrollbar on a leased pane");
  assert.equal(s.frameBottom - s.lastBottom >= 3, true, "5. the padding under the last row is back without a scroll");
  assert.ok(s.waste < s.cellW + 0.5, `5. the leased grid uses the box's whole width (less than one column left: ${Math.round(s.waste * 10) / 10} px of a ${Math.round(s.cellW * 10) / 10} px column)`);
  await shot(page, "leased-desk-1280x600.png");
  events.length = 0;
  const snapshotsBefore = tui.rpcCalls.filter((call) => call.method === "session.snapshot").length;
  await page.eval(() => document.activeElement?.blur?.());
  await until(() => events.some((entry) => entry.kind === "focus" && entry.focused === false), "5. blur released the pane");
  // The PTY is the TUI's again a moment after the release: the snapshot that carries its real rows is asked for now.
  await until(() => tui.rpcCalls.filter((call) => call.method === "session.snapshot").length > snapshotsBefore, "5. a snapshot was asked for after the release", 3000);
  await until(() => events.some((entry) => entry.kind === "resize" && entry.rows === 75), "5. the pane's rows were asked again");
  const releaseAt = events.findIndex((entry) => entry.kind === "focus" && !entry.focused);
  const resize75 = events.findIndex((entry) => entry.kind === "resize" && entry.rows === 75);
  assert.ok(releaseAt < resize75, `5. attach.focus(false) before the pane's rows are asked (${JSON.stringify(events)})`);
  assert.equal(events.slice(0, releaseAt).some((entry) => entry.kind === "resize" && entry.rows === 75), false, "5. never the observed rows while the controller was still held");
  await until(async () => (await shown(page)).rowCount === 75, "5. back at the pane's 75 rows");
  await until(async () => { const now = await shown(page); return now.gap <= 1 && now.lease === "observe"; }, "5. observed again, pinned to the bottom");
  s = await shown(page);
  assert.ok(s.lastBottom <= s.frameBottom + 1, "5. row 75 in view");
  assert.equal(s.font, 7, "5. the observed font again");

  // 6. a pane of 30 rows: the reading size steps down to fit; no overflow; 30 rows asked.
  const p6 = await desk.page(`${small.app.url}/`, { width: 1280, height: 600 });
  await until(() => small.tui.attachOpens.length === 1, "6. attached");
  assert.equal(small.tui.attachOpens[0].params.rows, 30, "6. Herdr is asked for 30 rows");
  await until(async () => (await shown(p6)).rowCount === 30, "6. 30 rows in xterm", 12000);
  await until(() => lastRowIsInput(p6), "6. the input box is in the page", 12000);
  s = await shown(p6);
  assert.ok(s.font < 13 && s.font >= 7 && s.font * 2 === Math.round(s.font * 2), `6. stepped down from 13 on the half-pixel grid, never below the floor (got ${s.font}; this box holds 30 rows at ${s.font} px)`);
  assert.equal(s.overflow, 0, `6. the 30 rows fit the box (overflow ${s.overflow})`);
  assert.ok(s.lastBottom <= s.frameBottom + 1, "6. row 30 in view");
  await shot(p6, "observed-30-desk-1280x600.png");

  // 7. a pane Herdr reports no rows for: the box's grid, as before.
  const p7 = await desk.page(`${unknown.app.url}/`, { width: 1280, height: 600 });
  await until(() => unknown.tui.attachOpens.length === 1, "7. attached");
  const boxRows = unknown.tui.attachOpens[0].params.rows;
  assert.equal(boxRows, leasedRows, `7. Herdr is asked for the box's rows (${boxRows}), the grid a lease takes`);
  await until(async () => (await shown(p7)).rowCount === boxRows, "7. the box's rows in xterm", 12000);
  s = await shown(p7);
  assert.equal(s.font, 13, "7. at the reading size");

  // 8. a pane that printed twelve lines of its seventy-five: the box rests on row 12, the input box's last line.
  const p8 = await desk.page(`${shortTop.app.url}/`, { width: 1280, height: 600 });
  await until(() => shortTop.tui.attachOpens.length === 1, "8. attached");
  assert.equal(shortTop.tui.attachOpens[0].params.rows, 75, "8. Herdr is still asked for the pane's 75 rows");
  // xterm redraws its rows after a re-fit; a sample is taken once the text is back (not while the rows are blank).
  await until(async () => { s = await shown(p8); return s.rowCount === 75 && s.font === 7 && s.lastTextRow === 11 && s.textBottom > 0; }, "8. 75 rows at the floor, the text down to row 12, drawn", 12000);
  s = await shown(p8);
  assert.equal(s.font, 7, `8. at the floor (got ${s.font})`);
  assert.ok(s.overflow > 0, `8. the grid overflows the box (${s.overflow} px)`);
  assert.ok(s.scrollTop <= 1, `8. the box rests on the pane's last line, not on the blank rows under it (scrollTop ${s.scrollTop} of ${s.overflow})`);
  assert.ok(s.textTop >= s.frameTop - 1 && s.textBottom <= s.frameBottom + 1, `8. row 12 inside the visible box (${s.textTop}..${s.textBottom} in ${s.frameTop}..${s.frameBottom})`);
  assert.equal(s.jump, false, "8. no Jump-to-bottom: the pane's last line is in view");
  assert.equal(leasesOf(shortTop.tui), 0, "8. no lease");
  await shot(p8, "observed-short-desk-1280x600.png");
  const at8 = await centre(p8);
  const range8 = s.overflow; // the box's range while it rests on its pin
  await p8.wheel(at8, 100);
  await until(async () => (await shown(p8)).scrollTop > 8, "8. a wheel down scrolls the box through the blank rows");
  assert.equal(leasesOf(shortTop.tui), 0, "8. and that was no lease either");
  await p8.until(() => !!document.querySelector('[data-testid="workbench-jump-bottom"]'), "8. Jump-to-bottom is offered");
  await p8.click('[data-testid="workbench-jump-bottom"]');
  await until(async () => { const now = await shown(p8); return now.scrollTop <= 1 && !now.jump; }, "8. the button pinned the box and went away", 6000);
  // The end the box knows of is the one it last saw. A taller page takes range away without a word (the box is on
  // its pin, it does not move, no scroll event comes); wheeled to the end in one move after that, it is the user's
  // move all the same — not the browser cutting the box's room under it, which would put it back on its pin.
  await p8.viewport({ width: 1280, height: 700 });
  await until(async () => { const now = await shown(p8); return now.rowCount === 75 && now.overflow < range8 - 40 && now.scrollTop <= 1; }, "8. a taller page: less range, the box still on its pin", 12000);
  // The room shrinks and the user reaches the end before the page has re-fitted for it (one task: a frame's time, and
  // the scroll event comes before the fit that would tell the box its new end). Still the user's move: a wheel cannot
  // put a box past its pin, so a box at the end with its pin above it was not put there by the browser.
  await p8.eval((boxSel) => { const scroller = document.querySelector(boxSel).parentElement; scroller.style.maxHeight = `${scroller.clientHeight - 100}px`; scroller.scrollTop = scroller.scrollHeight; }, SCROLLER);
  await until(async () => { const now = await shown(p8); return now.gap <= 1 && now.jump; }, "8. the room cut and the end reached in one task: the box rests at its end, the button offered", 6000);
  s = await shown(p8);
  assert.equal(s.scrollTop, s.overflow, `8. at its end (scrollTop ${s.scrollTop} of ${s.overflow})`);
  await p8.eval((boxSel) => { document.querySelector(boxSel).parentElement.style.maxHeight = ""; }, SCROLLER);
  await p8.click('[data-testid="workbench-jump-bottom"]');
  await until(async () => { const now = await shown(p8); return now.scrollTop <= 1 && !now.jump; }, "8. the button pinned the box and went away", 6000);
  await p8.wheel(at8, 2000);
  await until(async () => { const now = await shown(p8); return now.gap <= 1 && now.jump; }, "8. wheeled down to the box's end in one move, under the blank rows", 6000);
  s = await shown(p8);
  assert.equal(s.scrollTop, s.overflow, `8. the box rests at its end, where the user wheeled it (scrollTop ${s.scrollTop} of ${s.overflow})`);
  assert.equal(s.jump, true, "8. Jump-to-bottom is offered: the pane's last line is above, out of view");
  assert.equal(leasesOf(shortTop.tui), 0, "8. no lease for any of it");
  await p8.click('[data-testid="workbench-jump-bottom"]');
  await until(async () => { const now = await shown(p8); return now.scrollTop <= 1 && !now.jump; }, "8. the button pinned the box and went away", 6000);
  // …and the pane redraws before the page has been told of that scroll (a scroll is in the box before its event
  // is; a live pane draws frame after frame): the box is off its pin, it is not dragged back up to it.
  await p8.eval(() => { window.__holdScroll = (event) => event.stopImmediatePropagation(); window.addEventListener("scroll", window.__holdScroll, true); });
  await p8.wheel(at8, 2000);
  await until(async () => (await shown(p8)).gap <= 1, "8. wheeled down to the box's end in one move, under the blank rows", 6000);
  s = await shown(p8);
  assert.equal(s.scrollTop, s.overflow, `8. the box rests at its end, where the user wheeled it (scrollTop ${s.scrollTop} of ${s.overflow}; the page has not been told yet)`);
  shortTop.redraw(appScreen(12).concat(Array(63).fill("")));
  await delay(500);
  s = await shown(p8);
  assert.equal(s.scrollTop, s.overflow, `8. a frame before the scroll event: the box stays at its end, not dragged back to the pin (scrollTop ${s.scrollTop} of ${s.overflow})`);
  await p8.eval(() => window.removeEventListener("scroll", window.__holdScroll, true));
  // (the scroll the hold swallowed is not told twice; the next one is) a notch up, then down to the end again: the box
  // is the user's, off its pin, and the button says where the pin is
  await p8.wheel(at8, -100);
  await until(async () => { const now = await shown(p8); return now.gap > 0 && now.jump; }, "8. a notch up: the button is offered, the box is off its pin", 6000);
  await p8.wheel(at8, 2000);
  await until(async () => { const now = await shown(p8); return now.gap <= 1 && now.jump; }, "8. down to the end again: the user's place, the button offered", 6000);
  s = await shown(p8);
  assert.equal(s.scrollTop, s.overflow, `8. at its end, where the user wheeled it (scrollTop ${s.scrollTop} of ${s.overflow})`);
  assert.equal(leasesOf(shortTop.tui), 0, "8. no lease for any of it");
  // More room (a shorter page): a box at its end goes to the new end — still the user's place, still not the pin.
  await p8.viewport({ width: 1280, height: 600 });
  await until(async () => { const now = await shown(p8); return now.rowCount === 75 && now.overflow > s.overflow + 40 && now.gap <= 1; }, "8. a shorter page: the box is at its end still", 12000);
  s = await shown(p8);
  assert.equal(s.scrollTop, s.overflow, `8. at the new end (scrollTop ${s.scrollTop} of ${s.overflow})`);
  assert.equal(s.jump, true, "8. and the button is still offered: the pin is above");
  // The room grown under the box with no fit since (xterm's rows are drawn a frame late): the end the user reaches
  // is not the end the box was left on, and it is still the user's move.
  await p8.eval((boxSel) => { const xterm = document.querySelector(boxSel).parentElement.querySelector(".xterm"); xterm.style.height = `${xterm.getBoundingClientRect().height + 60}px`; }, SCROLLER);
  const grown8 = await shown(p8);
  assert.ok(grown8.overflow > s.overflow + 50, `8. the room grew under the box (${s.overflow} → ${grown8.overflow} px of range)`);
  await p8.wheel(at8, 2000);
  await until(async () => { const now = await shown(p8); return now.gap <= 1 && now.jump; }, "8. wheeled down to the box's end, under the blank rows", 6000);
  s = await shown(p8);
  assert.equal(s.scrollTop, s.overflow, `8. the box rests at its end, where the user wheeled it (scrollTop ${s.scrollTop} of ${s.overflow})`);
  assert.equal(s.jump, true, "8. Jump-to-bottom is offered: the pane's last line is above, out of view");
  // a shorter page then (more range): the box goes to the new end
  await p8.viewport({ width: 1280, height: 500 });
  await until(async () => { const now = await shown(p8); return now.rowCount === 75 && now.overflow > grown8.overflow + 40 && now.gap <= 1; }, "8. a shorter page: the box is at its end still", 12000);
  s = await shown(p8);
  assert.equal(s.jump, true, "8. and the button is still offered: the pin is above");
  // a taller page then (less range): the fit takes the box to the new end, and the scroll event that causes is not
  // mistaken for the browser cutting the box's room away (that would put it on its pin: a jump the user did not make)
  await p8.viewport({ width: 1280, height: 700 });
  await until(async () => { const now = await shown(p8); return now.rowCount === 75 && now.overflow < grown8.overflow - 40 && now.gap <= 1; }, "8. a taller page: the box is still at its end", 12000);
  s = await shown(p8);
  assert.equal(s.scrollTop, s.overflow, `8. at the new end (scrollTop ${s.scrollTop} of ${s.overflow})`);
  assert.equal(s.jump, true, "8. the button is still offered: the box is at its end, not on its pin");
  await p8.viewport({ width: 1280, height: 600 });

  // The pane redraws while observed, as a live TUI does (measured on the live Herdr 2026-12-19: the same 89-row pane
  // showed a full screen, then one with text down to row 26 only): a box on its pin follows the text both ways.
  // 11. short -> full: down to the grid's end again.
  const full = await desk.page(`${follow.app.url}/`, { width: 1280, height: 600 });
  await until(() => follow.tui.attachOpens.length === 1, "11. attached");
  await until(async () => (await shown(full)).lastTextRow === 11, "11. the short screen is drawn", 12000);
  await until(async () => { s = await shown(full); return s.rowCount === 75 && s.font === 7 && s.scrollTop <= 1 && s.lastTextRow === 11; }, "11. resting on row 12", 12000);
  follow.redraw(appScreen(75));
  await until(async () => { const now = await shown(full); return now.lastTextRow === 74 && now.gap <= 1; }, "11. the full screen came: the box followed it down to the end", 12000);
  s = await shown(full);
  assert.equal(s.jump, false, "11. no Jump-to-bottom at the end");
  assert.equal(leasesOf(follow.tui), 0, "11. no lease");
  // 12. full -> short: back up to row 12, on its own.
  follow.redraw(appScreen(12).concat(Array(63).fill("")));
  await until(async () => { const now = await shown(full); return now.lastTextRow === 11 && now.scrollTop <= 1 && !now.jump; }, "12. the short screen came back: the box followed it up to row 12", 12000);
  s = await shown(full);
  assert.ok(s.textBottom <= s.frameBottom + 1, "12. row 12 in view");
  assert.equal(leasesOf(follow.tui), 0, "12. no lease");
  // 13. a box the user scrolled up is not dragged back by the pane's next frames.
  follow.redraw(appScreen(75));
  await until(async () => { const now = await shown(full); return now.lastTextRow === 74 && now.gap <= 1 && !now.jump; }, "13. the full screen again: at the end", 12000);
  const atF = await centre(full);
  await full.wheel(atF, -100);
  await until(async () => { const now = await shown(full); return now.gap > 64 && now.jump; }, "13. scrolled up: the button shows");
  const before13 = await shown(full);
  follow.redraw(appScreen(75).map((line, i) => (i === 2 ? "ROW-03 changed by the app" : line)));
  follow.redraw(appScreen(75));
  await delay(600);
  s = await shown(full);
  assert.equal(s.scrollTop, before13.scrollTop, `13. the box stays where the user left it (scrollTop ${before13.scrollTop} before, ${s.scrollTop} after two frames)`);
  assert.equal(s.jump, true, "13. and the button is still offered");

  // 9. text down to row 60: the box rests on that row's end, above the grid's blank tail.
  const p9 = await desk.page(`${shortMid.app.url}/`, { width: 1280, height: 600 });
  await until(() => shortMid.tui.attachOpens.length === 1, "9. attached");
  await until(async () => { s = await shown(p9); return s.rowCount === 75 && s.font === 7 && s.lastTextRow === 59 && s.textBottom > 0; }, "9. 75 rows at the floor, the text down to row 60, drawn", 12000);
  assert.ok(s.overflow > 0, `9. the grid overflows the box (${s.overflow} px)`);
  assert.ok(s.scrollTop > 0, `9. the box is scrolled down to the text (scrollTop ${s.scrollTop})`);
  assert.ok(s.scrollTop < s.overflow - 1, `9. but not to the grid's end: fifteen blank rows (135 px) stay under the box (${s.scrollTop} of ${s.overflow})`);
  const under = s.frameBottom - s.textBottom;
  assert.ok(under >= 3 && under < s.cell + 3, `9. row 60's end is at the bottom of the box, the tail padding under it (${Math.round(under * 10) / 10} px of a ${s.cell} px row)`);
  assert.equal(s.jump, false, "9. no Jump-to-bottom");
  assert.equal(leasesOf(shortMid.tui), 0, "9. no lease");
  await shot(p9, "observed-short60-desk-1280x600.png");

  // 14. the box's room is cut away under a box on its pin, with no frame in between — what xterm's own redraw does
  //     after a re-fit on a real pane (measured 2026-12-19: its rows were drawn a frame late, the box's range went from
  //     309 px to 118, and the scroll event the browser sent for it left the box unpinned for good). The browser moves
  //     the box to the new end and calls it a scroll; nobody scrolled: the box stays on its pin, for the room it has
  //     now, and no button comes over a last line that is in view.
  const p14 = await desk.page(`${cut.app.url}/`, { width: 1280, height: 600 });
  await until(() => cut.tui.attachOpens.length === 1, "14. attached");
  await until(async () => { s = await shown(p14); return s.rowCount === 75 && s.font === 7 && s.lastTextRow === 59 && s.textBottom > 0; }, "14. the pane of step 9, drawn", 12000);
  const before14 = await shown(p14);
  assert.ok(before14.scrollTop > 0 && before14.scrollTop < before14.overflow - 1, `14. on its pin, above the blank tail (scrollTop ${before14.scrollTop} of ${before14.overflow})`);
  // No snapshot, so no fit the page starts on its own (it re-fits about once a second as snapshots come in): the
  // box's state is exactly what the steps below make of it.
  cut.holdSnapshots();
  // a frame in flight would put the box on its pin itself: the cut is made once the pane has been quiet for a while
  let framesBefore14 = cut.frames();
  for (let i = 0; i < 40; i++) { await delay(600); if (cut.frames() === framesBefore14) break; framesBefore14 = cut.frames(); }
  await delay(600);
  assert.equal(cut.frames(), framesBefore14, "14. the pane is quiet");
  framesBefore14 = cut.frames();
  // xterm's own element made shorter: the room shrinks past the pin by 60 px, so the browser has to move the box up
  const cut14 = await p14.eval((boxSel, from) => {
    const scroller = document.querySelector(boxSel).parentElement;
    const xterm = scroller.querySelector(".xterm");
    xterm.style.overflow = "hidden";
    xterm.style.height = `${scroller.clientHeight + from.scrollTop - 60 - parseFloat(getComputedStyle(xterm).paddingBottom)}px`;
    return scroller.scrollHeight - scroller.clientHeight;
  }, SCROLLER, before14);
  assert.equal(Math.round(cut14), before14.scrollTop - 60, `14. the room is cut past the pin: the box's end is 60 px above where the box rests (${Math.round(cut14)}; the box at ${before14.scrollTop})`);
  // the browser moves the box at once and tells the page in the next frame; the box then goes back on its pin
  const pin14 = Math.max(0, before14.scrollTop - 60 - 15 * before14.cell);
  await until(async () => (await shown(p14)).scrollTop === pin14, `14. the box's end came up under it (${before14.scrollTop - 60}): the box went back on its pin (${pin14})`, 6000);
  s = await shown(p14);
  assert.equal(s.scrollTop, pin14, `14. back on its pin for the room it has now: fifteen blank rows (15 × ${s.cell} px) under the text's end (scrollTop ${s.scrollTop}, expected ${pin14})`);
  assert.equal(s.jump, false, "14. no Jump-to-bottom: nobody scrolled");
  assert.equal(cut.frames() - framesBefore14, 0, "14. and no frame came to do it");
  assert.equal(leasesOf(cut.tui), 0, "14. no lease");
  // the room comes back: the box is left where it is until the pane's next frame, which puts it on its pin again
  const room14 = (on) => p14.eval((boxSel, on) => { const xterm = document.querySelector(boxSel).parentElement.querySelector(".xterm"); if (on) { xterm.style.height = ""; xterm.style.overflow = ""; } }, SCROLLER, on);
  await room14(true);
  await delay(300);
  s = await shown(p14);
  assert.equal(s.scrollTop, pin14, `14. the room back, no frame yet: the box stays where it was put (${s.scrollTop})`);
  cut.redraw(appScreen(60).concat(Array(15).fill("")));
  await until(async () => { const now = await shown(p14); return now.scrollTop === before14.scrollTop && !now.jump; }, "14. the pane's next frame: the box on its pin again", 12000);
  s = await shown(p14);
  assert.ok(s.textTop >= s.frameTop - 1 && s.textBottom <= s.frameBottom + 1, `14. row 60 inside the visible box again (${s.textTop}..${s.textBottom} in ${s.frameTop}..${s.frameBottom})`);
  assert.equal(leasesOf(cut.tui), 0, "14. still no lease");
  // 14b. xterm's grid takes a new size a frame after the fit that asked for it (its rows are drawn late; on a real
  //      pane the pin worked out at the fit was 195 px off, and nothing else moved the box). The grid's own box is
  //      watched: once it has its new size, a box on its pin is put on the pin for that size — here the rows are made
  //      shorter under the same 75 rows, so the fifteen blank rows under the text take less room and the pin moves down.
  const shorter14 = await p14.eval((paneSel, boxSel) => {
    const screen = document.querySelector(paneSel).querySelector(`${boxSel} .xterm-screen`);
    const scroller = document.querySelector(boxSel).parentElement;
    const was = screen.getBoundingClientRect().height;
    screen.style.overflow = "hidden";
    screen.style.height = `${was - 60}px`;
    return { was, overflow: scroller.scrollHeight - scroller.clientHeight };
  }, PANE, SCROLLER);
  const pin14b = Math.max(0, shorter14.overflow - 15 * (shorter14.was - 60) / 75);
  await until(async () => Math.abs((await shown(p14)).scrollTop - pin14b) <= 1, `14b. the grid's new size: the box on the pin for it (${Math.round(pin14b)} px down, was ${before14.scrollTop})`, 6000);
  assert.equal((await shown(p14)).jump, false, "14b. no button: the box is on its pin");
  await p14.eval((paneSel, boxSel) => { const screen = document.querySelector(paneSel).querySelector(`${boxSel} .xterm-screen`); screen.style.height = ""; screen.style.overflow = ""; }, PANE, SCROLLER);
  await until(async () => (await shown(p14)).scrollTop === before14.scrollTop, `14b. the grid's size back: the pin back (${before14.scrollTop})`, 6000);
  // 15. the same cut under a box the user had moved: the browser puts it at the box's end, and that is not the pin —
  //     the box does not pretend it is. It rests there, off its pin, the button offered; the button puts it back.
  const at14 = await centre(p14);
  await p14.wheel(at14, 2000);
  await until(async () => { const now = await shown(p14); return now.gap <= 1 && now.jump; }, "15. wheeled down to the end: off its pin, the button offered", 6000);
  await p14.wheel(at14, -100);
  await until(async () => { const now = await shown(p14); return now.jump && now.gap > 1 && now.gap < 160; }, "15. a notch up from the end", 6000);
  const scrolled15 = await shown(p14);
  const fits15 = cut.events.filter((e) => e.kind === "resize").length;
  await p14.eval((boxSel, from) => {
    const scroller = document.querySelector(boxSel).parentElement;
    const xterm = scroller.querySelector(".xterm");
    xterm.style.overflow = "hidden";
    xterm.style.height = `${scroller.clientHeight + from.scrollTop - 60 - parseFloat(getComputedStyle(xterm).paddingBottom)}px`;
  }, SCROLLER, scrolled15);
  // (the browser moves the box at once and tells the page in the next frame; a scroll that is a scroll leaves no
  // other trace, so the box is read again once that frame is over)
  await until(async () => (await shown(p14)).scrollTop === scrolled15.scrollTop - 60, `15. the box's place was cut away (${scrolled15.scrollTop} → ${scrolled15.scrollTop - 60}): the browser put it at the box's end`, 6000);
  await delay(500);
  s = await shown(p14);
  assert.equal(s.scrollTop, scrolled15.scrollTop - 60, `15. and it stays there: not snapped to its pin (${scrolled15.scrollTop - 60})`);
  assert.equal(s.jump, true, "15. off its pin: the button is offered");
  assert.equal(cut.events.filter((e) => e.kind === "resize").length, fits15, `15. (no fit of the page's own came between the notch and the cut: ${fits15})`);
  assert.equal(leasesOf(cut.tui), 0, "15. no lease");
  await p14.click('[data-testid="workbench-jump-bottom"]');
  const pin15 = Math.max(0, scrolled15.scrollTop - 60 - 15 * scrolled15.cell);
  await until(async () => { const now = await shown(p14); return now.scrollTop === pin15 && !now.jump; }, `15. the button puts it back on its pin, for the room it has now (${pin15})`, 6000);
  await room14(true);
  cut.releaseSnapshots();

  // ---- phone, coarse pointer: a 60-row pane at the phone's floor ----
  const pp = await phone.page(`${mobile.app.url}/`, { width: 390, height: 844 });
  await until(() => mobile.tui.attachOpens.length === 1, "phone: attached");
  assert.equal(mobile.tui.attachOpens[0].params.rows, 60, "phone: Herdr is asked for 60 rows");
  await until(async () => (await shown(pp)).rowCount === 60, "phone: 60 rows in xterm", 12000);
  await until(() => lastRowIsInput(pp), "phone: the input box is in the page", 12000);
  s = await shown(pp);
  assert.equal(s.font, 9, `phone: the phone's floor, 9 px (got ${s.font})`);
  assert.ok(s.gap <= 1, `phone: pinned to the bottom (gap ${s.gap})`);
  assert.ok(s.lastTop >= s.frameTop - 1 && s.lastBottom <= s.frameBottom + 1, "phone: row 60 inside the visible box");
  assert.equal(s.sideScroll, 0, "phone: no sideways scroll");
  assert.equal(leasesOf(mobile.tui), 0, "phone: no lease");
  await shot(pp, "observed-60-phone-390x844.png");

  // 10. the phone, the live pane's shape: 89 rows, text down to row 26 (the rest of the bottom was drawn outside the
  //     phone's columns): the box rests on row 26, at its top, not on the 63 blank rows under it.
  const p10 = await phone.page(`${mobileShort.app.url}/`, { width: 390, height: 844 });
  await until(() => mobileShort.tui.attachOpens.length === 1, "10. attached");
  assert.equal(mobileShort.tui.attachOpens[0].params.rows, 89, "10. Herdr is asked for 89 rows");
  await until(async () => { s = await shown(p10); return s.rowCount === 89 && s.font === 9 && s.lastTextRow === 25 && s.textBottom > 0; }, "10. 89 rows at the phone's floor, the text down to row 26, drawn", 12000);
  assert.ok(s.overflow > 0, `10. the grid overflows the box (${s.overflow} px)`);
  assert.ok(s.scrollTop <= 1, `10. the box rests on row 26 — its top — not on the blank rows under it (scrollTop ${s.scrollTop} of ${s.overflow})`);
  assert.ok(s.textTop >= s.frameTop - 1 && s.textBottom <= s.frameBottom + 1, `10. row 26 inside the visible box (${s.textTop}..${s.textBottom} in ${s.frameTop}..${s.frameBottom})`);
  assert.equal(s.jump, false, "10. no Jump-to-bottom");
  assert.equal(leasesOf(mobileShort.tui), 0, "10. no lease");
  await shot(p10, "observed-short-phone-390x844.png");

  for (const p of [page, p6, p7, p8, p9, pp, p10, full, p14]) assert.deepEqual(await p.err(), [], "no page errors");
  for (const p of [page, p6, p7, p8, p9, pp, p10, full, p14]) assert.deepEqual(await p.eval(() => [...document.querySelectorAll("[data-frames-lost]")].map((pane) => `${pane.tagName}#${pane.id}:${pane.dataset.framesLost}`)), [], "no frame was lost to xterm (whole-screen: a pane counts what it could not draw)");
  console.log("observed-pane ok");
} finally {
  await desk.close();
  await phone.close();
  for (const app of apps) await app.close();
}
