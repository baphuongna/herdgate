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

/** An app whose Herdr TUI answers `session.snapshot` and whatever `answer(method, params)` returns for the rest. */
export const startInsights = (answer, scope = "act") => startApp({
  fixture: "fake", scope,
  seed: (hc) => { hc.online = false; },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "pane.read") return { text: "$ " };
      return answer(method, params);
    };
  },
});

export const callsOf = (app, method) => app.tui.rpcCalls.filter((call) => call.method === method).map((call) => call.params);

/** Opens /insights and one of its tabs by label. */
export async function openInsights(browser, app, label, size = { width: 1440, height: 900 }, prepare) {
  const page = await browser.page(`${app.url}/insights`, size);
  if (prepare) { await page.eval(prepare); await page.navigate(`${app.url}/insights`); }
  await page.until((sel) => !!document.querySelector(sel), "the insights screen", 15000, id(I.screen));
  await page.until(() => document.querySelectorAll('[role="tab"]').length >= 6, "the six tabs", 10000);
  if (label) {
    await page.until((txt) => [...document.querySelectorAll('[role="tab"]')].some((el) => el.innerText.trim() === txt), `the ${label} tab`, 8000, label);
    await page.textClick(label, '[role="tab"]');
    await page.until((txt) => document.querySelector('[data-testid="insights-panel"]')?.dataset.tab === txt.toLowerCase(), `the ${label} panel`, 8000, label);
  }
  return page;
}

/** Clicks a tab once the strip has drawn (after a reload the strip is not there yet). */
export async function clickTab(page, label) {
  await page.until((txt) => [...document.querySelectorAll('[role="tab"]')].some((el) => el.innerText.trim() === txt && el.getClientRects().length > 0), `the ${label} tab`, 12000, label);
  await page.textClick(label, '[role="tab"]');
}

/** Waits for a predicate on the node's side, with the node's own error text if it never holds. */
export const waitFor = async (check, label, ms = 8000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};
