// Probe (not a suite): what Settings search and the composed Advanced fold look like, for ticket 09's shot list.
//   node test/ui/_probe-settings-search.mjs
// Four states per frame — the results list, a highlighted row, the Advanced fold closed and open — at 1440×900 and
// 390×844, dark and light, under /tmp/hv-learn-09/shots/. It also prints what it measured per shot (result count, the
// lit row's id, the fold's aria-expanded) so a shot can be read without opening the file.
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

const OUT = "/tmp/hv-learn-09/shots/";
mkdirSync(OUT, { recursive: true });
const S = TESTID.settings;
const id = (value) => `[data-testid="${value}"]`;

const fill = (page, selector, value) => page.eval((sel, val) => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`no ${sel}`);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, val);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, selector, value);

const app = await startApp({ fixture: "fake" });
const browser = await firefox();
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    for (const theme of ["dark", "light"]) {
      const page = await browser.page(`${app.url}/settings`, { width, height });
      await page.until((sel) => !!document.querySelector(sel), "settings page", 20000, id(S.screen));
      // The theme is read on the first frame by lang-boot, so it has to be stored before the load that draws the shot.
      await page.eval((value) => { localStorage.setItem("herdview.pref.s8.theme", JSON.stringify(value)); }, theme);
      const name = (what) => `${OUT}${what}-${width}-${theme}.png`;
      const shoot = async (what) => { writeFileSync(name(what), await page.screenshot()); };

      await page.navigate(`${app.url}/settings`);
      await page.until((sel) => !!document.querySelector(sel), "settings page", 15000, id(S.screen));
      await delay(500);
      const painted = await page.eval(() => document.documentElement.getAttribute("data-theme"));

      // 1. the results list: a query names rows, with the section chip and the value on the right
      await fill(page, id(S.search), "font");
      await page.until((sel) => document.querySelectorAll(sel).length > 0, "results", 5000, id(S.result));
      await delay(500);
      const results = await page.eval((sel) => {
        const rows = [...document.querySelectorAll(sel)];
        return {
          ids: rows.map((el) => el.dataset.settingId),
          texts: rows.slice(0, 3).map((el) => el.innerText.replace(/\n/g, " | ")),
          badges: rows.filter((el) => el.querySelector('[data-slot="badge"], span')).length,
          width: Math.round(rows[0]?.getBoundingClientRect().width ?? 0),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      }, id(S.result));
      await shoot("results");
      console.log(`${width} ${theme} (data-theme ${painted}) results: ${results.ids.length} rows, first ${results.ids[0]}, sections on the page ${await page.eval((sel) => document.querySelectorAll(sel).length, id(S.section))}, card width ${results.width}, overflow ${results.overflow}, texts ${JSON.stringify(results.texts)}`);

      // 2. a picked row, in the middle of its scroller, lit for 2 s with the focus in its control
      await page.click(id(S.result));
      await delay(400);
      const lit = await page.eval((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const box = el.getBoundingClientRect();
        const control = el.querySelector('input, select, textarea, button, [role="radio"], a[href]');
        return { setting: el.dataset.settingId, top: Math.round(box.top), focused: document.activeElement === control, ring: [...el.classList].filter((c) => c.startsWith("ring")) };
      }, id(S.highlight));
      await shoot("highlighted");
      console.log(`${width} ${theme} highlighted: ${JSON.stringify(lit)}`);

      // 3. the Advanced fold at the end of Data, closed
      await page.navigate(`${app.url}/settings`);
      await page.until((sel) => !!document.querySelector(sel), "settings page", 15000, id(S.screen));
      await page.eval(() => document.querySelector('[data-section-body="data"]')?.scrollIntoView({ block: "start", behavior: "instant" }));
      await delay(500);
      const fold = await page.eval((sel, rowId, info) => {
        const button = document.querySelector(`${sel} button[aria-expanded]`);
        const row = button?.closest(`[data-testid="${rowId}"]`);
        const icon = document.querySelector(`${sel} header button[aria-label]`);
        return {
          expanded: button?.getAttribute("aria-expanded"),
          rowsOnPage: document.querySelectorAll(`${sel} [data-testid="${rowId}"]`).length,
          foldLeft: Math.round(row?.getBoundingClientRect().left ?? 0),
          info: icon ? { label: (icon.getAttribute("aria-label") ?? "").slice(0, 40), box: Math.round(icon.getBoundingClientRect().width), described: !!icon.getAttribute("aria-describedby") } : null,
          chevron: button ? [...button.querySelectorAll("span")].flatMap((span) => [...span.classList]).filter((c) => c.startsWith("rotate") || c === "transition-transform") : [],
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      }, '[data-section-body="data"]', S.row, "info");
      await shoot("advanced-closed");
      console.log(`${width} ${theme} advanced closed: ${JSON.stringify(fold)}`);

      // 4. the same fold open: the rare rows (cache clear, Reset all) beneath it
      await page.click('[data-section-body="data"] button[aria-expanded]');
      await delay(500);
      const open = await page.eval((sel, resetId) => {
        const button = document.querySelector(`${sel} button[aria-expanded]`);
        const reset = document.querySelector(`${sel} [data-testid="${resetId}"]`);
        const lit = document.querySelector(`${sel} button[aria-expanded]`);
        return {
          expanded: button?.getAttribute("aria-expanded"),
          reset: !!reset && !!reset.getClientRects().length,
          resetText: reset?.innerText ?? null,
          contentLeft: Math.round(reset?.closest("div[class]")?.getBoundingClientRect().left ?? 0),
          chevron: lit ? [...lit.querySelectorAll("span")].flatMap((span) => [...span.classList]).filter((c) => c.startsWith("rotate") || c === "transition-transform") : [],
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      }, '[data-section-body="data"]', S.dataReset);
      await shoot("advanced-open");
      console.log(`${width} ${theme} advanced open: ${JSON.stringify(open)}`);
    }
  }
} finally {
  await browser.close();
  await app.close();
}
