// node test/ui/s4-agents-firefox.mjs <isolated build>
// S3b Agents = Agent Inbox (C5): four filter tabs (a real tablist), rows that open into the last
// steps + wait time + Open, reply chips (exactly one pane.send_input + Enter), Handled, Retry,
// the Options menu, alert chips, and herdr.seen — on a read connection (nothing written) and an
// act one (terminal.label and the one chip send only).
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

// "hold" is the tui pane that waits for a decision: the reply chips send to it.
const panes = [
  { pane_id: "start", label: "Start pane" },
  { pane_id: "same", label: "TUI target", agent_status: "idle" },
  { pane_id: "hold", label: "Hold pane", agent_status: "blocked" },
].map((pane) => ({ ...pane, workspace_id: "w", tab_id: "t" }));

// Every terminal's turn and labels as `terminal.get` reports them: the seen flow reads this.
const hcState = new Map([
  ["same", { turn: 4, labels: {}, status: "blocked" }],
  ["busy", { turn: 2, labels: { "herdr.seen": "2" }, status: "working" }],
  ["later", { turn: 3, labels: { "herdr.seen": "3" }, status: "idle" }],
  // A terminal whose program ended: it has a turn, but a receipt on it would say nothing to the next reader.
  ["expired", { turn: 7, labels: {}, status: "idle", state: "finished" }],
]);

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
  await page.until(() => /hc same/.test(document.querySelector("section.hv-s4")?.innerText ?? ""), "agents rows", 8000);
  return { hc, tui, bridge, page };
}

const step = (name) => console.log(`step: ${name}`);
const text = (page, selector) => page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", selector);
/** Clicks a filter tab by its leading word (the tab label carries its count). */
const clickTab = (page, label) => page.eval((word) => {
  const tab = [...document.querySelectorAll('[data-testid="s4-tabs"] [role="tab"]')]
    .find((el) => el.innerText.trim().startsWith(word));
  if (!tab) throw new Error(`No tab ${word}`);
  tab.click();
}, label);
/** Expands (or collapses) the row whose accessible name mentions the pane. */
const expandRow = (page, pane) => page.eval((name) => {
  const row = [...document.querySelectorAll(".hv-s4-rows .hv-row__pick")]
    .find((el) => (el.getAttribute("aria-label") ?? "").includes(name));
  if (!row) throw new Error(`No row ${name}`);
  row.click();
}, pane);

let browser;
try {
  browser = await firefox();

  // ---- read scope: the tabs, the rows, the counts, zero explanations, nothing written ----
  {
    const { hc, tui, bridge, page } = await open(browser, "read");
    const view = "section.hv-s4";
    step("tabs");
    // The default is Needs you when a wait exists: two rows wait here (hc same + tui hold).
    await page.until((sel) => document.querySelectorAll(`${sel} li.hv-s4-item`).length === 2, "the needs rows", 8000, view);
    const tabShape = await page.eval(() => ({
      tablist: document.querySelectorAll('[data-testid="s4-tabs"] [role="tablist"]').length,
      tabs: [...document.querySelectorAll('[data-testid="s4-tabs"] [role="tab"]')].map((el) => el.innerText.replace(/\s+/g, " ")),
      selected: [...document.querySelectorAll('[data-testid="s4-tabs"] [role="tab"]')].find((el) => el.getAttribute("aria-selected") === "true")?.innerText.replace(/\s+/g, " ").trim(),
    }));
    assert.equal(tabShape.tablist, 1, "one tablist");
    assert.deepEqual(tabShape.tabs, ["All 7", "Needs you 2", "Running 1", "Done"], JSON.stringify(tabShape.tabs));
    assert.equal(tabShape.selected, "Needs you 2", "Needs you is the default when a wait exists");
    // Arrow keys move the tab selection (the tablist is a tablist, not a set of links).
    await page.eval(() => document.querySelector('[data-testid="s4-tabs"] [role="tab"]')?.focus());
    // A real key event on the tablist: the right arrow moves (and selects) the next tab.
    await page.eval(() => document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })));
    assert.equal(await page.eval(() => [...document.querySelectorAll('[data-testid="s4-tabs"] [role="tab"]')].find((el) => el.getAttribute("aria-selected") === "true")?.innerText.replace(/\s+/g, " ").trim()), "Running 1", "ArrowRight moved the tab selection");
    await clickTab(page, "Needs you");
    await page.until(() => document.querySelectorAll(`section.hv-s4 li.hv-s4-item`).length === 2, "back on the needs rows", 4000);
    // The pill in the status bar reads the same waitingKeys the tab counts.
    assert.equal(await page.eval(() => document.querySelector('[data-testid="s5-statusbar"] .hv-s5-statusbar-waiting')?.innerText.trim()), "Needs you 2", "the status bar pill agrees with the tab count");
    // Each row has at least one action (§8.4: every row does something), 26 px on a fine pointer.
    const rowShape = await page.eval((sel) => {
      const rows = [...document.querySelectorAll(`${sel} li.hv-s4-item`)];
      return {
        withAction: rows.filter((row) => row.querySelector('[data-testid="s4-open"]') !== null).length,
        heights: [...document.querySelectorAll(".hv-s4-rows .hv-row")].map((row) => Math.round(row.getBoundingClientRect().height)),
        notes: document.querySelectorAll(`${sel} p.hv-s4-note`).length,
        words: document.querySelectorAll(`${sel} .hv-s4-word`).length,
      };
    }, view);
    assert.equal(rowShape.withAction, 2, "each waiting row has an action");
    assert.deepEqual(rowShape.heights.filter((height) => Math.abs(height - 26) > 1), [], `fine rows are 26 px (the item's hairline is not the row): ${JSON.stringify(rowShape.heights)}`);
    // The state is drawn as a glyph and a word, never colour alone: both rows say their word in
    // their accessible names (the closed line) and the opened row repeats it in text.
    const names = await page.eval((sel) => [...document.querySelectorAll(`${sel} .hv-s4-rows .hv-row__pick`)].map((el) => el.getAttribute("aria-label") ?? ""), view);
    assert.ok(names.every((name) => /Needs you/.test(name)), `the row names carry the state word: ${JSON.stringify(names)}`);
    assert.ok(names.every((name) => !/waiting|working|idle/.test(name)), `the words are localized through t(): ${JSON.stringify(names)}`);

    step("open row");
    // Counted from here: the Workbench's live mirror reads paced `pane.read` snapshots while a TUI
    // pane is on screen, so a read that was due when this view opened can still land after it.
    const readsBefore = tui.rpcCalls.filter(({ method }) => method === "pane.read").length;
    await expandRow(page, "hc same");
    await page.until(() => document.querySelectorAll(".hv-s4-detail").length === 1, "the row opened", 4000);
    const detail = await page.eval(() => ({
      steps: document.querySelector(".hv-s4-steps")?.innerText ?? "",
      time: document.querySelector(".hv-s4-statusline .hv-s4-time")?.textContent ?? "",
      word: document.querySelector(".hv-s4-statusline .hv-s4-word")?.innerText ?? "",
      buttons: [...document.querySelectorAll(".hv-s4-rowactions button")].map((el) => el.getAttribute("aria-label") ?? el.innerText),
      chips: document.querySelectorAll(".hv-s4-reply").length,
    }));
    assert.equal(detail.steps, "Open session to read", "no pane.read is made on open; the fallback says so");
    assert.match(detail.time, /^\d+[smhd]$/, "the wait time is in the opened row");
    assert.equal(detail.word, "Needs you", "the opened row repeats the state word");
    assert.ok(detail.buttons.some((label) => label === "Open hc same"), `an Open action: ${JSON.stringify(detail.buttons)}`);
    assert.ok(detail.buttons.some((label) => label === "Mark handled: hc same"), `a Handled action: ${JSON.stringify(detail.buttons)}`);
    assert.equal(detail.chips, 0, "a read connection offers no reply chips");
    // Opening a row reads nothing new: pane.read is the Workbench's call, not this view's.
    assert.equal(tui.rpcCalls.filter(({ method }) => method === "pane.read").length, readsBefore, "no pane.read from opening a row");
    await expandRow(page, "hc same");

    step("zero explanations");
    // The chips that stand for the two waits this page watched are dismissed; with no alert, no
    // explanation line stays, and the whole view is one short screen of words.
    await page.eval(() => [...document.querySelectorAll(".hv-s4-chip > button")].forEach((button) => button.click()));
    await page.until(() => document.querySelectorAll(".hv-s4-chip").length === 0, "the chips are dismissed", 4000);
    assert.equal(await page.eval((sel) => document.querySelectorAll(`${sel} p.hv-s4-note`).length, view), 0, "no explanation note without an alert");
    const words = await page.eval(() => {
      const view = document.querySelector("section.hv-s4");
      const strip = (value) => (value.match(/\S+/g) ?? []).length;
      const actions = [...view.querySelectorAll("button.hv-s4-act, button.hv-s4-reply, .hv-row__action")];
      return strip(view.innerText) - actions.reduce((sum, el) => sum + strip(el.innerText ?? ""), 0);
    });
    assert.ok(words <= 40, `the view is at most 40 words of copy without alerts, got ${words}`);
    // The time badge counts this page's clock, not the backend's: two minutes on, the row reads "2m".
    await page.eval(() => {
      const holder = window;
      holder.__realNow = holder.__realNow ?? Date.now;
      const real = holder.__realNow;
      Date.now = () => real.call(Date) + 120_000;
    });
    await expandRow(page, "hc same");
    await page.until(() => document.querySelector(".hv-s4-statusline .hv-s4-time")?.textContent === "2m",
      "the badge counts up on this page's clock", 6000);
    await page.eval(() => {
      const holder = window;
      if (holder.__realNow) Date.now = holder.__realNow;
    });
    await expandRow(page, "hc same");

    step("tabs and empties");
    await clickTab(page, "Running");
    await page.until(() => document.querySelectorAll(".hv-s4-rows li.hv-s4-item").length === 1, "the running rows", 4000);
    assert.match(await text(page, ".hv-s4-rows"), /hc busy/, "the running tab holds the working row");
    await clickTab(page, "Done");
    await page.until(() => document.querySelectorAll('[data-testid="s4-empty"]').length === 1, "the done empty state", 4000);
    const empty = await page.eval(() => {
      const box = document.querySelector('[data-testid="s4-empty"]');
      const message = [...box.querySelectorAll("h1,h2,h3,h4,p,div")].map((el) => el.childNodes.length && [...el.childNodes].every((n) => n.nodeType === 3) ? el.textContent : null).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      return { message, buttons: box.querySelectorAll("button").length };
    });
    assert.equal(empty.message, "No agent has finished yet", JSON.stringify(empty.message));
    assert.equal(empty.buttons, 1, "the empty state is one sentence and one action");
    await clickTab(page, "All");
    await page.until(() => document.querySelectorAll(".hv-s4-rows li.hv-s4-item").length === 7, "the all rows", 4000);
    assert.match(await text(page, ".hv-s4-statsline"), /^7 panes, \d+ running, \d+ need you(; \d+[smhd]+ of agent time over \d+ turns)?$/, "the All tab carries the one-line session stats");
    assert.equal(await page.eval(() => document.querySelectorAll(".hv-s4-rows .hv-row__pick").length), 7, "every openable pane is one row");

    step("options menu");
    // The settings left the main line: kinds, chime and the indicator set are menu checkboxes.
    await page.click('[data-testid="s4-options"]');
    await page.until(() => document.activeElement?.matches(".ui-dmc__item"), "the menu focused its first item", 4000);
    const menu = await page.eval(() => [...document.querySelectorAll(".ui-dmc__item")].map((el) => ({
      label: el.textContent.trim(),
      checked: el.getAttribute("aria-checked") === "true",
    })));
    assert.deepEqual(menu.map(({ label }) => label), ["Waiting", "Finished", "Pane ended", "Chime on new alerts", "classic", "dots", "symbols"],
      `the options menu: ${JSON.stringify(menu)}`);
    assert.deepEqual(menu.filter(({ checked }) => checked).map(({ label }) => label), ["Waiting", "Finished", "Pane ended", "classic"],
      "the default kinds and the classic indicator set are checked");
    // A kind toggle filters the chips; the preference stays per device.
    hcState.get("busy").status = "blocked";
    hc.notify(hc.subscribeCalls.at(-1).device, { type: "status", terminal: "busy", data: { status: { state: "blocked" } } });
    await page.until(() => [...document.querySelectorAll(".hv-s4-chip")].some((el) => el.innerText.includes("hc busy")), "an alert chip for the new wait", 8000);
    await page.eval(() => [...document.querySelectorAll(".ui-dmc__item")].find((el) => el.textContent.trim() === "Waiting")?.click());
    await page.until(() => document.querySelectorAll(".hv-s4-chip").length === 0, "the Waiting filter hides its chips", 4000);
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s4.alertKinds")), JSON.stringify(["done", "ended"]), "the kinds are a per-device preference");
    await page.eval(() => [...document.querySelectorAll(".ui-dmc__item")].find((el) => el.textContent.trim() === "Waiting")?.click());
    await page.until(() => document.querySelectorAll(".hv-s4-chip").length >= 1, "the filter shows them again", 4000);
    // The indicator set is the third group; the word stays either way.
    await page.eval(() => [...document.querySelectorAll(".ui-dmc__item")].find((el) => el.textContent.trim() === "symbols")?.click());
    await page.until(() => window.localStorage.getItem("herdview.pref.s4.indicators") === '"symbols"', "the set is a per-device preference", 4000);
    await page.key("\uE00C"); // W3C Escape
    await page.until(() => !document.querySelector(".ui-dmc__panel"), "Escape closed the menu", 4000);
    await expandRow(page, "hc busy");
    await page.until(() => /\u00D7/.test(document.querySelector(".hv-s4-statusline")?.innerText ?? ""), "the symbols set is drawn", 4000);
    await page.eval(() => window.localStorage.setItem("herdview.pref.s4.indicators", '"classic"'));

    step("handled");
    await clickTab(page, "Needs you");
    await page.until(() => document.querySelectorAll(".hv-s4-rows li.hv-s4-item").length === 3, "three waiting rows", 4000);
    await expandRow(page, "hc same");
    await page.textClick("Mark handled: hc same");
    await page.until(() => !/hc same/.test(document.querySelector(".hv-s4-rows")?.innerText ?? ""), "handled hides the row", 6000);
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s4.dismissed") !== null), true, "the dismissal is a per-device preference");
    // The status changes and comes back: the mark belonged to that wait only, so the row is back.
    const seenList = hc.rpcCalls.filter(({ method }) => method === "terminal.list").length;
    const statusEvent = (state) => hc.notify(hc.subscribeCalls.at(-1).device, { type: "status", terminal: "same", data: { status: { state } } });
    hcState.get("same").status = "working";
    statusEvent("working");
    await until(() => hc.rpcCalls.filter(({ method }) => method === "terminal.list").length > seenList, 8000);
    await page.until(() => document.querySelectorAll(".hv-s4-rows li.hv-s4-item").length === 2, "a handled wait that ended leaves the other waits", 8000);
    hcState.get("same").status = "blocked";
    statusEvent("blocked");
    await page.until((sel) => /hc same/.test(document.querySelector(sel)?.innerText ?? ""), "a new wait is shown again", 8000, ".hv-s4-rows");

    step("machines row");
    // The machine inventory left this view: one row, one action, no host:port anywhere.
    const isOperator = await page.eval(() => !!document.querySelector('form[action*="__operator"]'));
    const machines = await page.eval(() => ({
      text: document.querySelector('[data-testid="s4-machines"]')?.innerText.replace(/\s+/g, " ").trim() ?? "",
      hosts: document.querySelectorAll("li.hv-s4-host").length,
      action: document.querySelector('[data-testid="s4-open-machines"]')?.getAttribute("aria-label") ?? "",
    }));
    assert.match(machines.text, /Machines\s*2 online/, JSON.stringify(machines.text));
    assert.equal(machines.hosts, 0, "the machine inventory is the Machines view's, not this one's");
    if (machines.action !== "") {
      assert.equal(machines.action, "Open Machines", "the row's action opens the Machines view");
      await page.click('[data-testid="s4-open-machines"]');
      await page.until(() => !!document.querySelector('section[aria-label="Machines"]'), "the Machines view opened", 6000);
    } else {
      // The operator build gates the app's ⌘3 chord (App.tsx:136) and App passes no switch prop
      // yet; the palette stays the route there, so the row shows the count and no dead button.
      assert.ok(isOperator, "the action only hides on an operator build without the switch prop");
    }

    step("read-scope asserts");
    // Read scope: no write RPC, no input, no resize, no focus, and no attach anywhere.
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
    console.log("read: tabs + counts + pill, rows open into time + Open, zero notes, menu, Handled, Machines row, nothing written");
  }

  // ---- act scope: seen/unread through terminal.label, one chip reply through send_input ----
  {
    const { hc, tui, bridge, page } = await open(browser, "act");
    step("seen");
    await expandRow(page, "hc same");
    await page.until(() => [...document.querySelectorAll("button")].some((el) => el.getAttribute("aria-label") === "Mark seen at turn 4"), "a seen control with the row's turn", 8000);
    await page.textClick("Mark seen at turn 4");
    await until(() => hc.rpcCalls.some(({ method, params }) => method === "terminal.label"
      && params.terminal === "same" && JSON.stringify(params.labels) === JSON.stringify({ "herdr.seen": "4" })), 6000);
    assert.equal(hcState.get("same").labels["herdr.seen"], "4", "the label merged, leaving other labels alone");
    await page.until(() => document.querySelectorAll(".hv-s4-rowline[data-unread]").length === 0, "a read turn stops being unread", 6000);
    // A row whose turn is past its receipt shows the unread dot; marking unread lowers the label again.
    hcState.get("same").turn = 5;
    await page.eval(() => window.localStorage.clear());
    // Clearing storage also drops the settled-device prefs the harness seeds; without them the Setup
    // guide opens after the next hello and its modal swallows the shortcut below.
    await page.eval(() => {
      localStorage.setItem("herdview.pref.s8.guideDone", "true");
      localStorage.setItem("herdview.pref.s8.tipsDone", "true");
    });
    await page.navigate(`http://127.0.0.1:${bridge.server.address().port}/`);
    await page.until(() => !!document.querySelector("button"), "app ready again", 12_000);
    await page.eval(() => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "2", metaKey: true, bubbles: true })));
    await page.until(() => !!document.querySelector(".hv-s4-rows .hv-row__pick"), "agents rows again", 8000);
    await expandRow(page, "hc same");
    await page.until(() => [...document.querySelectorAll("button")].some((el) => el.getAttribute("aria-label") === "Mark unread"), "an unread control", 8000);
    await page.until(() => document.querySelectorAll(".hv-s4-rowline[data-unread]").length >= 1, "the unread dot for a turn past the receipt", 8000);
    await page.textClick("Mark unread");
    await until(() => hc.rpcCalls.some(({ method, params }) => method === "terminal.label"
      && params.terminal === "same" && JSON.stringify(params.labels) === JSON.stringify({ "herdr.seen": "4" })), 6000);
    // A finished terminal keeps its turn but takes no label write: the guard reads the terminal's own state.
    await clickTab(page, "All");
    await page.until(() => document.querySelectorAll(".hv-s4-rows li.hv-s4-item").length === 7, "the all rows", 4000);
    await expandRow(page, "hc expired");
    await page.until(() => [...document.querySelectorAll("button")].some((el) => el.getAttribute("aria-label") === "Mark seen at turn 7"), "the finished row's control", 6000);
    await page.textClick("Mark seen at turn 7");
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.deepEqual(hc.rpcCalls.filter(({ method, params }) => method === "terminal.label" && params.terminal === "expired"), [],
      "a terminal whose program ended takes no herdr.seen write");

    step("reply chip");
    // One chip press on the waiting tui pane is exactly one `pane.send_input` — the reply text and
    // a distinct Enter — through the session this page already has. Nothing else is written.
    await expandRow(page, "Hold pane");
    await page.until(() => document.querySelectorAll(".hv-s4-reply").length === 3, "at most three reply chips", 4000);
    assert.deepEqual(await page.eval(() => [...document.querySelectorAll(".hv-s4-reply")].map((el) => el.innerText)), ["yes", "no", "continue"]);
    await page.textClick("yes");
    await until(() => tui.rpcCalls.some(({ method }) => method === "pane.send_input"), 6000);
    const sends = tui.rpcCalls.filter(({ method }) => method === "pane.send_input");
    assert.equal(sends.length, 1, `exactly one send for one chip, got ${JSON.stringify(sends)}`);
    assert.deepEqual(sends[0].params, { pane_id: "hold", text: "yes", keys: ["Enter"] }, "text, then a distinct Enter");
    assert.deepEqual(hc.rpcCalls.filter(({ method }) => method === "terminal.send"), [], "the hc pane the row also waits on is left to its own Open");
    for (const backend of [hc, tui]) {
      assert.deepEqual(backend.inputs, []);
      assert.deepEqual(backend.resizes, []);
      assert.deepEqual(backend.focuses, []);
    }

    step("retry");
    // Retry is one action and no write: the finished hc pane opens in the Workbench, nothing is sent.
    await clickTab(page, "All");
    await page.until(() => document.querySelectorAll(".hv-s4-rows li.hv-s4-item").length === 7, "the all rows", 4000);
    await expandRow(page, "hc expired");
    await page.until(() => document.querySelectorAll('[data-testid="s4-retry"]').length === 1, "a Retry on the finished pane", 4000);
    const sendsBefore = tui.rpcCalls.filter(({ method }) => method === "pane.send_input").length;
    const hcSendsBefore = hc.rpcCalls.filter(({ method }) => method === "terminal.send").length;
    await page.click('[data-testid="s4-retry"]');
    await page.until(() => !document.querySelector("section.hv-s4") && !!document.querySelector(".hv-term-body"), "the Workbench opened the pane", 8000);
    assert.equal(tui.rpcCalls.filter(({ method }) => method === "pane.send_input").length, sendsBefore, "Retry sends no pane input");
    assert.equal(hc.rpcCalls.filter(({ method }) => method === "terminal.send").length, hcSendsBefore, "Retry sends no terminal text");
    assert.deepEqual(tui.inputs, [], "Retry puts no keystrokes in any pane");

    // Act scope changes exactly the methods a reply and a seen mark need, and never the TUI's labels.
    const permitted = new Set(["terminal.list", "terminal.get", "doc.get", "session.snapshot", "pane.read", "terminal.label", "pane.send_input"]);
    const unexpected = [...hc.rpcCalls, ...tui.rpcCalls].filter(({ method }) => !permitted.has(method));
    assert.deepEqual(unexpected.map(({ method }) => method), [], "only inventory reads, terminal.label and the one chip send reach a backend");
    assert.deepEqual(tui.rpcCalls.filter(({ method, scope }) => method === "pane.send_input" && scope === "read"), [], "a chip never sends on a read scope");
    assert.deepEqual(tui.rpcCalls.filter(({ method }) => method === "terminal.label"), [], "the TUI has no seen label");
    assert.deepEqual(hc.rpcCalls.filter(({ method }) => /^terminal\.(keys|run|kill)$/.test(method)), []);
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
    console.log("act: seen/unread through terminal.label, one chip = one pane.send_input + Enter, Retry opens without writing");
  }

  // ---- 390 × 740: 26 px fine rows, 40 px + 44 px targets once the frame is a touch one ----
  {
    const { bridge, page } = await open(browser, "read", { width: 390, height: 740 });
    const fine = await page.eval(() => [...document.querySelectorAll(".hv-s4-rows .hv-row")].map((row) => Math.round(row.getBoundingClientRect().height)));
    assert.deepEqual(fine.filter((height) => Math.abs(height - 26) > 1), [], `a narrow window with a fine pointer keeps 26 px rows: ${JSON.stringify(fine)}`);
    await page.eval(() => { document.documentElement.dataset.touch = "1"; });
    const touch = await page.eval(() => {
      const rows = [...document.querySelectorAll(".hv-s4-rows li.hv-s4-item")];
      const action = document.querySelector('[data-testid="s4-open"]');
      const options = document.querySelector('[data-testid="s4-options"]');
      const rect = action?.getBoundingClientRect();
      const x = rect ? rect.x + rect.width / 2 : -1;
      return {
        heights: [...document.querySelectorAll(".hv-s4-rows .hv-row")].map((row) => Math.round(row.getBoundingClientRect().height)),
        actionVisible: action ? getComputedStyle(action).opacity : "none",
        actionWidth: rect ? Math.round(rect.width) : null,
        actionHits: rect ? [rect.top - 1, rect.bottom + 1].map((y) => action.contains(document.elementFromPoint(x, y))) : null,
        optionsHeight: options ? Math.round(options.getBoundingClientRect().height) : null,
        overflow: document.querySelector("main").scrollWidth - document.querySelector("main").clientWidth,
        dots: (document.querySelector("main").innerText.match(/·/g) ?? []).length,
      };
    });
    assert.deepEqual(touch.heights.filter((height) => Math.abs(height - 40) > 1), [], `coarse rows are 40 px: ${JSON.stringify(touch.heights)}`);
    assert.equal(touch.actionVisible, "1", "the row's action stays visible on a coarse frame (no hover to reveal it)");
    assert.equal(touch.actionWidth, 44, "the row's action is a 44 px target");
    assert.deepEqual(touch.actionHits, [true, true], "its hit area covers the row's 44 px target without growing the row");
    assert.equal(touch.optionsHeight, 44, "the options control reaches the 44 px target");
    assert.equal(touch.overflow, 0, "the phone list does not scroll sideways");
    assert.equal(touch.dots, 0, "no middle-dot string on a phone either");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
    console.log("phone: 26 px fine, 40 px coarse, 44 px targets, actions always visible, no sideways scroll");
  }
  console.log(`Firefox ${browser.ver}: S3b Agent Inbox — tabs, rows with actions, chips send once, Handled, Retry, seen`);
} finally {
  await browser?.close();
}
