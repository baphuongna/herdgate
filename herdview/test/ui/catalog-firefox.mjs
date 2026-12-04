// Run against a unique production outDir served by `vite preview` on loopback:
// node test/ui/catalog-firefox.mjs http://127.0.0.1:PORT
// No live backend is used.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const [base, driver] = process.argv.slice(2);
if (!base) throw new Error("Pass the local preview URL.");
const { firefox } = await import(driver ? pathToFileURL(driver).href : "./firefox.mjs");
const browser = await firefox();
const url = new URL("/?offline", base).href;
const list = 'ul[aria-label="Catalog items"]';
const catalog = 'section[aria-label="Catalog"]';
const choose = (p, caption, value) => p.eval((caption, value) => {
  const el = [...document.querySelectorAll('section[aria-label="Catalog"] label')]
    .find((label) => label.firstChild.textContent.trim() === caption)?.querySelector("select");
  if (!el) throw new Error(`No ${caption} select`);
  el.value = value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
}, caption, value);
const status = (p, text) => p.until((sel, text) => [...document.querySelectorAll(`${sel} [role=status]`)]
  .some((el) => el.textContent.includes(text)), text, 5000, catalog, text);
const search = (p, value) => p.eval((value) => {
  const input = document.querySelector('section[aria-label="Catalog"] input[type=search]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, value);
const pick = async (p, id) => {
  const found = await p.eval((list, id) => {
    const row = [...document.querySelectorAll(`${list} button`)].find((btn) => btn.querySelector("code")?.textContent === id);
    row?.click();
    return !!row;
  }, list, id);
  assert.ok(found, `missing ${id}`);
};
const state = (p, kind) => p.until((kind) => !!document.querySelector(`[data-hv-preview=${kind}]`), kind, 6000, kind);
const stats = (p) => p.eval((list) => {
  const ul = document.querySelector(list);
  return { lists: document.querySelectorAll(list).length, rows: ul.children.length, descendants: ul.querySelectorAll("*").length };
}, list);

try {
  const desktop = await browser.page(url);
  await desktop.until(() => !!document.querySelector("main"), "offline workbench");
  assert.equal(await desktop.eval(() => performance.getEntriesByType("resource").some((r) => /\/(?:CatalogView-|catalog-)/.test(r.name))), false);
  await desktop.textClick("Catalog", '[role="tab"], [role="radio"]');
  await status(desktop, "268 of 268 items");
  console.log("Firefox", browser.ver, "Confluence", await stats(desktop));
  assert.deepEqual(await desktop.eval(() => [...document.querySelectorAll('section[aria-label="Catalog"] select option')]
    .filter((o) => ["illustrations", "motion"].includes(o.value)).map((o) => o.textContent)), ["Illustrations (31)", "Motion (8)"]);
  await choose(desktop, "Section", "motion");
  await status(desktop, "8 of 268 items");
  await choose(desktop, "Section", "all");
  assert.ok(await desktop.eval((list) => {
    const [first, second] = document.querySelectorAll(`${list} button`);
    first.focus();
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    return document.activeElement === second && !first.closest(list).hasAttribute("aria-activedescendant");
  }, list));
  const all = new Set();
  for (let page = 1; page <= 9; page++) {
    await status(desktop, `Page ${page} of 9`);
    const keys = await desktop.eval((sel) => [...document.querySelectorAll(`${sel} button`)].map((el) => el.innerText), list);
    keys.forEach((key) => all.add(key));
    if (page < 9) await desktop.click('[aria-label="Next page"]');
  }
  assert.equal(all.size, 268);
  console.log("Confluence traversed", all.size);

  await search(desktop, "drópdown-menu");
  await status(desktop, "1 of 268 items");
  assert.equal(await desktop.eval(() => performance.getEntriesByType("resource").some((r) => /\/(?:catalog-.*\.css|src\/catalog\.css)/.test(r.name))), false);
  await choose(desktop, "Access or usage", "used");
  await status(desktop, "1 of 268 items");
  await pick(desktop, "dropdown-menu");
  await state(desktop, "ok");
  await desktop.textClick("Choose a view");
  await desktop.textClick("Activity", '[role^="menuitem"]');
  await status(desktop, "Selected view: Activity");
  await desktop.textClick("Source");
  await desktop.until(() => !!document.querySelector("main pre"), "dropdown source");
  await choose(desktop, "Access or usage", "all");
  await search(desktop, "context-menu");
  await pick(desktop, "context-menu");
  // Firefox 152 preview: context-menu ships an upstream demo since the 2026-12-04 TavrixUI overwrite
  // (measured: unavailable → ok), so the live demo is the assertion here. "Source but no standalone demo" is
  // still covered by thinking-loader (no demo.tsx, no reviewed standalone export: unavailable before and after).
  await state(desktop, "ok");
  await search(desktop, "thinking-loader");
  await pick(desktop, "thinking-loader");
  await state(desktop, "unavailable");
  await search(desktop, "billing-schedule");
  await pick(desktop, "billing-schedule");
  // Firefox 152 preview: billing-schedule now has source but its demo is unbuildable;
  // the inspector reports unavailable, rather than the old no-source placeholder.
  await state(desktop, "unavailable");
  assert.match(await desktop.eval(() => document.querySelector('[data-hv-preview="unavailable"]').innerText), /reassign a constant/);
  await choose(desktop, "Section", "screens");
  await search(desktop, "");
  await status(desktop, "51 of 268 items");
  // The current manifest has 82 missing index.tsx files, including all 51 screens;
  // app-shell-flat is an explicit no-source entry (not an assumption about all Pro items).
  await pick(desktop, "app-shell-flat");
  await state(desktop, "nosource");
  await choose(desktop, "Section", "all");
  // A Free live fixture (model-picker was a Pro demo whose source is no longer in the repository).
  await search(desktop, "button");
  await pick(desktop, "button");
  await state(desktop, "ok");
  const theme = await desktop.eval(() => {
    const demo = document.querySelector("[data-hv-demo]");
    const inner = document.createElement("div");
    inner.style.background = "var(--aui-surface)";
    demo.append(inner);
    const value = getComputedStyle(inner).backgroundColor;
    inner.remove();
    return value;
  });
  // The catalog's --aui-surface token reaches the live demo as Herdview's own surface colour.
  // Firefox 152 with the default Confluence theme: the live demo resolves to rgb(28, 28, 30).
  assert.equal(theme, "rgb(28, 28, 30)");
  assert.deepEqual(desktop.err(), []);

  const phone = await browser.page(url, { width: 390, height: 640 });
  await phone.click('button[aria-label="Herdview menu"]');
  await phone.textClick("Catalog", '[role^="menuitem"]');
  await status(phone, "268 of 268 items");
  assert.ok(await phone.eval((catalog) => [...document.querySelectorAll(`${catalog} select, ${catalog} input`)].every((el) => {
    const r = el.getBoundingClientRect();
    return r.height >= 44 && r.left >= 0 && r.right <= innerWidth;
  }), catalog));
  await phone.eval(() => {
    const original = window.fetch;
    let fail = true;
    window.fetch = (...args) => fail && String(args[0]).endsWith("reactbits/catalog.json")
      ? (fail = false, new Promise((resolve) => setTimeout(() => resolve(new Response("broken", { status: 503 })), 300)))
      : original(...args);
  });
  await choose(phone, "Vendored UI library", "reactbits");
  await status(phone, "Loading React Bits catalog");
  await phone.until(() => document.querySelector('main [role=alert]')?.textContent.includes("503"), "catalog error");
  await phone.textClick("Retry catalog");
  await status(phone, "884 of 884 items");
  console.log("React Bits phone", await stats(phone));
  assert.equal((await stats(phone)).rows, 32);
  await phone.click('[aria-label="Next page"]');
  await status(phone, "Page 2 of 28");
  const before = await phone.eval((list) => {
    const ul = document.querySelector(list);
    const first = ul.querySelector("button");
    first.scrollIntoView({ block: "center" });
    return { scroll: ul.parentElement.scrollTop, id: first.querySelector("code").textContent, height: first.getBoundingClientRect().height };
  }, list);
  assert.ok(before.scroll > 0 && before.height >= 44);
  await pick(phone, before.id);
  await phone.until(() => !!document.querySelector("main pre"), "React Bits source");
  const selected = await phone.eval((list) => ({
    heading: document.activeElement.tagName,
    listVisible: !!document.querySelector(list).getClientRects().length,
    codeBlocks: document.querySelectorAll("main pre").length,
  }), list);
  assert.deepEqual(selected, { heading: "H2", listVisible: false, codeBlocks: 1 });
  await phone.textClick("Back to catalog");
  const restored = await phone.eval((list) => ({ scroll: document.querySelector(list).parentElement.scrollTop, id: document.activeElement.querySelector("code")?.textContent }), list);
  assert.deepEqual(restored, { scroll: before.scroll, id: before.id });
  await pick(phone, before.id);
  await phone.until(() => !!document.querySelector("main pre"), "cached source");
  await phone.viewport({ width: 1440, height: 900 });
  await phone.until((list) => document.querySelector(list).getClientRects().length > 0 && !!document.querySelector("main pre"), "desktop list and source", 5000, list);
  console.log("React Bits desktop", await stats(phone));
  const fetches = await phone.eval(() => performance.getEntriesByType("resource").filter((r) => r.name.includes("/reactbits/code/")).length);
  assert.equal(fetches, 1);
  console.log("React Bits source requests", fetches);
  await search(phone, "tilted-card");
  await status(phone, "4 of 884 items");
  await choose(phone, "Section", "js-css");
  await status(phone, "1 of 884 items");
  await search(phone, "does-not-exist-zz-999");
  await status(phone, "No matching items (of 884)");
  assert.deepEqual(phone.err(), []);
} finally {
  await browser.close();
}
