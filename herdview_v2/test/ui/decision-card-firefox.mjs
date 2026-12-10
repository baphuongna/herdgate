// Matrix row `decision-card` (ticket 08): the waiting pane's question as a card; an option answers the pane (a shell line
// to the pane's own host), "Later" parks the card, a read-only device sees no card. Real /ws.
//   FIREFOX_BIN=... node test/ui/decision-card-firefox.mjs
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, count, DESKTOP, id, PHONE, SHOTS, text, theme, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const browser = await firefox();
const sends = (stack) => stack.calls.filter((call) => call.method === "terminal.send");
// `node decision-card-firefox.mjs read` runs the read-only variant (one Next app per process, so a second process).
const readOnly = process.argv[2] === "read";
const stack = await agentsApp({ scope: readOnly ? "read" : "act" });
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
