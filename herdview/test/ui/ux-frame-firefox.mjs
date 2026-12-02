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
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

/** One blocked-or-idle agent, so the needs-you chip in the frame can be driven from the test. */
const tui = new FakeBackend("tui");
let agentStatus = "blocked";
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Fixture pane", agent: "pi" };
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: {
    focused_pane_id: "p",
    panes: [{ ...pane, focused: true }],
    agents: [{ ...pane, agent_status: agentStatus }],
    workspaces: [{ workspace_id: "w", label: "Fixture" }],
    tabs: [{ ...pane, label: "Fixture" }],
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
  const band = document.querySelector('.hv-pane-toolbar');
  return {
    tabs: height('.hv-s5-tabstrip'), band: height('.hv-pane-toolbar'),
    wrap: getComputedStyle(band).flexWrap,
    keys: height('.hv-keybar'), rows: document.querySelectorAll('.hv-keybar__row').length,
    scrollbar: scroll ? getComputedStyle(scroll).scrollbarWidth : null,
    keyHeight: height('.hv-keybar .hv-key'), coarse: matchMedia('(pointer: coarse)').matches,
    status: height('.hv-s5-statusbar'), chip: height('.hv-s5-statusbar-min'),
    terminal: Math.round(height('.hv-term-body') * 10) / 10,
    pills: document.querySelectorAll('.hv-workbench-header .hv-header-pill, .hv-workbench-header .ui-bdgc').length,
    bandButtons: [...band.querySelectorAll('.hv-pane-toolbar-tools button, .ui-segc__opt')].filter((b) => b.getClientRects().length > 0).map((b) => b.getAttribute('aria-label') || b.textContent.trim()),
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
    const bands = '.hv-workbench-header, .hv-s5-tabstrip, .hv-pane-toolbar, .hv-keybar__row, .hv-s5-footer';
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
const openPaneMenu = (page) => page.click('[data-testid="pane-actions"]');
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
    if (el.disabled || el.getClientRects().length === 0) continue;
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
    assert.equal(withChip.height, 44, `${name}: the frame is exactly 44 px with the chip, got ${JSON.stringify(withChip)}`);
    assert.equal(withChip.token, "44px", `${name}: the frame reads the --hv-frame token`);
    const shell = await page.eval(measureShell);
    approx(shell.tabs, shell.coarse ? 44 : 28, `${name} tab strip`);
    // The pane band is the signed-off terminal's (hv/redesign-apply keeps it): its toolbar wraps to its content,
    // 37 px on a fine pointer and 93 px on a 390 phone, not the shell's fixed 40/44 px band.
    approx(shell.band, shell.coarse ? 93 : 37, `${name} pane band`);
    assert.equal(shell.wrap, 'wrap');  // …and wraps as its content needs (the shell's band is nowrap)
    assert.equal(shell.pills, 1);
    assert.ok(shell.bandButtons.every(Boolean), 'every pane band button has a name');
    const unnamedIcons = await page.eval(() => [...document.querySelectorAll('.hv-pane-toolbar button, .hv-s5-tabstrip button, .hv-keybar__row button, .hv-workbench-header button, .hv-s5-footer button')]
      .filter((b) => b.getClientRects().length > 0 && !b.textContent.trim() && !b.hasAttribute('aria-label')).map((b) => b.className));
    assert.deepEqual(unnamedIcons, [], 'visible icon-only buttons in S1b bands have aria-label');
    if (compact) {
      approx(shell.chip, 20, 'folded status chip');
      assert.equal(shell.status, 0);
      assert.deepEqual(shell.bandButtons, ['Reading tools', 'Find in pane', 'Pane actions']);
      await checkKeys(page, 44, shell.coarse ? 44 : 36);
      checkTerminal(shell.terminal, 444, '390×740');
      if (shell.coarse) assert.deepEqual(await chipCorners(page), [true, true, true, true], 'coarse: the folded chip is a 44×44 target around its 20 px face');
      await page.click('.hv-keybar__row [data-key="Ctrl"]');
      await page.until(() => document.querySelector('.hv-keybar__row [data-key="Ctrl"]')?.getAttribute('aria-pressed') === 'true', 'Ctrl reads as held');
      await page.click('.hv-keybar__row [data-key="Esc"]');
      await page.until(() => document.querySelector('.hv-keybar__row [data-key="Ctrl"]')?.getAttribute('aria-pressed') === 'false', 'Esc consumes held Ctrl');
    } else {
      approx(shell.status, 22, 'desktop status bar');
    }
    if (shell.coarse && shell.status > 0) assert.equal(await page.eval(() => document.querySelector('.hv-s5-statusbar > .hv-s5-statusbar-fold')?.getBoundingClientRect().width), 44, 'coarse: the open status line widens its fold control to 44');
    console.log(`S1b ${size.width}×${size.height}: ${JSON.stringify(shell)}`);
    await auditTargets(page, `${size.width}×${size.height}`);
    await openPaneMenu(page);
    const actions = await page.eval(() => {
      const menu = document.querySelector('.hv-pane-toolbar .hv-shell-menu [role="menu"]');
      return {
        sections: [...menu.querySelectorAll(':scope > [role="menuitem"]')].map((row) => row.querySelector('.ui-dmc__text').textContent),
        separators: menu.querySelectorAll('[role="separator"]').length,
        danger: [...menu.querySelectorAll('[role="menuitem"]')].at(-1).hasAttribute('data-danger'),
        rowHeights: [...menu.querySelectorAll('[role="menuitem"]')].map((row) => row.offsetHeight),
        focus: document.activeElement.matches('[role="menuitem"]'),
      };
    });
    assert.deepEqual(actions.sections, ['Copy', 'Refresh', 'Rename…', 'Reading and input', 'Options on this device', 'Split and zoom', 'Close pane']);
    assert.equal(actions.separators, 2);
    assert.equal(actions.danger, true);
    assert.ok(actions.rowHeights.every((h) => shell.coarse ? h === 44 : h >= 32 && h <= 36));
    assert.equal(actions.focus, true);
    for (const [group, labels] of [
      ['Copy', ['Copy pane ID', 'Copy path', ...(compact ? ['Copy visible output'] : [])]],
      ['Options on this device', ['Mute this pane here', 'Lock']],
      ['Split and zoom', ['Zoom', 'Split right', 'Split down']],
    ]) {
      await pick(page, group);
      await page.until(() => document.activeElement.matches('[role="menuitem"]') && !!document.activeElement.closest('.ui-dmc__panel[data-sub]'), `${group} focuses its submenu`);
      const children = await page.eval(() => [...document.activeElement.closest('[role="menu"]').querySelectorAll(':scope > [role="menuitem"]')]
        .map((row) => ({ label: row.querySelector('.ui-dmc__text').textContent, height: row.offsetHeight })));
      assert.deepEqual(children.map(({ label }) => label), labels);
      assert.ok(children.every(({ height }) => shell.coarse ? height === 44 : height >= 32 && height <= 36));
      await page.key('\uE00C');
      await page.until((label) => document.activeElement.querySelector('.ui-dmc__text')?.textContent === label, `Esc returns to ${group}`, 6000, group);
    }
    await page.key('\uE00C');
    await page.until(() => document.activeElement === document.querySelector('.hv-pane-toolbar [data-testid="pane-actions"]') && !document.querySelector('.hv-pane-toolbar .hv-shell-menu'), 'Esc restores the pane trigger');
    await openPaneMenu(page);
    await pick(page, 'Close pane');
    await page.until(() => document.activeElement.closest('dialog[open]') && document.activeElement.textContent.trim() === 'Cancel', 'close confirmation starts on Cancel');
    await page.key('\uE00C');
    await page.until(() => !document.querySelector('dialog[open]') && document.activeElement.matches('.hv-pane-toolbar [data-testid="pane-actions"]') && getComputedStyle(document.documentElement).overflowX === 'clip', 'Esc cancels close, restores the trigger and releases scroll lock');
    assert.ok(!tui.rpcCalls.some(({ method }) => method === 'pane.close'), 'opening and cancelling close sends no close');
    if (compact) {
      await openPaneMenu(page);
      await pick(page, 'Reading and input');
      await pick(page, 'History (600)');
      await page.until(() => !document.querySelector('.hv-pane-toolbar .hv-shell-menu'), 'selecting History closes overflow');
      await openPaneMenu(page);
      await pick(page, 'Reading and input');
      assert.equal(await page.eval(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((row) => row.textContent === 'History (600)')?.getAttribute('aria-checked')), 'true');
      await pick(page, 'Viewport');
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
      // §2.1: settings and ⋮ are 44×44 targets on the phone; icons keep their size.
      for (const selector of ['[data-testid="s8-settings-open"]', '[aria-label="Herdview menu"]']) {
        const target = await page.eval((sel) => {
          const el = document.querySelector(`.hv-workbench-header ${sel}`);
          if (!el) throw new Error(`no ${sel} in the frame`);
          const r = el.getBoundingClientRect();
          return { width: r.width, height: r.height };
        }, selector);
        assert.ok(target.width >= 44 && target.height >= 44, `${name}: the ${selector} control is a ≥44×44 target, got ${JSON.stringify(target)}`);
      }
    }

    // ---- (a) again, chip gone (agent idle): the band must not move a pixel ----
    agentStatus = "idle";
    await refresh(page);
    await page.until(() => ![...document.querySelectorAll(".hv-workbench-header button")].some((b) => /Needs you/.test(b.textContent ?? "")), "the needs-you chip disappears");
    const withoutChip = await page.eval(headerBox);
    assert.equal(withoutChip.height, 44, `${name}: the frame is exactly 44 px without the chip, got ${JSON.stringify(withoutChip)}`);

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
    await page.textClick("Go to Machines", 'dialog[open] [role="option"]');
    await page.until(() => !!document.querySelector('main section[aria-label="Machines"]'), "machines view");
    await page.until(() => !document.querySelector("dialog[open]"), "the palette dialog closed");
    await assertNoOverflow("the machines view");

    await page.click('[data-testid="s8-settings-open"]');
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
    assert.equal(at48.height, 48, `${name}: ux.frame=48 renders a 48 px frame after reload, got ${JSON.stringify(at48)}`);
    assert.equal(at48.token, "48px", `${name}: the token follows the pref`);
    const overflow48 = await page.eval(overflowState);
    assert.ok(overflow48.scrollWidth <= overflow48.innerWidth, `${name}: still no horizontal overflow at 48`);
    await page.eval(() => localStorage.removeItem("herdview.pref.ux.frame"));

    assert.deepEqual(page.err(), [], `${name}: no console errors`);
    await page.close();
  }

  agentStatus = 'blocked';
  for (const [width, height] of [[844, 390], [640, 360]]) {
    const landscape = await browser.page(`${origin}/`, { width, height });
    await landscape.until(() => document.querySelector('.xterm-rows')?.textContent.includes('fixture ready'), 'landscape pane drew');
    if (await landscape.eval(() => !!document.querySelector('.hv-keybar__row'))) {
      await openPaneMenu(landscape);
      await pick(landscape, 'Reading and input');
      await pick(landscape, 'Hide prompt bar');
      await landscape.until(() => !document.querySelector('.hv-keybar__row'), 'landscape prompt bar closed');
    }
    const land = await landscape.eval(measureShell);
    approx(land.tabs, 28, 'landscape tabs');
    approx(land.band, 0, 'landscape pane band');
    assert.equal(await landscape.eval(() => document.querySelectorAll('#hv-landscape-pane-actions [data-testid="pane-actions"]').length), 1, 'one selected pane action in header');
    assert.ok(land.terminal >= height * 0.6, `${width}×${height}: closed terminal ${land.terminal}px`);
    await openPaneMenu(landscape);
    await pick(landscape, 'Reading and input');
    await pick(landscape, 'Prompt bar');
    await landscape.until(() => !!document.querySelector('.hv-keybar__row'), 'landscape keybar opened via prompt bar');
    const landKeys = await landscape.eval(measureShell);
    approx(landKeys.keys, 36, 'landscape keybar band');
    assert.equal(landKeys.rows, 1);
    assert.equal(landKeys.scrollbar, 'none');
    assert.ok(landKeys.terminal >= height * 0.6, `${width}×${height}: open terminal ${landKeys.terminal}px`);
    assert.ok(await landscape.eval(() => !!document.querySelector('.hv-keybar__overflow summary') && !!document.querySelector('.hv-keybar__row > [data-key="Enter"]')), 'overflow and Enter remain reachable');
    console.log(`S4 ${width}×${height} closed/open: ${land.terminal}/${landKeys.terminal}px`);
    await auditTargets(landscape, `${width}×${height} with prompt bar open`);
    await landscape.close();
  }
  for (const gap of layoutGaps) console.warn(`S1b open gate: ${gap}`);
  for (const note of bandLimited) console.warn(`S1b band-limited (22 px status line): ${note}`);
  if (process.env.S1B_ACCEPTANCE === '1') assert.deepEqual(layoutGaps, [], 'S1b layout acceptance');

  console.log(`Firefox ${browser.ver}: frame is exactly --hv-frame (44) at both widths with and without the needs-you chip, overflow-x is clip everywhere, no uppercase leaves, every frame control carries the ring, ux.frame=48 moves the band after reload`);
} finally {
  await browser?.close();
  bridge.close();
}
