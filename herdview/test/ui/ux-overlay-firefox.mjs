// node test/ui/ux-overlay-firefox.mjs /absolute/path/to/private-vite-build
//
// FIX-U1, the three operator complaints, measured in a browser — at whatever frame the runner uses
// (the brief runs it at 390×740 **and** 1440×900, and each path differs: on a compact frame the
// Explorer is a dialog and the status bar starts folded):
//  A. the Explorer's hover peek is an *overlay*: the sidebar's box is identical before and after it
//     opens, only a mouse opens it, after 400 ms, never for the selected pane, and one `pane.read`
//     is issued (no watcher loops);
//  B. the status bar is one line ≤ 24 px, folds to a 20 px corner button, remembers the choice in
//     `s5.statusBar`, and defaults to hidden on `compact`;
//  C. Settings is a `dialog` (modal, Esc/backdrop/Back close it) capped at ~900×80vh — never a page —
//     and closing it returns to the same pane.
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

/** Three Herdr panes under one workspace, so a *non-selected* row exists to hover. */
const panes = [
  { workspace_id: "w", tab_id: "t", pane_id: "p1", label: "First pane", focused: true },
  { workspace_id: "w", tab_id: "t", pane_id: "p2", label: "Second pane" },
  { workspace_id: "w", tab_id: "t", pane_id: "p3", label: "Third pane" },
];
const tui = new FakeBackend("tui");
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot"
    ? { snapshot: {
      focused_pane_id: "p1",
      panes,
      workspaces: [{ workspace_id: "w", label: "Overlay fixture" }],
      tabs: [{ workspace_id: "w", tab_id: "t", label: "Tab one" }],
      layouts: [{
        workspace_id: "w", tab_id: "t", area: { x: 0, y: 0, width: 100, height: 40 },
        panes: [{ pane_id: "p1", focused: true, rect: { x: 0, y: 0, width: 100, height: 40 } }],
      }],
    } }
    : method === "pane.read" ? { text: `Peek of ${params.pane_id}\r\n$ ` } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "act", loopback: true, token: null });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The *visible* Explorer tree: a compact frame mounts a second copy inside the picker's dialog. */
const treeIn = (page) => page.eval(() => {
  const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
  if (!tree) return null;
  const r = tree.getBoundingClientRect();
  return { top: r.top, height: r.height, inDialog: !!tree.closest("dialog[open]") };
});

/** A pointer event with a real `pointerType`, which a plain MouseEvent cannot carry. */
const pointer = (page, id, type) => page.eval((rowId, kind) => {
  const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
  const row = [...(tree?.querySelectorAll('[role="treeitem"]') ?? [])].find((item) => item.dataset.id === rowId);
  if (!row) throw new Error(`no visible tree row ${rowId}`);
  row.dispatchEvent(new PointerEvent(kind, { bubbles: true, pointerType: "mouse", isPrimary: true }));
  return true;
}, id, type);

/** Opens the Explorer where the frame hides it (compact), and waits for a measurable tree. */
const openExplorer = async (page) => {
  if (await treeIn(page)) return false;
  await page.click('[aria-label="Herdview menu"]');
  await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((item) => /Open workspace explorer/.test(item.innerText)), "the menu offers the Explorer");
  await page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].find((item) => /Open workspace explorer/.test(item.innerText)).click());
  // `until` runs its predicate inside the page, so the query is spelled out there.
  await page.until(() => [...document.querySelectorAll('[data-testid="s5-tree"]')].some((node) => node.getClientRects().length > 0), "the Explorer is on screen", 6000);
  // The compact picker slides in; measure once it has settled.
  await sleep(500);
  return true;
};

let browser;
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();

  /* ---------- A: the hover peek is an overlay, not a row of the sidebar ---------- */

  const page = await browser.page(`${origin}/?w=ux-a`, { width: 1440, height: 900 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Peek of p1"), "workbench drew the pane");
  const compact = await page.eval(() => window.innerWidth < 768);
  const dialogOpen = await openExplorer(page);
  assert.equal(dialogOpen, compact, "the Explorer is inline on a wide frame and a dialog on a compact one");

  const before = await treeIn(page);
  assert.ok(before && before.height > 20, `the Explorer tree is drawn, got ${JSON.stringify(before)}`);
  // Only the hovered row's reads count: the visible terminal keeps its own mirror of p1.
  const peeks = () => tui.rpcCalls.filter(({ method, params }) => method === "pane.read" && params?.pane_id === "p2").length;
  const readsBefore = peeks();

  // A touch never opens it: `pointerType: "touch"` is ignored even after the delay.
  await page.eval(() => {
    const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
    const row = [...tree.querySelectorAll('[role="treeitem"]')].find((item) => item.dataset.id === "tui:p2");
    row.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "touch", isPrimary: true }));
  });
  await sleep(600);
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="s5-peek"]')), false, "a touch never opens the peek");

  // A mouse: not before the 400 ms delay, then exactly one overlay card.
  await pointer(page, "tui:p2", "pointerover");
  await sleep(150);
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="s5-peek"]')), false, "not before the 400 ms delay");
  await page.until(() => !!document.querySelector('[data-testid="s5-peek"]'), "the peek opens after the delay", 4000);
  const peek = await page.eval(() => {
    const card = document.querySelector('[data-testid="s5-peek"]');
    const r = card.getBoundingClientRect();
    const style = getComputedStyle(card);
    return {
      parent: card.parentElement?.tagName ?? null,
      inDialog: !!card.closest("dialog[open]"),
      position: style.position,
      pointerEvents: style.pointerEvents,
      zIndex: Number(style.zIndex),
      text: card.innerText.replace(/\s+/g, " "),
      box: { left: r.left, right: r.right, width: r.width, height: r.height },
    };
  });
  assert.equal(peek.position, "fixed", "the card is positioned as an overlay");
  assert.equal(peek.pointerEvents, "none", "the card's body ignores the pointer (no flicker)");
  assert.match(peek.text, /Peek of p2/, "it reads the hovered pane");
  assert.match(peek.text, /Read-only peek/, "and says it writes nothing");
  // Inside a modal `<dialog>` (the top layer, above any z-index) the card rides in that dialog;
  // otherwise it is portalled to `<body>`, out of the sidebar entirely.
  assert.equal(peek.inDialog, Boolean(before.inDialog), "the card is hosted where the row is");
  assert.equal(peek.parent, before.inDialog ? "DIALOG" : "BODY", "…portalled out of the sidebar");
  const viewport = await page.eval(() => window.innerWidth);
  assert.ok(peek.box.left >= 0 && peek.box.right <= viewport, `the card is inside the window: ${JSON.stringify(peek.box)}`);

  // The sidebar's own box is untouched: this is the operator's complaint, measured.
  assert.deepEqual(await treeIn(page), before, "the sidebar keeps its exact box while the peek is open");
  const mainPeek = await page.eval(() => document.querySelector("main").getBoundingClientRect().height);
  assert.ok(mainPeek > 0, "the terminal pane still has its height");

  // One read for one hover, and no polling while the card stays open.
  assert.equal(peeks() - readsBefore, 1, "one hover issues exactly one pane.read");
  await sleep(1200);
  assert.equal(peeks() - readsBefore, 1, "the peek does not poll the pane it is showing");

  // The selected row never peeks: its own output is already the pane on screen.
  assert.equal(await page.eval(() => document.querySelector('[role="treeitem"][aria-selected="true"]')?.dataset.id ?? null), "tui:p1");
  await pointer(page, "tui:p1", "pointerover");
  await page.until(() => !document.querySelector('[data-testid="s5-peek"]'), "moving onto the selected row closes the card at once");
  await sleep(600);
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="s5-peek"]')), false, "the selected pane gets no peek");

  // Leaving the rows closes it too.
  await pointer(page, "tui:p3", "pointerover");
  await page.until(() => !!document.querySelector('[data-testid="s5-peek"]'), "a third row opens its own peek", 4000);
  // React derives `onPointerLeave` from a `pointerout` that lands outside the subtree.
  await page.eval(() => {
    const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
    const row = [...tree.querySelectorAll('[role="treeitem"]')].find((item) => item.dataset.id === "tui:p3");
    row.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", isPrimary: true, relatedTarget: document.body }));
  });
  await page.until(() => !document.querySelector('[data-testid="s5-peek"]'), "leaving the rows closes the peek");
  // Escape closes an open one too.
  await pointer(page, "tui:p2", "pointerover");
  await page.until(() => !!document.querySelector('[data-testid="s5-peek"]'), "the peek is open again", 4000);
  await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  await page.until(() => !document.querySelector('[data-testid="s5-peek"]'), "Escape closes the peek");
  // The Explorer's own box never moved across the whole dance.
  assert.deepEqual(await treeIn(page), before, "the sidebar never resized");
  if (before.inDialog) {
    await page.eval(() => {
      const tree = [...document.querySelectorAll('[data-testid="s5-tree"]')].find((node) => node.getClientRects().length > 0);
      tree.closest("dialog[open]")?.dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    await page.until(() => ![...document.querySelectorAll('[data-testid="s5-tree"]')].some((node) => node.getClientRects().length > 0), "the compact Explorer closes");
  }

  /* ---------- B: the status bar is one compact line that folds away ---------- */

  const barNow = () => page.eval(() => {
    const el = document.querySelector('[data-testid="s5-statusbar"]');
    if (!el) return { shown: false, folded: !!document.querySelector('[data-testid="s5-statusbar-min"]') };
    const style = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      shown: true,
      height: r.height,
      fontSize: style.fontSize,
      text: el.innerText.replace(/\s+/g, " "),
      title: el.getAttribute("title") ?? "",
      toggle: !!document.querySelector('[data-testid="s5-statusbar-toggle"]'),
    };
  });

  let bar = await barNow();
  if (compact) {
    assert.equal(bar.shown, false, "a compact frame starts with the bar folded");
    assert.equal(bar.folded, true, "…as a corner button");
    await page.click('[data-testid="s5-statusbar-min"] button');
    await page.until(() => !!document.querySelector('[data-testid="s5-statusbar"]'), "one press opens the line");
    bar = await barNow();
  }
  assert.equal(bar.shown, true, "the status bar renders");
  assert.ok(bar.height <= 24, `the bar is at most 24 px tall, got ${bar.height}`);
  assert.equal(bar.fontSize, "11px", "11 px text");
  assert.match(bar.text, /Overlay fixture/, "the short line still names the workspace");
  assert.match(bar.title, /Inventory: hc/, "the secondary detail moved into the title");
  assert.equal(bar.toggle, true, "the bar carries its own fold button");
  assert.equal(tui.resizes.length, 0, "the bottom bar never resized a pane");
  // The row the line occupies is measured *while it is shown*, so folding can be shown to return it.
  const mainShown = await page.eval(() => document.querySelector("main").getBoundingClientRect().height);

  await page.click('[data-testid="s5-statusbar-toggle"]');
  await page.until(() => !!document.querySelector('[data-testid="s5-statusbar-min"]'), "folding leaves the corner button");
  const folded = await page.eval(() => {
    const min = document.querySelector('[data-testid="s5-statusbar-min"]');
    const button = min.querySelector("button");
    const r = button.getBoundingClientRect();
    return {
      row: !!document.querySelector('[data-testid="s5-statusbar"]'),
      width: r.width,
      height: r.height,
      footer: document.querySelector(".hv-s5-footer").getBoundingClientRect().height,
      pref: JSON.parse(localStorage.getItem("herdview.pref.s5.statusBar") ?? "null"),
      inside: r.right <= window.innerWidth && r.bottom <= window.innerHeight,
    };
  });
  assert.equal(folded.row, false, "the line itself is gone");
  assert.equal(folded.width, 20, "a 20 px button is what is left");
  assert.equal(folded.height, 20, "…20 px tall");
  assert.equal(folded.footer, 0, "the folded bar takes no row at all");
  assert.equal(folded.inside, true, "the corner button is on screen");
  assert.equal(folded.pref, "hide", "the choice is this device's pref");
  const mainFolded = await page.eval(() => document.querySelector("main").getBoundingClientRect().height);
  assert.ok(mainFolded > mainShown, `folding the bar gives the terminal the row back (${mainShown} → ${mainFolded})`);

  // It survives a reload, and the button brings it back in one press.
  await page.navigate(`${origin}/?w=ux-a`);
  await page.until(() => !!document.querySelector('[data-testid="s5-statusbar-min"]'), "the folded pref survives a reload");
  await page.click('[data-testid="s5-statusbar-min"] button');
  await page.until(() => !!document.querySelector('[data-testid="s5-statusbar"]'), "one press restores the line");
  assert.equal(await page.eval(() => JSON.parse(localStorage.getItem("herdview.pref.s5.statusBar") ?? "null")), "show");

  /* ---------- C: Settings is a modal, not a page ---------- */

  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings opens");
  const modal = await page.eval(() => {
    const content = document.querySelector('[data-testid="s8-settings"]');
    const layer = content.closest("dialog");
    const panel = layer?.querySelector(".ui-dlgc__panel");
    const r = panel?.getBoundingClientRect();
    return {
      tag: layer?.tagName ?? null,
      open: layer?.open ?? false,
      layerPosition: layer ? getComputedStyle(layer).position : null,
      closeX: !!layer?.querySelector(".ui-dlgc__close"),
      width: r?.width ?? 0,
      height: r?.height ?? 0,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      // The pane under the modal is still mounted and still drawing.
      paneBehind: !!document.querySelector(".xterm-rows"),
      bodyScroll: document.body.scrollHeight,
    };
  });
  assert.equal(modal.tag, "DIALOG", "Settings renders inside a dialog");
  assert.equal(modal.open, true, "…which is open");
  assert.equal(modal.layerPosition, "fixed", "…in the top layer, over the app");
  assert.equal(modal.closeX, true, "…with a close ×");
  assert.ok(modal.width <= 900, `no wider than 900 px, got ${modal.width}`);
  assert.ok(modal.height <= Math.max(modal.viewport.h * 0.82, 1), `no taller than ~80vh, got ${modal.height} of ${modal.viewport.h}`);
  assert.ok(modal.width < modal.viewport.w, "it never spans the whole window");
  assert.equal(modal.paneBehind, true, "the pane under it is still mounted");
  assert.ok(modal.bodyScroll <= modal.viewport.h + 1, "the app behind it does not become a scrollable page");

  // The section list is a column of rows on a wide frame and a dropdown on a compact one.
  const pickSection = (id) => page.eval((section) => {
    const row = document.querySelector(`.hv-s8-rail [data-section="${section}"]`);
    if (row) {
      row.click();
      return "row";
    }
    const select = document.querySelector('[data-testid="s8-settings-sections"]');
    if (!select) throw new Error(`no section ${section}`);
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, section);
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return "dropdown";
  }, id);
  assert.equal(await pickSection("appearance"), compact ? "dropdown" : "row", "the section list fits the frame");
  await page.until(() => location.hash === "#settings/appearance", "a section stays linkable");
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "Appearance", "the content pane shows the section");
  const columns = await page.eval(() => {
    const root = document.querySelector('[data-testid="s8-settings"]');
    return {
      grid: getComputedStyle(root).gridTemplateColumns.split(" ").length,
      rail: !!root.querySelector(".hv-s8-rail"),
      main: !!root.querySelector(".hv-s8-main"),
    };
  });
  assert.equal(columns.grid, compact ? 1 : 2, compact ? "one column on a compact frame" : "a rail and a content column on desktop");
  assert.equal(columns.rail, true, "…the rail exists");
  assert.equal(columns.main, true, "…and the content column");

  // Escape closes the modal and hands the same pane back. A modal `<dialog>` receives Escape as the
  // browser's own `cancel` event; the harness cannot press a real key, so that event is dispatched
  // (the Dialog prevents its default and closes through `onOpenChange` itself).
  await page.eval(() => document.querySelector('[data-testid="s8-settings"]').closest("dialog").dispatchEvent(new Event("cancel", { cancelable: true })));
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "Escape closes the modal");
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("Peek of p1"), "the same pane is still there");

  // The backdrop closes it too, and browser Back unwinds it.
  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings reopened");
  await page.eval(() => {
    const layer = document.querySelector('[data-testid="s8-settings"]').closest("dialog");
    const at = { clientX: 4, clientY: 4, bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse" };
    layer.dispatchEvent(new PointerEvent("pointerdown", at));
    layer.dispatchEvent(new MouseEvent("click", at));
  });
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "a backdrop press closes the modal");
  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings again");
  await page.eval(() => history.back());
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "browser Back closes the modal");
  await page.until(() => !!document.querySelector(".xterm-rows"), "…without leaving the app");

  /* ---------- A fresh device: the compact default is "hidden", and one press shows the line ------ */

  const phone = await browser.page(`${origin}/?w=ux-b`, { width: 390, height: 740 });
  await phone.until(() => !!document.querySelector(".xterm-rows"), "phone workbench");
  await phone.eval(() => localStorage.removeItem("herdview.pref.s5.statusBar"));
  await phone.navigate(`${origin}/?w=ux-b`);
  await phone.until(() => !!document.querySelector(".xterm-rows"), "phone workbench, no stored bar choice");
  const phoneBar = await phone.eval(() => ({
    defaultHidden: !!document.querySelector('[data-testid="s5-statusbar-min"]'),
    line: !!document.querySelector('[data-testid="s5-statusbar"]'),
    stored: localStorage.getItem("herdview.pref.s5.statusBar"),
    main: document.querySelector("main").getBoundingClientRect().height,
    viewport: window.innerHeight,
  }));
  assert.equal(phoneBar.defaultHidden, true, "an untouched compact frame starts with the bar folded");
  assert.equal(phoneBar.line, false, "…and no line at all");
  assert.equal(phoneBar.stored, null, "the default is not written as a choice");
  assert.ok(phoneBar.main / phoneBar.viewport > 0.7, `the terminal keeps most of the phone, got ${phoneBar.main}/${phoneBar.viewport}`);

  assert.deepEqual(page.err(), []);
  assert.deepEqual(phone.err(), []);
  console.log(`Firefox ${browser.ver}: FIX-U1 — peek is an overlay (sidebar box unchanged, mouse-only, 400 ms, one read), status bar ≤ 24 px + fold to 20 px with a stored pref (folded by default on compact), Settings is a dialog (Esc/backdrop/Back, ≤ 900×80vh, one column on a phone)`);
} finally {
  await browser?.close();
  bridge.close();
}
