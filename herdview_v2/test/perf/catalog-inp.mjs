// INP of the Catalog page (ticket 10), real pointer and key events over CDP in a private headless Chrome; every sample
// is the `duration` of the PerformanceEventTiming entry the browser emits (16 ms, counted apart, when it emits none).
// Interactions: a character typed in the search field, a section chip, a list row, the Source and Docs tabs.
//   HV_CHROME_BIN=... node test/perf/catalog-inp.mjs http://127.0.0.1:7483 [samples=20]
import { setTimeout as delay } from "node:timers/promises";
import { chrome } from "./chrome.mjs";

const origin = process.argv[2];
const samples = Number(process.argv[3] ?? 20);
if (!origin) throw new Error("usage: catalog-inp.mjs <origin> [samples]");

const BELOW_THRESHOLD_MS = 16;
const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor((values.length * p) / 100))];

const browser = await chrome();
const durations = [];
try {
  const page = await browser.newPage();
  await page.navigate(`${origin}/catalog`);
  await page.until(() => document.querySelectorAll('[data-testid="catalog-row"]').length > 10, "the list", 20000);
  await page.eval(() => {
    window.__events = [];
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__events.push(entry.duration); })
      .observe({ type: "event", durationThreshold: 16, buffered: false });
  });
  const take = async () => {
    await delay(250);
    const seen = await page.eval(() => window.__events.splice(0));
    // An interaction is the slowest event of the burst it caused; no entry means the browser timed it under 16 ms.
    durations.push(seen.length ? Math.max(...seen) : BELOW_THRESHOLD_MS);
  };
  for (let i = 0; i < samples; i += 1) {
    await page.click('[data-testid="catalog-search"] input, input[data-testid="catalog-search"]');
    await page.press("b");
    await take();
    await page.press("Backspace");
    await take();
    await page.click(`[data-section="${["screens", "components", "blocks", "all"][i % 4]}"]`);
    await take();
    await page.clickFound(() => {
      const rows = [...document.querySelectorAll('[data-testid="catalog-row"]')];
      const row = rows[1 + (rows.length > 3 ? Math.floor(Math.random() * 3) : 0)];
      row?.scrollIntoView({ block: "center" });
      const box = row?.getBoundingClientRect();
      return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
    });
    await take();
    for (const tab of ["source", "docs", "preview"]) {
      await page.click(`[data-tab="${tab}"]`);
      await take();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({
  origin, interactions: durations.length,
  p50Ms: Math.round(percentile(durations, 50)), p75Ms: Math.round(percentile(durations, 75)), p95Ms: Math.round(percentile(durations, 95)), maxMs: Math.round(Math.max(...durations)),
  belowThreshold: durations.filter((value) => value === BELOW_THRESHOLD_MS).length,
}));
