// node test/ui/s4-agents-firefox.mjs <isolated build>
// S4 Agents: time in state, state groups, the waiting inbox with "Handled", alert chips and filters,
// and herdr.seen read state — on a read connection (nothing written) and an act one (only terminal.label).
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

const panes = [{ pane_id: "start", label: "Start pane" }, { pane_id: "same", label: "TUI target", agent_status: "idle" }]
  .map((pane) => ({ ...pane, workspace_id: "w", tab_id: "t" }));

// Every terminal's turn and labels as `terminal.get` reports them: the seen flow reads this.
const hcState = new Map([
  ["same", { turn: 4, labels: {}, status: "blocked" }],
  ["busy", { turn: 2, labels: { "herdr.seen": "2" }, status: "working" }],
  ["later", { turn: 3, labels: { "herdr.seen": "3" }, status: "idle" }],
  // A terminal whose program ended: it has a turn, but a receipt on it would say nothing to the next reader.
  ["expired", { turn: 7, labels: {}, status: "idle", state: "finished" }],
]);
let hcBlocked = true;

function fakeHc() {
  const hc = new FakeBackend("hc");
  const rpc = hc.rpc.bind(hc);
  hc.rpc = (method, params, scope) => {
    const row = (id) => {
      const known = hcState.get(id);
      return { address: id, name: `hc ${id}`, turn: known.turn, labels: known.labels, state: known.state ?? "live", status: { state: known.status } };
    };
    hc.rpcResult = method === "terminal.list" ? {
      machines: [{ id: "local", name: "This PC", state: "connected", target: "local" }],
      terminals: [...hcState.keys()].map((id) => ({ address: id, on: "local", name: `hc ${id}`, status: { state: hcState.get(id).status } })),
    } : method === "terminal.get" ? row(String(params.terminal))
      : method === "doc.get" ? { version: 0, value: null } : {};
    if (method === "terminal.label") {
      const known = hcState.get(String(params.terminal));
      known.labels = { ...known.labels, ...params.labels };
    }
    return rpc(method, params, scope);
  };
  return hc;
}

const fakeTui = () => {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: "start", panes, workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }],
    } } : method === "pane.read" ? { text: "Output from start\r\n$ " } : {};
    return rpc(method, params, scope);
  };
  return tui;
};

async function open(browser, scope, size = { width: 1000, height: 900 }) {
  const hc = fakeHc();
  const tui = fakeTui();
  const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: dist, scope, loopback: true, token: null });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, size);
  await page.until(() => !!document.querySelector("button"), "app ready", 12_000);
  // UX7: the Agents view is a place with its own chord, not a chip in the header.
  await page.eval(() => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "2", metaKey: true, bubbles: true })));
  await page.until((sel) => /hc same/.test(document.querySelector(sel)?.innerText ?? ""), "agents rows", 8000, 'section[aria-labelledby="hv-needs-you"]');
  return { hc, tui, bridge, page };
}

const step = (name) => console.log(`step: ${name}`);
const text = (page, selector) => page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", selector);
const status = 'p[role="status"]';

let browser;
try {
  browser = await firefox();

  // ---- read scope: the clock, the groups, the inbox, the chips; nothing is written ----
  {
    const { hc, tui, bridge, page } = await open(browser, "read");
    const needs = 'section[aria-labelledby="hv-needs-you"]';
    // §2.7: the row says "waiting" in words, not only in a colour.
    await page.until((sel) => /waiting/.test(document.querySelector(sel)?.innerText ?? ""), "a waiting row", 6000, needs);
    assert.match(await text(page, needs), /hc same/, "the blocked hc row leads Needs you");
    // Time in state: a badge with a short duration, and the summary line for the session.
    await page.until(() => /^\d+[smhd]$/.test(document.querySelector(".hv-s4-time")?.textContent ?? ""), "a time badge", 6000);
    // The badge counts this page's clock, not the backend's: two minutes on, the same row reads "2m".
    await page.eval(() => {
      const holder = window;
      holder.__realNow = holder.__realNow ?? Date.now;
      const real = holder.__realNow;
      Date.now = () => real.call(Date) + 120_000;
    });
    await page.textClick("Inbox");
    await page.textClick("List");
    await page.until(() => [...document.querySelectorAll(".hv-s4-time")].some((el) => el.textContent === "2m"),
      "the badge counts up on this page's clock", 6000);
    await page.eval(() => {
      const holder = window;
      if (holder.__realNow) Date.now = holder.__realNow;
    });
    // UX7/G63: the heading is glyph + word + a count chip, never " · ".
    // UX7 folds the by-state roster to one line ("All panes n"), so the groups are opened first.
    await page.eval(() => document.querySelector("details.hv-s4-roster > summary")?.click());
    await page.until(() => document.querySelectorAll(".hv-s4-group > h2").length > 0, "the by-state roster", 4000);
    const groups = await page.eval(() => [...document.querySelectorAll(".hv-s4-group > h2")].map((el) => el.textContent.replace(/\s+/g, " ").trim()));
    assert.deepEqual(groups.slice(0, 3), ["? Waiting 1", "• Working 1", "Ready 3"],
      `groups read waiting, working, ready in that order: ${JSON.stringify(groups)}`);
    assert.ok(groups.at(-1)?.includes("No state"), `a row with no reported state comes last: ${JSON.stringify(groups.at(-1))}`);
    assert.match(await text(page, 'section[aria-labelledby="hv-s4-stats"]'), /Working time: 0s[\s\S]*Turns finished: 0/, "the session totals start at zero");
    // F01: the three indicator sets (Classic/Dots/Symbols) are a preference, and the word stays either way.
    step("indicators");
    // UX7: the indicator set and the chime are behind one "Options" disclosure, not a bar of controls.
    await page.eval(() => document.querySelector(".hv-s4-settings > summary")?.click());
    await page.until(() => !!document.querySelector(".hv-s4-settings[open] .hv-s4-indicators"), "options open", 4000);
    assert.equal(await page.eval(() => document.querySelectorAll(".hv-s4-indicators > button[aria-pressed=\"true\"]").length), 1, "one indicator set is chosen");
    assert.match(await text(page, ".hv-s4-indicators"), /classic/, "the plain set is the default");
    await page.textClick("Status indicators: symbols");
    await page.until(() => /\u25D0/.test(document.querySelector(".hv-s4-indicators")?.innerText ?? ""), "the symbols set is drawn", 4000);
    const waitingGroup = await page.eval(() => document.querySelector(".hv-s4-group > h2")?.innerText.replace(/\s+/g, " ") ?? "");
    assert.match(waitingGroup, /\u00D7 Waiting 1/, `the group mark follows the set and the word stays: ${JSON.stringify(waitingGroup)}`);
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s4.indicators")), '"symbols"', "the set is a per-device preference");
    await page.textClick("Status indicators: classic");
    await page.until(() => /\?/.test(document.querySelector(".hv-s4-group > h2")?.innerText ?? ""), "the plain set returns", 4000);
    // The Inbox: waiting rows only, and "Handled" hides one until its status changes.
    step("inbox");
    await page.textClick("Inbox");
    await page.until((sel) => document.querySelector(sel)?.innerText.includes("the longest wait first"), "inbox mode", 6000, needs);
    const inboxRows = await page.eval((sel) => [...document.querySelectorAll(`${sel} li.hv-s4-row`)].map((el) => el.innerText.replace(/[\u25CF\u00D7?\u2022]/g, " ").replace(/\s+/g, " ").trim()), needs);
    assert.equal(inboxRows.length, 1, JSON.stringify(inboxRows));
    assert.match(inboxRows[0], /hc same/);
    // "Handled" is in the row's expanded detail (UX7 moved every secondary action there).
    await page.eval(() => document.querySelector(".hv-s4-row-open")?.click());
    await page.until(() => [...document.querySelectorAll("button")].some((el) => el.getAttribute("aria-label") === "Mark handled: hc same"), "the handled control", 4000);
    await page.textClick("Mark handled: hc same");
    await page.until((sel) => document.querySelector(sel)?.innerText.includes("Every waiting pane is marked handled"), "handled hides the row", 6000, needs);
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s4.dismissed") !== null), true, "the dismissal is a per-device preference");
    // The status changes and comes back: the mark belonged to that wait only, so the row is back.
    const seenList = hc.rpcCalls.filter(({ method }) => method === "terminal.list").length;
    const statusEvent = (state) => hc.notify(hc.subscribeCalls.at(-1).device, { type: "status", terminal: "same", data: { status: { state } } });
    hcState.get("same").status = "working";
    statusEvent("working");
    await until(() => hc.rpcCalls.filter(({ method }) => method === "terminal.list").length > seenList, 8000);
    await page.until((sel) => !/hc same/.test(document.querySelector(sel)?.innerText ?? ""), "a handled wait that ended leaves the inbox", 8000, needs);
    hcState.get("same").status = "blocked";
    statusEvent("blocked");
    await page.until((sel) => /hc same/.test(document.querySelector(sel)?.innerText ?? ""), "a new wait is shown again", 8000, needs);

    step("alerts");
    // Alert chips: a chip may already stand for the wait that was reported by the first snapshot (the
    // session raises a "Needs you" notice for it); a pane nobody has watched change yet has none.
    const chipText = () => page.eval(() => [...document.querySelectorAll(".hv-s4-chip")].map((el) => el.innerText.replace(/\s+/g, " ")));
    assert.equal((await chipText()).some((line) => line.includes("hc busy")), false, "no chip for a pane this page has not watched change");
    hcState.get("busy").status = "blocked";
    hc.notify(hc.subscribeCalls.at(-1).device, { type: "status", terminal: "busy", data: { status: { state: "blocked" } } });
    await page.until(() => [...document.querySelectorAll(".hv-s4-chip")].some((el) => el.innerText.includes("hc busy")), "an alert chip for the new wait", 8000);
    await page.textClick("Alerts: Waiting");
    await page.until(() => document.querySelectorAll(".hv-s4-chip").length === 0, "the Waiting filter hides its chips", 4000);
    await page.textClick("Alerts: Waiting");
    await page.until(() => document.querySelectorAll(".hv-s4-chip").length >= 1, "the filter shows them again", 4000);
    await page.textClick("Dismiss alert: hc busy");
    await page.until(() => ![...document.querySelectorAll(".hv-s4-chip")].some((el) => el.innerText.includes("hc busy")), "a dismissed chip is gone", 4000);
    // Read scope: no write RPC, no input, no resize, no focus, and no attach anywhere.
    step("read-scope asserts");
    const writes = [...hc.rpcCalls, ...tui.rpcCalls].filter(({ scope }) => scope !== "read");
    assert.deepEqual(writes, [], "a read connection writes nothing");
    assert.deepEqual(hc.rpcCalls.filter(({ method }) => method === "terminal.label"), [], "no label write on read");
    for (const backend of [hc, tui]) {
      assert.deepEqual(backend.inputs, []);
      assert.deepEqual(backend.resizes, []);
      assert.deepEqual(backend.focuses, []);
    }
    assert.deepEqual(hc.attachOpens, [], "no attach from the Agents view");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
    console.log("read: time badges, groups, inbox + Handled, alert chips + filter, nothing written");
  }

  // ---- act scope: seen/unread through terminal.label only ----
  {
    const { hc, tui, bridge, page } = await open(browser, "act");
    const needs = 'section[aria-labelledby="hv-needs-you"]';
    // UX7: the seen controls live in the expanded row, so the row is opened first.
    await page.eval(() => [...document.querySelectorAll(".hv-s4-row-open")].find((el) => /hc same/.test(el.getAttribute("aria-label") ?? ""))?.click());
    await page.until(() => [...document.querySelectorAll("button")].some((el) => el.getAttribute("aria-label") === "Mark seen at turn 4"), "a seen control with the row's turn", 8000);
    await page.textClick("Mark seen at turn 4");
    await until(() => hc.rpcCalls.some(({ method, params }) => method === "terminal.label"
      && params.terminal === "same" && JSON.stringify(params.labels) === JSON.stringify({ "herdr.seen": "4" })), 6000);
    assert.equal(hcState.get("same").labels["herdr.seen"], "4", "the label merged, leaving other labels alone");
    await page.until(() => document.querySelectorAll(".hv-s4-unread").length === 0, "a read turn stops being unread", 6000);
    // A row whose turn is past its receipt shows the unread dot; marking unread lowers the label again.
    hcState.get("same").turn = 5;
    await page.eval(() => window.localStorage.clear());
    await page.navigate(`http://127.0.0.1:${bridge.server.address().port}/`);
    await page.until(() => !!document.querySelector("button"), "app ready again", 12_000);
    await page.eval(() => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "2", metaKey: true, bubbles: true })));
    await page.until(() => !!document.querySelector(".hv-s4-row-open"), "agents rows again", 8000);
    await page.eval(() => [...document.querySelectorAll(".hv-s4-row-open")].find((el) => /hc same/.test(el.getAttribute("aria-label") ?? ""))?.click());
    await page.until(() => [...document.querySelectorAll("button")].some((el) => el.getAttribute("aria-label") === "Mark unread"), "an unread control", 8000);
    await page.until(() => document.querySelectorAll(".hv-s4-unread").length >= 1, "the unread dot for a turn past the receipt", 8000);
    await page.textClick("Mark unread");
    await until(() => hc.rpcCalls.some(({ method, params }) => method === "terminal.label"
      && params.terminal === "same" && JSON.stringify(params.labels) === JSON.stringify({ "herdr.seen": "4" })), 6000);
    // A finished terminal keeps its turn but takes no label write: the guard reads the terminal's own state.
    await page.eval(() => [...document.querySelectorAll(".hv-s4-row-open")].find((el) => /hc expired/.test(el.getAttribute("aria-label") ?? ""))?.click());
    await page.until(() => [...document.querySelectorAll("button")].some((el) => el.getAttribute("aria-label") === "Mark seen at turn 7"), "the finished row's control", 6000);
    await page.textClick("Mark seen at turn 7");
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.deepEqual(hc.rpcCalls.filter(({ method, params }) => method === "terminal.label" && params.terminal === "expired"), [],
      "a terminal whose program ended takes no herdr.seen write");
    // Act scope changes exactly one method beyond the reads: `terminal.label`, and never the TUI's.
    const permitted = new Set(["terminal.list", "terminal.get", "doc.get", "session.snapshot", "pane.read", "terminal.label"]);
    const unexpected = [...hc.rpcCalls, ...tui.rpcCalls].filter(({ method }) => !permitted.has(method));
    assert.deepEqual(unexpected.map(({ method }) => method), [], "only inventory reads and terminal.label reach a backend");
    assert.deepEqual(tui.rpcCalls.filter(({ method }) => method === "terminal.label"), [], "the TUI has no seen label");
    assert.deepEqual(hc.rpcCalls.filter(({ method }) => /^terminal\.(send|keys|run|kill)$/.test(method)), []);
    for (const backend of [hc, tui]) {
      assert.deepEqual(backend.inputs, []);
      assert.deepEqual(backend.resizes, []);
      assert.deepEqual(backend.focuses, []);
    }
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
    console.log("act: Mark seen writes herdr.seen through terminal.label, Mark unread lowers it, unread dot, nothing else written");
  }
  // ---- 390 × 740 (§2.7/§3.4): the same view, a 44 px row, and the row's one button still whole ----
  {
    const { bridge, page } = await open(browser, "read", { width: 390, height: 740 });
    const needs = 'section[aria-labelledby="hv-needs-you"]';
    await page.until((sel) => document.querySelectorAll(`${sel} li.hv-s4-row`).length >= 1, "phone rows", 8000, needs);
    const phone = await page.eval((sel) => {
      const rows = [...document.querySelectorAll(`${sel} li.hv-s4-row`)];
      const buttons = rows.map((row) => row.querySelector("button.hv-s4-row-open"));
      return {
        heights: rows.map((row) => Math.round(row.getBoundingClientRect().height)),
        labels: buttons.map((button) => button?.getAttribute("aria-label") ?? ""),
        overflow: document.querySelector("main").scrollWidth - document.querySelector("main").clientWidth,
        dots: (document.querySelector("main").innerText.match(/·/g) ?? []).length,
      };
    }, needs);
    assert.deepEqual(phone.heights.filter((height) => Math.abs(height - 44) > 1), [],
      `every phone row is 44 ± 1 px, got ${JSON.stringify(phone.heights)}`);
    assert.ok(phone.labels.every((label) => /, .+, (waiting|working|idle|done|re-checking)$/.test(label)),
      `each row still reads pane, workspace, state: ${JSON.stringify(phone.labels)}`);
    assert.equal(phone.overflow, 0, "the phone list does not scroll sideways");
    assert.equal(phone.dots, 0, "no middle-dot string on a phone either");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
    console.log("phone: 44 px rows, one whole-row button per pane, no sideways scroll, no middle dots");
  }
  console.log(`Firefox ${browser.ver}: S4 Agents — clock, groups, inbox, alerts, seen`);
} finally {
  await browser?.close();
}
