// Matrix row `evidence` (ticket 08): one request's evidence — state, the request's own reply, verification (head, hash,
// exit), suite summary, metrics, and the diff proof (read only when asked; head/full/changed). Real /ws, real adapter.
//   FIREFOX_BIN=... node test/ui/evidence-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, DESKTOP, HEAD, id, PHONE, REPLY, SHOTS, count, text, theme, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const stack = await agentsApp();
const browser = await firefox();
const open = async (page) => {
  await clickText(page, "Subagents", id(A.modes));
  await waitFor(page, id(A.subRow));
  await page.click(id(A.subRow));
  await waitFor(page, id(A.evidence));
};
try {
  const page = await browser.page(`${stack.url}/agents`, DESKTOP, { firstRun: true });
  await open(page);
  // Wait on the real condition (the report has been read), never on time.
  await page.until((sel) => /Verified/i.test(document.querySelector(sel)?.textContent ?? ""), "report read and verified", 30000, id(A.evidenceState));
  // The state word, the request's own reply, the verification facts.
  assert.match(await text(page, id(A.evidenceState)), /Verified/i, "state word");
  assert.ok((await text(page, id(A.evidenceReport))).includes(REPLY), "this request's own reply");
  const evidence = await text(page, id(A.evidence));
  assert.ok(evidence.includes(HEAD.slice(0, 8)), "the verified head is named");
  assert.match(await text(page, id(A.evidenceSuites)), /2/, "the suite summary counts");
  assert.ok((await count(page, id(A.evidenceMetrics))) >= 1, "metrics are drawn");
  // Diff proof: nothing is read until it is asked for, then one diffRange for the pinned pair.
  assert.equal(stack.calls.filter((call) => call.method === "git.diffRange").length, 0, "no diff read before the click");
  await page.click(id(A.diffOpen));
  await waitFor(page, id(A.diff));
  await page.until((sel) => /\+new line/.test(document.querySelector(sel)?.textContent ?? ""), "patch drawn", 30000, id(A.diff));
  const diff = await text(page, id(A.diff));
  assert.ok(diff.includes("+new line") && diff.includes("-old line"), "the patch is drawn");
  const ranges = stack.calls.filter((call) => call.method === "git.diffRange");
  assert.equal(ranges.length, 1, "one diffRange");
  assert.equal(ranges[0].params.candidateSha, HEAD, "the candidate is the verified head");
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await delay(200);
    writeFileSync(new URL(`evidence-1440-${mode}.png`, SHOTS), await page.screenshot());
  }
  // 390: nothing scrolls sideways.
  const phone = await browser.page(`${stack.url}/agents`, PHONE);
  await open(phone);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) {
    await theme(phone, mode);
    await delay(200);
    writeFileSync(new URL(`evidence-390-${mode}.png`, SHOTS), await phone.screenshot());
  }
  console.log("evidence ok");
} finally {
  await browser.close();
  await stack.close();
}
