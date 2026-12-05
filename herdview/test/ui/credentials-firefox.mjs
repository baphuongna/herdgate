// node test/ui/credentials-firefox.mjs /absolute/path/to/build
//
// §14.O.3 — the pairings a machine remembers. The page is served by a bridge with a device store, as
// `herdgate view` and the operator window serve it, beside an isolated loopback Gate with one room:
//   (a) in a first browser, a pairing ticked "Remember on this machine" lands in the machine's file
//       (read by the test from the file — the server's side) and nowhere in the browser: after a
//       fresh load of that browser the localStorage holds no device key;
//   (b) a second browser with nothing stored boots the fleet from the machine — the paired host is
//       online without any pairing, and the connection dialog offers the saved device;
//   (c) Forget in that second browser empties the machine's file, says so, and the first browser's
//       next load shows the host gone: one memory, not one per browser.
//
// How this suite talks to the browser, and why (measured on Firefox 152, 10+ runs per shape): right
// after a pairing the machine stored, a `script.evaluate` that reads the page — `Object.keys(localStorage)`,
// the dialog's text, even the Explorer — now and then ends the BiDi session ("Firefox BiDi
// disconnected", close code 1006 from the browser's side; the page itself stays connected: the bridge
// logs no "left"). The same reads a fresh load later, a trivial read, or the same reads in browser mode
// (the cloud and fleet suites) never met it. So nothing of the page is read in that moment: the file
// is the server's to read, and the browser is asked again only after its next load.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { deviceStoreFile, fileDeviceStore } from "../../server/device-store.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { localCloud } from "../fixtures/cloud-local.ts";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const ROOM = "Synthetic TUI";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const step = (text) => console.error(`[credentials] ${(performance.now() / 1000).toFixed(1)}s ${text}`);

const cloud = await localCloud(dist);
const state = mkdtempSync(join(tmpdir(), "hv-credentials-"));
const store = fileDeviceStore(deviceStoreFile(join(state, "state", "view")));
const bridge = createBridge({
  core: new HerdviewCore({ backends: [new FakeBackend("tui")] }), dist, vendor: resolve(import.meta.dirname, "../../vendor"),
  scope: "act", token: null, loopback: true, credentials: store,
});
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const base = `http://127.0.0.1:${bridge.server.address().port}`;

const set = (p, name, value) => p.eval((name, value) => {
  const label = [...document.querySelectorAll("dialog[open] label")].find((el) => el.textContent.includes(name));
  const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
  if (!input) throw new Error(`Input not found: ${name}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, name, value);
/** Device keys this browser's localStorage holds: in machine mode there are none, ever. */
const savedCount = (p) => p.eval(() => { let n = 0; for (let i = 0; i < localStorage.length; i++) if ((localStorage.key(i) ?? "").startsWith("herdview.cloud.device.v1:")) n++; return n; });
const HOST_ROWS = '[data-testid="x4-explorer"] .hv-x4-node:has(> .hv-x4-machine[data-kind="herdr"])';
/** Every host row of the Explorer rail with its state: the local host's (this bridge's) and the paired one's. */
const hostRows = (p) => p.eval((selector) => [...document.querySelectorAll(selector)].map((node) => ({
  name: node.querySelector(".hv-x4-machine__name")?.textContent ?? "", state: node.getAttribute("data-state"),
})), HOST_ROWS);
const waitForOnline = (p, count) => p.until((selector, n) => [...document.querySelectorAll(selector)].filter((node) => node.getAttribute("data-state") === "online").length >= n,
  `${count} host(s) online`, 15_000, HOST_ROWS, count);
const rememberLabel = (p) => p.eval(() => document.querySelector("dialog[open] label:has(input[type=checkbox])")?.textContent.trim() ?? "");
const openGate = async (p, endpoint) => {
  const connectVisible = await p.eval(() => [...document.querySelectorAll("button")].some((el) => el.textContent.trim() === "Connect" && el.getClientRects().length > 0));
  if (connectVisible) await p.textClick("Connect");
  else {
    await p.click('[data-testid="hv-host-menu-trigger"]');
    await p.textClick("Host connection…", ".hv-host-menu .ui-pmc__item");
    await p.until(() => !!document.querySelector("dialog[open]"), "the connection dialog opened from the host card");
  }
  await p.textClick("Cloud Gate", '[role="radio"]');
  await set(p, "Cloud Gate", endpoint);
};
/** Pair a device on the room and remember it on the machine. */
const pair = async (p) => {
  let filled;
  cloud.loadOwner({ start(token) { filled = set(p, "Gate account token", token); } });
  await filled;
  await p.textClick("Load hosts to pair");
  await p.until((name) => [...document.querySelectorAll("dialog[open] option")].some((e) => e.textContent.includes(name)), `roster with ${ROOM}`, 6000, ROOM);
  const picked = await p.eval((name) => {
    const select = [...document.querySelectorAll("dialog[open] select")].find((el) => [...el.options].some((o) => o.textContent.includes(name)));
    const option = select && [...select.options].find((o) => o.textContent.includes(name));
    if (!option) return null;
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return option.value;
  }, ROOM);
  assert.ok(picked, `the roster offers ${ROOM}`);
  // (a) the tick says who keeps the secret.
  assert.match(await rememberLabel(p), /Remember on this machine/);
  await p.click('dialog[open] input[type=checkbox]');
  await p.until(() => !!document.querySelector('[data-testid="remember-confirm"][open]'), "remember confirmation");
  assert.match(await p.eval(() => document.querySelector('[data-testid="remember-confirm"]').textContent), /public windows.*act access/i);
  await p.textClick("Remember pairing", '[data-testid="remember-confirm"] button');
  await p.textClick("Pair device");
  await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("Adapter ready"), "adapter hello");
  await p.textClick("Close", "dialog[open] button");
  await p.until(() => !document.querySelector("dialog[open]"), "the connection dialog closed");
};
/** Wait for the machine's file to reach `count` entries: the page's writes land there within ms. */
const stored = async (count) => {
  for (const until = Date.now() + 5000; store.entries().length !== count && Date.now() < until;) await sleep(50);
  assert.equal(store.entries().length, count);
};
/**
 * The Herdview menu's "Host connection…", on its Cloud Gate tab: where the saved devices and their
 * Forget are listed. A browser that never typed the Gate still sees them: the field starts as the one
 * Gate the memory holds saved devices for.
 */
const hostConnection = async (p) => {
  await p.textClick("Herdview menu");
  await p.textClick("Host connection…", '[role="menuitem"]');
  await p.until(() => !!document.querySelector("dialog[open]"), "the connection dialog opened from the menu");
  await p.textClick("Cloud Gate", '[role="radio"]');
  return p.eval(() => document.querySelector("dialog[open]")?.textContent ?? "");
};
const closeDialog = async (p) => {
  await p.textClick("Close", "dialog[open] button");
  await p.until(() => !document.querySelector("dialog[open]"), "the connection dialog closed");
};
const load = async (browser, url = base + "/") => {
  const p = await browser.page(url, { width: 1440, height: 900 });
  await p.until(() => !!document.querySelector('[data-testid="x4-explorer"]'), "the Explorer", 15_000);
  return p;
};

let first, second;
try {
  await cloud.startHost(true);
  assert.deepEqual(store.entries(), [], "the machine remembers nothing yet");

  // (a) a first browser pairs and ticks the box.
  step("a: browser A pairs");
  first = await firefox();
  const a = await load(first);
  await waitForOnline(a, 1);
  await openGate(a, cloud.endpoint);
  await pair(a);
  await stored(1);
  if (process.platform !== "win32") assert.equal(statSync(store.file).mode & 0o777, 0o600, "owner-only");
  // The owner token never reached the page's text, URL or storage (the cloud suite's check), read after a
  // fresh load of the same browser — which also shows the fleet coming from the machine, with no key held here.
  await a.navigate(base + "/");
  await waitForOnline(a, 2);
  assert.equal(await savedCount(a), 0, "the browser holds no device key");
  assert.equal(cloud.ownerLeaked(await a.eval(() => document.body.innerText) + JSON.stringify(await a.eval(() => { const out = []; for (let i = 0; i < localStorage.length; i++) out.push(localStorage.getItem(localStorage.key(i))); return out; }))), false, "no owner token in the page");

  // (b) a second browser, nothing stored: the fleet boots from the machine.
  step("b: browser B, nothing stored");
  second = await firefox();
  const b = await load(second);
  await waitForOnline(b, 2);
  const rows = await hostRows(b);
  assert.ok(rows.some((row) => row.state === "online" && row.name !== "Local host"), `the paired host is online without a pairing here: ${JSON.stringify(rows)}`);
  assert.equal(await savedCount(b), 0, "browser B holds no device key");
  assert.match(await hostConnection(b), /Connect saved device/, "the saved device is offered from the machine's memory");
  await closeDialog(b);
  assert.match(await hostConnection(a), /Connect saved device/, "browser A is offered it as well");
  await closeDialog(a);

  // (c) Forget in the second browser is a Forget everywhere.
  step("c: Forget in browser B");
  await hostConnection(b);
  await b.textClick("Forget");
  await b.until(() => !!document.querySelector('[data-testid="forget-confirm"][open]'), "forget confirmation");
  assert.match(await b.eval(() => document.querySelector('[data-testid="forget-confirm"]').textContent), /every browser.*does not revoke/i);
  await b.textClick("Forget pairing", '[data-testid="forget-confirm"] button');
  await b.until(() => document.querySelector("dialog[open]")?.textContent.includes("Device forgotten on this machine"), "the Forget says where");
  await stored(0);
  await closeDialog(b);
  await a.navigate(base + "/");
  await waitForOnline(a, 1);
  await sleep(1500);
  assert.equal((await hostRows(a)).filter((row) => row.state === "online").length, 1, "browser A's next load: only the local host is left");
  assert.doesNotMatch(await hostConnection(a), /Connect saved device/, "and nothing saved is offered");

  assert.deepEqual(a.err(), [], "no page errors in browser A");
  assert.deepEqual(b.err(), [], "no page errors in browser B");
  console.log(`Firefox ${first.ver}: a pairing remembered on the machine is in no browser, boots the fleet in a fresh browser, and is forgotten everywhere at once`);
} finally {
  try { await first?.close(); } catch {}
  try { await second?.close(); } catch {}
  const closed = once(bridge.server, "close");
  bridge.close();
  await closed;
  await cloud.close();
  rmSync(state, { recursive: true, force: true });
}
