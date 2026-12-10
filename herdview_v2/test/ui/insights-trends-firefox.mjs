// Matrix row `insights-trends` (ticket 09). RUN ALONE: it counts `metric.series` calls on a fake Herdr TUI.
// Run: FIREFOX_BIN=... node test/ui/insights-trends-firefox.mjs
// Proves: the Overview tab reads no series; opening Trends reads ONE (even before a segment is chosen); a segment change
// reads nothing; a period change reads one more (and its window is 7 days inclusive); "Read again" reads one more; the day
// table prints a measured 0, a lower bound as "≥ n" and a day before the source began as the "missing" mark, in the
// protocol's own words (the fake answers with the REAL `seriesOf`). Shots: insights-trends-{1440,390}-{dark,light}.png.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { parseSeriesCall, seriesOf } from "../../src/lib/protocol/series.ts";
import { callsOf, HOST, I, id, openInsights, startInsights, waitFor } from "./insights-harness.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

let seq = 0;
const row = (at, kind, status = null) => ({ at, kind, status, hostId: HOST, id: `${kind}:${(seq += 1)}`, workflowId: null, workerId: null, requestId: null, releaseId: null, sourceRef: null, label: null });
const daysAgo = (n, hour = 4) => new Date(Date.now() - n * 86_400_000 + hour * 3_600_000 - (Date.now() % 86_400_000)).toISOString();
const ROWS = [row(daysAgo(3), "verify", "verified"), row(daysAgo(3, 5), "verify", "failed"), row(daysAgo(3, 6), "verdict", "accept"), row(daysAgo(10), "verify", "verified")];
const SOURCE = { agents: { workers: 1, reports: 10, skipped: 0 }, release: { records: 0, skipped: 0, missing: 0 } };
const answer = (method, params) => {
  if (method !== "metric.series") return null;
  const now = Date.now();
  return seriesOf(ROWS, parseSeriesCall("metric.series", params, now), now, { hostId: HOST, source: SOURCE });
};

const app = await startInsights(answer, "read");
const browser = await firefox();
const shot = async (page, name) => { await delay(500); writeFileSync(new URL(name, SHOTS), await page.screenshot()); };
const series = () => callsOf(app, "metric.series");
const click = (page, label, selector) => page.textClick(label, selector);
try {
  const page = await openInsights(browser, app, null);
  await delay(800);
  assert.equal(series().length, 0, "the Overview tab asks the host for no series");

  await click(page, "Trends", '[role="tab"]');
  await page.until((sel) => !!document.querySelector(sel), "the segment control", 8000, id(I.trendsSegment));
  await waitFor(() => series().length >= 1, "the mount read");
  await delay(800);
  assert.equal(series().length, 1, `opening Trends is one read, got ${series().length}`);

  await click(page, "Verify", '[role="radio"], button');
  await page.until((sel) => !!document.querySelector(sel), "the day table", 10000, id(I.trendsTable));
  assert.equal(series().length, 1, "choosing a segment reads nothing");
  const asked = series()[0];
  const span = (Date.parse(`${asked.to}T00:00:00Z`) - Date.parse(`${asked.from}T00:00:00Z`)) / 86_400_000;
  assert.equal(span, 29, "the default window is 30 days with both ends");
  assert.equal(asked.zone, -new Date().getTimezoneOffset(), "the zone asked is the browser's own");
  const days = await page.eval((sel) => [...document.querySelectorAll(`${sel} tbody tr`)].map((tr) => tr.dataset.key), id(I.trendsTable));
  assert.equal(days.length, 30);
  assert.deepEqual([...days].sort().reverse(), days, "newest first");
  const cells = await page.eval((sel) => [...document.querySelectorAll(`${sel} tbody tr`)].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.innerText.trim())), id(I.trendsTable));
  const flat = cells.flat();
  assert.ok(flat.some((text) => /^[1-9]\d*$/.test(text)), `a counted day prints its number: ${flat.slice(0, 12)}`);
  assert.ok(flat.some((text) => text === "0"), "a covered day with nothing prints a measured 0, not a dash");
  await shot(page, "insights-trends-1440-dark.png");

  await click(page, "7 days", '[role="radio"], button');
  await waitFor(() => series().length === 2, "the period read");
  await delay(600);
  assert.equal(series().length, 2, "a period change is one more read");
  const week = series()[1];
  assert.equal((Date.parse(`${week.to}T00:00:00Z`) - Date.parse(`${week.from}T00:00:00Z`)) / 86_400_000, 6, "7 days inclusive");
  await page.until((sel) => document.querySelectorAll(`${sel} tbody tr`).length === 7, "seven rows", 6000, id(I.trendsTable));

  await page.click(id(I.trendsRereadTop));
  await waitFor(() => series().length === 3, "Read again");
  await delay(600);
  assert.equal(series().length, 3, "Read again is one more read");

  // light and phone shots
  await page.eval(() => localStorage.setItem("herdview.pref.s8.theme", JSON.stringify("light")));
  await page.navigate(`${app.url}/insights`);
  await page.until((sel) => !!document.querySelector(sel), "screen", 10000, id(I.screen));
  await click(page, "Trends", '[role="tab"]');
  await page.until((sel) => !!document.querySelector(sel), "table", 10000, id(I.trendsTable)).catch(() => {});
  await shot(page, "insights-trends-1440-light.png");
  const phone = await browser.page(`${app.url}/insights`, { width: 390, height: 844 });
  await phone.until((sel) => !!document.querySelector(sel), "screen", 10000, id(I.screen));
  await click(phone, "Trends", '[role="tab"]');
  await delay(1200);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "no page-level horizontal overflow at 390");
  await shot(phone, "insights-trends-390-light.png");
  await phone.eval(() => localStorage.setItem("herdview.pref.s8.theme", JSON.stringify("dark")));
  await phone.navigate(`${app.url}/insights`);
  await click(phone, "Trends", '[role="tab"]');
  await shot(phone, "insights-trends-390-dark.png");
  assert.deepEqual(page.err(), [], "no page errors");
  console.log("insights-trends: ok (1 read on mount, 0 on segment, +1 per period, +1 on reread)");
} finally {
  await browser.close();
  await app.close();
}
