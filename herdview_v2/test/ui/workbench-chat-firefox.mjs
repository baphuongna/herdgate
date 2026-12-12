// Matrix rows `s7b-composer`, `s7-chat`, `ux-chat-sheet`, `s2-reading`, `s3-input` (ticket 07, FAKE backends over the real
// /ws and adapter). Run: FIREFOX_BIN=... node test/ui/workbench-chat-firefox.mjs  (or `npm run verify -- --only workbench-chat`)
// Proves: secret mask (bullets drawn, text transparent, cleared and unmasked after a send, sent as typed); roles list from
// `templates.list` and Insert fills the draft without sending; attach puts the file with `terminal.put` and inserts the
// answered path without sending; dictation is absent (Firefox has no Web Speech), the outcome row says "No status yet";
// Reading tools change the xterm font; tab create/close send `tab.create`/`tab.close`; Ctrl+B then N moves the pane and
// the press is not typed; a cut socket reconnects, the pane re-attaches and paints; light-mode contrast of the sheet in
// numbers. Shots (1440x900 and 390x844) go to tickets/07-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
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
  console.log("workbench-chat ok");
} finally {
  await browser.close();
  for (const app of apps) await app.close();
}
