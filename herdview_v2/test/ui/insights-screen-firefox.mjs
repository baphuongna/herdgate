// Ticket 09 Insights screen: shots and numbers. Run: FIREFOX_BIN=... node test/ui/insights-screen-firefox.mjs
// Proves: every one of the six tabs draws a panel (Overview, Activity, Trends, Milestones, Notes, Lab), the Overview
// shows its counters and the loop status, nothing scrolls sideways at 1440 or 390, and every visible text keeps WCAG AA
// contrast (>= 4.5) in dark and light (the lowest ratio is printed). Shots: insights-<tab>-<width>-<scheme>.png.
// D14 first: the skeleton before a snapshot, live data after it, the stale banner over the confirmed fleet when the
// connection is lost (insights-stale-1440-dark.png), live again when it is back. Then the cached fleet on a fresh load:
// a reload while the snapshot is held draws the last confirmed fleet at once (the first frame of the screen already has
// it, and no bare skeleton frame is ever drawn), marked cached with its age (insights-cached-1440-dark.png); live data
// replaces it; a reload with no connection (`?offline`) stays on it under the banner; with "Save notes on this device"
// off nothing is persisted and what was cached is removed.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { clickTab, contrastOf, I, id, openInsights, snapshot, startInsights } from "./insights-harness.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const TABS = ["Overview", "Activity", "Trends", "Milestones", "Notes", "Lab"];
const hold = { promise: null };
const app = await startInsights((method) => (method === "metric.series" || method === "milestone.list" ? { ok: false } : null), "act", hold);
const browser = await firefox();
const present = (page, testId) => page.eval((sel) => !!document.querySelector(sel), id(testId));
const CACHE_KEY = "herdview.pref.insights.fleetCache";
const storedCache = (page) => page.eval((key) => localStorage.getItem(key), CACHE_KEY);
const panesValue = (page) => page.eval((sel) => document.querySelector(sel)?.dataset.value ?? null, id(I.statPanes));

/**
 * A fresh load of `url` in `page`, watched from the new document's first moments: a MutationObserver (its callbacks run
 * before the next paint) records whether the bare skeleton is ever in the DOM, and what the first frame holding the
 * screen held. Installed before React mounts the screen, or the watch says so and the suite fails rather than guess.
 */
async function watchedLoad(page, url) {
  const before = await page.eval(() => performance.timeOrigin);
  await page.navigate(url, "none");
  const deadline = Date.now() + 15000;
  for (;;) {
    const installed = await page.eval((origin, skeleton, screen, cached, panes) => {
      if (performance.timeOrigin === origin) return false;
      if (window.__d14) return true;
      const seen = { skeleton: false, screenAtInstall: !!document.querySelector(screen), first: null };
      const look = () => {
        if (document.querySelector(skeleton)) seen.skeleton = true;
        if (seen.first === null && document.querySelector(screen)) {
          seen.first = { cached: !!document.querySelector(cached), panes: document.querySelector(panes)?.dataset.value ?? null, banner: document.querySelector('[data-testid="insights-stale"][data-cached]')?.textContent ?? null };
        }
      };
      new MutationObserver(look).observe(document, { subtree: true, childList: true });
      look();
      window.__d14 = seen;
      return true;
    }, before, id(I.skeleton), id(I.screen), id(I.cached), id(I.statPanes)).catch(() => false);
    if (installed) break;
    if (Date.now() > deadline) throw new Error("the new document never answered");
    await delay(10);
  }
  await page.until((sel) => !!document.querySelector(sel), "the insights screen", 15000, id(I.screen));
  return () => page.eval(() => window.__d14);
}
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
  // D14, the cached fleet on a fresh load. The visit above confirmed one pane live, so this device holds it.
  {
    const page = await openInsights(browser, app, null);
    await page.until((sel) => !!document.querySelector(sel), "live data", 10000, id(I.statPanes));
    const cached = JSON.parse(JSON.parse(await storedCache(page)));
    assert.equal(cached.counts.panes, 1, "the confirmed fleet was persisted");
    assert.deepEqual(cached.rows, [{ name: cached.rows[0].name, status: "running" }], "only a name and a lane per pane");
    assert.ok(!JSON.stringify(cached).includes("/work/alpha") && !JSON.stringify(cached).includes("w1:p1"), "no task line, no pane key");
    // Make it five minutes old, and give the host a second pane: the reload's live data then differs from the cache.
    await page.eval((key) => {
      const value = JSON.parse(JSON.parse(localStorage.getItem(key)));
      value.at = Date.now() - 5 * 60_000;
      localStorage.setItem(key, JSON.stringify(JSON.stringify(value)));
    }, CACHE_KEY);
    const firstPane = snapshot.panes[0];
    snapshot.panes.push({ ...firstPane, pane_id: "w1:p2", label: "Second pane", focused: false, agent_status: "blocked" });
    snapshot.layouts[0].panes.push({ pane_id: "w1:p2", focused: false, rect: { x: 0, y: 20, width: 100, height: 20 } });
    let release;
    hold.promise = new Promise((resolve) => { release = resolve; });
    try {
      const seen = await watchedLoad(page, `${app.url}/insights`);
      await page.until((sel) => !!document.querySelector(sel), "the cached fleet", 8000, id(I.cached));
      await delay(1000);
      const watch = await seen();
      assert.equal(watch.screenAtInstall, false, "the watch began before the screen mounted");
      assert.ok(watch.first?.cached, `the screen's first frame already holds the cached fleet: ${JSON.stringify(watch.first)}`);
      assert.equal(watch.first.panes, "1", "the first frame's count is the cached one");
      assert.match(watch.first.banner ?? "", /5 min ago/, "the first frame says the fleet is cached and how old");
      assert.equal(watch.skeleton, false, "no bare skeleton frame on a fresh load with a cache");
      assert.equal(await panesValue(page), "1", "the cached count holds while the snapshot is held back");
      assert.equal(await page.eval((sel) => document.querySelector(sel)?.dataset.cached !== undefined, id(I.stale)), true, "marked cached");
      writeFileSync(new URL("insights-cached-1440-dark.png", SHOTS), await page.screenshot());
      await clickTab(page, "Activity");
      await page.until((sel) => document.querySelectorAll(sel).length === 1, "the cached pane row", 8000, `${id(I.fleetRow)}[data-cached]`);
      await clickTab(page, "Overview");
    } finally {
      release();
      hold.promise = null;
    }
    await page.until((sel) => document.querySelector(sel)?.dataset.value === "2", "live data replaces the cache", 15000, id(I.statPanes));
    assert.equal(await present(page, I.cached), false, "nothing cached is drawn once live data is in");
    assert.equal(await present(page, I.stale), false, "live data is not marked stale");
    await page.until((key) => JSON.parse(JSON.parse(localStorage.getItem(key) ?? "\"null\"") ?? "null")?.counts.panes === 2, "the new live fleet is persisted", 8000, CACHE_KEY);
    console.log("insights D14: a fresh load draws the cached fleet with its age, live replaces it");

    // No connection at all: the cached fleet stays, under the banner, and never turns into a skeleton.
    const offline = await watchedLoad(page, `${app.url}/insights?offline`);
    await page.until((sel) => !!document.querySelector(sel), "the cached fleet offline", 8000, id(I.cached));
    for (let n = 0; n < 8; n++) { assert.equal(await panesValue(page), "2", "the cached count stays offline"); await delay(250); }
    assert.equal((await offline()).skeleton, false, "no bare skeleton offline");
    assert.equal(await present(page, I.stale), true, "offline: under the stale banner");
    console.log("insights D14: offline stays on the cached fleet");

    // "Save notes on this device" off: what was cached is removed, and a live visit persists nothing.
    await page.eval(() => localStorage.setItem("herdview.pref.insights.notes.save", JSON.stringify("0")));
    const off = await watchedLoad(page, `${app.url}/insights`);
    await page.until((sel) => document.querySelector(sel)?.dataset.value === "2", "live data with storage off", 15000, id(I.statPanes));
    await delay(1500);
    assert.equal(await storedCache(page), null, "storage off: nothing persisted, the old cache removed");
    assert.equal((await off()).first?.cached, false, "storage off: the cache is not drawn");
    await page.eval(() => localStorage.removeItem("herdview.pref.insights.notes.save"));
    console.log("insights D14: with device storage off nothing is persisted");
    snapshot.panes.pop();
    snapshot.layouts[0].panes.pop();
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
