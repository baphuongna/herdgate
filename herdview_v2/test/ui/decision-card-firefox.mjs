// Matrix row `decision-card` (ticket 08): the waiting pane's question as a card; an option answers the pane (a shell line
// to the pane's own host), "Later" parks the card, a read-only device sees no card. Real /ws.
//   FIREFOX_BIN=... node test/ui/decision-card-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, count, DESKTOP, id, PANES, PHONE, SHOTS, sidewaysScrollers, text, theme, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const ACTIVE_ROW = `${id(A.needsCard)}, ${id(A.runningRow)}`;
const browser = await firefox();
const sends = (stack) => stack.calls.filter((call) => call.method === "terminal.send");
// `node decision-card-firefox.mjs read` runs the read-only variant (one Next app per process, so a second process).
const readOnly = process.argv[2] === "read";
// The fake hc lists these panes on each terminal.list, so the suite can make the waiting pane stop and start waiting.
const panes = PANES.map((pane) => ({ ...pane }));
const stack = await agentsApp({ scope: readOnly ? "read" : "act", panes });
// While `holdList` is set, hc answers terminal.list that much later: the resync's re-read stays open long enough to watch.
let holdList = 0;
const listNow = stack.hc.rpcHandler;
stack.hc.rpcHandler = (method, params) =>
  method === "terminal.list" && holdList > 0 ? delay(holdList).then(() => listNow(method, params)) : listNow(method, params);
/** Counts the inbox rows on every DOM change and every frame until stopped: a row count of 0 at any moment is the flash. */
const startSampling = (page) => page.eval((row, empty) => {
  const samples = (window.__inboxSamples = []);
  const take = () => samples.push({ rows: document.querySelectorAll(row).length, empty: document.querySelector(empty) !== null,
    rechecking: [...document.querySelectorAll(row)].filter((el) => el.getAttribute("data-rechecking") === "true").length });
  const observer = new MutationObserver(take);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true });
  let frame = requestAnimationFrame(function tick() { take(); frame = requestAnimationFrame(tick); });
  window.__stopInboxSamples = () => { observer.disconnect(); cancelAnimationFrame(frame); return samples; };
}, ACTIVE_ROW, id(A.empty));
/** The pane's status changes on the host and the stream says so (events_lost: the page lists the terminals again). */
const setWaiting = (waiting) => {
  panes[0] = { ...PANES[0], status: waiting ? PANES[0].status : { state: "working", app: "pi" } };
  const call = stack.hc.subscribeCalls.at(-1);
  assert.ok(call, "the page subscribed to hc events");
  stack.hc.notify(call.device, { type: "events_lost", data: { message: "resync" } });
};
const ownField = (page) => page.eval((sel) => document.querySelector(`${sel} form input`)?.value ?? null, id(A.decision));
try {
  const page = await browser.page(`${stack.url}/agents`, DESKTOP, { firstRun: true });
  if (readOnly) {
    await waitFor(page, ACTIVE_ROW);
    await delay(800);
    assert.equal(await count(page, id(A.decision)), 0, "no decision card on a read-only device");
    assert.equal(await count(page, id(A.replyInput)), 0, "no reply bar on a read-only device");
    console.log("decision-card read-only ok");
    process.exitCode = 0;
  } else {
  await waitFor(page, id(A.decision));
  assert.match(await text(page, id(A.needsCard)), /Allow npm test\?/, "the pane's own question");
  assert.equal(sends(stack).length, 0, "nothing is sent before an answer");
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await delay(200);
    writeFileSync(new URL(`decision-1440-${mode}.png`, SHOTS), await page.screenshot());
  }
  // The own answer survives the card unmounting (ticket 12 open item). An hc resync (events_lost) makes hc uncertain: the rows
  // stay (re-checking) but nothing waits openably, so the card's decision controls unmount; the text came back empty when the
  // question did.
  await page.eval((sel) => {
    const input = document.querySelector(`${sel} form input`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "my own answer");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, id(A.decision));
  assert.equal(await ownField(page), "my own answer", "own answer typed");
  // Ticket 12 minor: Needs you keeps the last confirmed active rows (waiting + running, 2 of 3 panes; done is not shown)
  // marked as re-checking through the resync, never flashing zero rows or an empty state while re-checking.
  await startSampling(page);
  holdList = 1500;
  setWaiting(false);
  await page.until((s) => document.querySelector(s) === null, "no card while no pane waits", 8000, id(A.decision));
  // The decision controls leave as soon as hc is uncertain; the rows stay, marked, until the held re-read confirms them.
  await page.until((s) => document.querySelectorAll(s).length === 2 && document.querySelector(`${s}[data-rechecking]`) === null,
    "the re-read confirms the rows", 8000, ACTIVE_ROW);
  await delay(300);
  holdList = 0;
  const samples = await page.eval(() => window.__stopInboxSamples());
  assert.ok(samples.length > 20, `the resync was sampled (${samples.length} samples)`);
  assert.equal(samples.filter((sample) => sample.rows === 0 || (sample.empty && sample.rechecking > 0)).length, 0,
    `the inbox never shows zero rows or flashes empty during an events_lost resync: ${JSON.stringify(samples.filter((x) => x.rows !== 2).slice(0, 5))}`);
  assert.ok(samples.some((sample) => sample.rechecking === 2), "while hc is re-read the held rows are marked as re-checking");
  assert.equal(samples.at(-1).rechecking, 0, "the confirmed snapshot clears the mark");
  setWaiting(true);
  await waitFor(page, id(A.decision), 8000);
  assert.equal(await ownField(page), "my own answer", "the own answer survives the card unmounting");
  assert.equal(sends(stack).length, 0, "still nothing sent");
  await clickText(page, "yes", id(A.decision));
  await page.until(() => true, "settle", 300).catch(() => {});
  for (let waited = 0; sends(stack).length === 0 && waited < 4000; waited += 150) await delay(150);
  assert.equal(sends(stack).length, 1, "one answer reached the host");
  assert.equal(sends(stack)[0].params.text, "yes", "the option's own text");
  // Sending own answer via the Reply… form uses the same terminal.send path and clears the field.
  await page.eval((sel) => {
    const input = document.querySelector(`${sel} form input`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "custom reply");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, id(A.decision));
  await page.click(id(A.replySend));
  for (let waited = 0; sends(stack).length < 2 && waited < 4000; waited += 150) await delay(150);
  assert.equal(sends(stack).length, 2, "own answer reached the host");
  assert.equal(sends(stack)[1].params.text, "custom reply", "the own answer's text");
  await page.until((s) => document.querySelector(`${s} form input`)?.value === "", "own answer input clears after send", 4000, id(A.decision));
  // Later parks the card for this view.
  await clickText(page, "Later", id(A.decision));
  await page.until((s) => document.querySelector(s) === null, "card parked", 4000, id(A.decision));
  assert.equal(await count(page, id(A.needsCard)), 0, "waiting card parked");
  const phone = await browser.page(`${stack.url}/agents`, PHONE);
  await waitFor(phone, ACTIVE_ROW);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  assert.deepEqual(await sidewaysScrollers(phone), [], "no sideways scroller at 390");
  await theme(phone, "dark");
  writeFileSync(new URL("decision-390-dark.png", SHOTS), await phone.screenshot());
  // On phone, tapping Reply… expands the input cleanly with no sideways overflow.
  await clickText(phone, "Reply", id(A.decision));
  await waitFor(phone, id(A.replyInput), 4000);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll after expanding Reply… on phone");
  assert.deepEqual(await sidewaysScrollers(phone), [], "no sideways scroller after expanding Reply… on phone");
  console.log("decision-card ok");
  }
} finally {
  await browser.close();
  await stack.close();
}
