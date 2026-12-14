// Matrix rows `s7b-composer`, `s7-chat`, `ux-chat-sheet`, `s2-reading`, `s3-input` (ticket 07, FAKE backends over the real
// /ws and adapter). Run: FIREFOX_BIN=... node test/ui/workbench-chat-firefox.mjs  (or `npm run verify -- --only workbench-chat`)
// Proves: secret mask (bullets drawn, text transparent, cleared and unmasked after a send, sent as typed); roles list from
// `templates.list` and Insert fills the draft without sending; attach puts the file with `terminal.put` and inserts the
// answered path without sending; dictation is absent (Firefox has no Web Speech), the outcome row says "No status yet";
// Reading tools change the xterm font; tab create/close send `tab.create`/`tab.close`; Ctrl+B then N moves the pane and
// the press is not typed; a cut socket reconnects, the pane re-attaches and paints; light-mode contrast of the sheet in
// numbers; learn-01: the chat view's composer is the shared field — a TEXTAREA, the mode chip's menu, Key's key-name
// placeholder, Agent on desktop grows and Shift+Enter makes a line (Enter sends both lines as one prompt), Terminal ⇄ Chat
// keeps the draft, Shell sends on Shift+Enter, the phone stays one line; learn-02: the draft is kept per pane (300 ms debounce), the caret
// comes back on a pane switch, a reload brings draft and mode back, a send clears it. Shots (1440x900 and 390x844) go to tickets/07-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, typeText } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

const W = TESTID.workbench;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/07-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const bytesOf = (text) => new TextEncoder().encode(text);
const until = async (check, label, ms = 8000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};
const setField = (page, value) => page.eval((text) => {
  const field = document.querySelector('[data-testid="workbench-composer-draft"]');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}, value);
const draft = (page) => page.eval(() => document.querySelector('[data-testid="workbench-composer-draft"]').value);

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "Alpha", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "Tab one", focused: true }],
  panes: [
    { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "First", focused: true, cwd: "/work/a" },
    { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p4", label: "Sibling", cwd: "/work/a" },
  ],
  layouts: [{
    workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 },
    panes: [{ pane_id: "w1:p1", focused: true, rect: { x: 0, y: 0, width: 50, height: 40 } }, { pane_id: "w1:p4", rect: { x: 50, y: 0, width: 50, height: 40 } }],
    splits: [{ path: [], direction: "right", ratio: 0.5, area: { x: 0, y: 0, width: 100, height: 40 } }],
  }],
};

const browser = await firefox();
const apps = [];
try {
  // ---- hc: secret, roles, attach, dictation, outcome, reading tools, reconnect ----
  const hc = await startApp({ fixture: "fake", seed: (backend) => {
    backend.rpcHandler = (method) => {
      if (method === "terminal.list") return { terminals: [{ address: "t1" }] };
      if (method === "templates.list") return { templates: [{ name: "reviewer", description: "Reviews a diff", command: "claude --role reviewer" }] };
      if (method === "terminal.put") return { path: "/tmp/herdview/a.txt" };
      return null;
    };
  } });
  apps.push(hc);
  const page = await browser.page(`${hc.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  await until(async () => (await page.eval(() => !!document.querySelector('[data-testid="workbench-pane-terminal"][data-live]'))), "live", 12000);
  await until(() => hc.hc.attachOpens.length >= 1, "attached");
  await page.click(`${id(W.chatRow)} button`);
  await page.until(() => !!document.querySelector("dialog[open]"), "the sheet opened");
  await delay(600);

  // outcome row never guesses; dictation is absent without Web Speech
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="workbench-outcome-empty"], [data-testid="workbench-outcome-badge"]')), true, "an outcome row is drawn");
  assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="workbench-dictation"]').length), 0, "no dictation button without SpeechRecognition");
  assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="workbench-queued"]').length), 0, "no queue badge when nothing is queued");

  // roles: listed from templates.list, Insert fills the draft and sends nothing
  await until(() => hc.hc.rpcCalls.some((call) => call.method === "templates.list"), "templates.list read");
  await page.until(() => !!document.querySelector('[data-template="reviewer"]'), "the role is listed");
  await page.click('[aria-label="Insert reviewer"]');
  await until(async () => (await draft(page)).includes("claude --role reviewer"), "role command in the draft");
  assert.equal(hc.hc.rpcCalls.filter((call) => call.method === "terminal.send").length, 0, "a role never sends");
  await setField(page, "");

  // @ file mention: one file.read on a gesture, then Use path puts the path in the draft; never sends
  hc.hc.rpcHandler = ((previous) => (method, params) => (method === "file.read" ? { text: "line one\n", first: 1, last: 1, lines: 1 } : previous(method, params)))(hc.hc.rpcHandler);
  await page.eval(() => {
    const field = document.querySelector('[data-testid="workbench-mention-path"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "notes/readme.md");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.until(() => { const b = document.querySelector('[data-testid="workbench-mention-check"]'); return b && !b.disabled; }, "check enabled");
  await page.click(id("workbench-mention-check"));
  await until(() => hc.hc.rpcCalls.some((call) => call.method === "file.read"), "file.read sent");
  await page.until(() => { const b = document.querySelector('[data-testid="workbench-mention-use"]'); return b && !b.disabled; }, "use enabled after a readable answer");
  await page.click(id("workbench-mention-use"));
  await until(async () => (await draft(page)).includes("notes/readme.md"), "the checked path is in the draft");
  assert.equal(hc.hc.rpcCalls.filter((call) => call.method === "terminal.send").length, 0, "a mention never sends");
  await setField(page, "");

  // attach: terminal.put, the path goes into the draft, nothing is sent
  await page.eval(() => {
    const input = document.querySelector('[data-testid="workbench-attach-input"]');
    const transfer = new DataTransfer();
    transfer.items.add(new File(["hello"], "a.txt", { type: "text/plain" }));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await until(() => hc.hc.rpcCalls.some((call) => call.method === "terminal.put"), "terminal.put sent");
  await until(async () => (await draft(page)).includes("/tmp/herdview/a.txt"), "the answered path is in the draft");
  const put = hc.hc.rpcCalls.find((call) => call.method === "terminal.put").params;
  assert.equal(put.name, "a.txt", "the file name is sent");
  assert.equal(hc.hc.rpcCalls.filter((call) => call.method === "terminal.send").length, 0, "attach never sends");
  await setField(page, "");

  // secret mask: bullets drawn, typed text transparent, sent as typed, mask and draft gone after the send
  await page.click(id(W.secretToggle));
  await setField(page, "hunter2");
  await page.until(() => !!document.querySelector('[data-testid="workbench-secret-mask"]'), "the mask is drawn");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="workbench-secret-mask"]').textContent), "•••••••", "one bullet per character");
  const maskColor = await page.eval(() => { const f = document.querySelector('[data-testid="workbench-composer-draft"]'); return `${getComputedStyle(f).color} | ${f.tagName} | ${f.parentElement.className}`; });
  assert.match(maskColor, /^rgba\(0, 0, 0, 0\)/, `the typed characters are transparent (${maskColor})`);
  await page.click(id(W.composerSend));
  await until(() => hc.hc.rpcCalls.filter((call) => call.method === "terminal.send").length === 1, "the secret was sent");
  assert.equal(hc.hc.rpcCalls.find((call) => call.method === "terminal.send").params.text, "hunter2", "sent as typed");
  await page.until(() => !document.querySelector('[data-testid="workbench-secret-mask"]') && document.querySelector('[data-testid="workbench-composer-draft"]').value === "", "mask and draft cleared");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="workbench-secret"]').getAttribute("aria-pressed")), "false", "the mask switched itself off");

  // key mode: the composer sends named keys through terminal.keys, once; the draft clears
  await page.click(`${id(W.composerMode)}[data-mode="key"]`);
  await setField(page, "Enter");
  const keysBefore = hc.hc.rpcCalls.filter((call) => call.method === "terminal.keys").length;
  await page.click(id(W.composerSend));
  await until(() => hc.hc.rpcCalls.filter((call) => call.method === "terminal.keys").length === keysBefore + 1, "one terminal.keys from key mode");
  assert.deepEqual(hc.hc.rpcCalls.filter((call) => call.method === "terminal.keys").at(-1).params.keys, ["Enter"], "key mode sent the named key");
  await page.click(`${id(W.composerMode)}[data-mode="shell"]`);

  // light-mode contrast of the sheet, in numbers (every text node, WCAG ratio against its effective background)
  const contrastRun = async (label, selector, shot) => { for (const theme of ["dark", "light"]) {
    await page.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
    await delay(500);
    const result = await page.eval((rootSelector) => {
      const parse = (css) => { const m = css.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(",").map(Number); return { r, g, b, a }; };
      const lum = ({ r, g, b }) => { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const backdrop = (el) => { for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
      const root = document.querySelector(rootSelector);
      let lowest = Infinity; let checked = 0; let small = 0;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        const el = node.parentElement;
        const style = getComputedStyle(el);
        if (style.visibility === "hidden" || el.closest("[aria-hidden='true']") || el.getClientRects().length === 0) continue;
        const fg = parse(style.color); const bg = backdrop(el);
        if (!fg || fg.a === 0) continue;
        const a = lum(fg); const b = lum(bg);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        checked += 1; lowest = Math.min(lowest, ratio);
        if (parseFloat(style.fontSize) < 11) small += 1;
      }
      return { checked, lowest: Math.round(lowest * 100) / 100, small };
    }, selector);
    console.log(`${label} ${theme}: ${result.checked} text nodes, lowest contrast ${result.lowest}, under 11px ${result.small}`);
    assert.ok(result.checked > 10, `${label} text nodes measured (${theme})`);
    assert.ok(result.lowest >= 4.5, `${label} AA contrast in ${theme} (lowest ${result.lowest})`);
    assert.equal(result.small, 0, `${label}: no text under 11px in ${theme}`);
    if (shot) writeFileSync(new URL(`${shot}-${theme}.png`, SHOTS), await page.screenshot());
  } };
  await contrastRun("chat sheet", "dialog[open]", "chat-sheet-1440");
  await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await page.key("");
  await page.until(() => !document.querySelector("dialog[open]"), "the sheet closed");

  // the Workbench screen itself (header, tabs, panes' chrome, key row, chat row), same rule
  await contrastRun("workbench screen", '[data-view="workbench"]', null);
  await page.eval(() => { document.documentElement.dataset.theme = "dark"; });

  // reading tools: the pane menu opens them, A+ grows the xterm font
  const before = await page.eval(() => parseFloat(getComputedStyle(document.querySelector(".xterm-rows")).fontSize));
  await page.click(id(W.paneMenu));
  await page.until(() => [...document.querySelectorAll("[role=menuitem], button")].some((el) => el.textContent.trim() === "Reading tools"), "menu item shown");
  await page.eval(() => [...document.querySelectorAll("[role=menuitem], button")].find((el) => el.textContent.trim() === "Reading tools").click());
  await page.until(() => !!document.querySelector('[data-testid="workbench-reading-body"]'), "reading tools open");
  await page.click('[data-testid="workbench-font-larger"]');
  await page.click('[data-testid="workbench-font-larger"]');
  await until(async () => (await page.eval(() => parseFloat(getComputedStyle(document.querySelector(".xterm-rows")).fontSize))) > before, "the xterm font grew");
  writeFileSync(new URL("reading-tools-1440-dark.png", SHOTS), await page.screenshot());
  await page.key("");

  // reconnect: cut every socket; the client reconnects, re-attaches and the pane paints again
  const opens = hc.hc.attachOpens.length;
  hc.dropConnections();
  await until(() => hc.hc.attachOpens.length > opens, "the pane re-attached after the socket was cut", 20000);
  const reopened = hc.hc.attachOpens.at(-1);
  hc.hc.streamOf(reopened.device, reopened.params.terminal).push(bytesOf("\r\nback again$ "));
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("back again$"), "the resumed pane paints", 10000);
  assert.equal(await page.eval(() => document.querySelector('[data-testid="workbench-pane-terminal"]').getAttribute("data-live")), "true", "the pane is live again");

  // phone: the sheet at 390 with the new controls, both themes, no sideways scroll (opened via ⌨ -> input ⋯ -> Session tools)
  const phone = await browser.page(`${hc.url}/`, { width: 390, height: 844 });
  const openPhoneSheet = async () => {
    const hasInput = await phone.eval((sel) => !!document.querySelector(sel), `${id(W.chatRow)} button`);
    if (!hasInput) {
      await phone.click(id(W.phoneKeyboard));
      await phone.until((sel) => !!document.querySelector(sel), "phone input bar opened", 5000, `${id(W.chatRow)} button`);
    }
    await phone.click(`${id(W.chatRow)} button`);
    await phone.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.textContent.trim() === "Session tools"), "Session tools menu item at 390", 5000);
    await phone.eval(() => [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent.trim() === "Session tools").click());
  };
  await until(async () => (await phone.eval((sel) => document.querySelectorAll(sel).length, id(W.phoneKeyboard))) > 0, "phone keyboard button");
  await openPhoneSheet();
  await phone.until(() => !!document.querySelector("dialog[open]"), "sheet at 390");
  await delay(900);
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  await phone.key("");
  await phone.until(() => !document.querySelector("dialog[open]"), "sheet closed at 390");
  const reach = await phone.eval(() => ["workbench-pane-menu", "workbench-phone-keyboard", "workbench-chat-row"].map((testid) => { const el = document.querySelector(`[data-testid="${testid}"]`); const r = (el.querySelector("button") ?? el).getBoundingClientRect(); return [testid, Math.round(r.width), Math.round(r.height)]; }));
  console.log("390 touch targets (w x h):", JSON.stringify(reach));
  for (const [testid, w, h] of reach) assert.ok(w >= 24 && h >= 24, `${testid} is reachable at 390 (${w}x${h})`);
  await delay(600);
  await openPhoneSheet();
  await phone.until(() => !!document.querySelector("dialog[open]"), "sheet reopened at 390");
  await delay(900);
  for (const theme of ["dark", "light"]) {
    await phone.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
    await delay(500);
    writeFileSync(new URL(`composer-390-${theme}.png`, SHOTS), await phone.screenshot());
  }
  assert.deepEqual(page.err(), [], "no console errors");

  // ---- Herdr: tab create/close and the Ctrl+B prefix ----
  const herdr = await startApp({ fixture: "fake", seed: (b) => { b.online = false; }, seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method) => (method === "session.snapshot" ? { snapshot } : method === "tab.create" ? { tab: { tab_id: "t9" } } : null);
  } });
  apps.push(herdr);
  const hp = await browser.page(`${herdr.url}/`, { width: 1440, height: 900 });
  await until(async () => (await hp.eval(() => document.querySelectorAll('[data-testid="workbench-pane"]').length)) === 2, "two panes", 12000);
  await hp.click(id(W.tabNew));
  await until(() => herdr.tui.rpcCalls.some((call) => call.method === "tab.create"), "tab.create sent");
  await hp.click('[aria-label="Close tab: Tab one"]');
  await until(() => herdr.tui.rpcCalls.some((call) => call.method === "tab.close"), "tab.close sent").catch(() => { throw new Error("tab close button not reachable"); });

  await until(() => herdr.tui.attachOpens.some((open) => open.params.terminal === "tui:w1:p1"), "native pane attached");
  assert.equal(await hp.eval(() => document.querySelector('[data-testid="workbench-pane"][data-selected]').getAttribute("data-key")), "tui:w1:p1", "the first pane is selected");
  await hp.eval(() => document.querySelector('[data-testid="workbench-pane"][data-key="tui:w1:p1"] .xterm-helper-textarea')?.focus());
  const typedBefore = herdr.tui.inputs.length;
  await hp.eval(() => {
    const target = document.activeElement;
    for (const [key, ctrlKey] of [["b", true], ["n", false]]) target.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey, bubbles: true, cancelable: true }));
  });
  await until(async () => (await hp.eval(() => document.querySelector('[data-testid="workbench-pane"][data-selected]')?.getAttribute("data-key"))) === "tui:w1:p4", "Ctrl+B N moved to the next pane");
  assert.equal(herdr.tui.inputs.length, typedBefore, "the prefix presses were not typed into the pane");
  // agent mode (Herdr only): the prompt goes through agent.prompt once, to the selected pane
  const selectedPane = () => hp.eval(() => document.querySelector('[data-testid="workbench-pane"][data-selected]')?.getAttribute("data-key") ?? null);
  const nextPane = async () => {
    await hp.eval(() => document.querySelector('[data-testid="workbench-pane"][data-selected] .xterm-helper-textarea')?.focus());
    await hp.eval(() => {
      const target = document.activeElement;
      for (const [key, ctrlKey] of [["b", true], ["n", false]]) target.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey, bubbles: true, cancelable: true }));
    });
  };
  const sheetPane = await selectedPane();
  // page functions are serialized: the pane wait polls from Node
  const awaitPane = async (key, label) => {
    for (let waited = 0; waited < 6000; waited += 50) { if ((await selectedPane()) === key) return; await delay(50); }
    throw new Error(`timed out: ${label} (${key}); selected ${await selectedPane()}`);
  };
  await hp.click(`${id(W.chatRow)} button`);
  await hp.until(() => !!document.querySelector("dialog[open]"), "the Herdr sheet opened");
  await delay(700);
  await hp.click(`${id(W.composerMode)}[data-mode="agent"]`);
  await hp.eval(() => {
    const field = document.querySelector('[data-testid="workbench-composer-draft"]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, "summarise the diff");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await hp.click(id(W.composerSend));
  await until(() => herdr.tui.rpcCalls.filter((call) => call.method === "agent.prompt").length === 1, "one agent.prompt");
  assert.equal(herdr.tui.rpcCalls.find((call) => call.method === "agent.prompt").params.text, "summarise the diff", "the prompt arrived as typed");
  await hp.key("");
  await hp.until(() => !document.querySelector("dialog[open]"), "the Herdr sheet closed");
  writeFileSync(new URL("workbench-herdr-1440-light.png", SHOTS), await (async () => { await hp.eval(() => { document.documentElement.dataset.theme = "light"; }); await delay(300); return hp.screenshot(); })());
  // ---- learn-01: the chat view's composer — the shared ChatDraftField over the composer mode table ----
  const CHAT_INPUT = '[data-testid="workbench-chat-input"]', SEND_MODE = '[data-testid="workbench-send-mode"]';
  const setChatDraft = (p, text) => p.eval((value) => {
    const el = document.querySelector('[data-testid="workbench-chat-input"]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, text);
  const chatField = (p) => p.eval(() => {
    const el = document.querySelector('[data-testid="workbench-chat-input"]');
    const chip = document.querySelector('[data-testid="workbench-send-mode"]');
    const send = document.querySelector('[data-testid="workbench-chat-send"]');
    const form = el.closest("form");
    const fr = form.getBoundingClientRect(), cr = chip.getBoundingClientRect(), sr = send.getBoundingClientRect();
    return { tag: el.tagName, mode: chip.dataset.mode, chipText: chip.innerText.trim(), placeholder: el.placeholder,
      font: getComputedStyle(el).fontFamily, spellcheck: el.spellcheck, value: el.value,
      formHeight: Math.round(fr.height), fieldHeight: Math.round(el.getBoundingClientRect().height),
      chipHeight: Math.round(cr.height), chipTopIn: Math.round(cr.top - fr.top), chipBottomIn: Math.round(fr.bottom - cr.bottom),
      chipWidth: Math.round(cr.width), chipClipped: chip.scrollWidth > chip.clientWidth + 1, chipStyle: chip.getAttribute("style"), chipData: Object.assign({}, chip.dataset),
      sendBottomIn: Math.round(fr.bottom - sr.bottom), sendLabel: send.innerText.trim() };
  });
  const pickMode = async (label, mode) => {
    await hp.click(SEND_MODE);
    await hp.until(() => !!document.querySelector('[role="menu"] [role="menuitemradio"]'), `the mode menu (${label})`);
    await hp.textClick(label, '[role="menuitemradio"]');
    await modeIs(hp, mode);
  };
  const count = (method) => herdr.tui.rpcCalls.filter((call) => call.method === method).length;
  // page functions are serialized: selectors travel as arguments (the harness law)
  const seeField = (p, label = "the chat view's field") => p.until((sel) => !!document.querySelector(sel), label, 12000, CHAT_INPUT);
  const noField = (p) => p.until((sel) => !document.querySelector(sel), "back to the terminal", 6000, CHAT_INPUT);
  const modeIs = (p, mode) => p.until((sel, m) => document.querySelector(sel)?.dataset.mode === m, `mode ${mode}`, 6000, SEND_MODE, mode);

  // the fake's snapshot keeps saying p1 is focused, so a re-sync may have moved the selection back: return to the sheet's pane
  for (let i = 0; i < 3 && (await selectedPane()) !== sheetPane; i++) { await nextPane(); await delay(150); }
  assert.equal(await selectedPane(), sheetPane, "back on the pane the sheet ran on");
  await hp.click(id(W.viewChat));
  await seeField(hp);
  const carried = await chatField(hp);
  assert.equal(carried.tag, "TEXTAREA", "the chat view's field is the shared TextArea");
  assert.equal(carried.mode, "agent", "one state owner: the mode chosen in the sheet is the view's mode");
  await pickMode("Shell Text", "shell");
  const shell = await chatField(hp);
  assert.equal(shell.mode, "shell");
  assert.equal(shell.chipText, "Shell Text");
  assert.match(shell.placeholder, /^Write to /, "the sheet's placeholder, from the table");
  assert.equal(shell.spellcheck, false);
  assert.equal(shell.formHeight, 40, `desktop row with one line is 40 px (measured ${shell.formHeight})`);
  assert.ok(shell.chipHeight <= 30 && shell.chipTopIn >= 2 && shell.chipBottomIn >= 2, `the chip (${shell.chipHeight} px) sits inside the row: top ${shell.chipTopIn}, bottom ${shell.chipBottomIn}`);
  assert.equal(shell.sendLabel, "Send ⏎");

  // the chip opens the menu; Key changes the placeholder to the key-name hint
  await pickMode("Keyboard", "key");
  assert.equal((await chatField(hp)).placeholder, "Esc Tab Shift+Tab ^C", "Key mode: the placeholder is the key-name hint (the sheet's)");
  // Agent (Herdr only): UI font, spellcheck, grows; Shift+Enter adds a line and sends nothing; Enter sends both lines as one prompt
  await pickMode("Agent (prompt)", "agent");
  const agent = await chatField(hp);
  assert.notEqual(agent.font, shell.font, "agent mode leaves the pane's monospace");
  assert.equal(agent.spellcheck, true);
  assert.equal(agent.formHeight, 40, "one line is still the 40 px row");
  const promptsBefore = count("agent.prompt");
  await setChatDraft(hp, "summarise");
  await hp.chord("\uE008", "\uE006"); // Shift+Enter
  await delay(250);
  assert.equal(await hp.eval(() => document.querySelector('[data-testid="workbench-chat-input"]').value), "summarise\n", "Shift+Enter added a line and sent nothing");
  assert.equal(count("agent.prompt"), promptsBefore, "no prompt left");
  const grown = await chatField(hp);
  assert.ok(grown.fieldHeight >= 50 && grown.formHeight > 40, `the agent field grew with the second line (field ${grown.fieldHeight}, row ${grown.formHeight})`);
  await typeText(hp, "the diff");
  await hp.key("\uE006"); // Enter
  await until(() => count("agent.prompt") === promptsBefore + 1, "Enter sent the prompt");
  assert.equal(herdr.tui.rpcCalls.filter((call) => call.method === "agent.prompt").at(-1).params.text, "summarise\nthe diff", "the two lines left as one prompt");
  await until(async () => (await hp.eval(() => document.querySelector('[data-testid="workbench-chat-input"]').value)) === "", "the draft cleared after the send");

  // Terminal ⇄ Chat keeps the draft and the mode
  await setChatDraft(hp, "keep me");
  await hp.click(id(W.viewTerminal));
  await noField(hp);
  await hp.click(id(W.viewChat));
  await seeField(hp, "chat view again");
  const kept = await chatField(hp);
  assert.equal(kept.value, "keep me", "the draft survived Terminal ⇄ Chat");
  assert.equal(kept.mode, "agent", "the mode survived too");

  // ---- learn-02: the draft is kept per pane (debounced 300 ms), the caret comes back, a reload brings both back, a send clears ----
  const first = sheetPane;
  const sibling = sheetPane === "tui:w1:p1" ? "tui:w1:p4" : "tui:w1:p1";
  const keptKey = (pane) => `herdview.pref.s7.composer.draft.${pane}`;
  const stored = (pane) => hp.eval((k) => localStorage.getItem(k), keptKey(pane));
  // the pref store's one JSON layer, then the stamp line, then the text
  const storedText = async (pane) => { const raw = await stored(pane); return raw === null ? null : JSON.parse(raw).split("\n").slice(1).join("\n"); };
  await setChatDraft(hp, "kept for the first pane");
  await hp.eval(() => { const el = document.querySelector('[data-testid="workbench-chat-input"]'); el.setSelectionRange(4, 4); el.dispatchEvent(new Event("select", { bubbles: true })); });
  await until(async () => (await stored(first)) !== null, "the draft was written after the debounce", 3000);
  assert.equal(await storedText(first), "kept for the first pane");
  assert.equal(await hp.eval((k) => localStorage.getItem(k), `herdview.pref.s7.composer.mode.${first}`), JSON.stringify("agent"), "the mode is kept for the pane");
  // to the sibling pane (Ctrl+B N, as above): its field is empty; type there; back: the first pane's text and caret
  // (a pane switch opens the new pane in Terminal, as before; Chat is opened again on it)
  await nextPane();
  await awaitPane(sibling, "the sibling pane selected");
  await hp.click(id(W.viewChat));
  await seeField(hp, "the sibling's chat field");
  assert.equal(await hp.eval(() => document.querySelector('[data-testid="workbench-chat-input"]').value), "", "the sibling's field is empty");
  await setChatDraft(hp, "second pane");
  await until(async () => (await stored(sibling)) !== null, "the sibling's draft written", 3000);
  await nextPane();
  await awaitPane(first, "back to the first pane");
  await hp.click(id(W.viewChat));
  await seeField(hp, "the first pane's chat field again");
  const back = await hp.eval(() => { const el = document.querySelector('[data-testid="workbench-chat-input"]'); return { value: el.value, start: el.selectionStart, end: el.selectionEnd }; });
  assert.equal(back.value, "kept for the first pane", "the first pane's draft is back");
  assert.equal(back.start, 4, `the caret is back where it was left (${back.start})`);
  // reload: both come back from the store, then a send clears the kept draft
  await hp.navigate(`${herdr.url}/`);
  await hp.until((sel) => !!document.querySelector(sel), "chat toggle after reload", 12000, id(W.viewChat));
  await hp.until((sel) => document.querySelector(sel)?.getAttribute("data-selected") !== null || !!document.querySelector(sel), "a pane after reload", 12000, id(W.chatRow));
  for (let i = 0; i < 3 && (await selectedPane()) !== first; i++) { await nextPane(); await delay(150); }
  assert.equal(await selectedPane(), first, "back on the pane after the reload");
  await hp.click(id(W.viewChat));
  await seeField(hp, "the field after reload");
  await hp.until(() => document.querySelector('[data-testid="workbench-chat-input"]')?.value === "kept for the first pane", "the draft came back after the reload", 6000);
  assert.equal((await chatField(hp)).mode, "agent", "the mode came back after the reload");
  await hp.eval(() => { const el = document.querySelector('[data-testid="workbench-chat-input"]'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  const beforeSend = count("agent.prompt");
  await hp.key("\uE006");
  await until(() => count("agent.prompt") === beforeSend + 1, "Enter sent the kept draft");
  await until(async () => (await stored(first)) === null, "the kept draft is gone after the send", 3000);
  assert.equal(await storedText(sibling), "second pane", "the sibling's draft stays");

  // Shell: Shift+Enter sends (one line has no line break to make)
  await pickMode("Shell Text", "shell");
  await setChatDraft(hp, "plain text");
  const sendsBefore = count("pane.send_input");
  await hp.chord("\uE008", "\uE006");
  await until(() => count("pane.send_input") > sendsBefore, "Shell mode: Shift+Enter sent");
  const typed = herdr.tui.rpcCalls.filter((call) => call.method === "pane.send_input").at(-1).params;
  assert.equal(typed.text, "plain text");
  assert.deepEqual(typed.keys, ["Enter"]);

  // shots: a 4-line agent draft at 1440, dark and light; the Send label names the prompt and stays bottom-aligned
  await pickMode("Agent (prompt)", "agent");
  await hp.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await setChatDraft(hp, "line one\nline two\nline three\nline four");
  await delay(450);
  // the kit button glides its width to the new label (morph): wait for the glide to finish before measuring
  await hp.until(() => { const chip = document.querySelector('[data-testid="workbench-send-mode"]'); return chip !== null && chip.getAttribute("style") === null && chip.scrollWidth <= chip.clientWidth + 1; }, "the chip's label glide", 4000);
  const four = await chatField(hp);
  assert.ok(four.fieldHeight >= 90, `four lines grow the field (${four.fieldHeight} px)`);
  assert.equal(four.sendLabel, "Send agent prompt ⏎");
  assert.ok(four.sendBottomIn >= 2 && four.sendBottomIn <= 10, `Send stays at the field's last line (${four.sendBottomIn} px above the row's edge)`);
  assert.ok(four.chipBottomIn >= 2 && four.chipBottomIn <= 10, `the chip too (${four.chipBottomIn} px)`);
  writeFileSync(new URL("workbench-view-agent-draft-1440-dark.png", SHOTS), await hp.screenshot());
  await hp.eval(() => { document.documentElement.dataset.theme = "light"; });
  await delay(300);
  writeFileSync(new URL("workbench-view-agent-draft-1440-light.png", SHOTS), await hp.screenshot());
  await hp.eval(() => { document.documentElement.dataset.theme = "dark"; });
  assert.ok(!four.chipClipped, `the chip shows its whole label (width ${four.chipWidth}, style "${four.chipStyle}", data ${JSON.stringify(four.chipData)})`);
  console.log("learn-01 desktop:", JSON.stringify({ shell: [shell.formHeight, shell.chipHeight], agent2: [grown.fieldHeight, grown.formHeight], four: [four.fieldHeight, four.formHeight], chip: [four.chipWidth, four.chipStyle] }));

  // phone: Agent stays one line, the row stays 36 px, the note line is absent
  const hphone = await browser.page(`${herdr.url}/`, { width: 390, height: 844 }, { firstRun: true });
  await hphone.until((sel) => !!document.querySelector(sel), "phone chat toggle", 12000, id(W.viewChat));
  await hphone.click(id(W.viewChat));
  await seeField(hphone, "phone chat field");
  const phoneShell = await chatField(hphone);
  assert.equal(phoneShell.formHeight, 36, `phone row 36 px (${phoneShell.formHeight})`);
  await hphone.click(SEND_MODE);
  await hphone.until(() => !!document.querySelector('[role="menu"] [role="menuitemradio"]'), "phone mode menu");
  await hphone.textClick("Agent (prompt)", '[role="menuitemradio"]');
  await modeIs(hphone, "agent");
  await setChatDraft(hphone, "one\ntwo\nthree");
  await delay(400);
  const phoneAgent = await chatField(hphone);
  assert.equal(phoneAgent.value, "one two three", "the phone field is one line: pasted breaks become spaces");
  assert.equal(phoneAgent.formHeight, 36, `phone row still 36 px in Agent mode (${phoneAgent.formHeight})`);
  await hphone.until(() => { const chip = document.querySelector('[data-testid="workbench-send-mode"]'); return chip !== null && chip.getAttribute("style") === null && chip.scrollWidth <= chip.clientWidth + 1; }, "the chip's label glide", 4000);
  const phoneChip = await chatField(hphone);
  assert.equal(phoneChip.chipText, "Agent", "the phone chip drops the agent's name");
  assert.ok(!phoneChip.chipClipped, `the phone chip shows its whole label (${phoneChip.chipWidth} px)`);
  writeFileSync(new URL("workbench-view-agent-390-dark.png", SHOTS), await hphone.screenshot());
  await hphone.close();
  console.log("workbench-chat ok");
} finally {
  await browser.close();
  for (const app of apps) await app.close();
}
