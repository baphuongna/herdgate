// Machines screen audit in both themes, by number: every text node 11px or larger and AA contrast (4.5, large text 3).
// Covers all sections at once: list, health, fleet board (hc rows incl. unreachable), Herdr SSH machines, and the
// detail page.   FIREFOX_BIN=... node test/ui/s6-contrast-firefox.mjs
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { FIREFOX, M, delay, fakeHcApp, id, machine, theme, waitFor } from "./machines-harness.mjs";

const row = (machineId, label, status, error = null) => ({ id: machineId, label, target: `${label}.lan`, session: "default", enabled: true, selected: false, status, error });
const app = await fakeHcApp({
  machines: [machine("rohan"), machine("tol", { state: "unreachable", why: "connection refused" })],
  herdr: { machines: [row("a".repeat(24), "laptop", "reachable"), row("b".repeat(24), "old-pc", "unreachable", "no route to host")], fail: false },
});
const browser = await firefox();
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
try {
  const page = await browser.page(`${app.origin}/machines`, FIREFOX, { firstRun: true });
  await waitFor(page, id(M.herdrRow));
  await waitFor(page, `${id(M.fleetRow)}[data-name=rohan]`);
  await waitFor(page, id(M.health));
  await page.eval((s) => document.querySelector(s)?.click(), id(M.healthDetailsToggle));
  await waitFor(page, id(M.healthRows));
  await delay(800);
  for (const mode of ["dark", "light"]) {
    await theme(page, mode); await delay(250);
    const result = await audit(page, id(M.screen));
    console.log(`list ${mode}: ${result.checked} text nodes, lowest ratio ${result.min}, ${result.failures.length} failures`);
    assert.deepEqual(result.failures, [], `list ${mode}`);
  }
  await page.eval((s) => document.querySelector(`${s} a`).click(), id(M.rowName));
  await waitFor(page, id(M.detail));
  await delay(600);
  for (const mode of ["dark", "light"]) {
    await theme(page, mode); await delay(250);
    const result = await audit(page, id(M.detail));
    console.log(`detail ${mode}: ${result.checked} text nodes, lowest ratio ${result.min}, ${result.failures.length} failures`);
    assert.deepEqual(result.failures, [], `detail ${mode}`);
  }
  console.log("s6-contrast ok");
} finally {
  await browser.close();
  await app.close();
}
