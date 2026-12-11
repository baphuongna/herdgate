// Ticket 09 Insights screen: shots and numbers. Run: FIREFOX_BIN=... node test/ui/insights-screen-firefox.mjs
// Proves: every one of the six tabs draws a panel (Overview, Activity, Trends, Milestones, Notes, Lab), the Overview
// shows its counters and the loop status, nothing scrolls sideways at 1440 or 390, and every visible text keeps WCAG AA
// contrast (>= 4.5) in dark and light (the lowest ratio is printed). Shots: insights-<tab>-<width>-<scheme>.png.
// D14 first: the skeleton before a snapshot, live data after it, the stale banner over the confirmed fleet when the
// connection is lost (insights-stale-1440-dark.png), live again when it is back.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { clickTab, contrastOf, I, id, openInsights, startInsights } from "./insights-harness.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const TABS = ["Overview", "Activity", "Trends", "Milestones", "Notes", "Lab"];
const hold = { promise: null };
const app = await startInsights((method) => (method === "metric.series" || method === "milestone.list" ? { ok: false } : null), "act", hold);
const browser = await firefox();
const present = (page, testId) => page.eval((sel) => !!document.querySelector(sel), id(testId));
try {
  // D14, client-rendered: a skeleton at once, then live data; a lost connection leaves the confirmed fleet on screen
  // marked stale, and the live data comes back with the connection. The snapshot is held so the first frame can be read.
  {
    let release;
    hold.promise = new Promise((resolve) => { release = resolve; });
    const page = await openInsights(browser, app, null);
    await page.until((sel) => !!document.querySelector(sel), "the skeleton while no host has confirmed a snapshot", 8000, id(I.skeleton));
    await delay(1500);
    assert.equal(await present(page, I.skeleton), true, "the skeleton holds until a snapshot is confirmed");
    assert.equal(await present(page, I.statPanes), false, "no counter is drawn before a snapshot");
    assert.equal(await present(page, I.stale), false, "nothing is stale before anything was confirmed");
    release();
    hold.promise = null;
    await page.until((sel) => !!document.querySelector(sel), "live data after the snapshot", 10000, id(I.statPanes));
    assert.equal(await present(page, I.skeleton), false, "the skeleton is gone with live data");
    assert.equal(await present(page, I.stale), false, "live data is not marked stale");
    assert.equal(await page.eval((sel) => Number(document.querySelector(sel)?.dataset.value), id(I.statPanes)), 1, "the one pane of the snapshot");
    // The connection is lost: the bridge cuts every socket, and keeps cutting each reconnect, until the suite stops it.
    app.dropConnections();
    const cutting = setInterval(() => app.dropConnections(), 100);
    const panesOf = () => page.eval((sel) => document.querySelector(sel)?.dataset.value ?? null, id(I.statPanes));
    try {
      await page.until((sel) => !!document.querySelector(sel), "the stale banner once the connection is lost", 10000, id(I.stale));
      for (let n = 0; n < 6; n++) { assert.equal(await panesOf(), "1", "what was confirmed stays readable while stale: the one pane, not zero"); await delay(250); }
      assert.equal(await present(page, I.skeleton), false, "a lost connection does not blank the screen");
      await page.until((sel) => !!document.querySelector(sel), "the stale banner for the shot", 10000, id(I.stale));
      writeFileSync(new URL("insights-stale-1440-dark.png", SHOTS), await page.screenshot());
    } finally {
      clearInterval(cutting);
    }
    await page.until((sel) => !document.querySelector(sel), "the stale banner leaves when the connection is back", 40000, id(I.stale));
    assert.equal(await panesOf(), "1", "live data again");
    console.log("insights D14: skeleton, live, stale on a lost connection, live again");
    await page.close();
  }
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
