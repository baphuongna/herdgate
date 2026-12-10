// node test/ui/kit-firefox.mjs /absolute/path/to/kit-build
//
// The kit slice's browser check (blueprint §6, §7.2–7.3) on the static fixture page in
// test/ui/kit/ (no App.tsx, no backend): row density 26/40, section header, status pill 28,
// segmented a11y, menu order + Escape/focus, the dialog ladder 400/560/900 with a 52 footer and
// focus return, the 70dvh sheet with grab handle, the 32 composer with slash hook and aria-busy,
// decision chips 36/44, peek both modes, toaster z/position/3s/8s timing, aria-labels on every
// icon-only button, and the s8-style contrast + 11 px floor audit — at 1440×900 and 390×740.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { resolve } from "node:path";
import { staticFiles } from "../../server/static.ts";
import { assertRowFaces44, firefox, rowFaces } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the built kit page directory");
const dist = resolve(process.argv[2]);
const serve = staticFiles(dist, dist);
const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://kit.local").pathname;
  if (path !== "/" && !path.startsWith("/assets/")) return res.writeHead(404).end();
  serve(req, res, path);
});

let browser;
try {
  await once(server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await firefox();

  // The s8 in-page audit: every visible text leaf with its font size and WCAG contrast against
  // the first opaque ancestor background — the floor and the contrast rule share one measurement.
  const audit = (page, theme = "dark") => page.eval(async (theme) => {
    document.documentElement.dataset.theme = theme;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(async () => {
      await new Promise((r) => setTimeout(r, 300));
      resolve();
    })));
    const parse = (c) => {
      if (!c) return null;
      const box = (parse.box ??= document.createElement("canvas").getContext("2d"));
      box.fillStyle = "#000"; box.fillStyle = c;
      const out = String(box.fillStyle);
      if (out.startsWith("#")) {
        const h = out.length === 4 ? out.slice(1).split("").map((x) => x + x).join("") : out.slice(1, 7);
        return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
      }
      const m = out.match(/^rgba?\(([^)]+)\)$/);
      if (!m) return null;
      const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => Math.round(((Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)) * 100) / 100;
    // The first opaque background behind the leaf, with the translucent ones on the way composited over
    // it (03/12: the tavrix primary is rgba(255,255,255,.9); skipping it measured the on-primary ink
    // against the page and called a white button 1.04:1).
    const bgOf = (el) => {
      const stack = [];
      for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
        const c = parse(getComputedStyle(node).backgroundColor);
        if (!c || c.a === 0) continue;
        stack.push(c);
        if (c.a >= 0.999) break;
      }
      let base = parse(getComputedStyle(document.body).backgroundColor) ?? { r: 17, g: 15, b: 13, a: 1 };
      if (base.a < 0.999) base = { ...base, a: 1 };
      for (const c of stack.reverse()) base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a), a: 1 };
      return base;
    };
    const where = (el) => { const c = (el.className || "").toString().trim().split(/\s+/)[0];
      return el.tagName.toLowerCase() + (c ? "." + c : ""); };
    const leaves = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest("dialog") && !el.closest("dialog[open]")) continue;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width <= 0 || r.height <= 0 || s.visibility === "hidden" || s.display === "none" || s.opacity === "0") continue;
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)) continue;
      if (!/\p{L}|\p{N}/u.test((el.textContent || "").trim())) continue; /* icon-only */
      // An illustration's own lettering (the empty state's picture) is decoration the kit hides from
      // assistive tech; its ghosted greys are the picture, not a label.
      if (el.closest('[aria-hidden="true"]')) continue;
      const size = parseFloat(s.fontSize);
      const large = size >= 24 || (size >= 18.66 && (Number(s.fontWeight) || 400) >= 700);
      const fg = parse(s.color), bg = bgOf(el);
      leaves.push({ where: where(el), size, c: fg && bg ? ratio(fg, bg) : null, need: large ? 3 : 4.5, text: el.textContent.trim().slice(0, 24), fg: s.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})` });
    }
    return {
      leaves: leaves.length,
      belowFloor: leaves.filter((l) => l.size < 10.95),
      contrastFails: leaves.filter((l) => l.c == null || l.c < l.need),
    };
  }, theme);

  const iconAudit = (page) => page.eval(() => {
    const unnamed = [];
    let iconOnly = 0;
    for (const el of document.querySelectorAll("button, [role='option']")) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width <= 0 || r.height <= 0 || s.visibility === "hidden" || s.display === "none") continue;
      const text = (el.textContent || "").trim();
      if (text !== "" || /\p{L}|\p{N}/u.test(text)) continue;
      iconOnly += 1;
      const named = el.getAttribute("aria-label")?.trim();
      if (!named) unnamed.push(el.getAttribute("data-testid") ?? el.className.toString().split(/\s+/)[0]);
    }
    return { iconOnly, unnamed };
  });

  /* ---------- Desktop 1440×900: density fine, ladder, overlays, toaster ---------- */

  const page = await browser.page(`${origin}/`, { width: 1440, height: 900 });
  await page.until(() => !!document.querySelector('[data-testid="kit-row-waiting"]'), "the kit page rendered");

  const rows = () => page.eval(() => Object.fromEntries(["waiting", "running", "idle", "off", "selected"].map((name) => {
    const el = document.querySelector(`[data-testid="kit-row-${name}"]`);
    const r = el?.getBoundingClientRect();
    return [`row-${name}`, r ? Math.round(r.height) : null];
  })));
  const rowHeights = await rows();
  assert.deepEqual(rowHeights, {
    "row-waiting": 26, "row-running": 26, "row-idle": 26, "row-off": 26, "row-selected": 26,
  }, `fine rows sit on the 26 px line: ${JSON.stringify(rowHeights)}`);

  const rowName = await page.eval(() => document.querySelector('[data-testid="kit-row-waiting"] .hv-row__pick').getAttribute("aria-label"));
  assert.ok(rowName.includes("pi-worker") && rowName.includes("Needs you") && rowName.includes("Copy") === false,
    `the row's accessible name reads label + state: ${rowName}`);
  const meta = await page.eval(() => {
    const el = document.querySelector('[data-testid="kit-row-idle"] .hv-row__meta');
    return { text: el.textContent, title: el.getAttribute("title") };
  });
  assert.ok(meta.text.startsWith("/home/demo") && meta.text.endsWith("app-1") && meta.text.includes("…") && meta.text.length < meta.title.length,
    `a path meta is truncated in the middle, not at the end: ${JSON.stringify(meta)}`);

  // Actions stay quiet until hover; the selected row keeps them up.
  const actionState = () => page.eval(() => {
    const row = document.querySelector('[data-testid="kit-row-waiting"]');
    const action = row.querySelector(".hv-row__action");
    const selected = document.querySelector('[data-testid="kit-row-selected"] .hv-row__action');
    return {
      hover: getComputedStyle(row.querySelector(".hv-row__actions")).opacity,
      actionRect: action.getBoundingClientRect().width > 0,
      selectedOpacity: getComputedStyle(selected.closest(".hv-row__actions")).opacity,
    };
  });
  assert.equal((await actionState()).hover, "0", "actions are hidden while the row rests");
  assert.equal((await actionState()).selectedOpacity, "1", "the selected row keeps its actions visible");
  const rowBox = await page.eval(() => {
    const r = document.querySelector('[data-testid="kit-row-waiting"]').getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  await page.hover(rowBox);
  await page.until(() => getComputedStyle(document.querySelector('[data-testid="kit-row-waiting"] .hv-row__actions')).opacity === "1", "hovering the row shows its actions");

  // Section header + hairline, status pill 28, segmented wiring.
  const head = await page.eval(() => {
    const el = document.querySelector('[data-testid="kit-sechead"]');
    return { tag: el.querySelector("h2,h3")?.tagName, text: el.querySelector("h2,h3").textContent, rule: el.querySelector(".ui-sepc") != null };
  });
  assert.equal(head.tag, "H2", "the section header is a real heading");
  assert.equal(head.text.trim(), "Panes 4", "the heading reads label + count");
  assert.ok(head.rule, "the hairline sits under the heading");

  const pill = await page.eval(() => {
    const el = document.querySelector('[data-testid="kit-pill"]');
    const r = el.getBoundingClientRect();
    return { role: el.getAttribute("role"), text: el.textContent.trim(), h: Math.round(r.height) };
  });
  assert.equal(pill.role, "status", "the pill announces its own changes");
  assert.equal(pill.text, "Needs you 3", "dot + word + count, no mid-dot");
  assert.equal(pill.h, 28, `the pill sits on the 28 px step (got ${pill.h})`);

  const seg = await page.eval(() => {
    const el = document.querySelector('[data-testid="kit-segmented"] [role="tablist"], [data-testid="kit-segmented"] [role="radiogroup"]');
    return {
      role: el.getAttribute("role"), label: el.getAttribute("aria-label"),
      options: el.querySelectorAll("[role='radio'], [role='tab']").length,
      checked: el.querySelector("[aria-selected='true'], [aria-checked='true']")?.textContent ?? "",
    };
  });
  assert.equal(seg.role, "tablist", "a view switch announces itself as tabs");
  assert.equal(seg.label, "Pane view", "the segmented group names itself");
  assert.equal(seg.options, 3, "three segments");
  assert.equal(seg.checked, "Viewport", "the current segment is marked");
  await page.textClick("History");
  const segAfter = await page.eval(() => document.querySelector('[data-testid="kit-segmented"] [aria-selected="true"]')?.textContent ?? "");
  assert.equal(segAfter, "History", "a pick moves the selected segment");
  await page.textClick("Viewport");

  /* Menu: grouped items, danger last, Escape returns the focus. */
  await page.click('[data-testid="kit-menu-open"]');
  await page.until(() => document.activeElement?.matches(".ui-dmc__item"), "the menu focused its first item");
  const menu = await page.eval(() => {
    const items = [...document.querySelectorAll(".ui-dmc__item")];
    return {
      labels: items.map((el) => el.textContent.trim()),
      seps: document.querySelectorAll('.ui-dmc__panel [role="separator"]').length,
      lastDanger: items[items.length - 1].getAttribute("data-danger") === "true",
    };
  });
  assert.deepEqual(menu.labels, ["Split right", "Copy pane ID", "Close pane"], `grouped, danger last: ${JSON.stringify(menu.labels)}`);
  assert.equal(menu.seps, 1, "one separator before the danger block (the group break is the danger break)");
  assert.ok(menu.lastDanger, "the last item is marked danger");
  assert.deepEqual((await audit(page)).contrastFails, [], "the open dropdown adds no dark contrast failure");
  await page.key("\uE00C") // W3C Escape;
  await page.until(() => !document.querySelector(".ui-dmc__panel"), "Escape closed the menu");
  assert.equal(await page.eval(() => document.activeElement?.getAttribute("data-testid")), "kit-menu-open", "the focus is back on the trigger");

  /* Context menu wiring: same groups through context-menu. */
  await page.click('[data-testid="kit-context-target"]');
  await page.eval(() => {
    const target = document.querySelector('[data-testid="kit-context-target"]');
    target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  });
  await page.until(() => document.activeElement?.matches(".ui-ctxc__item"), "pointer-opened context menu focused its first item");
  const ctx = await page.eval(() => [...document.querySelectorAll(".ui-ctxc__item")].map((el) => el.textContent.trim()));
  assert.deepEqual(ctx, ["Rename…", "Close pane"], "the context menu reuses the same grouped shape");
  await page.key("\uE00C");
  await page.until(() => !document.querySelector(".ui-ctxc__panel") && document.activeElement?.dataset.testid === "kit-context-target", "Escape closed the context menu and returned focus");

  /* Dialog ladder: 400/560/900, footer 52, focus inside, Escape back to the opener. */
  const openers = { sm: "kit-dialog-sm-open", md: "kit-dialog-md-open", lg: "kit-dialog-lg-open" };
  for (const [size, width] of [["sm", 400], ["md", 560], ["lg", 900]]) {
    const opener = openers[size];
    // A real pointer press focuses the opener before it opens the dialog; el.click() does not.
    await page.eval((id) => document.querySelector(`[data-testid="${id}"]`).focus(), opener);
    await page.click(`[data-testid="${opener}"]`);
    await page.until((s) => document.querySelector(`dialog[data-testid="kit-dialog-${s}"]`)?.open === true, `the ${size} dialog opened`, 6000, size);
    // The vendor panel enters with a 240 ms scale animation; measure once it has settled.
    await page.until((s, w) => Math.round(document.querySelector(`dialog[data-testid="kit-dialog-${s}"] .ui-dlgc__panel`)?.getBoundingClientRect().width ?? 0) === w, `the ${size} panel settled`, 2000, size, width);
    const got = await page.eval((size) => {
      const dlg = document.querySelector(`dialog[data-testid="kit-dialog-${size}"]`);
      const panel = dlg.querySelector(".ui-dlgc__panel");
      const foot = dlg.querySelector(".ui-dlgc__foot");
      const close = dlg.querySelector(".ui-dlgc__close");
      return {
        w: Math.round(panel.getBoundingClientRect().width),
        head: dlg.querySelector(".ui-dlgc__head").offsetHeight,
        foot: foot.offsetHeight,
        padding: dlg.querySelector(".ui-dlgc__body") ? getComputedStyle(dlg.querySelector(".ui-dlgc__body")).padding : null,
        closeName: close?.getAttribute("aria-label"),
        focused: document.activeElement?.dataset.testid,
        sideFirst: dlg.querySelector(".hv-dialog__side").getBoundingClientRect().right < dlg.querySelector(".hv-dialog__main").getBoundingClientRect().left,
      };
    }, size);
    assert.equal(got.w, width, `the ${size} dialog sits on the ${width} px step (got ${got.w})`);
    assert.equal(got.foot, 52, `the ${size} footer is 52 px (got ${got.foot})`);
    assert.equal(got.closeName, "Close", "the ✕ names itself");
    assert.equal(got.head, 44, "the header is 44 px");
    if (size !== "sm") assert.equal(got.padding, "16px", "the body has a 16 px gutter");
    assert.equal(got.focused, size === "sm" ? "kit-dialog-cancel" : `kit-dialog-${size}-input`, "the first body/footer control has focus");
    assert.ok(got.sideFirst, "the secondary button sits left of the primary");
    await page.key("\uE00C") // W3C Escape;
    await page.until((s) => document.querySelector(`dialog[data-testid="kit-dialog-${s}"]`)?.open !== true, `Escape closed the ${size} dialog`, 6000, size);
    assert.equal(await page.eval(() => document.activeElement?.getAttribute("data-testid")), opener, "the focus returned to the opener");
  }

  await page.eval(() => document.querySelector('[data-testid="kit-dialog-sm-open"]').focus());
  await page.key("\uE007");
  await page.until(() => document.querySelector('[data-testid="kit-dialog-sm"]')?.open, "dialog opened for backdrop check");
  await page.clickAt({ x: 12, y: 12 });
  await page.until(() => !document.querySelector('[data-testid="kit-dialog-sm"]')?.open && document.activeElement?.dataset.testid === "kit-dialog-sm-open", "backdrop closed the dialog and returned focus");

  /* Composer: 32 px box, slash hook, send → aria-busy → sent. */
  const composerBox = await page.eval(() => Math.round(document.querySelector('[data-testid="kit-composer"] .ui-tac__box').getBoundingClientRect().height));
  assert.equal(composerBox, 32, `the composer box is 32 px (got ${composerBox})`);
  const setComposer = (text) => page.eval((text) => {
    const input = document.querySelector('[data-testid="kit-composer"] textarea');
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
    set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, text);
  await setComposer("/run");
  await page.until(() => document.querySelector('[data-testid="kit-composer-slash-count"]').textContent === "1" &&
    document.querySelector('[data-testid="kit-composer-slash-text"]').textContent === "/run", "the slash hook fired");
  await setComposer("");
  await page.until(() => document.querySelector('[data-testid="kit-composer-slash-text"]').textContent === "", "clearing stops the slash");
  await setComposer("run tests");
  await page.click('[data-testid="kit-composer"] .hv-composer__send');
  const busy = await page.eval(() => document.querySelector('[data-testid="kit-composer"]').getAttribute("aria-busy"));
  assert.equal(busy, "true", "the composer is aria-busy while sending");
  await page.until(() => document.querySelector('[data-testid="kit-composer-sent"]').textContent === "1", "the send landed");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="kit-composer"]').getAttribute("aria-busy")), null, "aria-busy clears after the send");
  // The vendor field's ⌘/Ctrl+Enter shortcut still submits through the kit.
  await setComposer("deploy now");
  await page.eval(() => {
    const input = document.querySelector('[data-testid="kit-composer"] textarea');
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true }));
  });
  await page.until(() => document.querySelector('[data-testid="kit-composer-sent"]').textContent === "2", "Ctrl+Enter submitted");

  /* DecisionCard: region + name, three 36 px chips, pick + open session. */
  const decision = await page.eval(() => {
    const el = document.querySelector('[data-testid="kit-decision"]');
    const chips = [...el.querySelectorAll(".hv-decision__opt")];
    return {
      role: el.getAttribute("role"), name: el.getAttribute("aria-labelledby") != null,
      nameText: document.getElementById(el.getAttribute("aria-labelledby"))?.textContent,
      chips: chips.length, chipH: chips.map((c) => Math.round(c.getBoundingClientRect().height)),
      open: el.querySelector(".hv-decision__open")?.textContent,
    };
  });
  assert.equal(decision.role, "region", "the card is a region");
  assert.equal(decision.nameText, "What should I do with the failing test?", "the question names the region");
  assert.equal(decision.chips, 3, "at most three answer chips");
  assert.deepEqual(decision.chipH, [36, 36, 36], `fine chips sit on 36 px: ${JSON.stringify(decision.chipH)}`);
  assert.equal(decision.open, "Open session", "the card offers Open session");
  await page.click('[data-testid="kit-decision"] .hv-decision__opt');
  assert.equal(await page.eval(() => document.querySelector('[data-testid="kit-decision-pick"]').textContent), "rerun", "a chip pick lands");
  await page.click('[data-testid="kit-decision"] .hv-decision__open');
  assert.equal(await page.eval(() => document.querySelector('[data-testid="kit-decision-opened"]').textContent), "session", "Open session lands");

  /* Peek: hover card ≤ 320 wide, click popover opens/closes. */
  const peekBox = await page.eval(() => {
    const r = document.querySelector('[data-testid="kit-peek-hover"]').getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  await page.hover(peekBox);
  await page.until(() => [...document.querySelectorAll(".hv-peek")].some((el) => el.getClientRects().length > 0), "the hover peek opened");
  const peekW = await page.eval(() => Math.round([...document.querySelectorAll(".hv-peek")].find((el) => el.getClientRects().length > 0).getBoundingClientRect().width));
  assert.ok(peekW > 0 && peekW <= 320, `the peek card stays ≤ 320 px (got ${peekW})`);
  await page.key("\uE00C");
  await page.until(() => !document.querySelector(".hv-peek"), "Escape closed the hover peek");
  await page.click('[data-testid="kit-peek-click"]');
  await page.until(() => document.activeElement?.dataset.testid === "kit-peek-control", "click peek focuses the first control");
  await page.key("\uE00C");
  await page.until(() => !document.querySelector(".hv-peek") && document.activeElement?.dataset.testid === "kit-peek-click", "Escape closed the click peek and returned focus");

  /* Toaster: z token, position, polite, 3 s settle + 8 s persist, Undo. */
  const startToast = (tone) => page.eval((tone) => {
    const start = performance.now();
    document.querySelector(`[data-testid="kit-toast-${tone}"]`).click();
    return start;
  }, tone);
  const okStart = await startToast("ok");
  const dangerStart = await startToast("danger");
  await page.click('[data-testid="kit-toast-undo"]');
  await page.until(() => document.querySelectorAll(".hv-toast").length === 3, "three toasts stacked");
  const toaster = await page.eval(() => {
    const el = document.querySelector('[data-testid="kit-toaster"]');
    const r = el.getBoundingClientRect();
    return {
      z: getComputedStyle(el).zIndex,
      token: getComputedStyle(document.documentElement).getPropertyValue("--hv-z-toast").trim(),
      live: el.getAttribute("aria-live"),
      right: Math.round(document.documentElement.clientWidth - r.right),
      bottom: Math.round(900 - r.bottom),
      tones: [...document.querySelectorAll(".hv-toast")].map((tst) => tst.dataset.tone),
      undo: [...document.querySelectorAll(".hv-toast__action")].some((b) => b.textContent === "Undo"),
    };
  });
  assert.equal(toaster.z, toaster.token, `the stack sits on --hv-z-toast (${toaster.z} vs ${toaster.token})`);
  assert.equal(toaster.live, "polite", "the stack is a polite live region");
  assert.ok(Math.abs(toaster.right - 16) <= 2 && Math.abs(toaster.bottom - 16) <= 2, `bottom-right at the 16 px gutter (right ${toaster.right}, bottom ${toaster.bottom})`);
  assert.deepEqual(toaster.tones, ["ok", "danger", "info"], "tones carry their data attribute");
  assert.ok(toaster.undo, "an Undo action is offered");
  await page.click(".hv-toast__action");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="kit-toaster-undo"]').textContent), "1", "Undo fired and dismissed its toast");

  const settleMs = await page.until(() => !document.querySelector('.hv-toast[data-tone="ok"]') && performance.now(), "the ok toast settled", 6000) - okStart;
  assert.ok(settleMs >= 2800 && settleMs <= 4100, `ok expiry ~3 s, got ${settleMs} ms`);
  assert.ok(await page.eval(() => !!document.querySelector('.hv-toast[data-tone="danger"]')), "danger outlives ok");
  const persistMs = await page.until(() => !document.querySelector('.hv-toast[data-tone="danger"]') && performance.now(), "the danger toast expired", 9000) - dangerStart;
  assert.ok(persistMs >= 7800 && persistMs <= 9100, `danger expiry ~8 s, got ${persistMs} ms`);

  /* Icon-only buttons and the contrast/floor audit. */
  await page.click('[data-testid="kit-toast-danger"]');
  const icons = await iconAudit(page);
  assert.ok(icons.iconOnly > 0, "the audit saw icon-only buttons");
  assert.deepEqual(icons.unnamed, [], `every icon-only button names itself: ${JSON.stringify(icons.unnamed)}`);
  /** The FilterMenu: closed, no card; the trigger opens the card at the vendor column's width inside the frame; a pick shows on the trigger; Escape closes and refocuses. */
const filterProbe = async (frame) => {
  const closed = await frame.eval(() => ({ card: !!document.querySelector('[data-testid="kit-filter"] .ui-fmc'), expanded: document.querySelector('[data-testid="kit-filter"] .hv-filter-menu__trigger').getAttribute("aria-expanded") }));
  await frame.click('[data-testid="kit-filter"] .hv-filter-menu__trigger');
  await frame.until(() => document.querySelector('[data-testid="kit-filter"] .ui-fmc')?.getBoundingClientRect().width >= 240, "the filter card opens", 4000);
  const opened = await frame.eval(() => {
    const card = document.querySelector('[data-testid="kit-filter"] .ui-fmc').getBoundingClientRect();
    const trigger = document.querySelector('[data-testid="kit-filter"] .hv-filter-menu__trigger');
    return { width: Math.round(card.width), inside: card.left >= 0 && card.right <= window.innerWidth, expanded: trigger.getAttribute("aria-expanded"), topLayer: !!document.querySelector('[data-testid="kit-filter"] .ui-fmc').closest("[popover]") };
  });
  await frame.eval(() => document.querySelector('[data-testid="kit-filter"] .ui-fmc__group-head').click());
  await frame.eval(() => [...document.querySelectorAll('[data-testid="kit-filter"] .ui-fmc__option')].find((el) => el.textContent.includes("Running"))?.click());
  const picked = await frame.eval(() => ({ count: document.querySelector('[data-testid="kit-filter"] .hv-filter-menu__count')?.textContent ?? null, label: document.querySelector('[data-testid="kit-filter"] .hv-filter-menu__trigger').getAttribute("aria-label") }));
  await frame.key("\uE00C");
  await frame.until(() => !document.querySelector('[data-testid="kit-filter"] .ui-fmc') && document.activeElement?.matches('[data-testid="kit-filter"] .hv-filter-menu__trigger'), "Escape closed the filter card", 4000);
  return { closed, opened, picked, refocused: true };
};
/** The illustrated Empty: the picture fills the vendor's icon cell (not overflowing its 42 px tile, which is dropped) and the sentence follows it. */
const emptyArt = (frame) => frame.eval(() => {
  const root = document.querySelector('[data-testid="kit-empty-art"]');
  const cell = root.querySelector(".ui-estc__icon").getBoundingClientRect();
  const art = root.querySelector(".hv-empty__art").getBoundingClientRect();
  const title = root.querySelector(".ui-estc__title").getBoundingClientRect();
  return { inCell: art.left >= cell.left - 1 && art.right <= cell.right + 1 && art.top >= cell.top - 1 && art.bottom <= cell.bottom + 1,
    cellIsArt: Math.round(cell.width) === Math.round(art.width) && Math.round(cell.height) === Math.round(art.height),
    titleBelowArt: title.top >= art.bottom, tile: getComputedStyle(root.querySelector(".ui-estc__icon")).backgroundColor };
});
const EMPTY_ART = { inCell: true, cellIsArt: true, titleBelowArt: true, tile: "rgba(0, 0, 0, 0)" };
const feedback = (frame) => frame.eval(() => ({
    emptyActions: document.querySelectorAll('[data-testid="kit-empty"] button').length,
    errorParts: document.querySelector('[data-testid="kit-error"]').children.length,
    skeletons: [...document.querySelector('[data-testid="kit-loading"]').children].map((el) => el.offsetHeight),
    spinner: document.querySelector('[data-testid="kit-spinner"]').getAttribute("role"),
    // 22 — ViewSkeleton: one status for the whole view, every shape silent, the Agents shape's three lanes.
    viewSkeleton: (() => {
      const el = document.querySelector('[data-testid="kit-view-skeleton"]');
      return { role: el.getAttribute("role"), busy: el.getAttribute("aria-busy"), view: el.getAttribute("data-view"), named: el.getAttribute("aria-label"),
        shapes: el.querySelectorAll(".ui-sklc").length, lanes: el.querySelectorAll(".hv-vsk__lane").length, loud: [...el.querySelectorAll("[role], button, a, input")].length };
    })(),
    // 23 — CommitList: a listbox of button rows, one open commit, the long subject cut by its own ellipsis.
    commitList: (() => {
      const list = document.querySelector('[data-testid="kit-commit-list"]');
      const rows = [...list.querySelectorAll('[role="option"]')];
      return { role: list.getAttribute("role"), rows: rows.length, selected: rows.filter((row) => row.getAttribute("aria-selected") === "true").length,
        tabStops: rows.filter((row) => row.tabIndex === 0).length, kinds: list.querySelectorAll(".hv-cmt__kind").length, chips: list.querySelectorAll(".hv-cmt__ref").length,
        agent: list.querySelectorAll(".hv-cmt__mark[data-agent]").length, fits: rows.every((row) => row.scrollWidth <= row.clientWidth + 1),
        heights: rows.map((row) => Math.round(row.getBoundingClientRect().height)) };
    })(),
    // 12 — Empty compact: start-aligned, two text lines tall on this column (16 px padding + 2 × 20 px).
    emptyCompact: (() => {
      const root = document.querySelector('[data-testid="kit-empty-compact"]');
      const box = root.getBoundingClientRect();
      const title = root.querySelector(".ui-estc__title").getBoundingClientRect();
      const text = root.querySelector(".ui-estc__text").getBoundingClientRect();
      // Start-aligned, the gloss beside the sentence when the column allows and under it otherwise, and no taller
      // than its own text lines plus 16 px of padding: never the tall centred card of the regular empty state.
      return { start: Math.round(title.left - box.left), after: title.left < text.left || text.top >= title.bottom - 2, height: Math.round(box.height), textLines: Math.round((text.bottom - title.top) / 20) };
    })(),
    // 24 — Crumbs: a named nav; every crumb but the last is a button; the last is the current page, whole on screen.
    // Five crumbs on maxItems 4: one (src) sits behind the …; the other four fit this column at both sizes.
    crumbs: (() => {
      const nav = document.querySelector('[data-testid="kit-crumbs"]');
      const current = nav.querySelector('[aria-current="page"]');
      const label = current.querySelector(".ui-bcrc__label");
      return { tag: nav.tagName.toLowerCase(), label: nav.getAttribute("aria-label"), crumbs: nav.querySelectorAll("button.ui-bcrc__link, .ui-bcrc__current").length,
        buttons: nav.querySelectorAll("button.ui-bcrc__link").length, more: nav.querySelectorAll(".ui-bcrc__more").length, current: current.textContent, tight: nav.hasAttribute("data-tight"),
        whole: label.scrollWidth <= label.clientWidth + 1, overflow: nav.scrollWidth - nav.clientWidth };
    })(),
    pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    nestedButtons: document.querySelectorAll("button button").length,
  }));
  assert.deepEqual(await feedback(page), { emptyActions: 1, errorParts: 3, skeletons: [26, 26, 26], spinner: "status",
    commitList: { role: "listbox", rows: 3, selected: 1, tabStops: 1, kinds: 3, chips: 3, agent: 1, fits: true, heights: [40, 40, 40] },
    emptyCompact: { start: 0, after: true, height: 56, textLines: 2 },
    crumbs: { tag: "nav", label: "Path", crumbs: 4, buttons: 3, more: 1, current: "Row.tsx", tight: false, whole: true, overflow: 0 },
    viewSkeleton: { role: "status", busy: "true", view: "agents", named: "Agents", shapes: 21, lanes: 3, loud: 0 }, pageOverflow: 0, nestedButtons: 0 });
  assert.deepEqual(await emptyArt(page), EMPTY_ART, "the illustration fills the icon cell and the sentence follows it");
  {
    const seen = await filterProbe(page);
    assert.deepEqual(seen.closed, { card: false, expanded: "false" }, "the filter card is not in the DOM until opened");
    assert.equal(seen.opened.inside && seen.opened.expanded === "true" && seen.opened.topLayer, true, `the card opens in the top layer inside the frame: ${JSON.stringify(seen.opened)}`);
    assert.ok(seen.opened.width >= 240, `the card keeps the vendor column's width: ${seen.opened.width}`);
    assert.deepEqual({ count: seen.picked.count, named: /1 active/.test(seen.picked.label ?? "") }, { count: "1", named: true }, `a pick shows on the trigger: ${JSON.stringify(seen.picked)}`);
  }
  const desktopAudit = await audit(page);
  assert.ok(desktopAudit.leaves > 20, "the audit saw the page's text");
  assert.deepEqual(desktopAudit.belowFloor, [], `desktop dark: every text leaf is at least 11 px: ${JSON.stringify(desktopAudit.belowFloor)}`);
  assert.deepEqual(desktopAudit.contrastFails, [], `desktop dark: no contrast failure: ${JSON.stringify(desktopAudit.contrastFails)}`);
  assert.deepEqual((await audit(page, "light")).contrastFails, [], "desktop light: no sampled contrast failure");
  assert.deepEqual(page.err(), [], "no desktop browser errors");
  await page.close();

  /* ---------- Phone 390×740 (?touch=1): coarse density, sheet, phone toaster ---------- */

  const phone = await browser.page(`${origin}/?touch=1`, { width: 390, height: 740 });
  await phone.until(() => !!document.querySelector('[data-testid="kit-row-waiting"]'), "the phone page rendered");
  assert.equal(await phone.eval(() => document.documentElement.dataset.touch), "1", "the touch hook is set");
  const phoneRowHeights = await phone.eval(() => Object.fromEntries(["waiting", "running", "idle", "off", "selected"].map((name) => {
    const el = document.querySelector(`[data-testid="kit-row-${name}"]`);
    const r = el?.getBoundingClientRect();
    return [`row-${name}`, r ? Math.round(r.height) : null];
  })));
  assert.deepEqual(phoneRowHeights, {
    "row-waiting": 40, "row-running": 40, "row-idle": 40, "row-off": 40, "row-selected": 40,
  }, `touch rows sit on the 40 px line: ${JSON.stringify(phoneRowHeights)}`);
  assert.deepEqual(await phone.eval(() => {
    const action = document.querySelector('[data-testid="kit-row-action-rename"]');
    const rect = action.getBoundingClientRect();
    // Both transparent 2 px gutters still hit the selected row's button.
    const x = rect.x + rect.width / 2;
    return { width: rect.width, hits: [rect.top - 1, rect.bottom + 1].map((y) => action.contains(document.elementFromPoint(x, y))) };
  }), { width: 44, hits: [true, true] }, "the selected row action has a 44×44 hit area without growing the 40 px row");
  // Every Row face on the page, by the shared probe (K1): the box stays 40, the hit area is 44.
  assertRowFaces44(await rowFaces(phone, "body"), "kit 390×740: every Row face");

  const phoneChips = await phone.eval(() => [...document.querySelectorAll('[data-testid="kit-decision"] .hv-decision__opt')].map((c) => Math.round(c.getBoundingClientRect().height)));
  assert.deepEqual(phoneChips, [44, 44, 44], `coarse chips hit the 44 px target: ${JSON.stringify(phoneChips)}`);

  const phoneComposer = await phone.eval(() => {
    const box = document.querySelector('[data-testid="kit-composer"] .ui-tac__box').getBoundingClientRect();
    const send = document.querySelector('[data-testid="kit-composer"] .hv-composer__send').getBoundingClientRect();
    const hint = document.querySelector('[data-testid="kit-composer"] .hv-composer__hint');
    return { box: Math.round(box.height), send: Math.round(send.height), hintShown: hint.offsetParent != null };
  });
  assert.equal(phoneComposer.box, 32, `the phone composer stays 32 px (got ${phoneComposer.box})`);
  assert.equal(phoneComposer.send, 44, "phone Send is a 44 px primary target alongside the 32 px field");
  assert.equal(phoneComposer.hintShown, false, "the ⌘↵ hint hides on the phone frame");

  /* The dialog on a phone frame is a bottom sheet via the vendor container query. */
  await phone.click('[data-testid="kit-dialog-sm-open"]');
  await phone.until(() => document.querySelector('dialog[data-testid="kit-dialog-sm"]')?.open === true, "the phone dialog opened");
  await phone.until(() => Math.round(document.querySelector('dialog[data-testid="kit-dialog-sm"] .ui-dlgc__panel')?.getBoundingClientRect().bottom ?? 0) >= 738, "the phone dialog settled");
  const phoneDialog = await phone.eval(() => {
    const panel = document.querySelector('dialog[data-testid="kit-dialog-sm"] .ui-dlgc__panel').getBoundingClientRect();
    return { w: Math.round(panel.width), frame: document.documentElement.clientWidth, bottom: Math.round(panel.bottom) };
  });
  assert.equal(phoneDialog.w, phoneDialog.frame, "the phone dialog spans the layout viewport");
  assert.ok(phoneDialog.bottom >= 738, `the phone dialog docks to the bottom edge (got ${phoneDialog.bottom})`);
  await phone.key("\uE00C") // W3C Escape;
  await phone.until(() => document.querySelector('dialog[data-testid="kit-dialog-sm"]')?.open !== true, "Escape closed the phone dialog");

  /* Sheet: 70dvh, bottom dock, grab handle, focus inside, Escape back. */
  await phone.eval(() => document.querySelector('[data-testid="kit-sheet-open"]').focus());
  await phone.key("\uE007");
  await phone.until(() => document.querySelector('dialog[data-testid="kit-sheet"]')?.open === true, "the sheet opened");
  await phone.until(() => Math.round(document.querySelector('dialog[data-testid="kit-sheet"] .ui-dlgc__panel')?.getBoundingClientRect().bottom ?? 0) === 740, "the sheet docked");
  const sheet = await phone.eval(() => {
    const dlg = document.querySelector('dialog[data-testid="kit-sheet"]');
    const panel = dlg.querySelector(".ui-dlgc__panel");
    const r = panel.getBoundingClientRect();
    return {
      h: Math.round(r.height), bottom: Math.round(r.bottom),
      handle: getComputedStyle(panel, "::before").height,
      focused: dlg.contains(document.activeElement) ? document.activeElement.tagName : null,
    };
  });
  assert.equal(sheet.h, 518, "sheet height = 70dvh of 740");
  assert.equal(sheet.bottom, 740, `the sheet docks to the bottom edge (got ${sheet.bottom})`);
  assert.equal(sheet.handle, "4px", `the grab handle is drawn (got ${sheet.handle})`);
  assert.equal(sheet.focused, "INPUT", "the sheet focuses the first body control");
  await phone.key("\uE00C") // W3C Escape;
  await phone.until(() => !document.querySelector('dialog[data-testid="kit-sheet"]')?.open && document.activeElement?.dataset.testid === "kit-sheet-open", "Escape closed the sheet and returned focus");

  /* The phone toaster sits above the key bar: bottom = 44 + 12. */
  await phone.click('[data-testid="kit-toast-ok"]');
  await phone.until(() => !!document.querySelector(".hv-toast") && !document.querySelector(".hv-toast").getAnimations().some((animation) => animation.playState === "running"), "a phone toast stacked");
  const phoneToaster = await phone.eval(() => {
    const el = document.querySelector('[data-testid="kit-toaster"]');
    const r = el.getBoundingClientRect();
    return { z: getComputedStyle(el).zIndex, bottom: Math.round(740 - r.bottom), left: Math.round(r.left) };
  });
  assert.equal(phoneToaster.z, "500", "the phone stack keeps --hv-z-toast");
  assert.ok(Math.abs(phoneToaster.bottom - 56) <= 2, `above the 44 px key bar + 12 px gap (got ${phoneToaster.bottom})`);
  assert.ok(Math.abs(phoneToaster.left - 12) <= 2, `at the 12 px side gutter (got ${phoneToaster.left})`);

  const phoneIcons = await iconAudit(phone);
  assert.ok(phoneIcons.iconOnly > 0, "the phone audit saw icon-only buttons");
  assert.deepEqual(phoneIcons.unnamed, [], `every phone icon-only button names itself: ${JSON.stringify(phoneIcons.unnamed)}`);
  assert.deepEqual(await feedback(phone), { emptyActions: 1, errorParts: 3, skeletons: [40, 40, 40], spinner: "status",
    viewSkeleton: { role: "status", busy: "true", view: "agents", named: "Agents", shapes: 21, lanes: 3, loud: 0 },
    // On 390 the long row's chips wrap below its meta instead of squeezing the subject: that row is 70, the others 48.
    commitList: { role: "listbox", rows: 3, selected: 1, tabStops: 1, kinds: 3, chips: 3, agent: 1, fits: true, heights: [48, 70, 48] },
    // On 390 the gloss wraps under the sentence and runs to two lines of its own: three text lines, still start-aligned.
    emptyCompact: { start: 0, after: true, height: 76, textLines: 3 },
    crumbs: { tag: "nav", label: "Path", crumbs: 4, buttons: 3, more: 1, current: "Row.tsx", tight: false, whole: true, overflow: 0 }, pageOverflow: 0, nestedButtons: 0 });
  assert.deepEqual(await emptyArt(phone), EMPTY_ART, "phone: the illustration fills the icon cell and the sentence follows it");
  {
    const seen = await filterProbe(phone);
    assert.equal(seen.opened.inside && seen.opened.topLayer, true, `phone: the card opens in the top layer inside the frame: ${JSON.stringify(seen.opened)}`);
    const h = await phone.eval(() => document.querySelector('[data-testid="kit-filter"] .hv-filter-menu__trigger').getBoundingClientRect().height);
    assert.ok(h >= 40, `phone: the filter trigger is a touch target, got ${h}`);
  }
  const phoneAuditData = await audit(phone);
  assert.deepEqual(phoneAuditData.belowFloor, [], `phone dark: every text leaf is at least 11 px: ${JSON.stringify(phoneAuditData.belowFloor)}`);
  assert.deepEqual(phoneAuditData.contrastFails, [], `phone dark: no contrast failure: ${JSON.stringify(phoneAuditData.contrastFails)}`);
  assert.deepEqual((await audit(phone, "light")).contrastFails, [], "phone light: no sampled contrast failure");
  assert.deepEqual(phone.err(), [], "no phone browser errors");
  await phone.close();

  /* ---------- Vietnamese copy: the glossary words through t() ---------- */

  const vi = await browser.page(`${origin}/?lang=vi`, { width: 390, height: 740 });
  await vi.until(() => !!document.querySelector('[data-testid="kit-pill"]'), "the vi page rendered");
  const viCopy = await vi.eval(() => ({
    pill: document.querySelector('[data-testid="kit-pill"]').textContent.trim(),
    placeholder: document.querySelector('[data-testid="kit-composer"] textarea')?.getAttribute("placeholder"),
    send: document.querySelector('[data-testid="kit-composer"] .hv-composer__send').textContent.trim(),
    open: document.querySelector('[data-testid="kit-decision"] .hv-decision__open')?.textContent,
  }));
  assert.equal(viCopy.pill, "Cần bạn 3", `the pill reads the glossary word (got ${viCopy.pill})`);
  assert.equal(viCopy.placeholder, "Soạn cho main…", `the composer placeholder follows §9.1 (got ${viCopy.placeholder})`);
  assert.equal(viCopy.send, "Gửi", `the send button is translated (got ${viCopy.send})`);
  assert.equal(viCopy.open, "Mở phiên", `Open session is translated (got ${viCopy.open})`);
  const viRow = await vi.eval(() => document.querySelector('[data-testid="kit-row-waiting"] .hv-row__pick').getAttribute("aria-label"));
  assert.ok(viRow.includes("Cần bạn"), `the row name uses the vi glossary: ${viRow}`);
  await vi.close();

  console.log(`Firefox ${browser.ver}: kit 1440×900 + 390×740 — rows/skeletons 26/40, pill 28, dialog 400/560/900 (44/16/52 header/pad/footer), Esc/backdrop return focus, sheet ${sheet.h}px, composer fields 32/32 and phone Send ${phoneComposer.send}px, chips 36/44, peek ≤320, toast z=${toaster.z} and ${Math.round(settleMs)}/${Math.round(persistMs)} ms with Undo, phone offset ${phoneToaster.bottom}px; 0 unnamed icon buttons, 0 sampled dark/light contrast failures, 0 horizontal overflow; VI copy passed`);
} finally {
  await browser?.close();
  server.close();
}
