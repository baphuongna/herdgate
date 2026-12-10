// Ticket 10: ten of the 51 screens BROKEN.json lists (it names 53 with the two non-screens), opened in the Catalog preview and
// screenshotted at 1440x900 dark. A shot counts only when the preview reports data-preview="ok".
//   FIREFOX_BIN=... node test/perf/blocked-screens-shots.mjs http://127.0.0.1:7483 <out-dir>
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { firefox } from "../ui/firefox.mjs";

const [origin, outDir] = process.argv.slice(2);
if (!origin || !outDir) throw new Error("usage: blocked-screens-shots.mjs <origin> <out-dir>");
const SCREENS = ["agent-chat", "agent-run-detail", "analytics", "app-shell", "crm", "evals", "inbox", "kanban", "settings-security", "workflow-builder"];

const browser = await firefox();
const report = {};
try {
  for (const id of SCREENS) {
    const page = await browser.page(`${origin}/catalog?item=screens/${id}&view=preview`, { width: 1440, height: 900 });
    let state = "timeout";
    for (let i = 0; i < 40; i += 1) {
      await new Promise((r) => setTimeout(r, 500));
      state = await page.eval(() => document.querySelector('[data-testid="catalog-preview"]')?.getAttribute("data-preview") ?? "missing");
      if (state !== "loading" && state !== "missing") break;
    }
    report[id] = state;
    if (state === "ok") writeFileSync(join(outDir, `catalog-screen-${id}-1440-dark.png`), await page.screenshot());
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(report));
