// Matrix row `fleet-health` (ticket 06, job 9): host health by source, read once on mount and on Check again, never
// polled, never claimed current while the host is away. RUN ALONE (load-sensitive).
//   FIREFOX_BIN=... node test/ui/fleet-health-firefox.mjs
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { FIREFOX, M, PHONE, click, count, delay, fakeHcApp, id, shot, text, theme, waitFor } from "./machines-harness.mjs";

const app = await fakeHcApp();
const browser = await firefox();
const state = (page) => page.eval((s) => document.querySelector(s)?.dataset.state ?? null, id(M.health));
try {
  const page = await browser.page(`${app.origin}/machines`, FIREFOX, { firstRun: true });
  await waitFor(page, id(M.health));

  // 1. Details start collapsed behind a disclosure; opening reveals each layer and the full table.
  assert.equal(await count(page, id(M.healthRows)), 0, "health detail collapsed by default");
  await click(page, id(M.healthDetailsToggle));
  await waitFor(page, `${id(M.healthLayers)} [data-layer=adapter]`);
  const layers = await page.eval((s) => [...document.querySelectorAll(`${s} [data-layer]`)].map((el) => `${el.dataset.layer}:${el.dataset.state}`), id(M.healthLayers));
  assert.ok(layers.some((l) => l.startsWith("adapter:")), `adapter layer: ${layers}`);
  assert.ok(layers.some((l) => l.startsWith("backend:")), `backend layer: ${layers}`);
  assert.ok(["current", "partial", "noSource", "checking"].includes(await state(page)), "a named state, never blank");

  // 2. One read on mount, none on a timer: let it sit; the table does not change under the user.
  await delay(1200);
  const before = await text(page, id(M.healthRows));
  await delay(2500);
  assert.equal(await text(page, id(M.healthRows)), before, "nothing is polled");

  // 3. Check again names its host, is disabled while reading, and leaves a named state; no failed read.
  const label = await page.eval((s) => document.querySelector(s).getAttribute("aria-label"), id(M.healthCheck));
  assert.match(label, /Check again: .+/, "the button names its host");
  await click(page, id(M.healthCheck));
  await delay(1000);
  assert.ok(["current", "partial", "noSource", "checking"].includes(await state(page)));
  assert.equal(await count(page, id(M.healthError)), 0, "no failed read");
  assert.equal(await page.eval((s) => document.querySelector(s).tagName, id(M.healthRows)), "TABLE");
  for (const mode of ["dark", "light"]) { await theme(page, mode); await delay(150); await shot(page, `machines-health-1440-${mode}`); }

  // 4. A host that is away is not "current": `?offline` boots from the cache with no session.
  const away = await browser.page(`${app.origin}/machines?offline`, FIREFOX);
  await waitFor(away, id(M.health));
  await delay(1000);
  assert.notEqual(await state(away), "current", "an offline page never claims current health");

  // 5. 390px: no sideways scroll of the page (the table scrolls inside its own box).
  const phone = await browser.page(`${app.origin}/machines`, PHONE);
  await waitFor(phone, id(M.health));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) { await theme(phone, mode); await delay(150); await shot(phone, `machines-health-390-${mode}`); }
  assert.deepEqual(page.err().filter((e) => !/favicon/.test(e)), [], "no page errors");
  console.log("fleet-health ok");
} finally {
  await browser.close();
  await app.close();
}
