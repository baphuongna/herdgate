// Matrix row `usage` (learn-usage 02): the Evidence fold's Usage block in its five states — measured, partial by
// turns, partial by running, unknown, none — each at 1440 and 390 (dark), plus one light shot at 1440. The
// measurements are asserted here, not inferred: block height <= 200 px at 1440 (<= 220 with a why line), document scrollWidth === 390 at 390,
// the figures grid <= 2 rows at 390, and the gap between a value and the span that follows it >= 4 px. Also the
// two tones the kit Badge is earned for (warn at 0.8, limit at 1) and the clamped fill. Shots go to
// docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/02-shots/.
//   FIREFOX_BIN=... node test/ui/usage-firefox.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, count, DESKTOP, id, PHONE, REPORT, text, theme, USAGE, waitFor } from "./agents-harness.mjs";
import { setTimeout as hold } from "node:timers/promises";
import assert from "node:assert/strict";


const A = TESTID.agents;
const I = TESTID.insights;
const SHOTS = new URL("../../../docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/02-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

/** Every token column and the cost null: the provider wrote nothing for this request. */
const COLUMNS = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens", "totalTokens"];
const NO_TOKENS = { ...Object.fromEntries(COLUMNS.map((column) => [column, null])), cost: null, contextUsed: null };
const MEASURED_COST = ["0.02", "by Pi's price table, not a bill"];
const MEASURED_CONTEXT = ["0%", "270 / 1.0M"];
const PARTS = ["Input\u00a0· 20\u00a0· 7%", "Cache read\u00a0· 100\u00a0· 37%", "Cache write\u00a0· 20\u00a0· 7%", "Output\u00a0· 10\u00a0· 4%", "of which reasoning 3", "cache read 83% of the prompt"];
const FACTS = "2 turn(s)\u00a0· 2 tool call(s)";

const STATES = [
  { gapped: true, name: "measured", usage: USAGE, cost: MEASURED_COST, context: MEASURED_CONTEXT, parts: 6, state: null },
  { gapped: true, name: "partial-turns", usage: { ...USAGE, turnsWithoutUsage: 1 }, cost: MEASURED_COST, context: MEASURED_CONTEXT, parts: 6, state: "1 of 2 turns wrote no usage" },
  { gapped: true, name: "partial-running", usage: { ...USAGE, complete: false }, cost: MEASURED_COST, context: MEASURED_CONTEXT, parts: 6, state: "Only part of the request was read — read again for the whole." },
  { name: "unknown", usage: { ...USAGE, ...NO_TOKENS }, cost: ["Cost unknown", "No turn of this request was priced."], context: ["Context unknown"], parts: 0, state: "The provider wrote no usage for this request." },
  { name: "none", usage: null, none: true },
];

/** The two tones the block earns from `contextTone`: warn at 0.8, limit at 1, the label unclamped and the bar clamped. */
const TONES = [
  { name: "warn", usage: { ...USAGE, contextUsed: 800_000, contextLimit: 1_000_000 }, percent: "80%", word: "Close to the limit", tone: "warning" },
  { name: "limit", usage: { ...USAGE, contextUsed: 1_250_000, contextLimit: 1_000_000 }, percent: "125%", word: "At the limit", tone: "danger" },
];

/** Activity -> Subagents -> the row -> the Evidence fold, and the report read (as evidence-firefox.mjs does). */
const open = async (page) => {
  await waitFor(page, id(I.activityMore));
  await clickText(page, "Subagents", id(I.activityMore));
  await waitFor(page, id(A.subRow));
  await page.click(id(A.subRow));
  await waitFor(page, id(A.evidence));
  await page.until((sel) => /Verified/i.test(document.querySelector(sel)?.textContent ?? ""), "the report is read", 30000, id(A.evidenceState));
};

/** Wait on the real condition: the block says what this state must say. */
const ready = (page, state) => page.until((sel, want) => (document.querySelector(sel)?.textContent ?? "").includes(want), `${state.name}: usage block drawn`, 30000, id(A.usage), state.none ? "No usage data" : "1m 30s");

const assertState = async (page, state) => {
  const usageText = await text(page, id(A.usage));
  assert.ok(usageText.includes("Usage"), `${state.name}: the heading reads Usage`);
  if (state.none) {
    assert.ok(usageText.includes("No usage data for this request."), `${state.name}: none says there is no usage`);
    assert.equal(await count(page, id(A.usageFigures)), 0, `${state.name}: no figures`);
    assert.equal(await count(page, id(A.usageParts)), 0, `${state.name}: no parts`);
    assert.equal(await count(page, id(A.usageFacts)), 0, `${state.name}: no facts`);
    assert.equal(await count(page, id(A.usageState)), 0, `${state.name}: no state line`);
    assert.equal(await count(page, id(A.usageFreshness)), 0, `${state.name}: no freshness`);
    return;
  }
  const cost = await text(page, id(A.usageCost));
  for (const part of state.cost) assert.ok(cost.includes(part), `${state.name}: cost reads ${JSON.stringify(part)} (${cost})`);
  const context = await text(page, id(A.usageContext));
  for (const part of state.context) assert.ok(context.includes(part), `${state.name}: context reads ${JSON.stringify(part)} (${context})`);
  assert.ok((await text(page, id(A.usageDuration))).includes("1m 30s"), `${state.name}: duration reads 1m 30s`);
  assert.equal(await text(page, id(A.usageFacts)), FACTS, `${state.name}: the facts line drops the zero error(s) and compaction(s)`);
  assert.match(await text(page, id(A.usageFreshness)), /^read \S/, `${state.name}: freshness says read + ago`);
  if (state.parts === 0) {
    assert.equal(await count(page, id(A.usageParts)), 0, `${state.name}: no parts without a total`);
  } else {
    const parts = await page.eval((sel) => [...document.querySelector(sel).children].map((li) => li.textContent), id(A.usageParts));
    assert.deepEqual(parts, PARTS, `${state.name}: four parts and two notes`);
  }
  if (state.state === null) {
    assert.equal(await count(page, id(A.usageState)), 0, `${state.name}: measured draws no state line`);
  } else {
    assert.equal(await text(page, id(A.usageState)), state.state, `${state.name}: the state line says why`);
  }
};

/** The measurements, read in the page: block height, grid rows, value-to-span gaps, document width. */
const measure = (page) => page.eval((usageSel, costSel, contextSel, figuresSel) => {
  const box = document.querySelector(usageSel);
  if (!box) return null;
  const grid = document.querySelector(figuresSel);
  const gap = (figureSelector) => {
    const dd = document.querySelector(`${figureSelector} dd`);
    const value = dd ? dd.children[0] : null;
    const follow = dd ? dd.children[1] : null;
    const rects = follow ? follow.getClientRects() : [];
    if (!value || rects.length === 0) return null;
    return Math.round((rects[0].left - value.getBoundingClientRect().right) * 100) / 100;
  };
  return {
    height: Math.round(box.getBoundingClientRect().height * 100) / 100,
    gridRows: grid ? new Set([...grid.children].map((child) => Math.round(child.offsetTop))).size : null,
    costGap: gap(costSel),
    contextGap: gap(contextSel),
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  };
}, id(A.usage), id(A.usageCost), id(A.usageContext), id(A.usageFigures));

const browser = await firefox();
// One stack for the whole suite: a second `startApp` in one process trips Next's `after` runtime
// ("Cannot call waitUntil() on an AwaiterOnce that was already awaited"), so the report's usage is swapped per
// page load through the harness's answer hook instead (each page is a fresh app and reads `agents.report` again).
const stack = await agentsApp();
/** The report answers with this usage until the next swap. */
const serve = (usage) => { stack.tui.answer = (method) => (method === "agents.report" ? { ...REPORT, usage } : undefined); };
let first = true;
try {
  for (const state of STATES) {
    serve(state.usage);
    {
      for (const [device, size] of [["1440", DESKTOP], ["390", PHONE]]) {
        const page = await browser.page(`${stack.url}/activity`, size, first ? { firstRun: true } : {});
        first = false;
        try {
          await open(page);
          await ready(page, state);
          await assertState(page, state);
          await theme(page, "dark");
          await hold(200);
          const m = await measure(page);
          assert.equal(m.scrollWidth, size.width, `${state.name} @${device}: nothing scrolls sideways (scrollWidth ${m.scrollWidth})`);
          // The budget (03-spec §4): 200 px for the measured reading; a state with its why line gets one more line (220).
          const budget = state.name === "measured" ? 200 : 220;
          if (device === "1440") assert.ok(m.height <= budget, `${state.name} @1440: block height ${m.height} px <= ${budget}`);
          if (!state.none && device === "390") assert.ok(m.gridRows <= 2, `${state.name} @390: figures grid ${m.gridRows} row(s) <= 2`);
          // Only a reading with a value and an inline span after it has a gap to measure (the unknown cost's why is a block line).
          if (state.gapped) {
            assert.ok(m.costGap !== null && m.costGap >= 4, `${state.name} @${device}: cost value-to-span gap ${m.costGap} px >= 4`);
            assert.ok(m.contextGap !== null && m.contextGap >= 4, `${state.name} @${device}: context value-to-span gap ${m.contextGap} px >= 4`);
          }
          const shot = `usage-${state.name}-${device}-dark.png`;
          writeFileSync(new URL(shot, SHOTS), await page.screenshot());
          console.log(JSON.stringify({ shot, state: state.name, device, ...m }));
          if (state.name === "measured" && device === "1440") {
            await theme(page, "light");
            await hold(200);
            const light = await measure(page);
            const lightShot = `usage-${state.name}-1440-light.png`;
            writeFileSync(new URL(lightShot, SHOTS), await page.screenshot());
            console.log(JSON.stringify({ shot: lightShot, state: state.name, device: "1440-light", ...light }));
          }
        } finally {
          await page.close();
        }
      }
    }
  }

  // The two tones: the kit Badge carries the word, the fill is the tone colour and never wider than its track.
  for (const tone of TONES) {
    serve(tone.usage);
    {
      const page = await browser.page(`${stack.url}/activity`, DESKTOP);
      try {
        await open(page);
        await page.until((sel) => (document.querySelector(sel)?.textContent ?? "").includes("125%") || (document.querySelector(sel)?.textContent ?? "").includes("80%"), `${tone.name}: percent drawn`, 30000, id(A.usageContext));
        const context = await text(page, id(A.usageContext));
        assert.ok(context.includes(tone.percent), `${tone.name}: the label is unclamped (${context})`);
        const badge = await page.eval((sel) => {
          const el = document.querySelector(`${sel} [data-tone]`);
          return el === null ? null : { word: el.textContent, tone: el.dataset.tone, cls: el.className };
        }, id(A.usageContext));
        assert.deepEqual([badge?.word, badge?.tone], [tone.word, tone.tone], `${tone.name}: the kit Badge says ${tone.word}`);
        assert.match(String(badge?.cls), /ui-bdgc/, `${tone.name}: the word comes from the kit Badge`);
        const bar = await page.eval((sel) => {
          const meter = document.querySelector(`${sel} [role="meter"]`);
          if (meter === null) return null;
          return { track: meter.getBoundingClientRect().width, fill: meter.firstElementChild.getBoundingClientRect().width };
        }, id(A.usageContext));
        assert.ok(bar !== null && bar.fill <= bar.track + 0.5, `${tone.name}: the fill stays inside its track (${JSON.stringify(bar)})`);
        if (tone.name === "limit") assert.ok(Math.abs(bar.fill - bar.track) <= 1, `${tone.name}: the fill clamps to 100 % (${JSON.stringify(bar)})`);
        console.log(JSON.stringify({ tones: tone.name, percent: tone.percent, word: tone.word, tone: tone.tone, ...bar }));
      } finally {
        await page.close();
      }
    }
  }
  console.log("usage ok");
} finally {
  await browser.close();
  await stack.close();
}
