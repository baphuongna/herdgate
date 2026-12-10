// Matrix row `insights-milestones` (ticket 09). RUN ALONE: it counts `milestone.list` calls on a fake Herdr TUI.
// Run: FIREFOX_BIN=... node test/ui/insights-milestones-firefox.mjs
// Proves: the Overview tab reads no milestones; opening Milestones is ONE read with no cursor; "Load more" is one more read
// carrying the cursor of the last row; a page that overlaps the previous one (its first row repeated) adds only the new rows
// (deduped); the filter by group is local (no read); the end of the list hides "Load more". The fake answers through the
// REAL `toMilestonePage`, so a malformed row would be dropped and the count would show it. Shots: insights-milestones-*.png.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { cursorOf, toMilestonePage } from "../../src/lib/protocol/milestones.ts";
import { callsOf, HOST, I, id, openInsights, startInsights, waitFor } from "./insights-harness.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

const row = (i) => {
  const kind = ["request", "verdict", "verify"][i % 3];
  const requestId = `aabbccdd-0000-4000-8000-${i.toString(16).padStart(12, "0")}`;
  return { at: new Date(Date.UTC(2026, 11, 8, 0, 0, -i)).toISOString(), kind, id: `${kind}:${requestId}`, hostId: HOST, workflowId: "abcd", workerId: "aabbccdd-0000-4000-8000-000000000100", requestId, releaseId: null, sourceRef: null, status: null, label: null };
};
const first = Array.from({ length: 12 }, (_, i) => row(i + 1));
const CURSOR = cursorOf(first.at(-1));
const second = [first.at(-1), ...Array.from({ length: 4 }, (_, i) => row(i + 13))]; // the first row repeats: an overlap
const answer = (method, params) => {
  if (method !== "milestone.list") return null;
  const more = params?.cursor === CURSOR;
  return toMilestonePage({ ok: true, rows: more ? second : first, nextCursor: more ? null : CURSOR, asOf: "2026-12-08T00:01:00.000Z", source: { agents: { workers: 1, reports: 16, skipped: 0 } } });
};

const app = await startInsights(answer, "read");
const browser = await firefox();
const shot = async (page, name) => { await delay(500); writeFileSync(new URL(name, SHOTS), await page.screenshot()); };
const lists = () => callsOf(app, "milestone.list");
const rows = (page) => page.eval((sel) => document.querySelectorAll(sel).length, id(I.milestonesRow));
try {
  const page = await openInsights(browser, app, null);
  await delay(800);
  assert.equal(lists().length, 0, "the Overview tab reads no milestones");

  await page.textClick("Milestones", '[role="tab"]');
  await page.until((sel) => document.querySelectorAll(sel).length === 12, "twelve rows", 10000, id(I.milestonesRow));
  assert.equal(lists().length, 1, "opening the tab is one read");
  assert.equal(lists()[0].cursor, undefined, "the first read has no cursor");
  await shot(page, "insights-milestones-1440-dark.png");

  await page.until((sel) => !!document.querySelector(sel), "Load more", 4000, id(I.milestonesMore));
  await page.click(id(I.milestonesMore));
  await waitFor(() => lists().length === 2, "the next page read");
  assert.equal(lists()[1].cursor, CURSOR, "the next page carries the cursor of the last row");
  await page.until((sel) => document.querySelectorAll(sel).length === 16, "sixteen rows (the repeated row counted once)", 8000, id(I.milestonesRow));
  assert.equal(await rows(page), 16, "12 + 5 rows with one overlap = 16");
  const keys = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => el.dataset.key), id(I.milestonesRow));
  assert.equal(new Set(keys).size, keys.length, "no row appears twice");
  assert.equal(await page.eval((sel) => document.querySelector(sel) === null, id(I.milestonesMore)), true, "the end of the list hides Load more");

  await page.textClick("Verdict", '[role="radio"], button');
  await delay(500);
  const kinds = await page.eval((sel) => [...new Set([...document.querySelectorAll(sel)].map((el) => el.dataset.kind))], id(I.milestonesRow));
  assert.deepEqual(kinds, ["verdict"], "the group filter keeps one kind");
  assert.equal(lists().length, 2, "filtering by group never reads");

  await page.eval(() => localStorage.setItem("herdview.pref.s8.theme", JSON.stringify("light")));
  await page.navigate(`${app.url}/insights`);
  await page.until((sel) => !!document.querySelector(sel), "screen", 10000, id(I.screen));
  await page.textClick("Milestones", '[role="tab"]');
  await page.until((sel) => document.querySelectorAll(sel).length >= 1, "rows", 10000, id(I.milestonesRow));
  await shot(page, "insights-milestones-1440-light.png");
  const phone = await browser.page(`${app.url}/insights`, { width: 390, height: 844 });
  await phone.until((sel) => !!document.querySelector(sel), "screen", 10000, id(I.screen));
  await phone.textClick("Milestones", '[role="tab"]');
  await phone.until((sel) => document.querySelectorAll(sel).length >= 1, "rows", 10000, id(I.milestonesRow));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "no page-level horizontal overflow at 390");
  await shot(phone, "insights-milestones-390-light.png");
  await phone.eval(() => localStorage.setItem("herdview.pref.s8.theme", JSON.stringify("dark")));
  await phone.navigate(`${app.url}/insights`);
  await phone.textClick("Milestones", '[role="tab"]');
  await phone.until((sel) => document.querySelectorAll(sel).length >= 1, "rows", 10000, id(I.milestonesRow));
  await shot(phone, "insights-milestones-390-dark.png");
  assert.deepEqual(page.err(), [], "no page errors");
  console.log("insights-milestones: ok (1 read, +1 by cursor, overlap deduped, filter local)");
} finally {
  await browser.close();
  await app.close();
}
