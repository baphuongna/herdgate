// Scripted render check of the /base gallery (ticket 03): opens every item page in Firefox, waits for the
// preview to settle, and records what happened. "Render" means the item mounted and drew elements without
// throwing, not that its module imported. With --contrast it also measures text contrast inside each preview.
//
//   FIREFOX_BIN=... node scripts/render-check.mjs http://127.0.0.1:7483 [--theme light] [--contrast] [--only components/] [--out file.json]
//
// Per item: state (ok | empty | error | none | blocked | timeout), the error message, console errors, and with
// --contrast the number of text elements below WCAG AA (4.5, or 3 for large text) and the worst ratio.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { firefox } from "../../herdview/test/ui/firefox.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const base = new URL(args[0] ?? "http://127.0.0.1:7483");
const theme = flag("--theme") ?? "dark";
const only = flag("--only");
const out = flag("--out");
const contrast = args.includes("--contrast");
const SETTLE_MS = 12_000;

const vendor = resolve(here, "../../herdview/vendor/tavrix");
const catalog = JSON.parse(readFileSync(join(vendor, "catalog.json"), "utf8"));
const keys = catalog.map((item) => `${item.section}/${item.id}`).filter((key) => !only || key.startsWith(only));

/** Runs in the page: text elements inside the preview whose contrast is under AA. */
function measureContrast() {
  const host = document.querySelector("[data-preview] > div") ?? document.querySelector("[data-preview]");
  if (!host) return { checked: 0, failing: 0, worst: null, samples: [] };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const rgba = (css) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  };
  const over = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = (t, b2) => (t * top.a + b2 * bottom.a * (1 - top.a)) / a;
    return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = lum(a) >= lum(b) ? [a, b] : [b, a];
    return (lum(hi) + 0.05) / (lum(lo) + 0.05);
  };
  const pageBg = rgba(getComputedStyle(document.body).backgroundColor);
  let checked = 0, failing = 0, worst = null;
  const samples = [];
  const seen = new Set();
  for (const el of host.querySelectorAll("*")) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!own || seen.has(el)) continue;
    seen.add(el);
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none" || el.getClientRects().length === 0) continue;
    let opacity = 1;
    let background = { r: 0, g: 0, b: 0, a: 0 };
    let indeterminate = false;
    for (let node = el; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      opacity *= Number(s.opacity);
      if (s.backgroundImage !== "none") { indeterminate = true; break; }
      background = over(background, rgba(s.backgroundColor));
      if (background.a >= 0.999) break;
    }
    if (indeterminate || opacity < 0.5) continue; // a gradient or image behind the text, or a faded-out element
    background = over(background, pageBg);
    const fg = rgba(style.color);
    const text = over({ ...fg, a: fg.a * opacity }, { ...background, a: 1 });
    const size = parseFloat(style.fontSize);
    const bold = Number(style.fontWeight) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const value = ratio(text, { ...background, a: 1 });
    checked += 1;
    if (value < (large ? 3 : 4.5)) {
      failing += 1;
      if (samples.length < 3) samples.push({ text: el.textContent.trim().slice(0, 40), ratio: Math.round(value * 100) / 100, size });
    }
    if (worst === null || value < worst) worst = Math.round(value * 100) / 100;
  }
  return { checked, failing, worst, samples };
}

const browser = await firefox();
const results = [];
try {
  for (const key of keys) {
    const page = await browser.page(`${base.origin}/base/${key}`, { width: 1440, height: 900 }, { firstRun: true });
    const entry = { key, state: "timeout", message: "", consoleErrors: 0 };
    try {
      if (theme !== "dark") await page.eval((t) => { document.documentElement.dataset.theme = t; }, theme);
      const state = await page
        .until(() => {
          const el = document.querySelector("[data-preview]");
          return el && el.getAttribute("data-preview") !== "loading" ? el.getAttribute("data-preview") : null;
        }, `settle ${key}`, SETTLE_MS)
        .catch(() => "timeout");
      entry.state = state;
      entry.message = await page.eval(() => document.querySelector("[data-preview] [role=alert]")?.textContent ?? document.querySelector("[data-preview=blocked]")?.textContent ?? "");
      if (contrast && state === "ok") {
        await new Promise((resolveWait) => setTimeout(resolveWait, 1800)); // entrance animations and colour transitions settle
        entry.contrast = await page.eval(measureContrast);
      }
      entry.consoleErrors = page.err().length;
      if (entry.consoleErrors) entry.consoleSample = page.err().slice(0, 2).map((text) => text.slice(0, 200));
    } catch (error) {
      entry.state = "check-failed";
      entry.message = error instanceof Error ? error.message : String(error);
    } finally {
      await page.close().catch(() => {});
    }
    results.push(entry);
  }
} finally {
  await browser.close();
}

const count = (predicate) => results.filter(predicate).length;
const summary = {
  firefox: browser.ver,
  theme,
  items: results.length,
  ok: count((r) => r.state === "ok"),
  empty: count((r) => r.state === "empty"),
  error: count((r) => r.state === "error"),
  none: count((r) => r.state === "none"),
  blocked: count((r) => r.state === "blocked"),
  timeout: count((r) => r.state === "timeout" || r.state === "check-failed"),
  withConsoleErrors: count((r) => r.consoleErrors > 0),
  ...(contrast ? { measured: count((r) => r.contrast), withLowContrast: count((r) => (r.contrast?.failing ?? 0) > 0) } : {}),
};
if (out) writeFileSync(out, `${JSON.stringify({ summary, results }, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
