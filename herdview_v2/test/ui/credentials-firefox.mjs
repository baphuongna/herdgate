// Matrix row `credentials` (ticket 06): the pairings a machine remembers, synced through the server and shown on the
// Machines screen as remembered pairings. `client/credential-sync.ts` is unchanged; this proves the new presentation:
//   (a) a browser with NOTHING stored lists the pairing the machine remembers (read from the server's own file);
//   (b) that browser's localStorage holds no device key, and no secret is drawn on the page;
//   (c) Forget asks first, then empties the machine's file: one memory, not one per browser;
//   (d) a second, fresh browser then shows no pairing.
//   FIREFOX_BIN=... node test/ui/credentials-firefox.mjs
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deviceStoreFile, fileDeviceStore } from "../../server/device-store.ts";
import { firefox } from "./firefox.mjs";
import { FIREFOX, M, PHONE, click, clickText, count, delay, fakeHcApp, id, shot, text, theme, waitFor, waitGone } from "./machines-harness.mjs";

const GATE = "wss://gate.example.test/v1/device/ws";
const SECRET = "fixture-device-secret-0001";
const dir = mkdtempSync(join(tmpdir(), "hv-credentials-"));
const store = fileDeviceStore(deviceStoreFile(dir));
const key = `herdview.cloud.device.v1:${encodeURIComponent(GATE)}:${encodeURIComponent("dev-0001")}`;
const value = JSON.stringify({ gate: GATE, id: "dev-0001", roomId: "r_room0001", name: "Herdview browser", roomName: "Laptop", scope: "act", secret: SECRET });
assert.equal(store.put(key, value), "stored", "the fixture pairing is in the machine's file");
const app = await fakeHcApp({ credentials: store });
const browser = await firefox();
const deviceKeys = (page) => page.eval(() => { let n = 0; for (let i = 0; i < localStorage.length; i++) if ((localStorage.key(i) ?? "").startsWith("herdview.cloud.device.v1:")) n++; return n; });
try {
  const page = await browser.page(`${app.origin}/machines`, FIREFOX, { firstRun: true });

  // (a) The machine's pairing is listed with its host, device and scope; connected is a claim only a live host makes.
  await waitFor(page, id(M.pairingRow), 20000);
  assert.equal(await count(page, id(M.pairingRow)), 1);
  const row = await text(page, id(M.pairingRow));
  assert.match(row, /Laptop/);
  assert.match(row, /Herdview browser/);
  assert.match(row, /act/);
  assert.equal(await page.eval((s) => document.querySelector(s).dataset.connected ?? null, id(M.pairingRow)), null, "saved is not connected");

  // (b) Nothing in this browser's own storage, and no secret on the page.
  assert.equal(await deviceKeys(page), 0, "machine mode keeps no device key in the browser");
  assert.equal(await page.eval((secret) => document.body.innerText.includes(secret) || document.documentElement.outerHTML.includes(secret), SECRET), false, "the secret is never drawn");

  // Filter and search narrow the list; an empty result says why.
  await page.eval((s) => { const el = document.querySelector(`${s} input, input${s}`); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "zzz-nothing"); el.dispatchEvent(new Event("input", { bubbles: true })); }, id(M.pairingsSearch));
  await waitFor(page, id(M.pairingsEmpty));
  await page.eval((s) => { const el = document.querySelector(`${s} input, input${s}`); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ""); el.dispatchEvent(new Event("input", { bubbles: true })); }, id(M.pairingsSearch));
  await waitFor(page, id(M.pairingRow));
  for (const mode of ["dark", "light"]) { await theme(page, mode); await delay(150); await shot(page, `machines-pairings-1440-${mode}`); }

  // (c) Forget asks first: the file still has it while the confirmation is open; confirming empties it.
  await click(page, id(M.pairingForget));
  await waitFor(page, "dialog[open]");
  assert.equal(store.entries().length, 1, "asking is not forgetting");
  await clickText(page, "dialog[open] button", /Forget pairing/);
  await waitGone(page, id(M.pairingRow));
  await delay(500);
  assert.deepEqual(store.entries(), [], "the machine's file is empty after Forget");

  // (d) One memory: a second fresh browser starts from the empty file and lists nothing.
  const second = await browser.page(`${app.origin}/machines`, FIREFOX);
  await waitFor(second, id(M.screen));
  await delay(1500);
  assert.equal(await count(second, id(M.pairingRow)), 0, "no pairing in the second browser");

  // 390px, with the pairing back, for the shot.
  assert.equal(store.put(key, value), "stored");
  const phone = await browser.page(`${app.origin}/machines`, PHONE);
  await waitFor(phone, id(M.pairingRow), 20000);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) { await theme(phone, mode); await delay(150); await shot(phone, `machines-pairings-390-${mode}`); }
  assert.deepEqual(page.err().filter((e) => !/favicon|gate\.example\.test/.test(e)), [], "no page errors");
  console.log("credentials ok");
} finally {
  await browser.close();
  await app.close();
  rmSync(dir, { recursive: true, force: true });
}
