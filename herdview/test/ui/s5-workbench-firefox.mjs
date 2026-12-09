// node test/ui/s5-workbench-firefox.mjs /absolute/path/to/private-vite-build
//
// Slice S5 in the browser: rename and close a workspace/tab/pane with the context-dependent
// question, device-local order/pin/mute/lock, "follow its focus", the last-pane restore of a
// window, and the status line. The read-scope half proves every S5 operation is refused and no
// write reaches a backend.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));

/** One Herdr session with two workspaces, two tabs and three panes; the writes are recorded. */
function herdrFixture(scope) {
  const tui = new FakeBackend("tui");
  const writes = [];
  let focused = "p1";
  let snapshot = {
    focused_pane_id: focused,
    workspaces: [
      { workspace_id: "w1", label: "Alpha workspace", focused: true },
      { workspace_id: "w2", label: "Beta workspace" },
    ],
    tabs: [
      { workspace_id: "w1", tab_id: "t1", label: "Tab one", focused: true },
      { workspace_id: "w1", tab_id: "t2", label: "Tab two" },
      { workspace_id: "w2", tab_id: "t3", label: "Beta tab" },
    ],
    panes: [
      { workspace_id: "w1", tab_id: "t1", pane_id: "p1", label: "First pane", focused: true, cwd: "/work/alpha", agent: "pi", agent_status: "working" },
      { workspace_id: "w1", tab_id: "t2", pane_id: "p2", label: "Second pane", cwd: "/work/beta" },
      { workspace_id: "w2", tab_id: "t3", pane_id: "p3", label: "Beta pane", cwd: "/work/beta" },
      { workspace_id: "w1", tab_id: "t1", pane_id: "p4", label: "Sibling pane", cwd: "/work/alpha" },
    ],
    layouts: [{
      workspace_id: "w1", tab_id: "t1",
      area: { x: 0, y: 0, width: 100, height: 40 },
      panes: [
        { pane_id: "p1", focused: true, rect: { x: 0, y: 0, width: 60, height: 40 } },
        { pane_id: "p4", rect: { x: 60, y: 0, width: 40, height: 40 } },
      ],
    }],
  };
  const createdRoots = new Map();
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, callScope) => {
    if (/^(workspace|tab|pane|layout|worktree)\.(rename|move|close|swap|zoom|set_split_ratio|create|open)$/.test(method)) {
      writes.push({ method, params });
      // Herdr's own answer to a rename: the next snapshot carries the new label.
      if (method === "workspace.rename") snapshot = { ...snapshot, workspaces: snapshot.workspaces.map((ws) => (ws.workspace_id === params.workspace_id ? { ...ws, label: params.label } : ws)) };
      if (method === "tab.rename") snapshot = { ...snapshot, tabs: snapshot.tabs.map((tab) => (tab.tab_id === params.tab_id ? { ...tab, label: params.label } : tab)) };
      if (method === "pane.rename") snapshot = { ...snapshot, panes: snapshot.panes.map((pane) => (pane.pane_id === params.pane_id ? { ...pane, label: params.label } : pane)) };
      if (method === "workspace.create" || method === "tab.create") {
        const n = createdRoots.size + 1;
        const wid = method === "workspace.create" ? `created-space-${n}` : params.workspace_id;
        const tab = { workspace_id: wid, tab_id: `created-tab-${n}`, label: method === "tab.create" ? params.label : "Shell tab" };
        const pane = { workspace_id: wid, tab_id: tab.tab_id, pane_id: `created-pane-${n}`, label: `Shell pane ${n}` };
        snapshot = {
          ...snapshot, tabs: [...snapshot.tabs, tab], panes: [...snapshot.panes, pane],
          workspaces: method === "workspace.create" ? [...snapshot.workspaces, { workspace_id: wid, label: params.label }] : snapshot.workspaces,
        };
        createdRoots.set(n, pane);
      }
    }
    if (method === "session.snapshot") tui.rpcResult = { snapshot };
    else if (method === "worktree.list") tui.rpcResult = { worktrees: [
      { path: "/work/alpha", label: "alpha", branch: "hv/S5", repo_key: "/work/alpha", repo_name: "alpha", is_linked_worktree: false, open_workspace_id: "w1" },
      { path: "/work/beta", label: "beta", branch: "main", repo_key: "/work/beta", repo_name: "beta", is_linked_worktree: true, open_workspace_id: "w2" },
    ] };
    else if (method === "pane.read") tui.rpcResult = { text: `Peek of ${params.pane_id}\r\n$ ` };
    else if (method === "workspace.create" || method === "tab.create") tui.rpcResult = { root_pane: createdRoots.get(createdRoots.size) };
    else tui.rpcResult = null;
    return rpc(method, params, callScope);
  };
  /** Another client moves the session's focus, as Herdr would report it. */
  const focusMoves = (paneId) => {
    focused = paneId;
    snapshot = { ...snapshot, focused_pane_id: paneId, panes: snapshot.panes.map((pane) => ({ ...pane, focused: pane.pane_id === paneId })) };
    tui.notify(tui.subscribeCalls.at(-1).device, { type: "pane.focused", pane: paneId });
  };
  return { tui, writes, focusMoves };
}

async function open(browser, fixture, scope, search = "") {
  const bridge = createBridge({ core: new HerdviewCore({ backends: [fixture.tui] }), dist, vendor, scope, token: null, loopback: true });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/${search}`, { width: 1440, height: 900 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Peek of first pane") || document.querySelector(".xterm-rows")?.textContent.includes("$"), "a pane terminal drew");
  return { bridge, page };
}

/**
 * The status line is checked at the frame the runner asked for (phone or desktop); the write paths
 * below it are reached from the Explorer's toolbar and row menus, which a `compact` frame puts
 * behind the picker's *modal* dialog. Widening to the desktop frame there keeps one honest run at
 * either size — and the compact paths themselves are covered by `test/ui/ux-overlay-firefox.mjs`.
 */
const desktop = async (page) => {
  if (await page.eval(() => window.innerWidth >= 768)) return;
  await page.viewport({ width: 1440, height: 900 });
  await page.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((tree) => tree.getClientRects().length > 0), "the inline Explorer", 6000);
};

/** The row whose own label is `label`: the deepest match, since a parent row contains its children's text. */
/**
 * A row's context menu. A `compact` frame keeps the Explorer behind the picker's modal dialog (the
 * header is inert there), so this suite works on the desktop frame the row menus belong to; the
 * phone-width half of FIX-U1 is `test/ui/ux-overlay-firefox.mjs`. A pane row is named "tab · pane"
 * where the tab says something (Herdr's rule), so the row's own label is matched by its end.
 */
const menu = async (page, rowLabel) => {
  // A menu that is closing keeps its rows laid out for a few more frames: none may remain when the
  // next one opens, or `item` can pick a row of the old one.
  await page.until(() => ![...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')].some((node) => node.getClientRects().length > 0), "the previous menu closed", 4000);
  return page.eval((label) => {
    const trees = [...document.querySelectorAll('[data-testid="s5-tree"]')];
    const tree = trees.find((node) => node.getClientRects().length > 0) ?? trees[0];
    const rows = [...(tree?.querySelectorAll('[role="treeitem"]') ?? [])].filter((item) => (item.querySelector(".ui-tvc__label")?.textContent ?? "").trim().endsWith(label));
    const row = rows.sort((a, b) => Number(b.getAttribute("aria-level") ?? 1) - Number(a.getAttribute("aria-level") ?? 1))[0];
    if (!row) throw new Error(`No tree row ${label}`);
    row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    return true;
  }, rowLabel);
};

/**
 * A visible, enabled menu row whose first line is `label` (an item may carry a quiet second line).
 * A pick that wrote keeps the Explorer's actions `aria-disabled` until the snapshot the write
 * triggered is back (about 45 ms with the fixture below): a menu opened inside that window lists its
 * rows disabled, and a click on one is dropped without a word. So the row is waited for to be enabled
 * before it is picked, and a pick that closes its menu is waited for to have closed it. An item with
 * a submenu (`aria-haspopup`) only opens that submenu and the menu stays.
 */
const item = async (page, label) => {
  const picked = await page.until((text) => {
    const el = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')]
      .find((node) => node.getClientRects().length > 0 && (node.innerText ?? "").split("\n")[0].trim() === text);
    if (!el || el.getAttribute("aria-disabled") === "true") return false;
    el.click();
    return el.getAttribute("aria-haspopup") === "menu" ? "submenu" : "picked";
  }, `a visible, enabled menu item ${label}`, 8000, label);
  if (picked === "submenu") return;
  await page.until(() => ![...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')].some((node) => node.getClientRects().length > 0), `the menu closed after ${label}`, 4000);
};
/** The Explorer's one header menu (filter, tree switches, expand/collapse, refresh). */
const options = async (page) => {
  await page.click('button[aria-label="Explorer options"]');
  await page.until(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')].some((node) => node.getClientRects().length > 0), "the Explorer options menu", 4000);
};
/** A dialog's own button, which is not part of a menu. */
const dialogButton = (page, label) => page.textClick(label, 'dialog button, [role="dialog"] button, [role="alertdialog"] button');

let browser;
try {
  browser = await firefox();
  const fixture = herdrFixture("act");
  // `?w=tab-a` names this window, so its remembered pane has a stable key (C22).
  const { bridge, page } = await open(browser, fixture, "act", "?w=tab-a");
  try {
    // D14: the status line names where the selected pane is, its branch and the host's reach.
    // FIX-U1: the bar starts folded on a `compact` frame — the corner button's one press opens it,
    // and the rest of this slice reads the same line it always did.
    await page.until((sel) => !!document.querySelector(sel), "status bar",
      6000, '[data-testid="s5-statusbar"], [data-testid="s5-statusbar-min"]');
    if (!(await page.eval(() => !!document.querySelector('[data-testid="s5-statusbar"]')))) {
      await page.click('[data-testid="s5-statusbar-min"] button');
    }
    await page.until(() => !!document.querySelector('[data-testid="s5-statusbar"]'), "status bar shown");
    await desktop(page);
    // Right-click the other tab without selecting it. Escape must return to that tab.
    await page.until(() => !document.querySelector('[data-testid="s5-tabstrip"] .hv-s5-tabstrip-plus')?.disabled && document.querySelectorAll('[data-testid="s5-tabstrip"] [role="tab"]').length === 2, 'tab actions are available');
    await page.eval(() => {
      const tab = document.querySelectorAll('[data-testid="s5-tabstrip"] [role="tab"]')[1];
      tab.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    await page.until(() => document.activeElement.matches('[role="menuitem"]'), 'tab context menu focuses its first item');
    assert.equal(await page.eval(() => document.querySelector('[data-testid="s5-tabstrip"] [aria-selected="true"]').textContent.includes('First pane')), true);
    await page.key('\uE00C');
    await page.until(() => document.activeElement.matches('[role="tab"][aria-selected="false"]'), 'Esc restores the context tab');

    // D13 is opt-in: no `worktree.list` read (and no branch) until the operator asks for it.
    assert.equal(fixture.tui.rpcCalls.some(({ method }) => method === "worktree.list"), false, "no worktree read until asked");
    assert.doesNotMatch(await page.eval(() => document.querySelector('[data-testid="s5-statusbar"]').innerText), /hv\/S5/);
    await options(page);
    await item(page, "Branch lines");
    await until(() => fixture.tui.rpcCalls.some(({ method }) => method === "worktree.list"), 8000);
    await page.until(() => /hv\/S5/.test(document.querySelector('[data-testid="s5-statusbar"]')?.innerText ?? ""), "the branch from worktree.list");
    const bar = await page.eval(() => document.querySelector('[data-testid="s5-statusbar"]').innerText.replace(/\s+/g, " "));
    assert.match(bar, /Interactive/, bar);
    assert.match(bar, /Alpha workspace/, bar);
    assert.match(bar, /Herdr session › Alpha workspace › hv\/S5/, bar);

    // C08/C09: a workspace's row offers rename and a close that asks, naming the agent inside it.
    await menu(page, "Alpha workspace");
    await item(page, "Rename…");
    await page.until(() => !!document.querySelector('input[value="Alpha workspace"], input[aria-label*="label" i]'), "rename field");
    await page.eval(() => {
      const input = document.querySelector('dialog input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Alpha renamed");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await dialogButton(page, "Save");
    await until(() => fixture.writes.some((write) => write.method === "workspace.rename" && write.params.label === "Alpha renamed"), 8000);
    // The renamed row appears once the snapshot the write triggered comes back.
    await page.until(() => [...document.querySelectorAll('[role="treeitem"]')].some((row) => row.querySelector(".ui-tvc__label")?.textContent === "Alpha renamed"), "the tree shows the new workspace label");
    assert.deepEqual(fixture.writes.find((write) => write.method === "workspace.rename").params, { workspace_id: "w1", label: "Alpha renamed" });

    await menu(page, "Alpha renamed");
    await item(page, "Close space…");
    const question = await page.eval(() => [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog')]
      .filter((node) => node.getClientRects().length > 0)
      .map((node) => node.innerText.replace(/\s+/g, " "))
      .join(" | "));
    assert.match(question, /Close space/i, question);
    assert.match(question, /agent is running|agents are running/, "the close question names the running agent");
    assert.match(question, /2 tabs and 3 panes/, question);
    await dialogButton(page, "Cancel");
    assert.equal(fixture.writes.some((write) => write.method === "workspace.close"), false, "cancel writes nothing");

    // C07: a divider handle writes `layout.set_split_ratio` for the split it was reconstructed from.
    await page.until(() => !!document.querySelector('[data-testid="s5-divider-root"]'), "split divider");
    await page.eval(() => {
      const divider = document.querySelector('[data-testid="s5-divider-root"]');
      divider.focus();
      divider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
    });
    await until(() => fixture.writes.some((write) => write.method === "layout.set_split_ratio"), 8000);
    const ratio = fixture.writes.find((write) => write.method === "layout.set_split_ratio").params;
    assert.deepEqual(ratio.path, [], "the root split is []");
    assert.equal(Math.round(ratio.ratio * 100) / 100, 0.55, "60% minus the 5% step");

    // The divider is an overlay a hand can find: a 14 px strip over the boundary with a grip at rest;
    // a pointer drag moves the actual pane and separator, and writes only on release.
    const grab = await page.eval(() => {
      const el = document.querySelector('[data-testid="s5-divider-root"]');
      const grip = getComputedStyle(el, "::after");
      return { strip: el.getBoundingClientRect().width, touch: getComputedStyle(el).touchAction, grip: [grip.width, grip.height], gripColor: grip.backgroundColor };
    });
    assert.ok(grab.strip >= 14, `the grab strip is at least 14 px: ${JSON.stringify(grab)}`);
    assert.equal(grab.touch, "none", "a touch drag never turns into a scroll");
    assert.deepEqual(grab.grip, ["4px", "36px"], `the grip is drawn at rest: ${JSON.stringify(grab)}`);
    await page.until(() => !document.querySelector('[data-testid="s5-divider-root"]').hasAttribute('aria-disabled'), "keyboard resize settled");
    const writesBeforeDrag = fixture.writes.length;
    const drag = await page.eval(async () => {
      const area = document.querySelector('[data-testid="s5-dividers"]').getBoundingClientRect();
      const el = document.querySelector('[data-testid="s5-divider-root"]');
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const ev = (type, target, cx, cy, buttons) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons, clientX: cx, clientY: cy }));
      ev("pointerdown", el, x, y, 1);
      ev("pointermove", window, x + area.width * 0.1, y, 1);
      await new Promise((resolve) => setTimeout(resolve, 60));
      const pane = document.querySelector('[data-testid="s5-tab-pane"][data-pane="p1"]').getBoundingClientRect();
      const mid = { edgeDelta: Math.round(pane.right - x), expected: Math.round(area.width * 0.1), hint: document.querySelector(".hv-s5-divider-hint")?.textContent ?? null };
      ev("pointerup", window, x + area.width * 0.1, y, 0);
      return mid;
    });
    assert.equal(drag.hint, "70%");
    assert.equal(drag.edgeDelta, drag.expected, "the pane edge follows the held pointer");
    await until(() => fixture.writes.length > writesBeforeDrag, 8000);
    const dragged = fixture.writes.slice(writesBeforeDrag).find((write) => write.method === "layout.set_split_ratio");
    assert.equal(Math.round(dragged.params.ratio * 100) / 100, 0.7, "the drag wrote the ratio under the pointer");
    assert.deepEqual(dragged.params.path, []);
    await page.until(() => !document.querySelector('.hv-s5-divider-hint'), "drag settled");

    // The tab is drawn whole: both panes at Herdr's rectangles (60/40), uniform bare mirrors; one
    // reading toolbar sits in a band above them and is the focused pane's (the header names it too);
    // a pointer on the other pane moves the focus, the band and the header to it.
    await page.until(() => document.querySelectorAll('[data-testid="s5-tab-pane"] .xterm').length === 2, "the tab's two panes are drawn", 8000);
    const boxes = await page.eval(() => Object.fromEntries([...document.querySelectorAll('[data-testid="s5-tab-pane"]')].map((el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return [el.dataset.pane, { left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height) }];
    })));
    assert.ok(boxes.p1.width > boxes.p4.width * 1.3, JSON.stringify(boxes));
    assert.ok(Math.abs(boxes.p1.top - boxes.p4.top) <= 1 && Math.abs(boxes.p1.height - boxes.p4.height) <= 1, JSON.stringify(boxes));
    assert.ok(Math.abs(boxes.p1.left + boxes.p1.width - boxes.p4.left) <= 1, `panes touch: ${JSON.stringify(boxes)}`);
    assert.equal(await page.eval(() => document.querySelector('[data-testid="s5-tab-pane"][data-pane="p1"]').dataset.focused), "true", "the selected pane is the focused one");
    assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="s5-tab-toolbar"] [aria-label="Pane view"]').length), 1, "one reading toolbar, in the band above the panes");
    assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="s5-tab-pane"] [aria-label="Pane view"]').length), 0, "no pane carries a toolbar of its own");
    const band = await page.eval(() => { const r = document.querySelector('[data-testid="s5-tab-toolbar"]').getBoundingClientRect(); return { bottom: Math.round(r.bottom), height: Math.round(r.height) }; });
    assert.ok(Math.abs(band.height - 40) <= 1 && Math.abs(band.bottom - boxes.p1.top) <= 1, `the band is one row right above the panes: ${JSON.stringify({ band, boxes })}`);
    assert.equal(await page.eval(() => document.querySelector('[data-testid="s5-tab-toolbar"] code')?.textContent), "60×40", "the band shows the focused pane's grid");
    const dividerBox = await page.eval(() => { const r = document.querySelector('[data-testid="s5-divider-root"]').getBoundingClientRect(); return { left: Math.round(r.left), width: Math.round(r.width) }; });
    assert.ok(Math.abs(dividerBox.left + dividerBox.width / 2 - boxes.p4.left) <= 1, `the divider sits on the panes' boundary: ${JSON.stringify({ dividerBox, boxes })}`);
    // Moving the focus inside the tab is not a reload: the frame, the band's toolbar and both mirrors
    // stay the same nodes (only their text and props change), and the focused pane wears the accent frame.
    await page.eval(() => {
      window.__hvNodes = {
        find: document.querySelector('[data-testid="s5-tab-toolbar"] [data-testid="pane-find"]'),
        p1: document.querySelector('[data-testid="s5-tab-pane"][data-pane="p1"] .xterm'),
        p4: document.querySelector('[data-testid="s5-tab-pane"][data-pane="p4"] .xterm'),
      };
    });
    await page.eval(() => document.querySelector('[data-testid="s5-tab-pane"][data-pane="p4"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1 })));
    await page.until(() => document.querySelector('[data-testid="s5-tab-pane"][data-pane="p4"]')?.dataset.focused === "true", "the pane under the pointer is focused");
    // Firefox DOM after focus: header button aria-label is "Details: p4"; the breadcrumb is gone.
    await page.until(() => !!document.querySelector('.hv-pane-header button[aria-label="Details: p4"]'), "the header names the focused pane");
    assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="s5-tab-toolbar"] [aria-label="Pane view"]').length), 1, "still one toolbar after the focus moved");
    await page.until(() => document.querySelector('[data-testid="s5-tab-toolbar"] code')?.textContent === "40×40", "the band now shows the other pane's grid");
    assert.deepEqual(await page.eval(() => ({
      find: document.querySelector('[data-testid="s5-tab-toolbar"] [data-testid="pane-find"]') === window.__hvNodes.find,
      p1: document.querySelector('[data-testid="s5-tab-pane"][data-pane="p1"] .xterm') === window.__hvNodes.p1,
      p4: document.querySelector('[data-testid="s5-tab-pane"][data-pane="p4"] .xterm') === window.__hvNodes.p4,
    })), { find: true, p1: true, p4: true }, "the band's toolbar and both mirrors were not remounted");
    assert.deepEqual(await page.eval(() => Object.fromEntries(["p1", "p4"].map((id) => {
      const pane = document.querySelector(`[data-testid="s5-tab-pane"][data-pane="${id}"]`);
      return [id, { focus: pane.dataset.focused === "true", frame: getComputedStyle(pane).boxShadow !== "none" }];
    }))), { p1: { focus: false, frame: false }, p4: { focus: true, frame: true } }, "only the focused pane wears the accent frame");
    await page.eval(() => document.querySelector('[data-testid="s5-tab-pane"][data-pane="p1"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1 })));
    await page.until(() => document.querySelector('[data-testid="s5-tab-pane"][data-pane="p1"]')?.dataset.focused === "true", "back on the first pane");
    // A phone keeps one pane per screen.
    await page.viewport({ width: 390, height: 740 });
    await page.until(() => document.querySelectorAll('[data-testid="s5-tab-pane"]').length === 0, "no tab layout on a phone", 6000);
    assert.equal(await page.eval(() => document.querySelectorAll('section[aria-label="Terminal"] .xterm').length), 1, "one pane on a phone");
    const phoneTabs = await page.eval(() => {
      const strip = document.querySelector('[data-testid="s5-tabstrip"]');
      return { height: strip.getBoundingClientRect().height, count: strip.querySelectorAll('[role="tab"]').length,
        selected: strip.querySelectorAll('[role="tab"][aria-selected="true"]').length,
        nesting: strip.querySelectorAll('[role="tab"] button').length };
    });
    // Firefox phone DOM: strip is hidden (0 px); the visible switcher names the selected pane.
    assert.deepEqual(phoneTabs, { height: 0, count: 2, selected: 1, nesting: 0 });
    assert.equal(await page.eval(() => !!document.querySelector('button[aria-label="Switch pane: First pane"]')?.getClientRects().length), true);
    await desktop(page);
    await page.until(() => document.querySelectorAll('[data-testid="s5-tab-pane"] .xterm').length === 2, "the tab layout is back on the desk", 8000);

    // C12/C21: the tab strip shows Herdr's own tab order; ◁ ▷ live in the tab menu (S1b), which
    // moves a tab with `tab.move`.
    await page.until(() => !!document.querySelector('[data-testid="s5-tabstrip"]'), "tab strip");
    assert.match(await page.eval(() => document.querySelector('[data-testid="s5-tabstrip"]').innerText.replace(/\s+/g, " ")), /1 First pane[\s\S]*2 Second pane/);
    await page.click('[data-testid="s5-tabstrip"] button[aria-label="Tab actions"]');
    await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((node) => node.getClientRects().length > 0 && node.innerText.trim() === "Move…"), "the tab menu");
    await item(page, "Move…");
    await item(page, "Move right");
    await until(() => fixture.writes.some((write) => write.method === "tab.move"), 8000);
    assert.deepEqual(fixture.writes.find((write) => write.method === "tab.move").params, { tab_id: "t1", insert_index: 1 });
    await page.until(() => ![...document.querySelectorAll('[role="menuitem"]')].some((node) => node.getClientRects().length > 0), "the tab menu closed after the pick");

    // C15/D02: mute, lock and pin are this device's marks, so they never reach a backend.
    const writesBefore = fixture.writes.length;
    await menu(page, "First pane");
    await item(page, "Mute this pane here");
    await menu(page, "First pane");
    await item(page, "Pin on this device");
    assert.equal(fixture.writes.length, writesBefore, "a device mark is not a backend write");
    await page.until(() => !!document.querySelector('[data-testid="s5-pinned"]'), "pinned badge");
    assert.equal(await page.eval(() => !!document.querySelector('[data-testid="s5-muted"]')), true);

    // C11: the workspace order is the device's own preference, applied to the tree.
    await menu(page, "Beta workspace");
    await item(page, "Move space up");
    const order = await page.eval(() => [...document.querySelectorAll('[role="treeitem"]')]
      .filter((row) => /^ws:/.test(row.dataset.id ?? ""))
      .map((row) => row.dataset.id));
    assert.deepEqual(order.slice(0, 2), ["ws:w2", "ws:w1"], JSON.stringify(order));
    assert.deepEqual(await page.eval(() => JSON.parse(localStorage.getItem("herdview.pref.s5.workspaceOrder"))), ["ws:w2", "ws:w1"]);

    // D15: "follow its focus" opens the pane Herdr moved to, once the inventory says so.
    await options(page);
    await item(page, "Follow the Herdr TUI focus");
    fixture.focusMoves("p2");
    await page.until(() => document.querySelector("main")?.innerText.includes("Second pane"), "followed focus");
    await page.until(() => /Second pane/.test(document.querySelector('[data-testid="s5-statusbar"]')?.innerText ?? ""), "the status line names the followed pane");

    // C13/C14: swapping and zooming a pane are Herdr writes, offered only where a sibling exists.
    await menu(page, "First pane");
    await item(page, "Swap with Sibling pane");
    await until(() => fixture.writes.some((write) => write.method === "pane.swap"), 8000);
    assert.deepEqual(fixture.writes.find((write) => write.method === "pane.swap").params, { source_pane_id: "p1", target_pane_id: "p4" });
    // A write invalidates the inventory; the next Herdr call waits for it to be current again.
    await page.until(() => [...document.querySelectorAll('[data-testid="s5-statusbar"] [title]')]
      .some((node) => /tui current/.test(node.getAttribute("title") ?? "")), "the tui inventory is current again");
    await page.until(() => !document.querySelector('[data-testid="s5-statusbar"]')?.innerText.includes("stale"), "not stale");
    await menu(page, "First pane");
    await item(page, "Zoom this pane");
    await until(() => fixture.writes.some((write) => write.method === "pane.zoom"), 8000);
    assert.deepEqual(fixture.writes.find((write) => write.method === "pane.zoom").params, { pane_id: "p1", mode: "on" });

    // C22: a named window remembers its pane and reopens it after a reload.
    assert.equal(await page.eval(() => localStorage.getItem("herdview.pref.s5.lastPane.tab-a")), JSON.stringify("tui:p2"));
    await page.navigate(`http://127.0.0.1:${bridge.server.address().port}/?w=tab-a`);
    await page.until(() => document.querySelector("main")?.innerText.includes("Second pane"), "the window reopened its pane");
  } finally {
    await page.close();
    bridge.close();
  }

  // Explorer E1: target the row's Space, not the backend's focused Space.
  const creationFixture = herdrFixture("act");
  const creation = await open(browser, creationFixture, "act");
  const fillCreation = (page, name, cwd) => page.eval((name, cwd) => {
    const fields = [...document.querySelectorAll('dialog[open]')].at(-1).querySelectorAll('input[type="text"]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    for (const [i, value] of [name, cwd].entries()) {
      set.call(fields[i], value);
      fields[i].dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, name, cwd);
  try {
    const p = creation.page;
    await desktop(p);
    await p.textClick("New space", '.hv-explorer-surface button');
    await p.until(() => document.querySelector('dialog[open]')?.innerText.includes('The new space starts'), "New space opened");
    await fillCreation(p, "Explore labs", "/work/labs");
    assert.equal(creationFixture.writes.length, 0, "typing creates nothing");
    await dialogButton(p, "Create Space");
    // Firefox tree DOM: pane name is .ui-tvc__label; tab is the separate .hv-x-sub.
    await p.until(() => { const row = document.querySelector('[data-id="ws:created-space-1"] [data-id="tui:created-pane-1"]'); return row?.querySelector('.ui-tvc__label')?.textContent === 'Shell pane 1' && row.querySelector('.hv-x-sub')?.textContent === 'Shell tab'; }, "new Space with its named tab and pane under it");
    assert.deepEqual(creationFixture.writes, [{ method: "workspace.create", params: { label: "Explore labs", cwd: "/work/labs" } }]);

    await p.until(() => [...document.querySelectorAll('.hv-explorer-surface button')].some(b => b.getAttribute('aria-label') === 'New space' && !b.disabled), "inventory current after create");
    await menu(p, "Beta workspace");
    await item(p, "New tab in this space…");
    await p.until(() => document.querySelector('dialog[open][data-testid="hv-new-dialog"]')?.innerText.includes("New…")
      && document.querySelector('dialog[open][data-testid="hv-new-dialog"]')?.innerText.includes("Beta workspace"), "the one New… dialog names the parent Space");
    assert.equal(await p.eval(() => document.querySelectorAll('dialog[open] select').length), 0, "no fallback parent selector in contextual creation");
    await fillCreation(p, "Useful logs", "/work/beta");
    await dialogButton(p, "Create Tab");
    await p.until(() => !!document.querySelector('[data-id="ws:w2"] [data-id="tui:created-pane-2"]'), "new tab in the chosen Space");
    assert.deepEqual(await p.eval(() => { const row = document.querySelector('[data-id="tui:created-pane-2"]'); return [row.querySelector('.hv-x-sub')?.textContent, row.querySelector('.ui-tvc__label')?.textContent]; }), ['Useful logs', 'Shell pane 2']);
    assert.deepEqual(creationFixture.writes.at(-1), { method: "tab.create", params: { workspace_id: "w2", label: "Useful logs", cwd: "/work/beta" } });

    await p.viewport({ width: 390, height: 740 });
    await p.until(() => document.querySelector('.hv-workbench-shell')?.hasAttribute('data-compact'), "compact layout");
    await p.click('button[aria-label="Herdview menu"]');
    await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some(item => item.innerText.includes('Open workspace explorer')), "Explorer in the mobile menu");
    await item(p, "Open workspace explorer…");
    await p.until(() => !!document.querySelector('dialog[open] .hv-explorer-create-touch')?.getBoundingClientRect().height, "mobile Explorer opened");
    assert.ok(await p.eval(() => document.querySelector('dialog[open] .hv-explorer-create-touch').getBoundingClientRect().height >= 44), "mobile create target is at least 44 px tall");
    await p.textClick("New space", 'dialog[open] .hv-explorer-surface button');
    await p.until(() => [...document.querySelectorAll('dialog[open]')].at(-1)?.innerText.includes('The new space starts'), "Space creation works inside the mobile Explorer");
    await dialogButton(p, "Cancel");
    await p.until(() => document.querySelectorAll('dialog[open]').length === 1, "only the creation dialog closes");
    assert.equal(creationFixture.writes.length, 2, "Cancel sends nothing");
    await p.textClick("New space", 'dialog[open] .hv-explorer-surface button');
    await p.until(() => document.activeElement?.closest('dialog[open][data-testid="hv-new-dialog"]') && document.activeElement.matches('input[type="text"]') === true, "mobile creation focuses the name field");
    await fillCreation(p, "Phone space", "");
    await dialogButton(p, "Create Space");
    // Phone DOM puts the current pane name on the switcher, outside main.
    await p.until(() => !!document.querySelector('button[aria-label="Switch pane: Shell pane 3"]') && document.querySelectorAll('dialog[open]').length === 0, "created pane opens and Explorer closes on mobile");
    assert.deepEqual(creationFixture.writes.at(-1), { method: "workspace.create", params: { label: "Phone space" } });
  } finally {
    await creation.page.close();
    creation.bridge.close();
  }

  // S9: the Explorer sidebar hidden on a wide frame leaves the phone's picker in the header — the same
  // button, the same pane list — and bringing the sidebar back retires it. Nothing is written.
  {
    const hiddenFixture = herdrFixture("act");
    const { bridge, page } = await open(browser, hiddenFixture, "act", "?w=tab-s9");
    try {
      await page.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((tree) => tree.getClientRects().length > 0), "the inline Explorer", 8000);
      assert.equal(await page.eval(() => !!document.querySelector("button.hv-pane-picker")), false, "no picker while the sidebar shows");
      await page.click('button[aria-label="Herdview menu"]');
      await item(page, "Hide Explorer sidebar");
      await page.until(() => document.querySelector('.hv-workbench-shell [data-explorer-hidden]') !== null, "the sidebar is hidden");
      await page.until(() => {
        const picker = document.querySelector("button.hv-pane-picker");
        return picker && picker.getClientRects().length > 0 && (picker.innerText ?? "").includes("First pane");
      }, "the picker names the selected pane", 8000);
      const face = await page.eval(() => {
        const picker = document.querySelector("button.hv-pane-picker");
        const r = picker.getBoundingClientRect();
        const tray = document.querySelector('.ui-segc__track[aria-label="Primary view"]')?.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), trayLeft: tray ? Math.round(tray.left) : null, label: picker.getAttribute("aria-label"), haspopup: picker.getAttribute("aria-haspopup"), sub: picker.querySelector('[data-testid="hv-pane-picker-host"]')?.textContent ?? null };
      });
      assert.equal(face.label, "Switch pane: First pane");
      assert.equal(face.haspopup, "dialog", "the same popup the phone's picker promises");
      assert.match(face.sub ?? "", /Alpha workspace/, `the second line names the space: ${JSON.stringify(face.sub)}`);
      assert.ok(face.h >= 24, `the picker is ${face.w}×${face.h} on a wide frame`);
      assert.ok(Math.abs(face.w - 288) <= 2, `the picker keeps one select-sized width (288 px), got ${face.w}`);
      assert.ok(face.trayLeft !== null && face.trayLeft >= face.right, `the view tray follows the picker, never under it: picker right ${face.right}, tray left ${face.trayLeft}`);
      // The same press as on a phone: the pane list opens, and Escape closes it.
      await page.click("button.hv-pane-picker");
      await page.until(() => [...document.querySelectorAll('[data-testid="command-palette"] input')].some((node) => node.getClientRects().length > 0 && node.placeholder === "Find a pane or space"), "the pane list opened, not the command list", 8000);
      await page.key("\uE00C");
      await page.until(() => ![...document.querySelectorAll('[data-testid="command-palette"] input')].some((node) => node.getClientRects().length > 0), "the pane list closed");
      // The menu now offers the way back, and taking it retires the picker.
      await page.click('button[aria-label="Herdview menu"]');
      await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((node) => node.getClientRects().length > 0 && (node.innerText ?? "").trim() === "Show Explorer sidebar"), "the menu offers to show the sidebar");
      await item(page, "Show Explorer sidebar");
      await page.until(() => document.querySelector('.hv-workbench-shell [data-explorer-hidden]') === null && [...document.querySelectorAll('[data-testid="s5-tree"]')].some((tree) => tree.getClientRects().length > 0), "the sidebar is back");
      assert.equal(await page.eval(() => !!document.querySelector("button.hv-pane-picker")), false, "no picker once the sidebar shows again");
      assert.equal(hiddenFixture.writes.length, 0, "hiding a sidebar writes nothing");
    } finally {
      await page.close();
      bridge.close();
    }
  }

  // Read scope: every S5 operation is refused, and nothing reaches the backend.
  const readFixture = herdrFixture("read");
  const read = await open(browser, readFixture, "read");
  try {
    await desktop(read.page);
    await read.page.eval(() => [...document.querySelectorAll('[role="treeitem"]')].some((row) => row.getClientRects().length > 0));
    const writesBefore = readFixture.writes.length;
    assert.equal(await read.page.eval(() => [...document.querySelectorAll('.hv-explorer-surface button')].find((b) => b.getAttribute('aria-label') === 'New space')?.disabled), true, "read scope cannot create spaces");
    await menu(read.page, "Alpha workspace");
    const offered = await read.page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.innerText.trim()));
    assert.equal(offered.some((label) => /^(Rename…|Close space…|New tab)/.test(label)), false, JSON.stringify(offered));
    assert.equal(offered.includes("Pin on this device"), true, "a device mark needs no act");
    assert.equal(offered.includes("Move space up"), true, "the device's own order needs no act");
    // Reordering on this device still writes nothing to the session.
    await read.page.eval(() => {
      const row = [...document.querySelectorAll('[role="treeitem"]')].find((item) => item.querySelector(".ui-tvc__label")?.textContent === "Beta workspace");
      row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    });
    await item(read.page, "Move space up");
    assert.ok(await read.page.eval(() => JSON.parse(localStorage.getItem("herdview.pref.s5.workspaceOrder")).length > 0), "the order is a local preference");
    const zoomOffered = await read.page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].some((item) => /Zoom this pane/.test(item.innerText)));
    assert.equal(zoomOffered, false);
    assert.equal(readFixture.writes.length, writesBefore, "read scope sends no write");
    assert.equal(readFixture.tui.rpcCalls.filter(({ method }) => /^(workspace|tab|pane|layout)\./.test(method) && !/\.(list|get|read|layout)$/.test(method)).length, 0);
  } finally {
    await read.page.close();
    read.bridge.close();
  }

  console.log(`Firefox ${browser.ver}: S5 rename/close-with-agent/question, device order+pin+mute, follow focus, last pane, status bar; read scope writes nothing`);
} finally {
  await browser?.close();
}
