// Matrix row `cloud` (ticket 12): pairing and cloud terminals on an isolated loopback Gate + host, the app loaded FROM
// the Gateway's static export. Nothing here reads v1's UI: v2's DOM through scripts/testids.ts only.
//   cd herdview_v2 && node scripts/build-export.ts && FIREFOX_BIN=... node test/ui/cloud-firefox.mjs
//   (or `node scripts/verify.mjs --out <dir> --only cloud`, whose `export` build lane makes out-next first)
// Fixture: the real Gateway (`startCloud`, `webRoot` = out-next, its own CSP) and a real `HerdGateAgent` host whose room
// was made with a real join code the owner approved (`localCloud`); behind the host, the real `HerdviewCore` over a fake
// hc backend that lists one terminal. The browser:
//   (a) loads /machines from the Gateway: the document carries the Gateway's CSP (`style-src 'self'`), not v2's server's;
//   (b) pairs through the connection dialog: Cloud Gate, the Gate's loopback device endpoint, the owner's account token,
//       Load hosts, the one room, Read and act, Remember, Pair device; the owner token is drawn nowhere and stored nowhere;
//   (c) the machine appears on the Machines screen as a connected cloud host, and the status bar names it as interactive;
//   (d) the Workbench attaches the host's terminal THROUGH the Gate: bytes the backend pushes are drawn by xterm, keys
//       typed in the page reach the backend once and in order;
//   (e) a second tab at 390x844 boots the remembered device and attaches the same terminal (no pairing again);
//   (f) counts the Gateway's `style-src 'self'` violations (Firefox's console line for each blocked `style="..."` and each
//       blocked <style> sheet) and measures what they break: the toaster's inline position (the toast lands in the flow at
//       the top-left and pushes the shell down) and xterm's own sheets (no ANSI colour, no cursor fill). The assertions
//       tie each effect to its block, so they hold before and after an owner's CSP change; the CSP is NOT loosened here;
//   (g) no console error about `ws://…/ws`: the Gateway has no local bridge, so its build does not dial one on load.
// Also the regression check for the toast sink (src/ui/fleet/AppShell.tsx): "Paired …" must show as a toast.
// Shots: cloud-paired-1440.png, cloud-terminal-1440.png, cloud-terminal-390.png, cloud-toast-1440.png in tickets/12-shots/.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { TESTID } from "../../scripts/testids.ts";
import { localCloud } from "../fixtures/cloud-local.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const M = TESTID.machines;
const W = TESTID.workbench;
const S = TESTID.shell;
const id = (value) => `[data-testid="${value}"]`;
const EXPORT = fileURLToPath(new URL("../../out-next/", import.meta.url));
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/12-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const bytesOf = (text) => new TextEncoder().encode(text);
const decode = (bytes) => new TextDecoder().decode(bytes);
const until = async (check, label, ms = 10_000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};
/** A background tab is not painted (transitions stand still mid-way): bring it to the front before the shot. */
const shot = async (page, name) => {
  await page.back(await page.away());
  await delay(400);
  writeFileSync(new URL(`${name}.png`, SHOTS), await page.screenshot());
};
/** Firefox reports one console error per blocked inline style attribute or <style> sheet, naming the directive. */
const CSP_ATTR = /^Content-Security-Policy: .*blocked an inline style \(style-src-attr\).*style-src 'self'/s;
const CSP_ELEM = /^Content-Security-Policy: .*blocked an inline style \(style-src-elem\).*style-src 'self'/s;
/** xterm's DOM renderer: its <style> sheets (sheet null = blocked), an ANSI red span's colour, the cursor's fill. */
const xtermLook = (page) => page.eval(() => {
  const sheets = [...document.querySelectorAll(".xterm style")];
  const red = [...document.querySelectorAll(".xterm-rows span")].find((span) => span.textContent.includes("RED"));
  const cursor = document.querySelector(".xterm-rows .xterm-cursor");
  return { sheets: sheets.length, blocked: sheets.filter((el) => !el.sheet || el.sheet.cssRules.length === 0).length,
    red: red ? getComputedStyle(red).color : null, plain: getComputedStyle(document.querySelector(".xterm-rows")).color,
    cursor: cursor ? getComputedStyle(cursor).backgroundColor : null };
});
// Any local-bridge dial (`ws://<host>/ws`), refused or not: the Gateway build dials no local bridge on its own (fleet-boot.ts).
const LOCAL_BRIDGE = /wss?:\/\/[^/\s]+\/ws\b/;

if (!existsSync(new URL("index.html", `file://${EXPORT}`)) || !existsSync(new URL("csp-hashes.json", `file://${EXPORT}`))) {
  throw new Error(`no static export at ${EXPORT}: run node scripts/build-export.ts first (verify's export lane does)`);
}

// The paired host's own machine: one terminal, served by the real core over a fake hc.
const hc = new FakeBackend("hc");
hc.rpcHandler = (method) => (method === "terminal.list"
  ? { machines: [{ id: "local", name: "Cloud box", state: "connected", target: "local" }], terminals: [{ address: "c1", name: "Cloud shell", on: "local" }] }
  : null);

const cloud = await localCloud(EXPORT);
let browser;
try {
  await cloud.startHost(true, new HerdviewCore({ backends: [hc] }));

  // (a) The documents come from the Gateway, under the Gateway's CSP.
  const served = await fetch(`${cloud.base}/machines`);
  assert.equal(served.status, 200);
  const csp = served.headers.get("content-security-policy") ?? "";
  assert.match(csp, /style-src 'self';/, "the Gateway's own CSP: style-src 'self' as the base");
  // The owner's decisions (2026-12-11) for an export root: inline styles allowed (`style-src-elem` for xterm's run-time
  // sheets, `style-src-attr` for React's style attributes), scripts not. Nothing else may say unsafe-inline.
  assert.match(csp, /style-src-elem 'self' 'unsafe-inline';/, "<style> elements allowed on an export document");
  assert.match(csp, /style-src-attr 'unsafe-inline';/, "style attributes allowed on an export document");
  const attrsAllowed = true;
  assert.doesNotMatch(csp.replace("style-src-elem 'self' 'unsafe-inline'", "").replace("style-src-attr 'unsafe-inline'", ""), /unsafe-inline|unsafe-eval/, "nothing else loosened");
  assert.match(csp, /img-src 'self' data:;/, "injected CSS cannot load from another origin");
  assert.match(csp, /script-src 'self' 'sha256-/, "per-document script hashes (O7)");

  browser = await firefox();
  const page = await browser.page(`${cloud.base}/machines`, DESKTOP);
  const secrets = () => page.eval(() => JSON.stringify({
    text: document.body.innerText, html: document.documentElement.outerHTML, href: location.href, storage: { ...localStorage }, session: { ...sessionStorage },
    inputs: [...document.querySelectorAll("input")].map((input) => input.value),
  }));
  const setIn = (selector, value) => page.eval((s, v) => {
    const el = document.querySelector(`${s} input, input${s}`) ?? document.querySelector(s);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, selector, value);
  await page.until((s) => !!document.querySelector(s), "the Machines screen", 15_000, id(M.pair));
  const attrOnLoad = page.err().filter((line) => CSP_ATTR.test(line));

  // (b) Pair through the connection dialog with the Gate's real owner flow.
  await page.click(id(M.pair));
  await page.until((s) => !!document.querySelector(`${s}[open], dialog[open] ${s}, dialog[open]${s}`) || !!document.querySelector("dialog[open]"), "the connection dialog", 8000, id(M.connection));
  await page.until((s) => !!document.querySelector(s), "the Cloud Gate pane (the default)", 5000, id(M.gateUrl));
  await setIn(id(M.gateUrl), cloud.endpoint);
  let typed;
  cloud.loadOwner({ start(token) { typed = setIn(id(M.ownerToken), token); } });
  await typed;
  await page.click(id(M.loadHosts));
  await page.until((s) => document.querySelector(s)?.dataset.stage === "approve", "the Gate listed its hosts", 10_000, id(M.stepper));
  assert.equal(cloud.ownerLeaked(await secrets()), false, "the owner token is not drawn, kept in a field, or stored");
  await page.eval(() => {
    const radio = [...document.querySelectorAll("dialog[open] [role=radio]")].find((el) => el.textContent.trim() === "Read and act");
    if (!radio) throw new Error("no Read and act option");
    radio.click();
  });
  await page.eval(() => {
    const box = [...document.querySelectorAll("dialog[open] input[type=checkbox]")][0];
    if (!box) throw new Error("no remember box");
    if (!box.checked) box.click();
  });
  await page.until((s) => document.querySelector(s)?.disabled === false, "Pair device is enabled for the one room", 5000, id(M.pairSubmit));
  await page.click(id(M.pairSubmit));
  await page.until((s) => !!document.querySelector(s), "Paired as …", 10_000, id(M.pairDone));
  assert.match(await page.eval((s) => document.querySelector(s).textContent, id(M.pairDone)), /Paired as Herdview browser/);

  // The "Paired" toast (notify.ts through the kit toast: this suite found the sink unwired, so it never showed). Close the
  // dialog at once and measure it while it shows: where the toaster sits depends on its inline style, which the
  // Gateway's `style-src 'self'` may block.
  await page.key("\uE00C");
  await page.until(() => !document.querySelector("dialog[open]"), "the dialog closed", 5000);
  await page.until(() => !!document.querySelector("section.ui-tsc .ui-tsc__toast"), "the Paired toast", 5000);
  const toaster = await page.eval((nav) => {
    const section = document.querySelector("section.ui-tsc");
    const toast = section.querySelector(".ui-tsc__toast");
    const box = toast.getBoundingClientRect();
    return { position: getComputedStyle(section).position, text: toast.textContent.replace(/[^\w ]/g, "").trim(),
      toast: { top: Math.round(box.top), left: Math.round(box.left), right: Math.round(innerWidth - box.right), bottom: Math.round(innerHeight - box.bottom), height: Math.round(box.height) },
      navTop: Math.round(document.querySelector(nav).getBoundingClientRect().top) };
  }, id(S.nav));
  await shot(page, "cloud-toast-1440");
  assert.match(toaster.text, /Paired Herdview browser/, "the pairing says so in a toast");
  assert.equal(cloud.ownerLeaked(await secrets()), false, "still no owner token anywhere after pairing");
  const saved = await page.eval(() => Object.keys(localStorage).filter((key) => key.startsWith("herdview.cloud.device.v1:")));
  assert.equal(saved.length, 1, "the device is remembered on this browser");
  await page.until(() => !document.querySelector("section.ui-tsc .ui-tsc__toast"), "the toast settled", 10_000);

  // (c) The machine appears: a connected cloud row, and the status bar says the host on screen can act.
  await page.until((s) => [...document.querySelectorAll(s)].some((row) => /Synthetic TUI/.test(row.textContent) && row.dataset.health !== "offline"), "the paired host's row", 10_000, id(M.row));
  await page.until((s) => document.querySelector(s)?.dataset.status === "online", "the status bar: online", 10_000, id(S.statusHosts));
  const status = await page.eval((s) => document.querySelector(s).textContent, id(S.statusHosts));
  assert.match(status, /Synthetic TUI · Interactive/, `the host on screen is the paired one and can act: ${status}`);
  await shot(page, "cloud-paired-1440");

  // (d) A cloud terminal: the Workbench attaches through the Gate, output is drawn, input arrives once and in order.
  await page.eval((s) => [...document.querySelectorAll(s)].find((a) => a.getAttribute("href") === "/w")?.click(), id(S.navLink));
  await page.until((s) => !!document.querySelector(s), "the Workbench", 10_000, id(W.screen));
  await until(() => hc.attachOpens.length >= 1, "the host's backend saw the attach", 15_000);
  const { device, params } = hc.attachOpens.at(-1);
  assert.equal(params.terminal, "c1", "the paired host's own terminal");
  const stream = hc.streamOf(device, params.terminal);
  stream.push(bytesOf("cloud-ready$ "));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("cloud-ready$"), "output through the Gate", 10_000);
  await page.until((s) => document.querySelector(s)?.getAttribute("data-live") === "true", "the pane says it is live", 5000, id(W.paneTerminal));
  await page.eval(() => document.querySelector(".xterm-helper-textarea")?.focus());
  for (const ch of "echo hi") { await page.key(ch); await delay(60); }
  const typedText = () => hc.inputs.filter((entry) => entry.terminal === "c1").map((entry) => decode(entry.bytes)).join("");
  await until(() => typedText() === "echo hi", `input through the Gate (got ${JSON.stringify(typedText())})`);
  stream.push(bytesOf("echo hi\r\nhi\r\ncloud-ready$ "));
  await page.until(() => /echo hi[\s\S]*hi/.test(document.querySelector(".xterm-rows")?.textContent ?? ""), "the echo drawn", 8000);
  await delay(300);
  assert.equal(typedText(), "echo hi", "no key arrived twice");
  // ANSI colour and the cursor are drawn by xterm's own <style> sheets: measure whether they applied.
  stream.push(bytesOf("\x1b[31mRED\x1b[0m "));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("RED"), "red drawn", 5000);
  const look = await xtermLook(page);
  await shot(page, "cloud-terminal-1440");

  // (e) A new tab at 390: the remembered device boots, the same terminal attaches again through the Gate.
  const opensBefore = hc.attachOpens.length;
  const phone = await browser.page(`${cloud.base}/`, PHONE);
  await until(() => hc.attachOpens.length > opensBefore, "the phone tab attached", 15_000);
  const second = hc.attachOpens.at(-1);
  hc.streamOf(second.device, second.params.terminal).push(bytesOf("phone-ready$ "));
  await phone.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("phone-ready$"), "output on the phone", 10_000);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scroll at 390");
  await shot(phone, "cloud-terminal-390");

  // (f) What the Gateway's CSP blocked, counted from Firefox's console (one line per blocked attribute or sheet), and
  // what each block would visibly do; with the owner's inline-style decision there are none.
  const lines = [...page.err(), ...phone.err()];
  const attr = lines.filter((line) => CSP_ATTR.test(line));
  const elem = lines.filter((line) => CSP_ELEM.test(line));
  const bridge = lines.filter((line) => LOCAL_BRIDGE.test(line));
  const other = lines.filter((line) => !CSP_ATTR.test(line) && !CSP_ELEM.test(line) && !LOCAL_BRIDGE.test(line));
  console.log(`CSP style-src 'self' violations: ${attr.length + elem.length} = ${attr.length} style-src-attr (${[...new Set(attr.map((l) => l.split("Source: ")[1]?.slice(0, 24)))].join(", ")}; one per document load, desktop first load ${attrOnLoad.length}) + ${elem.length} style-src-elem (xterm's three <style> sheets per terminal, counted again each time xterm rewrites one)`);
  console.log(`effect, toaster: position ${toaster.position}; toast at top ${toaster.toast.top} left ${toaster.toast.left} (right ${toaster.toast.right}, bottom ${toaster.toast.bottom}); shell header pushed down to ${toaster.navTop}px while it shows`);
  console.log(`effect, xterm: ${look.sheets} sheets, ${look.blocked} without rules; ANSI red drawn ${look.red} (plain text ${look.plain}); cursor background ${look.cursor}`);
  console.log(`other console errors: ${other.length}; local bridge dials (the Gateway has no /ws): ${bridge.length}`);
  assert.deepEqual(bridge, [], "a page served by the Gateway dials no local bridge on load (desktop and the 390 tab)");
  // The breakage follows the blocks, so this holds before and after an owner's CSP change.
  console.log(`Gateway CSP allows style attributes: ${attrsAllowed}`);
  if (attrsAllowed) {
    assert.equal(attr.length, 0, "with style-src-attr allowed, no style attribute is blocked");
    assert.equal(toaster.position, "fixed", "and the toaster floats where it was built to");
  }
  assert.equal(toaster.position === "fixed", attr.length === 0, "the toaster is fixed exactly when its inline style was not blocked");
  assert.equal(look.blocked === 0, elem.length === 0, "xterm's sheets apply exactly when none was blocked");
  assert.equal(elem.length, 0, "no <style> element blocked: xterm's sheets apply");
  assert.ok(look.sheets > 0 && look.blocked === 0, `xterm's sheets all carry rules: ${JSON.stringify(look)}`);
  assert.notEqual(look.red, look.plain, "ANSI red is drawn in colour, not the plain ink");
  assert.ok(look.cursor && look.cursor !== "rgba(0, 0, 0, 0)", `the cursor is filled: ${look.cursor}`);
  assert.deepEqual(other, [], "no other page error");
  console.log("cloud ok");
} finally {
  await browser?.close();
  await cloud.close();
}
