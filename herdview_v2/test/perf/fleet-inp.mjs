// INP on a large fleet (O8-3f): four synthetic Herdr hosts of 250 panes each (1 000 panes) behind one
// loopback Cloud Gate, driven by a private headless Chrome over CDP (./chrome.mjs). The interactions
// are the ones the SDD's budget names — a character typed into the Explorer's filter field, a pane row
// clicked in the rail, a host row collapsed/expanded, the view switched Explorer ↔ Machines — and every
// sample is the `duration` of the `PerformanceEventTiming` entry the browser itself emits for that
// event (16 ms, counted apart, when the browser emits none: below its threshold).
//
// Read-only on the app: no product file is touched, nothing is written to `herdview/dist`, and the
// fixture is synthetic — each host answers `session.snapshot` from one table and `pane.read` from one
// line, exactly like test/ui/fleet-firefox.mjs's `coreOf`. The Gate is the loopback fixture of
// test/fixtures/cloud-local.ts; the four devices are paired through its own `pair.begin` with the
// fixture account token (captured from `loadOwner`, never printed, never stored outside the throwaway
// Chrome profile) and the page boots the fleet from those saved devices.
//
//   node test/perf/fleet-inp.mjs <build-dir> [--fleet 4x250] [--samples 30] [--sessions 3] [--out <dir>]
//   node test/perf/fleet-inp.mjs <build-dir> --fleet 1x50 --samples 2 --sessions 1   # smoke
//
// raw.json gets `profile.browser`, `profile.fleet`, `loadavg` per session and `targets.inp`; summary.md
// carries the per-type percentiles against the budget (INP p75 ≤ 200 ms) and the rail's mutation count.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { HerdviewCore } from "../../adapter/core.ts";
import { FakeBackend } from "../helpers.ts";
import { localCloud } from "../fixtures/cloud-local.ts";
import { chrome } from "./chrome.mjs";
import { finish } from "./gates.mjs";

const loadavg = () => { try { return readFileSync("/proc/loadavg", "utf8").trim(); } catch { return null; } };

/** One host whose Herdr TUI reports `panes` panes in one Space and one tab; every read answers from this table. */
export function syntheticHost(tag, label, panes) {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  const all = panes.map((pane, index) => ({ ...pane, workspace_id: `${tag}w`, tab_id: `${tag}t` }));
  const log = { text: `[${tag}] boot\r\n$ ` };
  const state = { snapshotReads: 0, paneReads: 0, log };
  tui.rpc = (method, params, scope) => {
    tui.rpcError = null;
    if (method === "session.snapshot") {
      state.snapshotReads++;
      tui.rpcResult = { snapshot: {
        focused_pane_id: all[0]?.pane_id, panes: all, workspaces: [{ workspace_id: `${tag}w`, label }],
        tabs: [{ workspace_id: `${tag}w`, tab_id: `${tag}t`, label: `${tag} tab` }],
      } };
    } else if (method === "pane.read") {
      state.paneReads++;
      // One pane of the host carries the "log": its text is what the test flips 5 times a second.
      tui.rpcResult = params?.pane_id === all[0]?.pane_id ? { text: log.text } : { text: `[${tag}] ${params?.pane_id ?? ""}\r\n$ ` };
    } else if (method === "terminal.list") {
      tui.rpcResult = { terminals: [] };
    } else tui.rpcResult = {};
    return rpc(method, params, scope);
  };
  return { tag, core: new HerdviewCore({ backends: [tui] }), state, panes: all };
}

/** `--fleet 4x250` → 4 hosts × 250 panes; `1x50` → the comparison size. */
export function parseFleet(spec) {
  const match = /^(\d+)x(\d+)$/.exec(String(spec ?? ""));
  if (!match) throw new Error(`--fleet wants HOSTSxPANES (e.g. 4x250), got ${JSON.stringify(spec)}`);
  const hosts = Number(match[1]);
  const panes = Number(match[2]);
  if (!(hosts >= 1 && hosts <= 8) || !(panes >= 1 && panes <= 2000)) throw new Error(`--fleet out of bounds: ${spec}`);
  return { hosts, panes };
}

/**
 * Pair `count` devices on the fixture Gate, one per room, over the Gate's own websocket protocol
 * (`hello` with the account token, then `pair.begin`), the same grant the app's connection dialog
 * gets. The owner token comes straight from the fixture (`loadOwner`) — this function never logs,
 * returns or writes it; only the device secrets go into the throwaway Chrome profile that uses them.
 */
async function pairDevices(cloud, rooms, { scope = "read" } = {}) {
  let owner = null;
  cloud.loadOwner({ start(token) { owner = token; } });
  if (!owner) throw new Error("the loopback Gate did not hand its account token to loadOwner");
  const devices = [];
  for (const [index, room] of rooms.entries()) {
    const name = `perf-chrome-${index + 1}`;
    const socket = new WebSocket(cloud.endpoint);
    const granted = await new Promise((resolve_, reject) => {
      const timer = setTimeout(() => reject(new Error(`pair.begin on ${room.name} timed out`)), 15_000);
      socket.onopen = () => socket.send(JSON.stringify({ v: 1, t: "hello", accountToken: owner }));
      socket.onerror = () => { clearTimeout(timer); reject(new Error(`Gate websocket error while pairing ${room.name}`)); };
      socket.onclose = () => { /* after a grant the socket may close; the promise settles below */ };
      socket.onmessage = (event) => {
        const message = JSON.parse(String(event.data));
        if (message.t === "hello") socket.send(JSON.stringify({ v: 1, t: "pair.begin", roomId: room.roomId, name, scope }));
        else if (message.t === "pair.granted") { clearTimeout(timer); resolve_({ ...message.device, deviceSecret: message.deviceSecret }); }
        else if (message.t === "pair.denied") { clearTimeout(timer); reject(new Error(`pair.begin denied on ${room.name}: ${message.reason}`)); }
        else if (message.t === "error" || message.t === "fail") { clearTimeout(timer); reject(new Error(`pair.begin refused on ${room.name}: ${message.code ?? message.t}`)); }
      };
    });
    socket.close();
    devices.push({ gate: cloud.endpoint, id: granted.id, roomId: granted.roomId, name: granted.name, roomName: room.name, scope: granted.scope ?? scope, secret: granted.deviceSecret });
  }
  owner = null;
  return devices;
}

/** The saved-device entries the fleet boots from (src/lib/client/cloudCredentials.ts `remember`). */
function deviceEntry(device) {
  const gate = new URL(device.gate).href;
  return {
    key: `herdview.cloud.device.v1:${encodeURIComponent(gate)}:${encodeURIComponent(device.id)}`,
    value: JSON.stringify({ gate, id: device.id, roomId: device.roomId, name: device.name, roomName: device.roomName, scope: device.scope, secret: device.secret }),
  };
}

/** Write the devices (and the first-run flags) on the app's origin, then load the app itself. The URL
 *  carries no `?offline`: that flag turns the cloud doors off (the suite would measure an empty rail). */
async function openFleet(page, cloud, devices) {
  await page.navigate(`${cloud.base}/icon-192.png`); // an image document: storage is writable, no app boots
  await page.eval((entries, gate) => {
    for (const { key, value } of entries) localStorage.setItem(key, value);
    localStorage.setItem("herdview.pref.s8.guideDone", "true");
    localStorage.setItem("herdview.pref.s8.tipsDone", "true");
    return localStorage.length > 0 && !document.querySelector("script");
  }, devices.map(deviceEntry), cloud.base);
  await page.navigate(`${cloud.base}/`);
  return page;
}

/** The in-page observer: every PerformanceEventTiming entry in arrival order, plus long tasks, plus a
 *  count of the real events the page received (so a zero-entry sample reads as "fast", not as silence). */
const INSTALL = () => {
  if (window.__inp) return true;
  const state = { e: [], n: 0, longtask: 0, supported: null, mo: null };
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        // The interactionId is what ties the entries of one gesture together: a key press produces
        // keydown/keypress/beforeinput/input/keyup with one shared id, and the cost a user feels is the
        // slowest of them, not the one that happens to be called `keyup`.
        state.e.push({ name: entry.name, duration: entry.duration, startTime: entry.startTime, interactionId: entry.interactionId ?? 0 });
        state.n++;
      }
    }).observe({ type: "event", durationThreshold: 16, buffered: false });
    state.supported = true;
  } catch (error) { state.supported = String(error); }
  try {
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) state.longtask += entry.duration; }).observe({ entryTypes: ["longtask"] });
  } catch { /* no longtask support: lastEvent stays null */ }
  // The page's own event count: a sample with no entry is "below 16 ms", not "nothing happened".
  state.counts = { pointerdown: 0, pointerup: 0, click: 0, keydown: 0, keypress: 0, keyup: 0, beforeinput: 0, input: 0 };
  for (const type of Object.keys(state.counts)) window.addEventListener(type, () => { state.counts[type]++; }, { capture: true, passive: true });
  window.__inp = {
    state,
    reset: () => { state.longtask = 0; },
    /** Mutations under the rail, grouped by the row they happen in: the log test's whole evidence. */
    watchRail: () => {
      const root = document.querySelector('[data-testid="x4-explorer"]');
      if (!root) return false;
      state.mo?.disconnect();
      state.muts = [];
      state.mo = new MutationObserver((records) => {
        for (const record of records) {
          const el = record.target.nodeType === 1 ? record.target : record.target.parentElement;
          const row = el?.closest?.('[role="treeitem"], [data-testid="x4-machine-row"]');
          state.muts.push({ type: record.type, attr: record.attributeName ?? null, inRow: row?.getAttribute("data-id") ?? row?.textContent?.slice(0, 24) ?? null });
        }
      });
      state.mo.observe(root, { childList: true, subtree: true, attributes: true, characterData: true });
      return true;
    },
    /** The same counter on the pane's own body: the positive control for `watchRail`'s zero. */
    watchPane: () => {
      const body = document.querySelector(".hv-pane .xterm-rows");
      if (!body) return false;
      state.paneMuts = 0;
      state.paneText = [];
      state.paneMo = new MutationObserver(() => { state.paneMuts++; });
      state.paneMo.observe(body, { childList: true, subtree: true, characterData: true });
      return true;
    },
  };
  return true;
};

/** p50 only at n ≥ 5, p75 at n ≥ 5, p95 at n ≥ 20 — nearest-rank, as README.md defines it. */
export function percentiles(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const pick = (q) => v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)];
  return { n: v.length, p50: Math.round(pick(0.5) * 10) / 10, p75: Math.round(pick(0.75) * 10) / 10, p95: Math.round(pick(0.95) * 10) / 10, max: Math.round(v[v.length - 1] * 10) / 10, samples: v.map((x) => Math.round(x * 10) / 10) };
}

/** The entries one gesture can produce, the families the sample is the max over. */
const KEY_EVENTS = ["keydown", "keypress", "beforeinput", "input", "keyup"];
const CLICK_EVENTS = ["pointerdown", "pointerup", "click"];

const FILTER_BUTTON = 'button[aria-label="Filter panes"]';
const SEARCH_FIELD = 'input[aria-label="Filter panes"]';

/** One fleet of `hosts × panes` synthetic hosts, one Chrome page, the four interactions measured. */
async function session(page, { hosts, panes, samples, base, statesByTag, log }) {
  const record = { fleet: `${hosts}x${panes}`, loadavg: loadavg(), started: new Date().toISOString() };
  await page.navigate(`${base}/`);
  await page.until(INSTALL, "observer", 10_000);
  // Every host's tree draws its panes: 4 hosts × 250 panes = 1 000 treeitems (and the hc root is dropped by `embedded`).
  const expected = hosts * panes;
  // Pane rows plus one Space row per host; the local host's own tree draws whatever the fixture's core has.
  const drew = await page.until((n) => document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]').length >= n, `${expected} pane rows`, 60_000, expected).catch(() => null);
  const rows = await page.eval(() => ({
    treeitems: document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]').length,
    panes: document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"][data-id^="tui:"]').length,
    spaces: document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"][data-id^="ws:"]').length,
    machineRows: document.querySelectorAll('[data-testid="x4-machine-row"]').length,
    trees: document.querySelectorAll('[data-testid="s5-tree"]').length,
  }));
  record.rows = rows;
  if (rows.panes < expected) record.missingPanes = `${rows.panes} of ${expected} pane rows`;
  if (rows.spaces < hosts) record.missingSpaces = `${rows.spaces} of ${hosts} space rows`;
  // The long tasks of building the rail belong to the mount, not to an interaction: keep them apart
  // and start the interaction window from zero.
  record.mountLongtaskMs = await page.eval(() => Math.round(window.__inp.state.longtask * 10) / 10);
  await page.eval(() => window.__inp.reset());

  /**
   * One sample = the **largest** duration among the PerformanceEventTiming entries that share one
   * `interactionId`, for the gesture just sent. A key press is not its `keyup`: the input handler and the
   * 1 000-row re-render sit in `keydown`/`input`, and taking `keyup` alone reports the cheapest entry of
   * the gesture (measured here: keyup p75 48 vs keydown p75 72). A click likewise spans
   * pointerdown/pointerup/click. The event that carried the max is kept in `slowest`, so the number can be
   * read against the entry it came from.
   *
   * `events` is the family the gesture may produce; the sample's `received` is how many of those the page
   * actually saw, so a 16 ms sample still distinguishes "fast" from "nothing happened".
   */
  const take = async (events, send) => {
    const from = await page.eval(() => window.__inp.state.n);
    const countsFrom = await page.eval((names) => Object.fromEntries(names.map((n) => [n, window.__inp.state.counts[n] ?? 0])), events);
    const t0 = Date.now();
    await send();
    const family = new Set(events);
    // The gesture's own end: `keyup` for a key press, `click` for a pointer press. Waiting for it is what
    // keeps one gesture in one sample — an entry list read the moment the first entry lands splits a
    // click across two samples (the pointerdown read alone, then its pointerup/click in the next window),
    // which shows up as alternating fast/slow samples on the same interaction.
    const terminal = events[events.length - 1];
    let lastCount = -1;
    let quietSince = null;
    for (;;) {
      const state = await page.eval((names) => ({ entries: window.__inp.state.e.length, counts: Object.fromEntries(names.map((n) => [n, window.__inp.state.counts[n] ?? 0])) }), events);
      const ended = state.counts[terminal] > (countsFrom[terminal] ?? 0);
      // Delivery of the entries themselves lags the events: a short quiet period after the terminal event
      // is the only way to know the gesture's whole entry set has arrived.
      if (state.entries === lastCount) quietSince ??= Date.now();
      else { quietSince = null; lastCount = state.entries; }
      const settled = ended && quietSince !== null && Date.now() - quietSince >= 120;
      if (settled || Date.now() - t0 > 2000) {
        const window_ = await page.eval((index, names) => {
          const list = window.__inp.state.e;
          const byId = new Map();
          const byName = {};
          for (let i = index; i < list.length; i++) {
            const entry = list[i];
            if (!names.includes(entry.name)) continue;
            if (byName[entry.name] == null || entry.duration > byName[entry.name]) byName[entry.name] = entry.duration;
            if (!entry.interactionId) continue;
            const seen = byId.get(entry.interactionId);
            if (!seen || entry.duration > seen.duration) byId.set(entry.interactionId, entry);
          }
          return {
            groups: [...byId.values()].map((hit) => ({ duration: hit.duration, eventName: hit.name, interactionId: hit.interactionId })),
            byName,
          };
        }, from, events);
        const received = events.reduce((total, n) => total + ((state.counts[n] ?? 0) - (countsFrom[n] ?? 0)), 0);
        // Per-name counts of what the page saw for this gesture — the family's own shape, independent of the
        // 16 ms threshold: a key press that never produced a `keydown` was sampled from the wrong family.
        const counts = Object.fromEntries(events.map((n) => [n, (state.counts[n] ?? 0) - (countsFrom[n] ?? 0)]));
        // One gesture owns one interactionId: the group that carries the terminal event is this sample's,
        // and every other group in the window belongs to a neighbour and is dropped rather than merged.
        if (window_.groups.length) {
          const mine = window_.groups.length === 1 ? window_.groups[0] : (window_.groups.find((hit) => hit.eventName === terminal) ?? window_.groups.reduce((a, b) => (b.duration > a.duration ? b : a)));
          if (!settled) mine.split = `cửa sổ không lắng trong 2 s (${window_.groups.length} interactionId)`;
          return {
            duration: Math.round(mine.duration * 10) / 10,
            slowest: mine.eventName,
            byEntry: Object.fromEntries(Object.entries(window_.byName).map(([n, d]) => [n, Math.round(d * 10) / 10])),
            entries: window_.groups.length,
            interactionId: mine.interactionId,
            received,
            counts,
            waited: Date.now() - t0,
          };
        }
        return { duration: 16, belowThreshold: true, entries: 0, counts, byEntry: Object.fromEntries(Object.entries(window_.byName).map(([n, d]) => [n, Math.round(d * 10) / 10])), received, waited: Date.now() - t0 };
      }
      await delay(10);
    }
  };

  // (a) one character typed into the Explorer's filter field; cleared every ten keys (a clear is not a sample).
  const already = await page.eval((field) => !!document.querySelector(field), SEARCH_FIELD);
  if (!already) await page.click(FILTER_BUTTON); // the Explorer's search toggle (a real pointer press)
  if (!(await page.eval((field) => !!document.querySelector(field), SEARCH_FIELD))) throw new Error("no visible Explorer filter field");
  await page.until((field) => !!document.querySelector(field), "filter field", 5000, SEARCH_FIELD);
  await page.click(SEARCH_FIELD);
  record.filterOpened = true;
  record.typing = [];
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  for (let i = 0; i < samples; i++) {
    const ch = alphabet[i % alphabet.length];
    record.typing.push(await take(KEY_EVENTS, async () => { await page.press(ch); }));
    if ((i + 1) % 10 === 0) {
      await page.eval((field) => {
        const input = document.querySelector(field);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        const clear = input.parentElement?.querySelector('button[aria-label*="lear"], button[title*="lear"]');
        clear?.click();
        return input.value === "";
      }, SEARCH_FIELD);
      await delay(120);
    }
  }
  // Close the field again so the rail is back to its normal height for the row clicks.
  await page.eval((button) => { [...document.querySelectorAll(button)].find((node) => node.getClientRects().length > 0)?.click(); }, FILTER_BUTTON);
  await delay(200);
  record.treeitemsAfterFilter = await page.eval(() => document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]').length);

  // (b) a pane row in the rail: click opens it in the Workbench, the next host's pane replaces it (the
  // old frame is unmounted — the "close" half). Both clicks are samples of the same event type.
  record.paneClick = [];
  const paneRows = async () => page.eval(() => [...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')]
    .filter((node) => (node.getAttribute("data-id") ?? "").startsWith("tui:")).map((node) => node.getAttribute("data-id")));
  const ids = await paneRows();
  record.paneIds = { count: ids.length, first: ids.slice(0, 3) };
  if (ids.length < 2) throw new Error("the rail drew fewer than two pane rows");
  for (let i = 0; i < samples; i++) {
    const id = ids[i % ids.length];
    record.paneClick.push(await take(CLICK_EVENTS, async () => { await page.click(`[data-testid="s5-tree"] [role="treeitem"][data-id="${id}"]`); }));
    await delay(60);
  }
  record.openedPane = await page.eval(() => document.querySelector('[role="treeitem"][aria-selected="true"]')?.getAttribute("data-id") ?? null);

  // (c) a host row: its tree collapses and opens again.
  record.hostClick = [];
  const hostRows = await page.eval(() => [...document.querySelectorAll('[data-testid="x4-machine-row"]')].length);
  record.hostRows = hostRows;
  if (hostRows < hosts + 1) record.missingHosts = `${hostRows} rows for ${hosts} fleet hosts + the local line`;
  for (let i = 0; i < samples; i++) {
    // Alternating: click a host row whose tree is open (collapse) and one that is closed (expand) —
    // one real pointer click each, at the row's own toggle.
    const wantOpen = i % 2 === 1;
    record.hostClick.push(await take(CLICK_EVENTS, async () => {
      await page.clickFound((shouldBeOpen) => {
        const rows = [...document.querySelectorAll('[data-testid="x4-machine-row"]')].filter((node) => node.getAttribute("data-kind") === "herdr");
        // The local line has no backend and takes no tree; every synthetic host's row is a herdr one.
        const toggle = rows.map((node) => node.querySelector(".hv-x4-machine__toggle")).find((node) => node && node.getAttribute("aria-expanded") === String(!shouldBeOpen));
        if (!toggle) return null;
        toggle.scrollIntoView({ block: "nearest", inline: "nearest" });
        const box = toggle.getBoundingClientRect();
        return { x: box.left + Math.min(box.width / 2, 40), y: box.top + box.height / 2 };
      }, wantOpen);
    }));
    await delay(80);
  }

  // (d) the view switch: Explorer (Workbench) ↔ Machines, both directions. The two directions are kept
  // apart: leaving Workbench mounts the fleet view (its own first paint), coming back re-mounts the
  // workbench. Pooling them would report the mean of two different interactions, so each carries the
  // direction that produced it and the summary reads them as two rows.
  record.viewClick = [];
  for (let i = 0; i < samples; i++) {
    const target = i % 2 === 0 ? "Machines" : "Workbench";
    const sample = await take(CLICK_EVENTS, async () => {
      await page.clickFound((label) => {
        const option = [...document.querySelectorAll('[aria-label="Primary view"] [role="radio"], [aria-label="Primary view"] button')]
          .find((el) => el.textContent.trim() === label && el.getClientRects().length > 0);
        if (!option) return null;
        const box = option.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }, target);
    });
    record.viewClick.push({ ...sample, to: target });
    await delay(120);
  }
  await page.eval(() => { [...document.querySelectorAll('[aria-label="Primary view"] [role="radio"], [aria-label="Primary view"] button')].find((el) => el.textContent.trim() === "Workbench")?.click(); });
  await delay(300);

  // The rail must not redraw while one pane's log changes and the inventory does not.
  record.railLog = await railLog(page, { statesByTag });
  record.longtaskMs = await page.eval(() => Math.round(window.__inp.state.longtask * 10) / 10);
  record.pageErrors = page.err().slice(0, 5);
  record.finished = new Date().toISOString();
  if (log) log(`  ${record.fleet}: ${record.rows.treeitems} treeitems, ${record.rows.machineRows} host rows, ${record.hostRows} expandable`);
  return record;
}

/**
 * The "rail does not redraw" check: the first pane of the first host is selected (its view is on
 * screen and polls `pane.read`), then for 10 s that pane's text changes 5 times a second while the
 * inventory (the snapshot) does not change. Every mutation under the Explorer rail is counted; the
 * ones inside that pane's own row are the only ones allowed.
 */
async function railLog(page, { statesByTag }) {
  const firstPane = await page.eval(() => [...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')]
    .find((node) => (node.getAttribute("data-id") ?? "").startsWith("tui:"))?.getAttribute("data-id") ?? null);
  if (!firstPane) return { skipped: "no pane row to select" };
  // The pane the rail draws first belongs to whichever host the fleet made active: its tag (`tui:<tag>p<n>`)
  // names the host whose `pane.read` this test must change. Writing another host's log would leave the
  // measured pane untouched and a zero mutation count would prove nothing.
  const tag = /^tui:(h\d+)p\d+$/.exec(firstPane)?.[1] ?? null;
  const logState = tag ? statesByTag?.get(tag) : null;
  if (!logState) return { skipped: `no host state for pane ${firstPane}` };  await page.click(`[data-testid="s5-tree"] [role="treeitem"][data-id="${firstPane}"]`);
  await delay(800); // let the view mount and start polling
  const armed = await page.eval(() => window.__inp.watchRail() && window.__inp.watchPane());
  // Baseline for the "did any host row change state inside the window" law, taken after the settle.
  await page.eval(() => {
    const state = {};
    for (const dot of document.querySelectorAll('[data-testid="x4-explorer"] .hv-x4-dot')) {
      const row = dot.closest('[data-testid="x4-machine-row"]');
      state[(row?.textContent ?? "").trim().slice(0, 24)] = dot.getAttribute("data-state");
    }
    window.__inp.state.dotState = state;
  });
  if (!armed) return { skipped: "no [data-testid=x4-explorer]/.xterm-rows in the page" };
  // A clean window: a host row that goes connecting → offline repaints the whole rail (row + banner +
  // the dot's SVG animation) and every mutation it draws would be booked against the log. So wait until
  // no dot is mid-connect, then re-check during the window; a row that changes `data-state` inside the
  // window makes the reading un-conclusive rather than a pass or a fail.
  const settledAt = await settleDots(page, 30_000);
  if (!settledAt.settled) return { skipped: `rail không lắng trong ${settledAt.waitedMs} ms: còn ${settledAt.pending} dot đang kết nối` };
  const pulses = 50;
  let stateChange = null;
  let windowAttempt = 0;
  // A dirty window is retried once (the brief's rule): a host row that goes connecting → offline repaints
  // the whole rail on its own, and if that lands in the window the reading is not about the log at all.
  // A second window that is still dirty is recorded and gated, never averaged away.
  for (windowAttempt = 1; windowAttempt <= 2; windowAttempt++) {
    stateChange = null;
    await page.eval(() => { window.__inp.state.muts.length = 0; });
    for (let i = 0; i < pulses; i++) {
      logState.log.text = `[log] line ${i} ${String(i * 7919 % 1000).padStart(3, "0")}\r\n$ `;
      await delay(200);
      const changed = await page.eval(() => {
        const now = {};
        for (const dot of document.querySelectorAll('[data-testid="x4-explorer"] .hv-x4-dot')) {
          const row = dot.closest('[data-testid="x4-machine-row"]');
          now[(row?.textContent ?? "").trim().slice(0, 24)] = dot.getAttribute("data-state");
        }
        const before = window.__inp.state.dotState ?? {};
        const moved = Object.keys(now).filter((key) => before[key] && before[key] !== now[key]).map((key) => `${key}: ${before[key]} → ${now[key]}`);
        window.__inp.state.dotState = now;
        return moved;
      });
      if (changed.length) { stateChange = changed; break; }
    }
    if (!stateChange) break;
    if (windowAttempt === 1) {
      const resent = await settleDots(page, 30_000);
      if (!resent.settled) { stateChange = [...stateChange, `lần đo lại: rail không lắng sau ${resent.waitedMs} ms`]; break; }
    }
  }
  const afterLog = await page.eval((paneId) => {
    const state = window.__inp.state;
    const muts = state.muts ?? [];
    const outside = muts.filter((m) => m.inRow !== paneId);
    const text = (document.querySelector(".hv-pane .xterm-rows")?.textContent ?? "").slice(-80);
    return { total: muts.length, insidePaneRow: muts.length - outside.length, outside: outside.length, outsideSample: outside.slice(0, 8), paneMutations: state.paneMuts ?? 0, paneText: text, logReachedPane: text.includes("[log] line") };
  }, firstPane);
  // Positive control: the same observer on the same root must see mutations when the rail really does
  // change — a host row collapsed and reopened. A counter that cannot move would prove nothing.
  await page.eval(() => { window.__inp.state.muts.length = 0; });
  const toggleHost = async () => page.eval(() => {
    const row = [...document.querySelectorAll('[data-testid="x4-machine-row"]')].find((node) => node.getAttribute("data-kind") === "herdr");
    row?.querySelector(".hv-x4-machine__toggle")?.click();
    return !!row;
  });
  const toggled = await toggleHost();
  await delay(400);
  const collapsed = await page.eval(() => window.__inp.state.muts.length);
  await toggleHost();
  await delay(400);
  const control = await page.eval(() => ({ mutations: window.__inp.state.muts.length, collapsedOnly: null }));
  control.firstToggleMutations = collapsed;
  await page.eval(() => { window.__inp.state.mo?.disconnect(); window.__inp.state.paneMo?.disconnect(); });
  // Without `logReachedPane` the rail's zero is the fixture's, not the app's: that is said out loud,
  // never reported as a pass.
  const verdict = stateChange ? `không kết luận: hàng host đổi trạng thái trong cửa sổ (${stateChange.join("; ")})`
    : !afterLog.logReachedPane ? "không kết luận: log không tới pane đang hiển thị"
      : afterLog.outside === 0 ? "0 mutation ngoài hàng pane" : `${afterLog.outside} mutation NGOÀI hàng pane`;
  return { pane: firstPane, host: tag, pulses, settled: settledAt, windowAttempt, stateChange, ...afterLog, verdict, control: { ...control, hostRowFound: toggled } };
}

/**
 * Wait until no Explorer dot is mid-connect (`data-state="connecting"`), so the rail has stopped
 * repainting on its own. Returns after the first settle or after `timeoutMs`; the caller decides what a
 * timeout means (in `railLog`, an unsettled rail is "no conclusion", not a pass).
 */
async function settleDots(page, timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const pending = await page.eval(() => document.querySelectorAll('[data-testid="x4-explorer"] .hv-x4-dot[data-state="connecting"]').length);
    if (pending === 0) return { settled: true, pending: 0, waitedMs: Date.now() - startedAt };
    await delay(250);
  }
  const pending = await page.eval(() => document.querySelectorAll('[data-testid="x4-explorer"] .hv-x4-dot[data-state="connecting"]').length);
  return { settled: false, pending, waitedMs: Date.now() - startedAt };
}

/** Run the whole INP lane for both fleet sizes the brief names (`hosts × panes`, and 1 × 50). */
export async function runInp({ build, fleet, samples = 30, sessions = 3, log = console.log }) {
  const env = {
    started: new Date().toISOString(), fleet, loadavg: loadavg(), sessions, samples,
    targets: { inp: { fleet: `${fleet.hosts}x${fleet.panes}`, sessions: [] } },
  };
  const rooms = [];
  const clouds = [];
  const cores = [];
  let cloud = null;
  let browser = null;
  try {
    cloud = await localCloud(build);
    clouds.push(cloud);
    rooms.push({ name: "Synthetic TUI", roomId: cloud.roomId });
    const names = ["Fleet A", "Fleet B", "Fleet C", "Fleet D", "Fleet E", "Fleet F", "Fleet G", "Fleet H"];
    for (let i = 1; i < fleet.hosts; i++) {
      const room = await cloud.addRoom(names[i] ?? `Fleet ${i}`);
      rooms.push({ name: names[i] ?? `Fleet ${i}`, roomId: room.roomId });
    }
    const hosts = [];
    for (const [index, room] of rooms.entries()) {
      const tag = `h${index}`;
      const host = syntheticHost(tag, room.name, Array.from({ length: fleet.panes }, (_, i) => ({
        pane_id: `${tag}p${i}`, label: `${tag} pane ${i}`, agent_status: i % 7 === 0 ? "working" : "idle",
      })));
      cores.push(host);
      await cloud.startHost(true, host.core, room.name);
      hosts.push({ tag, room: room.name, state: host.state });
    }
    env.targets.inp.hosts = hosts.map((host) => ({ tag: host.tag, room: host.room }));
    const devices = await pairDevices(cloud, rooms, { scope: "read" });
    env.targets.inp.devices = devices.map((device) => ({ id: device.id, roomId: device.roomId, roomName: device.roomName, scope: device.scope }));

    browser = await chrome({ width: 1440, height: 900 });
    env.profile = { browser: { name: "google-chrome", version: browser.version, flags: browser.flags, headless: true }, fleet: { hosts: fleet.hosts, panesPerHost: fleet.panes, panes: fleet.hosts * fleet.panes } };
    for (let round = 1; round <= sessions; round++) {
      const load = loadavg();
      const first = Number((load ?? "0").split(" ")[0]);
      if (first >= 1.5) log(`  loadavg ${load}: waiting for a quiet machine (1 min < 1,5)`);
      const deadline = Date.now() + 10 * 60_000;
      while (Number(loadavg().split(" ")[0]) >= 1.5 && Date.now() < deadline) await delay(5000);
      const page = await browser.newPage();
      const record = { round, loadavgBefore: loadavg() };
      try {
        await openFleet(page, cloud, devices);
        const measured = await session(page, { hosts: fleet.hosts, panes: fleet.panes, samples, base: cloud.base, statesByTag: new Map(cores.map((item) => [item.tag, item.state])), log });
        Object.assign(record, measured);
        record.loadavgAfter = loadavg();
      } catch (error) {
        record.skipped = String(error.message ?? error);
        record.pageErrors = page.err().slice(0, 5).map((e) => e.text);
      } finally {
        try { await page.close(); } catch { /* page already gone */ }
      }
      env.targets.inp.sessions.push(record);
      log(`  round ${round}: ${record.skipped ? `skipped — ${record.skipped}` : `${record.rows?.treeitems} rows, typing ${record.typing?.length} · pane ${record.paneClick?.length} · host ${record.hostClick?.length} · view ${record.viewClick?.length} samples`}`);
    }
  } finally {
    try { await browser?.close(); } catch { /* best effort */ }
    for (const host of cores) { try { host.core.close(); } catch { /* best effort */ } }
    for (const item of clouds) { try { await item.close(); } catch { /* best effort */ } }
    env.finished = new Date().toISOString();
    env.durationMs = Date.now() - Date.parse(env.started);
  }
  return env;
}

/** The four sample sets of a fleet size, pooled over its sessions, with the budget line. */
export function inpSummary(env) {
  const sessions = (env.targets?.inp?.sessions ?? []).filter((item) => !item.skipped);
  const types = [["typing", "gõ 1 ký tự (ô lọc Explorer)"], ["paneClick", "click hàng pane (mở/đóng khung)"], ["hostClick", "click hàng host (thu/mở cây)"]];
  const lines = [];
  const rows = [];
  for (const [key, label] of types) {
    const values = sessions.flatMap((item) => (item[key] ?? []).map((sample) => sample.duration));
    const stats = percentiles(values);
    const below = sessions.flatMap((item) => (item[key] ?? []).filter((sample) => sample.belowThreshold)).length;
    const over = values.filter((value) => value > 200).length;
    // What carried each sample's max, so a reader can see whether the number came from the entry that
    // does the work (keydown/input) or from a cheap one.
    const slowest = {};
    for (const sample of sessions.flatMap((item) => item[key] ?? [])) if (sample.slowest) slowest[sample.slowest] = (slowest[sample.slowest] ?? 0) + 1;
    rows.push({ key, label, stats, belowThreshold: below, over200: over, slowest, budget: stats ? (stats.n >= 5 ? (stats.p75 <= 200 ? "ĐẠT" : `LỆCH +${Math.round((stats.p75 - 200) * 10) / 10} ms`) : "chưa đủ mẫu (n < 5)") : "không có mẫu" });
    lines.push(`| ${label} | ${stats ? `${stats.p50} / ${stats.p75} / ${stats.p95}` : "—"} | ${stats?.max ?? "—"} | ${stats?.n ?? 0} | ${over} | ${below} | ${Object.entries(slowest).map(([n, c]) => `${n}×${c}`).join(" ") || "—"} | ${rows.at(-1).budget} |`);
  }
  // The pre-fix reading, from the same samples: `keyup` alone (typing) / `click` alone (clicks).
  const legacy = [];
  for (const [key, label, eventName] of [["typing", "gõ 1 ký tự", "keyup"], ["paneClick", "click hàng pane", "click"], ["hostClick", "click hàng host", "click"], ["viewClick", "chuyển view", "click"]]) {
    const values = sessions.flatMap((item) => (item[key] ?? []).map((sample) => sample.byEntry?.[eventName])).filter((value) => Number.isFinite(value));
    const stats = percentiles(values);
    legacy.push(`| ${label} · chỉ ${eventName} | ${stats ? `${stats.p50} / ${stats.p75} / ${stats.p95}` : "—"} | ${stats?.max ?? "—"} | ${stats?.n ?? 0} |`);
  }
  // The view switch, one row per direction: they are different interactions, not samples of one.
  const directions = [];
  for (const [to, label] of [["Machines", "Workbench → Machines (mount giao diện fleet)"], ["Workbench", "Machines → Workbench (mount lại workbench)"]]) {
    const values = sessions.flatMap((item) => (item.viewClick ?? []).filter((sample) => sample.to === to).map((sample) => sample.duration));
    const stats = percentiles(values);
    const over = values.filter((value) => value > 200).length;
    directions.push({ to, stats, over200: over, line: `| ${label} | ${stats ? `${stats.p50} / ${stats.p75} / ${stats.p95}` : "—"} | ${stats?.max ?? "—"} | ${stats?.n ?? 0} | ${over} | ${stats ? (stats.p75 <= 200 ? "ĐẠT" : `LỆCH +${Math.round((stats.p75 - 200) * 10) / 10} ms`) : "—"} |` });
  }
  const rails = sessions.map((item) => item.railLog ?? { skipped: "no session" });
  const longtask = sessions.map((item) => item.longtaskMs).filter((value) => value != null);
  return { rows, rails, longtask, lines, legacy, directions };
}

function parseArgs(argv) {
  const out = { build: null, fleet: { hosts: 4, panes: 250 }, samples: 30, sessions: 3, out: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--fleet") out.fleet = parseFleet(argv[++i]);
    else if (arg === "--samples") out.samples = Math.max(1, Math.min(200, Number(argv[++i]) || 30));
    else if (arg === "--sessions") out.sessions = Math.max(1, Math.min(5, Number(argv[++i]) || 3));
    else if (arg === "--out") out.out = resolve(argv[++i]);
    else if (!arg.startsWith("-") && out.build == null) out.build = resolve(arg);
    else throw new Error(`unknown argument ${arg}`);
  }
  if (!out.build) throw new Error("usage: node test/perf/fleet-inp.mjs <build-dir> [--fleet 4x250] [--samples 30] [--sessions 3] [--out <dir>]");
  return out;
}

if (import.meta.url === `file://${process.argv[1]}` && !process.env.HV_INP_IMPORTED) {
  const args = parseArgs(process.argv.slice(2));
  const env = await runInp({ build: args.build, fleet: args.fleet, samples: args.samples, sessions: args.sessions });
  const dir = args.out ?? join("/tmp", `hv-inp.${process.pid}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "inp.json"), JSON.stringify(env, null, 1) + "\n");
  const summary = inpSummary(env);
  const text = [
    `# INP fleet ${env.fleet.hosts}×${env.fleet.panes} — ${env.started}`,
    "",
    "| Tương tác | p50 / p75 / p95 (ms) | max | n | > 200 ms | dưới ngưỡng (ghi 16) | entry mang max | ngân sách p75 ≤ 200 ms |",
    "|---|---|---|---|---|---|---|---|",
    ...summary.lines,
    "",
    "",
    "| Chuyển view theo chiều | p50 / p75 / p95 (ms) | max | n | > 200 ms | ngân sách p75 ≤ 200 ms |",
    "|---|---|---|---|---|---|",
    ...summary.directions.map((row) => row.line),
    "",
    "| Mẫu cũ (một entry) — để so | p50 / p75 / p95 (ms) | max | n |",
    "|---|---|---|---|",
    ...summary.legacy,
    "",
    ...summary.rails.map((rail) => `- rail: ${JSON.stringify(rail)}`),
    `- longtask: ${summary.longtask.join(", ") || "—"} ms`,
    `- loadavg: ${env.loadavg} lúc bắt đầu; ${env.targets.inp.sessions.map((s) => s.loadavgBefore).join(" · ")} mỗi phiên`,
    `- Chạy ${Math.round(env.durationMs / 1000)} s · ${env.sessions} phiên · ${env.samples} mẫu/loại/phiên.`,
  ].join("\n");
  writeFileSync(join(dir, "inp.md"), text + "\n");
  console.log(text);
  console.log(`raw: ${join(dir, "inp.json")}`);
  process.exitCode = finish("inp", () => {}, inpChecks(env, summary));
}

/**
 * What makes an INP table evidence rather than a plausible-looking list.
 *
 * The failure these catch is silent: a gesture whose events never reached the page scores 16 ms (the
 * sub-threshold placeholder) and looks like the fastest possible input, and a rail whose log never
 * arrived scores zero mutations and looks like a rail that never repaints.
 */
export function inpChecks(env, summary) {
  const sessions = (env.targets?.inp?.sessions ?? []).filter((item) => !item.skipped);
  const checks = [];
  // F5a — a sample with `received === 0` means the Event Timing family never fired: it is silence, not speed.
  for (const key of ["typing", "paneClick", "hostClick", "viewClick"]) {
    const samples = sessions.flatMap((item) => item[key] ?? []);
    const silent = samples.filter((sample) => (sample.received ?? 0) === 0);
    checks.push({ name: `${key}: sự kiện tới trang`, check: () => ({
      ok: samples.length > 0 && silent.length === 0,
      why: silent.length ? `${silent.length}/${samples.length} mẫu received=0 (sự kiện không tới trang): ${silent.slice(0, 3).map((x) => `${x.duration}ms`).join(", ")}` : `không có mẫu ${key}`,
    }) });
    // The family must have its own shape: a key press is a `keydown` AND a `keyup`, a click a `pointerdown` AND
    // a `pointerup`. Counted on the page for every event, whatever its duration — so a lane that samples the
    // key press by its `keyup` alone (the first O8-3f definition) fails here, not in a reader's head.
    const isKey = key === "typing";
    const needs = isKey ? ["keydown", "keyup"] : ["pointerdown", "pointerup"];
    checks.push({ name: `${key}: họ sự kiện đủ (${needs.join("+")})`, check: () => {
      const missing = samples.filter((sample) => needs.some((n) => ((sample.counts ?? {})[n] ?? 0) < 1));
      return { ok: samples.length > 0 && missing.length === 0,
        why: `${missing.length}/${samples.length} mẫu thiếu ${needs.join("/")}: ${missing.slice(0, 3).map((x) => JSON.stringify(x.counts ?? null)).join(", ")}` };
    } });
    // A sample that fell back to the 16 ms placeholder measured nothing at all.
    const placeholder = samples.filter((sample) => sample.belowThreshold === true);
    checks.push({ name: `${key}: không mẫu dưới ngưỡng`, check: () => ({
      ok: samples.length > 0 && placeholder.length === 0,
      why: `${placeholder.length}/${samples.length} mẫu dưới ngưỡng 16 ms (ghi 16, không đo được)`,
    }) });
  }
  // F5b — the rail's zero is only evidence when the log did reach the pane and the observer can move.
  for (const [index, rail] of summary.rails.entries()) {
    checks.push({ name: `rail phiên ${index + 1}: log tới pane`, check: () => ({
      ok: rail?.logReachedPane === true,
      why: rail?.skipped ?? `logReachedPane=${rail?.logReachedPane} (verdict: ${rail?.verdict})`,
    }) });
    checks.push({ name: `rail phiên ${index + 1}: đối chứng dương`, check: () => ({
      ok: (rail?.control?.mutations ?? 0) > 0 && rail?.control?.hostRowFound === true,
      why: `control.mutations=${rail?.control?.mutations} hostRowFound=${rail?.control?.hostRowFound} — observer không thấy hàng host đổi thì số 0 vô nghĩa`,
    }) });
    // A host row that changed state inside the window repainted the rail by itself: re-run the window.
    const clean = rail?.stateChange == null;
    checks.push({ name: `rail phiên ${index + 1}: cửa sổ sạch`, check: () => ({
      ok: clean,
      why: `hàng host đổi data-state trong cửa sổ: ${(rail?.stateChange ?? []).join("; ")}`,
    }) });
    checks.push({ name: `rail phiên ${index + 1}: 0 mutation ngoài hàng pane`, check: () => ({
      ok: (rail?.outside ?? -1) === 0 && rail?.settled?.settled === true,
      why: `outside=${rail?.outside} settled=${rail?.settled?.settled} (${rail?.verdict})`,
    }) });
  }
  // A budget row needs enough samples to mean anything (nearest-rank p75 with n < 4 is the max).
  for (const row of summary.rows) {
    checks.push({ name: `${row.key}: đủ mẫu cho p75`, check: () => ({
      ok: (row.stats?.n ?? 0) >= 4,
      why: `n=${row.stats?.n ?? 0} — p75 với n<4 chỉ là max`,
    }) });
  }
  return checks;
}
