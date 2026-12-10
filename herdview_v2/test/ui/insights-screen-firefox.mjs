// Ticket 09 Insights screen: shots and numbers. Run: FIREFOX_BIN=... node test/ui/insights-screen-firefox.mjs
// Proves: every one of the six tabs draws a panel (Overview, Activity, Trends, Milestones, Notes, Lab), the Overview
// shows its counters and the loop status, nothing scrolls sideways at 1440 or 390, and every visible text keeps WCAG AA
// contrast (>= 4.5) in dark and light (the lowest ratio is printed). Shots: insights-<tab>-<width>-<scheme>.png.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { clickTab, contrastOf, I, id, openInsights, startInsights } from "./insights-harness.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const TABS = ["Overview", "Activity", "Trends", "Milestones", "Notes", "Lab"];
const app = await startInsights((method) => (method === "metric.series" || method === "milestone.list" ? { ok: false } : null));
const browser = await firefox();
try {
  for (const [width, height, tag] of [[1440, 900, "1440"], [390, 844, "390"]]) {
    for (const scheme of ["dark", "light"]) {
      const page = await openInsights(browser, app, null, { width, height });
      await page.eval((theme) => localStorage.setItem("herdview.pref.s8.theme", JSON.stringify(theme)), scheme);
      await page.navigate(`${app.url}/insights`);
      await page.until((sel) => !!document.querySelector(sel), "the screen", 15000, id(I.screen));
      for (const label of TABS) {
        await clickTab(page, label);
        await page.until((txt) => document.querySelector('[data-testid="insights-panel"]')?.dataset.tab === txt.toLowerCase(), `the ${label} panel`, 8000, label);
        await delay(label === "Overview" ? 1500 : 900);
        if (label === "Overview") {
          await page.until((sel) => !!document.querySelector(sel), "the Overview counters", 10000, id(I.statNeeds));
          assert.ok(await page.eval((sel) => !!document.querySelector(sel), id(I.loop)), "the loop status is in the Overview");
        }
        assert.equal(await page.eval(() => document.documentElement.scrollWidth > window.innerWidth + 1), false, `no sideways scroll in ${label} at ${tag} ${scheme}`);
        const ratio = await contrastOf(page, id(I.screen));
        console.log(`contrast insights ${label} ${tag} ${scheme}: min ${ratio.min.toFixed(2)} over ${ratio.n} texts (${ratio.worst})`);
        assert.ok(ratio.min >= 4.5, `${label} contrast ${tag} ${scheme}: ${ratio.min.toFixed(2)} ${ratio.worst}`);
        writeFileSync(new URL(`insights-${label.toLowerCase()}-${tag}-${scheme}.png`, SHOTS), await page.screenshot());
      }
      assert.deepEqual(page.err(), [], "no page errors");
      await page.close();
    }
  }
  console.log("insights-screen: ok");
} finally {
  await browser.close();
  await app.close();
}
