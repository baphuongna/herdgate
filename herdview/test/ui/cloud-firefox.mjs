// node test/ui/cloud-firefox.mjs /absolute/path/to/private-vite-build
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { firefox } from "./firefox.mjs";
import { localCloud } from "../fixtures/cloud-local.ts";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const cloud = await localCloud(resolve(process.argv[2]));
let browser;
const secretSurfaces = (p) => p.eval(() => JSON.stringify({
  text: document.body.innerText, href: location.href, storage: { ...localStorage },
  inputs: [...document.querySelectorAll('input[type=password]')].map((i) => i.value),
}));
const savedCount = (p) => p.eval(() => Object.keys(localStorage).filter((k) => k.startsWith("herdview.cloud.device.v1:")).length);
const set = (p, name, value) => p.eval((name, value) => {
  const label = [...document.querySelectorAll("dialog[open] label")].find((el) => el.textContent.includes(name));
  const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
  if (!input) throw new Error(`Input not found: ${name}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, name, value);
const adapterReady = (p) => p.until(() => document.querySelector("dialog[open]")?.textContent.includes("Adapter ready. Refreshing host state."), "adapter hello");
const openGate = async (p) => {
  await p.textClick("Connect");
  await p.textClick("Cloud Gate", '[role="radio"]');
  await set(p, "Cloud Gate", cloud.endpoint);
};
const pair = async (p, save) => {
  let filled;
  cloud.loadOwner({ start(token) { filled = set(p, "Gate account token", token); } });
  await filled;
  await p.textClick("Load hosts to pair");
  await p.until(() => [...document.querySelectorAll("dialog[open] option")].some((e) => e.textContent.includes("Synthetic TUI")), "owner roster");
  assert.equal(cloud.ownerLeaked(await secretSurfaces(p)), false);
  assert.equal(await p.eval(() => [...document.querySelectorAll("dialog[open] select")].find((el) => [...el.options].some((o) => o.value === "act"))?.value), "read");
  if (save) await p.click('dialog[open] input[type=checkbox]');
  await p.textClick("Pair device");
  await adapterReady(p);
  assert.equal(cloud.ownerLeaked(await secretSurfaces(p)), false);
  assert.equal(await savedCount(p), save ? 1 : 0);
};
try {
  await cloud.startHost(false);
  browser = await firefox();
  const url = cloud.base + "/?offline";
  const p = await browser.page(url);
  await openGate(p);
  await pair(p, false);
  await p.textClick("Disconnect");
  assert.equal(await savedCount(p), 0);
  await pair(p, true);
  await p.navigate(url);
  assert.equal(await savedCount(p), 1);
  await openGate(p);
  await p.textClick("Connect saved device");
  await adapterReady(p);
  assert.equal(cloud.ownerLeaked(await secretSurfaces(p)), false);
  await p.textClick("Close", "dialog[open] button");
  await p.textClick("Agents", '[role="radio"]');
  // S3b: the machine inventory left the Agents view for the Machines view's own subject; here it
  // is one row that says how much of it is online, drawn from the paired host's inventory.
  await p.until(() => /Machines[\s\S]*connected/.test(document.querySelector('[data-testid="s4-machines"]')?.innerText ?? ""), "the roster's Machines row", 8000);
  await p.textClick("Herdview menu");
  await p.textClick("Host connection…", '[role="menuitem"]');
  await p.textClick("Forget");
  // D08 (05/12): Forget asks first — the confirmation says what a forget does and does not revoke.
  await p.until(() => !!document.querySelector('[data-testid="forget-confirm"][open]'), "forget confirmation");
  await p.textClick("Forget pairing", '[data-testid="forget-confirm"] button');
  await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("Device forgotten on this browser"), "local Forget");
  assert.equal(await savedCount(p), 0);
  assert.deepEqual(p.err(), []);
  console.log(`Firefox ${browser.ver}: isolated Gateway + Herdview host, default read, temporary and saved pairing, manual reconnect, paired-host roster, local Forget, no owner token in URL/text/storage/inputs`);
} finally {
  await browser?.close();
  await cloud.close();
}
