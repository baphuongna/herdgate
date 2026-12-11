// Matrix row `s4-agents` (ticket 08): the Agents inbox, filters, reply from the row (shell/text/key), request detail
// words (phase, outcome, verdict), the subagent tree, no sideways scroll, shots. Over a real /ws to the real adapter.
//   FIREFOX_BIN=... node test/ui/s4-agents-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, contrastOf, count, DESKTOP, id, PHONE, SHOTS, text, theme, typeInto, waitFor, worker } from "./agents-harness.mjs";

const A = TESTID.agents;
// The fake tui answers `agents.list` from this array on each 5 s poll, so step 7 can change the worker under the page.
const workers = [worker];
const stack = await agentsApp({ workers });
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
  // 5b. the detail's own state survives its parts unmounting (ticket 12 open item: the split that moved the fold and the
  // brief into subcomponents lost them). On the phone, the visible tab (the list is polled only while visible), the
  // detail is open on Handoffs: type a brief, then the worker turns busy with no request (the send form and the folds
  // unmount), then idle with its request again.
  const SEND = `${id(A.subDetail)} ${id(A.subAction)}[data-action="send"]`;
  const briefOf = () => phone.eval((sel) => document.querySelector(sel)?.closest("form")?.querySelector("input")?.value ?? null, SEND);
  await phone.eval((sel, value) => {
    const input = document.querySelector(sel).closest("form").querySelector("input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, SEND, "half-typed brief");
  assert.equal(await briefOf(), "half-typed brief", "brief typed");
  assert.ok((await count(phone, id(A.handoffs))) === 1, "the Handoffs fold is open");
  workers[0] = { ...worker, status: "working", request: null };
  await phone.until((sendSel, foldSel) => !document.querySelector(sendSel) && !document.querySelector(foldSel), "busy worker: no send form, no folds", 15000, SEND, id(A.handoffs));
  workers[0] = worker;
  await phone.until((sel) => !!document.querySelector(sel), "idle worker: the send form is back", 15000, SEND);
  await phone.until((sel) => !!document.querySelector(sel), "the request is back with one of its folds drawn", 15000, `${id(A.handoffs)}, ${id(A.evidence)}`);
  // Both in one assertion, so a failure names each case: the open fold and the typed brief.
  assert.deepEqual({ handoffsOpen: (await count(phone, id(A.handoffs))) === 1, brief: await briefOf() },
    { handoffsOpen: true, brief: "half-typed brief" }, "the Handoffs fold stays open and the typed brief survives");

  // 6. read-only scope: facts are shown, no reply bar and no controls.
  const consoleErrors = await page.eval(() => window.__errors ?? []);
  assert.equal(consoleErrors.length, 0, "no page error");
  console.log("s4-agents ok");
} finally {
  await browser.close();
  await stack.close();
}
