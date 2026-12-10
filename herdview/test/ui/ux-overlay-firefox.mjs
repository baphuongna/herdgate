// node test/ui/ux-overlay-firefox.mjs /absolute/path/to/private-vite-build
//
// FIX-U1, the three operator complaints, measured in a browser — at whatever frame the runner uses
// (the brief runs it at 390×740 **and** 1440×900, and each path differs: on a compact frame the
// Explorer is a dialog and the status bar starts folded):
//  A. the Explorer's hover peek is an *overlay*: the sidebar's box is identical before and after it
//     opens, only a mouse opens it, after 400 ms, never for the selected pane, and one `pane.read`
//     is issued (no watcher loops);
//  B. the status bar is one line ≤ 24 px, folds to a 20 px corner button, remembers the choice in
//     `s5.statusBar`, and defaults to hidden on every frame;
//  C. Settings is a `dialog` (modal, Esc/backdrop/Back close it) capped at ~900×80vh — never a page —
//     and closing it returns to the same pane.
//  C0 (10/12/2026, kit recipe 26): while the page's own chunk is held on the wire the modal already has
//     the page's shape — the eight section labels and the open section's title (both in the entry chunk)
//     plus a row of ghost controls at the real controls' size — so the panel does not grow from a 64 px
//     bar into 700 px when the chunk lands.
// FIX-U2, the three follow-ups, measured the same way: (A) the modal carries exactly one header and
// one close × — the page's own rail repeats neither, and its Back exists only inside a section; (B)
// the modal's panel/body/rail/content are opaque at both frames (the surface token was the
// translucent overlay tint, so the pane behind read through it); (C) the peek's portal wrapper is
// transparent, exactly the card's size and shadow-free — the card alone paints, with a shadow that
// hugs it instead of the 52 px popover blur that read as a ghost rectangle.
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

const checkPaletteHandoff = async (frame, compact) => {
  const trigger = compact ? "Herdview menu" : "Open command palette";
  await frame.until(() => !document.querySelector('dialog[open]'), "previous overlay has closed");
  await frame.eval((label) => document.querySelector(`button[aria-label="${label}"]`).focus(), trigger);
  await frame.key("\uE007");
  if (compact) await frame.textClick("Command palette…", '[role="menuitem"]');
  await frame.until(() => document.activeElement?.matches('dialog[aria-label="Command palette"] input'), "palette focuses search");
  assert.equal(await frame.eval(() => document.querySelectorAll('dialog[open]').length), 1);
  for (const key of [">", "d", "i", "a", "\uE007"]) await frame.key(key);
  await frame.until(() => [...document.querySelectorAll('dialog[open] h2')].some((h) => h.textContent === "Protocol & Event Diagnostics"), "diagnostics opens from the palette");
  assert.equal(await frame.eval(() => document.querySelectorAll('dialog[open]').length), 1, "the next dialog replaces rather than stacks on the palette");
  await frame.key("\uE00C");
  await frame.until(() => !document.querySelector('dialog[open]'), "diagnostics closes");
  assert.equal(await frame.eval(() => document.activeElement?.getAttribute("aria-label")), trigger);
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
  await page.until(() => document.querySelector('[data-testid="s5-peek"]')?.innerText.includes("Peek of p2"), "the peek opens after the delay and paints its asynchronous read", 4000);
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
  // FIX-U2 (C): the wrapper is transparent, exactly the card's size, and shadow-free; the card
  // alone paints, with a blur that hugs it (52 px around a 90 px card read as a ghost rectangle).
  const peekStructure = await page.eval(() => {
    const wrap = document.querySelector('[data-testid="s5-peek"]');
    const card = wrap?.querySelector(".hv-s5-peek-card");
    if (!wrap || !card) return { missing: true };
    const rect = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
    const shadow = getComputedStyle(card).boxShadow;
    const blurs = [...shadow.matchAll(/rgba?\([^)]*\)\s+([-+\d.]+)px\s+([-+\d.]+)px\s+([-+\d.]+)px/g)].map((m) => Number(m[3]));
    return {
      wrap: rect(wrap), card: rect(card),
      wrapBg: getComputedStyle(wrap).backgroundColor, wrapShadow: getComputedStyle(wrap).boxShadow,
      wrapPointer: getComputedStyle(wrap).pointerEvents, maxBlur: blurs.length ? Math.max(...blurs) : 0,
    };
  });
  assert.equal(peekStructure.missing, undefined, "the peek is a wrapper around one card");
  for (const key of ["left", "top", "width", "height"]) {
    assert.ok(Math.abs(peekStructure.wrap[key] - peekStructure.card[key]) <= 1,
      `the wrapper is exactly the card (${key}: wrapper ${peekStructure.wrap[key]}, card ${peekStructure.card[key]})`);
  }
  assert.equal(peekStructure.wrapBg, "rgba(0, 0, 0, 0)", "the wrapper paints no background (alpha 0)");
  assert.equal(peekStructure.wrapShadow, "none", "…and no shadow of its own");
  assert.equal(peekStructure.wrapPointer, "none", "the wrapper's body still ignores the pointer");
  assert.ok(peekStructure.maxBlur > 0 && peekStructure.maxBlur <= 20,
    `the card's shadow hugs the card (max blur ${peekStructure.maxBlur} px, the complaint was 52)`);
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
  {
    assert.equal(bar.shown, false, "every frame starts with the bar folded");
    assert.equal(bar.folded, true, "…as a corner button");
    await page.click('[data-testid="s5-statusbar-min"] button');
    await page.until(() => !!document.querySelector('[data-testid="s5-statusbar"]'), "one press opens the line");
    bar = await barNow();
  }
  assert.equal(bar.shown, true, "the status bar renders");
  assert.ok(Math.abs(bar.height - 22) <= 1, `the status band is 22 ± 1 px tall, got ${bar.height}`);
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

  /* ---------- C0: while the page's chunk is on the wire, the modal is already page-shaped ---------- */

  // Kit recipe 26: the section list and the open section's title are in the entry chunk, so the pending
  // modal draws them and a row of ghost controls (learned from settings-layout.tsx :108, :198). Measured
  // at 1440×900 before → after: panel 64 → 720 px, its top edge 424 → 90 px against a settled 90–97 px.
  {
    const emit = bridge.server.emit.bind(bridge.server);
    const holdFor = 1800;
    bridge.server.emit = (event, ...args) => {
      const [req] = args;
      if (event === "request" && /\/assets\/SettingsView-[^/]+\.js/.test(req?.url ?? "")) {
        setTimeout(() => emit(event, ...args), holdFor);
        return true;
      }
      return emit(event, ...args);
    };
    try {
      const pending = await page.eval(async () => {
        document.querySelector('[data-testid="s8-settings-open"]').click();
        const skeleton = await new Promise((done) => {
          const check = () => {
            const el = document.querySelector('[data-testid="s8-settings-skeleton"]');
            if (el) done(el);
            else requestAnimationFrame(check);
          };
          check();
        });
        await new Promise((done) => setTimeout(done, 120));
        const layer = document.querySelector('[data-testid="s8-settings-layer"]');
        const panel = layer?.querySelector(".ui-dlgc__panel");
        const labels = [...skeleton.querySelectorAll(".hv-set4-nav__item")].map((el) => el.textContent.trim());
        return {
          panelH: Math.round(panel?.getBoundingClientRect().height ?? 0),
          panelTop: Math.round(panel?.getBoundingClientRect().top ?? 0),
          role: skeleton.getAttribute("role"),
          busy: skeleton.getAttribute("aria-busy"),
          labels,
          heading: skeleton.querySelector(".hv-set4-main__title")?.textContent?.trim() ?? null,
          ghosts: skeleton.querySelectorAll('[data-skel][aria-hidden="true"]').length,
          ghostBox: (() => { const g = skeleton.querySelector(".hv-setsk__ghost"); const r = g?.getBoundingClientRect(); return r ? [Math.round(r.width), Math.round(r.height)] : null; })(),
          realControls: skeleton.querySelectorAll("button, input, select").length,
        };
      });
      assert.equal(pending.role, "status", "the pending page is one status region");
      assert.equal(pending.busy, "true", "…which is busy");
      assert.equal(pending.labels.length, 8, `all eight sections' labels are drawn, not faked (got ${pending.labels.length})`);
      assert.equal(pending.labels[0], "General", "with their real words");
      assert.equal(pending.heading, "General", "and the open section's own title");
      assert.equal(pending.ghosts, 7, "seven rows of ghosts, each aria-hidden");
      assert.equal(pending.realControls, 0, "the pending page holds no control to tab into");
      assert.ok(pending.panelH >= 660, `the pending panel is already page-sized (got ${pending.panelH} px, was 64)`);
      assert.ok(pending.ghostBox && pending.ghostBox[0] > 40 && pending.ghostBox[1] >= 24, `a ghost keeps a control's box (got ${JSON.stringify(pending.ghostBox)})`);
      await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "the page's chunk landed", 8000);
      const settled = await page.eval(() => {
        const panel = document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__panel');
        return { panelH: Math.round(panel?.getBoundingClientRect().height ?? 0), panelTop: Math.round(panel?.getBoundingClientRect().top ?? 0), skeletons: document.querySelectorAll('[data-testid="s8-settings-skeleton"]').length };
      });
      assert.equal(settled.skeletons, 0, "the pending shape is gone once the page is there");
      assert.ok(Math.abs(settled.panelH - pending.panelH) <= 60, `the panel does not jump when the page lands (${pending.panelH} → ${settled.panelH} px)`);
      assert.ok(Math.abs(settled.panelTop - pending.panelTop) <= 40, `nor does its top edge (${pending.panelTop} → ${settled.panelTop} px)`);
      await page.eval(() => document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__close')?.click());
      await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "the pending-open modal closed");
    } finally {
      bridge.server.emit = emit;
    }
  }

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

  // FIX-U2 (A): the dialog's header is the only header — one Close, no Back on a wide frame (v4 shows
  // the nav and the first section side by side; there is no index), and no second title or × from
  // the nav. FIX-U2 (B): every surface of the modal is opaque.
  const headerChrome = (browserPage) => browserPage.eval(() => {
    const layer = document.querySelector('[data-testid="s8-settings-layer"]');
    return {
      close: [...layer.querySelectorAll("button")].filter((b) => b.getAttribute("aria-label") === "Close").length,
      inContent: layer.querySelectorAll('[data-testid="s8-settings-close"]').length,
      back: layer.querySelectorAll('[data-testid="s8-settings-back"]').length,
      titles: [...layer.querySelectorAll("h2")].map((h) => h.textContent.trim()),
    };
  });
  const surfaceAlpha = (browserPage) => browserPage.eval(() => {
    const layer = document.querySelector('[data-testid="s8-settings-layer"]');
    const alpha = (el) => {
      const c = el ? getComputedStyle(el).backgroundColor : "transparent";
      return c === "transparent" ? 0 : /rgba\(/.test(c) ? Number(/,\s*([\d.]+)\)$/.exec(c)?.[1] ?? 1) : 1;
    };
    // Settings v4's nav and content columns paint no fill of their own: they sit on the dialog's
    // opaque body. What a person sees through them is the first filled surface inside the layer, so
    // that is what is measured (a translucent fill on the way is reported as its own alpha).
    const seen = (el) => {
      if (!el) return null;
      for (let node = el; node && node !== layer.parentElement; node = node.parentElement) {
        const a = alpha(node);
        if (a > 0) return a;
      }
      return 0;
    };
    const present = {
      panel: alpha(layer.querySelector(".ui-dlgc__panel")),
      body: alpha(layer.querySelector(".ui-dlgc__body")),
      nav: seen(layer.querySelector(".hv-set4-nav")),
      main: seen(layer.querySelector(".hv-set4-main")),
    };
    // A narrow frame shows the list or a section, never both: only what is on screen is reported.
    return Object.fromEntries(Object.entries(present).filter(([, value]) => value !== null));
  });
  const indexChrome = await headerChrome(page);
  assert.equal(indexChrome.close, 1, "exactly one close button on open: the dialog's ×");
  assert.equal(indexChrome.inContent, 0, "the nav's own × is gone inside the dialog");
  assert.equal(indexChrome.back, 0, "no Back on a wide frame: Esc, the × and the backdrop close it");
  assert.deepEqual(indexChrome.titles, ["Settings", "General"], "the dialog's title and the first section's heading are the only two");
  assert.deepEqual(await surfaceAlpha(page), { panel: 1, body: 1, nav: 1, main: 1 },
    "panel, body, nav and content are all opaque on a wide frame");

  // 10/12 (W-settings, zone pass): the type ladder runs one way — the section's own name (15 px, weight 650)
  // outranks the H3 groups inside it (14 px), which outrank the row labels (13). Measured before: the
  // heading was 13 px under 14 px groups, so a child was heavier than its parent.
  const ladder = await page.eval(() => {
    const size = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { px: parseFloat(cs.fontSize), weight: Number(cs.fontWeight), text: el.textContent.trim() };
    };
    return {
      heading: size('[data-testid="s8-settings-heading"]'),
      group: size('[data-testid="s8-settings"] .hv-settings-section__title'),
      label: size('[data-testid="s8-settings"] .hv-setting-row__label'),
      hint: size('[data-testid="s8-settings"] .hv-setting-row__hint'),
      // The rhythm between top-level blocks is one step, not two added together.
      gaps: (() => {
        const body = document.querySelector(".hv-set4-main__body");
        const kids = [...body.children].filter((el) => el.getClientRects().length);
        const seen = new Set();
        for (let i = 1; i < kids.length; i += 1) {
          seen.add(Math.round(kids[i].getBoundingClientRect().top - kids[i - 1].getBoundingClientRect().bottom));
        }
        return [...seen];
      })(),
    };
  });
  assert.ok(ladder.heading.px > ladder.group.px, `the heading (${ladder.heading.px}) outranks its group titles (${ladder.group.px})`);
  assert.ok(ladder.group.px > ladder.label.px, `group titles (${ladder.group.px}) outrank row labels (${ladder.label.px})`);
  assert.ok(ladder.label.px >= ladder.hint.px, `row labels (${ladder.label.px}) are not lighter than their hints (${ladder.hint.px})`);
  assert.ok(ladder.heading.weight >= ladder.group.weight, `and the heading is not lighter: ${JSON.stringify([ladder.heading.weight, ladder.group.weight])}`);
  // 24 (the scale's largest step) + 24 (a section's own margin) made 48 between blocks; only 24 should land.
  // 24 is the gap; sub-pixel rounding of the two boxes can report 23 or 24, but never 48.
  for (const gap of ladder.gaps) assert.ok(Math.abs(gap - 24) <= 1, `one rhythm between Settings blocks, not two added together: ${JSON.stringify(ladder.gaps)}`);

  // Every focus ring in the zone is the §2.8 recipe: 2 px, the app's focus colour, never the browser's
  // `auto`. Measured before: the header's inset recipe (two classes) outranked each surface's own (one)
  // because BackLayers mounts every dialog inside <header>, and the guide's step actions had no ring at all.
  const rings = await page.eval(() => {
    const out = [];
    for (const el of document.querySelectorAll('[data-testid="s8-settings"] button, [data-testid="s8-settings"] input')) {
      if (!el.getClientRects().length) continue;
      // The number field's own <input> takes no ring: the vendor draws focus on the wrapper's edge
      // (`.ui-nmic__box:has(.ui-nmic__input:focus)`), which is its documented look.
      if (el.closest(".ui-nmic__box")) continue;
      el.focus({ preventScroll: true });
      const cs = getComputedStyle(el);
      out.push({ cls: el.className.split(" ")[0], width: cs.outlineWidth, style: cs.outlineStyle, color: cs.outlineColor, offset: cs.outlineOffset });
    }
    return out;
  });
  const wrong = rings.filter((ring) => ring.style === "auto" || ring.width !== "2px" || !/77, 141, 255/.test(ring.color));
  assert.deepEqual(wrong, [], `every control draws the recipe's ring, not the browser's: ${JSON.stringify(wrong.slice(0, 4))}`);

  // The section list is one nav of rows on every frame (v4 dropped the compact dropdown).
  const pickSection = (id) => page.eval((section) => {
    const row = document.querySelector(`.hv-set4-nav [data-section="${section}"]`);
    if (!row) throw new Error(`no section ${section}`);
    row.click();
    return "row";
  }, id);
  assert.equal(await pickSection("appearance"), "row", "the section list is a list of rows");
  await page.until(() => location.hash === "#settings/appearance", "a section stays linkable");
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "General", "the content pane shows the section");
  const columns = await page.eval(() => {
    const root = document.querySelector('[data-testid="s8-settings"]');
    return {
      grid: getComputedStyle(root).gridTemplateColumns.split(" ").length,
      nav: !!root.querySelector(".hv-set4-nav"),
      main: !!root.querySelector(".hv-set4-main"),
    };
  });
  assert.equal(columns.grid, compact ? 1 : 2, compact ? "one column on a compact frame" : "a nav and a content column on desktop");
  assert.equal(columns.nav, !compact, compact ? "…a narrow section hides the nav" : "…the nav exists");
  assert.equal(columns.main, true, "…and the content column");
  const sectionChrome = await headerChrome(page);
  assert.equal(sectionChrome.back, compact ? 1 : 0, compact ? "inside a narrow section there is exactly one Back" : "a wide section needs no Back: the nav stays beside it");
  assert.equal(sectionChrome.close, 1, "…and still exactly one close button");
  assert.equal(sectionChrome.inContent, 0, "…and still no second ×");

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

  await checkPaletteHandoff(page, false);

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

  /* ---------- FIX-U2 (A+B) on the compact frame: one header, one close, opaque surfaces ---------- */

  // The header gear is hidden on a compact phone (phone-compact.css); Settings opens from the host menu.
  await phone.click('[data-testid="hv-host-menu"] .hv-host-menu__trigger');
  await phone.until(() => [...document.querySelectorAll("button.ui-pmc__item")].some((el) => el.innerText.trim() === "Settings"), "the host menu lists Settings", 4000);
  await phone.eval(() => [...document.querySelectorAll("button.ui-pmc__item")].find((el) => el.innerText.trim() === "Settings")?.click());
  await phone.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "phone settings opens (the lazy content mounts)");
  const phoneIndex = await headerChrome(phone);
  assert.equal(phoneIndex.close, 1, "390×740: exactly one close button on the section list");
  assert.equal(phoneIndex.inContent, 0, "…no second × from the nav");
  assert.equal(phoneIndex.back, 0, "…and no Back on the list");
  assert.deepEqual(await surfaceAlpha(phone), { panel: 1, body: 1, nav: 1 },
    "the sheet's panel, body and section list are opaque on a compact frame");
  // A section picked from the list gets its one in-page Back, and is opaque as well.
  await phone.eval(() => document.querySelector('.hv-set4-nav [data-section="appearance"]')?.click());
  await phone.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "General", "the phone enters a section");
  const phoneSection = await headerChrome(phone);
  assert.equal(phoneSection.back, 1, "390×740: one Back inside a section");
  assert.equal(phoneSection.close, 1, "…still exactly one close button");
  assert.deepEqual(await surfaceAlpha(phone), { panel: 1, body: 1, main: 1 }, "…and the section is opaque too");
  await phone.eval(() => document.querySelector('[data-testid="s8-settings"]').closest("dialog").dispatchEvent(new Event("cancel", { cancelable: true })));
  await phone.until(() => !document.querySelector('[data-testid="s8-settings"]'), "Escape closes the phone modal too");
  // …and it stays closed: the menu opened Settings through its route (one history entry, the layer's
  // own), so the Back that closes the layer does not land on a `#settings` entry that reopens it.
  await sleep(600);
  assert.equal(await phone.eval(() => document.querySelectorAll('dialog[open]').length), 0, "no overlay has come back");
  assert.notEqual(await phone.eval(() => location.hash), "#settings", "no settings entry is left under the closed layer");
  await phone.until(() => !!document.querySelector(".xterm-rows"), "the pane under it is still mounted");

  await checkPaletteHandoff(phone, true);
  assert.deepEqual(page.err(), []);
  assert.deepEqual(phone.err(), []);
  console.log(`Firefox ${browser.ver}: FIX-U1 — peek is an overlay (sidebar box unchanged, mouse-only, 400 ms, one read), status bar 22 ± 1 px + fold to 20 px with a stored pref (folded by default on compact), Settings is a dialog (Esc/backdrop/Back, ≤ 900×80vh, one column on a phone); FIX-U2 — the modal has one header, one × and Back only in a narrow section, its surfaces are opaque at both frames, and the peek wrapper is transparent, card-sized and shadow-free (a hugging shadow on the card)`);
} finally {
  await browser?.close();
  bridge.close();
}
