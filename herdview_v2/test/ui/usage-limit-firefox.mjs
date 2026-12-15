// Matrix row `usage-limit` (learn-usage 03). A failed request says what kind of failure it is and, for a usage
// limit, when it resets: the worker tree's row line (`Usage limit · resets in 1h 59m · <time>`) and the detail's
// facts (`agents.subRequest` with the class word and one ticking span, `agents.requestReset`). The worker is the
// harness's `failedWorker` (settled request, `provider_error`, `usage_limit`), opted in for this suite only.
// The row is opened by identity — `[data-testid="agents-sub-row"][data-key="<id>"]`. One stack for the whole
// suite; shots go to docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/03-shots/.
//   FIREFOX_BIN=... node test/ui/usage-limit-firefox.mjs — run it under a timeout.
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as hold } from "node:timers/promises";
import { TESTID } from "../../scripts/testids.ts";
import { agentsApp, clickText, DESKTOP, failedWorker, id, PHONE, text, theme, waitFor, worker } from "./agents-harness.mjs";


const A = TESTID.agents;
const I = TESTID.insights;
const SHOTS = new URL("../../../docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/03-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

/** Re-anchored right before each page loads: 1 h 59 m 20 s ahead, so the row reads "resets in 1h 59m" at load
 *  and the detail clock's first 30 s tick lands on "resets in 1h 58m" (the minute edge is 20 s away). */
const ANCHOR_MS = 7_160_000;
const rowSelector = `${id(A.subRow)}[data-key="${failedWorker.id}"]`;

/** The two floored units of `formatDuration` (herdview_v2/src/lib/client/usage-format.ts:63-73) computed in
 *  Node: the largest two non-zero of h / m / s, the second padded to two digits ("1h 08m"), a single unit bare. */
const duration = (ms) => {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const parts = [[Math.floor(total / 3600), "h"], [Math.floor(total / 60) % 60, "m"], [total % 60, "s"]].filter(([value]) => value > 0).slice(0, 2);
  if (parts.length === 0) return "0s";
  return parts.map(([value, unit], index) => `${index === 0 ? value : String(value).padStart(2, "0")}${unit}`).join(" ");
};
/** The reset clock as the app prints it for locale `en`: today's form (`{ minute: "2-digit", hour: "numeric" }`),
 *  or the weekday form when the reset falls on a later local day — a run after 22:01 crosses midnight. */
const DAY_MS = 86_400_000;
const localMidnight = (ms) => new Date(new Date(ms).getFullYear(), new Date(ms).getMonth(), new Date(ms).getDate()).getTime();
const clockAt = (ms, now) => {
  const time = new Date(ms).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
  const days = Math.round((localMidnight(ms) - localMidnight(now)) / DAY_MS);
  return days === 0 ? time : `${new Date(ms).toLocaleDateString("en", { weekday: "short" })} ${time}`;
};

const stack = await agentsApp({ workers: [worker, failedWorker] });
const browser = await firefox();

/** The failed row's task span: the row also holds its status badge and its name, the task is the span that starts "Usage limit". */
const rowLine = (page) => page.eval((sel) => {
  const row = document.querySelector(sel);
  if (!row) return null;
  const task = [...row.querySelectorAll("span")].find((node) => (node.textContent ?? "").startsWith("Usage limit"));
  return task ? task.textContent : null;
}, rowSelector);

/** Activity -> Subagents, then wait for the failed row to carry its class word. */
const openSubagents = async (page) => {
  await waitFor(page, id(I.activityMore));
  await clickText(page, "Subagents", id(I.activityMore));
  await waitFor(page, rowSelector);
  await page.until((sel) => {
    const row = document.querySelector(sel);
    return row !== null && [...row.querySelectorAll("span")].some((node) => (node.textContent ?? "").startsWith("Usage limit"));
  }, "the failed row shows its class word and reset words", 30000, rowSelector);
};

try {
  for (const [device, size] of [["1440", DESKTOP], ["390", PHONE]]) {
    failedWorker.request.resetAt = new Date(Date.now() + ANCHOR_MS).toISOString();
    const resetMs = Date.parse(failedWorker.request.resetAt);
    const clock = clockAt(resetMs, Date.now());
    const page = await browser.page(`${stack.url}/activity`, size, { firstRun: device === "1440" });
    try {
      await openSubagents(page);
      // The row line at load: class word, then the reset words with today's clock, joined by " · ".
      const loadedRow = await rowLine(page);
      const expectedRow = `Usage limit · resets in ${duration(resetMs - Date.now())} · ${clock}`;
      assert.equal(loadedRow, expectedRow, `${device}: the tree row reads the class word and the reset words`);

      // Open the row by identity: its data-key is the worker id.
      await page.click(rowSelector);
      await waitFor(page, id(A.subRequest));
      await waitFor(page, id(A.requestReset));
      const request = await text(page, id(A.subRequest));
      assert.ok(request.includes("Usage limit"), `${device}: the detail's Request row carries the class word (${request})`);
      const loadedSpan = await text(page, id(A.requestReset));
      assert.equal(request, `Usage limit · ${loadedSpan}`, `${device}: the dd is the class word and the one span`);
      assert.equal(loadedSpan, `resets in ${duration(resetMs - Date.now())} · ${clock}`, `${device}: the ticking span at load`);

      // The tick: the one span re-renders on the 30 s clock (U5). Wait under a 35 s deadline for its duration to change.
      await page.until((sel, before) => {
        const value = document.querySelector(sel)?.textContent ?? "";
        return value.length > 0 && value !== before;
      }, "the reset span ticked to the next minute", 35000, id(A.requestReset), loadedSpan);
      const tickedSpan = await text(page, id(A.requestReset));
      assert.notEqual(tickedSpan, loadedSpan, `${device}: the span changed after the tick`);
      assert.equal(tickedSpan, `resets in ${duration(resetMs - Date.now())} · ${clock}`, `${device}: the span now reads the next minute, clock unchanged`);
      // The list has no timer of its own: its row follows the 5 s `agents.list` poll, never the detail's clock, so
      // it is the formatter at the read's own time (or one poll old) — and still starts with the class word.
      const polledRow = await rowLine(page);
      const polled = [0, 5_000].map((back) => `Usage limit · resets in ${duration(resetMs - (Date.now() - back))} · ${clock}`);
      assert.ok(polled.includes(polledRow), `${device}: the row line is the formatter's own reading (${polledRow})`);

      await theme(page, "dark");
      await hold(200);
      if (device === "390") {
        await page.eval((sel) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({ block: "center" }); return true; }, id(A.subRequest));
        await hold(700);
      }
      const shot = `usage-limit-${device}.png`;
      writeFileSync(new URL(shot, SHOTS), await page.screenshot());
      console.log(JSON.stringify({ shot, device, resetAt: failedWorker.request.resetAt, clock, loadedRow, loadedSpan, tickedSpan, polledRow }));
    } finally {
      await page.close();
    }
  }
  console.log("usage-limit ok");
} finally {
  await browser.close();
  await stack.close();
}
