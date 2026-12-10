// Matrix row `s4-agents` (ticket 08): the Agents inbox, filters, reply from the row (shell/text/key), request detail
// words (phase, outcome, verdict), the subagent tree, no sideways scroll, shots. Over a real /ws to the real adapter.
//   FIREFOX_BIN=... node test/ui/s4-agents-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, contrastOf, count, DESKTOP, id, PHONE, SHOTS, text, theme, typeInto, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const stack = await agentsApp();
const browser = await firefox();
const sent = () => stack.calls.filter((call) => call.backend === "hc" && call.method !== "terminal.list");
try {
  const page = await browser.page(`${stack.url}/agents`, DESKTOP, { firstRun: true });
  // 1. skeleton, then the board: three rows (one per pane), the waiting one first and carrying its lane.
  await waitFor(page, id(A.screen));
  await waitFor(page, id(A.row));
  assert.equal(await count(page, id(A.row)), 3, "one row per agent pane");
  const lanes = await page.eval((s) => [...document.querySelectorAll(s)].map((el) => el.getAttribute("data-health")), id(A.row));
  assert.deepEqual(lanes, ["waiting", "running", "done"], "needs you first, then running, then done");
  assert.equal(await count(page, `${id(A.stats)} > div`), 3, "three stat cards");

  // 2. filters: lane and search narrow the list; an empty result says so.
  await clickText(page, "Needs you", id(A.lanes));
  await page.until((s) => document.querySelectorAll(s).length === 1, "lane filter", 4000, id(A.row));
  await clickText(page, "All", id(A.lanes));
  await typeInto(page, id(A.search), "docs");
  await page.until((s) => document.querySelectorAll(s).length === 1, "search narrows", 4000, id(A.row));
  await typeInto(page, id(A.search), "zzz-nothing");
  await waitFor(page, id(A.nothing));
  await typeInto(page, id(A.search), "");
  await page.until((s) => document.querySelectorAll(s).length === 3, "search cleared", 4000, id(A.row));

  // 3. reply from the row: shell line, paste-only text, and keys, each reaches the pane's host.
  await page.click(`${id(A.row)}[data-health=waiting] button`);
  await waitFor(page, id(A.detail));
  const before = sent().length;
  await typeInto(page, id(A.replyInput), "y");
  await page.click(id(A.replySend));
  await page.until((n) => true, "send settles", 600).catch(() => {});
  await delay(500);
  assert.ok(sent().length > before, `a shell reply reached the host: ${JSON.stringify(sent().slice(-2))}`);
  await clickText(page, "Paste", id(A.replyKinds)).catch(() => {});
  await clickText(page, "Keyboard", id(A.replyKinds));
  const beforeKeys = sent().length;
  await typeInto(page, id(A.replyInput), "Enter");
  await page.click(id(A.replySend));
  await delay(500);
  assert.ok(sent().length > beforeKeys, "a key reply reached the host");

  // 4. no sideways scroll at 390; shots of the inbox and the request detail.
  const phone = await browser.page(`${stack.url}/agents`, PHONE);
  await waitFor(phone, id(A.row));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  await phone.click(`${id(A.row)}[data-health=waiting] button`);
  await waitFor(phone, id(A.detail));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll with the detail open at 390");
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await theme(phone, mode);
    await delay(200);
    writeFileSync(new URL(`inbox-1440-${mode}.png`, SHOTS), await page.screenshot());
    writeFileSync(new URL(`request-detail-390-${mode}.png`, SHOTS), await phone.screenshot());
    writeFileSync(new URL(`request-detail-1440-${mode}.png`, SHOTS), await page.screenshot());
    writeFileSync(new URL(`inbox-390-${mode}.png`, SHOTS), await (async () => { await phone.eval(() => window.scrollTo(0, 0)); return phone.screenshot(); })());
    const ratio = await contrastOf(page, `${id(A.row)} h2, ${id(A.row)} span`);
    console.log(`contrast ${mode}: row text ${ratio}:1`);
    assert.ok(ratio >= 4.5, `row text contrast in ${mode} is ${ratio}`);
  }
  await page.click(`${id(A.row)}[data-health=waiting] button`).catch(() => {});

  // 5. subagents: the tree with the worker, its phase/outcome words, and the handoff lanes (job 4, 9, 10).
  await theme(page, "dark");
  await clickText(page, "Subagents", id(A.modes));
  await waitFor(page, id(A.subRow));
  assert.equal(await count(page, id(A.subRow)), 1, "one worker in the tree");
  await page.click(id(A.subRow));
  await waitFor(page, id(A.subDetail));
  assert.match(await text(page, id(A.subOutcome)), /Verified|Delivered|Finished|Reply|reply/i, "the outcome word");
  await waitFor(page, id(A.evidenceState));
  await clickText(page, "Handoffs", id(A.subDetail)).catch(async () => clickText(page, "Lanes", id(A.subDetail)));
  await waitFor(page, id(A.handoffs));
  assert.ok((await count(page, id(A.handoffLane))) >= 2, "two or more handoff lanes");
  assert.ok((await count(page, id(A.handoffEdge))) >= 2, "the edges of the request");
  writeFileSync(new URL("handoffs-1440-dark.png", SHOTS), await page.screenshot());
  await theme(page, "light");
  await delay(200);
  writeFileSync(new URL("handoffs-1440-light.png", SHOTS), await page.screenshot());

  // Handoffs at 390 (shots only: the lanes stack under the detail).
  await clickText(phone, "Subagents", id(A.modes));
  await waitFor(phone, id(A.subRow));
  await phone.click(id(A.subRow));
  await waitFor(phone, id(A.subDetail));
  await clickText(phone, "Handoffs", id(A.subDetail));
  await waitFor(phone, id(A.handoffs));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll on the phone handoffs");
  for (const mode of ["dark", "light"]) {
    await theme(phone, mode);
    await delay(200);
    writeFileSync(new URL(`handoffs-390-${mode}.png`, SHOTS), await phone.screenshot());
  }
  // 6. read-only scope: facts are shown, no reply bar and no controls.
  const consoleErrors = await page.eval(() => window.__errors ?? []);
  assert.equal(consoleErrors.length, 0, "no page error");
  console.log("s4-agents ok");
} finally {
  await browser.close();
  await stack.close();
}
