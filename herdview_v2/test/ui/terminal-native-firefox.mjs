// Matrix row `terminal-native` (ticket 12): browser input against the PTY with a REAL Herdr TUI attached to the same
// disposable session (a private tmux server runs `herdr` at 126x42). Only a /tmp/hv-real.* fixture, never a live session.
//   node test/ui/terminal-native-firefox.mjs <build> /tmp/hv-real.XXXXXX <herdr-bin>   (or `npm run verify -- --real --only terminal-native`)
// What it proves through v2's DOM (scripts/testids.ts; `data-native-lease` is the frozen attach layer's own report):
//  - opened from the Explorer, both panes of a Herdr split are observed: the TUI keeps each PTY at its own size, and
//    each pane is DRAWN with its PTY's own rows (spec 2026-12-18-herdview-v2-observed-pane 01: Herdr answers an observer
//    with the top-left part of the real screen at the size asked for, so the ask is the pane's rows, never the box's);
//    a pane taller than its box (a 1200x430 page) keeps its rows at the 7 px floor, scrolls in its box pinned to its
//    last row that shows something (the prompt's), which is in view, the PTY untouched; and a tap lands inside the
//    visible part;
//  - a real click leases one pane: its PTY takes the browser's grid (stty size = the rows and columns xterm draws) and
//    the sibling stays the TUI's; clicking the sibling moves the lease and hands the first PTY back to the TUI;
//  - the xterm grid sits inside the pane's padding on every side;
//  - real keys in the leased pane reach the PTY once, and the attached TUI (tmux capture-pane) draws the same output;
//  - a real divider drag moves Herdr's split: the observed PTY follows the TUI's new layout, never the browser's grid;
//    the drag takes the focus to the divider (a focusable separator), so the right pane is observed after it and a click
//    leases its narrower box; a smaller viewport refits the leased PTY;
//  - real wheel over the leased pane scrolls Herdr's scrollback (offset_from_bottom > 0, the sibling stays at 0) and
//    back; Page Up / Page Down on a plain foreground program scroll Herdr itself;
//  - at 390 px: an observed pane keeps the TUI's PTY size, a tap leases it to the phone's grid, a slow touch drag reads
//    earlier output; a hidden page releases the lease to the TUI, coming back to the still-focused terminal leases it again.
// v2 draws Herdr's split at 390 px as it does at 1440 (v1 showed one pane there); the phone steps run on the left pane.
// Shots: tickets/12-shots/terminal-native-*.png.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { NdjsonClient } from "../../adapter/index.ts";
import { TESTID } from "../../scripts/testids.ts";
import { startRealApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const [, scratch, bin] = process.argv.slice(2);
if (!/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(scratch ?? "") || !bin) throw new Error("Pass build, disposable fixture directory and Herdr binary");
const socket = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
assert.ok((await stat(socket)).isSocket());
for (const [name, dir] of [["XDG_CONFIG_HOME", "config"], ["XDG_STATE_HOME", "state"], ["XDG_DATA_HOME", "data"]]) {
  process.env[name] = join(scratch, dir);
  await mkdir(process.env[name], { recursive: true });
}
const W = TESTID.workbench;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/12-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

const api = new NdjsonClient(socket);
const snapshot = async () => { const result = await api.request("session.snapshot", {}); return result.snapshot ?? result; };
const tmuxSocket = join(scratch, `native-ui-${process.pid}.sock`);
const tmux = (...args) => execFileSync("tmux", ["-S", tmuxSocket, "-f", "/dev/null", ...args], { timeout: 4000, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, XDG_CONFIG_HOME: join(scratch, "config") } });
const step = async (name, body) => { await body(); console.log(`ok - ${name}`); };

let app, browser, space, tuiStarted = false;
try {
  app = await startRealApp({ backends: ["tui"], tuiSocketPath: socket, tuiTerminalBin: bin, log: (line) => { if (process.env.HV_SUITE_LOG) console.log("[core]", line); } });
  const label = `Native resize fixture ${Date.now()}`;
  // Herdr 0.9.5 starts empty; the suite owns this space and all its tabs.
  space = (await api.request("workspace.create", { label: "fixture", cwd: scratch })).workspace.workspace_id;
  await api.request("tab.create", { workspace_id: space, label, focus: true });
  const tab = (await snapshot()).tabs.find((t) => t.label === label).tab_id;
  const left = (await snapshot()).panes.find((p) => p.tab_id === tab).pane_id;
  await api.request("pane.split", { target_pane_id: left, direction: "right", focus: false });
  const right = (await snapshot()).panes.find((p) => p.tab_id === tab && p.pane_id !== left).pane_id;
  // A real Herdr TUI client, 126x42, on the disposable session only: it owns the panes' sizes until the browser's user focuses one.
  tmux("new-session", "-d", "-x", "126", "-y", "42", "-e", `HERDR_SOCKET_PATH=${socket}`, "-e", `XDG_CONFIG_HOME=${join(scratch, "config")}`, "-e", "HERDR_ENV=", "-e", `HOME=${scratch}`, "-c", scratch, bin);
  tuiStarted = true;
  await sleep(2500);
  browser = await firefox();
  const page = await browser.page(`${app.url}/agents`, { width: 1440, height: 900 });

  const pane = (paneId) => `${id(W.pane)}[data-key="tui:${paneId}"]`;
  const leaseOf = (paneId) => page.eval((sel) => document.querySelector(`${sel} [data-native-lease]`)?.dataset.nativeLease ?? "none", pane(paneId));
  const untilLeases = (want, what) => page.until((a, b, l, r) => [a, b].map((sel) => document.querySelector(`${sel} [data-native-lease]`)?.dataset.nativeLease ?? "none").join() === [l, r].join(),
    what, 8000, pane(left), pane(right), ...want).catch(async (error) => { throw new Error(`${error.message}: ${await leaseOf(left)},${await leaseOf(right)}`); });
  // A point in the grid; `dy` counts from the top of what is VISIBLE of it (an observed pane taller than its box is
  // scrolled inside the box, so its grid starts above the pane).
  const screenPoint = (sel, dx = null, dy = null) => page.eval((sel, dx, dy) => {
    const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect();
    const scroller = document.querySelector(`${sel} [data-testid="herdr-native-terminal"]`)?.parentElement?.getBoundingClientRect();
    const top = scroller ? Math.max(r.top, scroller.top) : r.top;
    const bottom = scroller ? Math.min(r.bottom, scroller.bottom) : r.bottom;
    return { x: dx === null ? r.left + r.width / 2 : r.left + dx, y: dy === null ? top + (bottom - top) / 2 : top + dy };
  }, sel, dx, dy);
  const drawnGrid = (sel) => page.eval((sel) => {
    const rows = [...document.querySelectorAll(`${sel} .xterm-rows > div`)];
    return [rows.length, Math.max(...rows.map((row) => row.textContent.length))];
  }, sel);
  // The grid inside the pane's padding on every side. An observed pane taller than its box (ticket 01) runs past the
  // bottom into the box's scroll, so the bottom is measured to the last row that is in view, not to the grid's end.
  const padding = (sel) => page.eval((sel) => {
    const outer = document.querySelector(sel).getBoundingClientRect();
    const screen = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect();
    const scroller = document.querySelector(`${sel} [data-testid="herdr-native-terminal"]`)?.parentElement;
    const inView = scroller ? Math.min(screen.bottom, scroller.getBoundingClientRect().bottom) : screen.bottom;
    return [screen.left - outer.left, screen.top - outer.top, outer.right - screen.right, outer.bottom - inView].map((px) => Math.round(px * 10) / 10);
  }, sel);
  const command = (paneId, text) => api.request("pane.send_input", { pane_id: paneId, text, keys: ["Enter"] });
  // The PTY's size straight from the kernel: works while the page is hidden and the renderer is paused.
  const ptySize = (paneId) => {
    const info = JSON.parse(execFileSync(bin, ["pane", "process-info", "--pane", paneId], { env: { ...process.env, HERDR_SOCKET_PATH: socket }, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
    const tty = execFileSync("ps", ["-o", "tty=", "-p", String(info.result.process_info.shell_pid)], { encoding: "utf8" }).trim();
    return execFileSync("stty", ["-F", `/dev/${tty}`, "size"], { encoding: "utf8" }).trim().split(/\s+/).map(Number);
  };
  const ptyBecomes = async (paneId, matches, what) => {
    let grid;
    for (let n = 0; n < 50; n++) {
      grid = ptySize(paneId);
      if (matches(grid)) return grid;
      await sleep(150);
    }
    assert.fail(`${what}: last PTY size ${grid} did not match`);
  };
  /** The observed pane's PTY is at the rows Herdr reports for it (it takes a moment after a release). */
  const untilOwnRows = async (paneId) => {
    let seen;
    for (let n = 0; n < 50; n++) {
      const rows = (await snapshot()).panes.find((p) => p.pane_id === paneId)?.scroll?.viewport_rows;
      seen = rows;
      if (rows !== undefined && ptySize(paneId)[0] === rows) return rows;
      await sleep(150);
    }
    assert.fail(`the observed pane did not take Herdr's own rows (${seen})`);
  };
  const screen = (sel, marker) => document.querySelector(`${sel} .xterm-rows`)?.textContent.includes(marker);
  const offset = async (paneId) => (await snapshot()).panes.find((p) => p.pane_id === paneId).scroll?.offset_from_bottom ?? 0;

  let tuiSize, leasedRight, after;
  await step("the Explorer opens the split; both panes observed, each PTY at the TUI's size", async () => {
    const row = await page.until((space, paneId) => {
      const suffix = `\x1F${encodeURIComponent(`tui:${paneId}`)}`;
      return [...document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="p:"]')].some((el) => el.dataset.id.endsWith(suffix));
    }, "the fixture pane in the Explorer", 15000, space, left);
    assert.ok(row);
    await page.eval((paneId) => {
      const suffix = `\x1F${encodeURIComponent(`tui:${paneId}`)}`;
      [...document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="p:"]')].find((el) => el.dataset.id.endsWith(suffix)).querySelector("button, .ui-tvc__row").click();
    }, left);
    await page.until(() => location.pathname.startsWith("/w") || location.pathname === "/", "the Workbench opened", 10000);
    await page.until((a, b) => [a, b].every((sel) => !!document.querySelector(`${sel} [data-testid="workbench-pane-terminal"][data-live] .xterm-rows`)), "both native panes live", 15000, pane(left), pane(right));
    await untilLeases(["observe", "observe"], "both panes open observed");
    tuiSize = [ptySize(left), ptySize(right)];
    // The TUI is 126x42: its two side-by-side panes share its width, less borders.
    assert.ok(tuiSize.every(([rows, cols]) => rows < 42 && cols < 63), `the TUI's own pane sizes: ${JSON.stringify(tuiSize)}`);
    // Spec 2026-12-18-herdview-v2-observed-pane 01: an observed pane is drawn with its PTY's own rows — Herdr's
    // answer to an observer is cropped to whatever was asked for.
    for (const [index, paneId] of [left, right].entries()) {
      const [drawnRows] = await drawnGrid(pane(paneId));
      assert.equal(drawnRows, tuiSize[index][0], `${paneId} is drawn with its PTY's ${tuiSize[index][0]} rows`);
    }
    for (const paneId of [left, right]) {
      const px = await padding(pane(paneId));
      assert.ok(px.every((value, side) => value >= [5, 3, 5, 3][side]), `the grid sits inside the padding of ${paneId}: ${px}`);
    }
  });

  await step("a real click leases one pane: its PTY takes the drawn grid, the sibling stays the TUI's; focus moves the lease", async () => {
    await page.clickAt(await screenPoint(pane(left)));
    await untilLeases(["control", "observe"], "the click leases the left pane");
    const grid = await drawnGrid(pane(left));
    const leased = await ptyBecomes(left, ([rows, cols]) => rows === grid[0] && cols === grid[1], "the left PTY takes the drawn grid");
    assert.deepEqual(ptySize(right), tuiSize[1], "the right pane is still the TUI's");
    assert.notDeepEqual(leased, tuiSize[0], "the left pane took the browser's grid");
    await page.clickAt(await screenPoint(pane(right)));
    await untilLeases(["observe", "control"], "focus moves: left released, right leased");
    const released = await ptyBecomes(left, (g) => g.join() === tuiSize[0].join(), "the left PTY goes back to the TUI");
    const rightGrid = await drawnGrid(pane(right));
    leasedRight = await ptyBecomes(right, ([rows, cols]) => rows === rightGrid[0] && cols === rightGrid[1], "the right PTY takes the drawn grid");
    console.log(`  lease: TUI ${tuiSize.map((g) => g.join("x")).join(" / ")}; click left -> ${leased.join("x")}; click right -> left ${released.join("x")}, right ${leasedRight.join("x")}`);
    writeFileSync(new URL("terminal-native-1440.png", SHOTS), await page.screenshot());
  });

  await step("typed input: real keys in the leased pane reach the PTY once, and the attached Herdr TUI draws the output too", async () => {
    const stamp = `NATIVE_TYPED_${Date.now() % 100000}`;
    await page.eval((sel) => document.querySelector(`${sel} textarea.xterm-helper-textarea`).focus(), pane(right));
    for (const ch of `echo ${stamp}`) { await page.key(ch === " " ? "\uE00D" : ch); await sleep(60); }
    await page.key("\uE007");
    await page.until((sel, out) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.trim() === out), "the output in the browser", 8000, pane(right), stamp);
    const drawn = (await page.eval((sel) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].map((row) => row.textContent), pane(right))).join("\n");
    assert.equal(drawn.split(`echo ${stamp}`).length - 1, 1, "the line was typed once");
    let tuiScreen = "";
    for (let n = 0; n < 40 && !tuiScreen.includes(stamp); n++) { tuiScreen = tmux("capture-pane", "-p").toString(); await sleep(100); }
    assert.ok(tuiScreen.split("\n").some((line) => line.includes(stamp) && !line.includes("echo")), "the Herdr TUI in tmux draws the same output");
    await untilLeases(["observe", "control"], "typing kept the lease");
  });

  await step("a divider drag: Herdr's split moves, the observed PTY follows the TUI's layout, a leased one its drawn grid", async () => {
    const start = await page.eval((sel, right) => { const box = document.querySelector(sel).getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2, rightWidth: document.querySelector(right).getBoundingClientRect().width, areaWidth: document.querySelector('[data-testid="workbench-area"]').getBoundingClientRect().width }; }, id(W.divider), pane(right));
    await page.drag(start, { x: start.x + 130, y: start.y }, { held: async () => {
      const edge = await page.eval((sel) => document.querySelector(sel).getBoundingClientRect().right, pane(left));
      // The preview snaps the split to 1% of the area (`dragRatio`, ui/workbench/s5.ts — v1's behaviour, kept), so the edge
      // rests within half a step of the pointer: 4.2 px in an 834 px area. Measured 2026-12-18: 3.43 px (65.59% -> 66%).
      const halfStep = start.areaWidth * 0.005;
      assert.ok(Math.abs(edge - start.x - 130) <= halfStep + 0.5, `the left pane's edge follows the held pointer to within the split's 1% step: ${edge} vs ${start.x + 130} (half a step ${Math.round(halfStep * 10) / 10} px)`);
    } });
    // The divider is a focusable separator (arrow keys move it): pressing it takes the focus from the terminal, so the
    // right pane is observed after the drag and its PTY is the TUI's again. A click on it leases the narrower box.
    await page.until((sel, before) => document.querySelector(sel).getBoundingClientRect().width < before - 100, "the browser draws Herdr's new split", 8000, pane(right), start.rightWidth);
    const leaseAfterDrag = await leaseOf(right);
    await page.clickAt(await screenPoint(pane(right)));
    await untilLeases(["observe", "control"], "a click leases the right pane after the drag");
    const grid = await drawnGrid(pane(right));
    const narrower = await ptyBecomes(right, ([rows, cols]) => rows === grid[0] && cols === grid[1], "the leased right PTY equals its narrower drawn grid");
    assert.ok(narrower[1] <= leasedRight[1] - 10, `the right PTY narrowed with its box: ${leasedRight[1]} -> ${narrower[1]}`);
    // The drag also moved Herdr's own split (layout.set_split_ratio): the observed left pane takes the TUI's new layout,
    // wider than before but never the browser's grid (well over 70 columns here).
    after = await ptyBecomes(left, ([rows, cols]) => rows === tuiSize[0][0] && cols > tuiSize[0][1] && cols < 70, "the observed left PTY follows the TUI's new layout");
    await page.viewport({ width: 1200, height: 770 });
    const smaller = await ptyBecomes(right, ([rows, cols]) => rows < narrower[0] && cols < grid[1], "a smaller viewport refits the leased PTY");
    console.log(`  drag: right lease after the drag "${leaseAfterDrag}"; right ${leasedRight[1]} -> ${narrower[1]} cols, observed left ${tuiSize[0][1]} -> ${after[1]} (TUI layout); viewport 1200x770 -> right ${smaller.join("x")}`);
  });

  await step("wheel and Page Up / Page Down scroll Herdr itself on the leased pane; the sibling is untouched", async () => {
    await command(left, "for i in $(seq 1 160); do printf 'NATIVE_%03d\\n' \"$i\"; done");
    await page.clickAt(await screenPoint(pane(left), 32));
    await untilLeases(["control", "observe"], "the click leases the left pane again");
    await page.until(screen, "live output", 8000, pane(left), "NATIVE_160");
    const point = await screenPoint(pane(left), 32);
    for (let i = 0; i < 3; i++) await page.wheel(point, -320);
    await page.until((sel) => /NATIVE_0\d\d/.test(document.querySelector(`${sel} .xterm-rows`).textContent) && !document.querySelector(`${sel} .xterm-rows`).textContent.includes("NATIVE_160"), "the wheel shows older lines", 8000, pane(left));
    const scrolled = await offset(left);
    assert.ok(scrolled > 0, `Herdr scrolled the left pane: ${scrolled}`);
    assert.equal(await offset(right), 0, "the sibling is not scrolled");
    for (let i = 0; i < 4; i++) await page.wheel(point, 320);
    await page.until(screen, "wheel down returns to live", 8000, pane(left), "NATIVE_160");
    assert.equal(await offset(left), 0);
    // A plain foreground program for Page Up/Down: an interactive shell can turn on application-cursor mode at its
    // prompt, where Herdr forwards the keys instead of scrolling.
    await command(left, "printf '\\033[?1lNATIVE_PAGING\\n'; sleep 30");
    await page.until(screen, "a plain foreground program for paging", 6000, pane(left), "NATIVE_PAGING");
    await page.eval((sel) => {
      const input = document.querySelector(`${sel} textarea.xterm-helper-textarea`);
      input.focus();
      if (input !== document.activeElement || input.readOnly) throw new Error("the native terminal has no writable keyboard focus");
    }, pane(left));
    await page.key(""); // Page Up
    await page.until((sel) => !document.querySelector(`${sel} .xterm-rows`).textContent.includes("NATIVE_160"), "Page Up shows earlier output", 6000, pane(left));
    assert.ok(await offset(left) > 0, "Herdr scrolled on Page Up");
    await page.key(""); // Page Down
    await page.until(screen, "Page Down returns to live", 6000, pane(left), "NATIVE_160");
    assert.equal(await offset(left), 0);
    console.log(`  scroll: wheel offset ${scrolled} -> 0, Page Up/Down through Herdr, sibling 0`);
  });

  await step("a box far shorter than the observed pane: the pane keeps its PTY's rows, the font stops at the floor, the box scrolls pinned to the bottom and the prompt line stays in view", async () => {
    // Spec 2026-12-18-herdview-v2-observed-pane 01 — the owner's case on a real Herdr: a pane whose screen has more
    // rows than the box drawn in. The left pane is leased from the paging step: its program is ended and the pane observed.
    await api.request("pane.send_text", { pane_id: left, text: "\x03" });
    await page.eval((sel) => document.querySelector(sel)?.blur(), `${pane(left)} textarea.xterm-helper-textarea`);
    await untilLeases(["observe", "observe"], "the left pane is observed again (the right was released by the click on the left)");
    // The pane's screen is made a known one at its own rows: a marker on row 33 and the shell's prompt under it, blank
    // rows to the bottom — the owner's case (a program that printed less than a screenful). What the paging step left
    // moved from run to run with the page's size.
    await untilOwnRows(left);
    await command(left, "printf '\\033[2J\\033[H\\033[33;1HNATIVE_TALL\\n'");
    await page.until(screen, "the marker on row 33 of the observed pane", 6000, pane(left), "NATIVE_TALL");
    // The shell's prompt comes a frame after the marker. Waited for, never slept through: measured at concurrency 2
    // (2026-12-19, twice), the prompt's frame came more than 600 ms after the marker's, and a fixed wait read 33.
    await page.until((sel) => { const rows = [...document.querySelectorAll(`${sel} .xterm-rows > div`)]; return rows.length >= 34 && rows[32].textContent.includes("NATIVE_TALL") && rows[33].textContent.trim().length > 0; }, "the marker on row 33 with the shell's prompt under it", 6000, pane(left));
    // Numbers only, never the pane's text: how many rows, which is the last one with something in it, the PTY and Herdr's count.
    const lastTextRow = () => page.eval((sel) => { const rows = [...document.querySelectorAll(`${sel} .xterm-rows > div`)]; return { rows: rows.length, lastRowWithText: rows.findLastIndex((row) => row.textContent.trim()) + 1 }; }, pane(left));
    const textBefore = await lastTextRow();
    console.log("  tall box, before:", JSON.stringify({ ...textBefore, lease: await leaseOf(left) }), "pty", ptySize(left).join("x"), "viewport_rows", (await snapshot()).panes.find((p) => p.pane_id === left).scroll?.viewport_rows);
    assert.equal(textBefore.lastRowWithText, 34, `the marker on row 33 and the prompt under it: the last row with something in it is 34 (got ${textBefore.lastRowWithText})`);
    const before = ptySize(left);
    await page.viewport({ width: 1200, height: 430 });
    // The fit itself, not the room's change a frame before it (measured in Firefox: the box shrinks first, the resize
    // observer's fit comes a frame later), and the pin with it: the font at the desk's floor, the box scrolling, and
    // the pane's last row that shows something inside the box. Measured at concurrency 2: the overflow and the font
    // came first and the box was read at its top — the resting state is what the step asserts, so it waits for it.
    const settleFrom = Date.now();
    await page.until((sel) => {
      const scroller = document.querySelector(`${sel} [data-testid="herdr-native-terminal"]`)?.parentElement;
      if (!scroller || scroller.scrollHeight - scroller.clientHeight <= 0 || getComputedStyle(document.querySelector(`${sel} .xterm-rows`)).fontSize !== "7px") return false;
      const rows = [...document.querySelectorAll(`${sel} .xterm-rows > div`)];
      const prompt = rows.findLast((row) => row.textContent.trim())?.getBoundingClientRect();
      const frame = scroller.getBoundingClientRect();
      return !!prompt && prompt.top >= frame.top - 1 && prompt.bottom <= frame.bottom + 1;
    }, "the pane is taller than its box, the box overflows and rests on the prompt's row", 8000, pane(left));
    console.log(`  tall box: the box rested on the pin ${Date.now() - settleFrom} ms after the page shrank`);
    const grid = await drawnGrid(pane(left));
    assert.equal(grid[0], before[0], `the observed pane is still drawn with its PTY's ${before[0]} rows (got ${grid[0]})`);
    assert.deepEqual(ptySize(left), before, "and the PTY is untouched: the TUI's size");
    const view = await page.eval((sel) => {
      const paneEl = document.querySelector(sel);
      const scroller = paneEl.querySelector('[data-testid="herdr-native-terminal"]').parentElement;
      const rows = [...paneEl.querySelectorAll(".xterm-rows > div")];
      const promptRow = rows.findLastIndex((row) => row.textContent.trim());
      const prompt = rows[promptRow]?.getBoundingClientRect();
      return { font: parseFloat(getComputedStyle(paneEl.querySelector(".xterm-rows")).fontSize), gap: Math.round(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight), overflow: scroller.scrollHeight - scroller.clientHeight,
        promptRow: promptRow + 1, rows: rows.length, cell: prompt?.height ?? 0, promptTop: prompt?.top ?? 0, promptBottom: prompt?.bottom ?? 0, frameTop: scroller.getBoundingClientRect().top, frameBottom: scroller.getBoundingClientRect().bottom, side: scroller.scrollWidth - scroller.clientWidth, lease: paneEl.querySelector("[data-native-lease]")?.dataset.nativeLease, jump: !!document.querySelector('[data-testid="workbench-jump-bottom"]') };
    }, pane(left));
    assert.ok(view.overflow > 0, `the box is shorter than the pane (${view.overflow} px of it below the fold)`);
    assert.equal(view.font, 7, `the font stopped at the desk's floor (${view.font} px)`);
    // The pin is the pane's last row that shows something — the prompt's row: it sits at the bottom of the box, not
    // the blank rows under it if the screen has any (the same law as the fake suite's steps 8 and 9).
    assert.ok(view.promptRow > 0, `a row with the prompt was found in the ${view.rows} drawn`);
    assert.ok(view.promptTop >= view.frameTop - 1 && view.promptBottom <= view.frameBottom + 1, `the prompt's row — the pane's row ${view.promptRow} — is inside the visible box (${view.promptTop}..${view.promptBottom} in ${view.frameTop}..${view.frameBottom})`);
    // The pane's screen is the same one (the same last row with something in it), and the box rests on that row: the five
    // blank rows under the prompt are below the fold — the box's whole range left is them — and under the prompt's
    // row, in the box, xterm's tail padding alone (4 px; measured 2026-12-19).
    assert.equal(view.promptRow, textBefore.lastRowWithText, `the screen is the same through the resize: its last row with something in it is still ${textBefore.lastRowWithText} (got ${view.promptRow})`);
    const under = view.frameBottom - view.promptBottom;
    assert.ok(Math.abs(under - 4) <= 2, `pinned to it: the prompt's row at the bottom of the box with the tail padding under it (${Math.round(under * 10) / 10} px under it; ${view.rows - view.promptRow} blank rows of ${view.cell} px below the fold; gap to the grid's end ${view.gap})`);
    assert.equal(view.gap, (view.rows - view.promptRow) * view.cell, `the range left under the pin is the blank rows' (${view.gap} px)`);
    assert.equal(view.jump, false, "no Jump-to-bottom: the prompt is in view");
    assert.equal(view.side, 0, "no sideways scroll");
    assert.equal(view.lease, "observe", "observed, not leased");
    writeFileSync(new URL("terminal-native-tall.png", SHOTS), await page.screenshot());
    console.log(`  tall box: observed ${before.join("x")} in a 1200x430 page: ${view.overflow} px overflow at ${view.font} px, pinned to the prompt's row ${view.promptRow}, prompt in view`);
    await page.viewport({ width: 1200, height: 770 });
    // Tall again: the box holds the whole pane (the font steps down from the reading size only as far as it needs to).
    await page.until((sel) => { const scroller = document.querySelector(`${sel} [data-testid="herdr-native-terminal"]`)?.parentElement; return scroller && scroller.scrollHeight - scroller.clientHeight <= 0 && document.querySelectorAll(`${sel} .xterm-rows > div`).length === 39; }, "the box is tall again: the whole pane in it", 8000, pane(left));
    assert.equal((await drawnGrid(pane(left)))[0], before[0], "still the PTY's rows");
    assert.deepEqual(ptySize(left), before, "the PTY is still the TUI's");
  });

  await step("390 px: observed keeps the TUI's PTY, a tap leases the phone grid, a slow touch drag scrolls, a hidden page releases, coming back re-leases", async () => {
    await page.eval((sel) => document.querySelector(sel)?.blur(), `${pane(left)} textarea.xterm-helper-textarea`);
    await page.viewport({ width: 390, height: 740 });
    await untilLeases(["observe", "none"], "the phone page observes the selected pane after the blur; a phone shows one pane per screen, as v1 (ticket 11)");
    // The Explorer that was open beside the desk covers the phone with a scrim at 390 px: the user taps the scrim to
    // close it and reach the pane (the shell's panel; an older frame showed a dialog there, closed with Escape — a key
    // that must not go into a terminal). Measured 2026-12-18: with the panel open, a tap on the pane hit `div.ui-as-scrim`.
    const covering = () => page.eval(() => !!document.querySelector("dialog[open], .ui-as-app[data-panel='open']"));
    if (await covering()) {
      const scrim = await page.eval(() => {
        for (const y of [60, 90, 130, 200, 300, 450]) for (const x of [8, 195, 382]) {
          if (document.elementFromPoint(x, y)?.classList.contains("ui-as-scrim")) return { x, y };
        }
        return null;
      });
      assert.ok(scrim, "the Explorer's scrim on the phone");
      await page.clickAt(scrim);
      await page.until(async () => !(await covering()), "the Explorer closed over the phone pane", 6000);
    }
    const observed = await ptyBecomes(left, (g) => g.join() === after.join(), "observing at 390 keeps the TUI's PTY size");
    const px = await padding(pane(left));
    assert.ok(px.every((value, side) => value >= [5, 3, 5, 3][side]), `padding on the phone: ${px}`);
    const tap = await screenPoint(pane(left), 24, 60);
    // The scrim fades out over 300 ms after the panel closes: a tap before that hits the scrim, not the pane
    // (measured 2026-12-18: panel closed, `elementFromPoint` still `div.ui-as-scrim`). Wait until nothing covers it.
    await page.until((sel, point) => { const hit = document.elementFromPoint(point.x, point.y); return !!hit && document.querySelector(sel).contains(hit); }, "nothing covers the phone pane", 6000, pane(left), tap);
    await page.clickAt(tap);
    await untilLeases(["control", "none"], "the tap leases the left pane");
    // The grid is read as it is drawn each time the PTY's size is, never once: the lease's fit can land a frame
    // after the lease's flag (a frame queued in xterm is parsed first — FrameGate), and a grid read before it is the
    // observed one. Measured 2026-12-19: the PTY at the phone's 45×57, a grid read once 39×63.
    let grid; let phone;
    for (let n = 0; n < 50; n++) { grid = await drawnGrid(pane(left)); phone = ptySize(left); if (phone[0] === grid[0] && phone[1] === grid[1]) break; await sleep(150); }
    assert.deepEqual(phone, grid, `the phone's grid on the PTY: the PTY ${phone} for a grid drawn ${grid}`);
    assert.notDeepEqual(phone, observed);
    await api.request("pane.send_text", { pane_id: left, text: "\x03" }); // end the paging step's sleep
    await command(left, "for i in $(seq 1 160); do printf 'PHONE_%03d\\n' \"$i\"; done");
    await page.until(screen, "the burst at 390", 8000, pane(left), "PHONE_160");
    writeFileSync(new URL("terminal-native-390.png", SHOTS), await page.screenshot());
    const touch = await screenPoint(pane(left), 24, 40);
    await page.drag(touch, { x: touch.x, y: touch.y + 360 }, { steps: 63, type: "touch" });
    await page.until((sel) => !document.querySelector(`${sel} .xterm-rows`).textContent.includes("PHONE_160"), "a slow touch drag shows earlier output", 6000, pane(left));
    assert.ok(await offset(left) > 0, "Herdr scrolled on the touch drag");
    for (let i = 0; i < 6; i++) await page.wheel(touch, 320);
    await page.until(screen, "back to the live end", 8000, pane(left), "PHONE_160");
    const other = await page.away();
    await page.until((sel) => document.querySelector(`${sel} [data-native-lease]`)?.dataset.nativeLease === "observe", "a hidden page releases the lease", 8000, pane(left));
    const back = await ptyBecomes(left, (g) => g.join() === after.join(), "the hidden page hands the PTY back to the TUI");
    await page.back(other);
    // Back on the tab with the keyboard still in this terminal: the frozen attach layer counts that as the user's own
    // focus (`visibilitychange` with the textarea active) and leases the pane again; the PTY is the phone's grid again.
    assert.equal(await page.eval((sel) => document.activeElement === document.querySelector(`${sel} textarea.xterm-helper-textarea`), pane(left)), true, "the terminal kept the keyboard");
    await untilLeases(["control", "none"], "coming back to the focused terminal leases it again");
    await ptyBecomes(left, (g) => g.join() === phone.join(), "the PTY is the phone's grid again");
    console.log(`  phone: observed ${observed.join("x")}, tap -> ${phone.join("x")}, hidden -> ${back.join("x")}, back on the tab -> ${phone.join("x")} again`);
  });

  assert.deepEqual(page.err(), [], "no console errors");
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll("[data-frames-lost]")].map((pane) => `${pane.tagName}#${pane.id}:${pane.dataset.framesLost}`)), [], "no frame was lost to xterm (whole-screen: a pane counts what it could not draw)");
  console.log(`Firefox ${browser.ver}: real Herdr 0.9.5 TUI attached (tmux 126x42) in v2: observe/control leases by click, focus, hidden page; PTY = drawn grid; divider drag; wheel, Page Up/Down and touch scrollback in Herdr`);
} finally {
  await browser?.close();
  await app?.close();
  if (tuiStarted) { try { tmux("kill-server"); } catch { /* already gone */ } }
  if (space) {
    for (const { tab_id } of (await snapshot()).tabs.filter((t) => t.workspace_id === space)) {
      if ((await snapshot()).tabs.some((t) => t.tab_id === tab_id)) await api.request("tab.close", { tab_id }).catch(() => {});
    }
    await api.request("workspace.close", { workspace_id: space }).catch(() => {});
    assert.ok(!(await snapshot()).tabs.some((t) => t.workspace_id === space), "native fixture tabs closed");
  }
  api.close?.();
}
