// Matrix row `ux-frame` / `s8-shell` (ticket 11), light mode by number: the shell frame (bar, Explorer, status bar) and
// each overlay it owns (palette, menu, New dialog, Explorer sheet on a phone) in dark and light: every text node 11 px or
// larger and AA contrast (4.5, large text 3), counted.   FIREFOX_BIN=... node test/ui/shell-contrast-firefox.mjs
// Shots of the light frame and the phone Explorer sheet go to tickets/11-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, PRESETS } from "./firefox.mjs";
import { startApp } from "../helpers.ts";

const app = await startApp({ fixture: "fake", seed: (hc) => { hc.rpcResult = { terminals: [{ address: "t1" }] }; } });
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/11-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const theme = (page, value) => page.eval((v) => { document.documentElement.dataset.theme = v; }, value);
const audit = (page, root) => page.eval((rootSel) => {
  const channel = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const parse = (css) => (css.match(/[\d.]+/g) ?? []).slice(0, 4).map(Number);
  const lum = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const backdrop = (el) => {
    for (let n = el; n; n = n.parentElement) { const [r, g, b, a = 1] = parse(getComputedStyle(n).backgroundColor); if (a > 0.5) return [r, g, b]; }
    return [255, 255, 255];
  };
  const failures = [];
  let checked = 0, min = Infinity;
  for (const el of document.querySelectorAll(`${rootSel} *`)) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || el.closest("[aria-hidden=true]") || el.offsetParent === null) continue;
    const st = getComputedStyle(el);
    const size = parseFloat(st.fontSize);
    const [a, b] = [lum(parse(st.color)), lum(backdrop(el))].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    const large = size >= 24 || (size >= 18.66 && Number(st.fontWeight) >= 700);
    checked += 1; min = Math.min(min, ratio);
    if (size < 11) failures.push(`${el.tagName} "${el.textContent.trim().slice(0, 24)}" ${size}px`);
    else if (ratio < (large ? 3 : 4.5)) failures.push(`${el.tagName} "${el.textContent.trim().slice(0, 24)}" contrast ${ratio.toFixed(2)}`);
  }
  return { checked, min: Number(min.toFixed(2)), failures };
}, root);

const browser = await firefox();
let failures = 0;
const report = async (page, label, root) => {
  for (const mode of ["dark", "light"]) {
    await theme(page, mode); await delay(300);
    const result = await audit(page, root);
    console.log(`${label} ${mode}: ${result.checked} text nodes, lowest ratio ${result.min}, ${result.failures.length} failures`);
    if (result.failures.length) { failures += 1; console.log(`     ${result.failures.slice(0, 4).join(" | ")}`); }
  }
};
const open = async (page, testid, trigger) => {
  await page.eval((t) => document.querySelector(`[data-testid="${t}"]`).click(), trigger);
  await page.until((t) => !!document.querySelector(`[data-testid="${t}"]`), `${testid} open`, 6000, testid);
  await delay(700);
};
try {
  const page = await browser.page(`${app.url}/agents`, PRESETS.desktop.viewport, { firstRun: true });
  await page.until(() => !!document.querySelector('[data-testid="shell-status"]'), "status bar", 15000);
  await delay(800);
  await report(page, "frame 1440", '[data-testid="shell-frame"]');
  await theme(page, "light"); await delay(300);
  writeFileSync(new URL("shell-light-1440.png", SHOTS), await page.screenshot());
  await open(page, "shell-palette", "shell-palette-open");
  await report(page, "palette", '[data-testid="shell-palette"]');
  await page.key(""); await delay(400);
  await open(page, "shell-new", "shell-new-open");
  await report(page, "new dialog", '[data-testid="shell-new"]');
  await page.key(""); await delay(400);
  await open(page, "shell-menu", "shell-menu-open");
  await report(page, "menu", '[data-testid="shell-menu"]');
  await page.close();

  const phone = await browser.page(`${app.url}/agents`, { width: 390, height: 844 }, { dpr: 3, firstRun: true });
  await phone.until(() => !!document.querySelector('[data-testid="shell-explorer-toggle"]'), "toggle", 15000);
  await open(phone, "explorer-panel", "shell-explorer-toggle");
  await report(phone, "explorer sheet 390", '[data-testid="explorer-panel"]');
  writeFileSync(new URL("explorer-390.png", SHOTS), await phone.screenshot());
  await theme(phone, "light"); await delay(300);
  writeFileSync(new URL("explorer-390-light.png", SHOTS), await phone.screenshot());
  await phone.close();
} catch (error) {
  failures += 1;
  console.log(`FAIL ${error.stack}`);
} finally {
  await browser.close();
  await app.close?.();
}
assert.equal(failures, 0, "contrast failures");
console.log("shell-contrast ok");
