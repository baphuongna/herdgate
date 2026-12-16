// Matrix row `usage-across` (learn-usage 05): the Usage fold of a worker's detail — the plugin's `agents.usage` read
// once on open, laid out from the kit's `model-usage`: the sum line's Cost and Context in the Evidence block's figure
// grammar (the context is the last request's, never a total), the rows by model with tokens / cost / requests each,
// the kit's own chart (one bar per model), and the partial note plus the incomplete note when a request could not be
// read. Two loads — measured and partial — at 1440 and 390 (dark); shots usage-across-{1440,390}.png in
// docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/05-shots/.
// One stack for the whole suite (a second `startApp` trips Next's `after` runtime): the answer is swapped per page
// load through the harness's `tui.answer` hook, and every page reads `agents.usage` again on open.
//   FIREFOX_BIN=... node test/ui/usage-across-firefox.mjs — run it under a timeout.
import { mkdirSync, writeFileSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, DESKTOP, id, PHONE, text, theme, USAGE_LIST, USAGE_LIST_PARTIAL, waitFor } from "./agents-harness.mjs";
import { setTimeout as hold } from "node:timers/promises";
import assert from "node:assert/strict";


const A = TESTID.agents;
const I = TESTID.insights;
const SHOTS = new URL("../../../docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/05-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

/** The measured fixture's numbers: cost 0.09 by Pi's price table; the last request's context 400 000 of 1 000 000. */
const SUM = ["Cost", "0.09", "by Pi's price table, not a bill", "Context", "40%", "400.0k / 1.0M"];
/** One row per model, first seen first: 2 000 tokens at 0.04 over two requests, then 500 at 0.05 over one. */
const ROWS = [
  { model: "zai/glm-5.4", figures: { tokens: "2.0k", cost: "0.04", requests: "2" } },
  { model: "zai/glm-4.7", figures: { tokens: "500", cost: "0.05", requests: "1" } },
];
/** The partial fixture: one of two requests could not be read (no_proof), so the sum is not complete either. */
const PARTIAL = ["1 of 2 request(s) could not be read — no_proof", "The sum is incomplete — not every request was read to the end."];
const TITLE = "Model usage, By model";

const stack = await agentsApp();
const browser = await firefox();
/** Answer `agents.usage` with this list until the next swap; every other method keeps the harness's fixture. */
const serve = (usageList) => { stack.tui.answer = (method) => (method === "agents.usage" ? usageList : undefined); };

/** Activity -> Subagents -> the row -> the detail's fifth fold (Usage, after Results); wait until the sum says `ready`. */
const open = async (page, ready) => {
  await waitFor(page, id(I.activityMore));
  await clickText(page, "Subagents", id(I.activityMore));
  await waitFor(page, id(A.subRow));
  await page.click(id(A.subRow));
  await waitFor(page, id(A.subDetail));
  await clickText(page, "Usage", id(A.subDetail));
  await waitFor(page, id(A.usageSum));
  await page.until((sel, want) => (document.querySelector(sel)?.textContent ?? "").includes(want), `the Usage fold says ${JSON.stringify(ready)}`, 30000, id(A.usageSum), ready);
};

/** The sum line, the model rows (name, the three figures each), the kit's bars and the document's width. */
const read = (page, sumSel, modelsSel, costSel, contextSel) => page.eval((sum, models, cost, context) => {
  const scope = document.querySelector(sum);
  const modelsEl = models === null ? null : document.querySelector(models);
  const figuresOf = (li) => Object.fromEntries([...li.querySelectorAll("[data-figure]")].map((el) => [el.dataset.figure, (el.textContent ?? "").trim()]));
  return {
    sum: scope?.textContent ?? null,
    cost: scope?.querySelector(cost)?.textContent ?? null,
    context: scope?.querySelector(context)?.textContent ?? null,
    rows: modelsEl === null ? [] : [...modelsEl.querySelectorAll("li")].map((li) => ({ model: li.dataset.model, name: li.querySelector("span")?.textContent ?? null, figures: figuresOf(li) })),
    bars: modelsEl === null ? 0 : modelsEl.querySelectorAll(".ui-muc__col").length,
    chart: modelsEl === null ? null : (modelsEl.querySelector(".ui-muc")?.getAttribute("aria-label") ?? null),
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  };
}, sumSel, modelsSel, costSel, contextSel);

try {
  // The measured reading: the sum's figures, a row per model with its three figures, the kit's bars; one shot a device.
  serve(USAGE_LIST);
  let first = true;
  for (const [device, size] of [["1440", DESKTOP], ["390", PHONE]]) {
    const page = await browser.page(`${stack.url}/activity`, size, first ? { firstRun: true } : {});
    first = false;
    try {
      await open(page, "40%");
      assert.ok((await text(page, id(A.usageFold))).startsWith("Usage"), `measured @${device}: the fold's heading reads Usage`);
      const seen = await read(page, id(A.usageSum), id(A.usageModels), id(A.usageCost), id(A.usageContext));
      for (const part of SUM) assert.ok(String(seen.sum).includes(part), `measured @${device}: the sum line reads ${JSON.stringify(part)} (${seen.sum})`);
      assert.equal(seen.rows.length, ROWS.length, `measured @${device}: one row per model (${JSON.stringify(seen.rows)})`);
      assert.deepEqual(seen.rows.map((row) => row.model), ROWS.map((row) => row.model), `measured @${device}: the rows are the fixture's models, first seen first`);
      for (const [at, want] of ROWS.entries()) {
        assert.equal(seen.rows[at].name, want.model, `measured @${device}: the row names its model`);
        assert.deepEqual(seen.rows[at].figures, want.figures, `measured @${device}: one row's three figures`);
      }
      assert.equal(seen.bars, ROWS.length, `measured @${device}: the kit's chart draws one bar per model`);
      assert.equal(seen.chart, TITLE, `measured @${device}: the chart is the kit's model-usage (${seen.chart})`);
      assert.equal(seen.scrollWidth, size.width, `measured @${device}: nothing scrolls sideways (scrollWidth ${seen.scrollWidth})`);
      await theme(page, "dark");
      await hold(200);
      const shot = `usage-across-${device}.png`;
      writeFileSync(new URL(shot, SHOTS), await page.screenshot());
      console.log(JSON.stringify({ shot, device, ...seen }));
    } finally {
      await page.close();
    }
  }

  // The partial reading: the unreadable request is counted, the sum says it is not complete, and no model row carries it.
  serve(USAGE_LIST_PARTIAL);
  for (const [device, size] of [["1440", DESKTOP], ["390", PHONE]]) {
    const page = await browser.page(`${stack.url}/activity`, size);
    try {
      await open(page, "1 of 2");
      const seen = await read(page, id(A.usageSum), id(A.usageModels), id(A.usageCost), id(A.usageContext));
      for (const part of PARTIAL) assert.ok(String(seen.sum).includes(part), `partial @${device}: the sum line reads ${JSON.stringify(part)} (${seen.sum})`);
      assert.equal(seen.rows.length, 1, `partial @${device}: only the readable request is a model row (${JSON.stringify(seen.rows)})`);
      assert.equal(seen.rows[0].model, "zai/glm-5.4", `partial @${device}: the readable request's model`);
      assert.deepEqual(seen.rows[0].figures, { tokens: "1.0k", cost: "0.02", requests: "1" }, `partial @${device}: the row's three figures`);
      assert.equal(seen.scrollWidth, size.width, `partial @${device}: nothing scrolls sideways (scrollWidth ${seen.scrollWidth})`);
      console.log(JSON.stringify({ load: "partial", device, ...seen }));
    } finally {
      await page.close();
    }
  }
  console.log("usage-across ok");
} finally {
  await browser.close();
  await stack.close();
}
