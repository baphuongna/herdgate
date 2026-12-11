// Matrix row `fleet` (ticket 12): the local bridge plus every paired host at once, and the card switches host. The app is
// loaded from the Gateway's static export (as `cloud`); nothing is read from v1's UI: v2's DOM via scripts/testids.ts.
//   cd herdview_v2 && node scripts/build-export.ts && FIREFOX_BIN=... node test/ui/fleet-firefox.mjs
//   (or `node scripts/verify.mjs --out <dir> --only fleet`, whose `export` build lane makes out-next first)
// Two hosts, both live at once, each a real `HerdviewCore` over its own fake hc:
//   - the LOCAL host: the real v2 bridge (`server/bridge.ts`, the `/ws` upgrade and its Origin rule) on its own loopback
//     port; the page is on the Gateway's origin, so the bridge is started with that origin as its dev origin and the
//     page is pointed at it through the connection dialog's Local Bridge form (the Gateway itself has no `/ws`);
//   - a PAIRED host: a real `HerdGateAgent` in a room of the real loopback Gateway, paired for real through the dialog
//     (owner token, Load hosts, Read and act, Remember). Not two `startApp` bridges: a real pairing is possible offline.
// Both hosts list a pane with the same key (`shared`), so a link has to name its host to open the right one.
// The browser proves:
//   (a) both hosts online at once (status bar 2/2, both in the Explorer), the Agents board draws every host's panes with
//       each row naming its host, and the waiting count is the sum of both hosts' (stat card and status bar: 2);
//   (b) the board's host switch narrows the board to one host and back to all;
//   (c) a card's Open moves the Workbench to that card's host: a paired host's card attaches ITS pane through the Gate and
//       the status bar names it; a local card moves it back to the local host and attaches there; no reconnect
//       (each host keeps its one session);
//   (d) the address the card wrote is `#host=<fingerprint>&pane=<key>` (ticket 07, D01), with the fingerprint computed
//       here from the paired device's id; typing a deep link for the shared key opens it on the host it names and not on
//       the other; a fresh load of that link (only the paired host comes back: the hand-set local bridge address is not
//       kept, and the Gateway build dials no default one) opens the same pane on the same host;
//   (e) at 390x844 the board of both hosts fits without sideways scroll, with a classic scrollbar (not overlay) taking
//       its room: no scroller in the Agents view is wider inside than it is.
// Shots: fleet-agents-1440.png, fleet-workbench-1440.png, fleet-agents-390.png in tickets/12-shots/.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { TESTID } from "../../scripts/testids.ts";
import { cloudHostId } from "../../src/lib/client/hosts.ts";
import { hostFingerprint } from "../../src/lib/client/host-fingerprint.ts";
import { localCloud } from "../fixtures/cloud-local.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { sidewaysScrollers } from "./agents-harness.mjs";

const A = TESTID.agents;
const M = TESTID.machines;
const W = TESTID.workbench;
const S = TESTID.shell;
const id = (value) => `[data-testid="${value}"]`;
const EXPORT = fileURLToPath(new URL("../../out-next/", import.meta.url));
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/12-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const ROOM = "Synthetic TUI";
const bytesOf = (text) => new TextEncoder().encode(text);
const until = async (check, label, ms = 10_000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};
/**
 * A tab the harness opened in the background is not painted, so CSS transitions and the stat cards' rolling digits stand
 * still mid-way (computed styles are final, the pixels are not). Bring the tab to the front, let the motion and the
 * 3 s toast settle, then shoot. (The Gateway's CSP blocks the usual injected "no transitions" <style>.)
 */
const shot = async (page, name) => {
  await page.back(await page.away());
  await page.until(() => !document.querySelector("section.ui-tsc .ui-tsc__toast") &&
    [...document.querySelectorAll(".ui-statc__value")].every((value) => { const sr = value.querySelector(".ui-statc__sr")?.textContent ?? ""; return value.textContent === `${sr}${sr}`; }),
  "motion settled before the shot", 10_000);
  writeFileSync(new URL(`${name}.png`, SHOTS), await page.screenshot());
};
const CSP_STYLE = /^Content-Security-Policy: .*blocked an inline style \(style-src-(attr|elem)\)/s;

if (!existsSync(`${EXPORT}index.html`) || !existsSync(`${EXPORT}csp-hashes.json`)) {
  throw new Error(`no static export at ${EXPORT}: run node scripts/build-export.ts first (verify's export lane does)`);
}

/** One host's machine: a fake hc that lists `panes` (agent status included) and records attaches and input. */
function hcOf(machine, panes) {
  const hc = new FakeBackend("hc");
  hc.rpcHandler = (method) => (method === "terminal.list"
    ? { machines: [{ id: "local", name: machine, state: "connected", target: "local" }], terminals: panes.map((pane) => ({ ...pane, on: "local" })) }
    : null);
  return hc;
}
const localHc = hcOf("Desk", [
  { address: "build", name: "Local build", status: { state: "blocked", msg: "Allow npm test? (y/n)", app: "pi" } },
  { address: "docs", name: "Local docs", status: { state: "working", app: "pi" } },
  { address: "shared", name: "Local shared", status: { state: "done", app: "pi" } },
]);
const cloudHc = hcOf("Cloud box", [
  { address: "server", name: "Cloud server", status: { state: "blocked", msg: "Deploy now? (y/n)", app: "pi" } },
  { address: "shared", name: "Cloud shared", status: { state: "working", app: "pi" } },
]);
/** A pane's key as the app writes it: `<backend>:<address>`, URI-encoded inside a link. */
const linkKey = (address) => encodeURIComponent(`hc:${address}`);
const attachesOn = (hc, terminal) => hc.attachOpens.filter((open) => open.params.terminal === terminal).length;

const cloud = await localCloud(EXPORT);
const bridge = createBridge({
  core: new HerdviewCore({ backends: [localHc] }),
  handler: (_req, res) => { res.statusCode = 404; res.end(); },
  scope: "act", token: null, loopback: true, devOrigin: cloud.base,
});
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const BRIDGE_URL = `ws://127.0.0.1:${bridge.server.address().port}/ws`;
let browser;
try {
  await cloud.startHost(true, new HerdviewCore({ backends: [cloudHc] }), ROOM);
  // Classic scrollbars: a bar that takes room from its scroller, so content that does not shrink with it shows (e).
  browser = await firefox({ classicScrollbars: true });

  /** Point the page's local host at the bridge, then pair the Gate's host, both through the connection dialog. */
  const joinFleet = async (page, { pair }) => {
    const setIn = (selector, value) => page.eval((s, v) => {
      const el = document.querySelector(`${s} input, input${s}`) ?? document.querySelector(s);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, selector, value);
    const preset = (word) => page.eval((w) => {
      const radio = [...document.querySelectorAll("dialog[open] [role=radio]")].find((el) => el.textContent.trim() === w);
      if (!radio) throw new Error(`no ${w} option`);
      radio.click();
    }, word);
    await page.until((s) => !!document.querySelector(s), "Pair a device", 15_000, id(M.pair));
    await page.click(id(M.pair));
    await page.until(() => !!document.querySelector("dialog[open]"), "the connection dialog", 8000);
    await preset("Local Bridge");
    await page.until((s) => !!document.querySelector(s), "the bridge form", 5000, id(M.bridgeUrl));
    await setIn(id(M.bridgeUrl), BRIDGE_URL);
    await page.click(id(M.bridgeConnect));
    await page.until(() => !document.querySelector("dialog[open]"), "the dialog closed on Connect", 5000);
    if (!pair) return;
    await page.click(id(M.pair));
    await page.until(() => !!document.querySelector("dialog[open]"), "the connection dialog again", 8000);
    await preset("Cloud Gate");
    await page.until((s) => !!document.querySelector(s), "the Cloud Gate pane", 8000, id(M.gateUrl));
    await setIn(id(M.gateUrl), cloud.endpoint);
    let typed;
    cloud.loadOwner({ start(token) { typed = setIn(id(M.ownerToken), token); } });
    await typed;
    await page.click(id(M.loadHosts));
    await page.until((s) => document.querySelector(s)?.dataset.stage === "approve", "the Gate listed its hosts", 10_000, id(M.stepper));
    await preset("Read and act");
    await page.eval(() => { const box = document.querySelector("dialog[open] input[type=checkbox]"); if (!box.checked) box.click(); });
    await page.until((s) => document.querySelector(s)?.disabled === false, "Pair device enabled", 5000, id(M.pairSubmit));
    await page.click(id(M.pairSubmit));
    await page.until((s) => !!document.querySelector(s), "Paired as …", 10_000, id(M.pairDone));
    await page.key("");
    await page.until(() => !document.querySelector("dialog[open]"), "the dialog closed", 5000);
  };
  const statusHosts = (page) => page.eval((s) => { const el = document.querySelector(s); return { text: el?.textContent ?? "", status: el?.dataset.status }; }, id(S.statusHosts));
  const rows = (page) => page.eval((s) => [...document.querySelectorAll(s)].map((row) => ({ key: row.dataset.key, host: row.dataset.host, text: row.textContent })), id(A.row));
  const openCard = (page, title) => page.eval((s, open, t) => {
    const row = [...document.querySelectorAll(s)].find((el) => el.textContent.includes(t));
    if (!row) throw new Error(`no card ${t}`);
    const button = row.querySelector(open) ?? row.parentElement.querySelector(open);
    button.click();
  }, id(A.row), id(A.rowOpen), title);

  const page = await browser.page(`${cloud.base}/machines`, DESKTOP);
  await joinFleet(page, { pair: true });

  // (a) Both hosts online at once; one board for both; the waiting count is summed.
  await page.until((s) => /· 2\/2$/.test(document.querySelector(s)?.textContent ?? ""), "both hosts online (status bar 2/2)", 15_000, id(S.statusHosts));
  const saved = await page.eval(() => Object.keys(localStorage).find((key) => key.startsWith("herdview.cloud.device.v1:")));
  assert.ok(saved, "the paired device is remembered");
  // `herdview.cloud.device.v1:<gate>:<device id>`, each part URI-encoded (cloudCredentials.ts).
  const [, gateEnc, deviceEnc] = saved.split(":");
  const cloudHost = cloudHostId(decodeURIComponent(gateEnc), decodeURIComponent(deviceEnc));
  const cloudFp = hostFingerprint(cloudHost, "unused-for-a-paired-host");
  await page.eval((s) => [...document.querySelectorAll(s)].find((a) => a.getAttribute("href") === "/agents")?.click(), id(S.navLink));
  await page.until((s) => document.querySelectorAll(s).length >= 5, "every host's panes on the board", 15_000, id(A.row));
  const board = await rows(page);
  const hostsOnBoard = [...new Set(board.map((row) => row.host))];
  assert.equal(board.length, 5, `three local panes and two paired ones: ${JSON.stringify(board.map((row) => row.key))}`);
  assert.deepEqual(hostsOnBoard.sort(), [cloudHost, "local"].sort(), "the board is the fleet's: both hosts");
  assert.equal(board.filter((row) => row.host === "local").length, 3);
  assert.equal(board.filter((row) => row.host === cloudHost).length, 2);
  assert.ok(board.filter((row) => row.host === cloudHost).every((row) => /Cloud box/.test(row.text)), "each paired card names its machine");
  const waiting = await page.eval((s) => Number(document.querySelector(s)?.dataset.waiting), id(S.statusWaiting));
  assert.equal(waiting, 2, "one waiting pane on each host: the status bar sums them");
  // Each stat card says its final value to screen readers (`.ui-statc__sr`); the drawn digits may still be rolling.
  const stats = await page.eval((s) => [...document.querySelectorAll(`${s} .ui-statc__sr`)].map((el) => Number(el.textContent.trim())), id(A.stats));
  assert.deepEqual(stats, [2, 2, 5], `the board's stats (waiting, running, all) are the fleet's sums: ${JSON.stringify(stats)}`);
  await shot(page, "fleet-agents-1440");

  // (b) The host switch narrows the board to one host, then back to all.
  const hostOptions = await page.eval((s) => [...document.querySelectorAll(`${s} [role=radio]`)].map((el) => el.textContent.trim()), id(A.host));
  assert.equal(hostOptions.length, 3, `All plus one per host: ${JSON.stringify(hostOptions)}`);
  const pickHost = (index) => page.eval((s, i) => [...document.querySelectorAll(`${s} [role=radio]`)][i].click(), id(A.host), index);
  const cloudIndex = hostOptions.findIndex((label) => /Synthetic TUI|Cloud/.test(label));
  assert.ok(cloudIndex > 0, `the paired host has its own option: ${JSON.stringify(hostOptions)}`);
  await pickHost(cloudIndex);
  await page.until((s, h) => { const all = [...document.querySelectorAll(s)]; return all.length === 2 && all.every((row) => row.dataset.host === h); }, "only the paired host's cards", 5000, id(A.row), cloudHost);
  await pickHost(0);
  await page.until((s) => document.querySelectorAll(s).length === 5, "all hosts again", 5000, id(A.row));

  // (c) A paired host's card moves the Workbench to that host and attaches its pane through the Gate.
  const sessionsBefore = { local: localHc.subscribeCalls.length };
  await openCard(page, "Cloud server");
  await page.until((s) => !!document.querySelector(s), "the Workbench", 10_000, id(W.screen));
  await until(() => attachesOn(cloudHc, "server") >= 1, "the paired host attached its own pane");
  const cloudOpen = cloudHc.attachOpens.at(-1);
  cloudHc.streamOf(cloudOpen.device, "server").push(bytesOf("cloud-server$ "));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("cloud-server$"), "the paired pane drawn", 10_000);
  assert.match((await statusHosts(page)).text, /^Synthetic TUI · Interactive · 2\/2$/, "the status bar names the paired host");
  const written = await page.eval(() => location.hash);
  assert.equal(written, `#host=${cloudFp}&pane=${linkKey("server")}`, "the card wrote the D01 link: this host's fingerprint and the pane");
  await shot(page, "fleet-workbench-1440");

  // ... and a local card moves it back to the local host.
  await page.eval((s) => [...document.querySelectorAll(s)].find((a) => a.getAttribute("href") === "/agents")?.click(), id(S.navLink));
  await page.until((s) => document.querySelectorAll(s).length === 5, "the board again", 10_000, id(A.row));
  await openCard(page, "Local build");
  await until(() => attachesOn(localHc, "build") >= 1, "the local host attached its own pane");
  const localOpen = localHc.attachOpens.at(-1);
  localHc.streamOf(localOpen.device, "build").push(bytesOf("local-build$ "));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("local-build$"), "the local pane drawn", 10_000);
  assert.match((await statusHosts(page)).text, /^Local host · Interactive · 2\/2$/, "the status bar names the local host");
  const localHash = await page.eval(() => location.hash);
  assert.match(localHash, /^#host=[0-9a-f]{12}&pane=hc%3Abuild$/);
  assert.notEqual(localHash.slice(6, 18), cloudFp, "the two hosts have different fingerprints");
  assert.equal(localHc.subscribeCalls.length, sessionsBefore.local, "switching hosts opened no new local session (no reconnect)");

  // (d) A deep link for the key both hosts hold opens it on the host it names, never on the other.
  const before = { cloud: attachesOn(cloudHc, "shared"), local: attachesOn(localHc, "shared") };
  await page.eval((hash) => { location.hash = hash; }, `#host=${cloudFp}&pane=${linkKey("shared")}`);
  await until(() => attachesOn(cloudHc, "shared") > before.cloud, "the paired host's shared pane attached");
  assert.equal(attachesOn(localHc, "shared"), before.local, "the local pane with the same key was not opened");
  assert.match((await statusHosts(page)).text, /^Synthetic TUI · /, "the view moved to the host the link names");
  const localFp = localHash.slice(6, 18);
  await page.eval((hash) => { location.hash = hash; }, `#host=${localFp}&pane=${linkKey("shared")}`);
  await until(() => attachesOn(localHc, "shared") > before.local, "the local host's shared pane attached");
  assert.match((await statusHosts(page)).text, /^Local host · /);

  // A fresh load of the paired host's link: the remembered device comes back and the same pane opens on it.
  const reloadBefore = attachesOn(cloudHc, "shared");
  await page.navigate(`${cloud.base}/w#host=${cloudFp}&pane=${linkKey("shared")}`);
  await until(() => attachesOn(cloudHc, "shared") > reloadBefore, "the link opened its pane after a load", 15_000);
  const reopened = cloudHc.attachOpens.at(-1);
  cloudHc.streamOf(reopened.device, "shared").push(bytesOf("cloud-shared$ "));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("cloud-shared$"), "the linked pane drawn after a load", 10_000);
  assert.match((await statusHosts(page)).text, /^Synthetic TUI · Interactive/);

  // (e) 390x844: a new tab joins the local bridge (the paired device is remembered), the board of both fits.
  const phone = await browser.page(`${cloud.base}/machines`, PHONE);
  await joinFleet(phone, { pair: false });
  await phone.until((s) => /· 2\/2$/.test(document.querySelector(s)?.textContent ?? ""), "both hosts online on the phone", 15_000, id(S.statusHosts));
  // A client-side move to the board: a load would drop the hand-set bridge address again.
  // At 390 the views sit in the shell menu.
  await phone.click(id(S.menuOpen));
  await phone.until((s) => [...document.querySelectorAll(s)].some((a) => a.getAttribute("href") === "/agents" && a.getClientRects().length > 0), "the menu's Agents link", 5000, id(S.navLink));
  await phone.eval((s) => [...document.querySelectorAll(s)].find((a) => a.getAttribute("href") === "/agents" && a.getClientRects().length > 0).click(), id(S.navLink));
  await phone.until((s) => document.querySelectorAll(s).length >= 5, "both hosts' cards on the phone", 15_000, id(A.row));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scroll at 390");
  const gutter = await phone.eval((s) => { const el = document.querySelector(s); return el.offsetWidth - el.clientWidth; }, id(S.content));
  assert.ok(gutter > 0, `the board is taller than the phone, under a classic scrollbar (gutter ${gutter}px)`);
  assert.deepEqual(await sidewaysScrollers(phone), [], "no scroller in the Agents view is wider inside than its room at 390");
  await shot(phone, "fleet-agents-390");

  // No refused local bridge either: the Gateway build dials only the address given in the Local Bridge form.
  const other = [...page.err(), ...phone.err()].filter((line) => !CSP_STYLE.test(line));
  assert.deepEqual(other, [], "no page error beyond the Gateway's style blocks (counted in `cloud`)");
  console.log(`fleet ok: local bridge + paired host (${cloudFp}) at once, 5 cards, waiting 2 summed, host switch, card and deep link move the view`);
} finally {
  await browser?.close();
  await cloud.close();
  const closed = once(bridge.server, "close");
  bridge.close();
  await closed;
}
