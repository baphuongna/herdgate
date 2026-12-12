// Ticket 12: renaming a pane, a tab and a space in v2 (FAKE Herdr TUI over the real /ws and the real adapter: behaviour,
// not the real-herdr row; `terminal-real-firefox.mjs` renames a real Herdr pane).
//   FIREFOX_BIN=... node test/ui/rename-firefox.mjs   (or `npm run verify -- --only rename`)
// What it proves, through v2's own DOM (scripts/testids.ts) and real keys:
//  - the pane menu's "Rename…" opens a dialog on the pane's current name, focused and selected;
//  - Escape and Cancel close it and send nothing; an empty name is refused with the reason and sends nothing;
//  - a write Herdr refuses is shown in the dialog in Herdr's words, the dialog stays open with the typed name;
//  - Enter saves: exactly one `pane.rename {pane_id, label}`, the dialog closes, the new name is drawn (Explorer row);
//  - the Explorer's row actions (Shift+F10) rename a tab (`tab.rename {tab_id, label}`, drawn in the tab strip) and a
//    space (`workspace.rename {workspace_id, label}`, drawn in the tree);
//  - at 390 px the pane menu opens the same dialog, inside the viewport, and it saves.
// Shots (the dialog at 1440 and 390, dark) go to tickets/12-shots/rename-*.png.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { AdapterError } from "../../adapter/index.ts";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

const W = TESTID.workbench;
const R = TESTID.rename;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/12-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const ENTER = "", ESCAPE = "", BACKSPACE = "", CONTROL = "";

// A stateful fake Herdr: a rename changes the snapshot it answers next, unless `refuse` names a reason. A refusal is
// thrown the way the real TUI backend turns Herdr's own RPC error into one (`AdapterError(code, message)`).
const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "Alpha workspace", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "Tab one", focused: true }, { workspace_id: "w1", tab_id: "t2", label: "Tab two" }],
  panes: [
    { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "First pane", focused: true, cwd: "/work/alpha" },
    { workspace_id: "w1", tab_id: "t2", pane_id: "w1:p2", label: "Second pane", cwd: "/work/beta" },
  ],
  layouts: [],
};
let refuse = null;
const app = await startApp({ fixture: "fake", seed: (hc) => { hc.online = false; }, seedTui: (tui) => {
  tui.nativeTerminal = true;
  tui.rpcHandler = (method, params) => {
    if (method === "session.snapshot") return { snapshot: structuredClone(snapshot) };
    if (method === "pane.read") return { text: `Peek of ${params.pane_id}\r\n$ ` };
    if (method.endsWith(".rename")) {
      if (refuse) throw new AdapterError("pane_rename_failed", refuse);
      if (method === "pane.rename") snapshot.panes.find((pane) => pane.pane_id === params.pane_id).label = params.label;
      if (method === "tab.rename") snapshot.tabs.find((tab) => tab.tab_id === params.tab_id).label = params.label;
      if (method === "workspace.rename") snapshot.workspaces.find((ws) => ws.workspace_id === params.workspace_id).label = params.label;
      return {};
    }
    return null;
  };
} });
const renames = () => app.tui.rpcCalls.filter((call) => call.method.endsWith(".rename"));

const browser = await firefox();
let failures = 0;
const step = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); } catch (error) { failures += 1; console.log(`FAIL ${name}\n     ${error.message.split("\n").slice(0, 12).join("\n     ")}`); }
};
const typeKeys = async (page, text) => { for (const ch of text) await page.key(ch === " " ? "" : ch); };
const dialogOpen = (page) => page.until((sel) => !!document.querySelector(`${sel}[open]`), "the rename dialog opened", 6000, id(R.dialog));
const dialogClosed = (page) => page.until((sel) => !document.querySelector(`${sel}[open]`), "the rename dialog closed", 6000, id(R.dialog));
const field = (page) => page.eval((sel) => { const el = document.querySelector(sel); return { value: el?.value, focused: document.activeElement === el, selected: el ? el.selectionEnd - el.selectionStart : -1 }; }, id(R.field));
const paneMenu = async (page) => {
  await page.click(id(W.paneMenu));
  await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length && el.innerText.trim() === "Rename…"), "Rename… in the pane menu", 4000);
  await page.textClick("Rename…", '[role="menuitem"]');
  await dialogOpen(page);
};
/** Shift+F10 on the Explorer row named `label` (`prefix` s:, t:, p:), then its "Rename…" action. */
const renameRow = async (page, prefix, label) => {
  await page.eval((p, l) => {
    const row = [...document.querySelectorAll(`[data-testid="explorer-tree"] [role=treeitem][data-id^="${p}"]`)].find((el) => el.textContent.includes(l));
    row.focus();
    row.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true }));
  }, prefix, label);
  await page.until((sel) => !!document.querySelector(sel), "the row's Rename… action", 5000, id(R.explorerAction));
  await page.click(id(R.explorerAction));
  await page.until(() => !document.querySelector('[data-testid="explorer-actions"]'), "the row actions closed first", 5000);
  await dialogOpen(page);
};
const rowShows = (page, prefix, label) => page.until((p, l) => [...document.querySelectorAll(`[data-testid="explorer-tree"] [role=treeitem][data-id^="${p}"]`)].some((el) => el.textContent.includes(l)), `the tree draws ${label}`, 8000, prefix, label);

try {
  const page = await browser.page(`${app.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  await page.until((sel) => !!document.querySelector(`${sel}[data-key="tui:w1:p1"]`), "the first Herdr pane", 15000, id(W.pane));
  await rowShows(page, "p:", "First pane");

  await step("pane menu: Rename… opens on the current name, focused and selected", async () => {
    await paneMenu(page);
    const now = await field(page);
    assert.deepEqual(now, { value: "First pane", focused: true, selected: "First pane".length });
    await delay(900); // the dialog's open transition settles before the shot
    writeFileSync(new URL("rename-1440-dark.png", SHOTS), await page.screenshot());
  });

  await step("Escape and Cancel close it and send nothing", async () => {
    await typeKeys(page, "Nope");
    await page.key(ESCAPE);
    await dialogClosed(page);
    await paneMenu(page);
    assert.equal((await field(page)).value, "First pane", "a reopened dialog starts on the current name again");
    await typeKeys(page, "Nope");
    await page.click(id(R.cancel));
    await dialogClosed(page);
    await delay(300);
    assert.equal(renames().length, 0, "no rename was sent");
  });

  await step("an empty name is refused with the reason and sends nothing", async () => {
    await paneMenu(page);
    await page.key(BACKSPACE);
    await page.key(ENTER);
    await page.until((sel) => document.querySelector(sel)?.textContent.includes("cannot be empty"), "the reason shown", 4000, id(R.error));
    assert.equal(await page.eval((sel) => !!document.querySelector(`${sel}[open]`), id(R.dialog)), true, "the dialog stays open");
    assert.equal(renames().length, 0, "no rename was sent");
  });

  await step("a write Herdr refuses is shown in its words and the dialog stays open", async () => {
    refuse = "label too long for Herdr";
    await typeKeys(page, "Build pane");
    await page.key(ENTER);
    await page.until((sel) => document.querySelector(sel)?.textContent.includes("label too long for Herdr"), "the refusal shown", 6000, id(R.error))
      .catch(async (error) => { throw new Error(`${error.message}: ${await page.eval((sel) => document.querySelector(sel)?.textContent ?? "(no error line)", id(R.error))}`); });
    assert.equal(await page.eval((sel) => !!document.querySelector(`${sel}[open]`), id(R.dialog)), true, "the dialog stays open");
    assert.equal((await field(page)).value, "Build pane", "the typed name is kept for another try");
    assert.deepEqual(renames().map((call) => [call.method, call.params]), [["pane.rename", { pane_id: "w1:p1", label: "Build pane" }]]);
  });

  await step("Save sends one pane.rename with the exact params and the new name is drawn", async () => {
    refuse = null;
    app.tui.rpcCalls.length = 0;
    await page.click(id(R.save));
    await dialogClosed(page);
    assert.deepEqual(renames().map((call) => [call.method, call.params]), [["pane.rename", { pane_id: "w1:p1", label: "Build pane" }]]);
    await rowShows(page, "p:", "Build pane");
    assert.deepEqual(page.err(), [], "no console errors");
  });

  await step("Tab strip: a tab's Rename… sends tab.rename and the tab strip draws the new name", async () => {
    app.tui.rpcCalls.length = 0;
    await page.eval((label) => {
      const tab = [...document.querySelectorAll('[data-testid="workbench-tabs"] [role="tab"]')].find((el) => el.textContent.includes(label));
      tab.focus();
      tab.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true }));
    }, "Tab two");
    await page.until((sel) => !!document.querySelector(sel), "the tab's Rename… action", 5000, id(R.explorerAction));
    await page.click(id(R.explorerAction));
    await page.until(() => !document.querySelector('[data-testid="explorer-actions"]'), "the row actions closed first", 5000);
    await dialogOpen(page);
    assert.equal((await field(page)).value, "Tab two");
    await typeKeys(page, "Logs");
    await page.key(ENTER);
    await dialogClosed(page);
    assert.deepEqual(renames().map((call) => [call.method, call.params]), [["tab.rename", { tab_id: "t2", label: "Logs" }]]);
    await page.until(() => [...document.querySelectorAll('[role="tab"]')].some((el) => el.textContent.trim() === "Logs"), "the tab strip draws Logs", 8000);
  });

  await step("Explorer: a space row's Rename… sends workspace.rename and the tree draws the new name", async () => {
    app.tui.rpcCalls.length = 0;
    await renameRow(page, "s:", "Alpha workspace");
    assert.equal((await field(page)).value, "Alpha workspace");
    await typeKeys(page, "Main");
    await page.key(ENTER);
    await dialogClosed(page);
    assert.deepEqual(renames().map((call) => [call.method, call.params]), [["workspace.rename", { workspace_id: "w1", label: "Main" }]]);
    await rowShows(page, "s:", "Main");
    assert.deepEqual(page.err(), [], "no console errors");
  });

  await step("390 px: the pane menu opens the same dialog inside the viewport, and it saves", async () => {
    const phone = await browser.page(`${app.url}/`, { width: 390, height: 844 });
    await phone.until((sel) => !!document.querySelector(sel), "a pane at 390", 15000, id(W.pane));
    const key = await phone.eval((sel) => document.querySelector(`${sel}[data-selected]`)?.dataset.key ?? document.querySelector(sel).dataset.key, id(W.pane));
    await paneMenu(phone);
    const box = await phone.eval((sel) => { const r = document.querySelector(`${sel}[open] .ui-dlgc__panel, ${sel}[open]`).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: innerWidth, h: innerHeight }; }, id(R.dialog));
    assert.ok(box.left >= 0 && box.right <= box.w && box.top >= 0 && box.bottom <= box.h, `the dialog fits the viewport: ${JSON.stringify(box)}`);
    assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scroll at 390");
    await delay(900);
    writeFileSync(new URL("rename-390-dark.png", SHOTS), await phone.screenshot());
    app.tui.rpcCalls.length = 0;
    await phone.chord(CONTROL, "a");
    await typeKeys(phone, "Phone pane");
    await phone.click(id(R.save));
    await dialogClosed(phone);
    assert.deepEqual(renames().map((call) => [call.method, call.params]), [["pane.rename", { pane_id: key.slice("tui:".length), label: "Phone pane" }]]);
    assert.deepEqual(phone.err(), [], "no console errors at 390");
  });
} finally {
  await browser.close();
  await app.close();
}
if (failures) { console.log(`rename: ${failures} step(s) failed`); process.exit(1); }
console.log("rename ok");
