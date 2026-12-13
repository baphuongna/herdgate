// Shared by the Insights suites (ticket 09): a fake Herdr TUI behind the real bridge, the call log, and the way into a tab.
// Each suite starts its own app, so a suite can run alone (the matrix rows insights-trends and insights-milestones say so).
import { setTimeout as delay } from "node:timers/promises";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

export const I = TESTID.insights;
export const id = (value) => `[data-testid="${value}"]`;
export const HOST = "4107fb0e1a7c26d4";

export const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "Alpha workspace", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "Tab one", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "First pane", focused: true, cwd: "/work/alpha", agent_status: "working" }],
  layouts: [{ workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 }, panes: [{ pane_id: "w1:p1", focused: true, rect: { x: 0, y: 0, width: 100, height: 40 } }], splits: [] }],
};

/** An app whose Herdr TUI answers `session.snapshot` and whatever `answer(method, params)` returns for the rest.
 *  `hold.promise`, when set, holds every `session.snapshot` answer until it settles (D14: the skeleton frame). */
export const startInsights = (answer, scope = "act", hold = { promise: null }) => startApp({
  fixture: "fake", scope,
  seed: (hc) => { hc.online = false; },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return hold.promise ? hold.promise.then(() => ({ snapshot })) : { snapshot };
      if (method === "pane.read") return { text: "$ " };
      return answer(method, params);
    };
  },
});

export const callsOf = (app, method) => app.tui.rpcCalls.filter((call) => call.method === method).map((call) => call.params);

const SUBVIEW_BTN = {
  Notes: I.activityNotesBtn,
  Milestones: I.activityMilestonesBtn,
  Trends: I.activityTrendsBtn,
};

/** Opens /activity (or /insights which redirects to /activity) and optionally navigates into a sub-view button (Notes / Milestones / Trends). */
export async function openInsights(browser, app, label, size = { width: 1440, height: 900 }, prepare) {
  const page = await browser.page(`${app.url}/activity`, size);
  if (prepare) { await page.eval(prepare); await page.navigate(`${app.url}/activity`); }
  await page.until((sel) => !!document.querySelector(sel), "the activity screen", 15000, id(I.screen));
  await page.until((sel) => !!document.querySelector(sel), "the sub-view buttons", 10000, id(I.activityMore));
  if (label && label !== "Activity") {
    await clickTab(page, label);
    await page.until((txt) => document.querySelector('[data-testid="insights-panel"]')?.dataset.tab === txt.toLowerCase(), `the ${label} panel`, 8000, label);
  }
  return page;
}

/** Opens a sub-view (Notes / Milestones / Trends) via its button below the Activity timeline, or returns to Activity. */
export async function clickTab(page, label) {
  if (label === "Activity") {
    const backSel = id(I.activityBack);
    const hasBack = await page.eval((sel) => !!document.querySelector(sel), backSel);
    if (hasBack) await page.click(backSel);
    await page.until((sel) => document.querySelector(sel)?.dataset.tab === "activity", "the Activity timeline", 8000, id(I.panel));
    return;
  }
  const btnId = SUBVIEW_BTN[label];
  if (!btnId) throw new Error(`unknown Activity sub-view: ${label}`);
  // If currently inside another sub-view, go back to the timeline first.
  const backSel = id(I.activityBack);
  if (await page.eval((sel) => !!document.querySelector(sel), backSel)) {
    await page.click(backSel);
  }
  await page.until((sel) => !!document.querySelector(sel), `the ${label} button`, 12000, id(btnId));
  await page.click(id(btnId));
}

/** Waits for a predicate on the node's side, with the node's own error text if it never holds. */
export const waitFor = async (check, label, ms = 8000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};

/**
 * WCAG contrast of every visible text node under `root`: its colour against the first opaque background up the tree
 * (colours normalised through a canvas, so oklch and alpha read as plain rgb). Returns the lowest ratio and who has it.
 */
export const contrastOf = (page, root) => page.eval((sel) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const rgba = (css) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = "#000"; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const over = (top, under) => top.slice(0, 3).map((c, i) => c * top[3] + under[i] * (1 - top[3]));
  const backdrop = (el) => {
    let color = [255, 255, 255];
    const chain = [];
    for (let node = el; node; node = node.parentElement) chain.push(node);
    for (const node of chain.reverse()) { const bg = rgba(getComputedStyle(node).backgroundColor); if (bg[3] > 0) color = over(bg, color); }
    return color;
  };
  const lum = ([r, g, b]) => { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  let min = Infinity, worst = "", n = 0;
  const rootEl = document.querySelector(sel);
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    // `data-empty` is the kit Select's placeholder (its label until a value is chosen): a hint, not text to read.
    if (!el || !node.textContent.trim() || el.getClientRects().length === 0 || el.closest("[aria-hidden='true'], .hv-sr-only, [data-empty]")) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || Number(style.opacity) === 0 || el.closest("[disabled]")) continue;
    const bg = backdrop(el);
    const fg = rgba(style.color);
    const value = ratio(over(fg, bg), bg);
    n += 1;
    if (value < min) { min = value; worst = `${el.tagName.toLowerCase()} "${node.textContent.trim().slice(0, 24)}"`; }
  }
  return { min, worst, n };
}, root);
