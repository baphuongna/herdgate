// Screenshots of /base pages at 1440x900 and 390x844, dark and light (ticket 03).
//   FIREFOX_BIN=... node scripts/base-shots.mjs http://127.0.0.1:7483 <outDir> [path ...]
// Default paths: /base and /base/tokens. A path becomes the file name: /base/tokens -> base-tokens-1440-dark.png
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { firefox } from "../../herdview/test/ui/firefox.mjs";

const [origin = "http://127.0.0.1:7483", outDir = "shots/03", ...paths] = process.argv.slice(2);
const targets = paths.length ? paths : ["/base", "/base/tokens"];
const sizes = [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]];
mkdirSync(outDir, { recursive: true });

const browser = await firefox();
try {
  for (const path of targets) {
    for (const [label, size] of sizes) {
      for (const theme of ["dark", "light"]) {
        const page = await browser.page(`${new URL(origin).origin}${path}`, size, { firstRun: true });
        try {
          await page.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
          await new Promise((resolve) => setTimeout(resolve, 900));
          const name = `${path.replace(/^\//, "").replaceAll("/", "-")}-${label}-${theme}.png`;
          writeFileSync(join(outDir, name), await page.screenshot());
          console.log(`${name} errors=${page.err().length}`);
        } finally {
          await page.close().catch(() => {});
        }
      }
    }
  }
} finally {
  await browser.close();
}
