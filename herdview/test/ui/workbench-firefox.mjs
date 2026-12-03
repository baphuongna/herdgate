// node test/ui/workbench-firefox.mjs /absolute/path/to/private-vite-build
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { wait, until, FakeBackend } from "../helpers.ts";
import { firefox, PANE_TOOLS } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const tui = new FakeBackend("tui");
let state = "blocked";
const pane = { workspace_id: "w", tab_id: "tab", pane_id: "p", name: "Waiting pane", agent: "pi" };
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: {
    panes: [pane], agents: [{ ...pane, agent_status: state }], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ ...pane, label: "Fixture" }],
    layouts: [{ workspace_id: "w", tab_id: "tab", area: { x: 0, y: 0, width: 100, height: 30 }, panes: [{ pane_id: "p", focused: true, rect: { x: 0, y: 0, width: 100, height: 30 } }] }],
  } } : method === "pane.read" ? (params?.format === "ansi"
    ? { text: "\x1b[33mInspect this synthetic prompt\x1b[0m\r\n" + (tui.screen ?? "$ ") }
    : { text: "Inspect this synthetic prompt" }) : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "act", token: null, loopback: true });
const { server } = bridge;
server.listen(0, "127.0.0.1");
let browser;
const actions = () => tui.rpcCalls.filter(({ method }) => /^pane\.send_|^agent\.prompt$/.test(method));
const FIELD = 'textarea:is([aria-label="Prompt or command"], [aria-label^="Write to "], [aria-label^="Soạn cho "])';
const enter = (p, rest = {}) => p.eval((field, rest) => document.querySelector(field).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...rest })), FIELD, rest);
const draft = (p, text) => p.eval((field, text) => {
  const input = document.querySelector(field);
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, FIELD, text);
const sendDisabled = (p) => p.eval(() => [...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Send").disabled);
try {
  await once(server, "listening");
  browser = await firefox();
  const p = await browser.page(`http://127.0.0.1:${server.address().port}/`, { width: 390, height: 740 });
  await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Inspect this synthetic prompt"), "TUI terminal (xterm) drew the pane");
  await p.textClick("Needs you 1");
  // Firefox phone: the visible agent card itself is the open action, labelled pi · Waiting pane.
  await p.until(() => !!document.querySelector('section[aria-label="Agents"] .ui-aic__card-main'), "waiting queue");
  const card = await p.eval(() => [...document.querySelectorAll('section[aria-label="Agents"] .ui-aic__card-main')].find((el) => el.innerText.includes('pi · Waiting pane'))?.innerText ?? '');
  assert.match(card, /Waiting for your input/, "the card identifies the waiting agent");
  await p.eval(() => [...document.querySelectorAll('section[aria-label="Agents"] .ui-aic__card-main')].find((el) => el.innerText.includes('pi · Waiting pane')).click());
  // The card opens the agent detail sheet; its Open pane action navigates to the terminal.
  await p.until(() => !!document.querySelector('[data-testid="s4-open-detail"]'), "agent detail opens");
  await p.click('[data-testid="s4-open-detail"]');
  await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Inspect this synthetic prompt"), "waiting pane");
  // Firefox phone: the prompt bar starts folded; its pane menu opens it.
  await p.click(PANE_TOOLS.header);
  await p.textClick('Show prompt bar', '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]');
  await p.until((field) => !!document.querySelector(field), 'prompt bar open', 4000, FIELD);
  await draft(p, "Trả lời thử");
  assert.equal(await sendDisabled(p), true);
  assert.equal(await p.eval(() => !!document.querySelector('[role="radiogroup"][aria-label="Input delivery mode"] [role="radio"][aria-checked="true"]')), false);
  await enter(p);
  await enter(p, { ctrlKey: true });
  await wait(100);
  assert.deepEqual(actions(), []);
  // Firefox: delivery modes are now directly visible in the composer, not behind a disclosure.
  await p.textClick("Shell Text", '[role="radio"]');
  assert.equal(await sendDisabled(p), false);
  await enter(p, { isComposing: true, ctrlKey: true });
  await wait(100);
  assert.deepEqual(actions(), []);
  await p.textClick("Send");
  await until(() => actions().length === 1, 6000);
  assert.deepEqual(actions()[0].params, { pane_id: "p", text: "Trả lời thử", keys: ["Enter"] });
  assert.equal(actions()[0].method, "pane.send_input");
  await p.until((field) => document.querySelector(field)?.value === "", "draft cleared after success", 6000, FIELD);
  await p.textClick("Esc");
  await until(() => actions().length === 2, 6000);
  assert.equal(actions()[1].method, "pane.send_keys");
  assert.deepEqual(actions()[1].params, { pane_id: "p", keys: ["Escape"] });
  await p.viewport({ width: 1440, height: 900 });
  for (const next of ["idle", "blocked"]) {
    state = next;
    await p.click('button[aria-label="Open command palette"]');
    await p.until(() => document.activeElement?.matches('dialog[aria-label="Command palette"] input'), "palette focuses search");
    for (const key of [">", "r", "e", "f"]) await p.key(key);
    assert.deepEqual(await p.eval(() => [...document.querySelectorAll('dialog[open] [role="option"]')].map((row) => row.innerText)), ["Refresh"]);
    await p.key("\uE007");
    await p.until(() => !document.querySelector("dialog[open]"), "refresh closes the palette");
    // The inline composer warning replaces the old decision-card surface.
    await p.until((blocked) => (document.querySelector('.hv-terminal-composer')?.textContent.includes('Agent waiting ·')) === blocked, next, 5000, next === "blocked");
  }
  await draft(p, "Another decision");
  assert.equal(await sendDisabled(p), true, "reply mode resets when the agent becomes blocked again");
  assert.equal(actions().length, 2);
  // The pane itself is a terminal: ANSI colours render, and keys typed into it reach Herdr in order.
  assert.equal(await p.eval(() => !!document.querySelector(".xterm-rows .xterm-fg-3")), true, "ANSI colour from the pane is rendered");
  tui.screen = "$ ls\r\nREADME.md\r\n$ ";
  await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("README.md"), "viewport redrawn from the next read", 5000);
  await p.click(".xterm");
  await p.eval(() => {
    const input = document.querySelector(".xterm-helper-textarea");
    for (const data of "ec") input.dispatchEvent(new InputEvent("input", { bubbles: true, data, inputType: "insertText" }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", keyCode: 8, bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", keyCode: 38, bubbles: true, cancelable: true }));
    for (const data of "ho hi") input.dispatchEvent(new InputEvent("input", { bubbles: true, data, inputType: "insertText" }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "c", keyCode: 67, ctrlKey: true, bubbles: true, cancelable: true }));
    // Firefox ignores a script-made DataTransfer in ClipboardEventInit: stub the clipboard instead.
    const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: { getData: () => "pasted line" } });
    input.dispatchEvent(paste);
  });
  await until(() => actions().some(({ method, params }) => method === "pane.send_input" && params.text === "pasted line"));
  const typed = actions().slice(2).map(({ method, params }) => [method, params.text ?? params.keys]);
  assert.deepEqual(typed, [
    ["pane.send_text", "ec"], ["pane.send_keys", ["backspace", "up"]], ["pane.send_text", "ho hi"],
    ["pane.send_keys", ["enter", "ctrl+c"]], ["pane.send_input", "pasted line"],
  ]);
  const splits = () => tui.rpcCalls.filter(({ method }) => method === "pane.split");
  // S2e: the one New… dialog — the type is a Segmented (radiogroup), not a <select>.
  const createKind = 'dialog[open] [data-testid="hv-new-kind"] [role="radiogroup"]';
  const checkedKind = () => p.eval((selector) => {
    const checked = document.querySelector(`${selector} [role="radio"][aria-checked="true"]`);
    return checked ? checked.textContent.trim() : null;
  }, createKind);
  const openCreate = async (size) => {
    await p.viewport(size);
    await p.until((compact) => document.querySelector('.hv-workbench-shell').hasAttribute('data-compact') === compact,
      "workbench frame", 4000, size.width === 390);
    await p.click('button[aria-label="Herdview menu"]');
    await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((item) => item.innerText.trim() === "New terminal or workspace…" && item.getClientRects().length > 0),
      "Create is visible in the header menu");
    await p.textClick("New terminal or workspace…", '[role="menuitem"]');
    await p.until((selector) => document.querySelector(`${selector} [role="radio"][aria-checked="true"]`)?.textContent.includes("Pane"), "Herdr defaults to Pane", 4000, createKind);
    assert.equal(await p.eval(() => document.querySelectorAll('dialog[open] select').length), 0, "no <select> picks the kind any more");
    assert.deepEqual(await p.eval((selector) => {
      const group = document.querySelector(selector);
      const checked = group?.querySelector('[role="radio"][aria-checked="true"]');
      return [checked?.textContent.trim(), !!checked && group?.contains(document.activeElement)];
    }, createKind), ["Pane", true], "the first field has focus and names the default type");
  };
  const desktop = { width: 1440, height: 900 };
  const phone = { width: 390, height: 740 };
  for (const [i, size] of [desktop, phone].entries()) {
    await openCreate(size);
    assert.equal(splits().length, i, "opening the form does not split the pane");
    await p.textClick("Create Pane", 'dialog[open] button');
    await until(() => splits().length === i + 1, 6000);
    assert.equal(splits()[i].params?.target_pane_id, pane.pane_id);
    assert.equal(splits()[i].params?.direction, "right");
    await p.until(() => !document.querySelector('dialog[open]'), "creation dialog closed");
    console.log(`Firefox ${browser.ver}: Workbench ${size.width}×${size.height}, 0 splits on open, 1 split on Create`);
  }
  await openCreate(phone);
  await p.key("\uE00C"); // WebDriver Escape
  // A native close can remove [open] before the layer's exit transition has unmounted it.
  await p.until(() => !document.querySelector('dialog.hv-workbench-dialog') && document.activeElement?.getAttribute('aria-label') === "Herdview menu",
    "Escape closes the dialog, completes its exit, and restores the header trigger");
  assert.equal(splits().length, 2, "Escape never sends another split");
  await openCreate(phone);
  await p.textClick("Cancel", 'dialog[open] button');
  await p.until(() => !document.querySelector('dialog[open]'), "Cancel closes the reopened dialog");
  assert.equal(splits().length, 2, "reopening and cancelling never sends another split");
  assert.deepEqual(p.err(), []);
  console.log(`Firefox ${browser.ver}: local bridge, mobile Needs you, explicit text and key replies, no default prompt/IME write, palette refresh resets reply mode on desktop`);
} finally {
  await browser?.close();
  bridge.close();
}
