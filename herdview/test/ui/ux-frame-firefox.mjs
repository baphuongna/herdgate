// node test/ui/ux-frame-firefox.mjs /absolute/path/to/private-vite-build
//
// UX2's browser check (SDD 2026-12-01 §2.1/§4 UX2), at 1440×900 and 390×740:
// (a) the frame band is exactly --hv-frame tall (44 px), chip or no chip, status online or not;
// (b) `overflow-x: clip` on html and body, and no horizontal overflow in any view;
// (c) not one rendered text leaf carries `text-transform: uppercase` outside .xterm/Catalog;
// (d) every control inside the frame shows the §2.8 focus ring under :focus-visible;
// (e) `ux.frame = "48"` moves the band to 48 px after a reload.
// S1b (S1B_ACCEPTANCE=1): the shell grid — 28/40/36 on a fine pointer, 44 everywhere on a coarse one
// (strip, band, strip buttons, band icons, keys); the folded status chip keeps a 20 px face over a
// 44 px target. Terminal-height floors are integration gates (S3a's composer) and only report here.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox, openSettings, PANE_TOOLS, SETTINGS_DOOR, typeText } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

/** One blocked-or-idle agent, so the needs-you chip in the frame can be driven from the test. */
const tui = new FakeBackend("tui");
let agentStatus = "blocked";
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Fixture pane", agent: "pi" };
/** A second tab: the tab ⋯'s Move… and Close tab are disabled while a space holds one tab. */
const other = { workspace_id: "w", tab_id: "t2", pane_id: "p2", label: "Second pane", agent: "none" };
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: {
    focused_pane_id: "p",
    panes: [{ ...pane, focused: true }, { ...other, focused: false }],
    agents: [{ ...pane, agent_status: agentStatus }],
    workspaces: [{ workspace_id: "w", label: "Fixture" }],
    tabs: [{ ...pane, label: "Fixture" }, { ...other }],
    layouts: [{ workspace_id: "w", tab_id: "t", area: { x: 0, y: 0, width: 100, height: 30 }, panes: [{ pane_id: "p", focused: true, rect: { x: 0, y: 0, width: 100, height: 30 } }] }],
  } } : method === "pane.read" ? { text: "$ fixture ready" } : method === "worktree.list" ? { worktrees: [] } : {};
  return rpc(method, params, scope);
};

const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "act", token: null, loopback: true });

/** Refresh through the ⋮ menu — the one refresh affordance both frames share. */
const refresh = async (page) => {
  await page.click('[aria-label="Herdview menu"]');
  await page.textClick("Refresh backends", '[role="menuitem"]');
};
const hasChip = () => !!document.querySelector('.hv-workbench-header .hv-header-pill[aria-label="Needs you 1"]');
const measureShell = () => {
  const height = (selector) => document.querySelector(selector)?.getBoundingClientRect().height ?? 0;
  const row = document.querySelector('.hv-keybar__row');
  const scroll = row?.querySelector('.hv-keybar__scroll');
  // 03/12 (b79f0c1c): the toolbar joined the pane header — one `.hv-pane-header` row per pane holds the
  // tools (Details, reading tools, Find, Copy, one ⋯); on a phone that row is `display: none` and the
  // same tools live in the header slot (#hv-landscape-pane-actions), as the old band did.
  const band = document.querySelector('.hv-pane-header');
  return {
    tabs: height('.hv-s5-tabstrip'), band: height('.hv-pane-header'),
    bandDisplay: band ? getComputedStyle(band).display : null,
    wrap: getComputedStyle(band).flexWrap,
    keys: height('.hv-keybar'), rows: document.querySelectorAll('.hv-keybar__row').length,
    scrollbar: scroll ? getComputedStyle(scroll).scrollbarWidth : null,
    keyHeight: height('.hv-keybar .hv-key'), coarse: matchMedia('(pointer: coarse)').matches,
    status: height('.hv-s5-statusbar'), chip: height('.hv-s5-statusbar-min'),
    terminal: Math.round(height('.hv-term-body') * 10) / 10,
    pills: document.querySelectorAll('.hv-workbench-header .hv-header-pill, .hv-workbench-header .ui-bdgc').length,
    bandButtons: [...(band?.querySelectorAll('.hv-pane-header button') ?? [])].filter((b) => b.getClientRects().length > 0).map((b) => b.getAttribute('aria-label') || b.textContent.trim()),
  };
};
// Report all unmet acceptance gates together, without skipping the legacy frame checks.
const layoutGaps = [];
const bandLimited = [];
/** The thumb target of a control: the box its pointer lands on — its own, or the one a `::before`
 * lends it (the 20 px chip with a 44 px target) — measured by walking out from the centre until the
 * pointer leaves the control. A key inside the keybar's scroll track is measured by its own box (the
 * track's edge clip belongs to the track, and a key scrolled out of it is no target right now). A
 * control marked `data-hit="line"` lives in a fixed hairline row; it is reported, not failed. */
const auditTargets = async (page, frame) => {
  const { undersized, limited, scrolled } = await page.eval(() => {
    if (!matchMedia('(pointer: coarse)').matches) return { undersized: [], limited: [], scrolled: 0 };
    const hitSize = (el) => {
      const r = el.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
      const on = (x, y) => { const hit = document.elementFromPoint(x, y); return hit === el || el.contains(hit); };
      let left = cx, right = cx, top = cy, bottom = cy;
      while (on(left - 1, cy)) left--;
      while (on(right + 1, cy)) right++;
      while (on(cx, top - 1)) top--;
      while (on(cx, bottom + 1)) bottom++;
      return [Math.round((right - left + 1) * 10) / 10, Math.round((bottom - top + 1) * 10) / 10];
    };
    const bands = '.hv-workbench-header, .hv-s5-tabstrip, .hv-pane-header, .hv-keybar__row, .hv-s5-footer';
    let scrolled = 0;
    const rows = [...document.querySelectorAll(bands)].flatMap((band) => [...band.querySelectorAll('button, [role="tab"]')])
      .filter((el) => !el.disabled && el.getClientRects().length > 0)
      .map((el) => {
        const box = el.getBoundingClientRect();
        const track = el.closest('.hv-keybar__scroll');
        if (track) {
          const t = track.getBoundingClientRect();
          if (box.right <= t.left || box.left >= t.right) { scrolled++; return null; }
        }
        return [el.getAttribute('aria-label') ?? el.textContent.trim(), ...(track ? [Math.round(box.width * 10) / 10, Math.round(box.height * 10) / 10] : hitSize(el)), el.dataset.hit ?? ''];
      })
      .filter(Boolean);
    return {
      undersized: rows.filter(([, width, height, hit]) => hit !== 'line' && (width < 44 || height < 44)).map(([label, width, height]) => [label, width, height]),
      limited: rows.filter(([,, , hit]) => hit === 'line').map(([label, width, height]) => [label, width, height]),
      scrolled,
    };
  });
  if (undersized.length) layoutGaps.push(`${frame}: undersized targets ${JSON.stringify(undersized)}`);
  if (limited.length) bandLimited.push(`${frame}: ${JSON.stringify(limited)}`);
  if (scrolled) console.warn(`S1b: ${frame}: ${scrolled} key(s) scrolled out of the key track — not visible, not audited`);
};
/** S1b: the folded chip's 20 px face sits in the middle of a 44 px target: the four corners of that
 * square, 21 px out from the centre, all land on the chip. */
const chipCorners = (page) => page.eval(() => {
  const el = document.querySelector('.hv-s5-statusbar-min .hv-s5-statusbar-fold');
  if (!el) throw new Error('no folded status chip');
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  return [[-21, -21], [21, -21], [-21, 21], [21, 21]].map(([dx, dy]) => document.elementFromPoint(cx + dx, cy + dy) === el);
});
/** Integration gate, report-only here: the terminal's share depends on S3a's 32 px composer. */
const checkTerminal = (height, min, frame) => {
  if (height < min) console.warn(`S1b integration gate (needs S3a's composer): ${frame} terminal ${height}px < ${min}px`);
};
/** The landscape phone keeps one pane ⋯ in the header slot (the 12/03 phone chrome). */
const openPaneMenu = (page) => page.click(PANE_TOOLS.header);
const menuRows = '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';
const pick = (page, text) => page.textClick(text, menuRows);
const approx = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 1, `${label}: ${actual} ≉ ${expected}`);
const checkKeys = async (page, band, key) => {
  const m = await page.eval(measureShell);
  approx(m.keys, band, 'keybar band');
  approx(m.keyHeight, key, 'individual key');
  assert.equal(m.rows, 1, 'one key row');
  assert.equal(m.scrollbar, 'none', 'no scrollbar on the scroll track');
  assert.deepEqual(await page.eval(() => {
    const track = document.querySelector('.hv-keybar__scroll');
    const enter = document.querySelector('.hv-keybar__row > [data-key="Enter"]');
    const right = enter.getBoundingClientRect().right;
    track.scrollLeft = track.scrollWidth;
    const moved = track.scrollLeft > 0;
    const pinned = enter.getBoundingClientRect().right === right;
    track.scrollLeft = 0;
    return { moved, pinned };
  }), { moved: true, pinned: true }, 'key track scrolls; Enter stays put');
};
/** The 12/03 touch row (ba5eeaaf): one thin toolbar row of named keys, no scrollbar, keys ≥ 40 px wide. */
const PHONE_KEYS = ['Esc', 'Control C', 'Tab', 'Ctrl', 'Enter', '←', '↑', '↓', '→', 'PgUp', 'PgDn', 'Home', 'End'];
const checkPhoneKeys = async (page) => {
  const row = await page.eval(() => {
    const el = document.querySelector('.hv-keybar__row[role="toolbar"]');
    if (!el) return null;
    // D02 E3 (06/12/2026): each key is a 44 × 44 cell — hit-tested at its centre and its four corners while
    // it is wholly in view — whose drawn face is still the 18 px pill.
    const rr = el.getBoundingClientRect();
    const keys = [...el.querySelectorAll('button')].filter((b) => b.getClientRects().length > 0).map((b) => {
      const r = b.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      const hit = (dx, dy) => { const at = document.elementFromPoint(x + dx, y + dy); return !!at && b.contains(at); };
      return { name: b.getAttribute('aria-label'), width: r.width, height: r.height, whole: r.x >= rr.x - 0.5 && r.right <= rr.right + 0.5,
        hit: hit(0, 0) && [[-21.5, -21.5], [21.5, -21.5], [-21.5, 21.5], [21.5, 21.5]].every(([dx, dy]) => hit(dx, dy)) };
    });
    return { keys, scrollbar: getComputedStyle(el).scrollbarWidth, height: el.getBoundingClientRect().height };
  });
  assert.ok(row, 'the touch row is drawn');
  assert.deepEqual(row.keys.map(({ name }) => name).slice(0, PHONE_KEYS.length), PHONE_KEYS, 'the touch row lists the 12/03 keys');
  assert.ok(row.keys.slice(0, PHONE_KEYS.length).every(({ width, height }) => width >= 44 && height >= 44), `touch keys are 44×44 cells, got ${JSON.stringify(row.keys)}`);
  assert.ok(row.keys.some((key) => key.whole) && row.keys.filter((key) => key.whole).every((key) => key.hit), `every key wholly in view is hit at its centre and corners: ${JSON.stringify(row.keys)}`);
  assert.equal(row.scrollbar, 'none', 'the touch row shows no scrollbar');
  approx(row.height, 44, 'touch row height (44 px cells; the faces are the 18 px pills)');
  assert.equal(await page.eval(() => document.querySelectorAll('.hv-keybar__row').length), 1, 'one key row');
};
/** The box and the hit box (pointer-walked out from the centre) of each selector's first visible element. */
const hitOf = (selectors) => selectors.map((selector) => {
  const el = [...document.querySelectorAll(selector)].find((node) => node.getClientRects().length > 0);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
  const on = (x, y) => { const hit = document.elementFromPoint(x, y); return hit === el || el.contains(hit); };
  let left = cx, right = cx, top = cy, bottom = cy;
  while (on(left - 1, cy)) left--;
  while (on(right + 1, cy)) right++;
  while (on(cx, top - 1)) top--;
  while (on(cx, bottom + 1)) bottom++;
  return { width: r.width, height: r.height, hitWidth: right - left + 1, hitHeight: bottom - top + 1 };
});
const headerBox = () => {
  const header = document.querySelector(".hv-workbench-header");
  const r = header.getBoundingClientRect();
  return {
    height: r.height,
    token: getComputedStyle(header).getPropertyValue("--hv-frame").trim(),
    cssHeight: getComputedStyle(header).height,
  };
};
/** (b) computed clip on both roots, and no horizontal page overflow. */
const overflowState = () => ({
  html: getComputedStyle(document.documentElement).overflowX,
  body: getComputedStyle(document.body).overflowX,
  scrollWidth: document.scrollingElement.scrollWidth,
  innerWidth: window.innerWidth,
});
/** (c) every rendered text leaf, with the computed transform of its element.
 * Exemptions: `.xterm` (ANSI canvas, not app copy) and the Catalog section (§2.9, immutable). */
const uppercaseLeaves = () => {
  const skip = (el) => el.closest(".xterm") || el.closest('section[aria-label="Catalog"]') || ["STYLE", "SCRIPT", "TITLE", "TEMPLATE"].includes(el.tagName);
  const leaves = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (!node.textContent?.trim()) continue;
    const el = node.parentElement;
    if (!el || skip(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.textTransform === "uppercase") leaves.push({ text: node.textContent.trim().slice(0, 40), tag: el.tagName, cls: String(el.className).slice(0, 60) });
  }
  return leaves;
};
/** (d) every visible button inside the frame: :focus-visible must show the 2 px ring. */
const focusAudit = () => {
  const header = document.querySelector(".hv-workbench-header");
  const out = [];
  for (const el of header.querySelectorAll("button")) {
    // 06/12/2026 (D04): the reading tools' hidden trigger keeps the ⋯'s box in the phone slot; hidden is not visible.
    if (el.disabled || el.getClientRects().length === 0 || getComputedStyle(el).visibility === "hidden") continue;
    el.focus();
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    out.push({
      label: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 24) ?? "button",
      focusVisible: el.matches(":focus-visible"),
      ring: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2,
      color: cs.outlineColor,
      width: Math.round(r.width), height: Math.round(r.height),
    });
    el.blur();
  }
  return out;
};

let browser;
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();

  for (const [name, size, compact] of [["desktop", { width: 1440, height: 900 }, false], ["phone", { width: 390, height: 740 }, true]]) {
    agentStatus = "blocked";
    const page = await browser.page(`${origin}/`, size);
    await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("fixture ready"), "workbench drew the pane");

    // ---- (a) exact frame height, with the needs-you chip present ----
    await page.until(hasChip, "the needs-you chip appears");
    const withChip = await page.eval(headerBox);
    // The 12/03 phone chrome (ba5eeaaf) made the compact header one 2.5 rem row (40 px, 32 px actions).
    // 06/12/2026 (D04): every header control is at least 44 × 44 on a phone, so the band is one --hv-frame
    // again on every frame; it follows the interface size, never a row of its own.
    const frame = 44;
    assert.equal(withChip.height, frame, `${name}: the frame is exactly ${frame} px with the chip, got ${JSON.stringify(withChip)}`);
    assert.equal(withChip.token, "44px", `${name}: the frame reads the --hv-frame token`);
    const shell = await page.eval(measureShell);
    assert.equal(shell.pills, 1);
    const unnamedIcons = await page.eval(() => [...document.querySelectorAll('.hv-pane-header button, .hv-s5-tabstrip button, .hv-keybar__row button, .hv-workbench-header button, .hv-s5-footer button')]
      .filter((b) => b.getClientRects().length > 0 && !b.textContent.trim() && !b.hasAttribute('aria-label')).map((b) => b.className));
    assert.deepEqual(unnamedIcons, [], 'visible icon-only buttons in S1b bands have aria-label');
    if (compact) {
      approx(shell.tabs, 0, 'phone tab strip folds away');
      assert.equal(shell.bandDisplay, 'none', 'phone pane band lives in the header slot');
      approx(shell.band, 0, 'phone pane band leaves no band of its own');
      const slot = await page.eval(() => [...document.querySelectorAll('#hv-landscape-pane-actions button')].filter((b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden').map((b) => b.getAttribute('aria-label')));
      // 06/12/2026 (D04): the header keeps one 44 px ⋯ for the pane; the reading tools are its first row
      // (they open the same popover the button used to).
      assert.deepEqual(slot, ['Pane tools'], 'the header slot holds one pane ⋯');
      await page.click('#hv-landscape-pane-actions button[data-testid="pane-tools"]');
      await page.until(() => !!document.querySelector('[role="menu"] [role="menuitem"]'), 'the pane ⋯ opens');
      assert.equal(await page.eval(() => document.querySelector('[role="menu"] [role="menuitem"]')?.innerText.trim()), 'Reading tools…', "the reading tools are the pane ⋯'s first row");
      await page.key('\uE00C');
      await page.until(() => !document.querySelector('[role="menu"]'), 'the pane ⋯ closed');
      const unnamed = await page.eval(() => [...document.querySelectorAll('.hv-workbench-header button, #hv-landscape-pane-actions button, .hv-keybar__row button')].filter((b) => b.getClientRects().length > 0 && !b.textContent.trim() && !b.hasAttribute('aria-label')).length);
      assert.equal(unnamed, 0, 'phone header and key row icon buttons are named');
      await checkPhoneKeys(page);
      checkTerminal(shell.terminal, 600, '390×740');
      if (shell.coarse) {
        // §10: the needs-you chip and the HostMenu trigger (settings' phone door, §14 A2) are 44 px targets;
        // 06/12/2026 (D04): the phone band is one --hv-frame (44 px), so the vertical hit spans the control.
        const [chip, door] = await page.eval(hitOf, ['.hv-workbench-header .hv-header-pill[aria-label="Needs you 1"]', SETTINGS_DOOR.hostTrigger]);
        for (const [label, target] of [['needs-you chip', chip], ['HostMenu trigger', door]]) {
          assert.ok(target && target.width >= 44 && target.height >= 44 && target.hitWidth >= 44 && target.hitHeight >= 44, `${name}: the ${label} is a ≥44 px target, got ${JSON.stringify(target)}`);
        }
      }
      await page.click('.hv-keybar__row [aria-label="Ctrl"]');
      await page.until(() => document.querySelector('.hv-keybar__row [aria-label="Ctrl"]')?.getAttribute('aria-pressed') === 'true', 'Ctrl reads as held');
      await page.click('.hv-keybar__row [aria-label="Esc"]');
      await page.until(() => document.querySelector('.hv-keybar__row [aria-label="Ctrl"]')?.getAttribute('aria-pressed') !== 'true', 'Esc consumes held Ctrl');
    } else {
      approx(shell.tabs, 28, `${name} tab strip`);
      // The pane header is one row (03/12, b79f0c1c): 37 px on a fine pointer (53 with the touch row's coarse
      // sizing) — the signed-off terminal frame's band height, kept — not the shell's fixed 40/44 px band.
      approx(shell.band, shell.coarse ? 53 : 37, `${name} pane header row`);
      assert.equal(shell.wrap, 'nowrap');  // …and never wraps: what does not fit goes into the ⋯ menu
      assert.deepEqual(shell.bandButtons, ['Details: p', 'Reading tools', 'Find in pane', 'Copy visible output', 'Pane tools', 'Open second terminal side-by-side'], 'the pane header is one row: details, reading tools, Find, Copy, one ⋯, split');
      assert.ok(shell.bandButtons.every(Boolean), 'every pane header button has a name');
      // 03/12 (b79f0c1c): the status bar starts folded on every frame; the 20 px chip is its fold control.
      approx(shell.status, 0, 'desktop status bar starts folded');
      approx(shell.chip, 20, 'desktop status bar fold control');
    }
    if (shell.coarse && shell.status > 0) assert.equal(await page.eval(() => document.querySelector('.hv-s5-statusbar > .hv-s5-statusbar-fold')?.getBoundingClientRect().width), 44, 'coarse: the open status line widens its fold control to 44');
    console.log(`S1b ${size.width}×${size.height}: ${JSON.stringify(shell)}`);
    await auditTargets(page, `${size.width}×${size.height}`);
    if (compact) {
      // The signed-off terminal frame (12/01) has no pane ⋯ on a fine pointer: the band's tools are direct buttons and
      // the tab strip's ⋯ owns rename/split/move/close (checked below on the desktop frame). A phone keeps one ⋯ in the
      // header slot — the frozen frame's own groups, then the pane header's actions — and no tab strip.
      // 06/12/2026 (D04): the reading tools' button is not drawn in the slot — it keeps the ⋯'s own box,
      // hidden, as the anchor its popover drops from — so it is the ⋯'s first row there.
      const direct = await page.eval(() => [...document.querySelectorAll('.hv-pane-toolbar button, #hv-landscape-pane-actions button')].filter((b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden').map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()));
      assert.deepEqual(direct, ['Pane tools']);
      assert.equal(await page.eval(() => [...document.querySelectorAll('.hv-s5-tabstrip button[aria-label="Tab actions"]')].some((b) => b.getClientRects().length > 0)), false, `${name}: no tab ⋯ on a phone`);
      await page.click(PANE_TOOLS.header);
      await page.until(() => !!document.querySelector('#hv-landscape-pane-actions [role="menu"] [role="menuitem"]'), 'the pane ⋯ opens');
      await page.eval(() => Promise.allSettled(document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)));
      const menu = await page.eval(() => ({
        rows: [...document.querySelectorAll('#hv-landscape-pane-actions [role="menu"] [role="menuitem"], #hv-landscape-pane-actions [role="menu"] [role="menuitemradio"]')].map((row) => row.textContent.trim()),
        focus: document.activeElement.matches('[role="menuitem"], [role="menuitemradio"]'),
        rowHeights: [...document.querySelectorAll('#hv-landscape-pane-actions [role="menu"] [role="menuitem"], #hv-landscape-pane-actions [role="menu"] [role="menuitemradio"]')].map((row) => row.offsetHeight),
      }));
      assert.deepEqual(menu.rows.slice(0, 8), ['Reading tools…', 'Viewport', 'History (600)', 'Find in pane', 'Copy visible output', 'Re-read pane', 'Keyboard', 'Show prompt bar'], `${name}: the reading tools lead the pane ⋯, then the frame's own groups`);
      assert.equal(menu.rows.at(-1), 'Close pane', `${name}: Close pane closes the pane ⋯`);
      assert.equal(menu.focus, true, `${name}: the pane ⋯ takes focus`);
      // D04 (e) (06/12/2026): on a touch frame a phone's menu rows are 44 px targets (a mouse keeps the desk's rows).
      if (shell.coarse) assert.ok(menu.rowHeights.every((h) => h >= 43.5), `${name}: the pane ⋯ rows are ≥44 px, got ${JSON.stringify(menu.rowHeights)}`);
      await pick(page, 'History (600)');
      await page.until(() => !document.querySelector('#hv-landscape-pane-actions [role="menu"]'), 'selecting History closes the pane ⋯');
      await page.click(PANE_TOOLS.header);
      await page.until(() => !!document.querySelector('#hv-landscape-pane-actions [role="menu"] [role="menuitemradio"]'), 'the pane ⋯ reopens');
      assert.equal(await page.eval(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((row) => row.textContent.trim() === 'History (600)')?.getAttribute('aria-checked')), 'true');
      await pick(page, 'Viewport');
      await page.until(() => !document.querySelector('#hv-landscape-pane-actions [role="menu"]'), 'selecting Viewport closes the pane ⋯');
    } else {
      const direct = await page.eval(() => [...document.querySelectorAll('.hv-pane-header button')].filter((b) => b.getClientRects().length > 0).map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()));
      assert.deepEqual(direct, ['Details: p', 'Reading tools', 'Find in pane', 'Copy visible output', 'Pane tools', 'Open second terminal side-by-side'], `${name}: the pane header's tools are direct buttons plus one ⋯`);
      const closeCalls = () => tui.rpcCalls.filter(({ method }) => method === 'pane.close' || method === 'tab.close').length;
      const closesBefore = closeCalls();
      const openTabMenu = async () => {
        await page.click('.hv-s5-tabstrip button[aria-label="Tab actions"]');
        await page.until(() => document.activeElement.matches('[role="menuitem"]') && document.activeElement.textContent.trim() === 'Rename…', 'the tab ⋯ starts on Rename');
      };
      await openTabMenu();
      const rows = await page.eval(() => [...document.querySelectorAll('.hv-s5-tabstrip [role="menu"] [role="menuitem"]')].map((row) => ({ label: row.textContent.trim(), height: row.offsetHeight, danger: row.hasAttribute('data-danger') })));
      assert.deepEqual(rows.map(({ label }) => label), ['Rename…', 'Split right', 'Split down', 'Move…', 'Close tab']);
      assert.equal(rows.at(-1).danger, true, `${name}: Close tab reads as the danger row`);
      assert.ok(rows.every(({ height }) => height >= 28), `${name}: the tab ⋯ rows are ≥28 px, got ${JSON.stringify(rows.map(({ height }) => height))}`);
      // Move… opens its submenu with → (a click on a hovered trigger closes the submenu again — the vendor menu's rule).
      for (let i = 0; i < 3; i++) await page.key('\uE015');
      await page.until(() => document.activeElement.textContent.trim() === 'Move…' && document.activeElement.getAttribute('aria-disabled') !== 'true', '↓ walks to an enabled Move…');
      await page.key('\uE014');
      await page.until(() => document.activeElement.matches('[role="menuitem"]') && document.activeElement.textContent.trim() === 'Move right' && !!document.activeElement.closest('[role="menu"][id$="-sub-list"]'), '→ moves focus into the Move submenu, on its first enabled row');
      assert.deepEqual(await page.eval(() => [...document.activeElement.closest('[role="menu"]').querySelectorAll(':scope > [role="menuitem"]')].map((row) => ({ label: row.textContent.trim(), disabled: row.getAttribute('aria-disabled') === 'true' }))), [{ label: 'Move left', disabled: true }, { label: 'Move right', disabled: false }], 'the first tab can only move right');
      await page.key('\uE00C');
      await page.until(() => document.activeElement.matches('[role="menuitem"]') && document.activeElement.textContent.trim() === 'Move…', 'Esc returns to Move…', 6000);
      await page.key('\uE00C');
      await page.until(() => document.activeElement === document.querySelector('.hv-s5-tabstrip button[aria-label="Tab actions"]') && !document.querySelector('.hv-s5-tabstrip [role="menu"]'), 'Esc restores the tab trigger');
      await openTabMenu();
      await pick(page, 'Close tab');
      await page.until(() => document.activeElement.closest('dialog[open]') && document.activeElement.textContent.trim() === 'Cancel', 'close confirmation starts on Cancel');
      await page.key('\uE00C');
      await page.until(() => !document.querySelector('dialog[open]') && document.activeElement === document.querySelector('.hv-s5-tabstrip button[aria-label="Tab actions"]') && getComputedStyle(document.documentElement).overflowX === 'clip', 'Esc cancels close, restores the trigger and releases scroll lock');
      assert.equal(closeCalls(), closesBefore, `${name}: opening and cancelling close sends no close`);
    }

    // ---- (b) no horizontal overflow in the workbench view ----
    const workbenchOverflow = await page.eval(overflowState);
    assert.equal(workbenchOverflow.html, "clip", `${name}: html overflow-x is clip`);
    assert.equal(workbenchOverflow.body, "clip", `${name}: body overflow-x is clip`);
    assert.ok(workbenchOverflow.scrollWidth <= workbenchOverflow.innerWidth, `${name}: no horizontal overflow, ${JSON.stringify(workbenchOverflow)}`);
    // ---- (c) no uppercase text leaf in the workbench view ----
    assert.deepEqual(await page.eval(uppercaseLeaves), [], `${name}: no uppercase leaves in the workbench view`);

    // ---- (d) the frame controls all carry the focus ring ----
    const ring = await page.eval(focusAudit);
    assert.ok(ring.length >= (compact ? 3 : 5), `${name}: the audit saw the frame controls, got ${JSON.stringify(ring)}`);
    for (const control of ring) {
      assert.equal(control.focusVisible, true, `${name}: ${control.label} matches :focus-visible after focus()`);
      assert.equal(control.ring, true, `${name}: ${control.label} shows the 2 px ring, got ${JSON.stringify(control)}`);
    }
    if (compact) {
      // §2.1: the HostMenu trigger (settings' door on a phone, §14 A2) and ⋮ are 44×44 targets under a coarse pointer
      // (the kit's touch floor), and keep the compact 28 px floor under a fine one; icons keep their size.
      const minTarget = shell.coarse ? 44 : 28;
      for (const selector of [SETTINGS_DOOR.hostTrigger, '[aria-label="Herdview menu"]']) {
        const target = await page.eval((sel) => {
          const el = document.querySelector(`.hv-workbench-header ${sel}`);
          if (!el) throw new Error(`no ${sel} in the frame`);
          const r = el.getBoundingClientRect();
          return { width: r.width, height: r.height };
        }, selector);
        assert.ok(target.width >= minTarget && target.height >= minTarget, `${name}: the ${selector} control is a ≥${minTarget}×${minTarget} target, got ${JSON.stringify(target)}`);
      }
      // The card's items are the menu a thumb walks: each one a touch row.
      await page.click(SETTINGS_DOOR.hostTrigger);
      await page.until(() => [...document.querySelectorAll('.hv-host-menu [role="menuitem"]')].some((el) => el.getClientRects().length > 0), "HostMenu card");
      const items = await page.eval(() => [...document.querySelectorAll('.hv-host-menu [role="menuitem"]')].map((el) => ({ label: el.innerText?.trim(), height: el.getBoundingClientRect().height })));
      assert.ok(items.length >= 3, `${name}: the HostMenu card lists its items, got ${JSON.stringify(items)}`);
      for (const item of items) assert.ok(item.height >= minTarget, `${name}: the HostMenu item "${item.label}" is a ≥${minTarget} px target, got ${item.height}`);
      await page.key("\uE00C");
      await page.until(() => ![...document.querySelectorAll('.hv-host-menu [role="menuitem"]')].some((el) => el.getClientRects().length > 0), "HostMenu card closed");
    }

    // ---- (a) again, chip gone (agent idle): the band must not move a pixel ----
    agentStatus = "idle";
    await refresh(page);
    await page.until(() => ![...document.querySelectorAll(".hv-workbench-header button")].some((b) => /Needs you/.test(b.textContent ?? "")), "the needs-you chip disappears");
    const withoutChip = await page.eval(headerBox);
    assert.equal(withoutChip.height, frame, `${name}: the frame is exactly ${frame} px without the chip, got ${JSON.stringify(withoutChip)}`);

    // ---- (b/c) the other views: agents and machines, then settings open over the workbench.
    // While a modal is open the vendored Dialog scroll-lock takes over (`overflow: hidden !important`
    // on <html>, which clips horizontally just the same), so there we assert the *behaviour* —
    // no page-wide horizontal overflow — and demand `clip` again once the last dialog closes. */
    const assertNoOverflow = async (where, dialogOpen = false) => {
      const state = await page.eval(overflowState);
      assert.equal(state.body, "clip", `${name}: body overflow-x is clip in ${where}`);
      if (dialogOpen) {
        assert.ok(["clip", "hidden"].includes(state.html), `${name}: html overflow-x is clip or the dialog scroll lock in ${where}, got ${state.html}`);
      } else {
        assert.equal(state.html, "clip", `${name}: html overflow-x is clip in ${where}`);
      }
      assert.ok(state.scrollWidth <= state.innerWidth, `${name}: no horizontal overflow in ${where}, ${JSON.stringify(state)}`);
      assert.deepEqual(await page.eval(uppercaseLeaves), [], `${name}: no uppercase leaves in ${where}`);
    };
    if (compact) {
      await page.click('[aria-label="Herdview menu"]');
      await page.textClick("Agents", '[role="menuitem"]');
      await page.until(() => !!document.querySelector('section[aria-label="Agents"]'), "agents view");
      await assertNoOverflow("the agents view");
      await page.click('[aria-label="Herdview menu"]');
      await page.textClick("Workbench", '[role="menuitem"]');
      await page.click('[aria-label="Herdview menu"]');
      await page.textClick("Command palette…", '[role="menuitem"]');
    } else {
      await page.textClick("Agents", ".ui-segc__opt");
      await page.until(() => !!document.querySelector('section[aria-label="Agents"]'), "agents view");
      await assertNoOverflow("the agents view");
      await page.textClick("Workbench", ".ui-segc__opt");
      await page.click('[aria-label="Open command palette"]');
    }
    // The empty palette previews a capped Actions group (§8.6); the rest of the views come once something is typed.
    await typeText(page, "Machines");
    await page.textClick("Go to Machines", 'dialog[open] [role="option"]');
    await page.until(() => !!document.querySelector('main section[aria-label="Machines"]'), "machines view");
    await page.until(() => !document.querySelector("dialog[open]"), "the palette dialog closed");
    await assertNoOverflow("the machines view");

    await openSettings(page, { compact });
    await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings opened");
    await assertNoOverflow("open settings", true);
    await page.textClick("Close", "dialog button");
    await page.until(() => !document.querySelector("dialog[open]"), "settings closed");
    await assertNoOverflow("settings closed again");

    // ---- (e) `ux.frame = "48"`: the band moves to 48 px after a reload ----
    await page.eval(() => localStorage.setItem("herdview.pref.ux.frame", JSON.stringify("48")));
    await page.navigate(`${origin}/`);
    await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("fixture ready"), "workbench drew the pane again");
    const at48 = await page.eval(headerBox);
    // 06/12/2026 (D04): the phone band is one --hv-frame too (every control ≥ 44 × 44), so the big-finger
    // preference raises it like every other frame — 4 px more of band for 48 px targets.
    assert.equal(at48.height, 48, `${name}: ux.frame=48 renders a 48 px frame after reload, got ${JSON.stringify(at48)}`);
    assert.equal(at48.token, "48px", `${name}: the token follows the pref`);
    const overflow48 = await page.eval(overflowState);
    assert.ok(overflow48.scrollWidth <= overflow48.innerWidth, `${name}: still no horizontal overflow at 48`);
    await page.eval(() => localStorage.removeItem("herdview.pref.ux.frame"));

    assert.deepEqual(page.err(), [], `${name}: no console errors`);
    await page.close();
  }

  agentStatus = 'blocked';
  // Short wide frames (a phone on its side, a small tablet) keep the desktop frame under the 12/03 chrome: the tab
  // strip, the pane band with its direct tools (the prompt bar behind its "Prompt bar" button), and — under a
  // coarse pointer — the thin touch row. The old landscape slot (`#hv-landscape-pane-actions`) is the phone's only.
  for (const [width, height] of [[844, 390], [640, 360]]) {
    const landscape = await browser.page(`${origin}/`, { width, height });
    await landscape.until(() => document.querySelector('.xterm-rows')?.textContent.includes('fixture ready'), 'landscape pane drew');
    const land = await landscape.eval(measureShell);
    approx(land.tabs, 28, 'landscape tabs');
    assert.equal(land.bandDisplay, 'flex', 'landscape keeps the pane band');
    assert.equal(land.wrap, 'nowrap', 'landscape pane header is one nowrap row');
    assert.equal(await landscape.eval(() => [...document.querySelectorAll('#hv-landscape-pane-actions button')].some((b) => b.getClientRects().length > 0)), false, 'no phone slot in a landscape frame');
    assert.ok(land.terminal >= height * 0.45, `${width}×${height}: terminal ${land.terminal}px keeps at least 45% of the frame`);
    if (land.coarse) await checkPhoneKeys(landscape);
    else { approx(land.keys, 0, 'no key row under a fine pointer'); }
    // 03/12 (b79f0c1c): the prompt bar is a row of the pane ⋯ ("Show prompt bar", then "Hide prompt bar").
    const band = await landscape.eval(() => [...document.querySelectorAll('.hv-pane-header button')].filter((b) => b.getClientRects().length > 0).map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()));
    assert.ok(band.includes('Pane tools'), `${width}×${height}: the pane header keeps one ⋯ — the prompt bar lives behind it, got ${JSON.stringify(band)}`);
    await landscape.click('.hv-pane-header button[data-testid="pane-tools"]');
    await landscape.until(() => !!document.querySelector('[role="menu"] [role="menuitem"]'), 'the pane ⋯ opens');
    await pick(landscape, 'Show prompt bar');
    await landscape.until(() => !!document.querySelector('.hv-terminal-composer'), 'the prompt bar opens from the ⋯');
    await landscape.click('.hv-pane-header button[data-testid="pane-tools"]');
    await landscape.until(() => !!document.querySelector('[role="menu"] [role="menuitem"]'), 'the pane ⋯ reopens');
    await pick(landscape, 'Hide prompt bar');
    await landscape.until(() => !document.querySelector('.hv-terminal-composer'), 'the prompt bar closes again');
    console.log(`S4 ${width}×${height}: terminal ${land.terminal}px, band ${land.band}px, keys ${land.keys}px`);
    await auditTargets(landscape, `${width}×${height} with the band`);
    await landscape.close();
  }
  for (const gap of layoutGaps) console.warn(`S1b open gate: ${gap}`);
  for (const note of bandLimited) console.warn(`S1b band-limited (22 px status line): ${note}`);
  if (process.env.S1B_ACCEPTANCE === '1') assert.deepEqual(layoutGaps, [], 'S1b layout acceptance');

  console.log(`Firefox ${browser.ver}: the frame is exactly --hv-frame (44) on every frame, the phone's one band included, with and without the needs-you chip; overflow-x is clip everywhere, no uppercase leaves, every frame control carries the ring, ux.frame=48 moves the desktop band after reload`);
} finally {
  await browser?.close();
  bridge.close();
}
