// node test/ui/fleet-firefox.mjs /absolute/path/to/build
//
// Đợt 5 — the fleet (blueprint §14.O): the local bridge and every paired host are connected at once,
// each on its own session, and every surface draws the fleet. Measured here against an isolated
// loopback Gate with two rooms (two hosts, each over its own scripted core) and two saved devices:
//   (a) after a reload all three hosts are in the Explorer, both paired ones online, and the
//       Workbench shows a live host although the local bridge never answers;
//   (b) the header's host card lists every host with its "Needs you" count, and picking one moves
//       the Workbench to it (the host's own tree, its tab, its pane) — no reconnect, nothing closes;
//   (c) a pane of the other host opens beside the primary one: two frames, two hosts, each reading
//       its own session;
//   (d) the Agents board's host switch draws the picked host's panes, and a switch is not a wave
//       of "Pane ended" alerts;
//   (e) the Machines view has one row per host — a paired host that is connected is not drawn again
//       as a saved one — and one connection line per host;
//   (f) on a phone the same fleet is reachable from the header's dot: pick a host, its tree opens.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { localCloud } from "../fixtures/cloud-local.ts";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);

const ROOM_A = "Synthetic TUI";
const ROOM_B = "Second TUI";

/** A host whose Herdr TUI reports one space with `panes`; every read answers from this one table. */
function coreOf(tag, label, panes) {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  const all = panes.map((pane) => ({ ...pane, workspace_id: `${tag}w`, tab_id: `${tag}t` }));
  tui.rpc = (method, params, scope) => {
    tui.rpcError = null;
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: all[0].pane_id, panes: all, workspaces: [{ workspace_id: `${tag}w`, label }],
      tabs: [{ workspace_id: `${tag}w`, tab_id: `${tag}t`, label: `${tag} tab` }],
    } } : method === "terminal.list" ? { terminals: [] }
      : method === "pane.read" ? { text: `[${tag}] ${params?.pane_id ?? ""}\r\n$ ` } : {};
    return rpc(method, params, scope);
  };
  return new HerdviewCore({ backends: [tui] });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const set = (p, name, value) => p.eval((name, value) => {
  const label = [...document.querySelectorAll("dialog[open] label")].find((el) => el.textContent.includes(name));
  const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
  if (!input) throw new Error(`Input not found: ${name}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, name, value);
/** The connection dialog's Cloud Gate step: from the header's Connect, or on a phone from the host card. */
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
/** Pair a device on `room` and remember it: the roster select must be set to that room first. */
const pair = async (p, cloud, room) => {
  let filled;
  cloud.loadOwner({ start(token) { filled = set(p, "Gate account token", token); } });
  await filled;
  await p.textClick("Load hosts to pair");
  await p.until((name) => [...document.querySelectorAll("dialog[open] option")].some((e) => e.textContent.includes(name)), `roster with ${room}`, 6000, room);
  const picked = await p.eval((name) => {
    const select = [...document.querySelectorAll("dialog[open] select")].find((el) => [...el.options].some((o) => o.textContent.includes(name)));
    const option = select && [...select.options].find((o) => o.textContent.includes(name));
    if (!option) return null;
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return option.value;
  }, room);
  assert.ok(picked, `the roster offers ${room}`);
  await p.click('dialog[open] input[type=checkbox]');
  await p.textClick("Pair device");
  await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("Adapter ready"), "adapter hello");
  assert.equal(cloud.ownerLeaked(await p.eval(() => JSON.stringify({ text: document.body.innerText, storage: { ...localStorage } }))), false);
  await p.textClick("Close", "dialog[open] button");
  await p.until(() => !document.querySelector("dialog[open]"), "the connection dialog closed");
};
/** The host the Workbench shows, as the header's host trigger names it (its title carries the name on a phone too). */
const headerHost = (p) => p.eval(() => (document.querySelector('[data-testid="hv-host-menu-trigger"]')?.getAttribute("title") ?? "").split(" · ")[0] ?? "");
/** Every host row of the Explorer rail (a `herdr` machine row: the local host or a paired one). */
const HOST_ROWS = '[data-testid="x4-explorer"] .hv-x4-node:has(> .hv-x4-machine[data-kind="herdr"])';
const ONLINE_HOSTS = `${HOST_ROWS}[data-state="online"]`;
const explorerHosts = (p) => p.eval((selector) => [...document.querySelectorAll(selector)].map((node) => ({
  name: node.querySelector(".hv-x4-machine__name")?.textContent ?? "", state: node.getAttribute("data-state"), onScreen: node.hasAttribute("data-on-screen"),
})), HOST_ROWS);
const pickHostCard = (p, name) => p.eval((name) => {
  const item = [...document.querySelectorAll(".hv-host-menu .ui-pmc__item")].find((el) => el.querySelector(".ui-pmc__label")?.textContent.trim() === name);
  if (!item) throw new Error(`No host card item ${name}`);
  item.click();
}, name);

let cloud;
let browser;
try {
  cloud = await localCloud(dist);
  await cloud.startHost(true, coreOf("a", "sample-app", [
    { pane_id: "pi-worker", label: "pi-worker", agent_status: "blocked" },
    { pane_id: "build", label: "build", agent_status: "working" },
    { pane_id: "start", label: "Start pane", agent_status: "idle" },
  ]), ROOM_A);
  await cloud.startHost(true, coreOf("b", "fleet-api", [
    { pane_id: "server", label: "server", agent_status: "blocked" },
    { pane_id: "logs", label: "logs", agent_status: "idle" },
  ]), ROOM_B);

  for (const [preset, size] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 740 }]]) {
    browser = await firefox({ preset });
    const p = await browser.page(cloud.base + "/?offline", size);
    const saved = (p) => p.eval(() => Object.keys(localStorage).filter((k) => k.startsWith("herdview.cloud.device.v1:")).length);
    // Pair both rooms: two saved devices on this browser.
    await openGate(p, cloud.endpoint);
    await pair(p, cloud, ROOM_A);
    await p.navigate(cloud.base + "/?offline");
    await sleep(400);
    await openGate(p, cloud.endpoint);
    await pair(p, cloud, ROOM_B);
    assert.equal(await saved(p), 2, "two devices are saved");

    // (a) a reload connects everything at once; the local bridge here is never a bridge (the page's
    // own origin answers HTTP with no upgrade), so it stays "connecting" — a live host takes the screen.
    await p.navigate(cloud.base + "/");
    await p.until((selector) => document.querySelectorAll(selector).length === 2, "both paired hosts online", 15_000, ONLINE_HOSTS);
    const hosts = await explorerHosts(p);
    assert.equal(hosts.length, 3, "the local host and both paired ones are in the Explorer");
    assert.equal(hosts[0].name, "Local host", "the local host leads");
    assert.deepEqual(hosts.slice(1).map((host) => host.name).sort(), [ROOM_A, ROOM_B].sort(), "both paired hosts follow");
    assert.equal(hosts[0].state, "connecting", "the local line never answers");
    assert.deepEqual(hosts.slice(1).map((host) => host.state), ["online", "online"]);
    const shown = await headerHost(p);
    assert.ok(shown === ROOM_A || shown === ROOM_B, `the Workbench shows a live host (${shown})`);
    assert.deepEqual((await explorerHosts(p)).map((host) => host.onScreen), [false, ...hosts.slice(1).map((host) => host.name === shown)], "the host on screen is marked in the rail");

      // (b) the host card: every host, its waiting count; picking one moves the Workbench.
    await p.click('[data-testid="hv-host-menu-trigger"]');
    await p.until(() => document.querySelectorAll(".hv-host-menu .ui-pmc__item").length >= 4, "the host card opens");
    const card = await p.eval(() => [...document.querySelectorAll(".hv-host-menu .ui-pmc__item")].map((el) => ({
      label: el.querySelector(".ui-pmc__label")?.textContent ?? "", badge: el.querySelector(".ui-pmc__badge")?.textContent ?? "",
    })));
    const other = shown === ROOM_A ? ROOM_B : ROOM_A;
    assert.deepEqual(card.find((item) => item.label === shown)?.badge, "On screen");
    assert.deepEqual(card.find((item) => item.label === other)?.badge, "Needs you 1", "a waiting pane of the other host is on its card");
    await pickHostCard(p, other);
    const otherLabel = other === ROOM_A ? "sample-app" : "fleet-api";
    if (preset === "desktop") {
      await p.until((name) => document.querySelector("header")?.innerText.includes(name), `the Workbench shows ${other}`, 6000, other);
      assert.equal(await headerHost(p), other);
    } else {
      // The phone header names the pane, not the host: the picked host's own pane is in the picker.
      await p.until((pane) => document.querySelector(".hv-pane-picker")?.innerText.includes(pane), `the picker names a pane of ${other}`, 6000, other === ROOM_A ? "pi-worker" : "server");
    }
    assert.equal(await p.eval((selector) => document.querySelectorAll(selector).length, ONLINE_HOSTS), 2, "no host was closed by the switch");
    assert.deepEqual((await explorerHosts(p)).map((host) => host.onScreen), [false, ...hosts.slice(1).map((host) => host.name === other)], "the mark followed the switch");
    if (preset === "phone") {
      // The phone's Explorer is a sheet: open it and the picked host's tree is the one expanded.
      const openExplorer = await p.eval(() => {
        const button = [...document.querySelectorAll("button")].find((el) => /explorer/i.test(el.getAttribute("aria-label") ?? "") && el.getClientRects().length > 0);
        if (!button) return false;
        button.click();
        return true;
      });
      if (openExplorer) await p.until((label) => document.body.innerText.includes(label), `the tree of ${other}`, 6000, otherLabel);
    }

    if (preset === "desktop") {
      // (c) a pane of the other host beside this one.
      await p.click('button[aria-label="Open second terminal side-by-side"]');
      await p.until((host) => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.innerText.startsWith(`On ${host}`)), "the split menu names the other host", 4000, shown);
      await p.eval((host) => {
        const item = [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.innerText.trim().startsWith(`On ${host}`));
        item.click();
      }, shown);
      await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.innerText.startsWith("logs")), "the other host's panes are listed");
      await p.eval(() => {
        const item = [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.innerText.trim().startsWith("logs"));
        item.click();
      });
      await p.until(() => document.querySelectorAll(".hv-term-body").length === 2, "two frames", 8000);
      await p.until((pattern) => [...document.querySelectorAll(".hv-term-body")].some((el) => el.innerText.includes(pattern)), "the frame beside it read its pane", 8000, "[b] logs");
      const frames = await p.eval(() => [...document.querySelectorAll(".hv-term-body")].map((el) => el.innerText.slice(0, 40)));
      assert.match(frames[0], new RegExp(other === ROOM_A ? "\\[a\\]" : "\\[b\\]"), "the primary frame reads the host on screen");
      assert.match(frames[1], /\[b\] logs/, "the frame beside it reads the other host's pane");
      await p.screenshot();

      // (d) the Agents board follows its host switch; the switch is not a wave of "ended" alerts.
      await p.textClick("Agents", '[role="radio"]');
      await p.until(() => document.querySelector("[data-testid=agents4-host]") !== null, "the host switch", 6000);
      const options = await p.eval(() => [...document.querySelectorAll('[data-testid="agents4-host"] [role="radio"], [data-testid="agents4-host"] [role="tab"]')].map((el) => el.innerText.replace(/\s+/g, " ").trim()));
      assert.equal(options.filter((text) => text.includes(ROOM_A) || text.includes(ROOM_B)).length, 2, "one segment per connected host");
      assert.ok(options.some((text) => text.startsWith(shown) && text.endsWith("1")), "a host's segment carries its waiting count");
      await p.eval((host) => {
        const option = [...document.querySelectorAll('[data-testid="agents4-host"] [role="radio"], [data-testid="agents4-host"] [role="tab"]')].find((el) => el.innerText.trim().startsWith(host));
        option.click();
      }, shown);
      await p.until((pane) => document.querySelector("main")?.innerText.includes(pane), "the board draws the picked host's waiting pane", 6000, "server is waiting");
      await sleep(600);
      assert.equal(await p.eval(() => document.body.innerText.includes("Pane ended")), false, "switching host is not a pane ending");

      // (e) Machines: one row per host, one line per host.
      await p.textClick("Machines", '[role="radio"]');
      await p.until(() => document.querySelectorAll('[data-testid="s6-machine-row"]').length >= 3, "the three host rows", 8000);
      const rows = await p.eval(() => [...document.querySelectorAll('[data-testid="s6-machine-row"]')].map((row) => row.innerText.replace(/\s+/g, " ")));
      assert.equal(rows.filter((text) => text.includes("Open host")).length, 0, "a connected host is not drawn again as a saved one");
      assert.equal(rows.filter((text) => text.includes("Open Workbench")).length, 3, "one row per host in the fleet");
      assert.equal(await p.eval(() => document.querySelectorAll('[data-testid="s6-stat-connected"]').length), 1);
      assert.match(await p.eval(() => document.querySelector('[data-testid="s6-stat-connected"]')?.innerText ?? ""), /2/, "two hosts connected");
      console.log(`Firefox ${browser.ver}: fleet desktop — three hosts at once, host card switch, two hosts side by side, Agents host switch, Machines without duplicate rows`);
    } else {
      // (f) the phone: the header's dot is the fleet's door (checked above: the card listed every
      // host and the pick moved the Workbench); the compact frame hides the host's name.
      assert.equal(await p.eval(() => !!document.querySelector('[data-testid="hv-host-menu-trigger .hv-host-menu__name"]')), false, "the dot alone on a phone");
      console.log(`Firefox ${browser.ver}: fleet phone — the host card switches hosts from the header's dot`);
    }
    // Two lines are this fixture's, not the app's: the gate PWA's CSP (`style-src 'self'`, which no
    // server that serves Herdview sets) refuses the vendor popover's injected <style>, and the local
    // bridge this fixture deliberately does not run is refused. Everything else in the console fails.
    const expected = /Content-Security-Policy: .*style-src|ws:\/\/127\.0\.0\.1:\d+\/ws/;
    assert.deepEqual(p.err().filter((text) => !expected.test(text)), []);
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await cloud?.close();
}
