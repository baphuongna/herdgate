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
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, callScope) => {
    if (/^(workspace|tab|pane|layout|worktree)\.(rename|move|close|swap|zoom|set_split_ratio|create|open)$/.test(method)) {
      writes.push({ method, params });
      // Herdr's own answer to a rename: the next snapshot carries the new label.
      if (method === "workspace.rename") snapshot = { ...snapshot, workspaces: snapshot.workspaces.map((ws) => (ws.workspace_id === params.workspace_id ? { ...ws, label: params.label } : ws)) };
      if (method === "tab.rename") snapshot = { ...snapshot, tabs: snapshot.tabs.map((tab) => (tab.tab_id === params.tab_id ? { ...tab, label: params.label } : tab)) };
      if (method === "pane.rename") snapshot = { ...snapshot, panes: snapshot.panes.map((pane) => (pane.pane_id === params.pane_id ? { ...pane, label: params.label } : pane)) };
    }
    if (method === "session.snapshot") tui.rpcResult = { snapshot };
    else if (method === "worktree.list") tui.rpcResult = { worktrees: [
      { path: "/work/alpha", label: "alpha", branch: "hv/S5", repo_key: "/work/alpha", repo_name: "alpha", is_linked_worktree: false, open_workspace_id: "w1" },
      { path: "/work/beta", label: "beta", branch: "main", repo_key: "/work/beta", repo_name: "beta", is_linked_worktree: true, open_workspace_id: "w2" },
    ] };
    else if (method === "pane.read") tui.rpcResult = { text: `Peek of ${params.pane_id}\r\n$ ` };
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
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/${search}`, { width: 1280, height: 860 });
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
  await page.viewport({ width: 1280, height: 860 });
  await page.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((tree) => tree.getClientRects().length > 0), "the inline Explorer", 6000);
};

/** The row whose own label is `label`: the deepest match, since a parent row contains its children's text. */
/**
 * A row's context menu. A `compact` frame keeps the Explorer behind the picker's modal dialog (the
 * header is inert there), so this suite works on the desktop frame the row menus belong to; the
 * phone-width half of FIX-U1 is `test/ui/ux-overlay-firefox.mjs`.
 */
const menu = (page, rowLabel) => page.eval((label) => {
  const trees = [...document.querySelectorAll('[data-testid="s5-tree"]')];
  const tree = trees.find((node) => node.getClientRects().length > 0) ?? trees[0];
  const rows = [...(tree?.querySelectorAll('[role="treeitem"]') ?? [])].filter((item) => item.innerText.startsWith(label));
  const row = rows.sort((a, b) => Number(b.getAttribute("aria-level") ?? 1) - Number(a.getAttribute("aria-level") ?? 1))[0];
  if (!row) throw new Error(`No tree row ${label}`);
  row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
  return true;
}, rowLabel);

const item = (page, label) => page.textClick(label, '[role="menuitem"], [role="menuitemradio"]');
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
    // D13 is opt-in: no `worktree.list` read (and no branch) until the operator asks for it.
    assert.equal(fixture.tui.rpcCalls.some(({ method }) => method === "worktree.list"), false, "no worktree read until asked");
    assert.doesNotMatch(await page.eval(() => document.querySelector('[data-testid="s5-statusbar"]').innerText), /hv\/S5/);
    await page.click('button[aria-label="Show branch lines"]');
    await until(() => fixture.tui.rpcCalls.some(({ method }) => method === "worktree.list"), 8000);
    await page.until(() => /hv\/S5/.test(document.querySelector('[data-testid="s5-statusbar"]')?.innerText ?? ""), "the branch from worktree.list");
    const bar = await page.eval(() => document.querySelector('[data-testid="s5-statusbar"]').innerText.replace(/\s+/g, " "));
    assert.match(bar, /interactive/, bar);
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
    await page.until(() => [...document.querySelectorAll('[role="treeitem"]')].some((row) => row.innerText.startsWith("Alpha renamed")), "the tree shows the new workspace label");
    assert.deepEqual(fixture.writes.find((write) => write.method === "workspace.rename").params, { workspace_id: "w1", label: "Alpha renamed" });

    await menu(page, "Alpha renamed");
    await item(page, "Close workspace…");
    const question = await page.eval(() => [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog')]
      .filter((node) => node.getClientRects().length > 0)
      .map((node) => node.innerText.replace(/\s+/g, " "))
      .join(" | "));
    assert.match(question, /Close workspace/i, question);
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

    // C12/C21: the tab strip shows Herdr's own tab order and moves a tab with `tab.move`.
    await page.until(() => !!document.querySelector('[data-testid="s5-tabstrip"]'), "tab strip");
    assert.match(await page.eval(() => document.querySelector('[data-testid="s5-tabstrip"]').innerText), /Tab one[\s\S]*Tab two/);
    await page.textClick("Move tab Tab one right");
    await until(() => fixture.writes.some((write) => write.method === "tab.move"), 8000);
    assert.deepEqual(fixture.writes.find((write) => write.method === "tab.move").params, { tab_id: "t1", insert_index: 1 });

    // C15/D02: mute, lock and pin are this device's marks, so they never reach a backend.
    const writesBefore = fixture.writes.length;
    await menu(page, "First pane");
    await item(page, "Mute alerts on this device");
    await menu(page, "First pane");
    await item(page, "Pin on this device");
    assert.equal(fixture.writes.length, writesBefore, "a device mark is not a backend write");
    await page.until(() => !!document.querySelector('[data-testid="s5-pinned"]'), "pinned badge");
    assert.equal(await page.eval(() => !!document.querySelector('[data-testid="s5-muted"]')), true);

    // C11: the workspace order is the device's own preference, applied to the tree.
    await menu(page, "Beta workspace");
    await item(page, "Move workspace up");
    const order = await page.eval(() => [...document.querySelectorAll('[role="treeitem"]')]
      .filter((row) => /^ws:/.test(row.dataset.id ?? ""))
      .map((row) => row.dataset.id));
    assert.deepEqual(order.slice(0, 2), ["ws:w2", "ws:w1"], JSON.stringify(order));
    assert.deepEqual(await page.eval(() => JSON.parse(localStorage.getItem("herdview.pref.s5.workspaceOrder"))), ["ws:w2", "ws:w1"]);

    // D15: "follow its focus" opens the pane Herdr moved to, once the inventory says so.
    await page.click('button[aria-label="Follow the Herdr TUI focus"]');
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

  // Read scope: every S5 operation is refused, and nothing reaches the backend.
  const readFixture = herdrFixture("read");
  const read = await open(browser, readFixture, "read");
  try {
    await desktop(read.page);
    await read.page.eval(() => [...document.querySelectorAll('[role="treeitem"]')].some((row) => row.getClientRects().length > 0));
    const writesBefore = readFixture.writes.length;
    await menu(read.page, "Alpha workspace");
    const offered = await read.page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.innerText.trim()));
    assert.equal(offered.some((label) => /^(Rename…|Close workspace…|New tab)/.test(label)), false, JSON.stringify(offered));
    assert.equal(offered.includes("Pin on this device"), true, "a device mark needs no act");
    assert.equal(offered.includes("Move workspace up"), true, "the device's own order needs no act");
    // Reordering on this device still writes nothing to the session.
    await read.page.eval(() => {
      const row = [...document.querySelectorAll('[role="treeitem"]')].find((item) => item.innerText.startsWith("Beta workspace"));
      row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    });
    await item(read.page, "Move workspace up");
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
