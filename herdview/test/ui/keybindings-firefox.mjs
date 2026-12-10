// node test/ui/keybindings-firefox.mjs <build> [--measure-only]
//
// Slice S2f's browser check: the Settings "Key bindings" section (one section, no duplicated
// labels, ≥ 14 Kbd rows in the four groups, every rebindable action listed with its live chord,
// Change… refusing a browser chord and recording a free one, Reset, "hotkey"/"phím tắt" finding
// the section, the #settings/shortcuts deep link) and the phone Settings surface (the kit Sheet:
// 70dvh, grab handle, modal, one column, the section list first, open ≤ 700 ms, Escape returning focus).
// W-settings (10/12/2026): the touch key row above it keeps the keyboard in the list when a row is
// removed (the focus moves to the row that took its place, kit recipe 25) and when a spare key comes
// back (it lands on the new row).
// Settings v4: the bindings live inside the Keyboard section (id `shortcuts`), under the touch key row.
// --measure-only skips the new-section assertions so the same script measures the base build.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const measureOnly = process.argv[3] === "--measure-only";
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const esc = "\uE00C";
const tui = new FakeBackend("tui");
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Kb fixture" };
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot"
    ? { snapshot: { focused_pane_id: "p", panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane] } }
    : method === "pane.read" ? { text: "$ kb fixture ready" } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "read", loopback: true, token: null });

// Settings v4: one nav list on every frame (the compact dropdown is gone); a section is its nav row.
const NAV_ROWS = ".hv-set4-nav .hv-set4-nav__item[data-section]";
const pickSection = (page, id) => page.eval((section) => {
  const row = document.querySelector(`.hv-set4-nav [data-section="${section}"]`);
  if (!row) throw new Error(`no section ${section}`);
  row.click();
}, id);
const setQuery = (page, text) => page.eval((value) => {
  const input = document.querySelector('[data-testid="s8-settings-search"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, text);

let browser;
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();
  const measure = {};

  /* ---------- Desktop 1440×900: the Key bindings section ---------- */

  const page = await browser.page(`${origin}/`, { width: 1440, height: 900 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("kb fixture ready"), "workbench drew the pane");
  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings opened");

  measure.sections = await page.eval((sel) => document.querySelectorAll(sel).length, NAV_ROWS);
  measure.keyBindingsSections = await page.eval((sel) => document.querySelectorAll(`${sel}[data-section="shortcuts"]`).length, NAV_ROWS);
  if (measureOnly) {
    // The base build has no Key bindings section: the count is the before side of the table.
    measure.shortcutRows = 0;
    measure.shortcutKbd = 0;
  } else {
    assert.equal(measure.keyBindingsSections, 1, "exactly one Keyboard section in the nav");
    await pickSection(page, "shortcuts");
    await page.until(() => !!document.querySelector('[data-testid="s8-kb-section"]'), "the Key bindings page opened", 4000);

  const kb = await page.eval(() => {
    const groups = [...document.querySelectorAll(".hv-s8-kb-group")].map((group) => ({
      id: group.dataset.group,
      label: group.querySelector(".hv-sechead__text")?.textContent ?? "",
      rows: group.querySelectorAll(".hv-s8-kb-row").length,
    }));
    const rows = [...document.querySelectorAll(".hv-s8-kb-row")];
    return {
      groups,
      rows: rows.length,
      kbd: document.querySelectorAll(".hv-s8-kb-row kbd").length,
      bound: rows.filter((row) => row.dataset.bound).map((row) => ({
        id: row.dataset.id,
        bound: row.dataset.bound,
        chord: row.querySelector(".hv-s8-kb-chord")?.textContent ?? "",
      })),
      // The content column repeats no section row, and no action label appears twice.
      mainSectionRows: document.querySelectorAll(".hv-set4-main .hv-set4-nav__item").length,
      duplicateLabels: rows.length - new Set(rows.map((row) => row.querySelector(".hv-s8-kb-label")?.textContent)).size,
    };
  });
  measure.shortcutRows = kb.rows;
  measure.shortcutKbd = kb.kbd;
  if (!measureOnly) {
    assert.ok(kb.rows >= 14, `at least 14 shortcut rows, got ${kb.rows}`);
    assert.ok(kb.kbd >= 14, `at least 14 Kbd chips, got ${kb.kbd}`);
    assert.equal(kb.groups.length, 4, "the four groups");
    assert.deepEqual(kb.groups.map((group) => group.id), ["global", "terminal", "tabs", "dialogs"], "group order");
    assert.deepEqual(kb.groups.map((group) => group.label), ["Global", "Terminal", "Tabs and splits", "Dialogs"], "group labels");
    for (const group of kb.groups) {
      assert.ok(group.rows >= 2 && group.rows <= 12, `${group.id}: 2–12 rows, got ${group.rows}`);
    }
    const bound = new Map(kb.bound.map((row) => [row.bound, row]));
    assert.deepEqual([...bound.keys()].sort(), ["input.settings", "pane.next", "pane.previous"], "every rebindable action has a row");
    const next = bound.get("pane.next")?.chord.toLowerCase() ?? "";
    assert.ok(next.includes("ctrl") && next.includes("b") && next.includes("n"), `pane.next shows its live chord (got ${next})`);
    assert.equal(bound.get("input.settings")?.chord, "Not set", "an action with no default reads Not set");
    assert.equal(kb.mainSectionRows, 0, "the content column repeats no section row from the nav");
    assert.equal(kb.duplicateLabels, 0, "no duplicate action label");
  }

  if (!measureOnly) {
    /* Change… refuses a browser chord, records a free one, and the row follows; Reset restores it. */
    await page.click('[data-testid="s8-kb-change-pane.next"]');
    await page.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "w", ctrlKey: true, bubbles: true, cancelable: true })));
    await page.until(() => /browser or the OS/.test(document.querySelector('[data-testid="s8-kb-note"]')?.dataset.note ?? ""), "the refusal note", 4000);
    await page.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", ctrlKey: true, altKey: true, bubbles: true, cancelable: true })));
    await page.until(() => JSON.parse(localStorage.getItem("herdview.pref.s3.bindings") ?? "[]").includes("pane.next=ctrl alt j"), "the recorded chord is stored", 4000);
    const recorded = await page.eval(() => document.querySelector('[data-testid="s8-kb-chord-pane.next"]')?.textContent.toLowerCase() ?? "");
    assert.ok(recorded.includes("alt") && recorded.includes("j"), `the row shows the new chord (got ${recorded})`);
    await page.click('[data-testid="s8-kb-reset-pane.next"]');
    await page.until(() => JSON.parse(localStorage.getItem("herdview.pref.s3.bindings") ?? "[]").includes("pane.next=ctrl b n"), "Reset restores the shipped chord", 4000);

    /* The touch key row above the bindings takes and gives rows back with the keyboard in place
       (kit recipe 25, measured 10/12/2026: before this the focus fell to <body> and the next Tab
       started over at the top of the dialog). */
    const rowFocus = () => page.eval(() => {
      const el = document.activeElement;
      const row = el?.closest(".hv-set4-keys > li");
      return {
        inRow: Boolean(row),
        index: row ? [...row.parentElement.children].indexOf(row) : null,
        indexAttr: row ? [...document.querySelectorAll(".hv-set4-keys > li")].indexOf(row) : null,
        name: el?.getAttribute("aria-label") ?? null,
        rows: document.querySelectorAll(".hv-set4-keys > li").length,
      };
    });
    const dropSecondKey = () => page.eval(() => {
      const row = document.querySelectorAll(".hv-set4-keys > li")[1];
      const remove = row?.querySelector('button[aria-label^="Remove"]');
      remove.focus();
      remove.click();
    });
    const startRows = (await rowFocus()).rows;
    await dropSecondKey();
    await page.until((count) => document.querySelectorAll(".hv-set4-keys > li").length === count, "the key row lost one row", 4000, startRows - 1);
    const afterDrop = await rowFocus();
    assert.equal(afterDrop.inRow, true, "removing a key leaves the focus in the key row, not on <body>");
    assert.equal(afterDrop.index, 1, "it lands on the row that moved up into the removed row's place");
    assert.match(afterDrop.name ?? "", /^Remove /, "and on that row's own remove button, so the next press takes the next key");
    // Adding a key back from the spare chips moves the focus to the row that appeared.
    await page.eval(() => {
      const add = document.querySelector('[data-testid^="set4-key-add-"]');
      add.focus();
      add.click();
    });
    await page.until((count) => document.querySelectorAll(".hv-set4-keys > li").length === count, "the key came back", 4000, startRows);
    const afterAdd = await rowFocus();
    assert.equal(afterAdd.inRow, true, "an added key is where the focus goes");
    assert.equal(afterAdd.indexAttr, startRows - 1, "the focus follows the new row to the end of the row");
    // Put the row back the way it shipped, so the counts below stay the suite's.
    await page.click('[data-testid="set4-keys-reset"]');
    await page.until((count) => document.querySelectorAll(".hv-set4-keys > li").length === count, "Reset restores the shipped row", 4000, startRows);
    measure.keyRowFocus = { rows: startRows, afterDrop, afterAdd: { inRow: afterAdd.inRow, index: afterAdd.indexAttr } };

    /* The section is findable from the Settings search, in both languages' words. */
    for (const word of ["hotkey", "phím tắt"]) {
      await setQuery(page, word);
      await page.until((sel) => {
        const ids = [...document.querySelectorAll(sel)].map((el) => el.dataset.section);
        return ids.length === 1 && ids[0] === "shortcuts";
      }, `"${word}" finds the Keyboard section`, 4000, NAV_ROWS);
    }
    await setQuery(page, "");

    /* The deep link opens the section directly. */
    await page.key(esc);
    await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "settings closed");
    await page.eval(() => { location.hash = "#settings/shortcuts"; });
    await page.until(() => !!document.querySelector('[data-testid="s8-kb-section"]'), "the deep link opens the section", 4000);
    assert.equal(await page.eval(() => location.hash), "#settings/shortcuts", "the address bar carries the section");
  }
  }
  assert.deepEqual(page.err(), []);
  await page.close();

  /* ---------- Phone 390×740: Settings is the Sheet ---------- */

  const phone = await browser.page(`${origin}/`, { width: 390, height: 740 });
  await phone.until(() => !!document.querySelector(".xterm-rows"), "phone workbench");
  // The header gear is hidden on a compact phone (phone-compact.css); Settings opens from the host
  // menu, so the clock starts at the menu's Settings item.
  await phone.click('[data-testid="hv-host-menu"] .hv-host-menu__trigger');
  await phone.until(() => [...document.querySelectorAll("button.ui-pmc__item")].some((el) => el.innerText.trim() === "Settings"), "the host menu lists Settings", 4000);
  measure.phoneOpenMs = await phone.eval(async () => {
    const opener = [...document.querySelectorAll("button.ui-pmc__item")].find((el) => el.innerText.trim() === "Settings");
    const t0 = performance.now();
    opener.click();
    await new Promise((done) => {
      const check = () => {
        const dialog = document.querySelector('[data-testid="s8-settings-layer"]');
        if (dialog?.open && dialog.querySelector(".ui-dlgc__panel")?.getClientRects().length) done();
        else requestAnimationFrame(check);
      };
      check();
    });
    return Math.round(performance.now() - t0);
  });
  await phone.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "the sheet content mounted", 4000);
  const sheet = await phone.eval(() => {
    const dialog = document.querySelector('[data-testid="s8-settings-layer"]');
    const panel = dialog?.querySelector(".ui-dlgc__panel");
    const r = panel?.getBoundingClientRect();
    return {
      cls: dialog?.className ?? "",
      modal: !!dialog?.matches(":modal"),
      h: Math.round(r?.height ?? 0),
      bottom: Math.round(r?.bottom ?? 0),
      handle: panel ? getComputedStyle(panel, "::before").height : "none",
      dropdown: !!document.querySelector('[data-testid="s8-settings-sections"]'),
      listRows: document.querySelectorAll(".hv-set4-nav .hv-set4-nav__item[data-section]").length,
      single: getComputedStyle(document.querySelector('[data-testid="s8-settings"]')).gridTemplateColumns.split(" ").length === 1,
      focus: document.activeElement?.dataset.testid ?? null,
    };
  });
  measure.phoneSurface = /hv-sheet/.test(sheet.cls) ? "sheet" : "dialog";
  if (!measureOnly) {
    assert.ok(measure.phoneOpenMs <= 700, `the phone sheet opens within 700 ms (got ${measure.phoneOpenMs} ms)`);
    assert.match(sheet.cls, /hv-sheet/, "Settings is the kit Sheet on a phone");
    assert.equal(sheet.modal, true, "the sheet is a modal layer");
    assert.ok(Math.abs(sheet.h - 518) <= 2, `sheet height 70dvh ± 2 of 740 (got ${sheet.h})`);
    assert.equal(sheet.bottom, 740, `the sheet docks to the bottom edge (got ${sheet.bottom})`);
    assert.equal(sheet.handle, "4px", `the grab handle is drawn (got ${sheet.handle})`);
    assert.equal(sheet.dropdown, false, "no section dropdown any more");
    assert.equal(sheet.listRows, 8, "the sheet opens on the list of every section");
    assert.equal(sheet.single, true, "one column inside the sheet");
    assert.equal(sheet.focus, "s8-settings-search", "the sheet focuses the search");

    /* The section opens from the sheet's list and lists the same registry. */
    await pickSection(phone, "shortcuts");
    await phone.until(() => !!document.querySelector('[data-testid="s8-kb-section"]'), "the Key bindings page inside the sheet", 4000);
    measure.phoneShortcutRows = await phone.eval(() => document.querySelectorAll(".hv-s8-kb-row").length);
    assert.equal(measure.phoneShortcutRows, measure.shortcutRows, "the sheet lists the same shortcuts as the desktop");
    await phone.key(esc);
    await phone.until(() => !document.querySelector('[data-testid="s8-settings-layer"]')?.open, "Escape closed the sheet");
    // The opener on a phone is the host menu (its menu closes on the pick), so focus lands back in it.
    assert.equal(await phone.eval(() => !!document.activeElement?.closest('[data-testid="hv-host-menu"]')), true, "Escape returns the focus to the opener");
  }
  assert.deepEqual(phone.err(), []);
  await phone.close();

  console.log(`Firefox ${browser.ver}: Key bindings ${measureOnly ? "measured" : "passed"} — ${JSON.stringify(measure)}`);
} finally {
  await browser?.close();
  bridge.close();
}
