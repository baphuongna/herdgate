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
// Firefox 152, paired fixture: the row is herdr/online, titled by the Gate's host
// (Synthetic TUI), not the browser's saved device name; the Cloud Gate path mark remains.
const waitForCloud = (p) => p.until((sel) => {
  const row = document.querySelector(`${sel} tr[data-kind="herdr"][data-health="online"]`);
  return row?.querySelector("[data-path=gate]") && row.querySelector("h2")?.textContent === "Synthetic TUI";
}, "the paired host has a current Cloud inventory", 8000, machines);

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

// S2d (§8.5): the three StatCards. Numbers are the row counts they name, one button per card.
const cards = (p) => p.eval((sel) => {
  const read = (id) => {
    const card = document.querySelector(`${sel} [data-testid="${id}"]`);
    if (!card) return null;
    const buttons = [...card.querySelectorAll("button")];
    return { value: card.querySelector(".hv-statcard__value")?.textContent ?? "", buttons: buttons.length, action: buttons.map((b) => b.innerText.trim()).join("|") };
  };
  // Read cards and rows in the same browser task: Gate presence can update between RPCs.
  return { connected: read("s6-stat-connected"), saved: read("s6-stat-saved"), unreachable: read("s6-stat-unreachable"),
    rows: [...document.querySelectorAll(`${sel} tr[data-kind]`)].map((row) => ({ kind: row.dataset.kind, health: row.dataset.health })) };
}, machines);
const cardCounts = (list) => ({
  connected: String(list.filter((row) => row.kind === "active" && row.health === "online").length),
  saved: String(list.filter((row) => row.kind === "saved").length),
  unreachable: String(list.filter((row) => row.health === "offline" || row.health === "unknown").length),
});
// S2d: the pairing stepper inside the connection dialog, with its progress bar.
const stepper = (p) => p.eval(() => {
  const el = document.querySelector('dialog[open] [data-testid="s6-pair-stepper"]');
  if (!el) return null;
  const bar = el.querySelector(".hv-stepper__bar");
  return {
    steps: [...el.querySelectorAll(".hv-stepper__step")].map((li) => ({
      label: li.querySelector(".hv-stepper__label")?.textContent ?? "",
      state: li.dataset.state ?? "",
      current: li.getAttribute("aria-current"),
    })),
    now: bar?.getAttribute("aria-valuenow") ?? "",
    barHeight: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
  };
});
const assertCards = async (p, label) => {
  const drawn = await cards(p);
  const expected = cardCounts(drawn.rows);
  assert.ok(drawn.connected && drawn.saved && drawn.unreachable, `${label}: the three StatCards are drawn`);
  assert.deepEqual({ connected: drawn.connected.value, saved: drawn.saved.value, unreachable: drawn.unreachable.value }, expected,
    `${label}: the card numbers are the row counts they name`);
  for (const card of [drawn.connected, drawn.saved, drawn.unreachable]) {
    assert.equal(card.buttons, 1, `${label}: each card carries exactly one action`);
  }
  return drawn;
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
    // --- S2d: an empty roster is one sentence and one action, not a how-to-pair notice ---
    await openMachines(p);
    const emptyState = await p.eval((sel) => {
      const el = document.querySelector(`${sel} [data-testid="s6-empty"]`);
      return el ? { text: el.querySelector(".ui-estc__title")?.textContent ?? "", buttons: [...el.querySelectorAll("button")].map((b) => b.innerText.trim()) } : null;
    }, machines);
    assert.ok(emptyState, "the empty roster uses the kit EmptyState");
    assert.equal(emptyState.text, "No machine reported.", "the empty state is one sentence");
    assert.deepEqual(emptyState.buttons, ["Pair a device"], "and exactly one action: pair a device");
    assert.equal((await p.eval((sel) => document.querySelector(sel)?.innerText.includes("How to pair") ?? false, machines)), false,
      "the how-to-pair sentence is gone");
    await assertCards(p, "empty roster");
    // The Saved card's action (count 0) opens the pairing stepper itself.
    await p.eval(() => document.querySelector('[data-testid="s6-stat-saved"] button')?.click());
    await p.until(() => !!document.querySelector('dialog[open] [data-testid="s6-pair-stepper"]'), "the Saved card opens the stepper", 6000);
    const opened = await stepper(p);
    assert.equal(opened.steps.length, 3, "the stepper has three steps");
    assert.equal(opened.barHeight, 4, "the progress bar is 4 px");
    assert.deepEqual(opened.steps.map((step) => [step.state, step.current]),
      [["active", "step"], ["todo", null], ["todo", null]], "paste-code is the active first step");
    assert.equal(opened.now, "0", "nothing has progressed yet");
    await p.textClick("Close", "dialog[open] button");
    await modalClosed(p);

    await openPalette(p);
    const steps = [">", "c", "o", enter];
    for (const key of steps.slice(0, -1)) await p.key(key);
    // S2c: fuzzy ranking also floats weak matches, and "> " now includes the Views group; the
    // connection action (a word-start hit) still ranks first and Enter still opens it.
    assert.equal((await paletteRows(p))[0], "Configure host connection…", "action search puts the web connection dialog first");
    assert.ok(steps.length <= 4, "open the connection dialog in at most four keys");
    await p.key(steps.at(-1));
    pairKeys = steps.length;
    await p.until(() => document.querySelector('dialog[open] h2')?.textContent === "Host Connection", "palette opened the connection dialog");
    // S2d: the pairing form sits on the 560 rung of the dialog ladder (§5.4) — polled past the
    // open animation, which briefly scales the card.
    const dialogWidth = await p.until(() => {
      const panel = document.querySelector("dialog[open] .ui-dlgc__panel");
      if (!panel) return 0;
      const width = Math.round(panel.getBoundingClientRect().width);
      return width === 560 ? width : 0;
    }, "the connection dialog settles at 560 px", 6000);
    assert.equal(dialogWidth, 560, "the connection dialog is the 560 form rung");
    // S2d: no host is connected, so the dialog opens on the Gate preset with the stepper up.
    const openedFromPalette = await stepper(p);
    assert.equal(openedFromPalette.steps.length, 3, "the pairing stepper is on the dialog from the start");
    assert.deepEqual(openedFromPalette.steps.map((step) => step.state), ["active", "todo", "todo"], "step 1 is active before any code");
    await p.textClick("Cloud Gate", '[role="radio"]');
    await set(p, "Cloud Gate", cloud.endpoint);
    // A rejected code fails inside the step it stopped at, and "Try again" keeps the input.
    await set(p, "Gate account token", "not-the-owner-token");
    await p.textClick("Load hosts to pair");
    const failed = await p.until(() => {
      const el = document.querySelector('dialog[open] [data-testid="s6-pair-error"]');
      return el ? { alert: el.getAttribute("role"), lines: el.querySelectorAll("p").length,
        next: el.querySelector("button")?.textContent ?? "", what: el.innerText.split("\n")[0] } : null;
    }, "the pairing error state", 8000);
    assert.equal(failed.alert, "alert", "the error is an alert");
    assert.equal(failed.lines, 2, "three lines: what, why, and the next action");
    assert.equal(failed.next, "Try again", "the next action is Try again");
    assert.match(failed.what, /rejected the account token/, "the Gate's refusal is the first line");
    const kept = await p.eval(() => document.querySelector('dialog[open] input[type=password]')?.value ?? "");
    assert.equal(kept, "not-the-owner-token", "the code is still in the field after the failure");
    const failedStep = await stepper(p);
    assert.deepEqual(failedStep.steps.map((step) => step.state), ["active", "todo", "todo"], "the failure lands in the current step");
    let filled;
    cloud.loadOwner({ start(token) { filled = set(p, "Gate account token", token); } });
    await filled;
    await p.textClick("Load hosts to pair");
    await p.until(() => [...document.querySelectorAll("dialog[open] option")].some((e) => e.textContent.includes("Synthetic TUI")), "owner roster", 8000);
    const choosing = await stepper(p);
    assert.deepEqual(choosing.steps.map((step) => [step.state, step.current]),
      [["done", null], ["active", "step"], ["todo", null]], "the rooms list is the approve step");
    assert.equal(choosing.now, "50", "the bar is half way");
    await p.click('dialog[open] input[type=checkbox]');
    await p.textClick("Pair device");
    await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("Adapter ready. Refreshing host state."), "adapter hello", 10_000);
    const done = await stepper(p);
    assert.deepEqual(done.steps.map((step) => [step.state, step.current]),
      [["done", null], ["done", null], ["active", "step"]], "the done step is current");
    assert.equal(done.now, "100", "the bar is full");
    assert.equal(await p.eval(() => document.querySelector('dialog[open] [data-testid="s6-pair-device"]')?.textContent ?? ""),
      `Paired as ${savedName}.`, "the done step names the device");
    await p.textClick("Open Machines", "dialog[open] button");
    await modalClosed(p);
  }
  assert.equal(await savedCount(p), 1, "pairing remembered exactly one device");
  assert.equal(cloud.ownerLeaked(await surfaces(p)), false, "no owner token on any surface");

  // --- E01/E02: the connected host is drawn online, and it is the only live claim ---
  await openMachines(p);
  await waitForCloud(p);
  const live = await rows(p);
  const activeRow = live.find((row) => row.kind === "herdr" && row.path === "gate");
  assert.ok(activeRow, "the connected host has a row");
  assert.equal(activeRow?.health, "online", "a current inventory is what makes it online");
  assert.equal(live.filter((row) => row.kind === "herdr" && row.path === "gate").length, 1, "one host is connected at a time");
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

  // --- E09: the connected host cannot be hidden ---
  // Firefox 152: the pinned herdr row's menu offers Open details and Copy address,
  // not a disabled Hide button. Check the actual menu rather than the old inline control.
  await p.click(`${machines} tr[data-kind="herdr"] [data-testid="s6-row-menu"]`);
  const activeMenu = await p.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((b) => b.innerText.trim()));
  assert.ok(activeMenu.includes("Open details"), "the connected host menu is open");
  assert.equal(activeMenu.includes("Hide"), false, "the connected host cannot be hidden");
  await p.key("\uE00C");

  // --- E03/B18: host search must remember the selected host, not reuse the entry from connecting. ---
  await p.eval(() => localStorage.removeItem("herdview.pref.s6.recentHosts"));
  await openPalette(p);
  const type = (text) => typeInPalette(p, text);
  // Search for the host by the name the roster actually draws.
  const hostName = (await rows(p)).find((row) => row.kind === "herdr" && row.path === "gate")?.title ?? "";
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
  // Firefox 152: the saved row says Online while the Gate independently reports the host
  // present, and still labels its inventory Cached. Stop the host and recheck the Gate to
  // prove the cached inventory alone cannot keep that live claim.
  cloud.stopHost();
  await p.textClick("Check again", `${machines} button`);
  await p.until((sel) => document.querySelector(`${sel} tr[data-kind="saved"]`)?.dataset.health !== "online", "Gate reports the stopped host offline", 8000, machines);
  const offline = (await rows(p)).filter((row) => row.path !== "local");
  assert.equal(offline.length, 1, "only the saved Cloud host remains (the operator can still have a local bridge)");
  assert.equal(offline[0]?.kind, "saved");
  assert.notEqual(offline[0]?.health, "online", "a cache is never a live claim");
  assert.match(offline[0]?.text ?? "", /Last reported .* by this browser/, "the row labels when it was read");
  assert.match(offline[0]?.text ?? "", /Cached/, "and that it is a cache");
  assert.equal(offline.some((row) => row.kind === "active"), false, "no Cloud host is connected now");
  await cloud.startHost(false);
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
  // S2d: the card numbers still name the rows they count, and each card keeps one action.
  const twoSaved = await assertCards(p, "two saved hosts");
  assert.equal(twoSaved.saved.action, "Open first saved", "the Saved card opens the first saved host");
  assert.equal(twoSaved.connected.action, "Open Workbench", "the Connected card opens the Workbench");
  assert.equal(twoSaved.unreachable.action, "Check again", "the Unreachable card re-checks the host");
  // Firefox 152: saved rows expose Hide in their Actions menu, not as an inline button.
  await p.click(`${machines} tr[data-kind="saved"] [data-testid="s6-row-menu"]`);
  await p.textClick("Hide", '[role="menuitem"]');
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
  // --- §2.7 + S2d at 390 × 740: the table is CSS-hidden, the roster is kit Rows, no sideways scroll ---
  const phone = await browser.page(url, { width: 390, height: 740 });
  // The harness forces the coarse density the way the app will on a touch device (kit README).
  await phone.eval(() => { document.documentElement.dataset.touch = "1"; });
  await openMachines(phone);
  await phone.until((sel) => !!document.querySelector(`${sel} table`), "the phone table", 8000, machines);
  await assertSubtitle(phone);
  // F4 (§8.5): from the Workbench to the Machines view, counted as taps on the header menu.
  const f4 = await (async () => {
    await phone.click('button[aria-label="Herdview menu"]');
    await phone.textClick("Workbench", '[role="menuitem"]');
    await phone.until((sel) => !document.querySelector(sel), "workbench view", 6000, machines);
    let taps = 0;
    await phone.click('button[aria-label="Herdview menu"]');
    taps += 1;
    const items = await phone.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent?.trim() ?? ""));
    const direct = items.find((label) => label === "Go to Machines" || label === "Machines");
    if (direct) {
      await phone.textClick(direct, '[role="menuitem"]');
      taps += 1;
    } else {
      await phone.textClick("Command palette…", '[role="menuitem"]');
      taps += 1;
      await phone.until(() => !!document.querySelector('dialog[open] [role="option"]'), "palette open", 6000);
      await phone.textClick("Go to Machines", 'dialog[open] [role="option"]');
      taps += 1;
    }
    await phone.until((sel) => !!document.querySelector(sel), "machines view", 8000, machines);
    await phone.until(() => !document.querySelector("dialog[open]"), "palette closed", 6000);
    return { taps, direct: direct ?? null };
  })();
  assert.ok(f4.taps >= 1 && f4.taps <= 3,
    `F4 phone: Machines is reachable in ${f4.taps} taps (the shell offers no direct item: ${JSON.stringify(f4.direct)})`);
  await assertCards(phone, "phone");
  const phoneRows = await phone.eval((sel) => {
    const root = document.querySelector(sel);
    const tableRows = [...root.querySelectorAll("tr[data-kind]")];
    const list = [...root.querySelectorAll(".hv-s6-rows .hv-row")];
    const heights = list.map((row) => Math.round(row.getBoundingClientRect().height));
    const tops = list.map((row) => Math.round(row.getBoundingClientRect().top));
    const pitch = tops.slice(1).map((top, index) => top - tops[index]);
    const actions = [...root.querySelectorAll(".hv-s6-rows .hv-row__action")].map((el) => Math.round(el.getBoundingClientRect().width));
    // Blueprint §14 A4: on a touch frame a roster row's actions are on show without a hover, each a touch target.
    const actionsBox = [...root.querySelectorAll(".hv-s6-rows .hv-row__actions")].filter((el) => el.getClientRects().length > 0)
      .map((el) => ({ opacity: getComputedStyle(el).opacity, pointer: getComputedStyle(el).pointerEvents, buttons: [...el.querySelectorAll(".hv-row__action")].map((b) => Math.round(b.getBoundingClientRect().height)) }));
    return {
      visibleTr: tableRows.filter((tr) => tr.getClientRects().length > 0).length,
      tr: tableRows.length,
      rowCount: list.filter((row) => row.getClientRects().length > 0).length,
      heights,
      pitch,
      actions,
      actionsBox,
      states: list.map((row) => ({ glyph: !!row.querySelector(".hv-row__glyph"), meta: row.querySelector(".hv-row__meta")?.textContent ?? "" })),
    };
  }, machines);
  assert.equal(phoneRows.visibleTr, 0, "no table row is visible on a phone (CSS-hidden, not re-rendered)");
  assert.equal(phoneRows.tr, phoneRows.rowCount + phoneRows.visibleTr, "the same roster data is rendered once");
  assert.equal(phoneRows.rowCount, (await rows(phone)).length, "the phone draws one Row per roster row");
  assert.ok(phoneRows.actionsBox.length > 0, "phone: the roster rows carry actions");
  for (const box of phoneRows.actionsBox) {
    assert.equal(box.opacity, "1", `phone (touch): a row's actions show without a hover, got ${JSON.stringify(box)}`);
    assert.equal(box.pointer, "auto", `phone (touch): a row's actions take taps, got ${JSON.stringify(box)}`);
    assert.ok(box.buttons.every((h) => h >= 40), `phone (touch): each row action is a touch-sized target, got ${JSON.stringify(box)}`);
  }
  assert.ok(phoneRows.heights.length > 0 && phoneRows.heights.every((h) => h === 40),
    `phone rows sit on the 40 px line: ${JSON.stringify(phoneRows.heights)}`);
  assert.ok(phoneRows.pitch.length > 0 && phoneRows.pitch.every((value) => value >= 44),
    `the 40 px rows keep a ≥ 44 px pitch: ${JSON.stringify(phoneRows.pitch)}`);
  assert.ok(phoneRows.actions.length > 0 && phoneRows.actions.every((width) => width >= 44),
    `row actions hit the 44 px target: ${JSON.stringify(phoneRows.actions)}`);
  assert.ok(phoneRows.states.every((state) => state.glyph && state.meta.length > 0),
    "each phone row carries the status glyph and its word");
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
  assert.equal(phoneView.overflow, 0, "the phone roster fits 390 px");
  // S2d: at ≤ 560 px every state of the connection dialog is a Sheet (§5.4), stepper included.
  if (!operator) {
    await phone.click('button[aria-label="Herdview menu"]');
    await phone.textClick("Pair a device", '[role="menuitem"]');
    await phone.until(() => !!document.querySelector("dialog[open]"), "the pairing sheet opens", 6000);
    const sheet = await phone.eval(() => {
      const dlg = document.querySelector("dialog[open]");
      const panel = dlg?.querySelector(".ui-dlgc__panel");
      return {
        sheet: dlg?.classList.contains("hv-sheet") ?? false,
        height: panel ? Math.round(panel.getBoundingClientRect().height) : 0,
        stepper: !!dlg?.querySelector('[data-testid="s6-pair-stepper"]'),
        steps: dlg ? [...dlg.querySelectorAll(".hv-stepper__step")].length : 0,
      };
    });
    assert.equal(sheet.sheet, true, "the connection dialog is a Sheet at 390 px");
    assert.ok(Math.abs(sheet.height - Math.round(740 * 0.7)) <= 2, `the sheet is 70dvh high (got ${sheet.height}px)`);
    assert.equal(sheet.stepper, true, "the pairing stepper rides the sheet");
    assert.equal(sheet.steps, 3, "with all three steps");
    await phone.textClick("Close", "dialog[open] button");
    await phone.until(() => !document.querySelector("dialog[open]"), "the sheet closed", 6000);
  }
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
  console.log(`Firefox ${browser.ver} (${operator ? "operator" : "web"}, 1440×900 + 390×740): Machines roster (E01/E02), connection line and path (D07/E11), check again, pane filter and default runtime (E13), hide guard plus hide/reorder (E09), palette host search and Recent (E03/B18), cached label after disconnect, no token or secret rendered; ${pairKeys} keys from palette to ${operator ? "saved host connection" : "Host Connection dialog"}, ${reconnectKeys} keys to reconnect; S2d: 3 StatCards with row-count numbers and one action each, phone roster is 40 px kit Rows (0 visible tr, ≥ 44 pitch and action targets), ${operator ? "no pairing UI (operator)" : "3-step pairing stepper with 4 px bar, error retry keeps the code, paired names the device, dialog is a 70dvh Sheet at 390 px"}, F4 phone ${f4.taps} taps${f4.direct ? " (direct menu item)" : " (no direct menu item; via palette)"}`);
} finally {
  await browser?.close();
  bridge.close();
  await cloud.close();
}
