// node test/ui/ux-chat-sheet-firefox.mjs /absolute/path/to/private-vite-build
//
// UX3 (spec §2.5), measured at 390×740 and 1440×900: the chat dock has two shapes, never a column.
//   (a) the collapsed desktop dock is one row ≤ 28 px; on the phone the trigger is a 32 px
//       header icon. Both are real buttons with aria-expanded and aria-controls for the sheet;
//   (b) at 390, the pane's terminal scroll region takes ≥ 0.45 × 740 while the dock is collapsed
//       (the column it used to be measured ~102 px of scroll on this frame);
//   (c) nothing inside the dock renders a `text-transform: uppercase` label (G67);
//   (d) every row in the open sheet is ≥ 32 px (≥ 40 px at 390): section heads, buttons, chips and
//       the folded notes' summaries (§3.4);
//   (e) Esc (the modal dialog's own `cancel`) closes the sheet and the focus lands back on the
//       collapsed row, which is the control that opened it;
//   (f) opening the sheet moves no pixel of the sidebar or the pane (it is a top-layer overlay, not
//       a row of the layout);
//   (g) the shape is a per-device pref — `ux.dock = "open"` is stored and restored across a reload.
// Plus the sheet's own anatomy: a native modal `<dialog>` (role=dialog, aria-modal), the phone panel
// is `min(78dvh, 34rem)` pinned to the bottom, the desktop panel is a ~720 px dialog, the grabber
// pulls down to dismiss, and ⌘J toggles without stealing the terminal's keys.
//
// Nothing here writes to a real session: the backend is a `test/helpers.ts` fake behind
// `adapter/core.ts`, the same shape every other Firefox check uses.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));

/** One pane with no agent status — the exact shape the ux-overlay measurement used, so the
 * before/after numbers compare like for like. */
const panes = [
  { workspace_id: "w", tab_id: "t", pane_id: "p1", label: "Sheet pane", focused: true },
];
const tui = new FakeBackend("tui");
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: {
    focused_pane_id: "p1",
    panes,
    workspaces: [{ workspace_id: "w", label: "Sheet fixture" }],
    tabs: [{ workspace_id: "w", tab_id: "t", label: "Tab one" }],
    layouts: [{
      workspace_id: "w", tab_id: "t", area: { x: 0, y: 0, width: 100, height: 40 },
      panes: [{ pane_id: "p1", focused: true, rect: { x: 0, y: 0, width: 100, height: 40 } }],
    }],
  } } : method === "pane.read" ? { text: `Sheet of ${params.pane_id}\r\n$ ` } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "act", loopback: true, token: null });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The pane's terminal scroll region — the space the old dock column ate (spec's "vùng cuộn"). */
const terminalBox = () => page.eval(() => {
  const mirror = document.querySelector(".hv-tui-terminal");
  const box = mirror?.closest(".overflow-auto") ?? document.querySelector(".xterm");
  if (!box) return null;
  const r = box.getBoundingClientRect();
  return { top: r.top, height: r.height, xterm: !!document.querySelector(".xterm") };
});

/** The boxes that must not move when the sheet opens: the pane, its scroller, the dock row, the tree. */
const layoutBoxes = () => page.eval(() => {
  const rect = (el) => el ? { top: el.getBoundingClientRect().top, left: el.getBoundingClientRect().left, width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height } : null;
  const mirror = document.querySelector(".hv-tui-terminal");
  return {
    pane: rect(document.querySelector("main section")),
    scroller: rect(mirror?.closest(".overflow-auto")),
    row: rect(document.querySelector(".hv-s7-collapsed")),
    tree: rect([...document.querySelectorAll('[data-testid="s5-tree"]')].find((el) => el.getClientRects().length > 0)),
  };
});

/** The sheet's rows as §3.4 counts them: section heads, buttons, chips, folded-note summaries. */
const sheetRows = () => page.eval(() => {
  const sheet = document.querySelector('[data-testid="s7-sheet"]');
  if (!sheet) return null;
  const rows = [...sheet.querySelectorAll(".hv-s7-sheet__section-head, button, .hv-s7-chip, .hv-s7-fold__summary")]
    .filter((el) => el.getClientRects().length > 0 && !el.matches("input"))
    .map((el) => ({ kind: el.className.split(" ")[0], height: el.getBoundingClientRect().height }));
  return { count: rows.length, shortest: rows.length ? Math.min(...rows.map((row) => row.height)) : null };
});

const openSheet = async () => {
  await page.click(".hv-s7-collapsed");
  await page.until(() => !!document.querySelector('[data-testid="s7-sheet"]'), "the sheet opens", 6000);
  // The entrance animation scales the panel for ~200 ms; let it land before measuring rows.
  await sleep(400);
};

const escSheet = async () => {
  await page.eval(() => document.querySelector('[data-testid="s7-sheet"]')?.dispatchEvent(new Event("cancel", { cancelable: true })));
  await page.until(() => !document.querySelector('[data-testid="s7-sheet"]'), "the sheet closes", 6000);
};

let browser;
let page;
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();
  const measurements = {};

  /* ---------- The phone: 390×740, the frame the column was measured on ---------- */

  // The storage reset happens on a same-origin page that runs no app code (no service worker yet),
  // so the app itself is navigated to **once**: a second, SW-served navigation right after the
  // worker's activation makes Firefox drop the chat chunk's request before any `fetch` event
  // (dispatch-level; FIX-SW1 instrumented it) — the harness must not manufacture that race.
  page = await browser.page(`${origin}/offline.html`, { width: 390, height: 740 });
  // A fresh device: no stored shape, so the row starts collapsed.
  await page.eval(() => localStorage.removeItem("herdview.pref.ux.dock"));
  await page.navigate(`${origin}/?w=ux3-phone`);
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Sheet of p1"), "the phone workbench drew the pane");
  await page.until(() => !!document.querySelector(".hv-s7-collapsed"), "the collapsed row is mounted");

  step("(a) the phone has a header icon button that owns the sheet");
  const rowInfo = await page.eval(() => {
    const dock = document.querySelector(".hv-s7-dock");
    const row = document.querySelector(".hv-s7-collapsed");
    return {
      dockHeight: dock.getBoundingClientRect().height,
      rowTag: row.tagName,
      rowHeight: row.getBoundingClientRect().height,
      expanded: row.getAttribute("aria-expanded"),
      controls: row.getAttribute("aria-controls"),
      haspopup: row.getAttribute("aria-haspopup"),
      keyshortcuts: row.getAttribute("aria-keyshortcuts"),
      text: row.innerText.replace(/\s+/g, " "),
      sheetAbsent: !document.querySelector('[data-testid="s7-sheet"]'),
      pref: localStorage.getItem("herdview.pref.ux.dock"),
    };
  });
  // Firefox 390px: the footer is empty (0px); its trigger is now a 32px header icon
  // (24px line-height, 0 padding), intentionally moved by phone-compact.css.
  assert.equal(rowInfo.dockHeight, 0, `(a) the phone dock occupies no footer height, got ${rowInfo.dockHeight}`);
  assert.equal(rowInfo.rowTag, "BUTTON", "the row is a <button>");
  assert.equal(rowInfo.rowHeight, 32, `the header trigger is 32 px, got ${rowInfo.rowHeight}`);
  assert.equal(rowInfo.expanded, "false", "aria-expanded is false while collapsed");
  assert.ok(rowInfo.controls, "aria-controls names the sheet");
  assert.equal(rowInfo.haspopup, "dialog", "aria-haspopup is dialog");
  assert.ok(/j/i.test(rowInfo.keyshortcuts ?? ""), "the row names its ⌘J shortcut");
  assert.equal(rowInfo.sheetAbsent, true, "no sheet is mounted while collapsed");
  assert.equal(rowInfo.pref, null, "the default shape is not written as a choice");
  assert.equal(rowInfo.text, "", "the phone header trigger is icon-only");
  assert.equal(await page.eval(() => document.querySelector('.hv-s7-collapsed').getAttribute('aria-label')), 'Open session', "the icon names its action");

  step("(b) the terminal keeps at least 45% of the phone while the dock is collapsed");
  const phoneTerminal = await terminalBox();
  assert.ok(phoneTerminal && phoneTerminal.xterm, "the pane's mirror is drawn");
  measurements.phone = { viewport: 390, terminal: Math.round(phoneTerminal.height * 10) / 10, dock: rowInfo.dockHeight };
  assert.ok(phoneTerminal.height >= 0.45 * 740,
    `(b) the scroll region is at least 0.45 × 740 = 333, got ${phoneTerminal.height} (the column left ~102 on the same fixture's own state)`);

  step("the sheet opens as a modal dialog from the bottom, with a grabber");
  const before = await layoutBoxes();
  await openSheet();
  const phoneSheet = await page.eval(() => {
    const el = document.querySelector('[data-testid="s7-sheet"]');
    const panel = el.querySelector(".hv-s7-sheet__panel");
    const r = panel.getBoundingClientRect();
    return {
      tag: el.tagName, open: el.open, role: el.getAttribute("role"), ariaModal: el.getAttribute("aria-modal"),
      position: getComputedStyle(el).position,
      labelled: el.getAttribute("aria-labelledby") === el.querySelector(".hv-s7-sheet__title").id,
      focusInside: el.contains(document.activeElement),
      grabber: !!el.querySelector(".hv-s7-sheet__grab"),
      close: !!el.querySelector(".hv-s7-sheet__close"),
      panel: { width: r.width, height: r.height, top: r.top, bottom: r.bottom },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      sections: el.querySelectorAll(".hv-s7-sheet__section").length,
      draftFields: document.querySelectorAll('textarea:is([aria-label="Prompt or command"], [aria-label^="Write to "])').length,
      expandedNow: document.querySelector(".hv-s7-collapsed").getAttribute("aria-expanded"),
    };
  });
  assert.equal(phoneSheet.tag, "DIALOG", "the sheet is a native dialog");
  assert.equal(phoneSheet.open, true, "…opened with showModal (open + top layer)");
  assert.equal(phoneSheet.role, "dialog", "role=dialog");
  assert.equal(phoneSheet.ariaModal, "true", "aria-modal");
  assert.equal(phoneSheet.position, "fixed", "the layer is fixed, not a row of the layout");
  assert.equal(phoneSheet.labelled, true, "the title names the dialog");
  assert.equal(phoneSheet.focusInside, true, "the focus is inside the sheet (the modal contains it)");
  assert.equal(phoneSheet.grabber, true, "the phone sheet has a grabber");
  assert.equal(phoneSheet.close, true, "…and its own close button");
  assert.equal(phoneSheet.sections, 6, "Outcome, Replies, Attach, Session, Roles, Peek (no dictation without Web Speech)");
  // Firefox: the prompt bar is collapsed by default, so opening the sheet adds no draft field.
  assert.equal(phoneSheet.draftFields, 0, "the sheet adds no draft field");
  assert.equal(phoneSheet.expandedNow, "true", "the row's aria-expanded follows the sheet");
  const expected = Math.min(0.78 * phoneSheet.viewport.height, 34 * 16);
  assert.ok(Math.abs(phoneSheet.panel.height - expected) <= 1,
    `the panel is min(78dvh, 34rem) = ${expected}, got ${phoneSheet.panel.height}`);
  assert.ok(Math.abs(phoneSheet.panel.bottom - phoneSheet.viewport.height) <= 1, "the panel is pinned to the bottom");
  assert.ok(Math.abs(phoneSheet.panel.width - phoneSheet.viewport.width) <= 1, "the panel spans the phone's width");

  step("(f) opening the sheet moves no pixel of the pane or the row");
  assert.deepEqual(await layoutBoxes(), before, "the pane, its scroller and the row keep their boxes");

  step("(c) (d) no uppercase labels, and every row is at least 40 px at 390");
  const upperPhone = await page.eval(() =>
    [...document.querySelectorAll(".hv-s7-dock *")].filter((el) => getComputedStyle(el).textTransform === "uppercase").length);
  assert.equal(upperPhone, 0, "no label inside the dock is uppercased (G67)");
  const rowsPhone = await sheetRows();
  assert.ok(rowsPhone.count >= 20, `the sheet has rows to measure, got ${rowsPhone.count}`);
  assert.ok(rowsPhone.shortest >= 40, `(d) every row is at least 40 px at 390, shortest ${rowsPhone.shortest}`);
  measurements.phone.sheetRows = rowsPhone.shortest;

  step("the grabber pulls the sheet down to dismiss, and a short pull snaps back");
  const drag = (id, from, to) => page.eval((grabId, y0, y1) => {
    const grab = document.querySelector(".hv-s7-sheet__grab");
    grab.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: grabId, pointerType: "touch", isPrimary: true, clientY: y0 }));
    grab.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: grabId, pointerType: "touch", clientY: y1 }));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: grabId, pointerType: "touch", clientY: y1 }));
    return true;
  }, id, from, to);
  await drag(11, 210, 250);
  await sleep(250);
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="s7-sheet"]')), true, "a 40 px pull is not a dismissal");
  await drag(12, 210, 360);
  await page.until(() => !document.querySelector('[data-testid="s7-sheet"]'), "a 150 px pull dismisses the sheet", 6000);
  assert.equal(await page.eval(() => document.activeElement === document.querySelector(".hv-s7-collapsed")), true,
    "the grabber's dismissal also returns the focus to the row");

  step("⌘J toggles the sheet, and Esc returns the focus to the row");
  await page.eval(() => {
    document.querySelector(".hv-s7-collapsed").focus();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true, bubbles: true, cancelable: true }));
  });
  await page.until(() => !!document.querySelector('[data-testid="s7-sheet"]'), "⌘J opens the sheet", 6000);
  // While the terminal holds the focus, ⌘J is not the page's to take: the press is the terminal's
  // own (dispatched on the focused helper textarea, like a real one), and what the dock would leave
  // behind is an un-prevented event.
  const stolen = await page.eval(() => {
    const term = document.querySelector(".xterm");
    const saved = document.activeElement;
    const field = term.querySelector(".xterm-helper-textarea") ?? term;
    field.focus();
    let consumed = false;
    window.addEventListener("keydown", (e) => { if (e.key === "j" && e.metaKey) consumed = e.defaultPrevented; }, { once: true });
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true, bubbles: true, cancelable: true }));
    term.blur();
    saved?.focus?.();
    return consumed;
  });
  assert.equal(stolen, false, "a ⌘J from inside .xterm is not consumed by the dock");
  await escSheet();
  const afterEsc = await page.eval(() => ({
    focusIsRow: document.activeElement === document.querySelector(".hv-s7-collapsed"),
    pref: JSON.parse(localStorage.getItem("herdview.pref.ux.dock") ?? "null"),
  }));
  assert.equal(afterEsc.focusIsRow, true, "(e) Esc closes the sheet and the focus lands on the collapsed row");
  assert.equal(afterEsc.pref, "collapsed", "closing stores the collapsed shape");

  step("(g) an open sheet is the stored shape and comes back after a reload");
  await openSheet();
  assert.equal(await page.eval(() => JSON.parse(localStorage.getItem("herdview.pref.ux.dock") ?? "null")), "open",
    "(g) ux.dock is stored as open");
  await page.navigate(`${origin}/?w=ux3-phone`);
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Sheet of p1"), "the phone reloaded");
  await page.until(() => !!document.querySelector('[data-testid="s7-sheet"]'), "the sheet is restored after the reload", 8000);
  assert.equal(await page.eval(() => document.querySelector(".hv-s7-collapsed")?.getAttribute("aria-expanded")), "true",
    "…and the row says so");
  await escSheet();
  assert.equal(await page.eval(() => JSON.parse(localStorage.getItem("herdview.pref.ux.dock") ?? "null")), "collapsed",
    "the shape follows every close");
  assert.deepEqual(page.err(), []);
  await page.close();

  /* ---------- The desktop: 1440×900, the frame the column also ate ---------- */

  page = await browser.page(`${origin}/offline.html`, { width: 1440, height: 900 });
  await page.eval(() => localStorage.removeItem("herdview.pref.ux.dock"));
  await page.navigate(`${origin}/?w=ux3-desk`);
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Sheet of p1"), "the desktop workbench drew the pane");
  await page.until(() => !!document.querySelector(".hv-s7-collapsed"), "the collapsed row is mounted");

  step("(a) the desktop dock is the same one 28 px row");
  const deskRow = await page.eval(() => ({
    dockHeight: document.querySelector(".hv-s7-dock").getBoundingClientRect().height,
    kbd: !!document.querySelector(".hv-s7-collapsed__kbd .ui-kbd, .hv-s7-collapsed__kbd kbd"),
  }));
  assert.ok(deskRow.dockHeight <= 28, `(a) the dock is at most 28 px tall, got ${deskRow.dockHeight}`);
  assert.equal(deskRow.kbd, true, "the wide frame shows the ⌘J hint");
  const deskTerminal = await terminalBox();
  measurements.desk = { viewport: 1440, terminal: Math.round(deskTerminal.height * 10) / 10, dock: deskRow.dockHeight };
  assert.ok(deskTerminal.height > 300, `the desktop pane keeps its terminal, got ${deskTerminal.height}`);

  step("the sheet is a ~720 px dialog, and its rows are at least 32 px");
  const deskBefore = await layoutBoxes();
  await openSheet();
  const deskSheet = await page.eval(() => {
    const el = document.querySelector('[data-testid="s7-sheet"]');
    const panel = el.querySelector(".hv-s7-sheet__panel");
    const r = panel.getBoundingClientRect();
    return {
      open: el.open, role: el.getAttribute("role"), ariaModal: el.getAttribute("aria-modal"),
      grabber: !!el.querySelector(".hv-s7-sheet__grab"),
      grabberVisible: !!document.querySelector(".hv-s7-sheet__grab")?.getClientRects().length,
      focusInside: el.contains(document.activeElement),
      width: r.width, height: r.height,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      title: el.querySelector(".hv-s7-sheet__title")?.textContent ?? "",
    };
  });
  assert.equal(deskSheet.open, true, "the desktop sheet is a modal dialog too");
  assert.equal(deskSheet.role, "dialog", "role=dialog");
  assert.equal(deskSheet.ariaModal, "true", "aria-modal");
  assert.equal(deskSheet.grabber, true, "the grabber element is shared");
  assert.equal(deskSheet.grabberVisible, false, "…but only the phone shows it");
  assert.equal(deskSheet.focusInside, true, "the focus starts inside the sheet");
  assert.ok(deskSheet.width <= 720 && deskSheet.width >= 600, `a ~720 px dialog, got ${deskSheet.width}`);
  assert.ok(deskSheet.height <= 0.78 * deskSheet.viewport.height + 1, "…capped at 78 dvh");
  assert.match(deskSheet.title, /Reply to Sheet pane/, "the title names the pane it answers");

  step("(c) (d) (f) the desktop sheet: no uppercase, rows ≥ 32, no layout shift");
  const upperDesk = await page.eval(() =>
    [...document.querySelectorAll(".hv-s7-dock *")].filter((el) => getComputedStyle(el).textTransform === "uppercase").length);
  assert.equal(upperDesk, 0, "(c) no label inside the dock is uppercased (G67)");
  const rowsDesk = await sheetRows();
  assert.ok(rowsDesk.count >= 20, `the sheet has rows to measure, got ${rowsDesk.count}`);
  assert.ok(rowsDesk.shortest >= 32, `(d) every row is at least 32 px on a wide frame, shortest ${rowsDesk.shortest}`);
  measurements.desk.sheetRows = rowsDesk.shortest;
  assert.deepEqual(await layoutBoxes(), deskBefore, "(f) the sidebar, the pane and the row keep their boxes");

  step("(e) Esc closes and hands the focus back to the row on the desktop too");
  await escSheet();
  assert.equal(await page.eval(() => document.activeElement === document.querySelector(".hv-s7-collapsed")), true,
    "the focus lands on the collapsed row");
  assert.deepEqual(page.err(), []);
  await page.close();

  console.log(`Firefox ${browser.ver}: UX3 — the desktop dock is a 28 px row and the phone has a 32 px header button owning the sheet, the phone's terminal keeps ${measurements.phone.terminal}px of 740 (≥ 333; the column left ~102), the sheet is a modal dialog (role/aria-modal, top layer, focus inside, Esc → focus on the row) with ${measurements.phone.sheetRows.toFixed(0)}/${measurements.desk.sheetRows.toFixed(0)} px rows, no uppercase label, no layout shift when it opens, a grabber that pulls it away, ⌘J that never steals the terminal's keys, and ux.dock restored across a reload`);
} finally {
  await browser?.close();
  bridge.close();
}

/** The suite's own step marker, so a failure names the acceptance item it was proving. */
function step(name) {
  console.log(`step: ${name}`);
}
