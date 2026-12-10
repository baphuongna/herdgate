// Matrix row `guide` (ticket 09). Run: FIREFOX_BIN=... node test/ui/guide-firefox.mjs
// Proves: on a first run (no `s8.guideDone`) the setup guide opens once, after the session's first hello; its progress
// reads "n/4" as an image with a spoken label; Escape does not count as finishing (a reload opens it again); Skip writes
// `s8.guideDone` and opens nothing else; Done writes it and hands over to the Tips panel ONCE with six tips; closing the
// tips writes `s8.tipsDone`; a reload then opens neither. At 390x844 the guide fits the screen. Shots: guide-*.png.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const GUIDE = `[data-testid="${TESTID.settings.guide}"]`;
const TIPS = `[data-testid="${TESTID.settings.tips}"]`;
const pref = (page, name) => page.eval((key) => localStorage.getItem(`herdview.pref.${key}`), name);
const present = (page, sel) => page.eval((s) => { const el = document.querySelector(s); return !!el && el.getClientRects().length > 0; }, sel);
const press = (page, root, label) => page.eval((sel, txt) => {
  const button = [...document.querySelector(sel).querySelectorAll("button")].find((b) => b.innerText.trim() === txt && !b.disabled);
  if (!button) throw new Error(`no "${txt}" button`);
  button.click();
}, root, label);
const reset = async (page, app) => {
  await page.eval(() => { localStorage.removeItem("herdview.pref.s8.guideDone"); localStorage.removeItem("herdview.pref.s8.tipsDone"); });
  await page.navigate(`${app.url}/`);
};
const shot = async (page, name) => { await delay(500); writeFileSync(new URL(name, SHOTS), await page.screenshot()); };

const app = await startApp({ fixture: "fake" });
const browser = await firefox();
try {
  const page = await browser.page(`${app.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  await page.until((sel) => !!document.querySelector(sel), "the guide opens after hello", 15000, GUIDE);
  assert.equal(await pref(page, "s8.guideDone"), null, "opening the guide writes nothing");
  const progress = await page.eval((sel) => { const el = document.querySelector(`${sel} [role="img"]`); return { text: el.textContent.trim(), label: el.getAttribute("aria-label") }; }, GUIDE);
  assert.match(progress.text, /^\d\/4$/, `progress reads n/4: ${progress.text}`);
  assert.ok(progress.label && progress.label.length > 3, "the progress has a spoken label");
  await shot(page, "guide-1440-dark.png");

  await page.key("\uE00C");
  await delay(500);
  assert.equal(await pref(page, "s8.guideDone"), null, "Escape is not finishing");
  await page.navigate(`${app.url}/`);
  await page.until((sel) => !!document.querySelector(sel), "the guide opens again after a reload", 15000, GUIDE);

  await press(page, GUIDE, "Done");
  await page.until((sel) => !!document.querySelector(sel), "the tips panel", 8000, TIPS);
  assert.equal(await pref(page, "s8.guideDone"), "true", "Done writes guideDone");
  const tips = await page.eval((sel) => document.querySelectorAll(`${sel} li`).length, TIPS);
  assert.equal(tips, 6, `six tips, got ${tips}`);
  await shot(page, "tips-1440-dark.png");
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(sel), "the tips close", 5000, TIPS).catch(async () => { await press(page, TIPS, "Close"); });
  await delay(400);
  assert.equal(await pref(page, "s8.tipsDone"), "true", "closing the tips writes tipsDone");
  await page.navigate(`${app.url}/`);
  await delay(2500);
  assert.equal(await present(page, GUIDE) || await present(page, TIPS), false, "a reload opens neither");

  // Skip: the guide goes, the tips do not come.
  await reset(page, app);
  await page.until((sel) => !!document.querySelector(sel), "the guide again", 15000, GUIDE);
  await press(page, GUIDE, "Skip");
  await delay(600);
  assert.equal(await pref(page, "s8.guideDone"), "true", "Skip writes guideDone");
  assert.equal(await present(page, TIPS), false, "Skip does not open the tips");

  // Phone: the guide fits the screen.
  const phone = await browser.page(`${app.url}/`, { width: 390, height: 844 }, { firstRun: true });
  await reset(phone, app);
  await phone.until((sel) => !!document.querySelector(sel), "the guide on a phone", 15000, GUIDE);
  await delay(500);
  const fit = await phone.eval((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.width <= innerWidth + 1; }, GUIDE);
  assert.equal(fit, true, "the guide fits 390x844");
  await shot(phone, "guide-390-dark.png");
  assert.deepEqual(page.err(), [], "no page errors");
  console.log("guide: ok (opens once, Escape is not finishing, Skip and Done write, tips once with six, phone fits)");
} finally {
  await browser.close();
  await app.close();
}
