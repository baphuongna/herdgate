// Matrix row `evidence` (ticket 08): one request's evidence — state, the request's own reply, verification (head, hash,
// exit), the Usage block (learn-usage 02), and the diff proof (read only when asked) in each of its states: head (the pinned pair,
// a clean tree, the whole patch), dirty (the tree was dirty at the end: said, and the commit range still drawn), full
// (every line of a long patch drawn, and its cut at the host's limit said), changed (the host resolved another pair:
// nothing drawn, "verify again"). Real /ws, real adapter.
//   FIREFOX_BIN=... node test/ui/evidence-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, BASE, clickText, DESKTOP, HEAD, id, PHONE, REPLY, REPORT, SHOTS, count, text, theme, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const I = TESTID.insights;
const stack = await agentsApp();
const browser = await firefox();
const open = async (page) => {
  await waitFor(page, id(I.activityMore));
  await clickText(page, "Subagents", id(I.activityMore));
  await waitFor(page, id(A.subRow));
  await page.click(id(A.subRow));
  await waitFor(page, id(A.evidence));
};
try {
  const page = await browser.page(`${stack.url}/activity`, DESKTOP, { firstRun: true });
  await open(page);
  // Wait on the real condition (the report has been read), never on time.
  await page.until((sel) => /Verified/i.test(document.querySelector(sel)?.textContent ?? ""), "report read and verified", 30000, id(A.evidenceState));
  // The state word, the request's own reply, the verification facts.
  assert.match(await text(page, id(A.evidenceState)), /Verified/i, "state word");
  assert.ok((await text(page, id(A.evidenceReport))).includes(REPLY), "this request's own reply");
  const evidence = await text(page, id(A.evidence));
  assert.ok(evidence.includes(HEAD.slice(0, 8)), "the verified head is named");
  assert.match(await text(page, id(A.evidenceSuites)), /2/, "the suite summary counts");
  assert.ok((await count(page, id(A.usage))) >= 1, "the usage block is drawn");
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
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.dataset.state, id(A.diff)), "ready", "head: the pinned pair is drawn");
  assert.ok((await text(page, id(A.diffState))).includes(BASE.slice(0, 7)) && (await text(page, id(A.diffState))).includes(HEAD.slice(0, 7)), "head: the range names base and candidate");
  assert.equal(await count(page, id(A.diffDirty)), 0, "head: a clean tree says nothing about dirt");
  assert.equal(await count(page, id(A.diffTruncated)), 0, "head: a whole patch says nothing about a cut");
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await delay(200);
    writeFileSync(new URL(`evidence-1440-${mode}.png`, SHOTS), await page.screenshot());
  }
  // dirty + full: the request ended on a dirty tree and the patch is long and cut by the host. A fresh page reads the
  // changed report; the dirty note is said, every line of the patch is drawn in order, and the cut is said.
  const LONG = ["diff --git a/x b/x", "--- a/x", "+++ b/x", "@@ -1,200 +1,200 @@", ...Array.from({ length: 200 }, (_, n) => (n % 2 ? `+added ${n}` : `-removed ${n}`))];
  stack.tui.answer = (method) => method === "agents.report" ? { ...REPORT, tree: { ...REPORT.tree, dirtyAtEnd: true } }
    : method === "git.diffRange" ? { baseSha: BASE, candidateSha: HEAD, text: `${LONG.join("\n")}\n`, truncated: true } : undefined;
  const dirty = await browser.page(`${stack.url}/activity`, DESKTOP);
  await open(dirty);
  await dirty.until((sel) => /Verified/i.test(document.querySelector(sel)?.textContent ?? ""), "dirty: report read", 30000, id(A.evidenceState));
  await dirty.until((sel) => document.querySelector(sel)?.disabled === false, "dirty: the worktree is pinned (button enabled)", 15000, id(A.diffOpen));
  await dirty.click(id(A.diffOpen));
  await dirty.until((sel) => document.querySelector(sel)?.dataset.state === "ready", "dirty: the range drawn", 30000, id(A.diff));
  assert.equal(await count(dirty, id(A.diffDirty)), 1, "dirty: the dirty tree at the end is said");
  assert.equal(await count(dirty, id(A.diffTruncated)), 1, "full: the host's cut is said");
  const lines = await dirty.eval((sel) => [...document.querySelector(sel).children].map((row) => row.textContent), id(A.diffLines));
  assert.deepEqual(lines.slice(0, LONG.length), LONG, "full: every line of the patch is drawn, in order");
  writeFileSync(new URL("evidence-dirty-full-1440-dark.png", SHOTS), await dirty.screenshot());
  await dirty.close();
  // changed: the host answers for another pair than the one pinned here; nothing is drawn and it says verify again.
  stack.tui.answer = (method) => method === "git.diffRange" ? { baseSha: BASE, candidateSha: "f".repeat(40), text: "+not the verified commit\n", truncated: false } : undefined;
  const changed = await browser.page(`${stack.url}/activity`, DESKTOP);
  await open(changed);
  await changed.until((sel) => /Verified/i.test(document.querySelector(sel)?.textContent ?? ""), "changed: report read", 30000, id(A.evidenceState));
  await changed.until((sel) => document.querySelector(sel)?.disabled === false, "changed: the worktree is pinned (button enabled)", 15000, id(A.diffOpen));
  await changed.click(id(A.diffOpen));
  await changed.until((sel) => document.querySelector(sel)?.dataset.state === "changed", "changed: the other pair is refused", 30000, id(A.diff));
  assert.equal(await count(changed, `${id(A.diff)} [role="alert"]`), 1, "changed: said, as an alert");
  assert.equal(await count(changed, id(A.diffLines)), 0, "changed: no patch is drawn");
  assert.ok(!(await text(changed, id(A.diff))).includes("not the verified commit"), "changed: the other pair's text never shows");
  assert.equal(await count(changed, id(A.diffDirty)), 0, "changed: a clean tree says nothing about dirt");
  await changed.close();
  stack.tui.answer = null;

  // 390: nothing scrolls sideways.
  const phone = await browser.page(`${stack.url}/activity`, PHONE);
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
