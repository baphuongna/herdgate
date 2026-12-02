// node test/ui/s6-machines-firefox.mjs /absolute/path/to/private-vite-build
// S6 (E01/E02/E03/E09/E11/E13/D07): the Machines view and the palette's host search, against an
// isolated Gateway + Herdview host (test/fixtures/cloud-local.ts) — never the user's session.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { createCloudPairing } from "../../src/lib/client/cloudPairing.ts";
import { firefox } from "./firefox.mjs";
import { localCloud } from "../fixtures/cloud-local.ts";
import { until } from "../helpers.ts";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const cloud = await localCloud();
// The operator auto-connects to /ws even with ?offline. Give it a real loopback bridge with no
// backends, separate from the Gate under test, so a reload can leave the Cloud session behind.
const bridge = createBridge({ core: new HerdviewCore({ backends: [] }), dist: resolve(process.argv[2]),
  vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "read", token: null, loopback: true });
let browser;
/** Every surface a secret could leak to: page text, the URL, storage, and password inputs. */
const surfaces = (p) => p.eval(() => JSON.stringify({
  text: document.body.innerText, href: location.href, storage: { ...localStorage },
  inputs: [...document.querySelectorAll("input")].map((i) => i.value),
}));
const savedCount = (p) => p.eval(() => Object.keys(localStorage).filter((k) => k.startsWith("herdview.cloud.device.v1:")).length);
const prefs = (p) => p.eval(() => Object.fromEntries(Object.entries(localStorage)
  .filter(([key]) => key.startsWith("herdview.pref.")).map(([key, value]) => [key.slice("herdview.pref.".length), JSON.parse(value)])));
const set = (p, name, value) => p.eval((name, value) => {
  const label = [...document.querySelectorAll("dialog[open] label")].find((el) => el.textContent.includes(name));
  const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
  if (!input) throw new Error(`Input not found: ${name}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, name, value);
const machines = 'section[aria-label="Machines"]';
// S2a: the subtitle is one sentence on one line in both languages.
async function assertSubtitle(p, copy) {
  const subtitle = await p.eval((sel) => {
    const el = document.querySelector(`${sel} .hv-s6-sub`);
    if (!el) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    return { copy: el.textContent.trim(), lines: range.getClientRects().length, lang: document.documentElement.lang };
  }, machines);
  assert.equal(subtitle?.lines, 1, "the subtitle is one line");
  assert.equal(subtitle?.copy, copy ?? (subtitle?.lang === "vi" ? "Mỗi lần một máy đang kết nối" : "One machine connected at a time"));
}
// UX7 (§2.7): the roster is a three-column table, so a host is a `<tr data-kind>` with its name in
// the first cell. Nothing else about the flow changed: same rows, same trust words, same controls.
const rows = (p) => p.eval((sel) => [...document.querySelectorAll(`${sel} tr[data-kind]`)].map((row) => ({
  kind: row.dataset.kind, health: row.dataset.health,
  path: row.querySelector("[data-path]")?.dataset.path,
  title: row.querySelector("h2")?.textContent ?? "",
  text: row.innerText,
})), machines);
const rowNamed = (list, needle) => list.find((row) => row.title.includes(needle));
/** The Machines view is reached from the palette (App.tsx keeps only its route line, per the brief). */
const typeInPalette = (p, text) => p.eval((value) => {
  const input = document.querySelector('dialog[open] input[role="combobox"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, text);
const options = 'dialog[open] [role="option"]';
const hostOptions = 'dialog[open] [role="group"][aria-label="Hosts"] [role="option"]';
const enter = "\uE007";
const paletteRows = (p) => p.eval((sel) => [...document.querySelectorAll(sel)].map((row) => row.innerText), options);
const modalClosed = (p) => p.until(() => !document.querySelector("dialog[open]"), "dialog closed");
const openPalette = async (p) => {
  await modalClosed(p);
  const desktop = await p.eval(() => !!document.querySelector('button[aria-label="Open command palette"]'));
  if (desktop) await p.click('button[aria-label="Open command palette"]');
  else {
    await p.click('button[aria-label="Herdview menu"]');
    await p.textClick("Command palette…", '[role="menuitem"]');
  }
  await p.until(() => document.activeElement?.matches('dialog[open] input[role="combobox"]'), "palette search focused");
};
const openMachines = async (p) => {
  if (await p.eval((sel) => !!document.querySelector(sel), machines)) return;
  await openPalette(p);
  assert.ok((await paletteRows(p)).includes("Go to Machines"), "the palette offers the Machines view");
  await p.textClick("Go to Machines", options);
  await p.until((sel) => !!document.querySelector(sel), "machines view", 6000, machines);
  await modalClosed(p);
};

const savedName = "Herdview browser";
const waitForCloud = (p) => p.until((sel, name) => {
  const row = document.querySelector(`${sel} tr[data-kind="active"][data-health="online"]`);
  return row?.querySelector("[data-path=gate]") && row.querySelector("h2")?.textContent === name;
}, "the paired host has a current Cloud inventory", 8000, machines, savedName);

// The operator deliberately omits the new-device dialog. Pair via the real fixture Gate and seed
// only the resulting device grant on this private browser origin, never the account token.
const seedOperatorDevice = async (p) => {
  let state;
  const flow = createCloudPairing(cloud.endpoint, (next) => { state = next; });
  try {
    cloud.loadOwner(flow);
    await until(() => state?.stage === "choose" || state?.stage === "error");
    assert.equal(state.stage, "choose");
    assert.ok(state.rooms.some((room) => room.name === "Synthetic TUI" && room.roomId === cloud.roomId && room.online), "owner roster contains the online fixture");
    flow.pair(cloud.roomId, savedName, "read");
    await until(() => state?.stage === "paired" || state?.stage === "error");
    assert.equal(state.stage, "paired");
    const device = flow.takeDevice();
    assert.equal(device?.scope, "read");
    const grant = [];
    try {
      assert.ok(device.remember({ setItem: (key, value) => grant.push([key, value]) }));
      await p.eval((entries) => {
        for (const [key, value] of entries) localStorage.setItem(key, value);
      }, grant);
    } finally {
      device.discard();
      grant.length = 0;
    }
  } finally {
    flow.close();
  }
};

const connectSavedViaPalette = async (p) => {
  await openPalette(p);
  assert.deepEqual(await p.eval((sel) => [...document.querySelectorAll(sel)].map((row) => row.innerText), hostOptions), [], "no host rows in the opening preview");
  const steps = ["h", "e", "r", enter];
  for (const key of steps.slice(0, -1)) await p.key(key);
  const match = await p.eval((sel) => [...document.querySelectorAll(sel)].map((row) => ({
    label: row.innerText, selected: row.getAttribute("aria-selected"),
  })), hostOptions);
  assert.deepEqual(match, [{ label: `${savedName} Saved host`, selected: "true" }], "the typed host name selects the saved row directly");
  assert.ok(steps.length <= 4, "connect in at most four keys from the open palette");
  await p.key(steps.at(-1));
  await modalClosed(p);
  await waitForCloud(p);
  await assertSubtitle(p);
  return steps.length;
};

try {
  await cloud.startHost(false);
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  browser = await firefox();
  const url = `http://127.0.0.1:${bridge.server.address().port}/?offline`;
  const p = await browser.page(url);
  await p.until(() => !!document.querySelector("main"), "workbench loaded");
  const operator = await p.eval(() => !!document.querySelector('form[action="/__operator/logout"]'));
  let pairKeys;

  // --- pair one saved host in read scope. The web build still exercises the full UI flow. ---
  if (operator) {
    await seedOperatorDevice(p);
    pairKeys = await connectSavedViaPalette(p);
  } else {
    await openPalette(p);
    const steps = [">", "c", "o", enter];
    for (const key of steps.slice(0, -1)) await p.key(key);
    assert.deepEqual(await paletteRows(p), ["Configure host connection…"], "action search finds the web connection dialog");
    assert.ok(steps.length <= 4, "open the connection dialog in at most four keys");
    await p.key(steps.at(-1));
    pairKeys = steps.length;
    await p.until(() => document.querySelector('dialog[open] h2')?.textContent === "Host Connection", "palette opened the connection dialog");
    await p.textClick("Cloud Gate", '[role="radio"]');
    await set(p, "Cloud Gate", cloud.endpoint);
    let filled;
    cloud.loadOwner({ start(token) { filled = set(p, "Gate account token", token); } });
    await filled;
    await p.textClick("Load hosts to pair");
    await p.until(() => [...document.querySelectorAll("dialog[open] option")].some((e) => e.textContent.includes("Synthetic TUI")), "owner roster", 8000);
    await p.click('dialog[open] input[type=checkbox]');
    await p.textClick("Pair device");
    await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("Adapter ready. Refreshing host state."), "adapter hello", 10_000);
    await p.textClick("Close", "dialog[open] button");
  }
  assert.equal(await savedCount(p), 1, "pairing remembered exactly one device");
  assert.equal(cloud.ownerLeaked(await surfaces(p)), false, "no owner token on any surface");

  // --- E01/E02: the connected host is drawn online, and it is the only live claim ---
  await openMachines(p);
  await waitForCloud(p);
  const live = await rows(p);
  const activeRow = live.find((row) => row.kind === "active");
  assert.ok(activeRow, "the connected host has a row");
  assert.equal(activeRow?.health, "online", "a current inventory is what makes it online");
  assert.equal(live.filter((row) => row.kind === "active").length, 1, "one host is connected at a time");
  assert.match(activeRow?.text ?? "", /(read|act)\b/, "the row states the granted scope");

  // --- D07/E11: the connection line names the path it can prove ---
  const line = await p.eval((sel) => document.querySelector(`${sel} [aria-label="Connection"]`)?.innerText ?? "", machines);
  // The model joins "Connected · via Cloud Gate …"; UX7 draws a hairline where the ` · ` was.
  assert.match(line, /Connected\s+via Cloud Gate/, "the line says it is connected, and over which path");
  assert.doesNotMatch(line, /\b(relay|direct)\b/i, "the line never claims a hop this stack cannot report");
  const pathMark = await p.eval((sel) => {
    const mark = document.querySelector(`${sel} [data-path]`);
    return { path: mark?.getAttribute("data-path") ?? "", title: mark?.getAttribute("title") ?? "" };
  }, machines);
  assert.equal(pathMark.path, "gate", "the row's mark is the Gate path");
  assert.match(pathMark.title, /no relay detail reported/, "and says the relay/direct detail is not reported");

  // --- E02: Check again re-reads the host and says so ---
  await p.textClick("Check again");
  // The line itself is a `role=status`, so look for the notice among every status in the view.
  await p.until((sel) => [...document.querySelectorAll(`${sel} [role="status"]`)].some((el) => el.innerText.includes("Checked again")),
    "check again notice", 10_000, machines);

  // --- E13: the runtime filter and the default backend are view/preference only ---
  await p.textClick("Herdr panes", `${machines} button`);
  let stored = await prefs(p);
  assert.equal(stored["s6.paneFilter"], "tui", "the filter is remembered on this device");
  assert.equal(await p.eval(() => document.querySelectorAll('section[aria-label="Machines"] tr[data-kind]').length > 0), true, "filtering panes draws no claim about other backends");
  await p.textClick("All panes", `${machines} button`);
  await p.textClick("Herdr TUI", `${machines} button`);
  stored = await prefs(p);
  assert.equal(stored["s6.defaultBackend"], "tui", "the default runtime is remembered");

  // --- E09: the connected host cannot be hidden, and the switch is refused ---
  const hideDisabled = await p.eval((sel) => [...document.querySelectorAll(`${sel} tr[data-kind="active"] button`)]
    .filter((b) => b.textContent.trim() === "Hide").map((b) => b.disabled), machines);
  assert.deepEqual(hideDisabled, [true], "the connected host has a disabled Hide button");

  // --- E03/B18: host search must remember the selected host, not reuse the entry from connecting. ---
  await p.eval(() => localStorage.removeItem("herdview.pref.s6.recentHosts"));
  await openPalette(p);
  const type = (text) => typeInPalette(p, text);
  // The saved device's name, as the roster draws it: the palette finds the host by that name.
  const hostName = (await rows(p)).find((row) => row.kind === "active")?.title ?? "";
  assert.ok(hostName.length > 0, "the roster names the connected host");
  await type(hostName.split(" · ")[0]);
  const hit = await paletteRows(p);
  assert.ok(hit.length > 0, `the host is searchable by its own name (${hostName})`);
  assert.ok(hit.some((row) => /Connected/.test(row)), "and it is the host this browser is on");
  await type("s6-not-a-real-pane");
  assert.deepEqual(await paletteRows(p), [], "a query with no match shows nothing");
  await type("");
  assert.equal(await p.eval((sel) => document.querySelectorAll(sel).length, hostOptions), 0, "clearing search hides the host again");
  await type(hostName.split(" · ")[0]);
  await p.textClick(`${hostName} Connected host`, hostOptions);
  await modalClosed(p);
  stored = await prefs(p);
  assert.ok(Array.isArray(stored["s6.recentHosts"]) && stored["s6.recentHosts"].length === 1, "the chosen host is remembered as Recent");
  // The recent-host record is a host key (Gate + device id), never a credential.
  const recent = stored["s6.recentHosts"];
  assert.equal(String(recent[0]).split("\u0000")[0], cloud.endpoint, "the key starts with the Gate endpoint");
  assert.equal(String(recent[0]).split("\u0000")[1].length > 0, true, "and ends with the device id");
  assert.equal(cloud.ownerLeaked(JSON.stringify(stored)), false, "no token in the preference");

  // --- E02: a disconnected browser keeps the host, shows a cache with a label, and never "Online" ---
  // `prefs.ts` stores a string[]; each element is one host entry as JSON.
  const cached = await p.until(async () => {
    const raw = localStorage.getItem("herdview.pref.s6.cachedHosts");
    if (!raw) return null;
    const list = JSON.parse(raw);
    return Array.isArray(list) && list.length > 0 ? JSON.parse(list[0]) : null;
  }, "cached inventory", 8000);
  assert.ok(cached, "the active host's inventory was remembered for the roster");
  assert.equal(cached.key.startsWith(cloud.endpoint), true, "the cache is keyed by the Gate and the device");
  assert.equal(typeof cached.at, "number", "and says when it was read");
  assert.equal(cached.panes.length, 0, "this host has no pane, so the cache says so");
  assert.equal(JSON.stringify(cached).includes("secret"), false, "the cache carries no credential");
  if (operator) {
    await p.navigate(url); // no Disconnect UI; reload returns to the operator's own /ws
  } else {
    await p.textClick("Herdview menu");
    await p.textClick("Host connection…", '[role="menuitem"]');
    await p.textClick("Disconnect");
    await p.until(() => document.querySelector('dialog[open] h2')?.textContent === "Host Connection" &&
      [...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === "Disconnect" && b.disabled), "disconnected", 6000);
    await p.textClick("Close", "dialog[open] button");
  }
  await openMachines(p);
  await p.until((sel) => !!document.querySelector(`${sel} tr[data-kind="saved"]`), "roster after disconnect", 8000, machines);
  const offline = (await rows(p)).filter((row) => row.path !== "local");
  assert.equal(offline.length, 1, "only the saved Cloud host remains (the operator can still have a local bridge)");
  assert.equal(offline[0]?.kind, "saved");
  assert.notEqual(offline[0]?.health, "online", "a cache is never a live claim");
  assert.match(offline[0]?.text ?? "", /Last reported .* by this browser/, "the row labels when it was read");
  assert.match(offline[0]?.text ?? "", /Cached/, "and that it is a cache");
  assert.equal(offline.some((row) => row.kind === "active"), false, "no Cloud host is connected now");
  const reconnectKeys = await connectSavedViaPalette(p);

  // --- E09: a second saved host can be hidden, reordered, and shown again (no connection needed) ---
  // A second device on the same Gate, written in the storage shape `cloudCredentials.ts` owns. It is
  // never connected: the point is that the roster draws it from its record alone.
  await p.eval((gate) => {
    const device = { gate, id: "d_second", roomId: "r_second", name: "Spare PC", scope: "read", secret: "second-not-used" };
    localStorage.setItem(`herdview.cloud.device.v1:${encodeURIComponent(gate)}:d_second`, JSON.stringify(device));
  }, cloud.endpoint);
  await p.navigate(url);
  await openMachines(p);
  await p.until((sel) => document.querySelectorAll(`${sel} tr[data-kind="saved"]`).length >= 2, "two saved hosts", 8000, machines);
  const spare = rowNamed(await rows(p), "Spare PC");
  assert.ok(spare, "the second saved host is listed without ever being connected");
  assert.notEqual(spare?.health, "online", "and it is not claimed online");
  await p.eval((sel) => [...document.querySelectorAll(`${sel} tr[data-kind="saved"] button`)]
    .find((b) => b.getAttribute("aria-label")?.startsWith("Hide "))?.click(), machines);
  await p.until(async (sel) => document.querySelectorAll(`${sel} tr[data-kind="saved"]`).length === 1, "one host hidden", 6000, machines);
  stored = await prefs(p);
  assert.equal(stored["s6.hiddenMachines"].length, 1, "the hide is remembered on this device");
  assert.match(await p.eval((sel) => document.querySelector(sel)?.innerText ?? "", machines), /1 saved host is hidden on this device/, "and the view says so");
  await p.textClick("Show all", `${machines} button`);
  await p.until((sel) => document.querySelectorAll(`${sel} tr[data-kind="saved"]`).length === 2, "hidden host restored", 6000, machines);
  // Reorder: moving the first saved host down writes the order preference and redraws.
  // The pre-move order is read here, after hide/show settles: Firefox's localStorage key
  // enumeration is not stable across writes, so the roster order can differ from an earlier read
  // (a new key like the hide preference can re-hash the device keys); comparing against the order
  // drawn right before the move is what "the move changed the drawn order" honestly means. Once
  // the preference is written the drawn order follows the preference, not the roster, so later
  // re-hashes cannot un-do the move either.
  const before = (await rows(p)).filter((row) => row.kind === "saved").map((row) => row.title);
  // The first saved row's "Move down": a saved host can be reordered without being connected.
  await p.eval((sel) => {
    const row = document.querySelector(`${sel} tr[data-kind="saved"]`);
    const down = [...row.querySelectorAll("button")].find((b) => b.getAttribute("aria-label")?.endsWith("down"));
    if (!down || down.disabled) throw new Error("no enabled Move down on the first saved row");
    down.click();
  }, machines);
  // Wait for the redraw itself, not the preference behind it: the drawn order is what the
  // assertions below read, and localStorage settling before the redraw is what made this flake.
  await p.until((sel, previous) => {
    const titles = [...document.querySelectorAll(`${sel} tr[data-kind="saved"]`)].map((row) => row.querySelector("h2")?.textContent ?? "");
    return titles.length === previous.length && titles.join("\n") !== previous.join("\n");
  }, "the drawn order changed", 6000, machines, before);
  stored = await prefs(p);
  const drawn = await rows(p);
  assert.equal(stored["s6.machineOrder"].length, drawn.length, "the order is a preference, bounded to the hosts drawn");
  const after = drawn.filter((row) => row.kind === "saved").map((row) => row.title);
  assert.notDeepEqual(after, before, "the drawn order changed");
  assert.deepEqual([...after].sort(), [...before].sort(), "the same hosts, reordered");

  // --- surface check over the whole flow ---
  // --- §2.7 at 390 × 740: the same three-column table, no sideways scroll, no middle dots ---
  const phone = await browser.page(url, { width: 390, height: 740 });
  await openMachines(phone);
  await phone.until((sel) => !!document.querySelector(`${sel} table`), "the phone table", 8000, machines);
  await assertSubtitle(phone);
  const phoneView = await phone.eval((sel) => {
    const main = document.querySelector("main");
    const root = document.querySelector(sel);
    return {
      heads: [...root.querySelectorAll("th")].map((th) => `${th.getAttribute("scope")}:${th.textContent}`),
      dots: (main.innerText.match(/·/g) ?? []).length,
      overflow: main.scrollWidth - main.clientWidth,
      kind: document.querySelector(`${sel} tr[data-kind]`)?.dataset.kind ?? "",
    };
  }, machines);
  assert.deepEqual(phoneView.heads, ["col:Name", "col:Status", "col:Panes"], "the phone table keeps its three scoped headers");
  assert.equal(phoneView.dots, 0, "no middle-dot string on a phone either");
  assert.equal(phoneView.overflow, 0, "the phone table fits 390 px");
  assert.deepEqual(phone.err(), []);
  await phone.close();

  assert.equal(cloud.ownerLeaked(await surfaces(p)), false, "no owner token in text, URL, storage or inputs");
  assert.equal(await p.eval(() => {
    const rendered = [document.body.innerText, location.href, ...[...document.querySelectorAll("input")].map((i) => i.value)].join("\n");
    return Object.keys(localStorage).filter((key) => key.startsWith("herdview.cloud.device.v1:")).every((key) => {
      const { secret } = JSON.parse(localStorage.getItem(key));
      return typeof secret === "string" && secret.length > 0 && !rendered.includes(secret);
    });
  }), true, "no device secret is rendered");
  assert.equal(await savedCount(p), 2, "the saved devices are the only credentials stored");
  assert.deepEqual(p.err(), []);
  console.log(`Firefox ${browser.ver} (${operator ? "operator" : "web"}, 1440×900 + 390×740): Machines roster (E01/E02), connection line and path (D07/E11), check again, pane filter and default runtime (E13), hide guard plus hide/reorder (E09), palette host search and Recent (E03/B18), cached label after disconnect, no token or secret rendered; ${pairKeys} keys from palette to ${operator ? "saved host connection" : "Host Connection dialog"}, ${reconnectKeys} keys to reconnect`);
} finally {
  await browser?.close();
  bridge.close();
  await cloud.close();
}
