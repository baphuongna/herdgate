// node test/ui/s4-agents-firefox.mjs <isolated build>
// Agents v4 (§13.6): one board of lanes (Needs you / Running / Done) with a filter menu and a
// search instead of tabs; a picked card opens the detail panel (state + wait time + Open, the
// decision card's reply options insert a draft without sending, Handled, Retry, seen/unread),
// the Options menu and alert chips — on a read connection (nothing written) and an act one.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { assertRowFaces44, firefox, rowFaces } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

// "hold" is the tui pane that waits for a decision: the reply chips insert its draft.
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
      return { address: id, name: `hc ${id}`, turn: known.turn, labels: known.labels, state: known.state ?? "live", status: { state: known.status, app: "pi" } };
    };
    hc.rpcResult = method === "terminal.list" ? {
      machines: [{ id: "local", name: "This PC", state: "connected", target: "local" }],
      terminals: [...hcState.keys()].map((id) => ({ address: id, on: "local", name: `hc ${id}`, status: { state: hcState.get(id).status, app: "pi" } })),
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
    // Đợt 4c (5479ce65): a Herdr pane is an agent only when `snapshot.agents[]` names it, and a herdr-core
    // terminal only with `status.app`/a known argv — so the fixture says so for every pane it counts.
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: "start", panes, agents: panes.map((pane) => ({ ...pane, agent: "pi", terminal_title: pane.label, terminal_title_stripped: pane.label })),
      workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }],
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
const BOARD = '[data-testid="agents4-board"]';
/** Waits for the board to draw `count` cards (lane placement settles after a short delay). */
const cards = (page, count, label, ms = 4000) => page.until((sel, n) => document.querySelectorAll(`${sel} li.ui-aic__card`).length === n, label, ms, BOARD, count);
/** Picks the card whose title is `title`: its main button folds it open and selects it for the detail panel.
 *  Titles are "program · name" since đợt 4c (5479ce65): "pi · hc same". */
const pickCard = (page, title) => page.eval((sel, name) => {
  const card = [...document.querySelectorAll(`${sel} li.ui-aic__card`)]
    .find((li) => li.querySelector(".ui-aic__title")?.textContent.trim() === name);
  if (!card) throw new Error(`No card ${name}`);
  card.querySelector(".ui-aic__card-main").click();
}, BOARD, title);
/** O5b-3 (06/12/2026): after a reply chip, the pane's composer is open on its own — the pane's "Reply…"
 *  door is gone, the reply is the draft on screen and the keyboard is on it — so only Send is left. */
const composerOpened = (key, value) => {
  const area = document.querySelector(`[data-composer-pane="${key}"] textarea`);
  return area?.value === value && area.getClientRects().length > 0 && document.activeElement === area
    && ![...document.querySelectorAll('.hv-pane button')].some((b) => b.textContent.trim() === "Reply…");
};
/** Blueprint §14 A6: the view's text leaves under WCAG contrast, measured in one theme (the same audit
 *  ux-views and s8-shell run: first opaque ancestor background; disabled controls skipped). */
const contrast = (page, theme) => page.eval(async (theme) => {
  const root = document.documentElement, before = root.dataset.theme;
  root.dataset.theme = theme;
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
  const bgOf = (el) => { for (let node = el; node && node !== root; node = node.parentElement) { const c = parse(getComputedStyle(node).backgroundColor); if (c && c.a >= 0.999) return c; } return parse(getComputedStyle(document.body).backgroundColor) ?? { r: 17, g: 15, b: 13, a: 1 }; };
  const fails = [];
  for (const el of document.querySelector(".hv-s4").querySelectorAll("*")) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0 || s.visibility === "hidden" || s.display === "none" || s.opacity === "0") continue;
    if (el.closest(":disabled, [aria-disabled=\"true\"]")) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)) continue;
    if (!/\p{L}|\p{N}/u.test(el.textContent.trim())) continue;
    const size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && (Number(s.fontWeight) || 400) >= 700);
    const fg = parse(s.color), bg = bgOf(el);
    const c = fg && bg ? Math.round(ratio(fg, bg) * 100) / 100 : null;
    if (c == null || c < (large ? 3 : 4.5)) fails.push({ where: el.tagName.toLowerCase() + "." + String(el.className).split(/\s+/)[0], text: el.textContent.trim().slice(0, 30), c });
  }
  root.dataset.theme = before;
  return fails;
}, theme);
const FILTER = '[data-testid="agents4-filter"]';
const LANES = '[data-testid="agents4-lanes"]';
/** Opens the facet card from its trigger the way a person does: the card is a popover in the top layer. */
const openFilter = async (page) => {
  await page.click(`${FILTER} .hv-filter-menu__trigger`);
  await page.until((sel) => {
    const card = document.querySelector(`${sel} .ui-fmc`);
    if (!card) return false;
    const r = card.getBoundingClientRect();
    return r.width >= 240 && r.left >= 0 && r.right <= window.innerWidth && document.querySelector(`${sel} .hv-filter-menu__trigger`).getAttribute("aria-expanded") === "true";
  }, "the filter card opens at its own width, inside the frame", 4000, FILTER);
};
/** Escape closes the card and the focus returns to the trigger (the vendor popover's rule). */
const closeFilter = async (page) => {
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(`${sel} .ui-fmc`) && document.activeElement?.matches(`${sel} .hv-filter-menu__trigger`), "Escape closed the filter card and returned the focus to its trigger", 4000, FILTER);
};
/** Picks one lane on the board's lane filter (the radiogroup with its numbers, mission-control's model). */
const pickLane = (page, label) => page.eval((word) => {
  const option = [...document.querySelectorAll('[data-testid="agents4-lanes"] .ui-segc__opt')]
    .find((el) => el.querySelector(".ui-segc__label")?.textContent.trim() === word);
  if (!option) throw new Error(`No lane ${word}`);
  option.click();
}, label);
/** Every lane of the filter as drawn: its word and the number beside it. */
const laneChips = (page) => page.eval(() => [...document.querySelectorAll('[data-testid="agents4-lanes"] .ui-segc__opt')]
  .map((el) => ({ label: el.querySelector(".ui-segc__label")?.textContent.trim() ?? "", count: el.querySelector(".ui-segc__count")?.textContent.trim() ?? "", checked: el.getAttribute("aria-checked") === "true" })));
/** Drops every filter through the menu's own "Clear all" (disabled when nothing is picked). */
const clearFilter = (page) => page.eval(() => {
  const clear = document.querySelector('[data-testid="agents4-filter"] .ui-fmc__clear');
  if (clear && !clear.disabled) clear.click();
});
/** Types into the search field the way a person does: the native setter, then an input event React reads. */
const search = (page, value) => page.eval((next) => {
  const host = document.querySelector('[data-testid="agents4-search"]');
  const input = host?.matches("input") ? host : host?.querySelector("input");
  if (!input) throw new Error("No search field");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, value);
/** The lane counts the board draws, by instance (D05: needs/running/done, then idle, then unknown) and lane name. */
const laneCounts = (page) => page.eval((sel) => Object.fromEntries(
  ["main", "idle", "unknown"].map((group) => [group, Object.fromEntries([...document.querySelectorAll(`${sel} .hv-agent-board[data-group="${group === "main" ? "main" : "tail"}"]${group === "main" ? ":not([data-lane])" : `[data-lane="${group}"]`} section.ui-aic__lane`)]
    .map((lane) => [lane.getAttribute("aria-label"), Number(lane.querySelector(".ui-aic__count")?.textContent.trim() ?? NaN)]))])), BOARD);
const MAIN = '[data-testid="agents4-board"] .hv-agent-board[data-group="main"]';
const detailOpen = (page, ms = 4000) => page.until(() => !!document.querySelector('[data-testid="s4-detail"]'), "the detail panel opened", ms);

let browser;
try {
  browser = await firefox();

  // ---- read scope: the board, the counts, the filter, zero explanations, nothing written ----
  {
    const { hc, tui, bridge, page } = await open(browser, "read");
    const view = "section.hv-s4";
    step("board");
    // One board holds every openable pane: 7 cards, the lanes counting needs/running/done — and, since D05,
    // "rảnh" (idle) and "chưa biết" (no reported state) as lanes of their own: nothing finished is filed
    // as idle and nothing idle as finished.
    await cards(page, 7, "every openable pane is one card", 8000);
    // The vendor board moves a card to its lane after a short settle; wait for the lane counts.
    await page.until((sel) => {
      const main = document.querySelector(`${sel} .hv-agent-board[data-group="main"]`);
      const count = (root, name) => root.querySelector(`section.ui-aic__lane[aria-label="${name}"] .ui-aic__count`)?.textContent.trim();
      const tail = (lane) => main.parentElement.querySelector(`.hv-agent-board[data-lane="${lane}"]`);
      return count(main, "Needs you") === "2" && count(main, "Running") === "1" && count(main, "Done") === "0"
        && count(tail("idle"), "Done") === "3" && count(tail("unknown"), "Done") === "1";
    }, "the lane counts", 6000, BOARD);
    assert.deepEqual(await laneCounts(page), {
      main: { "Needs you": 2, Running: 1, Done: 0 }, idle: { Done: 3 }, unknown: { Done: 1 },
    }, "two waits (hc same + tui hold), one working, three idle (hc later, hc expired, tui same), one with no reported state (tui start) — none finished");
    // The lane words are the pane-lane table's, swapped in over the vendor's English by kit.css: read the
    // computed `content` of the lane names (the vendor's own text sits at font-size 0).
    const laneWords = await page.eval((sel) => [...document.querySelectorAll(`${sel} .ui-aic__lane`)].map((lane) => ({
      group: lane.closest(".hv-agent-board")?.getAttribute("data-lane") ?? "main",
      shown: getComputedStyle(lane.querySelector(".ui-aic__lane-name"), "::after").content.replace(/^"|"$/g, ""),
    })), BOARD);
    assert.deepEqual(laneWords.filter((lane) => lane.group === "main").map((lane) => lane.shown), ["Needs you", "Running", "Finished"], "the main instance's three lanes");
    assert.deepEqual(laneWords.filter((lane) => lane.group !== "main").map((lane) => lane.shown), ["Idle", "Unknown"], "the tails say their own lane");
    // Dropped: "Needs you is the default tab" — there are no tabs; the Needs you lane always leads the board.
    // The pill in the status bar reads the same waitingKeys the lane counts (the bar starts folded).
    if (!(await page.eval(() => !!document.querySelector('[data-testid="s5-statusbar"]')))) {
      await page.click('[data-testid="s5-statusbar-min"] button');
      await page.until(() => !!document.querySelector('[data-testid="s5-statusbar"]'), "status bar shown");
    }
    assert.equal(await page.eval(() => document.querySelector('[data-testid="s5-statusbar"] .hv-s5-statusbar-waiting')?.innerText.trim()), "Needs you 2", "the status bar pill agrees with the Needs you lane");
    // The screen-reader line of the board says the same counts in words.
    assert.match(await page.eval((sel) => document.querySelector(`${sel} .ui-aic__sr`)?.textContent ?? "", BOARD), /^2 need you, 1 running$/, "the board announces its counts (the main instance's line)");
    assert.equal(await page.eval((sel) => document.querySelectorAll(`${sel} .ui-aic__sr`).length, BOARD), 3, "each instance announces its own");
    // Every waiting card is a waiting card in the DOM too (the state is a word, never colour alone),
    // and its in-card Approve/Reject is hidden: answers belong to the detail panel's decision card.
    const cardShape = await page.eval((sel) => {
      const waiting = [...document.querySelectorAll(`${sel} li.ui-aic__card[data-status="waiting"]`)];
      return {
        answers: document.querySelector(sel)?.getAttribute("data-answers"),
        waiting: waiting.length,
        words: waiting.map((card) => card.querySelector(".ui-aic__state-word")?.textContent ?? ""),
        actionsShown: waiting.filter((card) => {
          const actions = card.querySelector(".ui-aic__actions");
          return actions !== null && getComputedStyle(actions).display !== "none";
        }).length,
        notes: document.querySelectorAll("section.hv-s4 p.hv-s4-note").length,
      };
    }, BOARD);
    assert.equal(cardShape.answers, "none", "the board offers no in-card answers");
    assert.equal(cardShape.waiting, 2, "two waiting cards");
    assert.ok(cardShape.words.every((word) => /Waiting for you/.test(word)), `waiting cards say their word: ${JSON.stringify(cardShape.words)}`);
    assert.equal(cardShape.actionsShown, 0, "no Approve/Reject on a waiting card");
    // Dropped: the 26 px row height — cards are the vendor board's, not kit rows (the Machines row keeps it, below).

    step("lane filter");
    // The board's primary control is a radiogroup of lanes with their numbers (blocks/mission-control): one
    // filter state governs the board, the summary line and the chips. Every lane is offered, empty ones too —
    // "Finished 0" is a fact about the board, not a missing row.
    const chips = await laneChips(page);
    assert.deepEqual(chips.map(({ label }) => label), ["All", "Needs you", "Running", "Finished", "Idle", "Unknown"], `the lane filter's words: ${JSON.stringify(chips)}`);
    const laneTotal = chips.slice(1).reduce((n, chip) => n + Number(chip.count), 0);
    assert.equal(Number(chips[0].count), 7, `"All" counts every card: ${JSON.stringify(chips)}`);
    assert.equal(laneTotal, 7, `each card is counted in exactly one lane: ${JSON.stringify(chips)}`);
    assert.equal(chips[0].checked, true, "every lane is shown at first");
    // One lane at a time, and the toolbar's count follows it: the board hides what the lane does not hold.
    await pickLane(page, "Needs you");
    await cards(page, 2, "the lane keeps the two waits");
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s9.agents.filter")), JSON.stringify(["state\u0000waiting"]), "the lane filter is the same per-device preference, in the lane's id (D05)");
    assert.equal(await text(page, ".hv-a4-count"), "2 of 7", "the toolbar says how many the lane keeps");
    assert.deepEqual((await laneChips(page)).find(({ checked }) => checked), { label: "Needs you", count: "2", checked: true }, "the picked lane reads as picked, with its number");
    await pickLane(page, "All");
    await cards(page, 7, "All shows every card again");
    assert.equal(await text(page, ".hv-a4-count"), "", "no count while nothing is filtered");

    step("sub-nav (grouped, counted)");
    // Learn agent-activity/agent-layout: the nav groups its items and puts a number on the one that has a
    // source to count. The three ways to read this screen are one labelled group — Board · List · Subagents —
    // and only Subagents carries a number, because only Subagents has a list nothing else counts.
    const nav = () => page.eval(() => {
      const root = document.querySelector('[data-testid="agents4-subnav"]');
      const group = root?.querySelector(".ui-segc__track");
      const opts = [...(root?.querySelectorAll(".ui-segc__opt") ?? [])];
      return {
        label: root?.querySelector(".hv-a4-subnav__label")?.textContent ?? null,
        role: group?.getAttribute("role") ?? null,
        name: group?.getAttribute("aria-label") ?? null,
        words: opts.map((el) => el.querySelector(".ui-segc__label")?.textContent ?? ""),
        counts: opts.map((el) => el.querySelector(".ui-segc__count")?.textContent ?? null),
        picked: opts.filter((el) => el.getAttribute("aria-selected") === "true").map((el) => el.querySelector(".ui-segc__label")?.textContent),
        tabStops: opts.filter((el) => el.tabIndex === 0).length,
      };
    });
    const onBoard = await nav();
    assert.equal(onBoard.label, "View", "the group names itself in words, not by position");
    assert.equal(onBoard.role, "tablist", "one tablist, so exactly one tab is picked");
    assert.deepEqual(onBoard.words, ["Board", "List", "Subagents"], `the three ways, in that order: ${JSON.stringify(onBoard.words)}`);
    // Not yet read: no number on Subagents. A board/list pair counts nothing (the board counts itself), and a
    // tree nobody has opened has not answered. Unknown is not 0.
    assert.deepEqual(onBoard.counts, [null, null, null], `no number before a source answers: ${JSON.stringify(onBoard.counts)}`);
    assert.deepEqual(onBoard.picked, ["Board"]);
    assert.equal(onBoard.tabStops, 1, "one Tab stop for the three ways, not three");
    // The count appears only with the tree, and it is the tree's own list length.
    await page.textClick("Subagents", '[data-testid="agents4-subnav"] .ui-segc__opt');
    await page.until((sel) => document.querySelector(sel)?.querySelectorAll(".ui-segc__opt").length === 3 && !![...document.querySelectorAll(sel + " .ui-segc__opt")].find((el) => el.getAttribute("aria-selected") === "true" && el.querySelector(".ui-segc__label")?.textContent === "Subagents"), "the sub-nav follows the pick", 6000, '[data-testid="agents4-subnav"]');
    // The host answers no agents in this fixture: the count is a REAL 0 (a list that was read), not "unknown".
    await page.until((sel) => document.querySelector(sel)?.querySelector(".ui-segc__option-count, .ui-segc__count") !== null, "Subagents carries the number its list answered", 10_000, '[data-testid="agents4-subnav"]');
    const inTree = await nav();
    assert.deepEqual(inTree.counts, [null, null, "0"], `a read, empty list is 0 — and only on the tree: ${JSON.stringify(inTree.counts)}`);
    assert.deepEqual(inTree.picked, ["Subagents"], "the group says which of the three is open");
    // Back to the board: the number leaves with the tree. Nothing keeps a stale count.
    await page.textClick("Board", '[data-testid="agents4-subnav"] .ui-segc__opt');
    await page.until(() => !!document.querySelector('[data-testid="agents4-board"]'), "the board is back", 8000);
    assert.deepEqual((await nav()).counts, [null, null, null], "the tree's number does not outlive the tree");
    // List is the same board read as rows: the third way is a real way, not a label.
    await page.textClick("List", '[data-testid="agents4-subnav"] .ui-segc__opt');
    await page.until(() => document.querySelector('[data-testid="agents4-board"]')?.getAttribute("data-view") === "list", "List reads the same board as rows", 6000);
    await cards(page, 7, "List keeps every card");
    await page.textClick("Board", '[data-testid="agents4-subnav"] .ui-segc__opt');
    await page.until(() => document.querySelector('[data-testid="agents4-board"]')?.getAttribute("data-view") === "board", "Board reads it as lanes again", 6000);

    step("facet filter keyboard");
    // The facet card (machine · space) opens from its trigger at the vendor card's own width (it used to
    // collapse to 0 px inline, 285 px tall: unreachable, and it pushed the board down — blueprint §14 C2).
    assert.equal(await page.eval(() => !!document.querySelector('[data-testid="agents4-filter"] .ui-fmc')), false, "the card is not in the DOM until it is opened");
    assert.ok((await page.eval(() => document.querySelector('[data-testid="agents4-filter"] .hv-filter-menu__trigger').getBoundingClientRect().height)) >= 28, "the trigger is a real target");
    await openFilter(page);
    // The lanes are the LaneFilter's; the card carries the two facets that are genuinely multi-pick.
    const heads = await page.eval(() => [...document.querySelectorAll('[data-testid="agents4-filter"] .ui-fmc__group-label')].map((el) => el.textContent.trim()));
    assert.deepEqual(heads, ["Machine", "Space"], `the card's groups: ${JSON.stringify(heads)}`);
    // The facet menu is a keyboard list: ↓ from the first group's head reaches its first option.
    await page.eval(() => document.querySelector('[data-testid="agents4-filter"] .ui-fmc__group-head')?.focus());
    const firstFacet = await page.eval(() => [...document.querySelectorAll('[data-testid="agents4-filter"] .ui-fmc__option .ui-fmc__option-label')][0]?.textContent.trim() ?? null);
    await page.eval(() => document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })));
    await page.until((word) => document.activeElement?.matches('.ui-fmc__option') && document.activeElement.textContent.trim() === word, "ArrowDown moved to the first facet option", 4000, firstFacet);
    await page.eval(() => document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    await page.until(() => document.activeElement?.getAttribute("aria-checked") === "true", "Enter picked the option", 4000);
    await clearFilter(page);
    await cards(page, 7, "Clear all shows every card again");
    await closeFilter(page);
    assert.equal(await page.eval(() => document.querySelector(".hv-a4-toolbar").getBoundingClientRect().height <= 120), true, "the toolbar is a toolbar: no hidden card stretches it");

    step("contrast (blueprint §14 A6)");
    // Every visible text leaf of the view, both themes, against its first opaque background: ≥4.5:1 (3:1 large).
    // Disabled controls are exempt (WCAG 1.4.3) — the menu's "Clear all" with nothing picked.
    for (const theme of ["light", "dark"]) {
      const fails = await contrast(page, theme);
      assert.deepEqual(fails, [], `${theme}: no text under 4.5:1 on the Agents view`);
    }

    step("open card");
    // Counted from here: the Workbench's live mirror reads paced `pane.read` snapshots while a TUI
    // pane is on screen, so a read that was due when this view opened can still land after it.
    const readsBefore = tui.rpcCalls.filter(({ method }) => method === "pane.read").length;
    await pickCard(page, "pi · hc same");
    await detailOpen(page);
    const detail = await page.eval(() => {
      const body = document.querySelector('[data-testid="s4-detail"]');
      return {
        panel: !!document.querySelector('aside[data-testid="agents4-detail"]'),
        expanded: [...document.querySelectorAll('[data-testid="agents4-board"] li.ui-aic__card')]
          .find((li) => li.querySelector(".ui-aic__title")?.textContent.trim() === "pi · hc same")?.querySelector(".ui-aic__card-main")?.getAttribute("aria-expanded"),
        word: body.querySelector(".hv-a4-state .hv-pill")?.innerText.trim() ?? "",
        held: body.querySelector(".hv-a4-state .hv-a4-muted")?.textContent.trim() ?? "",
        open: body.querySelector('[data-testid="s4-open-detail"]')?.getAttribute("aria-label") ?? "",
        buttons: [...body.querySelectorAll(".hv-a4-actions button")].map((el) => el.innerText.trim()),
        question: body.querySelector('[data-testid="agents4-decision"] .hv-decision__q')?.textContent.trim() ?? "",
        options: body.querySelectorAll(".hv-decision__opt").length,
        readOnly: body.innerText.includes("This connection can only read; open the pane to answer."),
      };
    });
    assert.ok(detail.panel, "a wide frame opens the side panel");
    assert.equal(detail.expanded, "true", "the picked card folds open");
    assert.equal(detail.word, "Needs you", "the panel repeats the state word");
    assert.match(detail.held, /^Needs you for \d+[smhd]$/, `the wait time is in the panel: ${JSON.stringify(detail.held)}`);
    assert.equal(detail.open, "Open pi · hc same", "an Open action");
    assert.ok(detail.buttons.includes("Handled"), `a Handled action: ${JSON.stringify(detail.buttons)}`);
    assert.equal(detail.question, "Waiting for your input", "the decision card falls back to a plain question");
    assert.equal(detail.options, 3, "a read connection can insert a reply into a draft");
    assert.ok(detail.readOnly, "the read connection says why there is no answer here");
    // Opening a card reads nothing new: pane.read is the Workbench's call, not this view's.
    assert.equal(tui.rpcCalls.filter(({ method }) => method === "pane.read").length, readsBefore, "no pane.read from opening a card");
    await page.textClick("Close details");
    await page.until(() => !document.querySelector('[data-testid="s4-detail"]'), "Close details closed the panel", 4000);

    step("zero explanations");
    // The chips that stand for the two waits this page watched are dismissed; with no alert, no
    // explanation line stays. Dropped: the 40-word copy budget — the board's vendor lanes, card
    // states and filter menu carry their own words, so the count no longer measures this view's copy.
    await page.eval(() => [...document.querySelectorAll(".hv-s4-chip > button")].forEach((button) => button.click()));
    await page.until(() => document.querySelectorAll(".hv-s4-chip").length === 0, "the chips are dismissed", 4000);
    assert.equal(await page.eval((sel) => document.querySelectorAll(`${sel} p.hv-s4-note`).length, view), 0, "no explanation note without an alert");
    // The wait time counts this page's clock, not the backend's: two minutes on, the panel reads "2m".
    await page.eval(() => {
      const holder = window;
      holder.__realNow = holder.__realNow ?? Date.now;
      const real = holder.__realNow;
      Date.now = () => real.call(Date) + 120_000;
    });
    await pickCard(page, "pi · hc same");
    await page.until(() => document.querySelector('[data-testid="s4-detail"] .hv-a4-state .hv-a4-muted')?.textContent.trim() === "Needs you for 2m",
      "the wait time counts up on this page's clock", 6000);
    await page.eval(() => {
      const holder = window;
      if (holder.__realNow) Date.now = holder.__realNow;
    });
    await page.textClick("Close details");

    step("filters and empties");
    await pickLane(page, "Running");
    await cards(page, 1, "the running card");
    assert.match(await text(page, BOARD), /hc busy/, "the Running lane holds the working card");
    assert.equal(await text(page, ".hv-a4-count"), "1 of 7", "the toolbar counts what the lane keeps");
    await pickLane(page, "All");
    await cards(page, 7, "every card again");
    // Dropped: the Done tab's own empty state — Done is a lane now (idle is its own lane too since D05); a search that
    // matches nothing is this board's empty state, one sentence and one action.
    await search(page, "no such agent");
    await page.until(() => document.querySelectorAll('[data-testid="agents4-nothing"]').length === 1, "the nothing-matches state", 4000);
    const empty = await page.eval(() => {
      const box = document.querySelector('[data-testid="agents4-nothing"]');
      return { text: box.innerText.replace(/\s+/g, " "), buttons: [...box.querySelectorAll("button")].map((el) => el.innerText.trim()) };
    });
    assert.match(empty.text, /No agent matches these filters/, JSON.stringify(empty.text));
    assert.deepEqual(empty.buttons, ["Clear filters"], "the empty state is one sentence and one action");
    await page.textClick("Clear filters");
    await cards(page, 7, "Clear filters shows every card");
    assert.equal(await text(page, ".hv-a4-count"), "", "no count while nothing is filtered");
    assert.equal(await page.eval((sel) => document.querySelector(`${sel} .ui-aic__heading-title`)?.textContent.trim(), BOARD), "All agents", "the unfiltered board is titled All agents");

    step("options menu");
    // The settings left the main line: kinds and chime are menu checkboxes. Dropped: the indicator
    // set (classic/dots/symbols) — the v4 board draws the vendor's own state marks, so the menu no
    // longer offers it.
    await page.click('[data-testid="s4-options"]');
    await page.until(() => document.activeElement?.matches(".ui-dmc__item"), "the menu focused its first item", 4000);
    const menu = await page.eval(() => [...document.querySelectorAll(".ui-dmc__item")].map((el) => ({
      label: el.textContent.trim(),
      checked: el.getAttribute("aria-checked") === "true",
    })));
    // 04/12 (R1, §9.1): the kinds read in the glossary's words — "Needs you" / "Done" (the chips and the lanes
    // say the same), "Pane ended" stays; the chime toggle no longer calls the chips "alerts".
    // D05: the finished kind reads the lane's word ("Finished", Herdr's done) — never "Done", which an idle
    // agent used to share.
    assert.deepEqual(menu.map(({ label }) => label), ["Needs you", "Finished", "Pane ended", "Play a chime"],
      `the options menu: ${JSON.stringify(menu)}`);
    assert.deepEqual(menu.filter(({ checked }) => checked).map(({ label }) => label), ["Needs you", "Finished", "Pane ended"],
      "the default kinds are checked, the chime is off");
    // A kind toggle filters the chips; the preference stays per device.
    hcState.get("busy").status = "blocked";
    hc.notify(hc.subscribeCalls.at(-1).device, { type: "status", terminal: "busy", data: { status: { state: "blocked" } } });
    await page.until(() => [...document.querySelectorAll(".hv-s4-chip")].some((el) => el.innerText.includes("hc busy")), "an alert chip for the new wait", 8000);
    await page.eval(() => [...document.querySelectorAll(".ui-dmc__item")].find((el) => el.textContent.trim() === "Needs you")?.click());
    await page.until(() => document.querySelectorAll(".hv-s4-chip").length === 0, "the Needs you filter hides its chips", 4000);
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s4.alertKinds")), JSON.stringify(["done", "ended"]), "the kinds are a per-device preference");
    await page.eval(() => [...document.querySelectorAll(".ui-dmc__item")].find((el) => el.textContent.trim() === "Needs you")?.click());
    await page.until(() => document.querySelectorAll(".hv-s4-chip").length >= 1, "the filter shows them again", 4000);
    await page.key(""); // W3C Escape
    await page.until(() => !document.querySelector(".ui-dmc__panel"), "Escape closed the menu", 4000);

    step("handled");
    await pickLane(page, "Needs you");
    await cards(page, 3, "three waiting cards");
    await pickCard(page, "pi · hc same");
    await detailOpen(page);
    await page.textClick("Handled");
    await page.until((sel) => !/hc same/.test(document.querySelector(sel)?.innerText ?? ""), "handled hides the card", 6000, BOARD);
    assert.equal(await page.eval(() => !document.querySelector('[data-testid="s4-detail"]')), true, "Handled closes the panel");
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s4.dismissed") !== null), true, "the dismissal is a per-device preference");
    // The status changes and comes back: the mark belonged to that wait only, so the card is back.
    const seenList = hc.rpcCalls.filter(({ method }) => method === "terminal.list").length;
    const statusEvent = (state) => hc.notify(hc.subscribeCalls.at(-1).device, { type: "status", terminal: "same", data: { status: { state } } });
    hcState.get("same").status = "working";
    statusEvent("working");
    await until(() => hc.rpcCalls.filter(({ method }) => method === "terminal.list").length > seenList, 8000);
    await cards(page, 2, "a handled wait that ended leaves the other waits", 8000);
    hcState.get("same").status = "blocked";
    statusEvent("blocked");
    await page.until((sel) => /hc same/.test(document.querySelector(sel)?.innerText ?? ""), "a new wait is shown again", 8000, BOARD);
    await pickLane(page, "All");

    step("machines row");
    // The machine inventory left this view: one row, one action, no host:port anywhere.
    const machines = await page.eval(() => ({
      text: document.querySelector('[data-testid="s4-machines"]')?.innerText.replace(/\s+/g, " ").trim() ?? "",
      hosts: document.querySelectorAll("li.hv-s4-host").length,
      action: document.querySelector('[data-testid="s4-open-machines"]')?.getAttribute("aria-label") ?? "",
    }));
    // D05: the row counts each unit apart — hosts with a denominator ("Hosts connected 1/1"), then the fake
    // hc's one machine as its own unit ("herdr-core machines 1"); they used to be added into "2 online".
    assert.match(machines.text, /Machines\s*Hosts connected 1\/1, herdr-core machines 1$/, JSON.stringify(machines.text));
    assert.doesNotMatch(machines.text, /\b2\b/, `no host and machine added together: ${JSON.stringify(machines.text)}`);
    assert.equal(machines.hosts, 0, "the machine inventory is the Machines view's, not this one's");
    assert.equal(machines.action, "Open Machines", "the row's action opens the Machines view");
    await page.click('[data-testid="s4-open-machines"]');
    await page.until(() => !!document.querySelector('section[aria-label="Machines"]'), "the Machines view opened", 6000);

    await page.eval(() => globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: '2', metaKey: true, bubbles: true })));
    await cards(page, 7, "agents again on read scope", 8000);
    await pickCard(page, "pi · Hold pane");
    await page.until(() => document.querySelectorAll('[data-testid="agents4-decision"] .hv-decision__opt').length === 3, "read offers draft replies");
    await page.eval(() => document.querySelector('[data-testid="agents4-decision"] .hv-decision__opt')?.click());
    await page.until(() => !document.querySelector('section.hv-s4') && !!document.querySelector('.hv-term-body'), "read target opened", 8000);
    // O5b-3 (06/12/2026): the chip opens the pane's composer itself — no "Reply…" press, only Send is left:
    // the door is gone, the reply is the draft on screen and the keyboard is on it.
    await page.until(composerOpened, "the chip opened the pane's composer with the read reply as draft", 4000, "tui:hold", "yes");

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
    console.log("read: board + lane counts + pill, keyboard filter, cards open the panel (time + Open), zero notes, menu, Handled, Machines row, nothing written");
  }

  // ---- act scope: seen/unread through terminal.label; reply inserts a draft ----
  {
    const { hc, tui, bridge, page } = await open(browser, "act");
    step("seen");
    await cards(page, 7, "every card", 8000);
    await pickCard(page, "pi · hc same");
    await detailOpen(page);
    await page.until(() => [...document.querySelectorAll('[data-testid="s4-detail"] button')].some((el) => el.innerText.trim() === "Mark seen" && !el.disabled), "a seen control", 8000);
    await page.textClick("Mark seen");
    await until(() => hc.rpcCalls.some(({ method, params }) => method === "terminal.label"
      && params.terminal === "same" && JSON.stringify(params.labels) === JSON.stringify({ "herdr.seen": "4" })), 6000);
    assert.equal(hcState.get("same").labels["herdr.seen"], "4", "the label merged, leaving other labels alone");
    await page.until(() => document.querySelectorAll('[data-testid="s4-detail"][data-unread]').length === 0, "a read turn stops being unread", 6000);
    // A card whose turn is past its receipt reads unread; marking unread lowers the label again.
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
    await cards(page, 7, "agents cards again", 8000);
    await pickCard(page, "pi · hc same");
    await detailOpen(page);
    await page.until(() => [...document.querySelectorAll('[data-testid="s4-detail"] button')].some((el) => el.innerText.trim() === "Mark unread" && !el.disabled), "an unread control", 8000);
    await page.until(() => document.querySelectorAll('[data-testid="s4-detail"][data-unread]').length === 1, "unread for a turn past the receipt", 8000);
    await page.textClick("Mark unread");
    await until(() => hc.rpcCalls.some(({ method, params }) => method === "terminal.label"
      && params.terminal === "same" && JSON.stringify(params.labels) === JSON.stringify({ "herdr.seen": "4" })), 6000);
    // A finished terminal keeps its turn but takes no label write: the guard reads the terminal's own state.
    await pickCard(page, "pi · hc expired");
    await page.until(() => /hc expired/.test(document.querySelector('[data-testid="agents4-detail"]')?.innerText ?? "")
      && [...document.querySelectorAll('[data-testid="s4-detail"] button')].some((el) => el.innerText.trim() === "Mark seen" && !el.disabled), "the finished card's control", 6000);
    await page.textClick("Mark seen");
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.deepEqual(hc.rpcCalls.filter(({ method, params }) => method === "terminal.label" && params.terminal === "expired"), [],
      "a terminal whose program ended takes no herdr.seen write");

    step("reply option");
    // One option press opens the waiting pane with its text in the draft, without sending.
    await pickCard(page, "pi · Hold pane");
    await page.until(() => document.querySelectorAll('[data-testid="agents4-decision"] .hv-decision__opt').length === 3, "at most three reply options", 4000);
    assert.deepEqual(await page.eval(() => [...document.querySelectorAll('[data-testid="agents4-decision"] .hv-decision__opt')].map((el) => el.innerText.replace(/\s+/g, " ").trim())), ["1 yes", "2 no", "3 continue"]);
    await page.eval(() => [...document.querySelectorAll('[data-testid="agents4-decision"] .hv-decision__opt')]
      .find((el) => el.innerText.replace(/\s+/g, " ").trim() === "1 yes")?.click());
    await page.until(() => !document.querySelector('section.hv-s4') && !!document.querySelector('.hv-term-body'), "the target pane opened", 8000);
    assert.deepEqual(tui.rpcCalls.filter(({ method }) => method === "pane.send_input"), [], "the chip did not send");
    // O5b-3 (06/12/2026): the chip opens the pane's composer itself — no "Reply…" press, only Send is left.
    await page.until(composerOpened, "the chip opened the pane's composer with the reply as draft", 4000, "tui:hold", "yes");
    await page.eval(() => globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: '2', metaKey: true, bubbles: true })));
    await cards(page, 7, "agents again", 8000);
    assert.deepEqual(hc.rpcCalls.filter(({ method }) => method === "terminal.send"), [], "the hc pane the board also waits on is left to its own Open");
    for (const backend of [hc, tui]) {
      assert.deepEqual(backend.inputs, []);
      assert.deepEqual(backend.resizes, []);
      assert.deepEqual(backend.focuses, []);
    }

    step("retry");
    // Retry is one action and no write: the finished hc pane opens in the Workbench, nothing is sent.
    await pickCard(page, "pi · hc expired");
    await page.until(() => document.querySelectorAll('[data-testid="s4-retry"]').length === 1, "a Retry on the finished pane", 4000);
    const sendsBefore = tui.rpcCalls.filter(({ method }) => method === "pane.send_input").length;
    const hcSendsBefore = hc.rpcCalls.filter(({ method }) => method === "terminal.send").length;
    await page.click('[data-testid="s4-retry"]');
    await page.until(() => !document.querySelector("section.hv-s4") && !!document.querySelector(".hv-term-body"), "the Workbench opened the pane", 8000);
    assert.equal(tui.rpcCalls.filter(({ method }) => method === "pane.send_input").length, sendsBefore, "Retry sends no pane input");
    assert.equal(hc.rpcCalls.filter(({ method }) => method === "terminal.send").length, hcSendsBefore, "Retry sends no terminal text");
    assert.deepEqual(tui.inputs, [], "Retry puts no keystrokes in any pane");

    // Act scope changes exactly the methods a reply and a seen mark need, and never the TUI's labels.
    // O9-2: the review queue is a section of this view — one `agents.review` read when the view opens (lazy, no poll).
    const permitted = new Set(["terminal.list", "terminal.get", "doc.get", "session.snapshot", "pane.read", "terminal.label", "pane.send_input", "agents.review"]);
    const unexpected = [...hc.rpcCalls, ...tui.rpcCalls].filter(({ method }) => !permitted.has(method));
    assert.deepEqual(unexpected.map(({ method }) => method), [], "only inventory reads and terminal.label reach a backend");
    assert.deepEqual(tui.rpcCalls.filter(({ method, scope }) => method === "pane.send_input" && scope === "read"), [], "a reply never sends on a read scope");
    assert.deepEqual(tui.rpcCalls.filter(({ method }) => method === "terminal.label"), [], "the TUI has no seen label");
    assert.deepEqual(hc.rpcCalls.filter(({ method }) => /^terminal\.(keys|run|kill)$/.test(method)), []);
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
    console.log("act: seen/unread through terminal.label, one option inserts a draft without sending, Retry opens without writing");
  }

  // ---- 390 × 740: 26 px fine Machines row, 40 px + 44 px targets once the frame is a touch one ----
  {
    const { bridge, page } = await open(browser, "read", { width: 390, height: 740 });
    await cards(page, 7, "every card on the phone", 8000);
    const rowHeight = () => page.eval(() => {
      const row = document.querySelector('[data-testid="s4-machines"]');
      return row ? Math.round(row.getBoundingClientRect().height) : null;
    });
    const fine = await rowHeight();
    assert.ok(fine !== null && Math.abs(fine - 26) <= 1, `a narrow window with a fine pointer keeps the 26 px kit row: ${fine}`);
    await page.eval(() => { document.documentElement.dataset.touch = "1"; });
    const touch = await page.eval(() => {
      const options = document.querySelector('[data-testid="s4-options"]');
      // The vendor card's state word carries its own " ·" separator (agent-inbox, not t()), and the card
      // title is "program · name" by design (đợt 4c, agent-roster.ts); both are left out so this still
      // guards the app's own copy.
      const own = [...document.querySelector("main").querySelectorAll("*")]
        .filter((el) => !el.closest(".ui-aic__state-word") && !el.closest(".ui-aic__title"))
        .flatMap((el) => [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent));
      return {
        height: Math.round(document.querySelector('[data-testid="s4-machines"]')?.getBoundingClientRect().height ?? 0),
        optionsHeight: options ? Math.round(options.getBoundingClientRect().height) : null,
        overflow: document.querySelector("main").scrollWidth - document.querySelector("main").clientWidth,
        dots: own.join(" ").match(/·/g)?.length ?? 0,
      };
    });
    assert.ok(Math.abs(touch.height - 40) <= 1, `the coarse Machines row is 40 px: ${touch.height}`);
    // K1: the row stays on the 40 px line while its face hits 44 — the kit opens the face 2 px into the gutters; a
    // scroller that clips at its padding box cuts that back (Milestones, 08/12). Measured by probing, not by the box.
    const machinesFaces = await rowFaces(page, '[data-testid="s4-machines"]');
    console.log(`  phone coarse: Machines row faces ${JSON.stringify(machinesFaces)}`);
    assertRowFaces44(machinesFaces, "phone coarse: the Machines row");
    // Dropped: the per-row Open action's 44 px target and always-visible check — cards carry no
    // row action; Open lives in the detail sheet.
    assert.equal(touch.optionsHeight, 44, "the options control reaches the 44 px target");
    assert.equal(touch.overflow, 0, "the phone board does not scroll sideways");
    assert.equal(touch.dots, 0, "no middle-dot string of the app's own on a phone either");
    // A picked card opens the detail as a sheet below 768 px, not a side panel.
    await pickCard(page, "pi · hc same");
    await page.until(() => !!document.querySelector('[data-testid="agents4-detail-sheet"]') && !document.querySelector('aside[data-testid="agents4-detail"]'), "the phone detail is a sheet", 4000);
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
    console.log("phone: 26 px fine, 40 px coarse Machines row, 44 px options, no sideways scroll, detail in a sheet");
  }

  // ---- O5b-3 (D04 a, d ii; 06/12/2026): a phone reaches Subagents through the app's ⋯, and the pill beside the
  // pane title names the connection's scope with the protocol's own word ----
  // The frame is the phone preset (a coarse pointer at 390 × 740, dpr 3): the ⋯'s rows are 44 px on a touch frame.
  const phone = await firefox({ preset: "phone" });
  try {
    for (const [scope, word] of [["act", "act"], ["read", "read"]]) {
      const { hc, tui, bridge, page } = await open(phone, scope, { width: 390, height: 740 });
      const menuRows = () => page.eval(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].filter((row) => row.getClientRects().length > 0).map((row) => ({ text: row.innerText.replace(/\s+/g, " ").trim(), h: row.getBoundingClientRect().height })));
      const openMenu = async (label) => {
        await page.click('.hv-workbench-header button[aria-label="Herdview menu"]');
        await page.until(() => !!document.querySelector('[role="menu"] [role="menuitem"]'), `the app ⋯ opens (${label})`, 4000);
        // The panel scales in: its rows are measured once every entrance on the page has finished.
        await page.eval(() => Promise.allSettled(document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)));
        const rows = await menuRows();
        assert.ok(rows.every((row) => row.h >= 43.5), `the ⋯ rows are 44 px targets: ${JSON.stringify(rows)}`);
        return rows.map((row) => row.text);
      };
      // Below 768 px the toolbar's Board/List/Subagents switch is not drawn: the view cannot be switched in place.
      assert.equal(await page.eval(() => [...document.querySelectorAll('[data-testid="agents4-view"]')].some((el) => el.getClientRects().length > 0)), false, "no view switch on a phone");
      assert.equal(await page.eval(() => document.querySelector('[data-testid="hv-host-menu-word"]')?.textContent), word, `the scope pill reads ${word}`);
      // On the board the ⋯ offers Subagents in the views' row (Agents itself is the view shown).
      let texts = await openMenu("on the board");
      const slot = texts.indexOf("Workbench") + 1;
      assert.ok(slot > 0 && texts[slot] === "Subagents" && !texts.includes("Agents"), `Subagents sits where the Agents row is on the board: ${JSON.stringify(texts)}`);
      // Tap 2: Subagents — the Agents view in its tree mode; the same row then reads Agents, the way back.
      await page.textClick("Subagents", '[role="menuitem"]');
      // The view's own states are `subagents-<state>` (the fixture's backend lists none: `subagents-empty`); loading is not one yet.
      await page.until(() => [...document.querySelectorAll('section.hv-s4 [data-testid^="subagents-"]')].some((el) => el.getClientRects().length > 0 && el.getAttribute("data-testid") !== "subagents-loading"), "the Subagents view opened", 8000);
      assert.deepEqual(await page.eval(() => ({ hash: location.hash, board: !!document.querySelector('[data-testid="agents4-board"]')?.getClientRects().length })), { hash: "#/agents", board: false }, "the tree replaces the board inside the Agents view");
      texts = await openMenu("in the tree");
      assert.ok(texts[slot] === "Agents" && !texts.includes("Subagents"), `in the tree the same row reads Agents, the way back: ${JSON.stringify(texts)}`);
      await page.textClick("Agents", '[role="menuitem"]');
      await page.until(() => !!document.querySelector('[data-testid="agents4-board"]')?.getClientRects().length, "the board is back", 8000);
      // From the Workbench the row reads Agents, then Subagents: two taps to the tree (⋯, Subagents).
      texts = await openMenu("from the board");
      await page.textClick("Workbench", '[role="menuitem"]');
      await page.until(() => !!document.querySelector(".xterm-rows"), "the Workbench is back", 8000);
      texts = await openMenu("on the Workbench");
      assert.deepEqual(texts.slice(0, 2), ["Agents", "Subagents"], `Subagents follows Agents on the Workbench: ${JSON.stringify(texts)}`);
      await page.textClick("Subagents", '[role="menuitem"]');
      await page.until(() => [...document.querySelectorAll('section.hv-s4 [data-testid^="subagents-"]')].some((el) => el.getClientRects().length > 0 && el.getAttribute("data-testid") !== "subagents-loading"), "the Subagents view opened in two taps", 8000);
      // Nothing above wrote to a backend: the scope decides what a reply may do, not the menu.
      assert.deepEqual([...hc.rpcCalls, ...tui.rpcCalls].filter(({ scope: used }) => used !== scope), [], `a ${scope} connection used only its own scope`);
      assert.deepEqual(page.err(), []);
      await page.close();
      bridge.close();
    }
    console.log("phone (D04): Subagents is two taps away (⋯ → Subagents) and the same row reads Agents back; the scope pill names the connection's word");
  } finally {
    await phone.close();
  }
  console.log(`Firefox ${browser.ver}: Agents v4 — board + filter, card detail, reply drafts, Handled, Retry, seen`);
} finally {
  await browser?.close();
}
