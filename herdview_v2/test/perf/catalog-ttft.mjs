// D14 evidence (ticket 10): time to the first text of /catalog, server-rendered vs client-rendered. Run it against a
// production build of each variant (page.tsx with and without ViewMount) and compare the medians.
//   FIREFOX_BIN=... node test/perf/catalog-ttft.mjs http://127.0.0.1:7483 [runs=15]
// first-contentful-paint from navigationStart, and whether the HTML itself carries the heading text.
import { firefox } from "../ui/firefox.mjs";

const origin = process.argv[2];
const runs = Number(process.argv[3] ?? 15);
if (!origin) throw new Error("usage: catalog-ttft.mjs <origin> [runs]");

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const browser = await firefox();
const fcp = [];
const text = [];
try {
  for (let i = 0; i < runs + 1; i += 1) {
    const page = await browser.page(`${origin}/catalog`, { width: 1440, height: 900 });
    const sample = await page.eval(async () => {
      const deadline = performance.now() + 8000;
      while (performance.now() < deadline && !document.querySelector("h1")?.textContent) await new Promise((r) => setTimeout(r, 5));
      const paint = performance.getEntriesByType("paint").find((entry) => entry.name === "first-contentful-paint");
      const nav = performance.getEntriesByType("navigation")[0];
      return { fcp: paint?.startTime ?? null, responseEnd: nav?.responseEnd ?? null };
    });
    // The first load warms the server and the disk cache: not counted.
    if (i > 0 && sample.fcp !== null) fcp.push(sample.fcp);
    await page.close?.();
  }
  const html = await (await fetch(`${origin}/catalog`)).text();
  text.push(/<h1[^>]*>\s*[^<\s]/.test(html));
} finally {
  await browser.close();
}
console.log(JSON.stringify({ origin, runs: fcp.length, fcpMedianMs: Math.round(median(fcp)), fcpMinMs: Math.round(Math.min(...fcp)), fcpMaxMs: Math.round(Math.max(...fcp)), htmlCarriesH1Text: text[0] }));
