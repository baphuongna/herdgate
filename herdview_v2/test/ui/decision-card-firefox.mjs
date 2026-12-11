// Matrix row `decision-card` (ticket 08): the waiting pane's question as a card; an option answers the pane (a shell line
// to the pane's own host), "Later" parks the card, a read-only device sees no card. Real /ws.
//   FIREFOX_BIN=... node test/ui/decision-card-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, count, DESKTOP, id, PANES, PHONE, SHOTS, text, theme, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const browser = await firefox();
const sends = (stack) => stack.calls.filter((call) => call.method === "terminal.send");
// `node decision-card-firefox.mjs read` runs the read-only variant (one Next app per process, so a second process).
const readOnly = process.argv[2] === "read";
// The fake hc lists these panes on each terminal.list, so the suite can make the waiting pane stop and start waiting.
const panes = PANES.map((pane) => ({ ...pane }));
const stack = await agentsApp({ scope: readOnly ? "read" : "act", panes });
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
    await waitFor(page, id(A.row));
    await delay(800);
    assert.equal(await count(page, id(A.decision)), 0, "no decision card on a read-only device");
    assert.equal(await count(page, id(A.replyInput)), 0, "no reply bar on a read-only device");
    console.log("decision-card read-only ok");
    process.exitCode = 0;
  } else {
  await waitFor(page, id(A.decision));
  assert.match(await text(page, id(A.decision)), /Allow npm test\?/, "the pane's own question");
  assert.equal(sends(stack).length, 0, "nothing is sent before an answer");
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await delay(200);
    writeFileSync(new URL(`decision-1440-${mode}.png`, SHOTS), await page.screenshot());
  }
  // The own answer survives the card unmounting (ticket 12 open item). An hc resync (events_lost) empties the inbox for a
  // moment, so the card AND its panel unmount; the text came back empty when the question did.
  await page.eval((sel) => {
    const input = document.querySelector(`${sel} form input`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "my own answer");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, id(A.decision));
  assert.equal(await ownField(page), "my own answer", "own answer typed");
  setWaiting(false);
  await page.until((s) => document.querySelector(s) === null, "no card while no pane waits", 8000, id(A.decision));
  setWaiting(true);
  await waitFor(page, id(A.decision), 8000);
  assert.equal(await ownField(page), "my own answer", "the own answer survives the card unmounting");
  assert.equal(sends(stack).length, 0, "still nothing sent");
  await clickText(page, "yes", id(A.decision));
  await page.until(() => true, "settle", 300).catch(() => {});
  for (let waited = 0; sends(stack).length === 0 && waited < 4000; waited += 150) await delay(150);
  assert.equal(sends(stack).length, 1, "one answer reached the host");
  assert.equal(sends(stack)[0].params.text, "yes", "the option's own text");
  // Later parks the card for this view.
  await clickText(page, "Later", id(A.decision));
  await page.until((s) => document.querySelector(s) === null, "card parked", 4000, id(A.decision));
  const phone = await browser.page(`${stack.url}/agents`, PHONE);
  await waitFor(phone, id(A.row));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  await theme(phone, "dark");
  writeFileSync(new URL("decision-390-dark.png", SHOTS), await phone.screenshot());
  console.log("decision-card ok");
  }
} finally {
  await browser.close();
  await stack.close();
}
