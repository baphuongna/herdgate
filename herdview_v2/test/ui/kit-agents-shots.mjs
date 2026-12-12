// kit-first ticket 02 pilot: shots of /agents on the kit's agent-inbox-board, 1440 and 390, dark and light.
//   node test/ui/kit-agents-shots.mjs <out-dir>
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { agentsApp, DESKTOP, PHONE, theme, waitFor } from "./agents-harness.mjs";

const out = process.argv[2];
const stack = await agentsApp();
const browser = await firefox();
try {
  const page = await browser.page(`${stack.url}/agents`, DESKTOP, { firstRun: true });
  await waitFor(page, '[data-kit="agent-inbox-board"] .ui-aib-card');
  await delay(1500);
  const report = await page.eval(() => ({
    cards: document.querySelectorAll(".ui-aib-card").length,
    lanes: [...document.querySelectorAll(".ui-aib-col")].map((col) => `${col.getAttribute("aria-label")}:${col.querySelectorAll(".ui-aib-card").length}`),
    nav: [...document.querySelectorAll(".ui-as-app nav a, .ui-as-app nav button")].map((el) => el.textContent.trim()).filter(Boolean).slice(0, 12),
    sideways: document.documentElement.scrollWidth > window.innerWidth,
    errors: window.__errors ?? null,
  }));
  console.log(JSON.stringify(report));
  const phone = await browser.page(`${stack.url}/agents`, PHONE, { firstRun: true });
  await waitFor(phone, '[data-kit="agent-inbox-board"] .ui-aib-card');
  await delay(1500);
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await theme(phone, mode);
    await delay(400);
    writeFileSync(join(out, `agents-1440-${mode}.png`), await page.screenshot());
    writeFileSync(join(out, `agents-390-${mode}.png`), await phone.screenshot());
  }
  await phone.eval(() => document.querySelector(".ui-aib-card button, .ui-aib-card__main")?.click());
  await delay(800);
  writeFileSync(join(out, "agents-390-light-open.png"), await phone.screenshot());
  console.log("phone sideways:", JSON.stringify(await phone.eval(() => {
    const w = window.innerWidth;
    const wide = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > w + 1 && getComputedStyle(el).visibility !== "hidden");
    window.scrollTo(400, 0);
    const scrolled = window.scrollX;
    window.scrollTo(0, 0);
    const hidden = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > w + 1).slice(0, 3).map((el) => `${el.tagName}.${String(el.className).slice(0, 50)} vis=${getComputedStyle(el).visibility}`);
    return { by: document.documentElement.scrollWidth - w, scrolled, hidden, first: wide.slice(0, 4).map((el) => `${el.tagName}.${String(el.className).slice(0, 60)} r=${Math.round(el.getBoundingClientRect().right)}`) };
  })));
} finally {
  await browser.close();
  await stack.close();
}
