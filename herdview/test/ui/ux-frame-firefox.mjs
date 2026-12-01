// node test/ui/ux-frame-firefox.mjs /absolute/path/to/private-vite-build
//
// UX2's browser check (SDD 2026-12-01 §2.1/§4 UX2), at 1440×900 and 390×740:
// (a) the frame band is exactly --hv-frame tall (44 px), chip or no chip, status online or not;
// (b) `overflow-x: clip` on html and body, and no horizontal overflow in any view;
// (c) not one rendered text leaf carries `text-transform: uppercase` outside .xterm/Catalog;
// (d) every control inside the frame shows the §2.8 focus ring under :focus-visible;
// (e) `ux.frame = "48"` moves the band to 48 px after a reload.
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
const hasChip = () => [...document.querySelectorAll(".hv-workbench-header button")].some((b) => /Needs you/.test(b.textContent ?? ""));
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
 * Exemptions: `.xterm` (ANSI canvas, not app copy), the Catalog section (§2.9, immutable), and
 * `.hv-s7-row__label` — the chat slice's one uppercase label, owned by UX3 (s7.css:33). Remove
 * that third exemption when UX3 lands; UX2 owns every other leaf and asserts all of them. */
const uppercaseLeaves = () => {
  const skip = (el) => el.closest(".xterm") || el.closest('section[aria-label="Catalog"]') || el.closest(".hv-s7-row__label") || ["STYLE", "SCRIPT", "TITLE", "TEMPLATE"].includes(el.tagName);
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
      await page.until(() => document.querySelector("main")?.innerText.includes("Needs you"), "agents view");
      await assertNoOverflow("the agents view");
      await page.click('[aria-label="Herdview menu"]');
      await page.textClick("Workbench", '[role="menuitem"]');
      await page.click('[aria-label="Herdview menu"]');
      await page.textClick("Command palette…", '[role="menuitem"]');
      await page.textClick("Go to Machines · hosts and connection", '[role="option"]');
    } else {
      await page.textClick("Agents", ".ui-segc__opt");
      await page.until(() => document.querySelector("main")?.innerText.includes("Needs you"), "agents view");
      await assertNoOverflow("the agents view");
      await page.textClick("Workbench", ".ui-segc__opt");
      await page.click('[aria-label="Open command palette"]');
      await page.textClick("Go to Machines · hosts and connection", '[role="option"]');
    }
    await page.until(() => document.querySelector("main")?.innerText.includes("Machines"), "machines view");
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

  console.log(`Firefox ${browser.ver}: frame is exactly --hv-frame (44) at both widths with and without the needs-you chip, overflow-x is clip everywhere, no uppercase leaves, every frame control carries the ring, ux.frame=48 moves the band after reload`);
} finally {
  await browser?.close();
  bridge.close();
}
