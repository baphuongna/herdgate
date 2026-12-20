// INP on a large fleet for herdview_v2 (ticket 12, O2): the same four jobs as the lane v1 had (herdview/test/perf/fleet-inp.mjs, gone with v1)
// on v2's own DOM, through scripts/testids.ts. Nothing is read from v1's UI.
//
// The fleet is synthetic: `--fleet 4x250` → four Herdr TUI hosts of 250 panes each (1 000 panes) behind one loopback
// Cloud Gate (`test/fixtures/cloud-local.ts`), each host a `HerdviewCore` over a `FakeBackend("tui")` whose snapshot
// and pane reads come from one table, paired as devices through the Gate's own `pair.begin`. The page boots the fleet
// from those saved devices (`herdview.cloud.device.v1:*` in localStorage).
//
// The interactions, and why each is here:
//   (a) typing one character into the Agents board's search field — the board re-filters 1 000 cards on every keystroke;
//   (b) a lane button on the Agents board — the visible set narrows to one lane;
//   (c) a pane row in the Explorer tree — opens the pane in the Workbench (the next host's pane replaces the frame);
//   (d) the view switch via a real nav link: Agents → Machines (mounts the fleet view) and back (remounts Agents).
// Every sample is the `duration` of the `PerformanceEventTiming` entry the browser emits for that gesture: the LARGEST
// duration among the entries that share one `interactionId` (a key press is keydown/keypress/beforeinput/input/keyup
// on one id; the work sits in keydown/input, keyup is the cheap entry of the same gesture — v1 measured the gap at
// 40 vs 72 ms p75). A sample with no entry is 16 ms, counted apart: below the browser's threshold, not silence.
//
//   HV_CHROME_BIN=... node test/perf/fleet-inp.mjs <export-dir> [--fleet 4x250] [--samples 30] [--sessions 3] [--out <dir>]
//   node test/perf/fleet-inp.mjs out-next --fleet 1x50 --samples 4 --sessions 1   # smoke
//
// The first argument is the directory of a static export (`out-next`, made by `scripts/build-export.ts`): the lane's
// loopback Gateway serves it (`localCloud(webRoot)`), so the page comes from the Gateway's own CSP, as `cloud` and
// `fleet` load it. The lane never builds the app: run `node scripts/build-export.ts` first.
//
// raw.json gets `profile.browser`, `profile.fleet`, `loadavg` per session and `targets.inp`; summary.md carries the
// per-type percentiles against the budget (INP p75 ≤ 200 ms). `finish()` runs the integrity gates: a run whose
// gestures never reached the page, or whose rail check could not run, exits 3 and proves nothing.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { HerdviewCore } from "../../adapter/core.ts";
import { FakeBackend } from "../helpers.ts";
import { localCloud } from "../fixtures/cloud-local.ts";
import { chrome } from "./chrome.mjs";
import { finish } from "./gates.mjs";
import { TESTID } from "../../scripts/testids.ts";

const loadavg = () => { try { return readFileSync("/proc/loadavg", "utf8").trim(); } catch { return null; } };

/** One host whose Herdr TUI reports `panes` panes in one Space and one tab; every read answers from this table.
 *  `nativeTerminal` is on, so a pane opened in the Workbench attaches through `openAttach` and the test can push
 *  frames into the stream (`backend.streamOf(device, terminal).push(bytes)`) — the path a real Herdr takes. The core
 *  attaches a TUI pane only under the id shape `tui:<workspace>:<pane>` with `w…`/`p…` and for an `act` device
 *  (adapter/core.ts attach.open), the shape a real Herdr reports (`pane_id: "wR:p1"`, test/fixtures/tui-snapshot.ts), so
 *  host `i` gets workspace `w<i>` and panes `w<i>:p<n>`: `tui:w0:p7`.
 */
export function syntheticHost(index, label, panes) {
  const tag = `w${index}`;
  const tui = new FakeBackend("tui");
  tui.nativeTerminal = true;
  const rpc = tui.rpc.bind(tui);
  const all = panes.map((pane, i) => ({ ...pane, workspace_id: tag, tab_id: `${tag}:t`, pane_id: `${tag}:p${i}` }));
  const log = { text: `[${tag}] boot\r\n$ ` };
  const state = { snapshotReads: 0, paneReads: 0, log };
  tui.rpc = (method, params, scope) => {
    tui.rpcError = null;
    if (method === "session.snapshot") {
      state.snapshotReads++;
      tui.rpcResult = { snapshot: {
        focused_pane_id: all[0]?.pane_id, panes: all, workspaces: [{ workspace_id: tag, label }],
        tabs: [{ workspace_id: tag, tab_id: `${tag}:t`, label: `${tag} tab` }],
      } };
    } else if (method === "pane.read") {
      state.paneReads++;
      tui.rpcResult = params?.pane_id === all[0]?.pane_id ? { text: log.text } : { text: `[${tag}] ${params?.pane_id ?? ""}\r\n$ ` };
    } else if (method === "terminal.list") {
      tui.rpcResult = { terminals: [] };
    } else tui.rpcResult = {};
    return rpc(method, params, scope);
  };
  return { tag, core: new HerdviewCore({ backends: [tui] }), backend: tui, state, panes: all };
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
 * Pair `count` devices on the fixture Gate, one per room, over the Gate's own websocket protocol, the same grant
 * the connection dialog gets. The owner token comes from the fixture (`loadOwner`) and never leaves this function.
 */
export async function pairDevices(cloud, rooms, { scope = "read" } = {}) {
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
export function deviceEntry(device) {
  const gate = new URL(device.gate).href;
  return {
    key: `herdview.cloud.device.v1:${encodeURIComponent(gate)}:${encodeURIComponent(device.id)}`,
    value: JSON.stringify({ gate, id: device.id, roomId: device.roomId, name: device.name, roomName: device.roomName, scope: device.scope, secret: device.secret }),
  };
}

/** Write the devices (and the first-run flags) on the app's origin, then load the app itself. */
export async function openFleet(page, origin, devices) {
  await page.navigate(`${origin}/icon-192.png`); // an image document: storage is writable, no app boots
  await page.eval((entries) => {
    for (const { key, value } of entries) localStorage.setItem(key, value);
    localStorage.setItem("herdview.pref.s8.guideDone", "true");
    localStorage.setItem("herdview.pref.s8.tipsDone", "true");
    return localStorage.length > 0 && !document.querySelector("script");
  }, devices.map(deviceEntry));
  await page.navigate(`${origin}/agents`);
  return page;
}
/** The in-page observer: every PerformanceEventTiming entry in arrival order, plus long tasks, plus a count of the real
 *  events the page received (so a zero-entry sample reads as "fast", not as silence). */
const INSTALL = () => {
  if (window.__inp) return true;
  const state = { e: [], n: 0, longtask: 0, supported: null };
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        state.e.push({ name: entry.name, duration: entry.duration, startTime: entry.startTime, interactionId: entry.interactionId ?? 0 });
        state.n++;
      }
    }).observe({ type: "event", durationThreshold: 16, buffered: false });
    state.supported = true;
  } catch (error) { state.supported = String(error); }
  try {
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) state.longtask += entry.duration; }).observe({ entryTypes: ["longtask"] });
  } catch { /* no longtask support */ }
  state.counts = { pointerdown: 0, pointerup: 0, click: 0, keydown: 0, keypress: 0, keyup: 0, beforeinput: 0, input: 0 };
  for (const type of Object.keys(state.counts)) window.addEventListener(type, () => { state.counts[type]++; }, { capture: true, passive: true });
  window.__inp = { state, reset: () => { state.longtask = 0; } };
  return true;
};

/** p50 only at n ≥ 5, p75 at n ≥ 5, p95 at n ≥ 20 — nearest-rank, as v1's README defines it. */
export function percentiles(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const pick = (q) => v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)];
  return { n: v.length, p50: Math.round(pick(0.5) * 10) / 10, p75: Math.round(pick(0.75) * 10) / 10, p95: Math.round(pick(0.95) * 10) / 10, max: Math.round(v[v.length - 1] * 10) / 10, samples: v.map((x) => Math.round(x * 10) / 10) };
}

const KEY_EVENTS = ["keydown", "keypress", "beforeinput", "input", "keyup"];
const CLICK_EVENTS = ["pointerdown", "pointerup", "click"];
const id = (value) => `[data-testid="${value}"]`;
const A = TESTID.agents, S = TESTID.shell, X = TESTID.explorer;

/** One sample: the largest duration among the entries of one gesture (one interactionId). */
async function take(page, events, send) {
  const from = await page.eval(() => window.__inp.state.n);
  const countsFrom = await page.eval((names) => Object.fromEntries(names.map((n) => [n, window.__inp.state.counts[n] ?? 0])), events);
  const t0 = Date.now();
  await send();
  const terminal = events[events.length - 1];
  let lastCount = -1;
  let quietSince = null;
  for (;;) {
    const state = await page.eval((names) => ({ entries: window.__inp.state.e.length, counts: Object.fromEntries(names.map((n) => [n, window.__inp.state.counts[n] ?? 0])) }), events);
    const ended = state.counts[terminal] > (countsFrom[terminal] ?? 0);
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
        return { groups: [...byId.values()].map((hit) => ({ duration: hit.duration, eventName: hit.name, interactionId: hit.interactionId })), byName };
      }, from, events);
      const received = events.reduce((total, n) => total + ((state.counts[n] ?? 0) - (countsFrom[n] ?? 0)), 0);
      const counts = Object.fromEntries(events.map((n) => [n, (state.counts[n] ?? 0) - (countsFrom[n] ?? 0)]));
      if (window_.groups.length) {
        const mine = window_.groups.length === 1 ? window_.groups[0] : (window_.groups.find((hit) => hit.eventName === terminal) ?? window_.groups.reduce((a, b) => (b.duration > a.duration ? b : a)));
        if (!settled) mine.split = `window did not settle in 2 s (${window_.groups.length} interactionIds)`;
        return {
          duration: Math.round(mine.duration * 10) / 10, slowest: mine.eventName,
          byEntry: Object.fromEntries(Object.entries(window_.byName).map(([n, d]) => [n, Math.round(d * 10) / 10])),
          entries: window_.groups.length, interactionId: mine.interactionId, received, counts, waited: Date.now() - t0,
        };
      }
      return { duration: 16, belowThreshold: true, entries: 0, counts, byEntry: Object.fromEntries(Object.entries(window_.byName).map(([n, d]) => [n, Math.round(d * 10) / 10])), received, waited: Date.now() - t0 };
    }
    await delay(10);
  }
}

/** One fleet of `hosts × panes` synthetic hosts, one Chrome page, the four interactions measured. */
async function session(page, { origin, hosts, panes, samples, log }) {
  const record = { fleet: `${hosts}x${panes}`, loadavg: loadavg(), started: new Date().toISOString() };
  await page.navigate(`${origin}/agents`);
  await page.until(INSTALL, "observer", 10_000);
  // The Explorer draws every host's panes: 4 hosts × 250 panes = 1 000 pane rows.
  const expected = hosts * panes;
  const drew = await page.until((sel) => document.querySelectorAll(`${sel} [role="treeitem"][data-id^="p:"]`).length >= 1, "pane rows in the Explorer", 60_000, id(X.tree)).catch(() => null);
  const rows = await page.eval((sel) => ({
    paneRows: document.querySelectorAll(`${sel} [role="treeitem"][data-id^="p:"]`).length,
    spaceRows: document.querySelectorAll(`${sel} [role="treeitem"][data-id^="s:"]`).length,
    machineRows: document.querySelectorAll(`${sel} [role="treeitem"][data-id^="m:"]`).length,
    agentsCards: document.querySelectorAll('[data-testid="agents-row"]').length,
  }), id(X.tree));
  record.rows = rows;
  if (drew === null) record.missing = "no pane row was ever drawn in the Explorer";
  if (rows.agentsCards < expected) record.missingAgents = `${rows.agentsCards} of ${expected} agent cards`;
  record.mountLongtaskMs = await page.eval(() => Math.round(window.__inp.state.longtask * 10) / 10);
  await page.eval(() => window.__inp.reset());

  // (a) one character typed into the Agents board's search field; cleared every ten keys (a clear is not a sample).
  await page.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "center" }), id(A.search));
  await page.click(id(A.search));
  record.typing = [];
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  for (let i = 0; i < samples; i++) {
    const ch = alphabet[i % alphabet.length];
    record.typing.push(await take(page, KEY_EVENTS, async () => { await page.press(ch); }));
    if ((i + 1) % 10 === 0) {
      await page.eval((sel) => {
        const input = document.querySelector(sel)?.querySelector("input") ?? document.querySelector(sel);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return input.value === "";
      }, id(A.search));
      await delay(120);
    }
  }

  // (b) a lane button on the Agents board: narrows the visible set to one lane, then back to all.
  record.laneClick = [];
  const laneCount = await page.eval((sel) => document.querySelectorAll(`${sel} [role="radio"]`).length, id(A.lanes));
  record.laneOptions = laneCount;
  for (let i = 0; i < samples; i++) {
    const index = (i % (laneCount - 1)) + 1; // never index 0 ("all"): alternate between the real lanes
    record.laneClick.push(await take(page, CLICK_EVENTS, async () => {
      await page.clickFound((args) => {
        const radio = document.querySelectorAll(`${args.sel} [role="radio"]`)[args.index];
        if (!radio || radio.getClientRects().length === 0) return null;
        const box = radio.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }, { sel: id(A.lanes), index });
    }));
    await delay(60);
  }
  await page.eval((sel) => document.querySelectorAll(`${sel} [role="radio"]`)[0]?.click(), id(A.lanes));
  await delay(150);

  // (c) a pane row in the Explorer: click opens that pane in the Workbench (the next click replaces the frame).
  record.paneClick = [];
  const paneIds = await page.eval((sel) => [...document.querySelectorAll(`${sel} [role="treeitem"][data-id^="p:"]`)].map((el) => el.getAttribute("data-id")), id(X.tree));
  record.paneIds = { count: paneIds.length, first: paneIds.slice(0, 3) };
  if (paneIds.length < 2) throw new Error("the Explorer drew fewer than two pane rows");
  for (let i = 0; i < samples; i++) {
    const row = paneIds[i % paneIds.length];
    record.paneClick.push(await take(page, CLICK_EVENTS, async () => { await page.click(`${id(X.tree)} [role="treeitem"][data-id="${row}"]`); }));
    await delay(60);
  }
  await page.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "center" }), id(X.tree));

  // (d) the view switch through a real nav link, both directions, each carrying its direction.
  record.viewClick = [];
  for (let i = 0; i < samples; i++) {
    const target = i % 2 === 0 ? "/machines" : "/agents";
    const sample = await take(page, CLICK_EVENTS, async () => {
      await page.clickFound((args) => {
        const link = [...document.querySelectorAll(`${args.sel} a, a${args.sel}, ${args.sel}`)].find((el) => el.getAttribute("href") === args.href && el.getClientRects().length > 0);
        if (!link) return null;
        const box = link.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }, { sel: id(S.navLink), href: target });
    });
    record.viewClick.push({ ...sample, to: target });
    await delay(150);
  }

  record.longtaskMs = await page.eval(() => Math.round(window.__inp.state.longtask * 10) / 10);
  record.pageErrors = page.err().slice(0, 5).map((e) => e.text ?? String(e));
  if (log) log(`  ${record.fleet}: ${rows.paneRows} explorer pane rows, ${rows.agentsCards} agent cards, ${rows.machineRows} host rows`);
  return record;
}

/**
 * The "rail does not redraw while a log changes" check, on v2's tree: the first pane of the first host is opened in the
 * Workbench (its view attaches a native terminal), then for 10 s that pane's text changes 5 times a second while the
 * inventory does not. Every mutation under the Explorer tree is counted; the ones inside that pane's own row are the only
 * ones allowed. A counter that cannot move proves nothing, so a host row is collapsed and reopened as a positive control.
 * Frames go in through the stream the browser's attach opened (`backend.streamOf(device, terminal)`), as raw bytes.
 */
async function railLog(page, { origin, hosts, devices, terminalOfPane }) {
  const firstPane = await page.eval((sel) => [...document.querySelectorAll(`${sel} [role="treeitem"][data-id^="p:"]`)].find((el) => el.getClientRects().length > 0)?.getAttribute("data-id") ?? null, id(X.tree));
  if (!firstPane) return { skipped: "no pane row to select" };
  const terminal = terminalOfPane(firstPane);
  if (!terminal) return { skipped: `cannot read the pane key of ${firstPane}` };
  // The first VISIBLE pane row may belong to any host once (c) has scrolled the tree: pick that host's backend.
  const workspace = /^tui:(w[0-9A-Za-z]+):/.exec(terminal)?.[1] ?? null;
  const host = hosts.find((item) => item.tag === workspace);
  if (!host) return { skipped: `no host for workspace ${workspace} (pane key ${terminal})` };
  // One device per room, in `rooms` order — the same order as `hosts` (one host per room): the device that may attach
  // this host's panes is the one paired to ITS room. A device of another room never reaches this host's backend.
  const deviceId = devices[hosts.indexOf(host)]?.id ?? null;
  if (!deviceId) return { skipped: `no device paired to the room of ${workspace}` };
  // (c) left the Workbench on some pane of the 4×250 fleet; clicking a row that is already open would push the same
  // URL and attach nothing. Go back to the board first, so the click below mounts the pane fresh and opens a new stream.
  await page.navigate(`${origin}/agents`);
  await page.until(INSTALL, "observer", 10_000);
  await page.until((sel, row) => document.querySelectorAll(`${sel} [role="treeitem"][data-id="${row}"]`).length === 1, "the pane row again", 60_000, id(X.tree), firstPane).catch(() => null);
  await page.click(`${id(X.tree)} [role="treeitem"][data-id="${firstPane}"]`);
  // The Workbench mounts xterm and the view attaches (data-mount counts mounts, "0" = rendered but not yet mounted);
  // the stream exists once openAttach ran. At 4×250 the board itself needs seconds, so this waits like the tree does.
  const mounted = await page.until((sel) => { const el = document.querySelector(sel); const n = Number(el?.getAttribute("data-mount") ?? 0); return n > 0 ? { mounts: String(n), key: el.getAttribute("data-key") } : null; }, "terminal mounted", 60_000, id(TESTID.workbench.paneTerminal)).catch(() => null);
  let stream = null;
  for (let i = 0; i < 100 && !stream; i++) { stream = host.backend.streamOf(deviceId, terminal) ?? null; if (!stream) await delay(100); }
  if (!mounted || !stream) return { skipped: `terminal never attached: mounted=${JSON.stringify(mounted)} stream=${stream ? "open" : "none"}` };
  // The first frame must land before measuring: a pane that shows nothing yet would make every later check vacuous.
  stream.push(Buffer.from("[perf] pane open\r\n$ "));
  const primed = await page.until(() => (document.querySelector(".xterm-rows")?.textContent ?? "").includes("[perf] pane open"), "first frame on screen", 10_000).catch(() => null);
  if (!primed) return { skipped: "the first frame never reached the pane on screen" };
  await delay(300);
  const armed = await page.eval((sel) => {
    const root = document.querySelector(sel);
    const body = document.querySelector(".xterm-rows");
    if (!root || !body) return false;
    const state = window.__inp.state;
    state.muts = [];
    state.paneMuts = 0;
    state.mo = new MutationObserver((records) => {
      for (const record of records) {
        const el = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const row = el?.closest?.('[role="treeitem"]');
        state.muts.push({ type: record.type, attr: record.attributeName ?? null, inRow: row?.getAttribute("data-id") ?? null });
      }
    });
    state.mo.observe(root, { childList: true, subtree: true, attributes: true, characterData: true });
    state.paneMo = new MutationObserver(() => { state.paneMuts++; });
    state.paneMo.observe(body, { childList: true, subtree: true, characterData: true });
    return true;
  }, id(X.tree));
  if (!armed) return { skipped: "no Explorer tree / .xterm-rows in the page" };
  // A host row that goes connecting → offline repaints the tree on its own; wait until the connection dots settle.
  const settledAt = await settleDots(page, 30_000);
  if (!settledAt.settled) return { skipped: `tree did not settle in ${settledAt.waitedMs} ms: ${settledAt.pending} dot(s) still connecting` };
  const pulses = 50;
  let stateChange = null;
  for (let windowAttempt = 1; windowAttempt <= 2 && !stateChange; windowAttempt++) {
    stateChange = null;
    await page.eval(() => { window.__inp.state.muts.length = 0; });
    for (let i = 0; i < pulses; i++) {
      stream.push(Buffer.from(`[log] line ${i} ${String(i * 7919 % 1000).padStart(3, "0")}\r\n$ `));
      await delay(200);
      const changed = await page.eval(() => {
        const now = {};
        for (const badge of document.querySelectorAll('[data-testid="explorer-tree"] .ui-bdg[data-live], [data-testid="explorer-tree"] [data-state]')) {
          const row = badge.closest('[role="treeitem"]');
          now[(row?.textContent ?? "").trim().slice(0, 24)] = badge.getAttribute("data-live") ?? badge.getAttribute("data-state");
        }
        const before = window.__inp.state.dotState ?? {};
        const moved = Object.keys(now).filter((key) => before[key] && before[key] !== now[key]).map((key) => `${key}: ${before[key]} → ${now[key]}`);
        window.__inp.state.dotState = now;
        return moved;
      });
      if (changed.length) { stateChange = changed; break; }
    }
    if (stateChange && windowAttempt === 1) {
      const resent = await settleDots(page, 30_000);
      if (!resent.settled) { stateChange = [...stateChange, `re-measure: tree did not settle after ${resent.waitedMs} ms`]; break; }
    }
  }
  const afterLog = await page.eval((paneId) => {
    const state = window.__inp.state;
    const muts = state.muts ?? [];
    const outside = muts.filter((m) => m.inRow !== paneId);
    const text = (document.querySelector(".xterm-rows")?.textContent ?? "").slice(-80);
    return { total: muts.length, insidePaneRow: muts.length - outside.length, outside: outside.length, outsideSample: outside.slice(0, 8), paneMutations: state.paneMuts ?? 0, paneText: text, logReachedPane: text.includes("[log] line") };
  }, firstPane);
  // Positive control: the same observer must see mutations when the tree really changes (a host collapsed and reopened).
  await page.eval(() => { window.__inp.state.muts.length = 0; });
  const toggleHost = async () => page.eval((sel) => {
    const row = document.querySelector(`${sel} [role="treeitem"][data-id^="m:"][aria-expanded]`);
    row?.querySelector(".ui-tvc__chev")?.click();
    return !!row;
  }, id(X.tree));
  const toggled = await toggleHost();
  await delay(400);
  const collapsed = await page.eval(() => window.__inp.state.muts.length);
  await toggleHost();
  await delay(400);
  const control = await page.eval(() => ({ mutations: window.__inp.state.muts.length }));
  control.firstToggleMutations = collapsed;
  await page.eval(() => { window.__inp.state.mo?.disconnect(); window.__inp.state.paneMo?.disconnect(); });
  const verdict = stateChange ? `inconclusive: a host row changed state inside the window (${stateChange.join("; ")})`
    : !afterLog.logReachedPane ? "inconclusive: the log never reached the pane on screen"
      : afterLog.outside === 0 ? "0 mutations outside the pane's row" : `${afterLog.outside} mutations OUTSIDE the pane's row`;
  return { pane: firstPane, host: host.tag, pulses, settled: settledAt, stateChange, ...afterLog, verdict, control: { ...control, hostRowFound: toggled } };
}

/** Wait until no connection dot in the tree is mid-connect, so the tree has stopped repainting on its own. */
async function settleDots(page, timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const pending = await page.eval(() => document.querySelectorAll('[data-testid="explorer-tree"] .ui-bdg[data-live="true"]').length);
    if (pending === 0) return { settled: true, pending: 0, waitedMs: Date.now() - startedAt };
    await delay(250);
  }
  const pending = await page.eval(() => document.querySelectorAll('[data-testid="explorer-tree"] .ui-bdg[data-live="true"]').length);
  return { settled: false, pending, waitedMs: Date.now() - startedAt };
}

/** Run the whole INP lane for one fleet size and `sessions` rounds. */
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
    const origin = cloud.base;
    env.origin = origin;
    rooms.push({ name: "Synthetic TUI", roomId: cloud.roomId });
    const names = ["Fleet A", "Fleet B", "Fleet C", "Fleet D", "Fleet E", "Fleet F", "Fleet G", "Fleet H"];
    for (let i = 1; i < fleet.hosts; i++) {
      const room = await cloud.addRoom(names[i] ?? `Fleet ${i}`);
      rooms.push({ name: names[i] ?? `Fleet ${i}`, roomId: room.roomId });
    }
    const hosts = [];
    for (const [index, room] of rooms.entries()) {
      const host = syntheticHost(index, room.name, Array.from({ length: fleet.panes }, (_, i) => ({
        label: `${room.name} pane ${i}`, agent_status: i % 7 === 0 ? "working" : "idle",
      })));
      cores.push(host);
      await cloud.startHost(true, host.core, room.name);
      hosts.push({ tag: host.tag, room: room.name, state: host.state });
    }
    env.targets.inp.hosts = hosts.map((host) => ({ tag: host.tag, room: host.room }));
    // `act`: a read-only device may not attach a native pane (core refuses `native_pane_unavailable`), and the rail
    // check needs a pane on screen. The fixture host allows act (`startHost(true, …)`).
    const devices = await pairDevices(cloud, rooms, { scope: "act" });
    env.targets.inp.devices = devices.map((device) => ({ id: device.id, roomId: device.roomId, roomName: device.roomName, scope: device.scope }));

    browser = await chrome({ width: 1440, height: 900, flags: ["--password-store=basic"] });
    env.profile = { browser: { name: "google-chrome", version: browser.version, flags: browser.flags, headless: true }, fleet: { hosts: fleet.hosts, panesPerHost: fleet.panes, panes: fleet.hosts * fleet.panes } };
    for (let round = 1; round <= sessions; round++) {
      const load = loadavg();
      const first = Number((load ?? "0").split(" ")[0]);
      if (first >= 1.5) log(`  loadavg ${load}: waiting for a quiet machine (1 min < 1.5)`);
      const deadline = Date.now() + 10 * 60_000;
      while (Number(loadavg().split(" ")[0]) >= 1.5 && Date.now() < deadline) await delay(5000);
      const page = await browser.newPage();
      const record = { round, loadavgBefore: loadavg() };
      try {
        await openFleet(page, origin, devices);
        const measured = await session(page, { origin, hosts: fleet.hosts, panes: fleet.panes, samples, log });
        Object.assign(record, measured);
        // The rail check runs once per session on the page as (c) left it (a pane open in the Workbench).
        record.railLog = await railLog(page, {
          origin, hosts: cores, devices,
          // `p:<encodeURIComponent(machineId)>\u001f<encodeURIComponent(paneKey)>` (kit/model.ts `join`) → the backend's
          // terminal id: `tui:h0p0` → `h0p0`.
          terminalOfPane: (rowId) => { const key = decodeURIComponent(rowId.split("\u001f")[1] ?? ""); return /^tui:w[0-9A-Za-z]+:p[0-9A-Za-z]+$/.test(key) ? key : null; },
        });
        record.loadavgAfter = loadavg();
      } catch (error) {
        record.skipped = String(error.message ?? error);
        record.pageErrors = page.err().slice(0, 5).map((e) => e.text ?? String(e));
      } finally {
        try { await page.close(); } catch { /* page already gone */ }
      }
      env.targets.inp.sessions.push(record);
      log(`  round ${round}: ${record.skipped ? `skipped — ${record.skipped}` : `${record.rows?.paneRows} pane rows, typing ${record.typing?.length} · lane ${record.laneClick?.length} · pane ${record.paneClick?.length} · view ${record.viewClick?.length} samples`}`);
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

/** The sample sets of a fleet size, pooled over its sessions, with the budget line. */
export function inpSummary(env) {
  const sessions = (env.targets?.inp?.sessions ?? []).filter((item) => !item.skipped);
  const types = [["typing", "type 1 char (Agents search)"], ["laneClick", "click a lane (Agents board)"], ["paneClick", "click a pane row (Explorer)"]];
  const lines = [];
  const rows = [];
  for (const [key, label] of types) {
    const values = sessions.flatMap((item) => (item[key] ?? []).map((sample) => sample.duration));
    const stats = percentiles(values);
    const below = sessions.flatMap((item) => (item[key] ?? []).filter((sample) => sample.belowThreshold)).length;
    const over = values.filter((value) => value > 200).length;
    const slowest = {};
    for (const sample of sessions.flatMap((item) => (item[key] ?? []))) if (sample.slowest) slowest[sample.slowest] = (slowest[sample.slowest] ?? 0) + 1;
    rows.push({ key, label, stats, belowThreshold: below, over200: over, slowest, budget: stats ? (stats.n >= 5 ? (stats.p75 <= 200 ? "PASS" : `MISS +${Math.round((stats.p75 - 200) * 10) / 10} ms`) : "too few samples (n < 5)") : "no samples" });
    lines.push(`| ${label} | ${stats ? `${stats.p50} / ${stats.p75} / ${stats.p95}` : "—"} | ${stats?.max ?? "—"} | ${stats?.n ?? 0} | ${over} | ${below} | ${Object.entries(slowest).map(([n, c]) => `${n}×${c}`).join(" ") || "—"} | ${rows.at(-1).budget} |`);
  }
  const legacy = [];
  for (const [key, label, eventName] of [["typing", "type 1 char", "keyup"], ["laneClick", "click a lane", "click"], ["paneClick", "click a pane row", "click"], ["viewClick", "switch view", "click"]]) {
    const values = sessions.flatMap((item) => (item[key] ?? []).map((sample) => sample.byEntry?.[eventName])).filter((value) => Number.isFinite(value));
    const stats = percentiles(values);
    legacy.push(`| ${label} · ${eventName} only | ${stats ? `${stats.p50} / ${stats.p75} / ${stats.p95}` : "—"} | ${stats?.max ?? "—"} | ${stats?.n ?? 0} |`);
  }
  const directions = [];
  for (const [to, label] of [["/machines", "Agents → Machines (mount the fleet view)"], ["/agents", "Machines → Agents (remount Agents)"]]) {
    const values = sessions.flatMap((item) => (item.viewClick ?? []).filter((sample) => sample.to === to).map((sample) => sample.duration));
    const stats = percentiles(values);
    const over = values.filter((value) => value > 200).length;
    directions.push({ to, stats, over200: over, line: `| ${label} | ${stats ? `${stats.p50} / ${stats.p75} / ${stats.p95}` : "—"} | ${stats?.max ?? "—"} | ${stats?.n ?? 0} | ${over} | ${stats ? (stats.p75 <= 200 ? "PASS" : `MISS +${Math.round((stats.p75 - 200) * 10) / 10} ms`) : "—"} |` });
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
  if (!out.build) throw new Error("usage: node test/perf/fleet-inp.mjs <export-dir> [--fleet 4x250] [--samples 30] [--sessions 3] [--out <dir>]");
  return out;
}

if (import.meta.url === `file://${process.argv[1]}` && !process.env.HV_INP_IMPORTED) {
  const args = parseArgs(process.argv.slice(2));
  const env = await runInp({ build: args.build, fleet: args.fleet, samples: args.samples, sessions: args.sessions });
  const dir = args.out ?? join("/tmp", `hv2-inp.${process.pid}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "inp.json"), JSON.stringify(env, null, 1) + "\n");
  const summary = inpSummary(env);
  const text = [
    `# INP fleet ${env.fleet.hosts}×${env.fleet.panes} — ${env.started}`,
    "",
    "| Interaction | p50 / p75 / p95 (ms) | max | n | > 200 ms | below threshold (recorded 16) | entry carrying the max | budget p75 ≤ 200 ms |",
    "|---|---|---|---|---|---|---|---|",
    ...summary.lines,
    "",
    "",
    "| View switch by direction | p50 / p75 / p95 (ms) | max | n | > 200 ms | budget p75 ≤ 200 ms |",
    "|---|---|---|---|---|---|",
    ...summary.directions.map((row) => row.line),
    "",
    "| One entry per gesture, for comparison | p50 / p75 / p95 (ms) | max | n |",
    "|---|---|---|---|",
    ...summary.legacy,
    "",
    ...summary.rails.map((rail) => `- rail: ${JSON.stringify(rail)}`),
    `- longtask: ${summary.longtask.join(", ") || "—"} ms`,
    `- loadavg: ${env.loadavg} at start; ${env.targets.inp.sessions.map((s) => s.loadavgBefore).join(" · ")} per session`,
    `- Ran ${Math.round(env.durationMs / 1000)} s · ${env.sessions} sessions · ${env.samples} samples per type per session.`,
  ].join("\n");
  writeFileSync(join(dir, "inp.md"), text + "\n");
  console.log(text);
  console.log(`raw: ${join(dir, "inp.json")}`);
  process.exitCode = finish("inp", () => {}, inpChecks(env, summary));
}

/**
 * What makes an INP table evidence rather than a plausible-looking list: a gesture whose events never reached the page
 * scores 16 ms and looks like the fastest possible input, and a rail whose log never arrived scores zero mutations and
 * looks like a rail that never repaints. Each of these is a way the lane can lie.
 */
export function inpChecks(env, summary) {
  const sessions = (env.targets?.inp?.sessions ?? []).filter((item) => !item.skipped);
  const checks = [];
  for (const key of ["typing", "laneClick", "paneClick", "viewClick"]) {
    const samples = sessions.flatMap((item) => item[key] ?? []);
    const silent = samples.filter((sample) => (sample.received ?? 0) === 0);
    checks.push({ name: `${key}: events reached the page`, check: () => ({
      ok: samples.length > 0 && silent.length === 0,
      why: silent.length ? `${silent.length}/${samples.length} samples with received=0 (no event reached the page): ${silent.slice(0, 3).map((x) => `${x.duration}ms`).join(", ")}` : `no ${key} samples`,
    }) });
    const needs = key === "typing" ? ["keydown", "keyup"] : ["pointerdown", "pointerup"];
    checks.push({ name: `${key}: event family complete (${needs.join("+")})`, check: () => {
      const missing = samples.filter((sample) => needs.some((n) => ((sample.counts ?? {})[n] ?? 0) < 1));
      return { ok: samples.length > 0 && missing.length === 0,
        why: `${missing.length}/${samples.length} samples missing ${needs.join("/")}: ${missing.slice(0, 3).map((x) => JSON.stringify(x.counts ?? null)).join(", ")}` };
    } });
    const placeholder = samples.filter((sample) => sample.belowThreshold === true);
    checks.push({ name: `${key}: no sample below threshold`, check: () => ({
      ok: samples.length > 0 && placeholder.length === 0,
      why: `${placeholder.length}/${samples.length} samples below 16 ms (recorded as 16, not measured)`,
    }) });
  }
  for (const [index, rail] of summary.rails.entries()) {
    checks.push({ name: `rail session ${index + 1}: log reached the pane`, check: () => ({
      ok: rail?.logReachedPane === true,
      why: rail?.skipped ?? `logReachedPane=${rail?.logReachedPane} (verdict: ${rail?.verdict})`,
    }) });
    checks.push({ name: `rail session ${index + 1}: positive control`, check: () => ({
      ok: (rail?.control?.mutations ?? 0) > 0 && rail?.control?.hostRowFound === true,
      why: `control.mutations=${rail?.control?.mutations} hostRowFound=${rail?.control?.hostRowFound} — a zero from an observer that cannot see a host row change means nothing`,
    }) });
    checks.push({ name: `rail session ${index + 1}: clean window`, check: () => ({
      ok: rail?.stateChange == null,
      why: `a host row changed state inside the window: ${(rail?.stateChange ?? []).join("; ")}`,
    }) });
    checks.push({ name: `rail session ${index + 1}: 0 mutations outside the pane's row`, check: () => ({
      ok: (rail?.outside ?? -1) === 0 && rail?.settled?.settled === true,
      why: `outside=${rail?.outside} settled=${rail?.settled?.settled} (${rail?.verdict})`,
    }) });
  }
  for (const row of summary.rows) {
    checks.push({ name: `${row.key}: enough samples for p75`, check: () => ({
      ok: (row.stats?.n ?? 0) >= 4,
      why: `n=${row.stats?.n ?? 0} — p75 with n<4 is just the max`,
    }) });
  }
  return checks;
}
