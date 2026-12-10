// Ticket 01: HMR latency. Edit the page text on disk, time until Firefox's DOM shows it. Restores the file.
//   FIREFOX_BIN=... node scripts/hmr-probe.mjs http://127.0.0.1:7475/ [--runs 5]
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { firefox } from "../../herdview/test/ui/firefox.mjs";

const url = process.argv[2];
const runs = Number(process.argv[process.argv.indexOf("--runs") + 1] || 5);
const file = fileURLToPath(new URL("../src/app/page.tsx", import.meta.url));
const original = readFileSync(file, "utf8");
const browser = await firefox();
const times = [];
try {
  const p = await browser.page(url, { width: 1440, height: 900 }, { firstRun: true });
  await p.until(() => document.body.innerText.includes("herdview_v2"), "initial text", 20000);
  await new Promise((r) => setTimeout(r, 3000));
  for (let i = 1; i <= runs; i++) {
    const marker = `hmr-${i}-${Date.now()}`;
    const t0 = Date.now();
    writeFileSync(file, original.replace("herdview_v2 <small", `herdview_v2 ${marker} <small`));
    await p.until((m) => document.body.innerText.includes(m), `HMR ${marker}`, 15000, marker);
    times.push(Date.now() - t0);
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log(JSON.stringify({ firefox: browser.ver, hmrMs: times, errors: p.err() }));
} finally {
  writeFileSync(file, original);
  await browser.close();
}
