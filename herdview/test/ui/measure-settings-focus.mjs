// node test/ui/measure-settings-focus.mjs <build> [--json <out>]
//
// Measurement only (no assertions): what the Settings sections do today when a row is taken away and
// when a control is changed. Reads the same fake backend as keybindings-firefox.mjs. Prints one JSON
// blob so the numbers can go into the report as the "before" column.
//
//   bindings.shape       : how a key binding row takes its chord away (no row removal — measured, not assumed)
//   keys.rowRemoval      : remove a key from the touch key row: where focus lands, is the list still there
//   keys.addRow          : add a spare key back: where focus lands
//   replies.remove       : remove a quick reply tag: where focus lands
//   save.blur            : for a control that writes on change, is there a toast per write, and is the
//                          value already stored before any Save button is pressed (there is none to press)
//   danger.confirm       : what a destructive Data action asks for (a dialog with buttons / a typed name)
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
const esc = "\uE00C";
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const tui = new FakeBackend("tui");
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Focus fixture" };
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot"
    ? { snapshot: { focused_pane_id: "p", panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane] } }
    : method === "pane.read" ? { text: "$ focus fixture ready" } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "read", loopback: true, token: null });

/** Where the focus is now, in a form that survives a page reload of the reasoning. */
const WHERE = () => {
  const el = document.activeElement;
  if (!el || el === document.body) return { at: "body" };
  return {
    at: el.dataset?.testid ?? el.getAttribute("aria-label") ?? el.tagName.toLowerCase(),
    tag: el.tagName.toLowerCase(),
    cls: String(el.className ?? "").slice(0, 60),
    text: (el.innerText ?? "").trim().slice(0, 40),
    inList: Boolean(el.closest("ol, ul, [role=list]")),
    index: el.closest("li") ? [...(el.closest("li")?.parentElement?.children ?? [])].indexOf(el.closest("li")) : null,
  };
};

const pickSection = (page, id) => page.eval((section) => {
  const row = document.querySelector(`.hv-set4-nav [data-section="${section}"]`);
  if (!row) throw new Error(`no section ${section}`);
  row.click();
}, id);

let browser;
const measure = {};
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();
  const page = await browser.page(`${origin}/`, { width: 1440, height: 900 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("focus fixture ready"), "workbench drew the pane");
  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings opened");

  /* ---------- 1a. Key bindings: how a chord is taken away ---------- */
  await pickSection(page, "shortcuts");
  await page.until(() => !!document.querySelector('[data-testid="s8-kb-section"]'), "the Keyboard section opened", 6000);
  measure.bindings = await page.eval(() => {
    const rows = [...document.querySelectorAll(".hv-s8-kb-row")];
    return {
      rows: rows.length,
      // A row has a remove button only if taking a chord away deletes the row; count what the rows offer.
      removeControls: document.querySelectorAll('.hv-s8-kb-row [data-testid^="s8-kb-remove"]').length,
      controls: [...new Set(rows.flatMap((row) => [...row.querySelectorAll("button")].map((b) => b.dataset.testid?.replace(/-(pane\.next|pane\.previous|input\.settings)$/, ""))))],
    };
  });

  /* ---------- 1b. Touch key row: remove a row, then add a spare back ---------- */
  measure.keysRow = await page.eval(() => {
    const list = document.querySelector('[data-testid="set4-keys-list"]');
    return { rows: list?.children.length ?? 0, spare: document.querySelectorAll('[data-testid^="set4-key-add-"]').length };
  });
  // Focus the remove button of the second key and press it, then read where the focus went.
  const removedBefore = measure.keysRow.rows;
  await page.eval(() => {
    const rows = [...document.querySelectorAll('[data-testid="set4-keys-list"] > li')];
    const target = rows[1]?.querySelector('button[aria-label^="Remove"], button[aria-label^="Xoá"]');
    if (!target) throw new Error("no remove button on the second key row");
    target.focus();
    target.click();
  });
  measure.keysRow.afterRemove = { rows: await page.eval(() => document.querySelector('[data-testid="set4-keys-list"]')?.children.length ?? 0), focus: await page.eval(WHERE) };
  measure.keysRow.removedOne = removedBefore - measure.keysRow.afterRemove.rows;
  await page.eval(() => {
    const add = document.querySelector('[data-testid^="set4-key-add-"]');
    add?.focus();
    add?.click();
  });
  measure.keysRow.afterAdd = { rows: await page.eval(() => document.querySelector('[data-testid="set4-keys-list"]')?.children.length ?? 0), focus: await page.eval(WHERE) };

  /* ---------- 1c. Quick replies: remove a tag ---------- */
  await pickSection(page, "replies");
  await page.until(() => !!document.querySelector('[data-testid="set4-replies-field"]'), "the Quick replies section opened", 6000);
  measure.replies = await page.eval(() => {
    const field = document.querySelector('[data-testid="set4-replies-field"]');
    return {
      tags: field?.querySelectorAll(".ui-tagi__tag, [class*='tag']").length ?? 0,
      removeButtons: field?.querySelectorAll("button[aria-label^='Remove'], button[aria-label^='Xoá']").length ?? 0,
      html: (field?.innerHTML ?? "").slice(0, 400),
    };
  });

  // A chip's ✕: where does the focus land (the vendor focuses the field)?
  measure.replies.afterRemove = await page.eval(async () => {
    const chip = [...document.querySelectorAll('[data-testid="set4-replies-field"] .ui-tagc__chip')].find((el) => el.textContent?.trim() !== "yes");
    const btn = chip?.querySelector(".ui-tagc__remove");
    btn?.click();
    await new Promise((done) => setTimeout(done, 60));
    const el = document.activeElement;
    return { at: el?.dataset?.testid ?? el?.className ?? el?.tagName?.toLowerCase(), tag: el?.tagName?.toLowerCase() };
  });

  // A rebindable row: Change… then Reset — the focus stays on the control that was pressed.
  await pickSection(page, "shortcuts");
  await page.until(() => !!document.querySelector('[data-testid="s8-kb-change-pane.next"]'), "the bindings again", 6000);
  await page.eval(() => { const el = document.querySelector('[data-testid="s8-kb-change-pane.next"]'); el.focus(); el.click(); });
  measure.bindings.afterChange = await page.eval(() => ({ at: document.activeElement?.dataset?.testid ?? document.activeElement?.tagName?.toLowerCase(), pressed: document.activeElement?.getAttribute?.("aria-pressed") }));
  await page.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", ctrlKey: true, altKey: true, bubbles: true, cancelable: true })));
  await page.until(() => JSON.parse(localStorage.getItem("herdview.pref.s3.bindings") ?? "[]").includes("pane.next=ctrl alt j"), "the chord is stored", 6000);
  measure.bindings.afterRecord = await page.eval(() => ({ at: document.activeElement?.dataset?.testid ?? document.activeElement?.tagName?.toLowerCase() }));
  await page.eval(() => { const el = document.querySelector('[data-testid="s8-kb-reset-pane.next"]'); el.focus(); el.click(); });
  measure.bindings.afterReset = await page.eval(() => ({ at: document.activeElement?.dataset?.testid ?? document.activeElement?.tagName?.toLowerCase(), toasts: document.querySelectorAll(".hv-toast").length }));

  /* ---------- 3. Save-on-change: a General control, a Toast per write, no Save button ---------- */
  await pickSection(page, "appearance");
  await page.until(() => !!document.querySelector('[data-testid="set4-general-look"]'), "the General section opened", 6000);
  measure.save = await page.eval(() => ({
    saveButtons: [...document.querySelectorAll(".hv-set4-main button")].filter((b) => /^(save|lưu)/i.test((b.innerText ?? "").trim())).length,
    submitButtons: document.querySelectorAll(".hv-set4-main button[type=submit]").length,
    controls: document.querySelectorAll(".hv-setting-row .hv-setting-row__control").length,
  }));
  // Change the theme to dark: is it stored at once, and does anything toast?
  const themeBefore = await page.eval(() => localStorage.getItem("herdview.pref.s8.theme"));
  await page.eval(() => { const el = document.querySelector('[data-testid="s8-theme-light"]'); el.focus(); el.click(); });
  measure.save.theme = {
    htmlAfterClick: await page.eval(() => document.documentElement.dataset.theme),
    storedKeys: await page.eval(() => Object.keys(localStorage).filter((k) => k.startsWith("herdview.pref."))),
    storedAfterClick: await page.eval(() => localStorage.getItem("herdview.pref.s8.theme")),
    before: themeBefore,
    toasts: await page.eval(() => document.querySelectorAll(".hv-toast").length),
  };
  // The danger zone: what does "Reset all" ask for?
  await pickSection(page, "data");
  await page.until(() => !!document.querySelector('[data-testid="set4-data-clean"]'), "the Data section opened", 6000);
  await page.click('[data-testid="s8-prefs-reset"]');
  await page.until(() => !!document.querySelector('[data-testid="set4-data-reset-confirm"]'), "the reset confirm opened", 6000);
  measure.danger = await page.eval(() => {
    const dialog = document.querySelector('[data-testid="set4-data-reset-confirm"]');
    return {
      tag: dialog?.tagName.toLowerCase() ?? null,
      inputs: dialog?.querySelectorAll("input").length ?? 0,
      buttons: [...(dialog?.querySelectorAll("button") ?? [])].map((b) => (b.innerText ?? "").trim()).filter(Boolean),
      text: (dialog?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 200),
    };
  });
  await page.key(esc);
  const errs = page.err();
  await page.close();
  if (errs.length > 0) measure.pageErrors = errs;

  console.log(JSON.stringify(measure, null, 2));
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(measure, null, 2));
} finally {
  await browser?.close();
  bridge.close();
}

