// Matrix row `release` (ticket 08): release evidence — the list (`release.list`, read once), a row opens its own record
// (`release.read` for exactly that id) with six proof steps, a failed step is said in words. Real /ws.
//   FIREFOX_BIN=... node test/ui/release-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, count, DESKTOP, id, PHONE, RELEASE_ID, SHOTS, text, theme, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const I = TESTID.insights;
const stack = await agentsApp();
const browser = await firefox();
const reads = (method) => stack.calls.filter((call) => call.method === method);
try {
  const page = await browser.page(`${stack.url}/activity`, DESKTOP, { firstRun: true });
  await waitFor(page, id(I.activityMore));
  assert.equal(reads("release.list").length, 0, "nothing is read before the section opens");
  await clickText(page, "Release history", id(I.activityMore));
  await waitFor(page, id(A.releaseRow));
  assert.equal(reads("release.list").length, 1, "one list read");
  const row = await text(page, id(A.releaseRow));
  assert.ok(row.includes("0.17.0") && row.includes("101a7193"), `the row names version and commit: ${row}`);
  assert.match(row, /failed/i, `the failed step is said in words, not colour: ${row}`);
  await page.click(`${id(A.releaseRow)} button`);
  await waitFor(page, id(A.releaseDetail));
  assert.equal(reads("release.read").at(-1).params.releaseId, RELEASE_ID, "release.read asks for the row's own id");
  assert.equal(await count(page, id(A.releaseStep)), 6, "six proof steps");
  const status = await page.eval((s) => Object.fromEntries([...document.querySelectorAll(s)].map((el) => [el.getAttribute("data-step"), el.getAttribute("data-status")])), id(A.releaseStep));
  assert.equal(status.bump, "pass");
  assert.equal(status.package, "fail");
  assert.equal(status.deploy, "missing", "a step with no proof is missing, never green");
  await delay(1500);
  assert.equal(reads("release.list").length, 1, "no timer re-reads the list");
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await delay(200);
    writeFileSync(new URL(`release-1440-${mode}.png`, SHOTS), await page.screenshot());
  }
  const phone = await browser.page(`${stack.url}/activity`, PHONE);
  await waitFor(phone, id(I.activityMore));
  await clickText(phone, "Release history", id(I.activityMore));
  await waitFor(phone, id(A.releaseRow));
  await phone.click(`${id(A.releaseRow)} button`);
  await waitFor(phone, id(A.releaseDetail));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  writeFileSync(new URL("release-390-dark.png", SHOTS), await phone.screenshot());
  console.log("release ok");
} finally {
  await browser.close();
  await stack.close();
}
