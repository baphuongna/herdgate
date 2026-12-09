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

/** The smallest session: one space, one tab, one pane — no sibling, no other tab. */
function loneFixture() {
  const tui = new FakeBackend("tui");
  const writes = [];
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, callScope) => {
    if (method.startsWith("pane.") || method.startsWith("tab.")) writes.push({ method, params });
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
  if (await page.eval(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((node) => node.getClientRects().length > 0))) return;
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
      await page.eval(() => {
        const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
        tree?.querySelector('[role="treeitem"][data-id="tui:p1"] > .ui-tvc__row')?.click();
      });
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
      await page.key("\uE00C");
      await page.until(() => ![...document.querySelectorAll("dialog[open]")].some((node) => node.querySelector(".ui-dlgc__title")?.textContent?.startsWith("Rename pane")), "the rename dialog closed", 8000);
    }

    // The capture is its own page: a screenshot in this one would have to happen before the steps
    // above, and Firefox's capture resizes the frame, which closes what is open on a phone.
    const shotPage = await browser.page(url, target.viewport);
    try {
      await shotPage.until(() => !!document.querySelector(".xterm-rows"), "the pane drew for the capture", 15_000);
      await showTree(shotPage);
      // The desktop run removed p1 from the session in step 5, and this page shares that fixture:
      // the capture takes whichever pane row is there.
      const row = await shotPage.eval(() => {
        const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
        return [...(tree?.querySelectorAll('[role="treeitem"][data-id^="tui:"]') ?? [])].map((node) => node.dataset.id)[0] ?? null;
      });
      assert.notEqual(row, null, "a pane row is drawn for the capture");
      await paneMenu(shotPage, row, "Move");
      await shotPage.until(readDialog, "the dialog drew for the capture", 10_000);
      // At rest: the buttons fade in, and a capture taken mid-animation shows them as empty boxes.
      await new Promise((resolve) => setTimeout(resolve, 700));
      const { writeFile } = await import("node:fs/promises");
      await writeFile(`/tmp/s6-e3e4/shots/e4-dialog-${target.viewport.width}.png`, await shotPage.screenshot());
      // The phone evidence is the DOM, at rest: a capture resizes the frame and closes the sheet
      // (measured), so the PNG at 390 is a picture of a dialog, not a measurement of it.
      const rest = await shotPage.eval((coarse) => {
        const dialog = [...document.querySelectorAll("dialog[open]")].find((node) => node.querySelector(".ui-dlgc__title")?.textContent === "Move pane beside another");
        // The dialog's own close button is 28×28 by design (the kit's header control, and the parent's
        // 44 px law is about the choice rows), so the measurement is scoped to the choices.
        const buttons = [...(dialog?.querySelectorAll("li button") ?? [])].map((node) => {
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return { text: node.innerText.trim(), label: node.getAttribute("aria-label"), w: rect.width, h: rect.height, color: style.color, background: style.backgroundColor, opacity: style.opacity };
        });
        return { titles: [...document.querySelectorAll("dialog[open]")].map((node) => node.querySelector(".ui-dlgc__title")?.textContent ?? null), buttons, coarse };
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
    } finally {
      await shotPage.close();
    }
    console.log(`${preset} ${target.viewport.width}×${target.viewport.height}: two groups (1 beside + 3 tabs), a tab move without target_pane_id, a new_tab naming the space, and a zoomed refusal said in words — all by id`);
  } finally {
    await page.close();
    bridge.close();
    await browser.close();
  }
}
