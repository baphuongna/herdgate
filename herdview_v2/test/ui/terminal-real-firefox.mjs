// Matrix row `terminal-real` (ticket 12): the v2 Workbench against a REAL Herdr 0.9.5 and a REAL hc in a disposable
// fixture (`scripts/verify.mjs --real` brings it up under /tmp/hv-real.*; nothing here discovers a socket).
//   node test/ui/terminal-real-firefox.mjs <build> /tmp/hv-real.XXXXXX <herdr-bin>   (or `npm run verify -- --real --only terminal-real`)
// What it proves, all through v2's own DOM (scripts/testids.ts) and real keys / pointers:
//  - the New dialog creates a Herdr tab that the Workbench selects, and a Herdr split from the pane menu (two panes drawn);
//  - the pane menu's Rename… renames the Herdr pane (Herdr's own snapshot carries the new label, the Explorer draws it),
//    and the Explorer's row actions rename the Herdr tab (Herdr's snapshot again, the tab strip draws it);
//  - the composer's "Paste without Enter" leaves the line unrun in the real pane, the key row's Enter runs it (390 px);
//  - a real pointer drag of the divider previews locally, and Herdr itself applies the ratio on release;
//  - a real mouse wheel reads Herdr's scrollback (offset_from_bottom > 0) and wheeling down returns to live;
//  - closing a pane asks first: Cancel keeps both panes, the confirm closes one;
//  - the Herdr pane is a real terminal: the PTY's `stty size` is the grid xterm draws (rows counted, a full-width line
//    of exactly `cols` cells), coloured output arrives as colour, ArrowUp recalls through readline, a paste lands on the
//    prompt with its newline held by bracketed paste and runs only on Enter;
//  - an hc terminal from the New dialog: typed line + Enter streams back, its PTY grid is the drawn grid, 150 lines of
//    scrollback, Shift+PageUp leaves the live end, Shift+PageDown returns to it, and closing it asks first.
// Keys are real (BiDi) and paced like a fast typist: unpaced, BiDi trips the bridge's 60 msg/s gate (1008 "rate").
// Shots: tickets/12-shots/terminal-real-*.png.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { NdjsonClient } from "../../adapter/index.ts";
import { TESTID } from "../../scripts/testids.ts";
import { startRealApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const [, scratch, herdrBin] = process.argv.slice(2);
if (!/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(scratch ?? "") || !herdrBin) throw new Error("Pass a build, a dedicated /tmp/hv-real.* fixture directory and the Herdr binary");
const hcSocketPath = join(scratch, "hc.sock");
const tuiSocketPath = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
for (const socket of [hcSocketPath, tuiSocketPath]) assert.ok((await stat(socket)).isSocket(), `${socket} is a socket`);
// The adapter's own herdr reads (saved SSH machines, plugins) see the fixture's config, never the user's.
for (const [name, dir] of [["XDG_CONFIG_HOME", "config"], ["XDG_STATE_HOME", "state"], ["XDG_DATA_HOME", "data"]]) {
  process.env[name] = join(scratch, dir);
  await mkdir(process.env[name], { recursive: true });
}

const W = TESTID.workbench;
const R = TESTID.rename;
const S = TESTID.shell;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/12-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const ENTER = "", SHIFT = "", PAGE_UP = "", PAGE_DOWN = "", ARROW_UP = "";

const tui = new NdjsonClient(tuiSocketPath);
const snapshot = () => tui.request("session.snapshot", {}).then((v) => v.snapshot ?? v);
const waitFor = async (check, label, ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`timed out: ${label}`);
    await delay(100);
  }
};
let probe = null; // the page whose panes a failed step prints
const step = async (name, body) => {
  try { await body(); } catch (error) {
    const panes = await probe?.eval(() => [...document.querySelectorAll('[data-testid="workbench-pane"]')].map((pane) => ({ key: pane.dataset.key,
      lease: pane.querySelector("[data-native-lease]")?.dataset.nativeLease, error: pane.querySelector('[data-testid="workbench-input-error"]')?.textContent, ended: pane.querySelector('[data-testid="workbench-ended"]')?.textContent, rows: [...pane.querySelectorAll(".xterm-rows > div")].map((row) => row.textContent.trimEnd()).filter(Boolean).slice(-12) }))).catch(() => null);
    console.log(`not ok - ${name}\n${JSON.stringify(panes, null, 1)}`);
    throw error;
  }
  console.log(`ok - ${name}`);
};

/** Real keys at a fast typist's pace (60 ms, about 16 a second). BiDi can press keys far faster than a person, and each
 *  key is an input frame plus the acks of its echo: unpaced, a long line trips the bridge's 60 msg/s gate (1008 "rate"). */
const typeKeys = async (page, text) => { for (const ch of text) { await page.key(ch === " " ? "\uE00D" : ch); await delay(60); } };
/** A pane's box by its key (`tui:<pane_id>` / `hc:<address>`). */
const paneSel = (key) => `${id(W.pane)}[data-key="${key}"]`;
/** The text of every drawn row in a pane. */
const rowsOf = (page, key) => page.eval((sel) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].map((row) => row.textContent), paneSel(key));
const shows = (page, key, needle) => page.eval((sel, needle) => document.querySelector(`${sel} .xterm-rows`)?.textContent.includes(needle) ?? false, paneSel(key), needle);
const fillDraft = (page, text) => page.eval((text) => {
  const field = document.querySelector('[data-testid="workbench-composer-draft"]');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}, text);
const focusTerm = (page, key) => page.until((sel) => {
  const field = document.querySelector(`${sel} .xterm-helper-textarea`);
  field?.focus();
  return !!field && document.activeElement === field;
}, `keyboard focus in ${key}`, 6000, paneSel(key));
/** Opens the New dialog, picks a kind, names it and creates it. */
const create = async (page, kind, name) => {
  await page.click(id(S.newOpen));
  await page.until((sel) => !!document.querySelector(sel), "New dialog", 6000, id(S.newDialog));
  await page.textClick(kind, `${id(S.newDialog)} [role="radio"], ${id(S.newDialog)} button`);
  await page.until((sel, kind) => document.querySelector(sel)?.dataset.kind === kind, `kind ${kind}`, 4000, id(S.newDialog), kind.toLowerCase());
  await page.eval((sel, name) => {
    const input = document.querySelector(`${sel} input`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, name);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, id(S.newDialog), name);
  await page.click(id(S.newSubmit));
  await page.until((sel) => !document.querySelector(sel), "New dialog closed after create", 10000, id(S.newDialog));
};
const paneMenu = async (page, label) => {
  await page.click(id(W.paneMenu));
  await page.until((label) => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length && el.innerText.trim() === label), `menu item ${label}`, 4000, label);
  await page.textClick(label, '[role="menuitem"]');
};

/** `stty size` from inside the PTY, printed into the pane and read back from the drawn rows. */
const ptyGrid = async (page, key, type) => {
  const stamp = `GRID${Date.now() % 100000}`;
  await type(`printf '${stamp} %s\\n' "$(stty size)"`);
  const row = await page.until((sel, stamp) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)]
    .map((row) => new RegExp(`^${stamp} (\\d+) (\\d+)$`).exec(row.textContent.trim())).find(Boolean)?.slice(1).map(Number), "stty size in the pane", 8000, paneSel(key), stamp);
  return { rows: row[0], cols: row[1] };
};
/** The PTY's grid is the grid xterm draws: as many rows, and a line of exactly `cols` cells fills one row, unwrapped. */
const assertGrid = async (page, key, type, where) => {
  const grid = await ptyGrid(page, key, type);
  const drawn = await page.eval((sel) => document.querySelectorAll(`${sel} .xterm-rows > div`).length, paneSel(key));
  assert.equal(drawn, grid.rows, `${where}: xterm draws ${drawn} rows, the PTY has ${grid.rows}`);
  await type(`printf '%${grid.cols}s\\n' '' | tr ' ' '#'`);
  const full = "#".repeat(grid.cols);
  await page.until((sel, full) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.trimEnd() === full), `${where}: a ${grid.cols}-cell line fills one row`, 6000, paneSel(key), full)
    .catch(async (error) => { throw new Error(`${error.message}: rows ${JSON.stringify((await rowsOf(page, key)).filter((row) => row.includes("#") || row.includes("GRID")).map((row) => [row.length, row.trimEnd().length, row.trimEnd().slice(-30)]))}`); });
  const widest = Math.max(...(await rowsOf(page, key)).map((row) => row.length));
  assert.equal(widest, grid.cols, `${where}: xterm rows are ${widest} cells wide, the PTY has ${grid.cols} columns`);
  return grid;
};

let app, browser, space;
try {
  app = await startRealApp({ hcSocketPath, tuiSocketPath, tuiTerminalBin: herdrBin, log: (line) => { if (process.env.HV_SUITE_LOG) console.log("[core]", line); } });
  // A bare 0.9.5 server has no workspace: this suite owns this one and every tab in it.
  space = (await tui.request("workspace.create", { label: "fixture", cwd: scratch })).workspace.workspace_id;
  const first = (await snapshot()).panes.find((pane) => pane.workspace_id === space).pane_id;
  browser = await firefox();
  const page = await browser.page(`${app.url}/`, { width: 1440, height: 900 });
  probe = page;
  await page.until((sel) => !!document.querySelector(`${sel} [data-testid="workbench-pane-terminal"][data-live]`), "the fixture's first Herdr pane is live", 20000, paneSel(`tui:${first}`));

  let label = `HV isolated ${Date.now()}`;
  let tabId, paneId, splitId;
  await step("New dialog: a Herdr tab is created in Herdr and the Workbench selects it", async () => {
    await create(page, "Tab", label);
    const tab = await waitFor(async () => (await snapshot()).tabs.find((t) => t.label === label), "the tab in Herdr");
    tabId = tab.tab_id;
    const panes = (await snapshot()).panes.filter((pane) => pane.tab_id === tabId);
    assert.equal(panes.length, 1);
    paneId = panes[0].pane_id;
    await page.until((label) => document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.includes(label), "the new tab is the selected one", 8000, label);
    await page.until((sel) => !!document.querySelector(`${sel} [data-testid="workbench-pane-terminal"][data-live]`), "its pane is live", 15000, paneSel(`tui:${paneId}`));
  });

  /** Types a new name over the selected one in the open rename dialog and saves it with Enter. */
  const renameTo = async (name) => {
    await page.until((sel) => document.activeElement === document.querySelector(sel) && document.activeElement.selectionEnd > 0, "the rename field focused on the current name", 6000, id(R.field));
    await typeKeys(page, name);
    await page.key(ENTER);
    await page.until((sel) => !document.querySelector(`${sel}[open]`), "the rename dialog closed after Save", 10000, id(R.dialog))
      .catch(async (error) => { throw new Error(`${error.message}: ${await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", id(R.error))}`); });
  };
  await step("pane menu: Rename… renames the Herdr pane, in Herdr's own snapshot, and the Explorer draws it", async () => {
    const name = `HV pane ${Date.now() % 100000}`;
    await paneMenu(page, "Rename…");
    await renameTo(name);
    const pane = await waitFor(async () => (await snapshot()).panes.find((p) => p.pane_id === paneId && p.label === name), "Herdr's snapshot carries the pane's new label");
    assert.equal(pane.tab_id, tabId, "the renamed pane is the selected one");
    await page.until((name) => [...document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="p:"]')].some((el) => el.textContent.includes(name)), "the Explorer draws the new pane name", 8000, name);
  });

  await step("Tab strip actions: Rename… renames the Herdr tab, in Herdr's own snapshot, and the tab strip draws it", async () => {
    const name = `HV tab ${Date.now() % 100000}`;
    await page.eval((label) => {
      const tab = [...document.querySelectorAll('[data-testid="workbench-tabs"] [role="tab"]')].find((el) => el.textContent.includes(label));
      tab.focus();
      tab.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true }));
    }, label);
    await page.until((sel) => !!document.querySelector(sel), "the tab's Rename… action", 6000, id(R.explorerAction));
    await page.click(id(R.explorerAction));
    await renameTo(name);
    await waitFor(async () => (await snapshot()).tabs.find((t) => t.tab_id === tabId)?.label === name, "Herdr's snapshot carries the tab's new label");
    await page.until((name) => document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.includes(name), "the tab strip draws the new tab name", 8000, name);
    label = name; // later steps find the tab by its name
  });

  await step("composer at 390 px: Paste without Enter leaves the line unrun, the key row's Enter runs it", async () => {
    await page.viewport({ width: 390, height: 844 });
    await page.until((sel) => !!document.querySelector(`${sel} [data-live]`), "pane live at 390", 10000, paneSel(`tui:${paneId}`));
    await page.until((sel) => !!document.querySelector(sel), "phone keyboard button at 390", 6000, id(W.phoneKeyboard));
    await page.click(id(W.phoneKeyboard));
    await page.until((sel) => !!document.querySelector(sel), "phone input ⋯ button at 390", 6000, `${id(W.chatRow)} button`);
    await page.click(`${id(W.chatRow)} button`);
    await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.textContent.trim() === "Session tools"), "Session tools in input ⋯ menu", 6000);
    await page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent.trim() === "Session tools").click());
    await page.until(() => !!document.querySelector("dialog[open]"), "the chat sheet opened");
    await fillDraft(page, `printf '%s\\n' VN_HV_\\"terminal\\"`);
    await page.click(id(W.composerPaste));
    await page.until(() => document.querySelector('[data-testid="workbench-composer-draft"]').value === "", "the paste was accepted", 6000);
    const paneText = async () => (await tui.request("pane.read", { pane_id: paneId, source: "recent", lines: 30 })).read?.text ?? "";
    await waitFor(async () => (await paneText()).includes("VN_HV_"), "the pasted line in the real pane");
    await delay(500);
    const before = (await paneText()).split("\n").map((line) => line.trim());
    assert.ok(!before.includes('VN_HV_"terminal"'), `the line did not run before Enter: ${before.slice(-4).join(" | ")}`);
    writeFileSync(new URL("terminal-real-390-paste.png", SHOTS), await page.screenshot());
    await page.key(""); // Escape closes the sheet
    await page.until(() => !document.querySelector("dialog[open]"), "the sheet closed");
    await page.until((sel) => !!document.querySelector(sel) && !document.querySelector(sel).disabled, "the key row's Enter is enabled", 6000, `${id(W.key)}[data-key="Enter"]`);
    await page.click(`${id(W.key)}[data-key="Enter"]`);
    await page.until((sel) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.trim() === 'VN_HV_"terminal"'), "the output after Enter", 8000, paneSel(`tui:${paneId}`));
    await page.viewport({ width: 1440, height: 900 });
  });

  await step("pane menu: Split down makes a second pane in Herdr, both drawn with a divider", async () => {
    await paneMenu(page, "Split down");
    const panes = await waitFor(async () => { const p = (await snapshot()).panes.filter((pane) => pane.tab_id === tabId); return p.length === 2 && p; }, "two panes in Herdr");
    splitId = panes.find((pane) => pane.pane_id !== paneId).pane_id;
    await page.until((a, b) => !!document.querySelector(a) && !!document.querySelector(b), "both panes drawn", 10000, paneSel(`tui:${paneId}`), paneSel(`tui:${splitId}`));
    await page.until((sel) => document.querySelectorAll(sel).length === 1, "one divider", 6000, id(W.divider));
    await page.until((sel) => document.querySelector(sel)?.dataset.selected === "true", "the new split is selected", 6000, paneSel(`tui:${splitId}`));
  });

  await step("divider: a real pointer drag previews locally and Herdr applies the ratio on release", async () => {
    const splitOf = async () => (await snapshot()).layouts.find((layout) => layout.tab_id === tabId)?.splits?.[0]?.ratio;
    assert.equal(await splitOf(), 0.5);
    const line = await page.eval((d, area) => {
      const r = document.querySelector(d).getBoundingClientRect();
      const a = document.querySelector(area).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, rise: a.height * 0.25, top: a.top, height: a.height };
    }, id(W.divider), id(W.area));
    const boxes = () => page.eval((a, b) => [a, b].map((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }), paneSel(`tui:${paneId}`), paneSel(`tui:${splitId}`));
    await page.drag({ x: line.x, y: line.y }, { x: line.x, y: line.y - line.rise }, { held: async () => {
      const [upper, lower] = await boxes();
      assert.ok(Math.abs(upper.bottom - (line.y - line.rise)) < 3 && Math.abs(upper.bottom - lower.top) < 1, `both pane edges follow the held pointer: ${JSON.stringify({ upper, lower, at: line.y - line.rise })}`);
      assert.equal(await splitOf(), 0.5, "the preview is local until release");
    } });
    const ratio = await waitFor(async () => { const r = await splitOf(); return Math.abs(r - 0.25) <= 0.03 && r; }, "Herdr applied the dragged ratio", 8000)
      .catch(async (error) => { throw new Error(`${error.message}: Herdr ratio ${await splitOf()}`); });
    const drawnRatio = async () => { const [upper] = await boxes(); return (upper.bottom - line.top) / line.height; };
    await waitFor(async () => Math.abs((await drawnRatio()) - ratio) < 0.03, "the browser draws Herdr's new ratio after the commit")
      .catch(async (error) => { throw new Error(`${error.message}: drawn ${await drawnRatio()}, Herdr ${ratio}`); });
    console.log(`  Herdr split ratio 0.5 -> ${ratio}`);
  });

  await step("wheel: a real mouse wheel reads Herdr's scrollback and wheeling down returns to live", async () => {
    // A click is the user's hold on the pane: it leases the PTY, which takes the browser's grid (an observed pane
    // draws the PTY from its top-left corner and cuts what does not fit).
    await page.clickAt(await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 40, y: r.top + 10 }; }, paneSel(`tui:${paneId}`)));
    await page.until((sel) => document.querySelector(`${sel} [data-native-lease]`)?.dataset.nativeLease === "control", "the clicked pane holds the PTY", 8000, paneSel(`tui:${paneId}`));
    await tui.request("pane.send_input", { pane_id: paneId, text: "for i in $(seq 1 120); do echo HV_WHEEL_$i; done", keys: ["Enter"] });
    await page.until((sel) => document.querySelector(`${sel} .xterm-rows`)?.textContent.includes("HV_WHEEL_120"), "live output before the wheel", 8000, paneSel(`tui:${paneId}`))
      .catch(async (error) => { throw new Error(`${error.message}: ${JSON.stringify((await rowsOf(page, `tui:${paneId}`)).map((r) => r.trimEnd()))} ${JSON.stringify((await snapshot()).panes)}`); });
    const point = await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; }, paneSel(`tui:${paneId}`));
    for (let i = 0; i < 3; i++) await page.wheel(point, -320);
    await page.until((sel) => /HV_WHEEL_\d\b/.test(document.querySelector(`${sel} .xterm-rows`).textContent) || !document.querySelector(`${sel} .xterm-rows`).textContent.includes("HV_WHEEL_120"), "older lines after the wheel", 8000, paneSel(`tui:${paneId}`));
    const offset = async () => (await snapshot()).panes.find((pane) => pane.pane_id === paneId).scroll?.offset_from_bottom ?? 0;
    const up = await offset();
    assert.ok(up > 0, `Herdr scrolled the pane: offset ${up}`);
    for (let i = 0; i < 6; i++) await page.wheel(point, 320);
    await page.until((sel) => document.querySelector(`${sel} .xterm-rows`).textContent.includes("HV_WHEEL_120"), "live again after wheeling down", 8000, paneSel(`tui:${paneId}`));
    assert.equal(await waitFor(async () => (await offset()) === 0 && "zero", "offset back to 0"), "zero");
    console.log(`  Herdr offset_from_bottom ${up} -> 0`);
    writeFileSync(new URL("terminal-real-1440-split.png", SHOTS), await page.screenshot());
  });

  await step("close pane asks first: Cancel keeps both, the confirm closes one in Herdr", async () => {
    await page.clickAt(await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 40, y: r.top + 20 }; }, paneSel(`tui:${splitId}`)));
    await page.until((sel) => document.querySelector(sel)?.dataset.selected === "true", "the split is selected", 6000, paneSel(`tui:${splitId}`));
    await paneMenu(page, "Close pane");
    await page.until(() => !!document.querySelector("dialog[open]"), "the confirm asks");
    await page.textClick("Cancel", "dialog[open] button");
    await page.until(() => !document.querySelector("dialog[open]"), "cancelled");
    await delay(500);
    assert.equal((await snapshot()).panes.filter((pane) => pane.tab_id === tabId).length, 2, "Cancel closed nothing");
    await paneMenu(page, "Close pane");
    await page.until(() => !!document.querySelector("dialog[open]"), "the confirm asks again");
    await page.textClick("Close pane", "dialog[open] button");
    await waitFor(async () => (await snapshot()).panes.filter((pane) => pane.tab_id === tabId).length === 1, "one pane left in Herdr");
    assert.ok(!(await snapshot()).panes.some((pane) => pane.pane_id === splitId), "the split is the one closed");
    // The selection falls back to Herdr's focused pane (frozen `session.ts`, as v1), which is the fixture's first tab:
    // the user goes back to the tab, and its one pane is drawn whole.
    await page.until((label) => [...document.querySelectorAll('[role="tab"]')].some((el) => el.textContent.includes(label)), "the tab still listed", 6000, label);
    await page.eval((label) => [...document.querySelectorAll('[role="tab"]')].find((el) => el.textContent.includes(label)).click(), label);
    await page.until((sel) => !!document.querySelector(sel), "the remaining pane drawn", 8000, paneSel(`tui:${paneId}`));
    await page.until((sel) => document.querySelectorAll(sel).length === 0, "no divider", 6000, id(W.divider));
  });

  const herdrKey = `tui:${paneId}`;
  const typeHerdr = async (line) => { await focusTerm(page, herdrKey); await typeKeys(page, line); await page.key(ENTER); };
  await step("the Herdr pane is a real terminal: grid, colour, readline history, bracketed paste", async () => {
    await page.until((sel) => !!document.querySelector(`${sel} [data-testid="workbench-pane-terminal"][data-live] .xterm-screen`), "the pane drawn whole and live", 10000, paneSel(herdrKey));
    await page.clickAt(await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 40, y: r.top + 10 }; }, paneSel(herdrKey)));
    await page.until((sel) => document.querySelector(`${sel} [data-native-lease]`)?.dataset.nativeLease === "control", "the focused pane holds the PTY", 8000, paneSel(herdrKey))
      .catch(async (error) => { throw new Error(`${error.message}: ${JSON.stringify(await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); const at = document.elementFromPoint(r.left + 40, r.top + 10); return { lease: document.querySelector(`${sel} [data-native-lease]`)?.dataset.nativeLease, live: document.querySelector(`${sel} [data-live]`) !== null, at: at?.outerHTML.slice(0, 200), active: document.activeElement?.className, panes: [...document.querySelectorAll('[data-testid="workbench-pane"]')].map((e) => e.dataset.key), ended: document.querySelector('[data-testid="workbench-ended"]')?.textContent }; }, paneSel(herdrKey)))}`); });
    await typeHerdr("clear");
    const grid = await assertGrid(page, herdrKey, typeHerdr, "Herdr pane");
    console.log(`  Herdr PTY ${grid.cols}x${grid.rows} = the drawn grid`);
    const stamp = Date.now();
    await typeHerdr(`printf '\\033[31m%s\\033[0m\\n' RED_LIVE_${stamp}`);
    await page.until((sel, needle) => [...document.querySelectorAll(`${sel} .xterm-rows .xterm-fg-1`)].some((span) => span.textContent.includes(needle)), "coloured output drawn as colour", 8000, paneSel(herdrKey), `RED_LIVE_${stamp}`);
    await typeHerdr(`echo HIST_${stamp}`);
    await page.until((sel, out) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.trim() === out), "command output", 8000, paneSel(herdrKey), `HIST_${stamp}`);
    const echoes = async () => (await rowsOf(page, herdrKey)).filter((row) => row.includes(`echo HIST_${stamp}`)).length;
    const seen = await echoes();
    await focusTerm(page, herdrKey);
    await page.key(ARROW_UP);
    await waitFor(async () => (await echoes()) === seen + 1, "ArrowUp recalled the last command through readline");
    await page.chord("", "c"); // Ctrl+C drops the recalled line
    // A paste with a trailing newline: bracketed paste holds it on the prompt; only Enter runs it.
    await page.eval((sel, text) => {
      const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(paste, "clipboardData", { value: { getData: () => text } });
      document.querySelector(`${sel} .xterm-helper-textarea`).dispatchEvent(paste);
    }, paneSel(herdrKey), `echo PASTED_${stamp}\n`);
    await page.until((sel, needle) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.includes(needle)), "the paste on the prompt", 6000, paneSel(herdrKey), `echo PASTED_${stamp}`);
    await delay(800);
    assert.equal((await rowsOf(page, herdrKey)).some((row) => row.trim() === `PASTED_${stamp}`), false, "the pasted newline did not run the line");
    await focusTerm(page, herdrKey);
    await page.key(ENTER);
    await page.until((sel, out) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.trim() === out), "the pasted command ran on Enter", 8000, paneSel(herdrKey), `PASTED_${stamp}`);
    writeFileSync(new URL("terminal-real-1440-herdr.png", SHOTS), await page.screenshot());
  });

  await step("hc terminal: typed line streams back, Shift+PageUp leaves the live end and Shift+PageDown returns", async () => {
    await create(page, "Terminal", `hv-fixture-${Date.now()}`);
    const hcKey = await page.until(() => document.querySelector('[data-testid="workbench-pane"][data-backend="hc"]')?.dataset.key, "the hc pane drawn", 10000);
    await page.until((sel) => !!document.querySelector(`${sel} [data-testid="workbench-pane-terminal"][data-live]`), "hc attach live", 10000, paneSel(hcKey));
    const typeHc = async (line) => { await focusTerm(page, hcKey); await typeKeys(page, line); await page.key(ENTER); };
    assert.equal(await shows(page, hcKey, "ISOLATED_HC_OK"), false);
    await typeHc("echo ISOLATED_HC_OK");
    await page.until((sel) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.trim() === "ISOLATED_HC_OK"), "hc typed line, Enter and streamed output", 8000, paneSel(hcKey));
    const grid = await assertGrid(page, hcKey, typeHc, "hc pane");
    console.log(`  hc PTY ${grid.cols}x${grid.rows} = the drawn grid`);
    await typeHc("seq 1 150");
    await page.until((sel) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.trim() === "150"), "150 lines of hc output", 8000, paneSel(hcKey));
    await page.until((sel) => /\$\s*$/.test([...document.querySelectorAll(`${sel} .xterm-rows > div`)].map((row) => row.textContent).filter((text) => text.trim()).at(-1) ?? ""), "the prompt after the command", 8000, paneSel(hcKey));
    const showsEnd = () => page.eval((sel) => [...document.querySelectorAll(`${sel} .xterm-rows > div`)].some((row) => row.textContent.trim() === "150"), paneSel(hcKey));
    await focusTerm(page, hcKey);
    for (let pages = 0; pages < 4 && await showsEnd(); pages++) { await page.chord(SHIFT, PAGE_UP); await delay(300); }
    assert.equal(await showsEnd(), false, "Shift+PageUp moved the view away from the live end");
    const away = await rowsOf(page, hcKey);
    assert.ok(away.some((row) => /^\s*\d{1,2}\s*$/.test(row)), "earlier lines of the 150 are drawn");
    for (let pages = 0; pages < 6 && !(await showsEnd()); pages++) { await page.chord(SHIFT, PAGE_DOWN); await delay(300); }
    assert.equal(await showsEnd(), true, "Shift+PageDown returned to the live end");
    writeFileSync(new URL("terminal-real-1440-hc.png", SHOTS), await page.screenshot());
    // The hc terminal goes the same confirmed way (terminal.kill), which also leaves the fixture as it was found.
    await paneMenu(page, "Close pane");
    await page.until(() => !!document.querySelector("dialog[open]"), "the confirm asks for the hc terminal");
    await page.textClick("Close pane", "dialog[open] button");
    await page.until((sel) => !document.querySelector(sel), "the hc terminal is gone", 10000, paneSel(hcKey));
  });

  assert.deepEqual(page.err(), [], "no console errors");
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll("[data-frames-lost]")].map((pane) => `${pane.tagName}#${pane.id}:${pane.dataset.framesLost}`)), [], "no frame was lost to xterm (whole-screen: a pane counts what it could not draw)");
  console.log(`Firefox ${browser.ver}: real isolated Herdr 0.9.5 + hc 0.1.21 in v2: New tab + pane and tab rename in Herdr + split + confirmed close, paste vs Enter at 390, a divider drag Herdr applies, wheel scrollback, PTY grid = drawn grid, colour, readline ArrowUp, bracketed paste, hc Shift+PageUp/PageDown`);
} finally {
  await browser?.close();
  await app?.close();
  if (space) {
    for (const tab of (await snapshot()).tabs.filter((t) => t.workspace_id === space)) {
      if ((await snapshot()).tabs.some((t) => t.tab_id === tab.tab_id)) await tui.request("tab.close", { tab_id: tab.tab_id }).catch(() => {});
    }
    await tui.request("workspace.close", { workspace_id: space }).catch(() => {});
  }
  tui.close?.();
}
