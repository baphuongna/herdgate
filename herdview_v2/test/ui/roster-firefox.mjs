// Matrix row `roster` (ticket 06): the read-only view of the Machines roster, its stale marking and its recovery, and
// the machine's detail page. A read-scope page can look at everything and change nothing: the write controls are off
// and say why, and not one write reaches the backend. A failed read is named, keeps the rows it had, and recovers.
//   FIREFOX_BIN=... node test/ui/roster-firefox.mjs
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { FIREFOX, M, PHONE, click, clickText, count, delay, fakeHcApp, id, machine, shot, text, theme, waitFor } from "./machines-harness.mjs";

const app = await fakeHcApp({ scope: "read", machines: [machine("rohan"), machine("tol", { state: "unreachable", why: "connection refused" })] });
const browser = await firefox();
try {
  const page = await browser.page(`${app.origin}/machines`, FIREFOX, { firstRun: true });
  await waitFor(page, `${id(M.fleetRow)}[data-name=rohan]`);

  // 1. The roster is complete and read-only: hc's machines are listed with their own state words.
  assert.equal(await count(page, id(M.fleetRow)), 2);
  assert.equal(await page.eval(() => document.querySelector('[data-name="tol"]').dataset.state), "unreachable");

  // 2. Every write control is off and the page says why; the menu items are disabled too.
  assert.equal(await page.eval((s) => document.querySelector(s).disabled, id(M.fleetAdd)), true);
  await waitFor(page, id(M.fleetGate));
  assert.ok((await text(page, id(M.fleetGate))).length > 10, "the gate note says why");
  await page.eval((s) => document.querySelector(`[data-name="rohan"] ${s}`).click(), id(M.fleetMenu));
  await waitFor(page, "[role=menu]");
  const items = await page.eval(() => [...document.querySelectorAll("[role=menuitem]")].map((el) => ({ text: el.textContent.trim(), off: el.disabled || el.getAttribute("aria-disabled") === "true" })));
  for (const label of [/Rename/, /Remove/]) assert.equal(items.find((item) => label.test(item.text))?.off, true, `${label} is disabled on read scope`);
  await page.key("");

  // 3. A failed read is named, keeps the rows it had (last known, not erased), and the next read recovers.
  app.hc().rpcError = new Error("fixture hc down");
  await click(page, id(M.fleetRefresh));
  await waitFor(page, id(M.fleetError));
  assert.equal(await count(page, id(M.fleetRow)), 2, "the rows already read are kept, not erased");
  app.hc().rpcError = null;
  await click(page, id(M.fleetRefresh));
  await delay(1200);
  assert.equal(await count(page, id(M.fleetError)), 0, "recovered");

  // 4. Detail page: the host row links to /machines/<id>; facts, backends, devices and a way back.
  await waitFor(page, `${id(M.rowName)} a`);
  await page.eval((s) => document.querySelector(`${s} a`).click(), id(M.rowName));
  await waitFor(page, id(M.detail));
  assert.equal(await page.eval((s) => document.querySelector(s).dataset.found, id(M.detail)), "true");
  assert.ok((await text(page, id(M.detailName))).length > 0, "named");
  await waitFor(page, id(M.detailFacts));
  assert.equal(await count(page, id(M.detailBackends)), 1, "backends listed");
  await shot(page, "machines-detail-1440-dark");
  await theme(page, "light"); await delay(150); await shot(page, "machines-detail-1440-light");
  await click(page, id(M.detailBack));
  await waitFor(page, id(M.table));

  // 5. Nothing was written: not one call of any kind besides reads, all at read scope.
  const calls = app.hc().rpcCalls;
  assert.deepEqual(calls.filter((call) => /^machine\.(add|rename|rm|connect)$/.test(call.method)), [], "zero machine writes");
  assert.deepEqual(calls.filter((call) => call.scope !== "read"), [], "every call carried read scope");

  // 6. 390px detail page: no sideways scroll, both themes.
  const phone = await browser.page(`${app.origin}/machines`, PHONE);
  await waitFor(phone, id(M.table));
  await phone.eval((s) => document.querySelector(`${s} a`).click(), id(M.rowName));
  await waitFor(phone, id(M.detail));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) { await theme(phone, mode); await delay(150); await shot(phone, `machines-detail-390-${mode}`); }
  assert.deepEqual(page.err().filter((e) => !/favicon/.test(e)), [], "no page errors");
  console.log("roster ok");
} finally {
  await browser.close();
  await app.close();
}
