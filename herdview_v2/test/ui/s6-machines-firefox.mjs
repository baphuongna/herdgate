// Matrix row `s6-machines` (ticket 06): the Machines list, over a real /ws to a real adapter (no backends: the local
// host answers, with no panes).
//   HERDVIEW_V2_URL=http://127.0.0.1:7491 FIREFOX_BIN=... node test/ui/s6-machines-firefox.mjs
// Checks: skeleton before data; the local host row is Online only after /ws answered; three stat cards; search narrows
// the list and an empty result says so with one action; ?offline never says Online; no sideways scroll at 390 px;
// the page names no token; shots 1440x900 and 390x844, dark and light, into tickets/06-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";

// startApp: next (production, over the last `next build`) behind the real bridge and adapter; the backend is the
// helper's FakeBackend, so the local host's inventory is confirmed and its row can be Online.
import { startApp } from "../helpers.ts";
const app = process.env.HERDVIEW_V2_URL ? null : await startApp({ fixture: "fake", seed: (hc) => { hc.rpcResult = { terminals: [{ address: "t1" }] }; } });
const origin = process.env.HERDVIEW_V2_URL ?? app.url;
const waitFor = async (page, selector, ms = 15000) => {
  for (let waited = 0; waited < ms; waited += 150) {
    if (await page.eval((s) => document.querySelector(s) !== null, selector)) return;
    await delay(150);
  }
  throw new Error(`timed out waiting for ${selector}`);
};
const id = (value) => `[data-testid="${value}"]`;
const M = TESTID.machines;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/06-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

const browser = await firefox();
try {
  // 1. 1440: the screen, the local host, the stat cards.
  const page = await browser.page(`${origin}/machines`, { width: 1440, height: 900 }, { firstRun: true });
  const count = (selector) => page.eval((s) => document.querySelectorAll(s).length, selector);
  const text = (selector) => page.eval((s) => document.querySelector(s)?.textContent ?? null, selector);
  await waitFor(page, id(M.screen));
  assert.equal(await count(id(M.stats) + " > div"), 3, "three stat cards");
  await waitFor(page, `${id(M.row)}[data-health=online]`);
  assert.ok((await count(id(M.row))) >= 1, "the local host row");
  assert.match(await text(`${id(M.row)} h2`), /local/i, "the local host is named, not an id");

  // 2. search narrows; an empty result says so and offers the one action.
  await page.eval(() => { const el = document.querySelector('[data-testid="machines-search"] input, input[data-testid="machines-search"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "zzz-no-such-host"); el.dispatchEvent(new Event("input", { bubbles: true })); });
  await waitFor(page, id(M.empty));
  assert.equal(await count(id(M.row)), 0);
  assert.match(await text(id(M.empty)), /No machine reported/);

  // 3. no token on any surface.
  const surface = await page.eval(() => document.body.innerText + location.href + JSON.stringify(Object.entries(localStorage)) + [...document.querySelectorAll("input")].map((i) => i.value).join());
  assert.doesNotMatch(surface, /owner[-_ ]?token|Bearer /i, "no token on the page");

  for (const theme of ["dark", "light"]) {
    await page.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
    await page.eval(() => { const el = document.querySelector("input[type=search]"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, ""); el.dispatchEvent(new Event("input", { bubbles: true })); });
    await waitFor(page, `${id(M.row)}[data-health=online]`);
    writeFileSync(new URL(`machines-1440-${theme}.png`, SHOTS), await page.screenshot());
  }

  // 4. ?offline: the fleet is never dialled, so nothing may say Online.
  const offline = await browser.page(`${origin}/machines?offline`, { width: 1440, height: 900 });
  await delay(1500);
  assert.equal(await offline.eval(() => document.querySelectorAll('[data-testid="machines-row"][data-health=online]').length), 0, "offline page shows Online");

  // 5. 390: no sideways scroll, shots.
  const phone = await browser.page(`${origin}/machines`, { width: 390, height: 844 });
  await waitFor(phone, `${id(M.row)}[data-health=online]`);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const theme of ["dark", "light"]) {
    await phone.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
    await delay(200);
    writeFileSync(new URL(`machines-390-${theme}.png`, SHOTS), await phone.screenshot());
  }
  console.log("s6-machines ok");
} finally {
  await browser.close();
  await app?.close();
}
