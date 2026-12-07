// node test/ui/explorer-activity-firefox.mjs /absolute/path/to/private-vite-build
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const vendor = resolve(import.meta.dirname, "../../vendor");
const ids = (numbers) => numbers.map((n) => `ws:w${n}`);
const initial = ids([8, 5, 3, 12, 11, 10, 9, 7, 6, 4, 2, 1]);
const button = '[data-testid="x4-more-spaces"]';

/** A snapshot whose Spaces are `spaces`, served to every `session.snapshot` read of one fake backend. */
function snapshotFixture(spaces) {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: "p8",
      workspaces: spaces.map(({ workspace_id, label, number, tab_id }) => ({ workspace_id, label, number, active_tab_id: tab_id, pane_count: 1, tab_count: 1 })),
      tabs: spaces.map(({ workspace_id, tab_id }) => ({ workspace_id, tab_id, label: "1", number: 1 })),
      panes: spaces.map(({ workspace_id, tab_id, pane_id, label }) => ({ workspace_id, tab_id, pane_id, label })),
      agents: spaces.map((space) => ({ ...space, agent: "pi" })),
    } } : method === "pane.read" ? { text: `${params.pane_id} ready\r\n$ ` } : {};
    return rpc(method, params, scope);
  };
  return tui;
}

/** Open one bridge on its own port and one page of `browser` against it. */
async function openPage(browser, tui, size) {
  const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "read", token: null, loopback: true });
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const url = `http://127.0.0.1:${bridge.server.address().port}/`;
  const page = await browser.page(url, size);
  return { bridge, page, url };
}

function fixture() {
  // Ten Spaces first — the tree owes no disclosure at ten — then the eleventh and twelfth arrive live.
  const spaces = Array.from({ length: 10 }, (_, i) => {
    const n = i + 1;
    return { workspace_id: `w${n}`, tab_id: `t${n}`, pane_id: `p${n}`, label: `Space ${n}`, number: n,
      agent_status: n === 5 ? "blocked" : n === 3 || n === 8 ? "working" : "idle", state_change_seq: n * 10 };
  });
  const add = (n) => {
    spaces.push({ workspace_id: `w${n}`, tab_id: `t${n}`, pane_id: `p${n}`, label: `Space ${n}`, number: n, agent_status: "idle", state_change_seq: n * 10 });
    tui.notify(tui.subscribeCalls.at(-1).device, {
      type: "pane.agent_status_changed", pane: `p${n}`,
      data: { agent: "pi", agent_status: "idle", pane_id: `p${n}`, workspace_id: `w${n}` },
    });
  };
  const tui = snapshotFixture(spaces);
  const change = (n, agent_status, state_change_seq) => {
    const space = spaces[n - 1];
    Object.assign(space, { agent_status, state_change_seq });
    tui.notify(tui.subscribeCalls.at(-1).device, {
      type: "pane.agent_status_changed", pane: space.pane_id,
      data: { agent: "pi", agent_status, pane_id: space.pane_id, workspace_id: space.workspace_id },
    });
  };
  return { tui, change, add };
}

function readTree() {
  const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((el) => el.getClientRects().length > 0);
  if (!tree) return null;
  const more = tree.querySelector('[data-testid="x4-more-spaces"]');
  const rect = more?.getBoundingClientRect();
  return {
    spaces: [...tree.querySelectorAll('[role="treeitem"][data-id^="ws:"]')].map((el) => el.dataset.id),
    panes: [...tree.querySelectorAll('[role="treeitem"][data-id^="tui:"]')].map((el) => el.dataset.id),
    more: more && { text: more.textContent.trim(), role: more.getAttribute("role"), expanded: more.getAttribute("aria-expanded"),
      description: more.getAttribute("aria-description"), focused: more === document.activeElement, width: rect.width, height: rect.height,
      minHeight: getComputedStyle(more).minHeight },
  };
}

async function openExplorer(page, viaMenu) {
  await page.until(() => !!document.querySelector(".xterm-rows"), "the pane drew", 15_000);
  if (viaMenu) {
    await page.click('button[aria-label="Herdview menu"]');
    await page.textClick("Open workspace explorer…", '[role="menuitem"]');
  }
  await page.until(readTree, "the Explorer drew", 8000);
}

const check = async (page, expected, expanded, phone) => {
  const tree = await page.eval(readTree);
  assert.deepEqual(tree.spaces, expected, "Space rows and order (counted in DOM, not just visible)");
  assert.deepEqual(tree.panes, expected.map((id) => `tui:p${id.slice(4)}`), "overflow pane subtrees are also absent");
  assert.equal(tree.more?.text, expanded ? "Less" : "More 2");
  assert.equal(tree.more.role, "button");
  assert.equal(tree.more.expanded, String(expanded));
  if (!expanded) assert.equal(tree.more.description, "Show 2 more spaces");
  if (phone) assert.ok(tree.more.height >= 40 && tree.more.width >= 40, `compact target: ${tree.more.width}×${tree.more.height}`);
  else assert.ok(tree.more.height >= 28, `desktop target: ${tree.more.height}`);
  return tree.more;
};
const methods = (tui) => [...new Set(tui.rpcCalls.map(({ method }) => method))].sort();
// The existing terminal reader polls independently of Explorer; count everything else exactly.
const inventoryCalls = (tui) => tui.rpcCalls.map(({ method }) => method).filter((method) => method !== "pane.read");

/**
 * O10 §1 takes the ten-Space window *before* C16/D16, so the split is handed at most ten rows. A
 * background Space that ranks eleventh is therefore simply behind More: no background branch exists
 * yet, and no row of it is drawn. Taking the window after the split instead would draw the branch,
 * spend a slot on nothing, and hide one more Space than ten — a visibly different tree.
 */
const windowBeforeSplit = async (browser) => {
  const spaces = Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    // w12 carries sequence 0, so it ranks last and lands eleventh-or-later: it is the row the window
    // has to decide about, and D16 has to decide about it too.
    return { workspace_id: `w${n}`, tab_id: `t${n}`, pane_id: `p${n}`, label: `Space ${n}`, number: n,
      agent_status: "idle", state_change_seq: n === 12 ? 0 : n * 10 };
  });
  // D16's own signal, read from the label Herdr reports: no device preference has to be seeded.
  spaces[11].label = "Build role=background";
  const { bridge, page } = await openPage(browser, snapshotFixture(spaces));
  try {
    await openExplorer(page, false);
    await page.until(() => !!document.querySelector('[data-testid="x4-more-spaces"]'), "the eleventh Space brings the button", 15_000);
    const tree = await page.eval(readTree);
    assert.deepEqual(tree.spaces, ids([11, 10, 9, 8, 7, 6, 5, 4, 3, 2]), "ten rows, newest key first; the zero-key Space and the background one are behind More");
    assert.deepEqual(tree.panes, ids([11, 10, 9, 8, 7, 6, 5, 4, 3, 2]).map((id) => `tui:p${id.slice(4)}`));
    assert.equal(tree.more.text, "More 2");
    assert.equal(await page.eval(() => !!document.querySelector('[data-id="s5:background"]')), false,
      "the window ran first: the split never saw a background row, so it drew no branch and none of that Space's rows");
    await page.click(button);
    await page.until(() => {
      const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((el) => el.getClientRects().length > 0);
      return [...(tree?.querySelectorAll('[role="treeitem"][data-id^="ws:"]') ?? [])].length === 12;
    }, "More draws every Space", 8000);
  } finally {
    await page.close();
    bridge.close();
  }
};

/**
 * A fold inside a Space behind More has to survive a toggle in the visible ten. The tree reports
 * only the branches it is drawing, so rebuilding the device's fold set from that list drops every
 * fold it cannot see; the fold then reopens the next time its Space is drawn.
 */
const foldsBehindMore = async (browser) => {
  const spaces = Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    return { workspace_id: `w${n}`, tab_id: `t${n}`, pane_id: `p${n}`, label: `Space ${n}`, number: n,
      agent_status: "idle", state_change_seq: n * 10 };
  });
  const { bridge, page } = await openPage(browser, snapshotFixture(spaces));
  const clickRow = (id) => page.eval((rowId) => {
    const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((el) => el.getClientRects().length > 0);
    const row = tree?.querySelector(`[role="treeitem"][data-id="${rowId}"] > .ui-tvc__row`);
    if (!row) throw new Error(`no drawn row ${rowId}`);
    row.click();
    return true;
  }, id);
  // A fold keeps its rows mounted (grid rows animate), so the Space's own open flag is the fact to read.
  const folded = (spaceId) => page.eval((id) => {
    const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((el) => el.getClientRects().length > 0);
    return tree?.querySelector(`[role="treeitem"][data-id="${id}"]`)?.getAttribute("aria-expanded") === "false";
  }, spaceId);
  try {
    await openExplorer(page, false);
    await page.until(() => !!document.querySelector('[data-testid="x4-more-spaces"]'), "the button drew", 15_000);
    // w1 and w2 are the two Spaces behind More here (order: w12 … w3, then w2, w1).
    await page.click(button);
    await page.until(() => document.querySelectorAll('[role="treeitem"][data-id^="ws:"]').length === 12, "More draws all twelve Spaces", 8000);
    await clickRow("ws:w1");
    await page.until((id) => document.querySelector(`[data-testid="s5-tree"] [role="treeitem"][data-id="${id}"]`)
      ?.getAttribute("aria-expanded") === "false", "w1 folded behind More", 6000, "ws:w1");
    await page.click(button);
    await page.until((sel) => document.querySelector(sel)?.getAttribute("aria-expanded") === "false", "More closed", 4000, button);
    await clickRow("ws:w5");
    await page.until((id) => document.querySelector(`[data-testid="s5-tree"] [role="treeitem"][data-id="${id}"]`)
      ?.getAttribute("aria-expanded") === "false", "w5 folded in the visible ten", 6000, "ws:w5");
    await page.click(button);
    await page.until((sel) => document.querySelector(sel)?.getAttribute("aria-expanded") === "true", "More open again", 8000, button);
    assert.equal(await folded("ws:w5"), true, "the fold made in the visible ten still holds");
    assert.equal(await folded("ws:w1"), true, "the fold made behind More survived a toggle it was not drawn in");
    assert.equal(await folded("ws:w2"), false, "its neighbour behind More is still open: only the fold was kept");
  } finally {
    await page.close();
    bridge.close();
  }
};

/**
 * The 44 px floor has two sources: `@media (pointer: coarse)` (phone, tablet) and
 * `.hv-explorer-surface[data-compact]` (a narrow frame with a mouse — the Explorer sheet a phone
 * shares with a 700 px window). Only the second one covers a compact *fine* frame, so this measures
 * exactly that frame instead of restating what the coarse rule already does.
 */
const compactFineTarget = async (browser) => {
  const spaces = Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    return { workspace_id: `w${n}`, tab_id: `t${n}`, pane_id: `p${n}`, label: `Space ${n}`, number: n,
      agent_status: "idle", state_change_seq: n * 10 };
  });
  const { bridge, page } = await openPage(browser, snapshotFixture(spaces), { width: 700, height: 800 });
  try {
    await page.until(() => !!document.querySelector(".xterm-rows"), "the pane drew", 15_000);
    // 700 px is compact (< 768) but the pointer is fine: the sidebar folds away and the Explorer
    // arrives through the header menu, which is the frame the draw is about.
    await page.click('button[aria-label="Herdview menu"]');
    await page.textClick("Open workspace explorer…", '[role="menuitem"]');
    await page.until(() => [...document.querySelectorAll('[data-testid="x4-more-spaces"]')].some((el) => el.getClientRects().length > 0), "More drew on the compact fine frame", 10_000);
    const more = await page.eval(() => {
      const el = [...document.querySelectorAll('[data-testid="x4-more-spaces"]')].find((node) => node.getClientRects().length > 0);
      const box = el.getBoundingClientRect();
      return { height: box.height, width: box.width, minHeight: getComputedStyle(el).minHeight,
        compact: el.closest(".hv-explorer-surface")?.dataset.compact ?? null, coarse: matchMedia("(pointer: coarse)").matches };
    });
    assert.equal(more.compact, "true", "a 700 px frame is compact");
    assert.equal(more.coarse, false, "…with a mouse, so the coarse rule cannot be the one answering");
    assert.ok(more.height >= 40, `compact fine target: ${more.height} px (min-height ${more.minHeight})`);
  } finally {
    await page.close();
    bridge.close();
  }
};

for (const preset of ["desktop", "phone"]) {
  const phone = preset === "phone";
  const { tui, change, add } = fixture();
  const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "read", token: null, loopback: true });
  let browser;
  try {
    await once(bridge.server.listen(0, "127.0.0.1"), "listening");
    const url = `http://127.0.0.1:${bridge.server.address().port}/`;
    browser = await firefox({ preset });
    const page = await browser.page(url);
    await openExplorer(page, phone);
    await page.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((el) => el.getClientRects().length > 0
      && el.querySelectorAll('[role="treeitem"][data-id^="ws:"]').length >= 10), "ten Spaces draw", 15_000);
    const ten = await page.eval(readTree);
    assert.deepEqual(ten.spaces, ids([8, 5, 3, 10, 9, 7, 6, 4, 2, 1]), "ten Spaces: active first by key, then the rest by key");
    assert.equal(ten.more, null, "no More button at ten Spaces — absent, not disabled");
    add(11);
    await page.until(() => !!document.querySelector('[data-testid="x4-more-spaces"]'), "the eleventh Space brings the button", 8000);
    add(12);
    await page.until(() => !!document.querySelector('[data-testid="s5-tree"] [role="treeitem"][data-id="ws:w12"]'), "the twelfth Space takes its slot", 8000);
    const target = await check(page, initial.slice(0, 10), false, phone);
    const before = inventoryCalls(tui);
    const kinds = methods(tui);

    await page.eval(() => [...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"][tabindex="0"]')]
      .find((el) => el.getClientRects().length > 0).focus());
    await page.key("\uE004"); // Tab from the tree's roving stop, not programmatic focus on More.
    assert.ok((await page.eval(readTree)).more?.focused, "Tab reaches More");
    await page.key("\uE007");
    await check(page, initial, true, phone);
    await page.key("\uE00D");
    await check(page, initial.slice(0, 10), false, phone);
    const point = await page.eval((selector) => {
      const el = [...document.querySelectorAll(selector)].find((el) => el.getClientRects().length > 0);
      const scroll = el.closest(".hv-x4-scroll");
      el.scrollIntoView({ block: "center" });
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, scrolled: scroll.scrollTop > 0 };
    }, button);
    if (phone) assert.ok(point.scrolled, "the phone drawer can scroll down to More");
    await page.clickAt(point);
    await check(page, initial, true, phone);
    await page.click(button);
    await check(page, initial.slice(0, 10), false, phone);
    assert.deepEqual(inventoryCalls(tui), before, "More/Less adds no inventory RPC");

    const timeOrigin = await page.eval(() => performance.timeOrigin);
    change(2, "working", 901);
    // A hidden Space must enter the window and lead other active Spaces already in it.
    await page.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')]
      .some((tree) => tree.getClientRects().length > 0 && tree.querySelector('[role="treeitem"][data-id^="ws:"]')?.dataset.id === "ws:w2"), "the active Space rises live", 8000);
    const updated = ["ws:w2", ...initial.filter((id) => id !== "ws:w2")];
    await check(page, updated.slice(0, 10), false, phone);
    assert.equal(await page.eval(() => performance.timeOrigin), timeOrigin, "no navigation during reorder");
    assert.deepEqual(inventoryCalls(tui).slice(before.length), ["session.snapshot"], "one existing refresh RPC after the event");
    assert.deepEqual(methods(tui), kinds, "no new RPC kind");

    // Reload while OPEN: reloading while closed would not catch a saved-expanded mutant.
    await page.click(button);
    await check(page, updated, true, phone);
    await page.navigate(url);
    await openExplorer(page, phone);
    await check(page, updated.slice(0, 10), false, phone);
    assert.deepEqual(page.err(), [], "no page error");
    await page.close();
    console.log(`${preset}: 10 → 12 → 10 rows, target ${target.width}×${target.height} px, reorder without reload; RPC kinds ${kinds.join(", ")}`);
  } finally {
    await browser?.close();
    bridge.close();
  }
}

// The three rules the ten-row window is made of, each on a frame the loop above does not build.
{
  const browser = await firefox();
  try {
    await windowBeforeSplit(browser);
    await foldsBehindMore(browser);
    await compactFineTarget(browser);
    console.log("window before C16/D16, folds behind More, and the compact fine 44 px floor");
  } finally {
    await browser.close();
  }
}
