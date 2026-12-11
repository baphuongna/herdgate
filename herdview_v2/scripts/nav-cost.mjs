// First navigation cost between views (ticket 12, prefetch). For every run and target a fresh Chrome profile
// (no HTTP cache, no service worker) opens `<base><from>`, waits `--idle` ms (time for any prefetch), closes a
// dialog that is open on top, clicks the nav link to the target and times click -> the target screen's testid
// (scripts/testids.ts) in the DOM, polled every animation frame. Put scripts/slow-proxy.mjs in front of the server for a slow link.
//   node scripts/nav-cost.mjs <base> [--from /agents] [--to /insights,/machines,/catalog,/w] [--runs 5]
//        [--idle 3000] [--hover 0]
// --hover <ms>: the pointer reaches the link that long before the click (prefetch on intent, ticket 12); 0 = no hover.
// Without the service worker: start the proxy with `--block /sw.js` (its install would precache every chunk).
// Prints per-sample lines and the median per target as JSON: navMs, requests and bytes after the click, and
// what was fetched before it (bytesBefore: the first load plus any prefetch).
import { chrome } from "../../herdview/test/perf/chrome.mjs";

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const base = process.argv[2].replace(/\/$/, "");
const from = arg("--from", "/agents");
const targets = arg("--to", "/insights,/machines,/catalog,/w").split(",");
const runs = Number(arg("--runs", 5));
const idle = Number(arg("--idle", 3000));
const hover = Number(arg("--hover", 0));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
import { TESTID } from "./testids.ts";
const VIEW = { "/w": TESTID.workbench.screen, "/agents": TESTID.agents.screen, "/machines": TESTID.machines.screen, "/insights": TESTID.insights.screen, "/catalog": TESTID.catalog.screen };

async function sample(to) {
  const browser = await chrome({ flags: ["--password-store=basic"] }); // see budget.mjs
  try {
    const page = await browser.newPage();
    await page.cdp.send("Network.enable");
    let bytes = 0, requests = 0;
    page.cdp.on("Network.loadingFinished", (p) => { bytes += p.encodedDataLength; requests += 1; });
    await page.navigate(base + from);
    await page.until((v) => !!document.querySelector(`[data-testid="${v}"]`), "first view", 30_000, VIEW[from]);
    await new Promise((r) => setTimeout(r, idle));
    // A first-visit dialog (tips) may sit on top of the shell: close it the way a user would.
    await page.eval(() => { document.querySelector("dialog[open] .ui-dlgc__close, [role=dialog] .ui-dlgc__close")?.click(); });
    await new Promise((r) => setTimeout(r, 300));
    if (hover > 0) {
      await page.eval((path) => {
        const link = [...document.querySelectorAll(`a[href="${path}"]`)].find((a) => a.getClientRects().length > 0);
        link?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
      }, to);
      await new Promise((r) => setTimeout(r, hover));
    }
    const bytesBefore = bytes, requestsBefore = requests;
    const ok = await page.eval((path, view) => {
      const link = [...document.querySelectorAll(`a[href="${path}"]`)].find((a) => a.getClientRects().length > 0);
      if (!link) return false;
      globalThis.__navDone = null;
      const t0 = performance.now();
      const check = () => {
        if (document.querySelector(`[data-testid="${view}"]`)) { globalThis.__navDone = performance.now() - t0; return; }
        requestAnimationFrame(check);
      };
      link.click();
      requestAnimationFrame(check);
      return true;
    }, to, VIEW[to]);
    if (!ok) throw new Error(`no visible link to ${to}`);
    await page.until(() => globalThis.__navDone != null, `view ${to}`, 60_000);
    const navMs = await page.eval(() => globalThis.__navDone);
    await new Promise((r) => setTimeout(r, 500)); // let the last responses report
    return { to, navMs: Math.round(navMs), requestsAfter: requests - requestsBefore, kbAfter: Math.round((bytes - bytesBefore) / 1024), kbBefore: Math.round(bytesBefore / 1024), requestsBefore };
  } finally {
    await browser.close();
  }
}

const samples = [];
for (let r = 0; r < runs; r++) {
  for (const to of targets) {
    const s = await sample(to);
    samples.push(s);
    console.error(JSON.stringify(s));
  }
}
const summary = Object.fromEntries(targets.map((to) => {
  const mine = samples.filter((s) => s.to === to);
  const navs = mine.map((s) => s.navMs);
  return [to, { navMs: median(navs), min: Math.min(...navs), max: Math.max(...navs), kbAfter: median(mine.map((s) => s.kbAfter)), requestsAfter: median(mine.map((s) => s.requestsAfter)), kbBefore: median(mine.map((s) => s.kbBefore)) }];
}));
console.log(JSON.stringify({ base, from, runs, idle, median: summary }, null, 2));
