// node test/ui/measure-settings-dialog.mjs <build> [--json <out>]
//
// Measurement only (no assertions): what the Settings surface and the three dialogs do today.
//
//   settings.pending   : with the SettingsView chunk held for 1500 ms, what is inside the dialog while it loads
//                        (an empty body? a labelled skeleton? how tall), and does anything jump when it lands
//   settings.geometry  : padding / radius / focus ring of the page and the first row
//   new.geometry       : the New… dialog's padding, radius, focus, footer, and whether a Kbd hint exists
//   diag.scroll        : a long feed scrolls inside the body instead of the page
//   link.geometry      : the Deep link chooser
import { once } from "node:events";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const jsonOut = process.argv[3] === "--json" ? process.argv[4] : null;
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const tui = new FakeBackend("tui");
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Dialog fixture" };
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot"
    ? { snapshot: { focused_pane_id: "p", panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane] } }
    : method === "pane.read" ? { text: "$ dialog fixture ready" } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "act", loopback: true, token: null });
const holdMs = Number(process.env.HV_HOLD_MS || 1500);
const esc = "\uE00C";

let browser;
const measure = {};
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();
  const page = await browser.page(`${origin}/`, { width: 1440, height: 900 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("dialog fixture ready"), "workbench drew the pane");

  /* ---------- Settings: the chunk held, then released ---------- */
  const emit = bridge.server.emit.bind(bridge.server);
  let hold = true;
  bridge.server.emit = (event, ...args) => {
    const [req] = args;
    if (hold && event === "request" && /\/assets\/SettingsView-[^/]+\.js/.test(req?.url ?? "")) {
      setTimeout(() => emit(event, ...args), holdMs);
      return true;
    }
    return emit(event, ...args);
  };
  measure.settingsPending = await page.eval(async () => {
    const opener = document.querySelector('[data-testid="s8-settings-open"]');
    opener.click();
    const t0 = performance.now();
    const first = await new Promise((done) => {
      const check = () => {
        const dialog = document.querySelector('[data-testid="s8-settings-layer"]');
        if (dialog?.open) {
          const body = dialog.querySelector(".ui-dlgc__body");
          const panel = dialog.querySelector(".ui-dlgc__panel");
          done({
            ms: Math.round(performance.now() - t0),
            bodyText: (body?.innerText ?? "").trim().slice(0, 80),
            bodyChildren: body?.children.length ?? 0,
            bodyH: Math.round(body?.getBoundingClientRect().height ?? 0),
            panelH: Math.round(panel?.getBoundingClientRect().height ?? 0),
            skeletons: dialog.querySelectorAll("[data-skel], .ui-skn, [role=status]").length,
            rect: (() => { const r = panel?.getBoundingClientRect(); return r ? { top: Math.round(r.top), left: Math.round(r.left), h: Math.round(r.height), w: Math.round(r.width) } : null; })(),
          });
        } else requestAnimationFrame(check);
      };
      check();
    });
    return first;
  });
  // Once the chunk lands.
  const settledAt = await page.until(() => !!document.querySelector('[data-testid="s8-settings"]') && performance.now(), "settings content landed", 8000);
  measure.settingsPending.settled = await page.eval(() => {
    const panel = document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__panel');
    const body = document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__body');
    const r = panel?.getBoundingClientRect();
    return {
      bodyH: Math.round(body?.getBoundingClientRect().height ?? 0), panelH: Math.round(panel?.getBoundingClientRect().height ?? 0),
      rect: r ? { top: Math.round(r.top), left: Math.round(r.left), h: Math.round(r.height), w: Math.round(r.width) } : null,
      skeletonAtSettle: document.querySelectorAll('[data-testid="s8-settings-layer"] [data-skel], [data-testid="s8-settings-layer"] [role=status]').length,
    };
  });
  measure.settingsPending.settledAtMs = Math.round(settledAt);
  hold = false;

  measure.settingsGeometry = await page.eval(() => {
    const cs = (el) => (el ? getComputedStyle(el) : null);
    const panel = document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__panel');
    const body = document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__body');
    const row = document.querySelector(".hv-setting-row");
    const nav = document.querySelector(".hv-set4-nav__item");
    const pc = cs(panel), bc = cs(body), rc = cs(row), nc = cs(nav);
    return {
      panel: { radius: pc?.borderRadius, pad: pc?.padding, width: Math.round(panel?.getBoundingClientRect().width ?? 0) },
      body: { pad: bc?.padding, radius: bc?.borderRadius, overflowY: bc?.overflowY },
      row: { gap: rc?.gap, pad: rc?.padding, minH: Math.round(row?.getBoundingClientRect().height ?? 0) },
      nav: { minH: Math.round(nav?.getBoundingClientRect().height ?? 0), radius: nc?.borderRadius },
      focusRing: cs(document.querySelector('[data-testid="s8-settings-search"]'))?.outlineColor,
      kbdHints: document.querySelectorAll('[data-testid="s8-settings-layer"] kbd').length,
      focus: document.activeElement?.dataset?.testid ?? document.activeElement?.className ?? null,
    };
  });
  await page.key(esc);
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "settings closed");
  measure.settingsGeometry.focusAfterClose = await page.eval(() => document.activeElement?.dataset?.testid ?? document.activeElement?.tagName.toLowerCase());

  /* ---------- New… dialog ---------- */
  measure.newDialog = {};
  try {
    await page.click('button[aria-label="Herdview menu"]');
    try {
      await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.innerText.trim().startsWith("New terminal or workspace")), "the New item in the app menu", 6000);
    } catch (error) {
      measure.newDialog.items = await page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.innerText.trim()));
      measure.newDialog.triggers = await page.eval(() => [...document.querySelectorAll("button[aria-label]")].map((b) => b.getAttribute("aria-label")).slice(0, 40));
      throw error;
    }
    await page.textClick("New terminal or workspace…", '[role="menuitem"]');
    await page.until(() => !!document.querySelector('dialog[data-testid="hv-new-dialog"]'), "the New dialog opened", 6000);
    await page.until(() => !!document.querySelector('dialog[open] [data-testid="hv-new-kind"] [role="radio"]'), "the kind picker", 6000);
    await new Promise((r) => setTimeout(r, 400));
    measure.newDialog.geometry = await page.eval(() => {
      const dialog = document.querySelector('dialog[data-testid="hv-new-dialog"]');
      const panel = dialog?.querySelector(".ui-dlgc__panel");
      const body = dialog?.querySelector(".ui-dlgc__body");
      const foot = dialog?.querySelector(".ui-dlgc__foot");
      const cs = (el) => (el ? getComputedStyle(el) : null);
      return {
        cls: dialog?.className,
        panel: { radius: cs(panel)?.borderRadius, pad: cs(panel)?.padding, w: Math.round(panel?.getBoundingClientRect().width ?? 0) },
        body: { pad: cs(body)?.padding, scrollH: body?.scrollHeight ?? 0, clientH: body?.clientHeight ?? 0, overflowY: cs(body)?.overflowY },
        foot: { h: Math.round(foot?.getBoundingClientRect().height ?? 0), pad: cs(foot)?.padding },
        kbd: dialog?.querySelectorAll("kbd").length ?? 0,
        // The kit Dialog's own hint row (§5.4, recipe 27's chips), not a sentence that happens to say "Esc".
        hintRows: [...(dialog?.querySelectorAll(".hv-dialog__hint") ?? [])].map((row) => ({
          keys: row.querySelector("kbd .ui-kbdc__keys")?.textContent?.trim() ?? null,
          verb: row.querySelector(":scope > span:not(.ui-kbdc__sr)")?.textContent?.trim() ?? null,
        })),
        focus: document.activeElement?.dataset?.testid ?? document.activeElement?.tagName.toLowerCase(),
      };
    });
    await page.key(esc);
    await page.until(() => !document.querySelector('dialog[data-testid="hv-new-dialog"]'), "the New dialog closed", 6000);
    measure.newDialog.focusAfterClose = await page.eval(() => document.activeElement?.dataset?.testid ?? document.activeElement?.getAttribute?.("aria-label") ?? document.activeElement?.tagName.toLowerCase());
  } catch (error) {
    measure.newDialog.error = error.message;
  }

  /* ---------- Diagnostics: a long feed ---------- */
  try {
    await page.click('button[aria-label="Herdview menu"]');
    await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.innerText.trim().startsWith("Diagnostics")), "the Diagnostics item", 6000);
    await page.textClick("Diagnostics…", '[role="menuitem"]');
    await page.until(() => !!document.querySelector('[data-testid="s3e-diagnostics"]'), "diagnostics opened", 6000);
    measure.diagnostics = await page.eval(() => {
      const dialog = document.querySelector('[data-testid="s3e-diagnostics"]');
      const body = dialog?.querySelector(".ui-dlgc__body");
      const feed = dialog?.querySelector(".max-h-\\[52vh\\]");
      const cs = (el) => (el ? getComputedStyle(el) : null);
      return {
        bodyScroll: { scrollH: body?.scrollHeight ?? 0, clientH: body?.clientHeight ?? 0 },
        feed: { h: Math.round(feed?.getBoundingClientRect().height ?? 0), overflowY: cs(feed)?.overflowY },
        kbd: dialog?.querySelectorAll("kbd").length ?? 0,
        focus: document.activeElement?.dataset?.testid ?? document.activeElement?.tagName.toLowerCase(),
      };
    });
    await page.key(esc);
    await page.until(() => !document.querySelector("dialog[open]"), "diagnostics closed");
  } catch (error) {
    measure.diagnostics = { error: error.message };
  }

  const errs = page.err();
  if (errs.length > 0) measure.pageErrors = errs;
  await page.close();

  console.log(JSON.stringify(measure, null, 2));
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(measure, null, 2));
} catch (error) {
  measure.failure = error.message;
  console.log(JSON.stringify(measure, null, 2));
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(measure, null, 2));
  throw error;
} finally {
  await browser?.close();
  bridge.close();
}
