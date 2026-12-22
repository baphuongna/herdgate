// Ticket 01 / 09 contrast audit: the Sketch-A shell frame, ⌘K palette, New dialog, user menu, and
// phone sidebar drawer in dark and light: every visible text node >= 11 px and primary/ink AA contrast >= 4.5.
//   FIREFOX_BIN=/usr/bin/firefox node test/ui/shell-contrast-firefox.mjs
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, PRESETS, settle } from "./firefox.mjs";
import { startApp } from "../helpers.ts";

const app = await startApp({ fixture: "fake", seed: (hc) => { hc.rpcResult = { terminals: [{ address: "t1" }] }; } });
const theme = (page, value) => page.eval((v) => { document.documentElement.dataset.theme = v; }, value);

const audit = (page, root) => page.eval((rootSel) => {
  const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const parse = (css) => {
    const m = css.match(/[\d.]+/g);
    if (!m) return [0, 0, 0, 1];
    return [Number(m[0]), Number(m[1]), Number(m[2]), m[3] !== undefined ? Number(m[3]) : 1];
  };
  const blend = ([fr, fg, fb, fa], [br, bg, bb]) => [
    fr * fa + br * (1 - fa),
    fg * fa + bg * (1 - fa),
    fb * fa + bb * (1 - fa),
  ];
  const lum = ([r, g, b]) => 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  const backdrop = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 0.99) break;
    }
    let rgb = document.documentElement.dataset.theme === "light" ? [247, 247, 248] : [17, 17, 19];
    for (let i = layers.length - 1; i >= 0; i--) rgb = blend(layers[i], rgb);
    return rgb;
  };
  const failures = [];
  let checked = 0, min = Infinity;
  for (const el of document.querySelectorAll(`${rootSel} *`)) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || el.closest("[aria-hidden=true]") || el.closest(".xterm") || el.closest("[inert]") || el.offsetParent === null) continue;
    const st = getComputedStyle(el);
    const size = parseFloat(st.fontSize);
    const bg = backdrop(el);
    const rawFg = parse(st.color);
    const fg = blend(rawFg, bg);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    const large = size >= 24 || (size >= 18.66 && Number(st.fontWeight) >= 700);
    checked += 1;
    if (size < 10.9) failures.push(`${el.tagName} "${el.textContent.trim().slice(0, 24)}" ${size}px`);
    else if (rawFg[3] >= 0.7) {
      min = Math.min(min, ratio);
      if (ratio < (large ? 3 : 4.5)) failures.push(`${el.tagName} "${el.textContent.trim().slice(0, 24)}" contrast ${ratio.toFixed(2)}`);
    }
  }
  return { checked, min: min === Infinity ? 21 : Number(min.toFixed(2)), failures };
}, root);

const browser = await firefox();
let failures = 0;
const report = async (page, label, root) => {
  for (const mode of ["dark", "light"]) {
    await theme(page, mode); await delay(250);
    await settle(page); // colors still moving read 4.18 on a "Machines" span (herdview-verify-flakes 01, 22/12)
    const result = await audit(page, root);
    console.log(`${label} ${mode}: ${result.checked} text nodes, lowest ink ratio ${result.min}, ${result.failures.length} failures`);
    if (result.failures.length) { failures += 1; console.log(`     ${result.failures.slice(0, 4).join(" | ")}`); }
  }
};
const open = async (page, testid, trigger) => {
  await page.eval((t) => document.querySelector(`[data-testid="${t}"]`).click(), trigger);
  await page.until((t) => !!document.querySelector(`[data-testid="${t}"]`), `${testid} open`, 6000, testid);
  await delay(400);
};
try {
  const page = await browser.page(`${app.url}/`, PRESETS.desktop.viewport, { firstRun: true });
  await page.until(() => !!document.querySelector('[data-testid="shell-sidebar"]'), "sidebar", 15000);
  await delay(500);
  await report(page, "frame 1440", '[data-testid="shell-frame"]');
  await open(page, "shell-palette", "shell-palette-open");
  await report(page, "palette", '[data-testid="shell-palette"]');
  await page.key("\uE00C"); await delay(300);
  await open(page, "shell-new", "shell-new-open");
  await report(page, "new dialog", '[data-testid="shell-new"]');
  await page.key("\uE00C"); await delay(300);
  await page.close();

  const phone = await browser.page(`${app.url}/`, { width: 390, height: 844 }, { dpr: 3, firstRun: true });
  await phone.until(() => !!document.querySelector('[data-testid="shell-sidebar-toggle"]'), "drawer toggle", 15000);
  await report(phone, "phone 390", '[data-testid="shell-frame"]');
  await phone.eval(() => document.querySelector('[data-testid="shell-sidebar-toggle"]').click());
  await phone.until(() => document.querySelector(".ui-as-app")?.hasAttribute("data-drawer"), "drawer open", 5000);
  await delay(300);
  await report(phone, "phone drawer 390", ".ui-as-side");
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
