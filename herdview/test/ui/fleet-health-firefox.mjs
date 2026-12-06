// node test/ui/fleet-health-firefox.mjs /absolute/path/to/build
//
// O8-2 — FleetHealth (design Operate §3.3, §5; contract O8-health-core §1.1): one host's health by
// source, inside the machine detail page. Measured against an isolated loopback Gate with two rooms,
// each over its own scripted core (hc + tui fakes) and two saved devices:
//   (a) host A (act) is read while it is online, then its read is interrupted by the host going away:
//       the failure is said in the section (one alert) and toasted once for the click that asked; later,
//       offline, A still shows the marks of its last answered read with their own times — not 0, not
//       "no command in 60 s";
//   (b) host B (read scope): 22 structural TUI events and 6 hc events re-read its inventory, so B has a
//       family with ≥ 20 round trips (p50 and p95), families with 5–19 (p50 only), the hello's liveness
//       probe (under 5), a queue line with its ceiling, and the "no quota source yet" line; B's numbers
//       never show under A; "Check again" asks B's adapter and only B's; at read scope the section has
//       the check button and no management button;
//   (c) a phone (390×844): the table folds, every control is ≥ 44×44, text ≥ 4.5:1 in both themes,
//       nothing scrolls sideways; the page console is clean; nothing is written to any backend.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { localCloud } from "../fixtures/cloud-local.ts";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const shots = process.env.HV_HEALTH_SHOTS;
/** Before a shot: two frames and a beat, so an entrance animation (the kit button's label blur-in) has finished instead of being frozen at its first frame by the headless capture. */
const settle = (page) => page.eval(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 600)))));
if (shots) await mkdir(shots, { recursive: true });

const ROOM_A = "Health A";
const ROOM_B = "Health B";
const SECTION = '[data-testid="fleet-health"]';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** A host whose hc answers empty tables and whose TUI reports one workspace; every read takes a few ms (session.snapshot the most). */
function coreOf(tag) {
  const hc = new FakeBackend("hc", "0.1.21");
  const tui = new FakeBackend("tui", "/run/user/1000/herdr.sock");
  const hcRpc = hc.rpc.bind(hc);
  const tuiRpc = tui.rpc.bind(tui);
  const panes = [{ pane_id: `${tag}-server`, label: "server", workspace_id: `${tag}w`, tab_id: `${tag}t`, agent_status: "idle" }];
  hc.rpc = async (method, params, scope) => {
    await sleep(method === "machine.list" ? 4 : 3);
    hc.rpcResult = method === "terminal.list" ? { terminals: [] } : {};
    return hcRpc(method, params, scope);
  };
  tui.rpc = async (method, params, scope) => {
    await sleep(method === "session.snapshot" ? 12 : 5);
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: panes[0].pane_id, panes, workspaces: [{ workspace_id: `${tag}w`, label: `${tag} app` }],
      tabs: [{ workspace_id: `${tag}w`, tab_id: `${tag}t`, label: `${tag} tab` }],
    } } : method === "terminal.list" ? { terminals: [] } : {};
    return tuiRpc(method, params, scope);
  };
  const core = new HerdviewCore({ backends: [hc, tui] });
  // What the fixture knows of the core: how many health.ask it had, whether one is held back (to
  // interrupt a read), and every write method any backend was asked (must stay empty).
  const state = { asks: 0, holdMs: 0, stopped: false, core, hc, tui };
  const counted = {
    handle(channel, payload) {
      if (payload?.kind === "health.ask") {
        state.asks += 1;
        if (state.holdMs > 0) {
          setTimeout(() => { if (!state.stopped) core.handle(channel, payload); }, state.holdMs);
          return;
        }
      }
      core.handle(channel, payload);
    },
    close() { state.stopped = true; core.close(); },
  };
  return { counted, state };
}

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
/** Pair a device on `room` and remember it (as fleet-firefox.mjs does). */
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
  await p.textClick("Close", "dialog[open] button");
  await p.until(() => !document.querySelector("dialog[open]"), "the connection dialog closed");
};

/** Every host row of the Explorer rail that is online (as fleet-firefox.mjs counts them). */
const ONLINE_HOSTS = '[data-testid="x4-explorer"] .hv-x4-node:has(> .hv-x4-machine[data-kind="herdr"])[data-state="online"]';
/** What the section shows, row by row (each row's kind, source, state and cells). */
const readSection = (p) => p.eval((selector) => {
  const section = document.querySelector(selector);
  if (!section) return null;
  const rows = [...section.querySelectorAll('[data-testid="fleet-health-rows"] tr')].map((tr) => ({
    kind: tr.getAttribute("data-kind"), state: tr.getAttribute("data-state"), source: tr.getAttribute("data-source"),
    cells: [...tr.querySelectorAll("td")].map((td) => td.textContent.replace(/\s+/g, " ").trim()),
  }));
  return {
    state: section.getAttribute("data-state"), host: section.getAttribute("data-host"), busy: section.getAttribute("aria-busy"),
    heading: section.querySelector(".hv-sechead__text")?.textContent ?? "",
    layers: [...section.querySelectorAll(".hv-health__layer")].map((layer) => ({ layer: layer.getAttribute("data-layer"), id: layer.getAttribute("data-id"), state: layer.getAttribute("data-state"), text: layer.textContent.replace(/\s+/g, " ").trim() })),
    alert: section.querySelector('[role="alert"]')?.textContent ?? null,
    statuses: section.querySelectorAll('[role="status"]').length,
    buttons: [...section.querySelectorAll("button")].map((b) => ({ label: b.getAttribute("aria-label"), text: b.textContent.trim(), disabled: b.disabled })),
    rows,
    probes: rows.filter((row) => row.kind === "probe"),
  };
}, SECTION);
// A mark without its state word and without the Gate's own rows (shared by every host): what must survive an away host.
const markKey = (row) => [row.cells[0], row.cells[1], row.cells[3], row.cells[4], row.cells[5]].join(" | ");
const ownMarks = (section) => section.rows.filter((row) => !/^Gate hello/.test(row.cells[0] ?? "")).map(markKey);
const nOf = (row) => Number((row.cells[0]?.match(/·\s*(\d+)\s+samples in/) ?? [])[1] ?? NaN);
const hasP50 = (row) => /\bp50\b/.test(row.cells[4] ?? "");
const hasP95 = (row) => /\bp95\b/.test(row.cells[4] ?? "");
const findRow = (section, source, subject) => section.probes.find((row) => row.source === source && (row.cells[1] ?? "").includes(subject) && (row.cells[0] ?? "").includes("command"));
/** Blueprint §14 A6, as evidence-firefox.mjs measures it: every visible text leaf under `root`, against its first opaque background. */
const contrast = (page, root, theme) => page.eval(async (root, theme) => {
  const top = document.documentElement, before = top.dataset.theme;
  top.dataset.theme = theme;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await new Promise((done) => setTimeout(done, 250));
  const parse = (c) => {
    if (!c) return null;
    const box = (parse.box ??= document.createElement("canvas").getContext("2d"));
    box.fillStyle = "#000"; box.fillStyle = c;
    const out = String(box.fillStyle);
    if (out.startsWith("#")) { const h = out.length === 4 ? out.slice(1).split("").map((x) => x + x).join("") : out.slice(1, 7); return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 }; }
    const m = out.match(/^rgba?\(([^)]+)\)$/); if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const bgOf = (el) => { for (let node = el; node && node !== top; node = node.parentElement) { const c = parse(getComputedStyle(node).backgroundColor); if (c && c.a >= 0.999) return c; } return parse(getComputedStyle(document.body).backgroundColor) ?? { r: 17, g: 15, b: 13, a: 1 }; };
  const fails = [];
  for (const host of document.querySelectorAll(root)) for (const el of host.querySelectorAll("*")) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0 || s.visibility === "hidden" || s.display === "none" || s.opacity === "0") continue;
    if (el.closest(":disabled, [aria-disabled=\"true\"]")) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)) continue;
    const fg = parse(s.color), bg = bgOf(el);
    const size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && (Number(s.fontWeight) || 400) >= 700);
    const c = fg && bg ? Math.round(ratio(fg, bg) * 100) / 100 : null;
    if (c == null || c < (large ? 3 : 4.5)) fails.push({ where: el.tagName.toLowerCase() + "." + String(el.className).split(/\s+/)[0], text: el.textContent.trim().slice(0, 30), c });
  }
  top.dataset.theme = before;
  return fails;
}, root, theme);
/** Every control under `root` that a person can hit is at least 44×44 (phone, coarse). */
const smallControls = (page, root) => page.eval((root) => [...document.querySelectorAll(`${root} button, ${root} select, ${root} summary, ${root} [role="tab"], ${root} [role="radio"]`)]
  .filter((el) => el.getClientRects().length > 0)
  .map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName.toLowerCase(), text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 24), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; })
  .filter((c) => c.w < 44 || c.h < 44), root);
/**
 * Nothing in the section scrolls out of the viewport sideways, and no drawn cell is wider than the
 * section. The column headers kept for assistive technology in a clipped 1×1 box are not drawn.
 */
const fitsWidth = (page, root) => page.eval((root) => {
  const section = document.querySelector(root);
  const right = section.getBoundingClientRect().right;
  const clipped = (el) => { const head = el.closest("thead"); return !!head && getComputedStyle(head).overflow === "hidden" && head.getBoundingClientRect().width <= 1; };
  return { overflow: document.documentElement.scrollWidth - window.innerWidth, sectionRight: Math.round(right), width: window.innerWidth,
    wide: [...section.querySelectorAll("th, td, dd, dt")].filter((el) => !clipped(el) && el.getBoundingClientRect().right > right + 1)
      .map((el) => `${el.tagName}.${el.className[0]}:${Math.round(el.getBoundingClientRect().right - right)}px:${(el.textContent ?? "").slice(0, 40)}`) };
}, root);

/** Open a host's detail page from the Machines list by its row's "Open detail" button; returns the page's hash. */
async function openDetail(p, name) {
  // On a phone the nav is behind the header's menu: the hash route reaches the same view without a reload.
  if (await p.eval(() => [...document.querySelectorAll('[role="radio"]')].some((el) => el.textContent.trim() === "Machines" && el.getClientRects().length > 0))) await p.textClick("Machines", '[role="radio"]');
  else await p.eval(() => { location.hash = "#/machines"; });
  // The host's own row reads online first: a connecting host is not asked, so its section would say "no source".
  await p.until((label) => [...document.querySelectorAll('[data-testid="s6-machine-row"]')].some((row) => row.textContent.includes(label) && /online/i.test(row.getAttribute("data-health") ?? "")), `${name}'s row online`, 15_000, name);
  await p.eval((label) => [...document.querySelectorAll('[data-testid="s6-row-detail"]')].find((b) => (b.getAttribute("aria-label") ?? "").includes(label)).click(), name);
  await p.until((selector) => document.querySelector(selector) !== null && document.querySelector(selector)?.getAttribute("aria-busy") !== "true", `${name}'s health read`, 15_000, SECTION);
  return p.eval(() => location.hash);
}
const backToList = async (p) => { await p.click('[data-testid="x4-detail-back"]'); await p.until(() => document.querySelector('[data-testid="s6-machine-row"]') !== null, "back on the Machines list", 8000); };

let cloud;
let browser;
try {
  cloud = await localCloud(dist);
  const a = coreOf("a");
  const b = coreOf("b");
  const hostA = await cloud.startHost(true, a.counted, ROOM_A);
  await cloud.startHost(false, b.counted, ROOM_B); // read scope: the section must still offer "Check again", and nothing to manage

  // HV_HEALTH_PRESET=phone|desktop runs one size (the whole flow either way).
  for (const [preset, size, label] of [["desktop", { width: 1440, height: 900 }, "desktop"], ["phone", { width: 390, height: 844 }, "phone"]].filter(([preset]) => !process.env.HV_HEALTH_PRESET || process.env.HV_HEALTH_PRESET === preset)) {
    browser = await firefox({ preset });
    const p = await browser.page(cloud.base + "/?offline", size);
    await openGate(p, cloud.endpoint);
    await pair(p, cloud, ROOM_B);
    if (preset === "desktop") {
      await p.navigate(cloud.base + "/?offline");
      await sleep(400);
      await openGate(p, cloud.endpoint);
      await pair(p, cloud, ROOM_A);
    }
    await p.navigate(cloud.base + "/");
    await p.until((selector) => document.querySelectorAll(selector).length >= 1, "a paired host online", 15_000, ONLINE_HOSTS);

    if (preset === "desktop") {
      await p.until((selector) => document.querySelectorAll(selector).length === 2, "both paired hosts online", 15_000, ONLINE_HOSTS);
      // (a) A online: the section reads once on mount — layers, a queue line, the quota line, one check button named for A.
      const hashA = await openDetail(p, ROOM_A);
      const first = await readSection(p);
      assert.equal(first.state, "current", `A's first read: ${JSON.stringify(first.rows)}; asks=${a.state.asks}; err=${JSON.stringify(p.err())}`);
      assert.equal(first.busy, null, "the read is done");
      assert.match(first.heading, new RegExp(`Health of .*${ROOM_A}`), first.heading);
      assert.deepEqual(first.layers.map((layer) => [layer.layer, layer.state]), [["gate", "current"], ["adapter", "current"], ["backend", "current"], ["backend", "current"]], JSON.stringify(first.layers));
      assert.deepEqual(first.buttons.map((button) => button.label), [`Check again: ${ROOM_A}`], "one button, named for its host; nothing to manage");
      assert.equal(first.statuses, 1, "one polite status (the state pill), not one a sample");
      assert.ok(first.rows.some((row) => row.kind === "queue" && /queue: 0/.test(row.cells[0] ?? "") && /ceiling 4000/.test(row.cells[1] ?? "")), `a queue line with its ceiling: ${JSON.stringify(first.rows)}`);
      assert.ok(first.rows.some((row) => row.kind === "quotaNone" && /No quota source yet/.test(row.cells[0] ?? "")), "the quota line says there is no source, not 'unlimited'");
      const liveness = first.probes.find((row) => (row.cells[0] ?? "").includes("liveness"));
      assert.equal(liveness?.state, "few", `the hello's liveness probe is under five: ${JSON.stringify(liveness)}`);
      assert.ok(first.probes.every((row) => nOf(row) < 5 && !hasP95(row)), "A was asked once: nothing has a percentile yet");
      const aMarks = ownMarks(first);
      assert.equal(a.state.asks, 1, "one health.ask reached A's adapter on mount");

      // (a2) the read the user asks for is interrupted by the host going away: said in the section, toasted once.
      a.state.holdMs = 900;
      await p.click('[data-testid="fleet-health-check"]');
      await p.until((selector) => document.querySelector(selector)?.getAttribute("aria-busy") === "true", "A's second read in flight", 6000, SECTION);
      hostA.stop();
      const aStoppedAt = Date.now();
      await p.until((selector) => document.querySelector(selector)?.getAttribute("data-state") === "partial", "the interrupted read is 'partial'", 20_000, SECTION);
      const partial = await readSection(p);
      assert.match(partial.alert ?? "", /Could not read this host’s health: (Disconnected|Timed out)/, `the alert says the failure: ${partial.alert}`);
      assert.deepEqual(ownMarks(partial), aMarks, "the marks of the last answered read stay while the read failed");
      // The fleet's own "reconnecting" toast may be there too; the section's sentence is there exactly once.
      const toasts = await p.eval(() => [...document.querySelectorAll(".hv-toast")].map((el) => el.textContent.replace(/\s+/g, " ").trim()));
      assert.equal(toasts.filter((text) => /Could not read this host’s health again/.test(text)).length, 1, `one toast for the click that asked: ${JSON.stringify(toasts)}`);
      a.state.holdMs = 0;

      // (b) B: structural events re-read its inventory — 22 TUI refreshes, 6 hc refreshes.
      await backToList(p);
      const deviceB = b.state.tui.subscribeCalls.at(-1).device;
      for (let i = 0; i < 22; i += 1) { b.state.tui.notify(deviceB, { type: "pane.changed", pane: "b-server" }); await sleep(170); }
      for (let i = 0; i < 6; i += 1) { b.state.hc.notify(deviceB, { type: "terminal.created", terminal: `t${i}` }); await sleep(170); }
      await sleep(400);
      const asksBBefore = b.state.asks;
      const hashB = await openDetail(p, ROOM_B);
      const second = await readSection(p);
      assert.equal(second.state, "current");
      assert.notEqual(second.host, first.host, "another host, another id");
      assert.match(await p.eval(() => document.querySelector('[data-testid="x4-detail-facts"]')?.textContent ?? ""), /read scope/, "B is paired at read scope");
      const session = findRow(second, "adapter", "session");
      assert.ok(session && nOf(session) >= 20 && hasP50(session) && hasP95(session), `≥ 20 adapter → backend round trips of one family give p50 and p95: ${JSON.stringify(session)}`);
      const terminals = findRow(second, "adapter", "terminals");
      assert.ok(terminals && nOf(terminals) >= 5 && nOf(terminals) < 20 && hasP50(terminals) && !hasP95(terminals), `5–19 give p50 only, never p95: ${JSON.stringify(terminals)}`);
      assert.equal(second.probes.find((row) => row.source === "adapter" && (row.cells[0] ?? "").includes("liveness"))?.state, "few", "under five: 'few'");
      const fromBrowser = findRow(second, "browser", "session");
      assert.ok(fromBrowser && nOf(fromBrowser) >= 20 && hasP95(fromBrowser), "this browser's own round trips to B's adapter are rows too");
      assert.ok(second.rows.some((row) => row.kind === "queue" && /ceiling 4000/.test(row.cells[1] ?? "")), "a queue line");
      assert.ok(second.rows.some((row) => row.kind === "quotaNone"), "the quota line");
      assert.equal(second.statuses, 1, "still one polite status");
      assert.deepEqual(second.buttons.map((button) => button.label), [`Check again: ${ROOM_B}`], "at read scope: the check button, no management button");
      // The accessibility tree reads source and unit: column headers are scoped, every probe row names its source, its count in 60 s and its unit.
      const headers = await p.eval((selector) => [...document.querySelectorAll(`${selector} th[scope="col"]`)].map((th) => th.textContent.trim()), SECTION);
      assert.deepEqual(headers, ["Source · samples", "Subject", "State", "Failures", "Latency", "Measured"]);
      assert.ok(second.probes.every((row) => /samples in 60 s/.test(row.cells[0] ?? "") && (row.cells[4] === "—" || /ms/.test(row.cells[4] ?? ""))), `every row carries its count in the window and its unit: ${JSON.stringify(second.probes.slice(0, 3))}`);
      if (shots) { await settle(p); await writeFile(join(shots, `desktop-${size.width}x${size.height}.png`), await p.screenshot()); }
      for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(p, SECTION, theme), [], `${theme}: every text of the section leaves ≥ 4.5:1`);

      // "Check again" asks B's adapter — and only B's.
      assert.equal(b.state.asks, asksBBefore + 1, "mounting B's section asked B's adapter once");
      const asksBeforeClick = b.state.asks;
      b.state.holdMs = 400; // held so "in flight" is seen however fast the loop polls
      await p.click('[data-testid="fleet-health-check"]');
      await p.until((selector) => document.querySelector(selector)?.getAttribute("aria-busy") === "true", "B's second read in flight", 4000, SECTION);
      b.state.holdMs = 0;
      await p.until((selector) => document.querySelector(selector)?.getAttribute("aria-busy") !== "true", "B's second read done", 15_000, SECTION);
      assert.equal(b.state.asks, asksBeforeClick + 1, "one more health.ask reached B");
      assert.equal(a.state.asks, 2, "A's adapter was not asked again (its held ask was the second)");
      const bReadAt = Date.now();
      const bMarks = ownMarks(await readSection(p));

      // (b3) the window closes on a page left open: 60 s after the read that answered, B's marks are
      // older marks by themselves — nothing was asked for it — until "Check again" reads the host.
      await sleep(Math.max(0, Math.max(aStoppedAt, bReadAt) + 61_000 - Date.now()));
      const aged = await readSection(p);
      assert.equal(aged.state, "stale", `B's marks outlived their window on their own: ${JSON.stringify(aged.state)}; asked=${b.state.asks}`);
      assert.equal(b.state.asks, asksBeforeClick + 1, "turning old asked nothing: no poll, no timer that reads");
      assert.ok(aged.probes.every((row) => row.state === "stale"), `every mark of B is an older one: ${JSON.stringify(aged.probes.map((row) => [row.state, row.cells[0], row.cells[5]]))}`);
      assert.deepEqual(ownMarks(aged), bMarks, "the same marks as the last answered read, with their own times");
      await p.click('[data-testid="fleet-health-check"]');
      await p.until((selector) => document.querySelector(selector)?.getAttribute("data-state") === "current", "B read again is current", 15_000, SECTION);
      assert.equal(b.state.asks, asksBeforeClick + 2, "'Check again' on an old section reads B once more");

      // (a3) A away: past the quiet threshold (45 s) its adapter reads offline; past the window (60 s
      // after the read that answered) its marks are the old ones with their own times — not 0.
      await p.eval((hash) => { location.hash = hash; }, hashA);
      await p.until((selector) => document.querySelector(`${selector} [data-layer="adapter"]`)?.getAttribute("data-state") === "error", "A's adapter layer reads offline", 20_000, SECTION);
      await p.until((selector) => document.querySelector(selector)?.getAttribute("aria-busy") !== "true", "A's section settled", 20_000, SECTION);
      const gone = await readSection(p);
      assert.equal(gone.state, "stale", `A offline shows old marks, not 'current' and not 'no source': ${JSON.stringify(gone)}`);
      assert.deepEqual(gone.layers.map((layer) => [layer.layer, layer.state]), [["gate", "current"], ["adapter", "error"], ...gone.layers.slice(2).map((layer) => [layer.layer, layer.state])], "the Gate's roster mark stays current; the backends keep their own word");
      assert.ok(gone.layers.slice(2).every((layer) => layer.state !== "error"), "no backend is made an error by the adapter's");
      assert.match(gone.layers[1]?.text ?? "", /not answering/i);
      assert.deepEqual(ownMarks(gone), aMarks, "every mark of A is the one read before, with its own 'measured' time");
      const ownProbes = gone.probes.filter((row) => !/^Gate hello/.test(row.cells[0] ?? ""));
      assert.ok(ownProbes.length > 0 && ownProbes.every((row) => row.state === "stale"), `each of A's own marks reads as an older mark: ${JSON.stringify(ownProbes.map((row) => [row.cells[0], row.state]))}`);
      assert.ok(gone.probes.filter((row) => /^Gate hello/.test(row.cells[0] ?? "")).every((row) => row.state !== "stale"), "the Gate's own rows are judged by the Gate's last hello, not by A's");
      assert.equal(gone.rows.some((row) => row.kind === "emptyWindow"), false, "no 'no command in the last 60 s' for a host that is away");
      assert.ok(!gone.rows.some((row) => /samples in 60 s/.test(row.cells[0] ?? "") && nOf(row) === 0), "nothing reads 0");
      assert.ok(gone.probes.every((row) => nOf(row) < 5), "B's numbers never show under A");
      if (shots) { await settle(p); await writeFile(join(shots, `desktop-${size.width}x${size.height}-offline.png`), await p.screenshot()); }
      assert.equal(a.state.asks, 2, "an offline host is not asked again: its adapter cannot answer");
      assert.equal(b.state.asks, asksBeforeClick + 2, "showing A asked B nothing either");
      console.log(`Firefox ${browser.ver}: fleet-health ${label} — A read, interrupted (alert + one toast), offline with its old marks; B with p50/p95 ≥ 20, p50 only at 5–19, 'few' under 5, queue + quota lines, check asks only B; marks outlive their window by themselves, 'Check again' reads B once more; contrast ≥ 4.5:1 both themes`);
    } else {
      // (c) the phone: the same section folds into labelled blocks, every control is a 44×44 target, nothing scrolls sideways.
      const hash = await openDetail(p, ROOM_B);
      const section = await readSection(p);
      assert.equal(section.state, "current");
      assert.deepEqual(section.buttons.map((button) => button.label), [`Check again: ${ROOM_B}`]);
      assert.deepEqual(await smallControls(p, SECTION), [], "the check button is at least 44×44");
      const fit = await fitsWidth(p, SECTION);
      assert.ok(fit.overflow <= 0 && fit.wide.length === 0 && fit.sectionRight <= fit.width, `the section fits a ${fit.width}px phone: ${JSON.stringify(fit)}`);
      assert.equal(await p.eval((selector) => getComputedStyle(document.querySelector(`${selector} thead`)).position, SECTION), "absolute", "the column headers are there for assistive technology, out of the phone's flow");
      assert.ok(section.probes.length > 0 && section.probes.every((row) => row.cells.length === 6), "every probe row keeps its six labelled cells");
      if (shots) { await settle(p); await writeFile(join(shots, `phone-${size.width}x${size.height}.png`), await p.screenshot()); }
      for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(p, SECTION, theme), [], `${theme}: phone text ≥ 4.5:1`);
      console.log(`Firefox ${browser.ver}: fleet-health phone — the table folds into labelled blocks at 390×844, 44×44 check button, no sideways scroll, text ≥ 4.5:1 in both themes`);
    }
    // Nothing was written: every method either backend was asked is a read.
    const written = [...a.state.hc.rpcCalls, ...a.state.tui.rpcCalls, ...b.state.hc.rpcCalls, ...b.state.tui.rpcCalls].filter((call) => /^(pane\.send|agent\.prompt|machine\.(add|connect|rename|rm)|workspace\.(focus|rename|move|close)|tab\.(create|focus|rename|move|close)|pane\.(split|close|focus|resize|swap|move|zoom|rename|clear|release)|worktree\.|layout\.(apply|set))/.test(call.method));
    assert.deepEqual(written, [], `no write reached a backend: ${JSON.stringify(written.map((call) => call.method))}`);
    // Two lines are this fixture's, not the app's (as fleet-firefox.mjs): the gate PWA's CSP refuses the vendor popover's injected <style>, and the local bridge this fixture does not run is refused.
    const expected = /Content-Security-Policy: .*style-src|ws:\/\/127\.0\.0\.1:\d+\/ws/;
    assert.deepEqual(p.err().filter((text) => !expected.test(text)), []);
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await cloud?.close();
}
