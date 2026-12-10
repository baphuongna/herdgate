// Matrix row `catalog` (ticket 10): the Catalog over the real bridge. 269 items by section, search, a live preview, the
// item's source through the containment-checked vendor route, its docs, a companion library, 390 px layout, shots.
//   FIREFOX_BIN=... node test/ui/catalog-firefox.mjs        (HERDVIEW_V2_URL=http://127.0.0.1:7483 reuses a running build)
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { FIREFOX, PHONE, delay, fakeHcApp, id, setValue, shot as takeShot, theme, waitFor } from "./machines-harness.mjs";
import { TESTID } from "../../scripts/testids.ts";

const C = TESTID.catalog;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/10-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const SECTION_COUNTS = { all: 269, components: 163, screens: 51, illustrations: 31, blocks: 16, motion: 8 };

const app = await fakeHcApp();
const browser = await firefox();
const shot = (page, name) => takeShot(page, `../10-shots/${name}`);
const open = (page, key, view) => page.eval(([k, v]) => {
  document.querySelector(`[data-item="${k}"]`)?.click();
  if (v) document.querySelector(`[data-tab="${v}"]`)?.click();
}, [key, view]);
const attr = (page, selector, name) => page.eval(([s, n]) => document.querySelector(s)?.getAttribute(n) ?? null, [selector, name]);

try {
  const page = await browser.page(`${app.origin}/catalog`, FIREFOX, { firstRun: true });
  await waitFor(page, id(C.row));

  // 1. All 269 items, split into the five sections the catalog declares.
  const counts = await page.eval((s) => Object.fromEntries([...document.querySelectorAll(`${s} [data-section]`)].map((b) => [b.dataset.section, Number(b.textContent.match(/(\d+)\s*$/)?.[1])])), id(C.section));
  assert.deepEqual(counts, SECTION_COUNTS, "section counts");
  assert.match(await page.eval((s) => document.querySelector(s).textContent, id(C.count)), /269/);

  // 2. Search narrows the list; nonsense says so.
  await setValue(page, `${id(C.search)} input, input${id(C.search)}`, "badge");
  await delay(300);
  assert.ok((await page.eval((s) => document.querySelectorAll(s).length, id(C.row))) < 20, "search narrowed");
  await shot(page, "catalog-index-1440-dark");
  await setValue(page, `${id(C.search)} input, input${id(C.search)}`, "zzz-no-such-item");
  await waitFor(page, id(C.empty));
  await setValue(page, `${id(C.search)} input, input${id(C.search)}`, "");
  await waitFor(page, id(C.row));

  // 3. A component: live preview, its source over the vendor route, its docs.
  await open(page, "components/badge");
  await waitFor(page, `${id(C.preview)}[data-preview="ok"]`);
  assert.equal(await attr(page, id(C.importPath), "data-testid"), C.importPath);
  assert.match(await page.eval((s) => document.querySelector(s).textContent, id(C.importPath)), /@tavrix\/components\/badge/);
  await shot(page, "catalog-preview-1440-dark");
  await open(page, "components/badge", "source");
  await waitFor(page, `${id(C.source)}[data-state="ready"]`);
  assert.match(await page.eval((s) => document.querySelector(s).textContent, id(C.source)), /export/);
  await shot(page, "catalog-source-1440-dark");
  await open(page, "components/badge", "docs");
  await waitFor(page, `${id(C.docs)}[data-state="ready"]`);

  // 4. A previously blocked screen renders.
  await setValue(page, `${id(C.search)} input, input${id(C.search)}`, "");
  await page.eval(() => document.querySelector('[data-section="screens"]').click());
  await waitFor(page, id(C.row));
  const firstScreen = await attr(page, id(C.row), "data-item");
  await open(page, firstScreen, "preview");
  await waitFor(page, `${id(C.preview)}[data-preview="ok"]`);

  // 5. A companion library browses and shows source (no live preview).
  await page.eval(() => [...document.querySelectorAll(`[data-testid="catalog-library"] button`)].find((b) => /Aceternity/i.test(b.textContent))?.click());
  await waitFor(page, id(C.row));
  await page.eval(() => document.querySelector('[data-testid="catalog-row"]').click());
  await waitFor(page, `${id(C.source)}[data-state="ready"]`);

  // 6. The vendor route refuses a path that leaves the vendor image.
  const escaped = await page.eval(async () => (await fetch("/herdview/vendor/%2e%2e/%2e%2e/package.json")).status);
  assert.ok([400, 403, 404].includes(escaped), `traversal answered ${escaped}`);

  await theme(page, "light");
  await delay(200);
  await shot(page, "catalog-source-1440-light");
  const phone = await browser.page(`${app.origin}/catalog?item=components/badge&view=preview`, PHONE);
  await waitFor(phone, `${id(C.preview)}[data-preview="ok"]`);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) { await theme(phone, mode); await delay(150); await shot(phone, `catalog-preview-390-${mode}`); }
  await phone.eval(() => document.querySelector('[data-tab="source"]').click());
  await waitFor(phone, `${id(C.source)}[data-state="ready"]`);
  await shot(phone, "catalog-source-390-light");
  await theme(phone, "dark");
  await shot(phone, "catalog-source-390-dark");
  await phone.eval(() => { history.replaceState(null, "", "/catalog"); location.reload(); });
  await waitFor(phone, id(C.row));
  await shot(phone, "catalog-index-390-dark");
  assert.deepEqual(page.err().filter((e) => !/favicon/.test(e)), [], "no page errors");
  console.log("catalog ok");
} finally {
  await browser.close();
  await app.close();
}
