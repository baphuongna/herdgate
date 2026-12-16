// Matrix row `s6d-connection` (ticket 06, job 13): the connection dialog. Reachable from "Pair a device", keyboard
// reachable, usable at 390px as a bottom sheet, and a failed pair says why and keeps what was typed. Last, a bridge that
// accepts TCP but never answers the WebSocket upgrade, then starts answering: the page reconnects by itself.
//   FIREFOX_BIN=... node test/ui/s6d-connection-firefox.mjs
import assert from "node:assert/strict";
import net from "node:net";
import { HELLO_TIMEOUT_MS } from "../../src/lib/protocol/envelope.ts";
import { firefox } from "./firefox.mjs";
import { FIREFOX, M, PHONE, click, count, delay, fakeHcApp, id, shot, text, theme, waitFor, waitGone } from "./machines-harness.mjs";

const app = await fakeHcApp();
const browser = await firefox();

/** A TCP front for the app: `pass` pipes to it; `hang` accepts the connection and never answers (no upgrade, no close). */
const front = { hang: false, hung: 0, pairs: new Set(), held: new Set() };
const target = new URL(app.origin);
const proxy = net.createServer((client) => {
  client.on("error", () => {});
  if (front.hang) { front.hung += 1; front.held.add(client); client.resume(); return; }
  const up = net.connect(Number(target.port), target.hostname);
  up.on("error", () => {});
  const pair = { client, up };
  front.pairs.add(pair);
  const end = () => { client.destroy(); up.destroy(); front.pairs.delete(pair); };
  client.on("close", end); up.on("close", end);
  client.pipe(up); up.pipe(client);
});
await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
const frontOrigin = `http://127.0.0.1:${proxy.address().port}`;
const statusOf = (page) => page.eval(() => document.querySelector('[data-testid="machines-row"]')?.getAttribute("data-health") ?? null);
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

  // 5. Ticket 12: a reopen starts on the declared default — Cloud Gate — with an empty form, not on the tab and the
  //    values the last open used. Read on the first frame after the click on purpose: this is about the form's state,
  //    not about paint (the kit fades a reopened control in over 140 ms). The close is waited out to the element, not
  //    to the `open` attribute: the kit's layer cannot be reopened inside its 200 ms exit (measured, and the same
  //    before ticket 12).
  await page.key("\uE00C");
  await waitGone(page, id(M.connection));
  await click(page, id(M.pair));
  await waitFor(page, "dialog[open]");
  const reopened = await page.eval((bridge, gate, token) => {
    const dialog = document.querySelector("dialog[open]");
    return {
      picked: [...dialog.querySelectorAll("[role=radio][aria-checked=true]")].map((el) => el.textContent.trim()),
      bridgeForm: Boolean(dialog.querySelector(bridge)),
      gateValue: dialog.querySelector(gate)?.value ?? null,
      tokenValue: dialog.querySelector(token)?.value ?? null,
    };
  }, id(M.bridgeUrl), id(M.gateUrl), id(M.ownerToken));
  assert.deepEqual(reopened.picked, ["Cloud Gate"], `a reopen lands on the declared Gate tab: ${JSON.stringify(reopened.picked)}`);
  assert.equal(reopened.bridgeForm, false, "and the Bridge form is not drawn");
  assert.equal(reopened.gateValue, "", "the Gate address of the last open is gone");
  assert.equal(reopened.tokenValue, "", "and so is the code typed into it");
  await page.key("\uE00C");
  await waitGone(page, id(M.connection));

  // 6. At 390px: a sheet that fits and does not scroll sideways, in both themes.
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

  // 7. Ticket 12 minor: a WebSocket that never opens (Firefox holds it pending) is retried on the reconnect backoff after
  //    the hello deadline, not left `offline`; once the bridge answers again the page is online without a reload.
  const hung = await browser.page(`${frontOrigin}/machines`, FIREFOX);
  await waitFor(hung, id(M.pair));
  for (let waited = 0; (await statusOf(hung)) !== "online"; waited += 150) { assert.ok(waited < 15000, "online through the front"); await delay(150); }
  front.hang = true;
  for (const pair of front.pairs) { pair.client.destroy(); pair.up.destroy(); }
  for (let waited = 0; front.hung === 0; waited += 100) { assert.ok(waited < 10000, "the page dialled again and the front held it"); await delay(100); }
  const statuses = new Set();
  for (let waited = 0; waited < HELLO_TIMEOUT_MS + 2000; waited += 250) { statuses.add(await statusOf(hung)); await delay(250); }
  assert.equal(statuses.has("offline"), false, `a socket that never opened is not final offline: ${[...statuses]}`);
  assert.ok(front.hung >= 2, `the hello deadline led to another attempt (${front.hung} held)`);
  assert.ok(front.hung <= 3, `backoff, not a tight loop (${front.hung} attempts in ${HELLO_TIMEOUT_MS + 2000} ms)`);
  front.hang = false;
  for (let waited = 0; (await statusOf(hung)) !== "online"; waited += 250) {
    assert.ok(waited < 2 * HELLO_TIMEOUT_MS + 10000, `the page reconnects by itself once the bridge answers (status ${await statusOf(hung)})`);
    await delay(250);
  }
  console.log("s6d-connection ok");
} finally {
  await browser.close();
  await app.close();
  proxy.close();
  for (const pair of front.pairs) { pair.client.destroy(); pair.up.destroy(); }
  for (const socket of front.held) socket.destroy();
}
