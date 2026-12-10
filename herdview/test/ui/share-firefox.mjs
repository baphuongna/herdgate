// One normal Herdview dist at two origins: direct loopback and an authenticated HTTPS share.
// All backend calls hit an in-memory fixture. The TLS listener simulates the tunnel's headers.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startEdgeSim } from "../../../src/dev/edge-sim.ts";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { createOperator } from "../../server/operator.ts";
import { localCloud } from "../fixtures/cloud-local.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the Herdview build directory");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const core = () => new HerdviewCore({ backends: [new FakeBackend("tui")] });
const listen = async (server) => {
  await once(server.listen(0, "127.0.0.1"), "listening");
  return `127.0.0.1:${server.address().port}`;
};
const scratch = mkdtempSync(join(tmpdir(), "hv-share-ui-"));
let local, secure, share, browser, cloud, edge;
try {
  const key = join(scratch, "key.pem"), cert = join(scratch, "cert.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", key, "-out", cert], { stdio: "ignore", timeout: 5000 });
  local = createBridge({ core: core(), dist, vendor, scope: "act", token: null, loopback: true });
  const direct = `http://${await listen(local.server)}`;
  const password = "fixture-" + "x".repeat(32);
  secure = createServer({ key: readFileSync(key), cert: readFileSync(cert) });
  const origin = `https://${await listen(secure)}`;
  share = createOperator({ core: core(), dist, vendor, origin, password, expiresAt: Date.now() + 5 * 60_000 });
  for (const event of ["request", "upgrade"]) {
    secure.on(event, (req, ...args) => {
      req.headers["x-forwarded-proto"] = "https";
      req.headers["cf-visitor"] = '{"scheme":"https"}';
      share.server.emit(event, req, ...args);
    });
  }

  browser = await firefox({ acceptInsecureCerts: true });
  const desktop = await browser.page(direct);
  const remote = await browser.page(origin, { width: 1440, height: 900 }, { firstRun: true });
  const login = 'form[action="/__operator/login"]';
  const logout = 'form[action="/__operator/logout"]';
  await remote.until((sel) => !!document.querySelector(sel), "login page (no app)", 5000, login);
  assert.equal(await remote.eval(() => !!document.querySelector("main [role=tab]")), false);
  await remote.eval((value) => {
    localStorage.setItem("herdview.pref.s8.guideDone", "true");
    localStorage.setItem("herdview.pref.s8.tipsDone", "true");
    document.querySelector('input[name="password"]').value = value;
  }, password);
  await remote.click(`${login} button[type=submit]`);
  await remote.until(() => !!document.querySelector('button[aria-label="Herdview menu"]'), "the shared app after login");
  await remote.until((sel) => !!document.querySelector(sel), "the authenticated session is discovered at runtime", 5000, logout);
  assert.equal(await desktop.eval((sel) => !!document.querySelector(sel), logout), false);
  const bytes = (page) => page.eval(async () => (await fetch("/", { cache: "no-store" })).text());
  assert.equal(await bytes(remote), await bytes(desktop), "both app documents are byte-identical");
  const nav = (page) => page.eval(() => [...document.querySelectorAll('[aria-label="Primary view"] [role="radio"]')].map(el => el.textContent.trim()));
  assert.deepEqual(await nav(desktop), ["Workbench", "Agents", "Machines", "Insights", "Catalog"]);
  assert.deepEqual(await nav(remote), await nav(desktop), "same screens and order after login");
  for (const page of [desktop, remote]) {
    await page.textClick("Catalog", '[role="tab"], [role="radio"]');
    await page.until(() => document.querySelector('section[aria-label="Catalog"] [role=status]')?.textContent.includes("269 of 269 items"), "TavrixUI catalog");
    await page.eval(() => {
      const search = document.querySelector('section[aria-label="Catalog"] input[type=search]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(search, "ai-answer");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.until(() => [...document.querySelectorAll('ul[aria-label="Catalog items"] button')].some(btn => btn.querySelector("code")?.textContent === "ai-answer"), "AI Answer catalog row");
    await page.eval(() => [...document.querySelectorAll('ul[aria-label="Catalog items"] button')].find(btn => btn.querySelector("code")?.textContent === "ai-answer").click());
    await page.until(() => !!document.querySelector('[data-hv-preview="ok"]'), "the live Tavrix demo renders");
    assert.equal(await page.eval(() => [...document.querySelectorAll('section[aria-label="Catalog"] article h2 + div > span')].some(badge => /^pro$/i.test(badge.textContent))), false);
    await page.textClick("Source", 'section[aria-label="Catalog"] article button');
    await page.until(() => document.querySelector('section[aria-label="Catalog"] [data-hv-pane="source"] pre')?.textContent.includes("export"), "the Source tab shows source from the same checkout");
    await page.textClick("Insights", '[role="tab"], [role="radio"]');
    await page.until(() => !!document.querySelector('section[aria-label="Insights"]'), "Insights");
    await page.textClick("Lab", '[role="tab"], [role="radio"]');
    await page.until(() => !!document.querySelector(".hv-lab__intro") || document.querySelector('section[aria-label="Insights"]')?.textContent.includes("Sample data"), "Insights Lab");
    await page.textClick("Machines", '[role="tab"], [role="radio"]');
    // O8-3c made Machines a lazy route like the others: its "Pair a device" arrives with the chunk (0.3–1 s cold here).
    await page.until(() => [...document.querySelectorAll("button")].some((b) => b.getClientRects().length > 0 && b.innerText?.trim() === "Pair a device"), "Machines renders its Pair a device");
    await page.textClick("Pair a device");
    await page.until(() => !!document.querySelector('[data-testid="s6-pair-stepper"]'), "pairing opens the same connection dialog");
  }
  // Complete a real Gate pairing over WSS from the authenticated HTTPS app, not just open its form.
  cloud = await localCloud();
  await cloud.startHost(false);
  const upstream = new URL(cloud.base);
  edge = await startEdgeSim({ pinnedHost: upstream.host, targetPort: Number(upstream.port), keyPath: key, certPath: cert });
  const fill = (label, value) => remote.eval((label, value) => {
    const field = [...document.querySelectorAll('dialog[open] label')].find(node => node.textContent.includes(label));
    const input = field?.querySelector("input") ?? document.getElementById(field?.htmlFor);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, label, value);
  await remote.textClick("Cloud Gate", 'dialog[open] [role="radio"]');
  await fill("Cloud Gate", `wss://127.0.0.1:${edge.port}/v1/device/ws`);
  let filled;
  cloud.loadOwner({ start: (token) => { filled = fill("Gate account token", token); } });
  await filled;
  await remote.textClick("Load hosts to pair", 'dialog[open] button');
  await remote.until(() => [...document.querySelectorAll('dialog[open] option')].some(option => option.textContent.includes("Synthetic TUI")), "Gate roster over WSS");
  await remote.textClick("Pair device", 'dialog[open] button');
  await remote.until(() => document.querySelector('dialog[open]')?.textContent.includes("Adapter ready. Refreshing host state."), "paired Gate adapter online", 8000);
  assert.equal(cloud.ownerLeaked(await remote.eval(() => document.body.innerText + JSON.stringify(localStorage))), false);

  const phone = await browser.page(origin, { width: 390, height: 740 });
  await phone.click('button[aria-label="Herdview menu"]');
  await phone.textClick("Catalog", '[role="menuitem"]');
  await phone.until(() => document.querySelector('section[aria-label="Catalog"] [role=status]')?.textContent.includes("269 of 269 items"), "authenticated phone Catalog");
  const localInstalled = await desktop.until(() => caches.keys().then(names => names.some(name => name.startsWith("herdview-shell-"))), "local shell is cached");
  assert.equal(localInstalled, true);
  await remote.until(async () => Boolean((await navigator.serviceWorker.getRegistration())?.active), "the same service worker is installed on HTTPS");
  assert.deepEqual(await remote.eval(() => caches.keys()), [], "no authenticated assets cached on this origin");
  await remote.eval((sel) => { document.querySelector(sel).requestSubmit(); }, logout);
  await remote.until((sel) => !!document.querySelector(sel), "logout returns to the login gate", 5000, login);
  assert.equal(await remote.eval(async () => (await fetch("/herdview/vendor/tavrix/catalog.json", { cache: "no-store" })).status), 401);
  assert.deepEqual(remote.err(), [], "the full app runs under the share's CSP");
  console.log(`Firefox ${browser.ver}: same bytes and navigation, live Catalog/Source, Lab, actual pairing over WSS and phone Catalog. Loopback keeps its shell cache; HTTPS installs the same worker and caches no authenticated assets.`);
} finally {
  await browser?.close();
  await edge?.close();
  await cloud?.close();
  share?.close();
  secure?.closeAllConnections();
  secure?.close();
  local?.close();
  rmSync(scratch, { recursive: true, force: true });
}
