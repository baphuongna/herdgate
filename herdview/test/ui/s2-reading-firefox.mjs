// node test/ui/s2-reading-firefox.mjs <isolated build>
// Slice S2's reading path on the TUI mirror at a phone viewport (390×740), in `scope: read`: A05 fold
// of a 200-column screen (and back to the pane's own width), A15 History 2000 with its render time,
// A20 a link opening a new tab with `noopener`, A23 the accessibility tree carrying a row's text,
// A17 a touch drag on the live grid, A18 pinch → `s2.fontSize`, A27 cursor shape and blink, A19 font
// family and line height.
// Every one of those is a local reading: the test asserts the pane is never written, resized or
// focused (no `pane.send_*`, no `pane.resize`, no `attach.*` at all) and never asks for a new method.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { bytesOf, FakeBackend, until } from "../helpers.ts";
import { historyLinesFor } from "../../src/lib/client/read-options.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));

/** A pane whose rows are 200 columns wide: the fold has real work to do on a 390 px viewport. */
const WIDE = Array.from({ length: 40 }, (_, i) => {
  const head = i === 3 ? `row ${i + 1} https://example.test/wide` : `row ${i + 1} ${"=".repeat(20)}`;
  return `${head} ${String(i + 1).padStart(3, "0")} ${"wide content that a phone must wrap ".repeat(5)}`;
});
const HISTORY_2000 = Array.from({ length: 2000 }, (_, i) => `history line ${i + 1} ${"x".repeat(40)}`);
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Reading fixture" };


const tui = new FakeBackend("tui");
const hc = new FakeBackend("hc");
hc.rpc = ((rpc) => (method, params, scope) => {
  hc.rpcResult = method === "terminal.list" ? { terminals: [{ address: "hc-fixture", name: "hc reading" }] } : {};
  return rpc(method, params, scope);
})(hc.rpc.bind(hc));
const rpcOf = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? {
    snapshot: { focused_pane_id: "p", panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane] },
  } : method === "pane.read" ? { text: (params.source === "recent" ? HISTORY_2000 : WIDE).join("\r\n") } : {};
  return rpcOf(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor, scope: "read", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");

const ROWS = ".xterm-rows";
const TOOLS = 'button[aria-label="Reading tools"]';
const rowsText = (p) => p.eval((sel) => document.querySelector(sel)?.textContent ?? "", ROWS);
/** A touch gesture as the browser sends it (Firefox here has no TouchEvent constructor). */
const touch = (p, selector, type, points) => p.eval((sel, type, points) => {
  const el = document.querySelector(sel);
  const list = points.map(([clientX, clientY]) => ({ clientX, clientY, target: el, identifier: clientX }));
  const event = new Event(type, { bubbles: true, cancelable: true });
  for (const [name, value] of [["touches", list], ["changedTouches", list], ["targetTouches", list]]) {
    Object.defineProperty(event, name, { value, configurable: true });
  }
  el.dispatchEvent(event);
}, selector, type, points);
const openTools = async (p) => {
  const open = () => p.eval(() => !!document.querySelector(".hv-s2-popover"));
  if (await open()) return;
  await p.textClick("Reading tools");
  await p.until(() => !!document.querySelector(".hv-s2-popover"), "the reading menu opens", 4000);
};
/** S1b: on a phone the band's view choice (and the grid chip) live in the pane's ⋯ menu; a submenu
 * opens on click. The behaviour picked from there is unchanged. */
const MENU_ROWS = '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';
const paneAction = async (p, ...path) => {
  await p.click('.hv-pane-toolbar button[aria-label="Pane actions"]');
  await p.until(() => !!document.querySelector('.hv-pane-toolbar .hv-shell-menu [role="menu"]'), "the pane menu", 4000);
  for (const label of path) await p.textClick(label, MENU_ROWS);
};

let browser;
try {
  await once(bridge.server, "listening");
  browser = await firefox();
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 390, height: 740 });
  // A window.open that records instead of opening: the assertion is what Herdview asks the browser for.
  await page.eval(() => {
    window.opened = [];
    window.open = (url, target, features) => { window.opened.push({ url, target, features }); return null; };
  });
  await page.until((sel) => document.querySelector(sel)?.textContent.includes("row 4"), "the pane's grid", 8000, ROWS);

  // ---- A05: `auto` folds the 200-column grid at 390 px, and the fold is a redraw of this mirror ----
  assert.equal(await page.eval((sel) => document.querySelector(sel).className.includes("hv-s2-fold"), ROWS.replace(".xterm-rows", ".hv-tui-terminal")), true, "auto folds a phone-width mirror");
  const folded = await page.eval(() => {
    const rows = [...document.querySelectorAll(".xterm-rows > div")];
    const screen = document.querySelector(".xterm-screen").getBoundingClientRect();
    const div = rows[0].getBoundingClientRect();
    return { longest: rows.reduce((best, row) => Math.max(best, (row.textContent ?? "").length), 0), screenWidth: screen.width, rowWidth: div.width };
  });
  // The mirror wrapped the 200-column rows to a narrow grid that its own screen actually holds.
  assert.ok(folded.longest <= 60, `a folded row stays inside the phone's columns (saw ${folded.longest})`);
  assert.ok(folded.rowWidth <= folded.screenWidth + 1 && folded.rowWidth > folded.screenWidth - 20, `the folded grid fills its screen without overflowing (${folded.rowWidth} of ${folded.screenWidth})`);
  assert.ok((await rowsText(page)).includes("wide content that a phone must wrap"), "the long row's text survives the fold");
  /** The pane's own scroll box: folded rows fit it, the pane's own 200 columns overflow it. */
  const sideways = () => page.eval(() => {
    const box = document.querySelector(".hv-tui-terminal").closest(".overflow-auto");
    return box.scrollWidth - box.clientWidth;
  });
  assert.ok((await sideways()) <= 2, "a folded pane has nothing to scroll sideways");

  // The toolbar's toggle goes back to the pane's own width; the grid follows (still no backend call).
  await openTools(page);
  await page.textClick("Original width");
  await page.until((sel) => !document.querySelector(sel).className.includes("hv-s2-fold"), "the fold is off", 4000, ".hv-tui-terminal");
  // Original width draws the pane's own 200 columns again, so the pane scrolls sideways as it did before.
  await page.until(() => { const box = document.querySelector(".hv-tui-terminal").closest(".overflow-auto"); return box.scrollWidth - box.clientWidth > 100; }, "the pane's own width is back", 6000);
  await page.textClick("Fold");
  await page.until((sel) => document.querySelector(sel).className.includes("hv-s2-fold"), "the fold is on again", 4000, ".hv-tui-terminal");
  await page.until(() => { const box = document.querySelector(".hv-tui-terminal").closest(".overflow-auto"); return box.scrollWidth - box.clientWidth <= 2; }, "the fold narrows the grid back", 6000);

  // ---- A15: History 2000 asks for 2000 lines and renders them inside the budget ----
  await page.textClick("2000", ".hv-s2-popover button");
  // A15: the History row is named with the count in force, so the choice is visible where it is picked.
  // S1b: a phone keeps the view choice in the pane menu's "Reading and input" submenu.
  await page.click('.hv-pane-toolbar button[aria-label="Pane actions"]');
  await page.textClick("Reading and input", MENU_ROWS);
  await page.until(() => [...document.querySelectorAll('[role="menuitemradio"]')].some((b) => b.innerText?.trim() === "History (2000)"), "the History tab names the chosen count", 4000);
  await page.textClick("History (2000)", MENU_ROWS);
  await page.until(() => [...document.querySelectorAll(".xterm-rows > div")].some((row) => row.textContent?.includes("history line 2000")), "2000 rows read", 12_000);
  const reads = tui.rpcCalls.filter(({ method, params }) => method === "pane.read" && params.source === "recent");
  const asked = reads.at(-1)?.params.lines;
  // Herdr's own ceiling for one answer is the frame: 2000 lines of a 200-column pane do not fit one
  // frame, so the read asks for as many as it carries and never for more than the choice.
  assert.ok(asked > 0 && asked <= 2000, `the read asks for a frame's worth of the chosen 2000 (saw ${asked})`);
  // The grid the view reads for is the one the toolbar names (the layout's cols×rows).
  // S1b: on a phone the toolbar's grid chip is the pane menu's header, in the DOM while the menu is open.
  await page.click('.hv-pane-toolbar button[aria-label="Pane actions"]');
  const shownCols = await page.until(() => Number(document.querySelector(".hv-pane-menu-grid")?.textContent.match(/(\d+)×(\d+)/)?.[1] ?? 0), "the pane menu names the grid", 4000);
  await page.key("\uE00C");
  await page.until(() => !document.querySelector(".hv-pane-toolbar .hv-shell-menu"), "the pane menu closed");
  assert.ok(shownCols > 0, `the pane's grid width is known (saw ${shownCols})`);
  assert.equal(asked, historyLinesFor(2000, shownCols), "the count is the frame's budget at this pane's width");
  const renderMs = await page.eval(async () => {
    const started = performance.now();
    document.querySelector(".xterm-rows").getBoundingClientRect();
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return performance.now() - started;
  });
  console.log(`A15: 2000 lines rendered in ${Math.round(renderMs)} ms at 390×740`);
  assert.ok(renderMs < 400, `2000 lines render under 400 ms (saw ${Math.round(renderMs)} ms)`);
  await paneAction(page, "Reading and input", "Viewport");
  await page.until((sel) => document.querySelector(sel)?.textContent.includes("row 4"), "back to the viewport", 8000, ROWS);

  // ---- A23: the screen-reader tree carries the row text; nothing goes to the backend ----
  await openTools(page);
  const toggles = await page.eval(() => [...document.querySelectorAll('.hv-s2-popover input[type="checkbox"]')].map((el) => ({ label: el.closest("label")?.textContent?.trim(), checked: el.checked })));
  assert.deepEqual(toggles.map((t) => t.label), ["Blinking cursor", "Screen readerRead the terminal's rows aloud"], "both switches are in the menu");
  await page.eval(() => {
    const input = [...document.querySelectorAll('.hv-s2-popover input[type="checkbox"]')][1];
    input.click();
  });
  await page.until(() => !!document.querySelector(".xterm-accessibility-tree"), "the accessibility tree appears", 6000);
  await page.until(() => (document.querySelector(".xterm-accessibility-tree")?.textContent ?? "").includes("row 4"), "the tree carries a row's text", 6000);
  const live = await page.eval(() => !!document.querySelector(".xterm-accessibility-tree")?.getAttribute("role"));
  assert.equal(live, true, "the tree is a role-bearing element a screen reader can read");

  // ---- A27: cursor shape and blink reach xterm's own options ----
  // xterm draws its cursor only while the terminal has focus, so each shape is read after a focus.
  const cursorClasses = async () => {
    await page.eval(() => document.querySelector(".xterm-helper-textarea").focus());
    await page.until(() => [...document.querySelectorAll(".xterm-rows span")].some((el) => /xterm-cursor/.test(el.className)), "the cursor is drawn after the focus", 4000);
    return page.eval(() => [...document.querySelectorAll(".xterm-rows span")].map((el) => el.className).filter((name) => /xterm-cursor/.test(name)).join(" "));
  };
  await openTools(page);
  await page.textClick("Bar", ".hv-s2-popover button");
  const bar = await cursorClasses();
  assert.ok(bar.includes("xterm-cursor-bar"), `the drawn cursor is a bar (saw "${bar}")`);
  assert.ok(bar.includes("xterm-cursor-blink"), "the mirror blinks while blinking is on");
  await openTools(page);
  await page.eval(() => [...document.querySelectorAll('.hv-s2-popover input[type="checkbox"]')][0].click());
  const steady = await cursorClasses();
  assert.ok(steady.includes("xterm-cursor-bar") && !steady.includes("xterm-cursor-blink"), `blinking is off while the bar stays (saw "${steady}")`);
  await openTools(page);
  await page.textClick("Block", ".hv-s2-popover button");
  const block = await cursorClasses();
  assert.ok(block.includes("xterm-cursor-block"), `the drawn cursor is a block again (saw "${block}")`);

  // ---- A19: a font family and a line height reach the drawn grid ----
  // The catalogue's select is a listbox: the trigger opens it, the option picks the family.
  await openTools(page);
  await page.click('[role="combobox"][aria-label="Terminal font family"]');
  await page.until(() => !!document.querySelector('[role="option"] .ui-selc__option-label'), "the family list opens", 4000);
  await page.textClick("Menlo", '[role="option"]');
  await page.until(() => (JSON.parse(localStorage.getItem("herdview.pref.s2.fontFamily") ?? "null")) === "Menlo", "the family is stored", 4000);
  // xterm measures its cells with a hidden probe carrying the family it draws with.
  const family = await page.eval(() => {
    const probe = document.querySelector(".xterm-char-measure-element");
    return probe ? getComputedStyle(probe).fontFamily : "";
  });
  assert.ok(/Menlo/i.test(family), `the grid measures in the chosen family (saw ${family})`);
  await openTools(page);
  await page.eval(() => {
    const range = document.querySelector('input[aria-label="Line height"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(range, "1.3");
    range.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.until(() => (JSON.parse(localStorage.getItem("herdview.pref.s2.lineHeight") ?? "null")) === 1.3, "the line height is stored", 4000);

  // ---- A18: a two-finger pinch writes `s2.fontSize` and redraws at the new size ----
  await page.eval(() => localStorage.removeItem("herdview.pref.s2.fontSize"));
  await touch(page, ".hv-tui-terminal", "touchstart", [[100, 300], [200, 300]]);
  await touch(page, ".hv-tui-terminal", "touchmove", [[60, 300], [240, 300]]);
  await touch(page, ".hv-tui-terminal", "touchend", []);
  const pinched = await page.eval(() => JSON.parse(localStorage.getItem("herdview.pref.s2.fontSize") ?? "null"));
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("row 4"), "the grid redraws after the pinch", 6000);
  assert.equal(typeof pinched, "number", "a pinch stores a font size");
  assert.ok(pinched > 13, `spreading two fingers grows the font (saw ${pinched})`);
  assert.ok(pinched >= 7 && pinched <= 20, "the size stays in range");
  assert.equal(Math.round(pinched * 2) / 2, pinched, "the size sits on the half-pixel grid");
  // The mirror draws at the pinched size: its folded grid is wider per cell and still fits its screen.
  await page.until((sel) => document.querySelector(sel)?.textContent.includes("row 4"), "the grid redraws after the pinch", 6000, ROWS);
  const widthAfterPinch = await page.eval(() => Math.round(document.querySelector(".xterm-screen").getBoundingClientRect().width));
  assert.ok(widthAfterPinch > folded.screenWidth + 40, `the folded grid widened with the font (${folded.screenWidth} → ${widthAfterPinch} px)`);

  // ---- A20: a tap on a link opens a new tab that cannot reach back into this one ----
  assert.deepEqual(await page.eval(() => window.opened), [], "no tab was opened by reading");
  // xterm only activates a link it has resolved under the pointer, and a phone never sends a hover, so
  // the tap is replayed as the move-press-release the linkifier expects (that is what the tap helper
  // in `attach.ts` does too). The column comes from the cell width xterm puts on its own textarea.
  // The menu closes and the link row is brought into view: a tap has to land on a point on screen.
  await page.eval(() => document.querySelector(".xterm-helper-textarea").blur());
  await page.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true })));
  await page.eval(() => {
    const row = [...document.querySelectorAll(".xterm-rows > div")].find((el) => el.textContent?.includes("https://example.test/wide"));
    row?.scrollIntoView({ block: "center" });
  });
  await page.until(() => {
    const row = [...document.querySelectorAll(".xterm-rows > div")].find((el) => el.textContent?.includes("https://example.test/wide"));
    const box = row?.getBoundingClientRect();
    return !!box && box.top >= 0 && box.bottom <= window.innerHeight;
  }, "the link row is on screen", 4000);
  const point = await page.eval(() => {
    const rows = [...document.querySelectorAll(".xterm-rows > div")];
    const row = rows.find((el) => el.textContent?.includes("https://example.test/wide"));
    if (!row) throw new Error("the link row is not rendered");
    const col = row.textContent.indexOf("https://example.test/wide") + 3;
    const cell = document.querySelector(".xterm-helper-textarea").getBoundingClientRect().width;
    const box = document.querySelector(".xterm-screen").getBoundingClientRect();
    const line = row.getBoundingClientRect();
    return { clientX: box.left + (col + 0.5) * cell, clientY: line.top + line.height / 2, cell };
  });
  assert.ok(point.cell > 3 && point.cell < 20, `the cell width is a real one (${point.cell} px)`);
  await touch(page, ".xterm-screen", "touchstart", [[point.clientX, point.clientY]]);
  await touch(page, ".xterm-screen", "touchend", [[point.clientX, point.clientY]]);
  await page.until(() => window.opened.length > 0, "the link opens from a tap", 8000);
  const opened = await page.eval(() => window.opened);
  const first = opened[0];
  assert.equal(first.target, "_blank", "a link opens a new tab");
  assert.ok(/noopener/.test(first.features ?? ""), `the new tab cannot reach back (features: ${first.features})`);
  assert.ok(/noreferrer/.test(first.features ?? ""), "the host stays out of the Referer");
  assert.ok(/^https?:/.test(first.url), `only http(s) is handed to the browser (saw ${first.url})`);
  assert.ok(first.url.includes("example.test"), `the tapped link is the one opened (saw ${first.url})`);

  // ---- A17: on the live grid a one-finger drag scrolls xterm's own viewport, paced, and nothing else ----
  // The mirror scrolls by page; hc draws in xterm, whose container does not scroll, so a drag becomes
  // line steps. The pane still hears no input, resize or focus in `scope: read`.
  await page.eval(() => document.querySelector('[role="treeitem"][data-id="hc:hc-fixture"] .ui-tvc__row').click());
  await until(() => hc.attachOpens.length === 1, 8000);
  const attach = hc.attachOpens[0];
  assert.ok(attach, "the hc pane opened a stream");
  hc.streamOf(attach.device, attach.params.terminal).push(bytesOf(Array.from({ length: 200 }, (_, i) => `live line ${i + 1}\r\n`).join("")));
  await page.until((sel) => document.querySelector(sel)?.textContent.includes("live line 200"), "the live grid", 8000, ROWS);
  const liveBox = await page.eval(() => {
    const box = document.querySelector(".xterm-screen").getBoundingClientRect();
    return { x: box.left + box.width / 2, top: box.top + 60, bottom: box.top + Math.min(box.height, 300) };
  });
  const liveRow = () => page.eval((sel) => document.querySelector(sel)?.textContent ?? "", ROWS);
  /** The first line drawn, as the number the fixture puts in it. */
  const firstLine = async () => Number(/live line (\d+)/.exec(await liveRow())?.[1] ?? 0);
  const beforeDrag = await firstLine();
  assert.ok(beforeDrag > 20, `the live grid starts near its end (saw line ${beforeDrag})`);
  // A finger dragged down the glass pulls earlier output back into view; the steps are per row, so the
  // drag has to cross a row (the pinched font above made the rows taller).
  await touch(page, ".xterm-screen", "touchstart", [[liveBox.x, liveBox.top]]);
  for (let step = 1; step <= 10; step++) {
    await touch(page, ".xterm-screen", "touchmove", [[liveBox.x, liveBox.top + step * 40]]);
  }
  await touch(page, ".xterm-screen", "touchend", []);
  await page.until((before) => {
    const line = /live line (\d+)/.exec(document.querySelector(".xterm-rows")?.textContent ?? "");
    return !!line && Number(line[1]) < before;
  }, "the drag moved the live grid back through its scrollback", 8000, beforeDrag);
  const afterDrag = await firstLine();
  assert.ok(afterDrag < beforeDrag, `a drag moved the live grid back through its scrollback (line ${beforeDrag} → ${afterDrag})`);
  // A pinch is not a drag: two fingers change the font and never scroll the grid.
  const beforePinch = await firstLine();
  await touch(page, ".xterm-screen", "touchstart", [[liveBox.x - 30, 200], [liveBox.x + 30, 200]]);
  await touch(page, ".xterm-screen", "touchmove", [[liveBox.x - 80, 200], [liveBox.x + 80, 200]]);
  await touch(page, ".xterm-screen", "touchend", []);
  // The pinched size reaching xterm's own measure element is what says the gesture was applied.
  await page.until((size) => {
    const probe = document.querySelector(".xterm-char-measure-element");
    return !!probe && Math.abs(parseFloat(getComputedStyle(probe).fontSize) - size) < 0.51;
  }, "the pinched size is applied to the grid", 6000, pinched);
  // Then wait for the redraw that new size forces to settle: two consecutive polls see the same
  // top row (the reflow itself can re-anchor the top row by a row — that is not a scroll).
  await page.until(() => {
    const line = Number(/live line (\d+)/.exec(document.querySelector(".xterm-rows")?.textContent ?? "")?.[1] ?? 0);
    if (line === 0) return false;
    const last = window.pinchTopRow;
    window.pinchTopRow = line;
    return last === line;
  }, "the live grid settled after the pinch", 8000);
  const afterPinch = await firstLine();
  assert.ok(Math.abs(afterPinch - beforePinch) <= 2,
    `a pinch left the live grid where it was (line ${beforePinch} → ${afterPinch}: the redraw's own reflow, not a scroll)`);

  // ---- the reading path never writes, resizes or focuses the pane ----
  const forbidden = tui.rpcCalls.filter(({ method }) => /^pane\.(send_|resize|close|focus)|^agent\.prompt$|^pane\.report/.test(method));
  assert.deepEqual(forbidden.map(({ method }) => method), [], "no write, resize or focus reached the pane");
  // A live grid was opened by tapping the pane (a read of the stream), and it never sent input, a
  // resize or a focus: those are writes, and this session is `scope: read`.
  assert.deepEqual(hc.inputs, [], "the live grid sent no input");
  assert.deepEqual(hc.resizes, [], "the live grid sent no resize");
  assert.deepEqual(hc.focuses, [], "the live grid sent no focus");
  const unknown = tui.rpcCalls.filter(({ method }) => !/^(session\.snapshot|pane\.read|terminal\.list|workspace\.list|tab\.list)$/.test(method));
  assert.deepEqual(unknown.map(({ method }) => method), [], "the reading path asks for no new method");

  assert.deepEqual(page.err(), []);
  console.log("Firefox: S2 reading — fold on a 200-column screen at 390×740, History 2000, screen reader tree, cursor (shape + blink), font + line height, pinch font size, noopener links, a paced touch drag on the live grid; read scope, no writes, resizes, focus, attach input or new methods");
  await page.close();
} finally {
  await browser?.close();
  bridge.server.close();
}
