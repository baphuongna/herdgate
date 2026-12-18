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
//   4. a scroll the user made is kept across a resize (the distance to the bottom);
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
const herdrApp = async (paneRows, lines = paneRows ?? 40) => {
  const events = [];
  let leased = false;
  let attached = null;
  /** The app's screen: `lines` lines of text (the input box on the last three of them), blank rows under them. */
  const screenOf = () => { const full = appScreen(lines); return lines >= (paneRows ?? 40) ? full : full.concat(Array((paneRows ?? 40) - lines).fill("")); };
  let screen = screenOf();
  let redraw = () => {};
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
      if (!open) return;
      const asked = tui.resizes.at(-1) ?? open.params;
      const stream = tui.streamOf(open.device, open.params.terminal);
      const source = leased ? screen : screen.slice(0, Math.min(asked.rows, screen.length));
      const lines = [];
      for (let r = 1; r <= asked.rows; r++) lines.push(`\x1b[${r};1H${(source[r - 1] ?? "").slice(0, asked.cols).padEnd(asked.cols)}`);
      stream.push(bytesOf(lines.join("")));
    };
    // The app redraws its screen while the pane is observed (a live TUI does, frame after frame).
    redraw = (lines) => { screen = lines; render(); };
    const openAttach = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await openAttach(device, params, stream); attached = stream; events.push({ kind: "open", cols: params.cols, rows: params.rows }); render(); };
    const resizeAttach = tui.resizeAttach.bind(tui);
    tui.resizeAttach = (device, terminal, cols, rows) => { resizeAttach(device, terminal, cols, rows); events.push({ kind: "resize", cols, rows }); render(); };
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
  return { app, tui: app.tui, events, redraw, holdSnapshots, releaseSnapshots };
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
  const { app, tui, events, redraw, holdSnapshots, releaseSnapshots } = await herdrApp(75);
  const small = await herdrApp(30);
  const unknown = await herdrApp(undefined);
  const mobile = await herdrApp(60);
  const shortTop = await herdrApp(75, 12);
  const shortMid = await herdrApp(75, 60);
  const mobileShort = await herdrApp(89, 26);
  const follow = await herdrApp(75, 12);
  apps.push(app, small.app, unknown.app, mobile.app, shortTop.app, shortMid.app, mobileShort.app, follow.app);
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

  // 4. a scroll the user made is kept across a resize: the distance to the bottom stays.
  await page.wheel(at, -100);
  await until(async () => (await shown(page)).gap > 0, "4. scrolled up");
  const before = await shown(page);
  const colsBefore = tui.resizes.at(-1).cols; // the box's settled width (the open's grid was taken before the layout settled)
  await page.viewport({ width: 1480, height: 600 });
  await until(async () => { const now = await shown(page); return Math.abs(now.gap - before.gap) <= 2 && now.rowCount === 75; }, "4. the same distance to the bottom after the box widened");
  s = await shown(page);
  assert.ok(Math.abs(s.gap - before.gap) <= 2, `4. gap ${before.gap} before, ${s.gap} after`);
  assert.notEqual(tui.resizes.at(-1)?.cols, open.cols, "4. the wider box was asked for (a resize went to Herdr)");
  assert.equal(tui.resizes.at(-1)?.rows, 75, "4. still the pane's rows");
  await page.viewport({ width: 1280, height: 600 });
  // the box is back to its first width and Herdr has been told, before the next gesture (a layout still settling
  // would hand the lease a grid that changes again a frame later).
  await until(async () => (await shown(page)).rowCount === 75 && tui.resizes.at(-1)?.cols === colsBefore, "4. back at 1280");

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
  await p8.wheel(at8, 100);
  await until(async () => (await shown(p8)).scrollTop > 8, "8. a wheel down scrolls the box through the blank rows");
  assert.equal(leasesOf(shortTop.tui), 0, "8. and that was no lease either");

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

  for (const p of [page, p6, p7, p8, p9, pp, p10, full]) assert.deepEqual(await p.err(), [], "no page errors");
  console.log("observed-pane ok");
} finally {
  await desk.close();
  await phone.close();
  for (const app of apps) await app.close();
}
