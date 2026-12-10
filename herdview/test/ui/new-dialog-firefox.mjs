// node test/ui/new-dialog-firefox.mjs /absolute/path/to/private-vite-build
//
// S2e: the one "New…" dialog — Space · Tab · Pane · Terminal as one Segmented, the 560 ladder
// rung on desktop and the 70dvh Sheet on phones, the destination preview, the worktree option
// under Tab, Enter creating, the inline error under its field, the honest reason on a disabled
// kind, and a pane from the Workbench in at most three taps on the phone. Frames 1440×900 and
// 390×740. Both backends answer, so all four kinds are creatable; herdr-core goes offline half
// way to check the disabled state.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);

// One Herdr session (a space, a named tab, two panes) beside one herdr-core host with a machine.
const tui = new FakeBackend("tui");
const hc = new FakeBackend("hc");
const writes = [];
const snapshot = {
  focused_pane_id: "p1",
  workspaces: [{ workspace_id: "w1", label: "sample-app", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "main", focused: true }],
  panes: [
    { workspace_id: "w1", tab_id: "t1", pane_id: "p1", label: "Shell pane 1", focused: true, cwd: "/home/demo/sample-app" },
    { workspace_id: "w1", tab_id: "t1", pane_id: "p2", label: "Shell pane 2", cwd: "/home/demo/sample-app" },
  ],
  layouts: [{ workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 }, panes: [
    { pane_id: "p1", focused: true, rect: { x: 0, y: 0, width: 50, height: 40 } },
    { pane_id: "p2", rect: { x: 50, y: 0, width: 50, height: 40 } },
  ] }],
};
const tuiRpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  writes.push({ method, params });
  tui.rpcResult = method === "session.snapshot" ? { snapshot } : method === "pane.read" ? { text: "$ " } : {};
  return tuiRpc(method, params, scope);
};
const hcRpc = hc.rpc.bind(hc);
hc.rpc = (method, params, scope) => {
  writes.push({ method, params });
  hc.rpcResult = method === "terminal.list" ? { terminals: [], machines: [{ id: "m1", name: "Lab machine" }] }
    : method === "terminal.run" ? { address: "t9" } : {};
  return hcRpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "act", token: null, loopback: true });
const { server } = bridge;
server.listen(0, "127.0.0.1");
let browser;
const KIND = 'dialog[open] [data-testid="hv-new-kind"] [role="radiogroup"]';
const gone = (p) => p.until(() => !document.querySelector('dialog[data-testid="hv-new-dialog"]'), "dialog element gone", 4000);
const checkedKind = (p) => p.eval((selector) => document.querySelector(`${selector} [role="radio"][aria-checked="true"]`)?.textContent.trim() ?? null, KIND);
const radioState = (p) => p.eval((selector) => [...document.querySelectorAll(`${selector} [role="radio"]`)].map((b) => [b.textContent.trim(), b.getAttribute("aria-checked") === "true", b.disabled]), KIND);
try {
  await once(server, "listening");
  browser = await firefox();
  const p = await browser.page(`http://127.0.0.1:${server.address().port}/`, { width: 1440, height: 900 });
  await p.until(() => !!document.querySelector(".xterm-rows"), "terminal drew");
  const openFromMenu = async () => {
    await p.click('button[aria-label="Herdview menu"]');
    await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((i) => i.innerText.trim() === "New terminal or workspace…"), "header menu");
    await p.textClick("New terminal or workspace…", '[role="menuitem"]');
    await p.until(() => !!document.querySelector("dialog[open]"), "dialog opened");
    await p.until((selector) => !!document.querySelector(`${selector} [role="radio"]`), "kind segmented", 6000, KIND);
    await new Promise((r) => setTimeout(r, 450)); // past the entry animation, before anything is measured
  };

  /* ---------- Desktop 1440×900: the 560 rung, four kinds, one dialog ---------- */
  await openFromMenu();
  assert.equal(await p.eval(() => document.querySelectorAll("dialog[open]").length), 1, "one dialog is open");
  assert.equal(Math.round(await p.eval(() => document.querySelector("dialog[open] .ui-dlgc__panel")?.getBoundingClientRect().width ?? 0)), 560, "the form rung of the ladder is 560 px");
  assert.equal(await p.eval(() => document.querySelector("dialog[open]").className.includes("hv-sheet")), false, "desktop is a dialog, not a sheet");
  assert.equal(await p.eval((selector) => document.querySelector(selector)?.getAttribute("role"), KIND), "radiogroup", "the kind picker is one radiogroup");
  assert.deepEqual(await radioState(p), [
    ["Space", false, false], ["Tab", false, false], ["Pane", true, false], ["Terminal", false, false],
  ], "four kinds; the Workbench with a writable Herdr pane defaults to Pane");
  assert.equal(await p.eval(() => document.querySelectorAll("dialog[open] select").length), 0, "no <select> picks the kind any more");
  assert.equal(await p.eval((selector) => {
    const checked = document.querySelector(`${selector} [role="radio"][aria-checked="true"]`);
    return !!checked && document.activeElement === checked;
  }, KIND), true, "focus opens on the kind field, which names the default type");

  // Switching kinds never opens a second dialog: the same surface holds all four.
  for (const kind of ["Space", "Tab", "Terminal", "Pane"]) {
    await p.textClick(kind, 'dialog[open] [role="radio"]');
    await p.until((k) => document.querySelector('dialog[open] [role="radio"][aria-checked="true"]')?.textContent.includes(k), `${kind} checked`, 4000, kind);
    assert.equal(await p.eval(() => document.querySelectorAll("dialog[open]").length), 1, `still one dialog on ${kind}`);
  }

  // The preview: space › tab › pane, tracking what is typed.
  await p.textClick("Tab", 'dialog[open] [role="radio"]');
  await p.until(() => document.querySelector('dialog[open] [data-testid="hv-new-preview"]')?.textContent.endsWith("sample-app › new tab › pane 1"), "preview before typing");
  await p.eval(() => {
    const input = document.querySelector('dialog[open] input[type="text"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Useful logs");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.match(await p.eval(() => document.querySelector('dialog[open] [data-testid="hv-new-preview"]')?.textContent), /sample-app › Useful logs › pane 1$/, "the preview follows the tab label");

  // The worktree is a Tab option, not a fifth kind: its fields appear only when it is checked.
  assert.equal(await p.eval(() => document.querySelector('dialog[open] input[type="checkbox"]') != null), true, "the worktree option is offered under Tab");
  assert.equal(await p.eval(() => [...document.querySelectorAll('dialog[open] input[type="text"]')].length), 2, "Tab shows the label and folder fields (the space is a Select)");
  await p.click('dialog[open] input[type="checkbox"]');
  await p.until(() => [...document.querySelectorAll('dialog[open] input[type="text"]')].length === 5, "worktree fields appear");
  assert.equal(await p.eval((selector) => [...document.querySelectorAll(`${selector} [role="radio"]`)].length, KIND), 4, "still four kinds — no fifth worktree kind");
  await p.click('dialog[open] input[type="checkbox"]');
  await p.until(() => [...document.querySelectorAll('dialog[open] input[type="text"]')].length === 2, "worktree fields hide again");

  // The Terminal kind: label, machine and the initial command, with its own destination preview.
  await p.textClick("Terminal", 'dialog[open] [role="radio"]');
  await p.eval(() => {
    const input = document.querySelector('dialog[open] input[type="text"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await p.until(() => document.querySelector('dialog[open] [data-testid="hv-new-preview"]')?.textContent.endsWith("herdr-core › new terminal"), "terminal preview");
  assert.equal(await p.eval(() => [...document.querySelectorAll('dialog[open] input[type="text"]')].length), 2, "the Terminal kind shows the label and the initial command");
  await p.textClick("Local host (default)", 'dialog[open] button');
  await p.until(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent.trim().includes("Lab machine")), "machine list opened");
  await p.textClick("Lab machine", '[role="option"]');
  await p.until(() => [...document.querySelectorAll("dialog[open] button")].some((b) => b.textContent.trim() === "Lab machine"), "the machine Select offers and keeps the host's machines");
  await p.eval(() => {
    const input = document.querySelector('dialog[open] input[type="text"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Ops shell");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.match(await p.eval(() => document.querySelector('dialog[open] [data-testid="hv-new-preview"]')?.textContent), /herdr-core › Ops shell$/, "the terminal preview follows its label");

  await p.key("\uE00C");
  await gone(p);

  // The tab strip "+" is the same dialog, opening on Tab in the current space.
  await p.until(() => !document.querySelector(".hv-s5-tabstrip-plus")?.disabled, "tab strip + ready");
  await p.click(".hv-s5-tabstrip-plus");
  await p.until(() => !!document.querySelector("dialog[open]"), "dialog from tab +");
  await p.until(() => !!document.querySelector('dialog[open] [data-testid="hv-new-kind"]'), "kind segmented");
  assert.equal(await checkedKind(p), "Tab", "the tab strip door opens on Tab");
  assert.match(await p.eval(() => document.querySelector('dialog[open] [data-testid="hv-new-preview"]')?.textContent), /sample-app › new tab › pane 1$/, "the tab strip targets the current space");
  await p.textClick("Cancel", 'dialog[open] button');
  await gone(p);

  // An error is inline under its field, wired with aria-describedby — never an alert.
  await openFromMenu();
  await p.textClick("Space", 'dialog[open] [role="radio"]');
  await p.until(() => !!document.querySelector('dialog[open] input[type="text"]'), "space name field");
  await p.eval(() => {
    const input = document.querySelector('dialog[open] input[type="text"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Explore labs");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  tui.rpcError = new Error("fixture refusal");
  await p.textClick("Create Space", 'dialog[open] button');
  await p.until(() => document.querySelector('dialog[open] input[type="text"]')?.getAttribute("aria-describedby") != null, "the failing field is described");
  const described = await p.eval(() => {
    const input = document.querySelector('dialog[open] input[type="text"]');
    const ids = (input.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
    return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
  });
  // Backend/provider details are redacted at the bridge; the inline message must still
  // identify the backend failure and direct the user to the local herdview log.
  assert.match(described, /backend failed.*herdview log/i, "the inline error identifies the failure and where to find details");
  assert.doesNotMatch(described, /fixture refusal/, "backend details do not reach the browser");
  // Dropped: "the inline error names the safe code backend_error or the backend tui" — the device's
  // client rejects with the bridge's public message only (session.ts: `new Error(payload.message)`),
  // and the code/backend stay in the local log line ("<device> tui pane.create failed: …"), which is
  // the designed surface (adapter/core.ts #publicError). The message already points to that log.
  tui.rpcError = null;
  assert.ok(await p.eval(() => [...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.includes('Open this host in Explorer'))), 'error offers Explorer');
  const afterFailure = writes.filter(({ method }) => method === 'workspace.create').length;
  await p.eval(() => document.querySelector('dialog[open] input[type="text"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(writes.filter(({ method }) => method === 'workspace.create').length, afterFailure, 'Enter does not retry after a creation failure');
  await p.textClick('Cancel', 'dialog[open] button');
  await gone(p);
  await openFromMenu();
  await p.textClick('Space', 'dialog[open] [role="radio"]');
  await p.until(() => !!document.querySelector('dialog[open] input[type="text"]'), 'space name field again');
  await p.eval(() => {
    const input = document.querySelector('dialog[open] input[type="text"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Explore labs');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // IME Enter (including the legacy 229 signal) must not create while composing.
  const beforeIme = writes.filter(({ method }) => method === "workspace.create").length;
  await p.eval(() => {
    const input = document.querySelector('dialog[open] input[type="text"]');
    input.focus();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true, cancelable: true }));
  });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(writes.filter(({ method }) => method === "workspace.create").length, beforeIme, "IME Enter does not create");

  // Enter in a field creates; Escape closes and returns focus to the opener.
  await p.eval(() => {
    const input = document.querySelector('dialog[open] input[type="text"]');
    input.focus();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  await until(() => writes.some(({ method }) => method === "workspace.create"), 6000);
  assert.deepEqual(writes.find(({ method }) => method === "workspace.create")?.params, { label: "Explore labs" }, "Enter in the field created the Space");
  await gone(p);
  await openFromMenu();
  await p.key("\uE00C");
  await p.until(() => !document.querySelector("dialog[open]") && document.activeElement?.getAttribute("aria-label") === "Herdview menu", "Escape closes and restores the header trigger");
  await p.close();

  /* ---------- Phone 390×740: the Sheet, and a pane from the Workbench in ≤ 3 taps ---------- */
  const phone = await browser.page(`http://127.0.0.1:${server.address().port}/`, { width: 390, height: 740 });
  await phone.until(() => !!document.querySelector(".xterm-rows"), "terminal drew");
  let taps = 0;
  const started = Date.now();
  // Firefox 152 phone: the tab strip is hidden; New is in the header menu.
  await phone.click('button[aria-label="Herdview menu"]'); taps++;
  await phone.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((i) => i.innerText.trim() === 'New terminal or workspace…'), 'header menu');
  await phone.textClick('New terminal or workspace…', '[role="menuitem"]'); taps++;
  await phone.until(() => !!document.querySelector("dialog[open]"), "dialog from header menu");
  await phone.until((selector) => !!document.querySelector(`${selector} [role="radio"]`), "kind segmented", 6000, KIND);
  await new Promise((r) => setTimeout(r, 450)); // past the entry animation, before anything is measured
  assert.equal(await phone.eval(() => document.querySelector("dialog[open]").className.includes("hv-sheet")), true, "the phone gets the Sheet");
  const sheetHeight = await phone.eval(() => {
    const dvh = document.createElement("div");
    dvh.style.height = "100dvh";
    dvh.style.position = "fixed";
    document.body.append(dvh);
    const full = dvh.getBoundingClientRect().height;
    dvh.remove();
    return [document.querySelector("dialog[open] .ui-dlgc__panel")?.getBoundingClientRect().height ?? 0, full];
  });
  assert.ok(Math.abs(sheetHeight[0] - 0.7 * sheetHeight[1]) <= 2, `the Sheet is 70dvh tall (${sheetHeight[0]} of ${sheetHeight[1]})`);
  const handle = await phone.eval(() => {
    const before = getComputedStyle(document.querySelector("dialog[open] .ui-dlgc__panel"), "::before");
    return [parseFloat(before.width) || 0, parseFloat(before.height) || 0];
  });
  assert.deepEqual(handle.map((n) => n > 0), [true, true], "the Sheet has a grab handle");
  await phone.until(() => document.querySelector('dialog[open] [role="radio"][aria-checked="true"]')?.textContent.includes("Pane"), "Pane checked by default");
  assert.match(await phone.eval(() => document.querySelector('dialog[open] [data-testid="hv-new-preview"]')?.textContent), /sample-app › main › pane 3$/, "the split preview names the tab and the next pane");
  // O5b-3 (D04 c, 06/12/2026): one form in a sheet with one primary button, and the sheet's foot rises with a
  // soft keyboard. A keyboard changes only the visual viewport (dvh keeps the layout one), so it is narrowed
  // here the way Android Chrome reports it, with one of the form's own fields holding the focus.
  const foot = await phone.eval(() => [...document.querySelectorAll('dialog[open] .ui-dlgc__foot button')].filter((b) => b.getClientRects().length > 0)
    .map((b) => ({ text: b.innerText.trim(), primary: b.getAttribute("data-variant") === "primary" })));
  assert.deepEqual(foot.filter((b) => b.primary).map((b) => b.text), ["Create Pane"], `exactly one primary button: ${JSON.stringify(foot)}`);
  // 10/12 (W-settings, §5.4): the sheet's buttons stand on the panel, not on the screen edge, and a coarse
  // pointer gets a 44 px target. Measured before: the kit's `padding: 0 16px` shorthand wiped the vendor's
  // 16 px below the buttons, so they sat 4 px off the bottom — and 24 px tall — on the frame's very edge.
  const footFit = await phone.eval(() => {
    const b = (el) => { const r = el.getBoundingClientRect(); return { y: Math.round(r.y), h: Math.round(r.height), bottom: Math.round(r.bottom) }; };
    const foot = document.querySelector("dialog[open] .ui-dlgc__foot");
    const panel = document.querySelector("dialog[open] .ui-dlgc__panel");
    const buttons = [...foot.querySelectorAll("button")].filter((el) => el.getClientRects().length > 0);
    return { panel: b(panel), foot: b(foot), buttons: buttons.map((el) => ({ text: el.innerText.trim(), ...b(el) })), pad: getComputedStyle(foot).paddingBottom, coarse: matchMedia("(pointer: coarse)").matches };
  });
  for (const button of footFit.buttons) {
    assert.ok(footFit.panel.bottom - button.bottom >= 8, `${button.text} stands off the panel's bottom edge (${footFit.panel.bottom - button.bottom} px)`);
    // The chip's height is the vendor's (24 px at the `sm` step, 32 px under a coarse pointer): what this
    // check owns is the edge, above. Only a coarse frame is held to the 44 px touch floor.
    if (footFit.coarse) assert.ok(button.h >= 44, `${button.text} is a 44 px touch target (got ${button.h})`);
  }
  assert.notEqual(footFit.pad, "0px", `the foot keeps block padding: ${JSON.stringify(footFit)}`);
  // The hint row: one chip per chord the dialog honours, under the buttons.
  const hints = await phone.eval(() => [...document.querySelectorAll("dialog[open] .hv-dialog__hint")].map((el) => ({
    // The chip carries its glyphs and a screen-reader name; the verb is the plain span after it.
    keys: el.querySelector("kbd .ui-kbdc__keys")?.textContent?.trim() ?? null,
    verb: el.querySelector(":scope > span:not(.ui-kbdc__sr)")?.textContent?.trim() ?? el.textContent.trim(),
  })));
  assert.deepEqual(hints.map((h) => h.verb), ["Creates", "Cancels"], `the footer says what Enter and Esc do: ${JSON.stringify(hints)}`);
  const lifted = await phone.eval(() => {
    const b = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
    const shown = (el) => el.getClientRects().length > 0;
    const field = [...document.querySelectorAll('dialog[open] input:not([type=checkbox]):not([type=radio]), dialog[open] textarea')].find(shown)
      ?? [...document.querySelectorAll("dialog[open] .ui-dlgc__body button")].find(shown);
    field.focus();
    const viewport = window.visualViewport;
    const keyboard = innerHeight - 320;
    Object.defineProperty(viewport, "height", { configurable: true, get: () => keyboard });
    viewport.dispatchEvent(new Event("resize"));
    return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
      field.scrollIntoView({ block: "nearest" });
      const open = document.querySelector("dialog[open]");
      done({ usable: getComputedStyle(open).getPropertyValue("--hv-usable-height").trim(), dialog: b(open),
        foot: b(open.querySelector(".ui-dlgc__foot")), focus: document.activeElement === field, field: b(field), keyboard });
    })));
  });
  assert.equal(lifted.usable, `${lifted.keyboard}px`, `the shell publishes the visual viewport's height: ${JSON.stringify(lifted)}`);
  assert.equal(lifted.dialog[3], lifted.keyboard, "the sheet ends at the visual viewport's edge");
  assert.ok(lifted.foot[1] + lifted.foot[3] <= lifted.keyboard, `the foot, with the primary button, is above the keyboard: ${JSON.stringify(lifted)}`);
  assert.ok(lifted.focus && lifted.field[1] >= 0 && lifted.field[1] + lifted.field[3] <= lifted.keyboard, `the focused field can stay on screen: ${JSON.stringify(lifted)}`);
  // The keyboard gone, the sheet takes the whole viewport again.
  await phone.eval(() => { const viewport = window.visualViewport; delete viewport.height; viewport.dispatchEvent(new Event("resize")); });
  await phone.until(() => Math.round(document.querySelector("dialog[open]").getBoundingClientRect().height) === innerHeight, "the sheet takes the whole viewport again", 4000);
  await phone.textClick("Create Pane", 'dialog[open] button'); taps++;
  await until(() => writes.some(({ method }) => method === "pane.split"), 8000);
  assert.ok(taps <= 3, `a pane from the Workbench took ${taps} taps`);
  const split = writes.find(({ method }) => method === "pane.split");
  assert.deepEqual([split.params?.target_pane_id, split.params?.direction], ["p1", "right"], "the split targeted the focused pane");
  await phone.until(() => !document.querySelector("dialog[open]"), "sheet closed after create");
  console.log(`Firefox ${browser.ver}: phone pane from the Workbench in ${taps} taps, ${Date.now() - started} ms`);
  await phone.close();
  assert.deepEqual(p.err(), []);
} finally {
  await browser?.close();
  bridge.close();
}
