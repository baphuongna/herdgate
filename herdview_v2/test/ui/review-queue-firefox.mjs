// Matrix row `review-queue` (ticket 08): one row per request, awaiting-verdict group first; three independent facts per
// row (delivery, verify, verdict) — "delivered" is never read as a verdict; filter narrows; shots. Real /ws.
//   FIREFOX_BIN=... node test/ui/review-queue-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, count, DESKTOP, id, PHONE, R1, R2, SHOTS, text, theme, typeInto, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const I = TESTID.insights;
const stack = await agentsApp();
const browser = await firefox();
try {
  const page = await browser.page(`${stack.url}/activity`, DESKTOP, { firstRun: true });
  await waitFor(page, id(I.activityMore));
  assert.equal(stack.calls.filter((call) => call.method === "agents.review").length, 0, "the index is not read before the section opens");
  await clickText(page, "Requests to review", id(I.activityMore));
  await waitFor(page, id(A.reviewRow));
  assert.equal(await count(page, id(A.reviewRow)), 2, "one row per request");
  const groups = await page.eval((s) => [...document.querySelectorAll(s)].map((el) => el.getAttribute("data-kind")), id(A.reviewGroup));
  assert.deepEqual(groups, ["pending", "verdicted"], "awaiting a verdict first");
  const keys = await page.eval((s) => [...document.querySelectorAll(s)].map((el) => el.getAttribute("data-key")), id(A.reviewRow));
  assert.deepEqual(keys, [R2, R1], "the unjudged request leads");
  const pending = await text(page, `${id(A.reviewRow)}[data-health=pending]`);
  assert.match(pending, /No verdict for request/, "no verdict yet is said");
  assert.match(pending, /not a verdict/, "delivered is not a verdict");
  assert.match(await text(page, `${id(A.reviewRow)}[data-health=verdicted]`), /Parent verdict: accept/, "the parent's own verdict");
  // The filter narrows locally (no second read).
  await typeInto(page, id(A.reviewFilter), "scoped");
  await page.until((s) => document.querySelectorAll(s).length === 1, "filter narrows", 4000, id(A.reviewRow));
  await typeInto(page, id(A.reviewFilter), "");
  assert.equal(stack.calls.filter((call) => call.method === "agents.review").length, 1, "one read of the index");
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await delay(200);
    writeFileSync(new URL(`review-queue-1440-${mode}.png`, SHOTS), await page.screenshot());
  }
  const phone = await browser.page(`${stack.url}/activity`, PHONE);
  await waitFor(phone, id(I.activityMore));
  await clickText(phone, "Requests to review", id(I.activityMore));
  await waitFor(phone, id(A.reviewRow));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) {
    await theme(phone, mode);
    await delay(200);
    writeFileSync(new URL(`review-queue-390-${mode}.png`, SHOTS), await phone.screenshot());
  }
  console.log("review-queue ok");
} finally {
  await browser.close();
  await stack.close();
}
