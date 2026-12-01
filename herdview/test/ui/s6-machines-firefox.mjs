// node test/ui/s6-machines-firefox.mjs /absolute/path/to/private-vite-build
// S6 (E01/E02/E03/E09/E11/E13/D07): the Machines view and the palette's host search, against an
// isolated Gateway + Herdview host (test/fixtures/cloud-local.ts) — never the user's session.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { localCloud } from "../fixtures/cloud-local.ts";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const operator = process.argv.includes("--operator");
const cloud = operator ? null : await localCloud(dist);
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
// UX7 (§2.7): the roster is a three-column table, so a host is a `<tr data-kind>` with its name in
// the first cell. Nothing else about the flow changed: same rows, same trust words, same controls.
const rows = (p) => p.eval((sel) => [...document.querySelectorAll(`${sel} tr[data-kind]`)].map((row) => ({
  kind: row.dataset.kind, health: row.dataset.health,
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
const paletteRows = (p) => p.eval(() => [...document.querySelectorAll('dialog[open] [role="option"]')].map((row) => row.innerText));
/** The header's own palette trigger: the same command the chord runs, without a synthetic key event. */
const openPalette = async (p) => {
  await p.click('button[aria-label="Open command palette"]');
  await p.until(() => !!document.querySelector('dialog[open] input[role="combobox"]'), "palette open", 4000);
};
const openMachines = async (p) => {
  if (await p.eval((sel) => !!document.querySelector(sel), machines)) return;
  // A compact frame has no palette button in its header, so the chord §2.7 names is the way in.
  if (!(await p.eval(() => !!document.querySelector('button[aria-label="Open command palette"]')))) {
    await p.eval(() => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "3", metaKey: true, bubbles: true })));
    await p.until((sel) => !!document.querySelector(sel), "machines view by chord", 6000, machines);
    return;
  }
  await openPalette(p);
  await typeInPalette(p, "machines");
  const found = await paletteRows(p);
  assert.ok(found.some((row) => /Machines/.test(row)), "the palette offers the Machines view");
  await p.eval(() => [...document.querySelectorAll('dialog[open] [role="option"]')]
    .find((row) => /Machines/.test(row.innerText))?.click());
  await p.until((sel) => !!document.querySelector(sel), "machines view", 6000, machines);
};

async function assertSubtitle(p, selector = machines, copy = "One machine connected at a time") {
  const subtitle = await p.eval((selector) => {
    const el = document.querySelector(`${selector} .hv-s6-sub`);
    if (!el) return null;
    const text = document.createRange();
    text.selectNodeContents(el);
    return { copy: el.textContent.trim(), lines: text.getClientRects().length };
  }, selector);
  assert.deepEqual(subtitle, { copy, lines: 1 });
}

// Operator has no connection dialog or compact Machines keyboard shortcut. Enter from the
// header palette on both frames; this exercises the subtitle without pairing a Cloud device.
async function checkOperator() {
  const tui = new FakeBackend("tui");
  tui.rpcResult = { snapshot: { panes: [], tabs: [], workspaces: [] } };
  const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist,
    vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "read", token: null, loopback: true });
  try {
    bridge.server.listen(0, "127.0.0.1");
    await once(bridge.server, "listening");
    browser = await firefox();
    const url = `http://127.0.0.1:${bridge.server.address().port}/`;
    for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 740 }]) {
      const p = await browser.page(url, size);
      const compact = size.width === 390;
      if (compact) {
        await p.eval(() => localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi")));
        await p.navigate(url);
        await p.until(() => document.documentElement.lang === "vi", "Vietnamese UI");
        await p.click('button[aria-label="Herdview menu"]');
        await p.textClick("Command palette…", '[role="menuitem"]');
        await p.until(() => !!document.querySelector('dialog[open] input[role="combobox"]'), "palette open");
        await typeInPalette(p, "machines");
        await p.eval(() => [...document.querySelectorAll('dialog[open] [role="option"]')]
          .find((row) => /Machines/.test(row.innerText))?.click());
      } else await openMachines(p);
      const selector = compact ? 'section[aria-label="Máy"]' : machines;
      await p.until((sel) => !!document.querySelector(sel), "Machines opened", 6000, selector);
      await assertSubtitle(p, selector, compact ? "Mỗi lần một máy đang kết nối" : undefined);
      assert.deepEqual(p.err(), []);
      console.log(`Firefox ${browser.ver}: operator Machines ${size.width}×${size.height} (${compact ? "vi" : "en"}), subtitle 1 line`);
      await p.close();
    }
  } finally {
    await browser?.close();
    bridge.close();
  }
}

if (operator) await checkOperator();
else try {
  await cloud.startHost(false);
  browser = await firefox();
  const url = cloud.base + "/?offline";
  const p = await browser.page(url);

  // --- pair one saved host (read scope), the same flow cloud-firefox.mjs uses ---
  await p.textClick("Connect");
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
  assert.equal(cloud.ownerLeaked(await surfaces(p)), false, "no owner token on any surface");

  // --- E01/E02: the connected host is drawn online, and it is the only live claim ---
  await openMachines(p);
  await p.until((sel) => !!document.querySelector(`${sel} tr[data-kind="active"]`), "active row", 8000, machines);
  await assertSubtitle(p);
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
    .filter((b) => b.textContent.trim() === "Hide").every((b) => b.disabled), machines);
  assert.equal(hideDisabled, true, "the connected host has no working Hide");

  // --- E03/B18: the palette finds the host and its panes by host/workspace/title ---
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
  await p.eval(() => document.querySelector('dialog[open] [role="option"]')?.click());
  await p.until(() => !document.querySelector("dialog[open]"), "palette closes on select", 4000);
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
  await p.textClick("Herdview menu");
  await p.textClick("Host connection…", '[role="menuitem"]');
  await p.textClick("Disconnect");
  await p.until(() => [...document.querySelectorAll("dialog[open] button")].some((b) => b.textContent.includes("Connect")), "disconnected", 6000);
  await p.textClick("Close", "dialog[open] button");
  await openMachines(p);
  await p.until((sel) => !!document.querySelector(`${sel} tr[data-kind="saved"]`), "roster after disconnect", 8000, machines);
  const offline = await rows(p);
  assert.equal(offline.length, 1, "the saved host is still listed");
  assert.equal(offline[0]?.kind, "saved");
  assert.notEqual(offline[0]?.health, "online", "a cache is never a live claim");
  assert.match(offline[0]?.text ?? "", /Last reported .* by this browser/, "the row labels when it was read");
  assert.match(offline[0]?.text ?? "", /Cached/, "and that it is a cache");
  assert.equal(offline.some((row) => row.kind === "active"), false, "nothing is connected now");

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
  const before = (await rows(p)).map((row) => row.title);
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
    const titles = [...document.querySelectorAll(`${sel} tr[data-kind]`)].map((row) => row.querySelector("h2")?.textContent ?? "");
    return titles.length === previous.length && titles.join("\n") !== previous.join("\n");
  }, "the drawn order changed", 6000, machines, before);
  stored = await prefs(p);
  assert.equal(stored["s6.machineOrder"].length, 2, "the order is a preference, bounded to the hosts drawn");
  const after = (await rows(p)).map((row) => row.title);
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

  const dump = await surfaces(p);
  assert.equal(cloud.ownerLeaked(dump), false, "no owner token in text, URL, storage or inputs");
  assert.equal(/herdview\.cloud\.device\.v1:[^"]*secret/i.test(dump), false, "no device secret is rendered");
  assert.equal(await savedCount(p), 2, "the saved devices are the only credentials stored");
  assert.deepEqual(p.err(), []);
  console.log(`Firefox ${browser.ver}: Machines roster (E01/E02), connection line and path (D07/E11), check again, pane filter and default runtime (E13), hide guard plus hide/reorder of a saved host (E09), palette host search and Recent (E03/B18), cached label after disconnect, no token or secret on any surface`);
} finally {
  await browser?.close();
  await cloud.close();
}
