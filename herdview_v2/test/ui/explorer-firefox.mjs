// Matrix rows `explorer-activity`, `s6-explorer-move` (ticket 11, 05-screens §2): the Explorer over a real /ws to the real
// adapter with a FAKE Herdr TUI of twelve spaces.   FIREFOX_BIN=... node test/ui/explorer-firefox.mjs
// Checks: the tree is open before the first click; ten spaces then a "more" row that shows the rest; the keyboard walks the
// tree and Shift+F10 opens a row's actions; pin and hide persist across a reload; the order can be moved; a pane moves to
// another tab with the keyboard only and the adapter sees exactly one pane.move; a pane row opens the Workbench on that
// pane; Add machine opens the machine dialog; rows are 44px on a phone; shots to tickets/11-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, PRESETS } from "./firefox.mjs";
import { startApp } from "../helpers.ts";

const COUNT = 12;
const workspaces = Array.from({ length: COUNT }, (_, i) => ({ workspace_id: `w${i + 1}`, label: `Space ${i + 1}`, focused: i === 0 }));
const tabs = workspaces.flatMap((ws, i) => (i === 0
  ? [{ workspace_id: "w1", tab_id: "t1", label: "Tab one", focused: true }, { workspace_id: "w1", tab_id: "t2", label: "Tab two" }]
  : [{ workspace_id: ws.workspace_id, tab_id: `${ws.workspace_id}t`, label: "Main", focused: true }]));
const panes = workspaces.flatMap((ws, i) => (i === 0
  ? [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "First pane", focused: true, cwd: "/work/a" }, { workspace_id: "w1", tab_id: "t2", pane_id: "w1:p2", label: "Second pane", cwd: "/work/b" }]
  : [{ workspace_id: ws.workspace_id, tab_id: `${ws.workspace_id}t`, pane_id: `${ws.workspace_id}:p1`, label: `Pane ${i + 1}`, cwd: "/work" }]));
const snapshot = { focused_pane_id: "w1:p1", workspaces, tabs, panes, layouts: [] };

const app = await startApp({ fixture: "fake", seed: (hc) => { hc.online = false; }, seedTui: (tui) => {
  tui.nativeTerminal = true;
  tui.rpcHandler = (method, params) => {
    if (method === "session.snapshot") return { snapshot };
    if (method === "pane.read") return { text: `Peek of ${params.pane_id}\r\n$ ` };
    if (method === "pane.move") return { changed: true };
    return null;
  };
} });
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/11-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const shot = async (page, name) => writeFileSync(new URL(name, SHOTS), await page.screenshot());
const click = (page, testid) => page.eval((t) => document.querySelector(`[data-testid="${t}"]`).click(), testid);
const spaceLabels = (page) => page.eval(() => [...document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="s:"]')].map((el) => el.textContent.trim().replace(/\s+/g, " ")));
/** Shift+F10 on the row of the space or pane named `label`: the keyboard's "actions of this row". */
const actionsOf = (page, prefix, label) => page.eval((p, l) => {
  const row = [...document.querySelectorAll(`[data-testid="explorer-tree"] [role=treeitem][data-id^="${p}"]`)].find((el) => el.textContent.includes(l));
  row.focus();
  row.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true }));
}, prefix, label);
const loaded = (page) => page.until(() => document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="s:"]').length > 0, "spaces listed", 20000);

const browser = await firefox();
let failures = 0;
const step = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); } catch (error) { failures += 1; console.log(`FAIL ${name}\n     ${error.message.split("\n")[0]}`); }
};
try {
  const page = await browser.page(`${app.url}/agents`, PRESETS.desktop.viewport, { firstRun: true });
  await loaded(page);
  await delay(500);

  await step("the tree is open before the first click; ten spaces then a more row", async () => {
    assert.equal((await spaceLabels(page)).length, 10, "ten spaces shown");
    assert.ok(await page.eval(() => document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="p:"]').length > 0), "panes visible without opening anything");
    assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="explorer-more"]').length), 1);
    await shot(page, "explorer-tree-1440.png");
    await click(page, "explorer-more");
    await page.until(() => document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="s:"]').length === 12, "all twelve", 5000);
  });

  await step("Shift+F10 opens a space's actions; pin moves it first and survives a reload", async () => {
    await actionsOf(page, "s:", "Space 7");
    await page.until(() => !!document.querySelector('[data-testid="explorer-actions"]'), "actions dialog", 5000);
    await click(page, "explorer-action-pin");
    await page.until(() => !document.querySelector('[data-testid="explorer-actions"]'), "actions closed", 5000);
    assert.match((await spaceLabels(page))[0], /Space 7/, "pinned first");
    await page.navigate(`${app.url}/agents`);
    await loaded(page);
    await delay(500);
    assert.match((await spaceLabels(page))[0], /Space 7/, "still first after reload");
  });

  await step("hide removes a space, a toggle shows it again, and it survives a reload", async () => {
    await page.eval(() => document.querySelector('[data-testid="explorer-more"]')?.click());
    await delay(300);
    await actionsOf(page, "s:", "Space 3");
    await page.until(() => !!document.querySelector('[data-testid="explorer-actions"]'), "actions dialog", 5000);
    await click(page, "explorer-action-hide");
    await page.until(() => !!document.querySelector('[data-testid="explorer-hidden-toggle"]'), "hidden toggle", 5000);
    assert.ok(!(await spaceLabels(page)).some((label) => label.includes("Space 3")), "Space 3 is hidden");
    await page.navigate(`${app.url}/agents`);
    await loaded(page);
    await delay(500);
    await page.eval(() => document.querySelector('[data-testid="explorer-more"]')?.click());
    assert.ok(!(await spaceLabels(page)).some((label) => label.includes("Space 3")), "still hidden after reload");
    await click(page, "explorer-hidden-toggle");
    await page.until(() => [...document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="s:"]')].some((el) => el.textContent.includes("Space 3")), "shown again", 5000);
  });

  await step("order: move a space up", async () => {
    const before = await spaceLabels(page);
    const index = before.findIndex((label) => label.includes("Space 5"));
    await actionsOf(page, "s:", "Space 5");
    await page.until(() => !!document.querySelector('[data-testid="explorer-actions"]'), "actions dialog", 5000);
    await click(page, "explorer-action-up");
    await delay(400);
    const after = await spaceLabels(page);
    assert.equal(after.findIndex((label) => label.includes("Space 5")), index - 1, "one step up");
    await page.key("");
    await page.until(() => !document.querySelector('[data-testid="explorer-actions"]'), "actions closed", 5000);
  });

  await step("a pane moves to another tab with the keyboard only; one pane.move is sent", async () => {
    app.tui.rpcCalls.length = 0;
    await actionsOf(page, "p:", "First pane");
    await page.until(() => !!document.querySelector('[data-testid="explorer-actions"]'), "actions dialog", 5000);
    await click(page, "explorer-action-move");
    await page.until(() => !!document.querySelector('[data-testid="explorer-move"]'), "move dialog", 5000);
    await shot(page, "explorer-move-1440.png");
    await click(page, "explorer-move-target");
    await page.until(() => !document.querySelector('[data-testid="explorer-move"]'), "move closed", 5000);
    const deadline = Date.now() + 5000;
    while (!app.tui.rpcCalls.some((call) => call.method === "pane.move") && Date.now() < deadline) await delay(100);
    assert.equal(app.tui.rpcCalls.filter((call) => call.method === "pane.move").length, 1, "exactly one pane.move");
  });

  await step("a pane row opens the Workbench on that pane", async () => {
    // Ticket 16: Space 4 holds one pane, so its row is the space's and "Pane 4" is its second line.
    await page.eval(() => [...document.querySelectorAll('[data-testid="shell-pane-row"]')].find((el) => el.textContent.includes("Pane 4")).click());
    await page.until(() => location.pathname.startsWith("/w"), "workbench opened", 10000);
    assert.match(await page.eval(() => location.hash), /pane=/, "the link names the pane");
  });

  await step("Add machine opens the machine dialog", async () => {
    await page.navigate(`${app.url}/agents`);
    await page.until(() => !!document.querySelector('[data-testid="explorer-add-machine"]:not([disabled])'), "add machine enabled", 15000);
    await click(page, "explorer-add-machine");
    await page.until(() => !!document.querySelector('[data-testid="machines-dialog"]'), "machine dialog", 5000);
    await page.key("");
  });

  await step("phone: rows are touch-sized and nothing runs off the screen", async () => {
    const p = await browser.page(`${app.url}/`, { width: 390, height: 844 }, { dpr: 3 });
    await p.until(() => !!document.querySelector('[data-testid="shell-sidebar-toggle"]'), "toggle", 15000);
    await click(p, "shell-sidebar-toggle");
    await p.until(() => document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem]').length > 0, "rows", 10000);
    await delay(700);
    const small = await p.eval(() => [...document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem]')].filter((el) => el.getBoundingClientRect().height < 43.5).length);
    assert.equal(small, 0, "every row is at least 44px");
    const sideways = await p.eval(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(sideways <= 0, "no sideways scroll");
    await shot(p, "explorer-390-rows.png");
    await p.close();
  });
} catch (error) {
  failures += 1;
  console.log(`FAIL ${error.stack}`);
} finally {
  await browser.close();
  await app.close?.();
}
process.exit(failures ? 1 : 0);
