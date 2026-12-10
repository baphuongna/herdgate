// Matrix row `insights-notes` (ticket 09). Run: FIREFOX_BIN=... node test/ui/insights-notes-firefox.mjs
// Proves: "Save notes on this device" is ON by default and says the notes live on this device; a note added is stored in
// this browser's prefs and survives a reload; turning the switch off ASKS first (cancel keeps everything), and confirming
// deletes what was stored while the note stays on screen as a memory draft; with the switch off a reload shows nothing;
// turning it on again keeps the draft by moving it into prefs. Shots: insights-notes-*.png.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { I, id, openInsights, startInsights, waitFor } from "./insights-harness.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const app = await startInsights(() => null);
const browser = await firefox();
const shot = async (page, name) => { await delay(500); writeFileSync(new URL(name, SHOTS), await page.screenshot()); };
const stored = (page) => page.eval(() => localStorage.getItem("herdview.pref.insights.notes"));
const home = (page) => page.eval((sel) => document.querySelector(sel)?.dataset.home, id(I.notesHome));
const dialogClick = (page, label) => page.eval((txt) => {
  const root = [...document.querySelectorAll("dialog[open], [role=alertdialog], [role=dialog]")].find((el) => el.getClientRects().length);
  const button = [...(root ?? document).querySelectorAll("button")].find((b) => b.innerText.trim() === txt && !b.disabled);
  if (!button) throw new Error(`no "${txt}" button in the dialog`);
  button.click();
}, label);
const type = (page, value) => page.eval((sel, val) => {
  const el = document.querySelector(sel);
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, val);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, id(I.notesInput), value);
try {
  const page = await openInsights(browser, app, "Notes");
  await page.until((sel) => !!document.querySelector(sel), "the switch", 8000, id(I.notesSave));
  assert.equal(await page.eval((sel) => document.querySelector(sel).checked, id(I.notesSave)), true, "saving is on by default");
  assert.equal(await home(page), "prefs", "the notes live on this device");

  await type(page, "check the flaky build tomorrow");
  await page.click(id(I.notesAdd));
  await page.until((sel) => document.querySelectorAll(sel).length === 1, "one note row", 6000, id(I.notesRow));
  assert.match(await stored(page), /flaky build/, "the note is in this browser's storage");
  await shot(page, "insights-notes-1440-dark.png");

  await page.navigate(`${app.url}/insights`);
  await page.textClick("Notes", '[role="tab"]');
  await page.until((sel) => document.querySelectorAll(sel).length === 1, "the note after a reload", 8000, id(I.notesRow));

  // off asks first
  await page.click(id(I.notesSave));
  await page.until(() => !!document.querySelector("dialog[open], [role=alertdialog]"), "the off question", 5000);
  await dialogClick(page, "Cancel");
  await delay(400);
  assert.match(await stored(page), /flaky build/, "cancel deletes nothing");
  assert.equal(await page.eval((sel) => document.querySelector(sel).checked, id(I.notesSave)), true, "cancel keeps the switch on");
  await page.click(id(I.notesSave));
  await page.until(() => !!document.querySelector("dialog[open], [role=alertdialog]"), "the off question again", 5000);
  await dialogClick(page, "Delete saved notes");
  await waitFor(async () => (await stored(page)) === null || (await stored(page)) === "[]", "the stored notes deleted");
  assert.equal(await home(page), "ram", "now only in memory");
  assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, id(I.notesRow)), 1, "the note stays on screen as a draft");

  await page.navigate(`${app.url}/insights`);
  await page.textClick("Notes", '[role="tab"]');
  await page.until((sel) => !!document.querySelector(sel), "the switch", 8000, id(I.notesSave));
  assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, id(I.notesRow)), 0, "after a reload nothing was kept");

  await type(page, "memory only");
  await page.click(id(I.notesAdd));
  await page.until((sel) => document.querySelectorAll(sel).length === 1, "the draft", 4000, id(I.notesRow));
  await page.click(id(I.notesSave));
  await waitFor(async () => /memory only/.test((await stored(page)) ?? ""), "the draft carried into storage");
  assert.equal(await home(page), "prefs");

  await page.eval(() => localStorage.setItem("herdview.pref.s8.theme", JSON.stringify("light")));
  await page.navigate(`${app.url}/insights`);
  await page.textClick("Notes", '[role="tab"]');
  await page.until((sel) => !!document.querySelector(sel), "the switch", 8000, id(I.notesSave));
  await shot(page, "insights-notes-1440-light.png");
  const phone = await browser.page(`${app.url}/insights`, { width: 390, height: 844 });
  await phone.until((sel) => !!document.querySelector(sel), "screen", 10000, id(I.screen));
  await phone.textClick("Notes", '[role="tab"]');
  await phone.until((sel) => !!document.querySelector(sel), "the switch", 8000, id(I.notesSave));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "no horizontal overflow at 390");
  await shot(phone, "insights-notes-390-light.png");
  await phone.eval(() => localStorage.setItem("herdview.pref.s8.theme", JSON.stringify("dark")));
  await phone.navigate(`${app.url}/insights`);
  await phone.textClick("Notes", '[role="tab"]');
  await shot(phone, "insights-notes-390-dark.png");
  assert.deepEqual(page.err(), [], "no page errors");
  console.log("insights-notes: ok (default on, device storage, off asks, carries drafts)");
} finally {
  await browser.close();
  await app.close();
}
