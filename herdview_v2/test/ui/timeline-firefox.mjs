// Matrix row `timeline` (learn-usage 04): the Timeline fold's context line — the Context figure (percent, used /
// limit, the 6 px quiet meter with role="meter" and aria-valuenow, the tone Badge at warn) and the Cost figure,
// drawn from the trace's own `usage`; "still running" in the Duration slot while the request is in flight; the
// none-state's words and no meter when the trace carries no usage. Three loads — ended, running, none — at 1440
// and 390 (dark), the line above the event window; shots timeline-{ended,running}-{1440,390}.png in
// docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/04-shots/.
// One stack for the whole suite (a second `startApp` trips Next's `after` runtime): the trace is swapped per page
// load through the harness's `tui.answer` hook.
//   FIREFOX_BIN=... node test/ui/timeline-firefox.mjs — run it under a timeout.
import { setTimeout as hold } from "node:timers/promises";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, count, DESKTOP, id, PHONE, text, theme, TRACE, TRACE_RUNNING, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const I = TESTID.insights;
const SHOTS = new URL("../../../docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/04-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

/** What the three loads must read in the line (the fixture's numbers: 800 000 of 1 000 000 tokens = 80 %, the warn
 *  tone; cost 0.0246 → "0.02" by Pi's price table; the ended duration 1m 30s). */
const CONTEXT = ["80%", "800.0k / 1.0M"];
const COST = ["0.02", "by Pi's price table, not a bill"];
const TONE = { word: "Close to the limit", tone: "warning" };
const AGO = /^read (just now|\d+ (min|h|d) ago)$/;

const stack = await agentsApp();
const browser = await firefox();
/** Answer `agents.timeline` with this trace until the next swap; every other method keeps the harness's fixture. */
const serve = (trace) => { stack.tui.answer = (method) => (method === "agents.timeline" ? trace : undefined); };

/** Activity -> Subagents -> the row -> the detail's Timeline fold; the context line drawn under the fold's head. */
const open = async (page, ready) => {
  await waitFor(page, id(I.activityMore));
  await clickText(page, "Subagents", id(I.activityMore));
  await waitFor(page, id(A.subRow));
  await page.click(id(A.subRow));
  await waitFor(page, id(A.subDetail));
  await clickText(page, "Timeline", id(A.subDetail));
  await waitFor(page, id(A.timelineContext));
  await page.until((sel, want) => (document.querySelector(sel)?.textContent ?? "").includes(want), `the context line says ${JSON.stringify(ready)}`, 30000, id(A.timelineContext), ready);
};

/** The meter and the kit Badge inside the context figure: numbers for ARIA, the warn word and tone. */
const figures = (page, lineSel, contextSel, costSel, durationSel, freshSel) => page.eval((line, context, cost, duration, fresh) => {
  const scope = document.querySelector(line);
  const figure = scope?.querySelector(context) ?? null;
  const meter = figure?.querySelector('[role="meter"]') ?? null;
  const badge = figure?.querySelector("[data-tone]") ?? null;
  const track = meter === null ? null : meter.getBoundingClientRect().width;
  const fill = meter === null ? null : meter.firstElementChild.getBoundingClientRect().width;
  return {
    line: scope?.textContent ?? null,
    cost: scope?.querySelector(cost)?.textContent ?? null,
    context: figure?.textContent ?? null,
    duration: scope?.querySelector(`${duration} dd`)?.textContent ?? null,
    fresh: scope?.querySelector(fresh)?.textContent ?? null,
    meter: meter === null ? null : {
      now: meter.getAttribute("aria-valuenow"), max: meter.getAttribute("aria-valuemax"),
      min: meter.getAttribute("aria-valuemin"), text: meter.getAttribute("aria-valuetext"), track, fill,
    },
    badge: badge === null ? null : { word: badge.textContent, tone: badge.dataset.tone, cls: badge.className },
  };
}, lineSel, contextSel, costSel, durationSel, freshSel);

/** The line sits above the event window and nothing scrolls sideways. */
const placement = (page, timelineSel, lineSel) => page.eval((timeline, line) => {
  const a = document.querySelector(line);
  const b = document.querySelector(`${timeline} ol`);
  return {
    above: a !== null && b !== null && Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING),
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  };
}, timelineSel, lineSel);

const assertFigures = async (page, where, { running }) => {
  const f = await figures(page, id(A.timelineContext), id(A.usageContext), id(A.usageCost), id(A.usageDuration), id(A.usageFreshness));
  for (const part of CONTEXT) assert.ok(f.context.includes(part), `${where}: context reads ${JSON.stringify(part)} (${f.context})`);
  // 80 % is the kit's warn tone on both loads (ok < 0.8 <= warn < 1 <= limit): the Badge carries the word.
  assert.deepEqual([f.badge?.word, f.badge?.tone], [TONE.word, TONE.tone], `${where}: the kit Badge says ${TONE.word} at warn`);
  assert.match(String(f.badge?.cls), /ui-bdgc/, `${where}: the word comes from the kit Badge`);
  assert.ok(f.meter !== null, `${where}: the meter is drawn`);
  assert.equal(f.meter.now, "800000", `${where}: the meter's aria-valuenow is the trace's contextUsed`);
  assert.equal(f.meter.max, "1000000", `${where}: the meter's aria-valuemax is the trace's contextLimit`);
  assert.equal(f.meter.min, "0", `${where}: the meter's aria-valuemin`);
  assert.ok(f.meter.text.includes("80%") && f.meter.text.includes("800.0k / 1.0M"), `${where}: the meter's aria-valuetext (${f.meter.text})`);
  assert.ok(f.meter.fill <= f.meter.track + 0.5, `${where}: the fill stays inside its track (${JSON.stringify(f.meter)})`);
  assert.ok(Math.abs(f.meter.fill / f.meter.track - 0.8) < 0.04, `${where}: the fill is 80 % of the track (${JSON.stringify(f.meter)})`);
  for (const part of COST) assert.ok(f.cost.includes(part), `${where}: cost reads ${JSON.stringify(part)} (${f.cost})`);
  if (running) assert.equal(f.duration.trim(), "still running", `${where}: the Duration slot says still running (${f.duration})`);
  else assert.equal(f.duration.trim(), "1m 30s", `${where}: the ended request shows its duration (${f.duration})`);
  assert.match(String(f.fresh), AGO, `${where}: freshness reads "read N ago" against observedAt (${f.fresh})`);
  return f;
};

try {
  let first = true;
  for (const load of [{ name: "ended", trace: TRACE, ready: "80%", running: false }, { name: "running", trace: TRACE_RUNNING, ready: "still running", running: true }]) {
    serve(load.trace);
    for (const [device, size] of [["1440", DESKTOP], ["390", PHONE]]) {
      const page = await browser.page(`${stack.url}/activity`, size, first ? { firstRun: true } : {});
      first = false;
      try {
        await open(page, load.ready);
        const f = await assertFigures(page, `${load.name} @${device}`, { running: load.running });
        const place = await placement(page, id(A.timeline), id(A.timelineContext));
        assert.equal(place.above, true, `${load.name} @${device}: the line sits above the event window`);
        assert.equal(place.scrollWidth, size.width, `${load.name} @${device}: nothing scrolls sideways (scrollWidth ${place.scrollWidth})`);
        await theme(page, "dark");
        await hold(200);
        const shot = `timeline-${load.name}-${device}.png`;
        writeFileSync(new URL(shot, SHOTS), await page.screenshot());
        console.log(JSON.stringify({ shot, load: load.name, device, line: f.line, context: f.context, cost: f.cost, duration: f.duration, fresh: f.fresh, meter: f.meter, badge: { word: f.badge?.word, tone: f.badge?.tone }, ...place }));
      } finally {
        await page.close();
      }
    }
  }

  // The third load: the trace carries no usage — the none-state's words and no meter.
  serve({ ...TRACE, usage: null });
  for (const [device, size] of [["1440", DESKTOP], ["390", PHONE]]) {
    const page = await browser.page(`${stack.url}/activity`, size);
    try {
      await open(page, "No usage data for this request.");
      const line = await text(page, id(A.timelineContext));
      assert.equal(line, "No usage data for this request.", `none @${device}: the line says the none-state's words (${line})`);
      assert.equal(await count(page, `${id(A.timelineContext)} [role="meter"]`), 0, `none @${device}: no meter`);
      assert.equal(await count(page, `${id(A.timelineContext)} ${id(A.usageContext)}`), 0, `none @${device}: no context figure`);
      assert.equal(await count(page, `${id(A.timelineContext)} ${id(A.usageFreshness)}`), 0, `none @${device}: no freshness node`);
      const place = await placement(page, id(A.timeline), id(A.timelineContext));
      assert.equal(place.above, true, `none @${device}: the line sits above the event window`);
      assert.equal(place.scrollWidth, size.width, `none @${device}: nothing scrolls sideways (scrollWidth ${place.scrollWidth})`);
      console.log(JSON.stringify({ load: "none", device, line, scrollWidth: place.scrollWidth }));
    } finally {
      await page.close();
    }
  }
  console.log("timeline ok");
} finally {
  await browser.close();
  await stack.close();
}
