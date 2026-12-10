// Ticket 10: does an item that hoists its own <style> keep its rules under the Gateway's strict `style-src 'self'`?
// A rewriting proxy swaps the production policy's `style-src 'self' 'unsafe-inline'` for `style-src 'self'` (the server is
// never loosened), Firefox opens each item's /base page, and the first rule of its hoisted text must be in a stylesheet:
// an inline <style> element is refused under the strict policy, so only a stylesheet file can carry it.
//   FIREFOX_BIN=... node test/perf/hoisted-csp.mjs http://127.0.0.1:7483
import { createServer, request } from "node:http";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { firefox } from "../ui/firefox.mjs";
import { hoistedCssOf } from "../../scripts/codegen-tavrix.mjs";

const target = new URL(process.argv[2] ?? "");
const code = new URL("../../../herdview/vendor/tavrix/code/", import.meta.url);
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : []));
const items = new Map();
for (const path of walk(code.pathname.replace(/^\/([A-Za-z]:)/, "$1")).map((p) => p.replaceAll("\\", "/"))) {
  const source = readFileSync(path, "utf8");
  if (!/<style href="[^"]+" precedence="default">/.test(source)) continue;
  const key = /code\/((?:components|blocks|screens|illustrations|motion)\/[a-z0-9-]+)\//.exec(path)?.[1];
  if (!key) continue;
  const css = hoistedCssOf(source);
  items.set(key, [...(items.get(key) ?? []), css].filter(Boolean));
}

const proxy = createServer((req, res) => {
  const up = request({ host: target.hostname, port: target.port, path: req.url, method: req.method, headers: { ...req.headers, host: target.host, "accept-encoding": "identity" } }, (r) => {
    const headers = { ...r.headers };
    if (headers["content-security-policy"]) headers["content-security-policy"] = String(headers["content-security-policy"]).replace("style-src 'self' 'unsafe-inline'", "style-src 'self'");
    res.writeHead(r.statusCode ?? 502, headers);
    r.pipe(res);
  });
  req.pipe(up);
});
await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${proxy.address().port}`;
const browser = await firefox();
const carried = [];
const lost = [];
try {
  for (const [key, texts] of items) {
    const firstSelector = /([^{}]+)\{/.exec(texts.join("\n").replace(/\/\*[\s\S]*?\*\//g, ""))?.[1]?.trim();
    const page = await browser.page(`${origin}/base/${key}`, { width: 1440, height: 900 });
    await new Promise((r) => setTimeout(r, 1200));
    const present = firstSelector ? await page.eval((selector) => [...document.styleSheets].some((sheet) => {
      try { return [...sheet.cssRules].some((rule) => rule.cssText.includes(selector.split(",")[0].trim())); } catch { return false; }
    }), firstSelector) : false;
    (present ? carried : lost).push(key);
    await page.close?.();
  }
} finally {
  await browser.close();
  proxy.close();
}
console.log(JSON.stringify({ itemsWithHoistedStyle: items.size, ruleCarriedUnderStrictStyleSrc: carried.length, ruleLost: lost }));
