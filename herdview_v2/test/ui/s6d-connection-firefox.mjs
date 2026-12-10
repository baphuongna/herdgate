// Matrix row `s6d-connection` (ticket 06, job 13): the connection dialog. Reachable from "Pair a device", keyboard
// reachable, usable at 390px as a bottom sheet, and a failed pair says why and keeps what was typed.
//   FIREFOX_BIN=... node test/ui/s6d-connection-firefox.mjs
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { FIREFOX, M, PHONE, click, count, delay, fakeHcApp, id, shot, text, theme, waitFor, waitGone } from "./machines-harness.mjs";

const app = await fakeHcApp();
const browser = await firefox();
const setIn = (page, selector, value) => page.eval((s, v) => {
  const el = document.querySelector(s);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, selector, value);
const tabsToDialog = (page) => page.eval(() => {
  // Every control in the open dialog that Tab can reach: visible, enabled, not tabindex -1.
  const dialog = document.querySelector("dialog[open]");
  return [...dialog.querySelectorAll("button, input, [role=radio], select, [tabindex]")].filter((el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0).length;
});
try {
  const page = await browser.page(`${app.origin}/machines`, FIREFOX, { firstRun: true });
  await waitFor(page, id(M.pair));

  // 1. "Pair a device" is enabled and opens the dialog, titled and with its transport tabs.
  assert.equal(await page.eval((s) => document.querySelector(s).disabled, id(M.pair)), false);
  await click(page, id(M.pair));
  await waitFor(page, `dialog[open]${id(M.connection)}, ${id(M.connection)}[open]`);
  assert.match(await text(page, `${id(M.connection)}`), /Host Connection/);
  assert.ok((await tabsToDialog(page)) >= 5, "the dialog's controls are reachable by Tab");
  await shot(page, "machines-connection-1440-dark");

  // 2. Keyboard: Tab moves through the dialog's own controls and never out of it; Escape closes it.
  const seen = new Set();
  for (let i = 0; i < 5; i++) {
    await page.key("\uE004");
    seen.add(await page.eval(() => { const el = document.activeElement; return el && el.closest("dialog[open]") ? `${el.tagName}:${el.dataset.testid ?? el.getAttribute("role") ?? el.textContent.slice(0, 12)}` : "OUTSIDE"; }));
  }
  assert.ok(!seen.has("OUTSIDE"), `focus stayed inside the dialog for its five controls: ${[...seen]}`);
  assert.ok(seen.size >= 4, `Tab reaches every control once (the browser takes focus after the last): ${[...seen]}`);
  await page.key("\uE00C");
  await waitGone(page, "dialog[open]");
  await click(page, id(M.pair));
  await waitFor(page, "dialog[open]");

  // 3. Local bridge: a bad address says why; nothing connects.
  await page.eval(() => [...document.querySelectorAll("dialog[open] [role=radio]")].find((el) => /bridge/i.test(el.textContent)).click());
  await waitFor(page, id(M.bridgeUrl));
  await setIn(page, id(M.bridgeUrl), "http://not-a-websocket");
  await click(page, id(M.bridgeConnect));
  await waitFor(page, id(M.connectionError));
  assert.match(await text(page, id(M.connectionError)), /ws:\/\/ or wss:\/\//);
  await setIn(page, id(M.bridgeUrl), "wss://gate.example.test/v1/device/ws");
  await click(page, id(M.bridgeConnect));
  assert.match(await text(page, id(M.connectionError)), /Gate device endpoint/, "a Gate endpoint is pointed at Cloud Gate, not connected as a bridge");

  // 4. Cloud Gate: a failed pair says why, keeps the code typed, and offers Try again.
  await page.eval(() => [...document.querySelectorAll("dialog[open] [role=radio]")].find((el) => /gate/i.test(el.textContent)).click());
  await waitFor(page, id(M.gateUrl));
  assert.equal(await count(page, id(M.stepper)), 1, "the three-step stepper is shown");
  await setIn(page, id(M.gateUrl), "ws://127.0.0.1:9");
  await setIn(page, `${id(M.ownerToken)}`, "test-owner-token-fixture");
  await click(page, id(M.loadHosts));
  await waitFor(page, id(M.pairError), 20000);
  assert.ok((await text(page, id(M.pairError))).trim().length > 10, "the failure is said in words");
  assert.equal(await page.eval((s) => document.querySelector(s)?.value ?? "", id(M.ownerToken)), "test-owner-token-fixture", "the typed code is kept for Try again");
  assert.equal(await count(page, id(M.pairRetry)), 1, "Try again is offered");
  assert.equal(await page.eval(() => document.body.innerText.includes("test-owner-token-fixture")), false, "the token is never drawn back");

  // 5. At 390px: a sheet that fits and does not scroll sideways, in both themes.
  const phone = await browser.page(`${app.origin}/machines`, PHONE);
  await waitFor(phone, id(M.pair));
  await click(phone, id(M.pair));
  await waitFor(phone, "dialog[open]");
  await delay(300);
  const box = await phone.eval(() => { const r = document.querySelector("dialog[open]").getBoundingClientRect(); return { left: r.left, right: r.right, width: window.innerWidth, scroll: document.documentElement.scrollWidth }; });
  assert.ok(box.left >= 0 && box.right <= box.width + 1, `the dialog fits 390px: ${JSON.stringify(box)}`);
  assert.ok(box.scroll <= box.width, "no sideways scroll");
  for (const mode of ["dark", "light"]) { await theme(phone, mode); await delay(150); await shot(phone, `machines-connection-390-${mode}`); }
  await theme(page, "light"); await delay(150); await shot(page, "machines-connection-1440-light");
  assert.deepEqual(page.err().filter((e) => !/favicon|WebSocket|connect-src.*127\.0\.0\.1:9/i.test(e)), [], "no page errors");
  console.log("s6d-connection ok");
} finally {
  await browser.close();
  await app.close();
}
