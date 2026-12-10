// node test/ui/s6-explorer-move-firefox.mjs /absolute/path/to/private-vite-build
//
// S6/E4 in the browser: the Explorer's move dialog carries the *other tabs of the pane's space* and
// a new tab beside the old "beside a sibling" group, and a move into one is one `pane.move` whose
// destination names a tab (or a new tab) and never a target pane. A tab that left the snapshot
// between opening the dialog and confirming is refused here with the dialog's alert and no RPC; a
// tab Herdr refuses (zoomed) is said as a reason, never as a move. Run at 1440 and 390.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox, PRESETS } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));

/**
 * One space, three tabs: `t1` holds `p1` plus a sibling `p2`, `t2` is empty, `t3` holds `p3`. The
 * empty tab is where `p1` moves first — once there it has no sibling, which is the case where the
 * menu must still offer the tab group — and `t2` is the tab the fixture can zoom so Herdr answers
 * `changed: false, reason: "zoomed_tab"`.
 */
function herdrFixture() {
  const tui = new FakeBackend("tui");
  const writes = [];
  const state = {
    focused: "p1",
    zoomed: new Set(),
    snapshot: {
      focused_pane_id: "p1",
      workspaces: [{ workspace_id: "w1", label: "Alpha space", focused: true }],
      tabs: [
        { workspace_id: "w1", tab_id: "t1", label: "Tab one", focused: true },
        { workspace_id: "w1", tab_id: "t2", label: "Tab two" },
        { workspace_id: "w1", tab_id: "t3", label: "Tab three" },
      ],
      panes: [
        { workspace_id: "w1", tab_id: "t1", pane_id: "p1", label: "First pane", focused: true, cwd: "/work/alpha" },
        { workspace_id: "w1", tab_id: "t1", pane_id: "p2", label: "Sibling pane", cwd: "/work/alpha" },
        { workspace_id: "w1", tab_id: "t3", pane_id: "p3", label: "Third tab pane", cwd: "/work/beta" },
      ],
    },
  };
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, callScope) => {
    if (method === "pane.move" || method === "pane.close" || method === "tab.close") {
      writes.push({ method, params });
    }
    // Herdr's own answer: a move into a zoomed tab changes nothing and says why; any other move is
    // recorded and the next snapshot carries the pane under its new tab.
    if (method === "pane.move") {
      const destination = params.destination;
      const targetTab = destination.type === "tab" ? destination.tab_id : null;
      if (targetTab && state.zoomed.has(targetTab)) {
        tui.rpcResult = { changed: false, reason: "zoomed_tab", previous_pane_id: params.pane_id, pane: { pane_id: params.pane_id } };
      } else {
        const tabId = targetTab ?? `created-tab-${state.snapshot.tabs.length}`;
        if (!targetTab) {
          state.snapshot = { ...state.snapshot, tabs: [...state.snapshot.tabs, { workspace_id: "w1", tab_id: tabId, label: "New tab" }] };
        }
        state.snapshot = { ...state.snapshot, panes: state.snapshot.panes.map((pane) => (pane.pane_id === params.pane_id ? { ...pane, tab_id: tabId } : pane)) };
        tui.rpcResult = { changed: true, previous_pane_id: params.pane_id, pane: { pane_id: params.pane_id } };
      }
    }
    if (method === "session.snapshot") tui.rpcResult = { snapshot: state.snapshot };
    else if (method === "pane.read") tui.rpcResult = { text: `${params.pane_id} ready\r\n$ ` };
    else if (method === "pane.layout") tui.rpcResult = { layout: { workspace_id: "w1", tab_id: "t1", panes: state.snapshot.panes.filter((pane) => pane.tab_id === "t1").map((pane, i) => ({ pane_id: pane.pane_id, rect: { x: i * 50, y: 0, width: 50, height: 40 } })) } };
    else if (method === "layout.export") tui.rpcResult = { layout: { workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 }, panes: state.snapshot.panes.filter((pane) => pane.tab_id === "t1").map((pane, i) => ({ pane_id: pane.pane_id, rect: { x: i * 50, y: 0, width: 50, height: 40 } })) } };
    else if (method !== "pane.move") tui.rpcResult = null;
    return rpc(method, params, callScope);
  };
  /** Herdr reports a tab gone: the snapshot loses it and its panes, and the folder refreshes. */
  const tabGone = (tabId) => {
    state.snapshot = {
      ...state.snapshot,
      tabs: state.snapshot.tabs.filter((tab) => tab.tab_id !== tabId),
      panes: state.snapshot.panes.filter((pane) => pane.tab_id !== tabId),
    };
    for (const { device } of tui.subscribeCalls) tui.notify(device, { type: "tab.closed", tab: tabId });
  };

  /** Herdr reports the pane gone: the snapshot loses it and the folder refreshes. */
  const paneGone = (paneId) => {
    state.snapshot = { ...state.snapshot, panes: state.snapshot.panes.filter((pane) => pane.pane_id !== paneId) };
    // Every subscribed device hears it: this suite keeps more than one page on the bridge.
    for (const { device } of tui.subscribeCalls) tui.notify(device, { type: "pane.closed", pane: paneId });
  };
  return { tui, writes, state, paneGone, tabGone };
}

/**
 * E3: two spaces. `w1` has two tabs (`t1` with two panes, `t2` with one); `w2` has one tab with one
 * pane. The writes are recorded and applied, so the folder's next snapshot is Herdr's answer.
 */
function closeFixture() {
  const tui = new FakeBackend("tui");
  const writes = [];
  const snapshotLog = [];
  let panes = [
    { workspace_id: "w1", tab_id: "t1", pane_id: "p1", label: "Alpha first" },
    { workspace_id: "w1", tab_id: "t1", pane_id: "p2", label: "Alpha second" },
    { workspace_id: "w1", tab_id: "t2", pane_id: "p3", label: "Beta lone" },
    // Herdr's own focus sits far from every E3 survivor on purpose: the store falls back to the
    // focused pane when the selection it held goes, so a picker that does nothing would look right
    // if the two ever coincided.
    { workspace_id: "w2", tab_id: "t3", pane_id: "p4", label: "Gamma lone" },
    // (g) closes Tab alpha, whose survivor is the next space's first pane (p4). Herdr's own focus sits
    // in a third space so that a picker doing nothing — the store's fallback to the focused pane —
    // would land on p5 and be seen.
    { workspace_id: "w3", tab_id: "t4", pane_id: "p5", label: "Delta lone", focused: true },
    // (g) closes Tab alpha while its space still holds this tab, so the survivor is the next tab of
    // the SAME space (p6) — the one branch the earlier steps could not reach.
    { workspace_id: "w1", tab_id: "t5", pane_id: "p6", label: "Epsilon lone" },
  ];
  let spaces = [
    { workspace_id: "w1", label: "Alpha space", focused: true },
    { workspace_id: "w2", label: "Gamma space" },
    { workspace_id: "w3", label: "Delta space" },
  ];
  let tabs = [
    { workspace_id: "w1", tab_id: "t1", label: "Tab alpha", focused: true },
    { workspace_id: "w1", tab_id: "t2", label: "Tab beta" },
    { workspace_id: "w2", tab_id: "t3", label: "Tab gamma" },
    { workspace_id: "w3", tab_id: "t4", label: "Tab delta" },
    { workspace_id: "w1", tab_id: "t5", label: "Tab epsilon" },
  ];
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, callScope) => {
    if (method === "pane.close") {
      writes.push({ method, params });
      const pane = panes.find((item) => item.pane_id === params.pane_id);
      panes = panes.filter((item) => item.pane_id !== params.pane_id);
      // Herdr closes a tab with its last pane — the cascade the question describes — so the fake does
      // (workspace.rs `close_pane`), and a space with its last tab (panes.rs emits WorkspaceClosed).
      if (pane && !panes.some((item) => item.tab_id === pane.tab_id)) {
        tabs = tabs.filter((tab) => tab.tab_id !== pane.tab_id);
        if (!tabs.some((tab) => tab.workspace_id === pane.workspace_id)) {
          spaces = spaces.filter((space) => space.workspace_id !== pane.workspace_id);
          for (const { device } of tui.subscribeCalls) tui.notify(device, { type: "workspace.closed", workspace: pane.workspace_id });
        }
      }
      tui.rpcResult = {};
    } else if (method === "tab.close") {
      writes.push({ method, params });
      panes = panes.filter((pane) => pane.tab_id !== params.tab_id);
      tabs = tabs.filter((tab) => tab.tab_id !== params.tab_id);
      tui.rpcResult = {};
    } else if (method === "tab.rename" || method === "workspace.rename") {
      writes.push({ method, params });
      if (method === "tab.rename") tabs = tabs.map((tab) => (tab.tab_id === params.tab_id ? { ...tab, label: params.label } : tab));
      tui.rpcResult = {};
    } else if (method === "session.snapshot") {
      snapshotLog.push({ tabs: tabs.map((tab) => tab.tab_id), panes: panes.map((pane) => pane.pane_id) });
      tui.rpcResult = { snapshot: {
        focused_pane_id: panes.find((pane) => pane.focused)?.pane_id ?? panes[0]?.pane_id ?? null,
        workspaces: spaces,
        tabs, panes,
      } };
    } else if (method === "pane.read") tui.rpcResult = { text: `${params.pane_id} ready\r\n$ ` };
    else tui.rpcResult = {};
    return rpc(method, params, callScope);
  };
  const forget = (tabId) => {
    panes = panes.filter((pane) => pane.tab_id !== tabId);
    tabs = tabs.filter((tab) => tab.tab_id !== tabId);
    for (const { device } of tui.subscribeCalls) tui.notify(device, { type: "tab.closed", tab: tabId });
  };
  // A pane that leaves without the folder asking: Herdr reports it closed and the next snapshot
  // simply no longer holds it, which is the race an open close question has to survive.
  const paneGone = (paneId) => {
    panes = panes.filter((pane) => pane.pane_id !== paneId);
    for (const { device } of tui.subscribeCalls) tui.notify(device, { type: "pane.closed", pane: paneId });
  };
  return { tui, writes, forget, paneGone, panes: () => panes, tabs: () => tabs, snapshotLog };
}

/** The smallest session: one space, one tab, one pane — no sibling, no other tab. */
function loneFixture() {
  const tui = new FakeBackend("tui");
  const writes = [];
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, callScope) => {
    // Only writes, and only the ones a close question could send: `pane.read` also starts with "pane."
    if (["pane.close", "pane.move", "tab.close", "tab.rename", "workspace.close", "workspace.rename"].includes(method)) writes.push({ method, params });
    if (method === "session.snapshot") {
      tui.rpcResult = { snapshot: {
        focused_pane_id: "p1",
        workspaces: [{ workspace_id: "w1", label: "Only space", focused: true }],
        tabs: [{ workspace_id: "w1", tab_id: "t1", label: "Only tab", focused: true }],
        panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "p1", label: "Only pane", focused: true, cwd: "/work/only" }],
      } };
    } else if (method === "pane.read") tui.rpcResult = { text: `p1 ready\r\n$ ` };
    else if (method !== "pane.move") tui.rpcResult = null;
    else tui.rpcResult = { changed: true, previous_pane_id: "p1", pane: { pane_id: "p1" } };
    return rpc(method, params, callScope);
  };
  return { tui, writes };
}

async function open(browser, fixture, size) {
  const bridge = createBridge({ core: new HerdviewCore({ backends: [fixture.tui] }), dist, vendor, scope: "act", token: null, loopback: true });
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const url = `http://127.0.0.1:${bridge.server.address().port}/`;
  const page = await browser.page(url, size);
  await page.until(() => !!document.querySelector(".xterm-rows"), "the pane drew", 15_000);
  return { bridge, page, url };
}

/** The Explorer tree, drawn inline at 1440 or inside the compact picker's dialog at 390. */
const treeDrawn = () => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((node) => node.getClientRects().length > 0);

/**
 * The Explorer, drawn. At 390 it is a drawer: opening the move dialog from inside it and closing that
 * dialog leaves the drawer closed, so every step that needs a row opens it again — the same two
 * presses a thumb makes, never a programmatic state change.
 */
async function showTree(page) {
  const drawn = () => page.eval(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((node) => node.getClientRects().length > 0));
  if (await drawn()) {
    // On a phone the drawer animates shut after a pick, so "drawn now" can be "gone in 150 ms". A
    // frame later is not enough to tell the two apart; a quiet gap is.
    await new Promise((resolve) => setTimeout(resolve, 260));
    if (await drawn()) return;
  }
  // A layer still on its way out owns the screen (the sheet's own dialog stays in the DOM for 200 ms),
  // and a press on the menu button inside that window lands on nothing. Wait for it to go first.
  await page.until(() => ![...document.querySelectorAll("dialog")].some((node) => node.open || node.hasAttribute("data-leaving") || node.getClientRects().length > 0), "the closing layer is gone", 8000);
  await page.click('button[aria-label="Herdview menu"]');
  await page.textClick("Open workspace explorer…", '[role="menuitem"]');
  await page.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((node) => node.getClientRects().length > 0), "the Explorer drew again", 15_000);
}

/** Open the pane row's own menu (its `⋯`, which is the touch path too) and pick one line of it. */
async function paneMenu(page, rowId, pickup) {
  await showTree(page);
  // A row's ⋯ draws on hover at 1440 — the pointer is parked before the menu is asked for, the way
  // a mouse reaches it.
  await page.eval((id) => {
    const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
    tree?.querySelector(`[role="treeitem"][data-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
  }, rowId);
  const at = await page.eval((id) => {
    const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
    const rect = tree?.querySelector(`[role="treeitem"][data-id="${id}"] > .ui-tvc__row`)?.getBoundingClientRect();
    return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
  }, rowId);
  if (at) await page.hover(at);
  await page.until(() => ![...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')].some((node) => node.getClientRects().length > 0), "the previous menu closed", 6000);
  // The row's ⋯ is drawn by hover, so it exists only once the pointer has settled on the row.
  await page.until((id) => {
    const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
    return Boolean(tree?.querySelector(`[role="treeitem"][data-id="${id}"] button[aria-label*="Actions for"]`));
  }, "the row's actions button drew", 6000, rowId).catch(async (error) => {
    const seen = await page.eval(() => ({
      trees: [...document.querySelectorAll('[data-testid="s5-tree"]')].map((node) => ({ visible: node.getClientRects().length > 0, rows: [...node.querySelectorAll('[role="treeitem"]')].map((row) => row.dataset.id) })),
      dialogs: [...document.querySelectorAll("dialog[open]")].map((node) => node.querySelector(".ui-dlgc__title")?.textContent),
    }));
    throw new Error(`${error.message} for ${rowId} — ${JSON.stringify(seen)}`);
  });
  await page.eval((id) => {
    const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
    const row = tree?.querySelector(`[role="treeitem"][data-id="${id}"]`);
    const button = row?.querySelector('button[aria-label*="Actions for"]');
    if (!button) throw new Error("no actions button on the pane row");
    button.click();
  }, rowId);
  // The line's own word depends on the pane's siblings: "Move beside another pane…" while its tab
  // holds another pane, "Move to another tab…" once it is alone there. Both open the same dialog.
  const label = await page.until((pick) => {
    const menu = [...document.querySelectorAll('[role="menuitem"]')].find((node) => {
      if (!node.getClientRects().length || node.getAttribute("aria-disabled") === "true") return false;
      const text = (node.innerText ?? "").split("\n")[0].trim();
      // A full label matches itself; a prefix matches either of the two move lines.
      return pick.endsWith("…") ? text === pick : text.startsWith(pick) && text.endsWith("…");
    });
    if (!menu) return false;
    menu.click();
    return (menu.innerText ?? "").split("\n")[0].trim();
  }, `the menu line ${pickup}`, 8000, pickup);
  return label;
}

/** The close question's own text and buttons, read from whichever close dialog is open. */
function closeDialog() {
  const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => {
    const text = node.querySelector(".ui-dlgc__title")?.textContent ?? "";
    return text === "Close pane?" || text === "Close tab?" || text === "Close space?";
  });
  if (!dialog) return null;
  const from = (selector) => (dialog.querySelector(selector)?.innerText ?? "").replace(/\s+/g, " ").trim();
  return {
    title: from(".ui-dlgc__title"),
    description: (dialog.querySelector(".ui-dlgc__desc")?.innerText ?? "").replace(/\s+/g, " ").trim(),
    alert: (dialog.querySelector('[role="alert"]')?.innerText ?? "").trim() || null,
    buttons: [...dialog.querySelectorAll("button")].map((node) => ({ text: (node.innerText ?? "").trim(), label: node.getAttribute("aria-label") })),
  };
}

/**
 * E3b: how a question opened from inside the Explorer sits on the frame — the description's own box, the
 * panel's height against the viewport, and whether the panel is wearing the sheet's grab handle. Read at
 * rest; a dialog still animating has not settled its box.
 */
function questionFit(startsWith) {
  const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => (node.querySelector(".ui-dlgc__title")?.textContent ?? "").startsWith(startsWith));
  if (!dialog) return null;
  const panel = dialog.querySelector(".ui-dlgc__panel");
  const desc = dialog.querySelector(".ui-dlgc__desc");
  if (!panel || !desc) return null;
  const style = getComputedStyle(desc);
  const before = getComputedStyle(panel, "::before");
  // The text's own box: a Range over the description's contents, so a line that overflows the panel is
  // visible even when `overflow: hidden` hides it from `clientHeight`.
  const range = document.createRange();
  range.selectNodeContents(desc);
  const text = range.getBoundingClientRect();
  const panelBox = panel.getBoundingClientRect();
  return {
    title: dialog.querySelector(".ui-dlgc__title")?.textContent ?? null,
    whiteSpace: style.whiteSpace,
    overflow: style.overflow,
    scrollWidth: desc.scrollWidth,
    clientWidth: desc.clientWidth,
    scrollHeight: desc.scrollHeight,
    clientHeight: desc.clientHeight,
    textHeight: Math.round(text.height),
    textBottom: Math.round(text.bottom),
    panelBottom: Math.round(panelBox.bottom),
    panelHeight: Math.round(panelBox.height),
    grabHandle: before.display,
    grabContent: before.content,
    grabHeight: before.height,
    grabWidth: before.width,
    viewport: window.innerHeight,
    percent: Math.round((panelBox.height / window.innerHeight) * 100),
  };
}

/** Press a button of the open close dialog by its visible word. */
function pressClose(label) {
  const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => {
    const text = node.querySelector(".ui-dlgc__title")?.textContent ?? "";
    return text === "Close pane?" || text === "Close tab?" || text === "Close space?";
  });
  const button = [...(dialog?.querySelectorAll("button") ?? [])].find((node) => (node.innerText ?? "").trim() === label);
  if (!button) throw new Error(`no ${label} in the close dialog`);
  button.click();
  return true;
}

/** Every open dialog, and whether any of them is on its way out. */
const LAYERS = () => {
  const open = [...document.querySelectorAll("dialog[open]")];
  return {
    titles: open.map((node) => node.querySelector(".ui-dlgc__title")?.textContent ?? null),
    leaving: open.filter((node) => node.hasAttribute("data-leaving")).map((node) => node.querySelector(".ui-dlgc__title")?.textContent ?? null),
    count: open.length,
  };
};

/**
 * The move dialog itself, found by the section headers only it draws: on a phone the Explorer lives
 * inside the picker's dialog, whose body contains the same words. A page-side function gets only its
 * own source, so each one repeats the query rather than calling a sibling.
 */
function dialogNotice() {
  const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another");
  return (dialog?.querySelector('[role="status"]')?.innerText ?? "").trim() || null;
}

/** Press the `Move in` button of the dialog row whose text contains `needle`. */
function pickMoveInto(needle) {
  const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another");
  const row = [...(dialog?.querySelectorAll("li") ?? [])].find((li) => (li.innerText ?? "").includes(needle));
  const button = [...(row?.querySelectorAll("button") ?? [])].find((node) => node.innerText.trim() === "Move in");
  if (!button) throw new Error(`no Move in button in the row ${needle}`);
  button.click();
  return true;
}

/** The move dialog's own body, read as the reader sees it. */
const readDialog = () => {
  const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another");
  if (!dialog) return null;
  const rows = [...dialog.querySelectorAll("li")].map((li) => ({
    text: (li.innerText ?? "").replace(/\s+/g, " ").trim(),
    label: (li.querySelector("span")?.firstChild?.textContent ?? "").trim(),
    count: (li.querySelector("span span")?.textContent ?? "").trim(),
    buttons: [...li.querySelectorAll("button")].map((button) => ({ text: (button.innerText ?? "").trim(), height: button.getBoundingClientRect().height, width: button.getBoundingClientRect().width })),
  }));
  return {
    headings: [...dialog.querySelectorAll(".hv-sechead__label")].map((node) => (node.innerText ?? "").replace(/\s+/g, " ").trim()),
    rows,
    empty: (dialog.innerText ?? "").includes("no other pane to sit beside"),
    alert: (dialog.querySelector('[role="alert"]')?.innerText ?? null),
    notice: (dialog.querySelector('[role="status"]')?.innerText ?? null),
    focusInside: dialog.contains(document.activeElement),
  };
};

const moves = (fixture) => fixture.writes.filter(({ method }) => method === "pane.move");

for (const preset of ["desktop", "phone"]) {
  const phone = preset === "phone";
  const target = PRESETS[preset];
  const fixture = herdrFixture();
  const browser = await firefox({ preset });
  const { bridge, page, url } = await open(browser, fixture, target.viewport);
  try {
    // The Explorer is a drawer on a phone; the desktop frame draws it inline.
    await showTree(page);
    await page.until(treeDrawn, "the Explorer drew", 15_000);

    // ---- 1. the dialog carries both groups: beside a sibling, and into another tab ----
    await paneMenu(page, "tui:p1", "Move beside another pane…");
    const first = await page.until(readDialog, "the move dialog drew", 8000);
    assert.deepEqual(first.headings, ["Beside a pane of this tab 1", "Into another tab 3"],
      "both groups are named, the second counts the other tabs plus the new one");
    const tabRows = first.rows.slice(1, -1);
    assert.deepEqual(tabRows.map((row) => row.label), ["Tab two", "Tab three"],
      "every other tab of the space, by name; the pane's own tab is not offered");
    assert.deepEqual(tabRows.map((row) => row.count), ["0 panes", "1 pane"],
      "the count is the panes this folder would draw under that tab, in words");
    assert.equal(first.rows.length, 4, "one beside-row, two tab rows and the new-tab row");
    assert.equal(first.empty, false, "a sibling exists, so the empty line is not shown");
    // E3b: the move question is opened from the same drawer and must not inherit its height or handle.
    await new Promise((resolve) => setTimeout(resolve, 950));
    const moveFit = await page.eval(questionFit, "Move pane beside another");
    assert.equal(moveFit.whiteSpace, "normal", `the move description wraps, not ${moveFit.whiteSpace}`);
    if (phone) {
      assert.ok(moveFit.percent < 60, `the move question is not a 70dvh panel (${moveFit.panelHeight}px = ${moveFit.percent}%)`);
      assert.equal(moveFit.grabHandle, "none", "the move question wears no grab handle");
    }
    console.log(`${preset} move fit: ${moveFit.whiteSpace}, panel ${moveFit.panelHeight}px ${moveFit.percent}%, handle ${moveFit.grabHandle}`);

    // ---- 0. the guard must not eat a real row click either ----
    // The menu-pick guard arms on any click inside a menu and disarms in a microtask; a permanent arm
    // would swallow every later selection, which is the failure mode this step is here to catch.
    {
      await page.key("");
      await page.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another"), "the dialog closed", 8000);
      await showTree(page);
      // On a phone the tree is drawn twice (the rail's copy and the sheet's), so the rows are read
      // from the copy that is on screen.
      const selectedIn = () => page.eval(() => {
        const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
        return [...(tree?.querySelectorAll('[role="treeitem"][aria-selected="true"]') ?? [])].map((node) => node.dataset.id);
      });
      const before = await selectedIn();
      assert.deepEqual(before, ["tui:p1"], "p1 is the open pane to begin with");
      await page.eval(() => {
        const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
        tree?.querySelector('[role="treeitem"][data-id="tui:p2"] > .ui-tvc__row')?.click();
      });
      const after = await selectedIn();
      assert.deepEqual(after, ["tui:p2"], "a plain row click still selects the row it landed on");
      // …and back, so the rest of the run keeps p1 as the pane it opened the dialog for.
      // …and back. On a phone the p2 pick shut the drawer, and its tree copy is unmounted ~250 ms after the pick:
      // under load the click below landed 400 ms later, on nothing, and the selection stayed p2 (reproduced on
      // 2026-12-10 by delaying just this click: `hadTree: false`, then the wait's timeout). So the drawer is opened
      // again first, and the click has to land on a drawn row.
      await showTree(page);
      const landed = await page.eval(() => {
        const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
        const row = tree?.querySelector('[role="treeitem"][data-id="tui:p1"] > .ui-tvc__row');
        row?.click();
        return row != null;
      });
      assert.ok(landed, "the p1 row was drawn to click");
      // The p1 pick is the thumb's own pick: at 390 the drawer animates shut with it, so the wait below
      // reads the tree again after the drawer was opened again (d585fb34).
      await showTree(page);
      await page.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0)?.querySelector('[role="treeitem"][aria-selected="true"]')?.dataset.id === "tui:p1", "p1 is selected again", 6000);
      // The success path closes the sheet on a phone (a selection is the pick), exactly as a thumb
      // expects, so the drawer is opened again before the dialog is asked for.
      await showTree(page);
      await paneMenu(page, "tui:p1", "Move");
      await page.until(readDialog, "the move dialog drew after the row clicks", 8000);
    }

    // ---- 1b. the dialog stays up: a menu pick must not count as a row selection ----
    // The vendor row's own click handler fires for a click inside its child menu, and selecting the
    // row at 390 closed the Explorer sheet under this dialog (measured 09/12). Waiting past the
    // sheet's 200 ms exit is the whole point: a fix that only wins the first frame is no fix.
    await new Promise((resolve) => setTimeout(resolve, 950));
    const standing = await page.eval(LAYERS);
    assert.deepEqual(standing.leaving, [], "no dialog is on its way out 950 ms after the pick");
    if (phone) assert.deepEqual(standing.titles, ["Workspace Explorer", "Move pane beside another"],
      "the sheet and the dialog are both still open on a phone");
    else assert.deepEqual(standing.titles, ["Move pane beside another"], "the dialog is still open at 1440");
    assert.equal(await page.eval(treeDrawn), true, "the tree is still drawn under the dialog");
    assert.equal(await page.eval(() => {
      const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another");
      return Boolean(dialog && document.activeElement && dialog.contains(document.activeElement));
    }), true, "the focus is still inside the dialog, not back on the sheet");

    // 44 px targets on the coarse frame, and every button names itself.
    const targets = first.rows.flatMap((row) => row.buttons);
    assert.equal(targets.length, 5, "two beside targets on the sibling, three Move in buttons");
    for (const button of targets) {
      assert.ok(button.text.length > 0, "no symbol-only button here; the label is its name");
      if (phone) assert.ok(button.height >= 44 && button.width >= 44, `${preset} target ${button.width}×${button.height}`);
    }

    // ---- 2. a move into an existing tab: one RPC, a tab id, no target pane ----
    const before = moves(fixture).length;
    await page.eval(pickMoveInto, "Tab two");
    await until(() => moves(fixture).length > before, 8000);
    const sent = moves(fixture).slice(before);
    assert.equal(sent.length, 1, "exactly one pane.move for one pick");
    assert.deepEqual(sent[0].params, { pane_id: "p1", focus: false, destination: { type: "tab", tab_id: "t2", split: "right" } });
    assert.equal("target_pane_id" in sent[0].params.destination, false, "the tab appends; no sibling is named");
    // The dialog closes on a move that happened, and the row it was opened from keeps the focus.
    await page.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another"), "the dialog closed", 8000);
    // The dialog gives the focus back to what opened it: at 1440 that is the row's own ⋯ inside the
    // tree; at 390 the move dialog was opened from inside the compact picker, and the pair closing
    // returns to the picker's trigger — never to the page body.
    await new Promise((r) => setTimeout(r, 300));
    const focused = await page.eval(() => ({
      label: document.activeElement?.getAttribute?.("aria-label") ?? null,
      inTree: !!document.activeElement?.closest('[data-testid="s5-tree"]'),
    }));
    assert.notEqual(focused.label, null, `focus is on a named control (${focused.label}), not the page body`);
    if (!phone) assert.equal(focused.inTree, true, "the inline tree keeps its own control");
    // The refreshed tree is Herdr's answer, not a local guess: the row is drawn under Tab two now.
    await showTree(page);
    const movedRows = await page.until(() => {
      const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
      const rows = [...(tree?.querySelectorAll('[role="treeitem"][data-id^="tui:"]') ?? [])]
        .map((node) => ({ id: node.dataset.id, text: (node.innerText ?? "").replace(/\s+/g, " ") }));
      return rows.find((row) => row.id === "tui:p1")?.text.includes("Tab two") ? rows : false;
    }, "p1 is drawn under the tab it moved into", 8000);
    assert.deepEqual(movedRows.map((row) => row.id), ["tui:p2", "tui:p1", "tui:p3"],
      "the pane list is the snapshot's own order, with p2 left alone in Tab one");

    // ---- 3. a new tab: the destination names the space and no tab ----
    // p1 now sits alone in Tab two with no sibling there, so the menu says "Move to another tab…"
    // and the dialog still opens: the tab group is what the pane can reach, not its siblings.
    await paneMenu(page, "tui:p1", "Move to another tab…");
    await page.until(readDialog, "the move dialog drew again", 8000);
    const beforeNew = moves(fixture).length;
    await page.eval(pickMoveInto, "A new tab");
    await until(() => moves(fixture).length > beforeNew, 8000);
    assert.deepEqual(moves(fixture).at(-1).params, { pane_id: "p1", focus: false, destination: { type: "new_tab", workspace_id: "w1" } });

    // ---- 4. Herdr refuses (zoomed tab): a reason in words, no second write, no fake success ----
    fixture.state.zoomed.add("t2");
    await page.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another"), "the dialog closed after the move", 8000);
    await paneMenu(page, "tui:p1", "Move to another tab…");
    await page.until(readDialog, "the move dialog drew a third time", 8000);
    const beforeRefused = moves(fixture).length;
    await page.eval(pickMoveInto, "Tab two");
    await until(() => moves(fixture).length > beforeRefused, 8000);
    const notice = await page.until(dialogNotice, "the refusal is said", 8000);
    const refusal = await page.eval(readDialog);
    assert.equal(refusal.notice, notice, "the notice read two ways agrees");
    assert.match(refusal.notice, /zoomed/i, "Herdr's own reason, in words");
    assert.match(refusal.notice, /will not take a pane into it/, "the sentence explains it");
    assert.equal(refusal.alert, null, "a refusal is not an error");
    assert.equal(moves(fixture).length, beforeRefused + 1, "one write, never a retry");
    assert.equal(await page.eval(() => [...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another")), true, "the dialog stays open on a refusal");
    const stillThere = await page.eval(() => {
      const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
      const row = tree?.querySelector('[role="treeitem"][data-id="tui:p1"]');
      return row ? (row.innerText ?? "").replace(/\s+/g, " ") : null;
    });
    assert.match(stillThere ?? "", /New tab/, "the refused pane is still in the tab it was in");

    // The refusal dialog is still open here; Escape closes it, and the next step reopens it.
    await page.key("\uE00C");
    await page.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another"), "the dialog closed on Escape", 8000);
    // The closing dialog gives the focus back to the row's ⋯, and a fresh menu must not be standing
    // when the next one is asked for.
    await page.until(() => ![...document.querySelectorAll('[role="menuitem"]')].some((node) => node.getClientRects().length > 0), "no menu is standing", 6000);
    await showTree(page);
    await paneMenu(page, "tui:p1", "Move");

    await page.until(readDialog, "the move dialog reopened", 8000);
    const reopened = await page.eval(readDialog);
    assert.equal(reopened.notice, null, "the previous refusal is gone");
    assert.equal(reopened.alert, null, "and no error either");
    await new Promise((resolve) => setTimeout(resolve, 950));
    assert.deepEqual((await page.eval(LAYERS)).leaving, [], "the reopened dialog is settled too");
    await page.key("\uE00C");

    // ---- 5. the pane left the session while the dialog was open: no write, and the dialog says so ----
    // Only on the inline frame: at 390 the pane going away closes the drawer the move dialog was
    // opened from, so there is no dialog left to refuse in (its alert is covered by the 1440 run and
    // by the refusal branch below, which is the same code path).
    if (!phone) {
      await new Promise((r) => setTimeout(r, 800));
      await paneMenu(page, "tui:p1", "Move");
      await page.until(readDialog, "the move dialog drew a fourth time", 8000);
      const beforeGone = moves(fixture).length;
      fixture.paneGone("p1");
      await page.until(() => ![...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')].some((node) => node.dataset.id === "tui:p1"), "the pane row is gone", 8000);
      await page.eval(pickMoveInto, "Tab three");
      const goneAlert = await page.until(() => {
        const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another");
        return (dialog?.querySelector('[role="alert"]')?.innerText ?? "").trim() || null;
      }, "the dialog refuses the move", 8000);
      assert.match(goneAlert, /no longer available/, goneAlert);
      assert.equal(moves(fixture).length, beforeGone, "a pane that left sends no pane.move at all");
      await page.key("\uE00C");
    }
    // ---- 6. a pane alone in the only tab of its space can still be lifted into a new tab ----
    {
      const lone = loneFixture();
      const { bridge: loneBridge, page: lonePage } = await open(browser, lone, target.viewport);
      try {
        await showTree(lonePage);
        await paneMenu(lonePage, "tui:p1", "Move to another tab…");
        const read = await lonePage.until(readDialog, "the move dialog drew for a lone pane", 10_000);
        assert.equal(read.rows.length, 1, "no sibling, no other tab: only the new-tab row");
        assert.match(read.rows[0].text, /A new tab in this space/, "a new tab is always a destination");
        assert.equal(moves(lone).length, 0, "opening the dialog writes nothing");
        await lonePage.eval(pickMoveInto, "A new tab");
        await until(() => moves(lone).length > 0, 8000);
        assert.deepEqual(moves(lone)[0].params, { pane_id: "p1", focus: false, destination: { type: "new_tab", workspace_id: "w1" } });
      } finally {
        await lonePage.close();
        loneBridge.close();
      }
    }

    // ---- 7. the same pick from the same menu, opening the rename dialog ----
    // Not an E4 path, but the bug was never E4's: any menu pick that opens a layer while the sheet
    // is up had the row's selection close the sheet under it. That is why it is checked here.
    {
      // p2 rather than p1: step 5 may have removed p1 from the session on the desktop frame.
      await showTree(page);
      await paneMenu(page, "tui:p2", "Rename…");
      await page.until(() => [...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent?.startsWith("Rename pane")), "the rename dialog drew", 8000);
      await new Promise((resolve) => setTimeout(resolve, 950));
      const rename = await page.eval(LAYERS);
      assert.deepEqual(rename.leaving, [], "the rename dialog is not on its way out either");
      if (phone) assert.deepEqual(rename.titles, ["Workspace Explorer", "Rename pane"], "sheet and rename dialog both stand on a phone");
      else assert.deepEqual(rename.titles, ["Rename pane"], "the rename dialog stands at 1440");
      // E3b: the same sheet-inheritance fix covers the rename question opened from the drawer.
      const renameFit = await page.eval(questionFit, "Rename pane");
      assert.equal(renameFit.whiteSpace, "normal", `the rename title wraps, not ${renameFit.whiteSpace}`);
      if (phone) {
        assert.ok(renameFit.percent < 60, `the rename question is not a 70dvh panel (${renameFit.panelHeight}px = ${renameFit.percent}%)`);
        assert.equal(renameFit.grabHandle, "none", "the rename question wears no grab handle");
      }
      console.log(`${preset} rename fit: ${renameFit.whiteSpace}, panel ${renameFit.panelHeight}px ${renameFit.percent}%, handle ${renameFit.grabHandle}`);
      await page.key("\uE00C");
      await page.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent?.startsWith("Rename pane")), "the rename dialog closed", 8000);
    }

    // ---- E3: what a close says, and which row is left selected afterwards ----
    {
      const closing = closeFixture();
      const { bridge: closeBridge, page: closePage } = await open(browser, closing, target.viewport);
      const selected = () => closePage.eval(() => {
        const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
        return [...(tree?.querySelectorAll('[role="treeitem"][aria-selected="true"]') ?? [])].map((node) => node.dataset.id);
      });
      try {
        await showTree(closePage);

        // (a) the last pane of a tab: the question names the tab that goes with it.
        await paneMenu(closePage, "tui:p3", "Close pane…");
        const question = await closePage.until(closeDialog, "the close question drew", 8000);
        assert.equal(question.title, "Close pane?");
        assert.match(question.description, /Closing Beta lone will stop its running processes\./, question.description);
        assert.match(question.description, /last pane of Tab beta, so that tab closes too/, "the tab that goes with it is named");
        assert.equal(closing.writes.length, 0, "opening the question writes nothing");

        // (b) cancel: still nothing written, and the focus goes back to the control that opened it.
        await closePage.eval(pressClose, "Cancel");
        await closePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => ["Close pane?", "Close tab?", "Close space?"].includes(node.querySelector(".ui-dlgc__title")?.textContent ?? "")), "the question closed on cancel", 8000);
        assert.equal(closing.writes.length, 0, "cancel sends no RPC");
        const back = await closePage.eval(() => ({
          label: document.activeElement?.getAttribute?.("aria-label") ?? null,
          text: (document.activeElement?.innerText ?? "").trim().slice(0, 40),
          inTree: !!document.activeElement?.closest('[data-testid="s5-tree"]'),
        }));
        // The pane's own ⋯ — the control the question was asked from, by the name it carries.
        assert.match(back.label ?? "", /^Actions for Beta lone$/, `focus returns to the opener, not to ${JSON.stringify(back)}`);
        assert.equal(back.inTree, true, "and it is the row's own control inside the tree");

        // (c) confirm: the pane goes, and the tab's other tab takes the selection — never a tab key.
        // The closed pane is the selected one, so nothing of its own can carry the selection over.
        await closePage.eval(() => {
          const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
          tree?.querySelector('[role="treeitem"][data-id="tui:p3"] > .ui-tvc__row')?.click();
        });
        await paneMenu(closePage, "tui:p3", "Close pane…");
        await closePage.until(closeDialog, "the close question drew again", 8000);
        await closePage.eval(pressClose, "Close pane");
        await until(() => closing.writes.length === 1, 8000);
        assert.deepEqual(closing.writes[0], { method: "pane.close", params: { pane_id: "p3" } });
        await closePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => ["Close pane?", "Close tab?", "Close space?"].includes(node.querySelector(".ui-dlgc__title")?.textContent ?? "")), "the question closed after the close", 8000);
        await showTree(closePage);
        await closePage.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0)?.querySelector('[role="treeitem"][aria-selected="true"]') !== null, "a row is selected again", 8000);
        // A phone draws the sheet twice and animates it shut; the selection is read once the frame
        // has been at rest for longer than any of those transitions.
        await new Promise((resolve) => setTimeout(resolve, 950));
        // Beta lone was t2's only pane, so t2 went with it; the next tab of w1 in reported order is
        // Tab epsilon (t5), whose first pane is p6.
        assert.deepEqual(await selected(), ["tui:p6"], "the next tab of the space takes the selection");
        assert.equal(await closePage.eval(() => [...document.querySelectorAll('[role="treeitem"][aria-selected="true"]')].every((node) => node.dataset.id?.startsWith("tui:"))), true,
          "never a tab: or ws: row");

        // (d) a sibling takes the slot: closing the second of two panes leaves the first.
        await paneMenu(closePage, "tui:p2", "Close pane…");
        const siblingQuestion = await closePage.until(closeDialog, "the sibling question drew", 8000);
        assert.doesNotMatch(siblingQuestion.description, /last pane/, "a pane with a sibling takes no tab with it");
        await closePage.eval(pressClose, "Close pane");
        await until(() => closing.writes.length === 2, 8000);
        await closePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => ["Close pane?", "Close tab?", "Close space?"].includes(node.querySelector(".ui-dlgc__title")?.textContent ?? "")), "the question closed", 8000);
        await showTree(closePage);
        await closePage.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0)?.querySelector('[role="treeitem"][aria-selected="true"]')?.dataset.id === "tui:p1", "the sibling is selected", 8000);

        // (e) the tab's own close: it says how many panes go, counted from the session.
        await paneMenu(closePage, "tui:p1", "Close tab…");
        const tabQuestion = await closePage.until(closeDialog, "the tab question drew", 8000);
        assert.equal(tabQuestion.title, "Close tab?");
        assert.match(tabQuestion.description, /Tab alpha holds 1 pane that will stop/, "the count is the one the session reports");
        await closePage.eval(pressClose, "Cancel");
        await closePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => ["Close pane?", "Close tab?", "Close space?"].includes(node.querySelector(".ui-dlgc__title")?.textContent ?? "")), "the tab question closed on cancel", 8000);
        assert.equal(closing.writes.length, 2, "cancel sends nothing for a tab either");

        // (g) closing a tab with a pane still in it: one tab.close by id, then the survivor is selected.
        // Tab alpha holds p1 after (d); its space still holds Tab epsilon (p6), so the survivor is the
        // next tab of the SAME space — the branch no earlier step could reach.
        await paneMenu(closePage, "tui:p1", "Close tab…");
        const alphaQuestion = await closePage.until(closeDialog, "the alpha tab question drew", 8000);
        assert.equal(alphaQuestion.title, "Close tab?");
        assert.match(alphaQuestion.description, /Tab alpha holds 1 pane that will stop/, alphaQuestion.description);
        const beforeTabClose = closing.writes.length;
        await closePage.eval(pressClose, "Close tab");
        await until(() => closing.writes.length === beforeTabClose + 1, 8000);
        assert.deepEqual(closing.writes[beforeTabClose], { method: "tab.close", params: { tab_id: "t1" } }, "one tab.close, and it names the tab by id");
        assert.equal(closing.writes.length, beforeTabClose + 1, "closing a tab is one write, not a pane.close per pane");
        await closePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => ["Close pane?", "Close tab?", "Close space?"].includes(node.querySelector(".ui-dlgc__title")?.textContent ?? "")), "the tab question closed after the close", 8000);
        await showTree(closePage);
        await closePage.until(() => [...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')].some((node) => node.dataset.id === "tui:p1") === false, "Tab alpha's pane row is gone", 8000);
        // A phone draws the sheet twice and animates it shut; the selection is read once the frame
        // has been at rest for longer than any of those transitions.
        await new Promise((resolve) => setTimeout(resolve, 950));
        // paneToSelectAfterClosingTab("t1"): t1 is gone from w1, whose remaining tab is Tab epsilon,
        // so its first pane p6 answers — inside the space, not the next one. Herdr's focus is on p5 in
        // w3, so a picker that did nothing would land there instead.
        assert.deepEqual(await selected(), ["tui:p6"], "the next tab of the same space takes the selection after a tab close");
        assert.equal(await closePage.eval(() => [...document.querySelectorAll('[role="treeitem"][aria-selected="true"]')].every((node) => node.dataset.id?.startsWith("tui:"))), true,
          "never a tab: or ws: row after a tab close");

        // (f) the tab left while its question was open: refused by id, said in the question, no write.
        // The same guard for a tab that (h) checks for a pane: an AlertDialog stays open only when its
        // confirm rejects (vendor `confirm`), so the refusal is thrown, never returned.
        await paneMenu(closePage, "tui:p4", "Close tab…");
        await closePage.until(closeDialog, "the gamma question drew", 8000);
        const beforeTabGone = closing.writes.length;
        closing.forget("t3");
        await closePage.until(() => ![...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')].some((node) => node.dataset.id === "tui:p4"), "the gamma tab's pane row is gone", 8000);
        // The question about the gone tab is still up; confirming it must be refused by id, not sent.
        if (!(await closePage.eval(() => [...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close tab?")))) {
          // On a phone the drawer going with its row can take the question too; that frame's refusal
          // is covered by (h), whose pane has a sibling that keeps the tree standing.
          assert.ok(phone, "at 1440 the question about a gone tab is still open");
          await closePage.key("\uE00C");
        } else {
          await closePage.eval(pressClose, "Close tab");
          const refused = await closePage.until(() => {
            const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close tab?");
            return (dialog?.querySelector('[role="alert"]')?.innerText ?? "").trim() || false;
          }, "the tab question refuses a tab that left", 8000);
          assert.match(refused, /Tab gamma is no longer open\. Nothing was closed\./, refused);
          assert.equal(closing.writes.length, beforeTabGone, "a tab that left sends no tab.close");
          await closePage.key("\uE00C");
          await closePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close tab?"), "the refused tab question closed on Escape", 8000);
        }
        assert.equal(closing.writes.length, beforeTabGone, "no tab.close for a tab that left, on either frame");

        // (h) a pane left the session while its close question was open: refused by id, said with the
        // pane's name, the question stays open, and no pane.close is written.
        // p5 is the pane: it is alive at this point, alone in its space (so the tree keeps standing
        // when it goes), and it is not the selected row.
        await paneMenu(closePage, "tui:p5", "Close pane…");
        await closePage.until(closeDialog, "the delta close question drew", 8000);
        const beforePaneGone = closing.writes.length;
        closing.paneGone("p5");
        await closePage.until(() => ![...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')].some((node) => node.dataset.id === "tui:p5"), "the pane's row is gone", 8000);
        // The question is still up (the tree keeps standing); confirming it is refused.
        assert.equal(await closePage.eval(() => [...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close pane?")), true,
          "the close question is still open after the pane left");
        await closePage.eval(pressClose, "Close pane");
        const paneRefused = await closePage.until(() => {
          const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close pane?");
          return (dialog?.querySelector('[role="alert"]')?.innerText ?? "").trim() || false;
        }, "the close question refuses a pane that left", 8000);
        assert.match(paneRefused, /Delta lone is no longer in this session\. Nothing was closed\./, paneRefused);
        // The word has to OUTLAST the vendor's 200 ms exit window: the alert is set before the dialog
        // can leave, so a guard that merely returns (letting the question shut) still shows it briefly.
        await new Promise((resolve) => setTimeout(resolve, 950));
        const stillOpen = await closePage.eval(() => {
          const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close pane?");
          return dialog ? { alert: (dialog.querySelector('[role="alert"]')?.innerText ?? "").trim() } : null;
        });
        assert.notEqual(stillOpen, null, "a refused close stays open a second later, so the word can be read");
        assert.match(stillOpen?.alert ?? "", /Delta lone is no longer in this session/, "and the word is still there");
        assert.equal(closing.writes.length, beforePaneGone, "a pane that left sends no pane.close");
        await closePage.key("\uE00C");
        await closePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close pane?"), "the refused question closed on Escape", 8000);
        await new Promise((resolve) => setTimeout(resolve, 950));
        const backTo = await closePage.eval(() => ({
          tag: document.activeElement?.tagName ?? null,
          label: document.activeElement?.getAttribute?.("aria-label") ?? null,
          inTree: !!document.activeElement?.closest?.('[data-testid="s5-tree"]'),
        }));
        // E3b G3: the ⋯ that opened the question unmounted with its row, so the vendor Layer will not
        // give the focus back (`dialog/index.tsx:340` needs `back.isConnected`). The folder puts it on a
        // row it still shows. At 1440 the tree stands, so that is a row, and it is the selected one.
        if (!phone) {
          const row = await closePage.eval(() => {
            const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
            const active = document.activeElement;
            return {
              inTree: !!active?.closest?.('[data-testid="s5-tree"]'),
              id: active?.closest?.('[role="treeitem"]')?.dataset.id ?? null,
              selected: [...(tree?.querySelectorAll('[role="treeitem"][aria-selected="true"]') ?? [])].map((node) => node.dataset.id),
            };
          });
          assert.equal(row.inTree, true, `after Escape the focus is inside the tree, not ${backTo.tag}`);
          assert.deepEqual(row.id ? [row.id] : [], row.selected, "and it is the row the folder holds selected");
        } else {
          // A phone closes the drawer after the dialog; the tree is no longer on screen to focus, so the
          // folder leaves it alone and the focus is whatever the browser restored. Measured, not asserted.
          console.log(`phone (h) focus after Escape: ${backTo.tag}${backTo.label ? `[aria-label=${backTo.label}]` : ""} inTree=${backTo.inTree}`);
          assert.notEqual(backTo.tag, "BODY", "a phone still lands the focus on a control, not <body>");
        }
        if (phone) assert.deepEqual(page.err(), [], "no page error on the close paths");
      } finally {
        await closePage.close();
        closeBridge.close();
      }
    }

    // ---- E3b: a pane that is the only one of a space, and a tab that is the only one of a space ----
    // Its own page: the cascade leaves no tab and no space behind, so it cannot share a fixture with
    // the steps above that still need rows to exist.
    {
      // One space, one tab, one pane: the third rung, and the last-tab-of-space case, in one fixture.
      const cased = loneFixture();
      const { bridge: caseBridge, page: casePage } = await open(browser, cased, target.viewport);
      try {
        await showTree(casePage);

        // (i) the only pane of the only tab of a space: Herdr closes the space, and the question says so.
        await paneMenu(casePage, "tui:p1", "Close pane…");
        const spaceQuestion = await casePage.until(closeDialog, "the space-closing question drew", 8000);
        assert.equal(spaceQuestion.title, "Close pane?");
        assert.match(spaceQuestion.description, /last pane of Only tab, the only tab of this space, so that space closes too/,
          spaceQuestion.description);
        assert.doesNotMatch(spaceQuestion.description, /so that tab closes too/, "the space rung replaces the tab one, it is not added to it");
        assert.equal(cased.writes.length, 0, "opening the question writes nothing");
        // The sentence that says what the close takes has to be readable, on both frames. At 390 the
        // Explorer drawer wraps this question in its DOM, so the kit's descendant sheet rules reached it
        // and clamped the description to one ellipsised line — the cascade sentence was invisible.
        await new Promise((resolve) => setTimeout(resolve, 950));
        const fit = await casePage.eval(questionFit, "Close pane?");
        assert.equal(fit.whiteSpace, "normal", `the description wraps, not ${fit.whiteSpace}`);
        assert.ok(fit.textBottom <= fit.panelBottom + 1, `the question's text sits inside the panel (text bottom ${fit.textBottom}, panel bottom ${fit.panelBottom})`);
        assert.ok(fit.scrollWidth <= fit.clientWidth + 1 || fit.scrollHeight > fit.clientHeight, "a one-line clamp would cut the sentence; a wrapped block grows instead");
        if (phone) {
          assert.ok(fit.percent < 60, `the question is not the drawer's 70dvh panel (${fit.panelHeight}px = ${fit.percent}% of ${fit.viewport})`);
          assert.equal(fit.grabHandle, "none", "a question inside the sheet wears no grab handle");
        }
        console.log(`${preset} (i) fit: ${fit.whiteSpace}, ${fit.scrollWidth}/${fit.clientWidth} × ${fit.scrollHeight}/${fit.clientHeight}, panel ${fit.panelHeight}px ${fit.percent}%, handle ${fit.grabHandle} content=${fit.grabContent} ${fit.grabWidth}×${fit.grabHeight}`);
        await casePage.eval(pressClose, "Cancel");
        await casePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close pane?"), "the space question closed on cancel", 8000);
        assert.equal(cased.writes.length, 0, "cancel sends no RPC");

        // (j) the only tab of a space: Herdr refuses it (tabs.rs `tab_close_failed`), so the question
        // refuses it too — no write, and the word outlasts the vendor's 200 ms exit window.
        await paneMenu(casePage, "tui:p1", "Close tab…");
        const onlyTabQuestion = await casePage.until(closeDialog, "the only-tab question drew", 8000);
        assert.equal(onlyTabQuestion.title, "Close tab?");
        await new Promise((resolve) => setTimeout(resolve, 950));
        const tabFit = await casePage.eval(questionFit, "Close tab?");
        assert.equal(tabFit.whiteSpace, "normal", `the tab question wraps, not ${tabFit.whiteSpace}`);
        assert.ok(tabFit.textBottom <= tabFit.panelBottom + 1, "the tab question's text sits inside the panel");
        if (phone) {
          assert.ok(tabFit.percent < 60, `the tab question is not a 70dvh panel (${tabFit.panelHeight}px = ${tabFit.percent}%)`);
          assert.equal(tabFit.grabHandle, "none", "the tab question wears no grab handle either");
        }
        console.log(`${preset} (j) fit: ${tabFit.whiteSpace}, ${tabFit.scrollWidth}/${tabFit.clientWidth} × ${tabFit.scrollHeight}/${tabFit.clientHeight}, panel ${tabFit.panelHeight}px ${tabFit.percent}%, handle ${tabFit.grabHandle}`);
        await casePage.eval(pressClose, "Close tab");
        // Either an alert or a write: a guard that is not there sends the tab.close Herdr will refuse,
        // and that is the failure this step has to name, not a timeout.
        await new Promise((resolve) => setTimeout(resolve, 600));
        assert.equal(cased.writes.length, 0, "no tab.close is sent for the last tab of a space");
        const refusedTab = await casePage.until(() => {
          const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close tab?");
          return (dialog?.querySelector('[role="alert"]')?.innerText ?? "").trim() || false;
        }, "the only-tab question refuses the close", 8000);
        assert.match(refusedTab, /It is the only tab of this space, so Herdr keeps it open\. Nothing was closed\./, refusedTab);
        assert.equal(cased.writes.length, 0, "a tab Herdr will refuse is never sent");
        await new Promise((resolve) => setTimeout(resolve, 950));
        const tabStillOpen = await casePage.eval(() => [...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close tab?"));
        assert.equal(tabStillOpen, true, "the refused question stays open a second later");
        assert.equal(cased.writes.length, 0, "and still nothing was written");
        await casePage.key("\uE00C");
        await casePage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Close tab?"), "the refused only-tab question closed on Escape", 8000);
        if (phone) assert.deepEqual(casePage.err(), [], "no page error on the cascade paths");
      } finally {
        await casePage.close();
        caseBridge.close();
      }
    }

    // The capture is its own page and its own fixture: the cascade sentence this turn adds is the
    // third rung, which only a one-tab space can show, and the pages above have spent their rows.
    const shotBridge = await open(browser, loneFixture(), target.viewport);
    const shotPage = shotBridge.page;
    try {
      await shotPage.until(() => !!document.querySelector(".xterm-rows"), "the pane drew for the capture", 15_000);
      await showTree(shotPage);
      await paneMenu(shotPage, "tui:p1", "Close pane…");
      await shotPage.until(closeDialog, "the close question drew for the capture", 10_000);
      // At rest: the buttons fade in, and a capture taken mid-animation shows them as empty boxes.
      await new Promise((resolve) => setTimeout(resolve, 700));
      const { writeFile } = await import("node:fs/promises");
      await writeFile(`/tmp/s6-e3e4/shots/e3b-space-${target.viewport.width}.png`, await shotPage.screenshot());
      // The phone evidence is the DOM, at rest: a capture resizes the frame and closes the sheet
      // (measured), so the PNG at 390 is a picture of a dialog, not a measurement of it.
      const rest = await shotPage.eval((coarse) => {
        const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent?.startsWith("Close pane"));
        // The alert's own buttons are the choices that matter (the header's close button is the kit's
        // 28 px control), so the measurement is scoped to the footer's pair.
        const buttons = [...(dialog?.querySelectorAll("button.ui-dlgc__btn") ?? [])].map((node) => {
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return { text: node.innerText.trim(), label: node.getAttribute("aria-label"), w: rect.width, h: rect.height, color: style.color, background: style.backgroundColor, opacity: style.opacity };
        });
        return {
          titles: [...document.querySelectorAll("dialog[open]")].map((node) => node.querySelector(".ui-dlgc__title")?.textContent ?? null),
          description: (dialog?.querySelector(".ui-dlgc__desc")?.innerText ?? "").replace(/\s+/g, " ").trim(),
          buttons,
          coarse,
        };
      }, phone);
      for (const button of rest.buttons) {
        assert.ok(button.text.length > 0 || (button.label ?? "").length > 0, "every button is labelled at rest");
        // 44 px is the coarse-frame law; a fine pointer keeps the kit's 28 px small button.
        if (phone) assert.ok(button.w >= 44 && button.h >= 44, `at rest ${button.text} is ${button.w}×${button.h}`);
        // The kit's `sm` button is 24 px on a fine pointer (vendor `--h`); coarse is the 44 px law.
        else assert.ok(button.h >= 24, `at rest ${button.text} is ${button.w}×${button.h}`);
        assert.notEqual(button.opacity, "0", `at rest ${button.text} is visible`);
      }
      console.log(`${preset} at rest: ${rest.titles.join(" + ")}; ${rest.buttons.map((b) => `${b.text} ${Math.round(b.w)}×${Math.round(b.h)} ${b.color}`).join(" | ")}`);
      // The picture has to be of the rung this turn added, not of any close question.
      assert.match(rest.description, /the only tab of this space, so that space closes too/, rest.description);

      // The E4 move question, in the same drawer, is the other one this fix covers and the one with
      // the most content — its panel is the tallest of the four, so it is the picture worth keeping.
      await shotPage.key("\uE00C");
      await shotPage.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent?.startsWith("Close pane")), "the close question closed for the second capture", 8000);
      await showTree(shotPage);
      await paneMenu(shotPage, "tui:p1", "Move");
      await shotPage.until(readDialog, "the move question drew for the capture", 10_000);
      await new Promise((resolve) => setTimeout(resolve, 700));
      await writeFile(`/tmp/s6-e3e4/shots/e4b-move-${target.viewport.width}.png`, await shotPage.screenshot());
    } finally {
      await shotPage.close();
      shotBridge.bridge.close();
    }
    console.log(`${preset} ${target.viewport.width}×${target.viewport.height}: two groups (1 beside + 3 tabs), a tab move without target_pane_id, a new_tab naming the space, and a zoomed refusal said in words — all by id`);
  } finally {
    await page.close();
    bridge.close();
    await browser.close();
  }
}
