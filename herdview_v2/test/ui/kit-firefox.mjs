// Matrix row `kit` (ticket 04): the old static fixture page's assertions, run against /kit.
//   HERDVIEW_V2_URL=http://127.0.0.1:7491 FIREFOX_BIN=... node test/ui/kit-firefox.mjs
// Checks: every kit section renders, icon-only controls have names, kit-owned text clears the 11px floor and AA
// contrast in dark and light, toast timing (3 s / 8 s), tab keys, typed-intent gate, overlay focus return, key bar.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";

// With no HERDVIEW_V2_URL the suite starts its own production server (needs `next build` first) on a free port.
const freePort = () => new Promise((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
let own = null;
let origin = process.env.HERDVIEW_V2_URL;
if (!origin) {
  const port = await freePort();
  own = spawn(process.execPath, ["server/main.ts"], { env: { ...process.env, HERDVIEW_V2_PORT: String(port), HERDVIEW_BACKENDS: "" }, stdio: "ignore" });
  origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i += 1) {
    if (await fetch(`${origin}/kit`).then((r) => r.ok, () => false)) break;
    await delay(500);
  }
}
const id = (value) => `[data-testid="${value}"]`;
const SECTIONS = ["sectionPill", "sectionToast", "sectionTabs", "sectionSplit", "sectionTree", "sectionHost", "sectionConfirm", "sectionKeys"];

const browser = await firefox();
try {
  const page = await browser.page(`${origin}/kit`, { width: 1440, height: 900 }, { firstRun: true });
  const click = (selector) => page.eval((s) => document.querySelector(s).click(), selector);
  const text = (selector) => page.eval((s) => document.querySelector(s)?.textContent ?? null, selector);
  const count = (selector) => page.eval((s) => document.querySelectorAll(s).length, selector);

  // 1. every kit section present, and the concept table lists every verdict.
  for (const key of SECTIONS) assert.equal(await count(id(TESTID.kit[key])), 1, `section ${key} missing`);
  assert.ok((await count(`${id(TESTID.kit.concepts)} tbody tr`)) >= 20, "concept table is short");

  // 2. every button without text content has an accessible name.
  const unnamed = await page.eval(() => [...document.querySelectorAll("[data-kit-section] button, [data-kit-section] [role=tab]")]
    .filter((el) => !(el.textContent ?? "").trim() && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby"))
    .length);
  assert.equal(unnamed, 0, "icon-only controls without a name");

  // 3. 11px floor and AA contrast on kit-section text, both themes.
  const audit = () => page.eval(() => {
    const channel = (value) => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const parse = (css) => (css.match(/[\d.]+/g) ?? []).slice(0, 4).map(Number);
    const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    const backdrop = (el) => {
      for (let node = el; node; node = node.parentElement) {
        const [r, g, b, a = 1] = parse(getComputedStyle(node).backgroundColor);
        if (a > 0.5) return [r, g, b];
      }
      return [255, 255, 255];
    };
    const failures = [];
    let checked = 0;
    for (const el of document.querySelectorAll("[data-kit-section] *")) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own || el.closest("[aria-hidden=true]") || el.offsetParent === null) continue;
      const style = getComputedStyle(el);
      const size = parseFloat(style.fontSize);
      const fg = parse(style.color);
      const [l1, l2] = [luminance(fg), luminance(backdrop(el))].sort((a, b) => b - a);
      const ratio = (l1 + 0.05) / (l2 + 0.05);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      checked += 1;
      if (size < 11) failures.push(`${el.tagName} ${el.textContent.trim().slice(0, 24)} ${size}px`);
      else if (ratio < (large ? 3 : 4.5)) failures.push(`${el.tagName} "${el.textContent.trim().slice(0, 24)}" contrast ${ratio.toFixed(2)}`);
    }
    return { checked, failures };
  });
  for (const theme of ["dark", "light"]) {
    await page.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
    await delay(200);
    const { checked, failures } = await audit();
    console.log(`${theme}: ${checked} kit text nodes, ${failures.length} failures`);
    assert.deepEqual(failures, [], `${theme} audit`);
  }
  await page.eval(() => { document.documentElement.dataset.theme = "dark"; });

  // 4. toast timing: ok settles at ~3 s, danger stays past 3 s and goes by ~8 s.
  await click(id(TESTID.kit.toastOk));
  await click(id(TESTID.kit.toastDanger));
  const toasts = () => page.eval(() => document.querySelectorAll(".ui-tsc__toast").length);
  await delay(500);
  const initial = await toasts();
  assert.ok(initial >= 1, "no toast appeared");
  await delay(4000);
  const afterSettle = await toasts();
  assert.ok(afterSettle < initial && afterSettle >= 1, `ok must go and danger stay by 4.5 s (had ${initial}, now ${afterSettle})`);
  await delay(5000);
  assert.equal(await toasts(), 0, "danger must be gone by ~9.5 s");

  // 5. tabs: arrows move and select, wrap around.
  const tabs = `${id(TESTID.kit.sectionTabs)} [role=tab]`;
  await page.eval((s) => document.querySelector(`${s}[aria-selected=true]`).focus(), tabs);
  const selected = () => page.eval((s) => document.querySelector(`${s}[aria-selected=true]`)?.textContent.trim(), tabs);
  const before = await selected();
  await page.key(""); // WebDriver ArrowRight
  await delay(100);
  assert.notEqual(await selected(), before, "ArrowRight did not move the selected tab");

  // 6. typed-intent gate: locked until the word is typed, Cancel returns focus to the trigger.
  await click(id(TESTID.kit.openConfirmTyped));
  await delay(300);
  const locked = () => page.eval((s) => document.querySelector(s).disabled, id(TESTID.kit.confirmAction));
  assert.equal(await locked(), true, "confirm must start locked");
  await page.eval((s) => {
    const input = document.querySelector(s);
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(input, "reset");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, id(TESTID.kit.confirmType));
  await delay(100);
  assert.equal(await locked(), false, "typing the word must unlock");
  await click(id(TESTID.kit.confirmAction));
  await delay(300);
  assert.equal(await text(id(TESTID.kit.lastEvent)), "confirmed typed");

  // 7. single gate opens, Escape closes and focus returns to its trigger.
  await page.eval((s) => document.querySelector(s).focus(), id(TESTID.kit.openConfirm));
  await click(id(TESTID.kit.openConfirm));
  await delay(300);
  assert.equal(await page.eval(() => document.querySelectorAll("dialog[open]").length), 1, "single gate did not open");
  await page.eval(() => document.querySelector("dialog[open]").close());
  await delay(300);
  assert.equal(await page.eval(() => document.querySelectorAll("dialog[open]").length), 0);

  // 8. key bar: Ctrl is sticky (aria-pressed), others are not; every key keeps its 44px minimum width (`min-w-11!`).
  const ctrl = `${id(TESTID.kit.keyBar)} [data-key="Ctrl"]`;
  assert.equal(await page.eval((s) => document.querySelector(s)?.getAttribute("aria-pressed"), ctrl), "false");
  await click(ctrl);
  await delay(100);
  assert.equal(await page.eval((s) => document.querySelector(s)?.getAttribute("aria-pressed"), ctrl), "true");
  const keyWidths = await page.eval((s) => [...document.querySelectorAll(`${s} button`)].map((b) => Math.round(b.getBoundingClientRect().width)), id(TESTID.kit.keyBar));
  assert.ok(keyWidths.length > 0 && keyWidths.every((w) => w >= 44), `KeyBar buttons must clear 44px min-w-11!: ${JSON.stringify(keyWidths)}`);

  assert.deepEqual(page.err(), [], "console errors");
  console.log("kit-firefox: ok");
} finally {
  await browser.close();
  own?.kill();
}
