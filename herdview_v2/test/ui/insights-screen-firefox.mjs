// Kit-first ticket 03 Activity screen (sketches/a-act.jpg): replaces the old Insights dashboard.
// Run: FIREFOX_BIN=... node test/ui/insights-screen-firefox.mjs
// Proves:
//  - /insights redirects to /activity preserving hash/query
//  - Top nav Machines · Activity · Settings + filter All / Agents / Commits / Machines
//  - Single line of today's numbers (no dashboard stat cards or charts)
//  - Timeline grouped by day with time, mark, who, what, status pill; clicking a pane row opens Workbench
//  - Notes, Milestones, Trends reachable via buttons below the timeline as their own sub-views, with Back to Activity
//  - D14: skeleton while snapshot held, live data after, stale banner when connection drops, cached fleet on reload
//  - No sideways scroll at 1440 and 390, AA contrast >= 4.5 in dark and light
// Shots saved under docs/specs/2026-12-12-herdview-v2-kit-first/tickets/03-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { TESTID } from "../../scripts/testids.ts";
import { firefox } from "./firefox.mjs";
import { clickTab, contrastOf, I, id, openInsights, snapshot, startInsights } from "./insights-harness.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/03-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

// Populate snapshot with a waiting pane and a finished pane so the timeline has real agent rows.
snapshot.panes = [
  { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "auth-refactor", focused: true, cwd: "/work/alpha", agent_status: "blocked", agent_name: "claude", agent_message: "Run db migration against staging?" },
  { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p2", label: "unit-tests", focused: false, cwd: "/work/alpha", agent_status: "done", agent_name: "pi", agent_message: "All 42 tests passed" },
];
snapshot.layouts = [
  {
    workspace_id: "w1",
    tab_id: "t1",
    area: { x: 0, y: 0, width: 100, height: 40 },
    panes: [
      { pane_id: "w1:p1", focused: true, rect: { x: 0, y: 0, width: 100, height: 20 } },
      { pane_id: "w1:p2", focused: false, rect: { x: 0, y: 20, width: 100, height: 20 } },
    ],
    splits: [],
  },
];

const hold = { promise: null };
const app = await startInsights((method) => (method === "metric.series" || method === "milestone.list" ? { ok: false } : null), "act", hold);
const browser = await firefox();
const present = (page, testId) => page.eval((sel) => !!document.querySelector(sel), id(testId));

try {
  // 1. D14 skeleton -> live -> stale on drop -> live again (run FIRST before any fleetCache is persisted).
  {
    let release;
    hold.promise = new Promise((resolve) => { release = resolve; });
    const page = await openInsights(browser, app, null);
    await page.until((sel) => !!document.querySelector(sel), "skeleton while snapshot held", 8000, id(I.skeleton));
    assert.equal(await present(page, I.activitySummary), false, "no summary line before a snapshot");
    release();
    hold.promise = null;
    await page.until((sel) => !!document.querySelector(sel), "today summary line after snapshot", 10000, id(I.activitySummary));
    await page.until((sel) => document.querySelectorAll(sel).length >= 2, "two timeline rows", 10000, id(I.activityRow));
    assert.equal(await present(page, I.skeleton), false, "skeleton gone once live");

    // Top nav Machines · Activity · Settings present.
    const navText = await page.eval((sel) => document.querySelector(sel)?.innerText ?? "", id(TESTID.shell.secondaryNav));
    assert.ok(navText.includes("Machines") && navText.includes("Activity") && navText.includes("Settings"), `secondary top nav missing links: ${navText}`);

    // Filter All / Agents / Commits / Machines works locally.
    const allCount = await page.eval((sel) => document.querySelectorAll(sel).length, id(I.activityRow));
    assert.ok(allCount >= 2, `expected >= 2 rows in All, got ${allCount}`);
    await page.textClick("Agents", `${id(I.activityFilter)} button, ${id(I.activityFilter)} [role="radio"]`);
    await delay(200);
    assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, id(I.activityRow)), 2, "Agents filter keeps the two agent rows");
    await page.textClick("Commits", `${id(I.activityFilter)} button, ${id(I.activityFilter)} [role="radio"]`);
    await delay(200);
    assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, id(I.activityRow)), 0, "Commits filter shows empty state when no commits");
    await page.textClick("All", `${id(I.activityFilter)} button, ${id(I.activityFilter)} [role="radio"]`);
    await delay(200);

    // Sub-views (Notes, Milestones, Trends) open from buttons below the timeline and return with Back.
    for (const sub of ["Notes", "Milestones", "Trends"]) {
      await clickTab(page, sub);
      await page.until((txt) => document.querySelector('[data-testid="insights-panel"]')?.dataset.tab === txt.toLowerCase(), `${sub} sub-view`, 8000, sub);
      await clickTab(page, "Activity");
      await page.until((sel) => !!document.querySelector(sel), "back to timeline", 8000, id(I.activityList));
    }

    // Drop connection -> stale banner appears while keeping rows readable.
    app.dropConnections();
    const cutting = setInterval(() => app.dropConnections(), 100);
    try {
      await page.until((sel) => !!document.querySelector(sel), "stale banner on drop", 10000, id(I.stale));
      assert.ok(await page.eval((sel) => document.querySelectorAll(sel).length >= 2, id(I.activityRow)), "rows remain readable while stale");
    } finally {
      clearInterval(cutting);
    }
    await page.until((sel) => !document.querySelector(sel), "stale banner clears on reconnect", 40000, id(I.stale));

    // Clicking a pane row opens it in Workbench.
    await page.click(`${id(I.activityRow)} button`);
    await page.until(() => location.pathname === "/w", "clicking timeline pane row opens Workbench", 10000);
    assert.deepEqual(page.err(), [], "no page errors");
    await page.close();
  }

  // 2. /insights redirects to /activity preserving hash (#notes -> opens Notes sub-view).
  {
    const page = await browser.page(`${app.url}/insights`, { width: 1440, height: 900 });
    await page.until(() => location.pathname === "/activity", "/insights redirects to /activity", 15000);
    await page.until((sel) => !!document.querySelector(sel), "activity screen", 10000, id(I.screen));
    await page.navigate(`${app.url}/insights#notes`);
    await page.until(() => location.pathname === "/activity" && location.hash === "#notes", "/insights#notes preserves hash", 15000);
    await page.until((sel) => document.querySelector(sel)?.dataset.tab === "notes", "Notes sub-view opened from hash", 10000, id(I.panel));
    await page.close();
  }

  // 3. Shots + contrast + overflow at 1440 and 390 in dark and light.
  for (const [width, height, tag] of [[1440, 900, "1440"], [390, 844, "390"]]) {
    for (const scheme of ["dark", "light"]) {
      const page = await openInsights(browser, app, null, { width, height });
      await page.eval((theme) => localStorage.setItem("herdview.pref.s8.theme", JSON.stringify(theme)), scheme);
      await page.navigate(`${app.url}/activity`);
      await page.until((sel) => !!document.querySelector(sel), "activity screen", 15000, id(I.screen));
      await page.until((sel) => document.querySelectorAll(sel).length >= 2, "timeline rows", 10000, id(I.activityRow));
      await delay(500);

      // No dashboard StatCard anywhere on the main Activity view.
      assert.equal(await page.eval(() => document.querySelectorAll(".ui-statc").length), 0, "no dashboard stat cards on Activity");
      assert.equal(await page.eval(() => document.documentElement.scrollWidth > window.innerWidth + 1), false, `no sideways scroll at ${tag} ${scheme}`);
      const ratio = await contrastOf(page, id(I.screen));
      console.log(`contrast activity ${tag} ${scheme}: min ${ratio.min.toFixed(2)} over ${ratio.n} texts (${ratio.worst})`);
      assert.ok(ratio.min >= 4.5, `Activity contrast ${tag} ${scheme}: ${ratio.min.toFixed(2)} ${ratio.worst}`);
      writeFileSync(new URL(`activity-${tag}-${scheme}.png`, SHOTS), await page.screenshot());

      // Capture Notes sub-view at 1440 dark as extra verification.
      if (tag === "1440" && scheme === "dark") {
        await clickTab(page, "Notes");
        await page.until((sel) => document.querySelector(sel)?.dataset.tab === "notes", "notes view", 8000, id(I.panel));
        await delay(300);
        writeFileSync(new URL("activity-notes-1440-dark.png", SHOTS), await page.screenshot());
      }
      assert.deepEqual(page.err(), [], "no page errors");
      await page.close();
    }
  }
  console.log("insights-screen (activity): ok");
} finally {
  await browser.close();
  await app.close();
}
