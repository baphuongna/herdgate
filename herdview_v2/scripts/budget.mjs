// O2 baseline probe: first-load JS (gzip), LCP, a click's event duration (INP-shaped) and live heap of one URL,
// through the existing CDP helper (herdview/test/perf/chrome.mjs). Same script for v1 and v2.
//   HV_CHROME_BIN=... node scripts/budget.mjs <url> [--runs 5]
import { gzipSync } from "node:zlib";
import { chrome } from "../../herdview/test/perf/chrome.mjs";

const url = process.argv[2];
const runs = Number(process.argv[process.argv.indexOf("--runs") + 1] || 5);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

const browser = await chrome();
try {
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const page = await browser.newPage();
    await page.eval(() => {
      globalThis.__lcp = 0;
      new PerformanceObserver((list) => { for (const e of list.getEntries()) globalThis.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    }).catch(() => {});
    await page.navigate(url);
    await new Promise((r) => setTimeout(r, 1500));
    const probe = await page.eval(async () => {
      const lcp = await new Promise((resolve) => {
        let v = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) v = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(() => resolve(v), 200);
      });
      const scripts = performance.getEntriesByType("resource").filter((e) => e.initiatorType === "script" || e.initiatorType === "link" || /\.js(\?|$)/.test(e.name)).filter((e) => /\.js(\?|$)/.test(e.name)).map((e) => e.name);
      const sizes = [];
      for (const name of [...new Set(scripts)]) {
        const buf = await (await fetch(name)).arrayBuffer();
        sizes.push([name, buf.byteLength]);
      }
      return { lcp, sizes };
    });
    let gz = 0, raw = 0;
    for (const [name, size] of probe.sizes) {
      raw += size;
      const body = Buffer.from(await (await fetch(name)).arrayBuffer());
      gz += gzipSync(body).length;
    }
    // INP-shaped: real click on the first visible button/link; the event timing entry's duration.
    const clicked = await page.eval(async () => {
      const el = [...document.querySelectorAll("button,a")].find((n) => n.getClientRects().length > 0);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    let inp = null;
    if (clicked) {
      await page.eval(() => { globalThis.__ev = []; new PerformanceObserver((l) => globalThis.__ev.push(...l.getEntries().map((e) => e.duration))).observe({ type: "event", durationThreshold: 16, buffered: true }); });
      await page.clickAt(clicked.x, clicked.y).catch(() => {});
      await new Promise((r) => setTimeout(r, 400));
      const ev = await page.eval(() => globalThis.__ev ?? []);
      inp = ev.length ? Math.max(...ev) : 16;
    }
    await page.gc();
    const heap = (await page.heap()).usedSize;
    samples.push({ lcp: probe.lcp, jsGzipKB: gz / 1024, jsRawKB: raw / 1024, scripts: probe.sizes.length, inp, heapMB: heap / 1048576 });
    await page.close();
  }
  const pick = (k) => median(samples.map((s) => s[k]).filter((v) => v != null));
  console.log(JSON.stringify({ url, runs, median: { lcpMs: pick("lcp"), jsGzipKB: pick("jsGzipKB"), jsRawKB: pick("jsRawKB"), scripts: pick("scripts"), clickMs: pick("inp"), heapMB: pick("heapMB") }, samples }, null, 2));
} finally {
  await browser.close();
}
