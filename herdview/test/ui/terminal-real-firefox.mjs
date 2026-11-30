// Run against two disposable backends only. No backend discovery or live socket fallback.
// node test/ui/terminal-real-firefox.mjs /private/build /tmp/hv-real.XXXXXX
import assert from "node:assert/strict";
import { once } from "node:events";
import { stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildCore, NdjsonClient } from "../../adapter/index.ts";
import { createBridge } from "../../server/bridge.ts";
import { firefox } from "./firefox.mjs";

const [dist, scratch] = process.argv.slice(2);
if (!dist || !/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(scratch ?? "")) throw new Error("Pass a build and a dedicated /tmp/hv-real.* fixture directory");
const hcSocketPath = join(scratch, "hc.sock");
const tuiSocketPath = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
for (const socket of [hcSocketPath, tuiSocketPath]) assert.ok((await stat(socket)).isSocket());
const tui = new NdjsonClient(tuiSocketPath);
const snapshot = () => tui.request("session.snapshot", {}).then((v) => v.snapshot ?? v);
const core = buildCore({ hcSocketPath, tuiSocketPath });
const bridge = createBridge({ core, dist: resolve(dist), vendor: resolve(dist), scope: "act", token: null, loopback: true });
bridge.server.listen(0, "127.0.0.1");
let browser;
const fill = (p, selector, text) => p.eval((selector, text) => {
  const input = document.querySelector(selector);
  Object.getOwnPropertyDescriptor(input.constructor.prototype, "value").set.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, selector, text);
const input = 'textarea[aria-label="Prompt or command"]';
const menu = (p, trigger, label) => p.textClick(trigger).then(() => p.textClick(label, '[role="menuitem"]'));
try {
  await once(bridge.server, "listening");
  browser = await firefox();
  const p = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 390, height: 640 });
  await p.until(() => !!document.querySelector(".xterm-rows")?.textContent, "fixture TUI terminal");
  await fill(p, input, "unsent draft");
  await menu(p, "Herdview menu", "Agents");
  await menu(p, "Herdview menu", "Workbench");
  await p.until((selector) => document.querySelector(selector)?.value === "unsent draft", "draft survives leaving the pane", 4000, input);
  const rc = await snapshot();
  const workspace = rc.workspaces[0];
  assert.match(workspace.label, /fixture/i);
  await menu(p, "Herdview menu", "New terminal or workspace…");
  await p.eval(() => { const s = document.querySelector("dialog[open] select"); s.value = "tui-tab"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  const label = `HV isolated ${Date.now()}`;
  await fill(p, 'dialog[open] input', label);
  await p.textClick("Create");
  // A fresh pane has no title of its own: its tab label is what the picker and trail show.
  await p.until((label) => document.querySelector('button.hv-pane-picker')?.textContent.includes(label) &&
    [...document.querySelectorAll('main section[aria-label="Terminal"] header [title]')].some((el) => el.title.includes(label)), "new TUI tab auto-selected", 5000, label);
  const row = (await snapshot()).tabs.find((tab) => tab.label === label);
  assert.ok(row);
  let panes = (await snapshot()).panes.filter((pane) => pane.tab_id === row.tab_id);
  assert.equal(panes.length, 1);
  const paneId = panes[0].pane_id;
  await fill(p, input, "printf '%s\\n' VN_HV_\\\"terminal\\\"");
  await p.textClick("Paste without Enter");
  await p.until((selector) => document.querySelector(selector)?.value === "", "non-submitting paste accepted", 5000, input);
  const before = await tui.request("pane.read", { pane_id: paneId, source: "recent", lines: 30 });
  assert.ok(!JSON.stringify(before).includes("VN_HV_\"terminal\"\n"));
  await p.textClick("Enter");
  await p.until(() => [...document.querySelectorAll(".xterm-rows > div")].some((row) => row.textContent.includes('VN_HV_"terminal"')), "terminal output after Enter", 6500);
  await menu(p, "Terminal actions", "Rename terminal…");
  await fill(p, "dialog[open] input", "Fixture renamed");
  await p.textClick("Save label");
  await p.until(() => document.querySelector('button.hv-pane-picker')?.textContent.includes("Fixture renamed"), "renamed pane");
  await menu(p, "Terminal actions", "Split Herdr pane down");
  await p.until((old) => {
    const next = document.querySelector('main section[aria-label="Terminal"] header button code')?.textContent;
    return !!next && next !== old;
  }, "new split selected", 6500, paneId);
  panes = (await snapshot()).panes.filter((pane) => pane.tab_id === row.tab_id);
  assert.equal(panes.length, 2);
  await menu(p, "Terminal actions", "Close pane");
  await p.textClick("Cancel");
  assert.equal((await snapshot()).panes.filter((pane) => pane.tab_id === row.tab_id).length, 2);
  await menu(p, "Terminal actions", "Close pane");
  await p.textClick("Close pane");
  await p.until(() => !document.querySelector("dialog[open]"), "close confirmed");
  assert.equal((await snapshot()).panes.filter((pane) => pane.tab_id === row.tab_id).length, 1);
  // The pane is now a real terminal: keys go through xterm, the screen comes back as the pane's own cells.
  await p.viewport({ width: 1440, height: 900 });
  await p.until(() => document.querySelector(".xterm-helper-textarea") === document.activeElement, "terminal takes keyboard focus on desktop", 4000);
  const stamp = Date.now();
  const typeLine = (line) => p.eval((line) => {
    const input = document.querySelector(".xterm-helper-textarea");
    for (const data of line) input.dispatchEvent(new InputEvent("input", { bubbles: true, data, inputType: "insertText" }));
  }, line);
  const press = (key, keyCode, mods = {}) => p.eval((key, keyCode, mods) => {
    document.querySelector(".xterm-helper-textarea").dispatchEvent(new KeyboardEvent("keydown", { key, keyCode, bubbles: true, cancelable: true, ...mods }));
  }, key, keyCode, mods);
  const screen = () => p.eval(() => [...document.querySelectorAll(".xterm-rows > div")].map((row) => row.textContent).join("\n"));
  await p.until((stamp) => document.querySelector('main section[aria-label="Terminal"]')?.textContent.includes("120×40"), "grid matches the pane's cells", 5000, stamp);
  await typeLine(`printf '\\033[31m%s\\033[0m\\n' RED_LIVE_${stamp}`);
  await press("Enter", 13);
  await p.until((stamp) => [...document.querySelectorAll(".xterm-rows .xterm-fg-1")].some((span) => span.textContent.includes(`RED_LIVE_${stamp}`)), "coloured output drawn from the real pane", 8000, stamp);
  await typeLine(`echo HIST_${stamp}`);
  await press("Enter", 13);
  await p.until((needle) => {
    const rows = [...document.querySelectorAll(".xterm-rows > div")].map((row) => row.textContent);
    return rows.some((row, i) => row.includes(needle) && rows.slice(i + 1).some((later) => later.trim() === needle.replace("echo ", "")));
  }, "command and its output in the pane", 8000, `HIST_${stamp}`);
  await press("ArrowUp", 38);
  await p.until((needle) => [...document.querySelectorAll(".xterm-rows > div")].filter((row) => row.textContent.includes(needle)).length >= 2, "ArrowUp recalled the last command through readline", 5000, `echo HIST_${stamp}`);
  await press("c", 67, { ctrlKey: true });
  await p.eval((stamp) => {
    const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: { getData: () => "echo PASTED_" + stamp } });
    document.querySelector(".xterm-helper-textarea").dispatchEvent(paste);
  }, stamp);
  await p.until((stamp) => [...document.querySelectorAll(".xterm-rows > div")].some((row) => row.textContent.includes(`echo PASTED_${stamp}`)), "paste landed on the prompt", 5000, stamp);
  await press("Enter", 13);
  await p.until((stamp) => [...document.querySelectorAll(".xterm-rows > div")].some((row) => row.textContent.trim() === `PASTED_${stamp}`), "pasted command ran", 8000, stamp);
  await menu(p, "Herdview menu", "New terminal or workspace…");
  await p.eval(() => { const s = document.querySelector("dialog[open] select"); s.value = "hc"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await fill(p, "dialog[open] input", `hv-fixture-${Date.now()}`);
  await p.textClick("Create");
  await p.until(() => document.querySelector("main").textContent.includes("Live · interactive"), "hc attach readiness", 10000);
  const terminal = p.eval(() => [...document.querySelectorAll(".xterm-rows")].map((el) => el.textContent).join(""));
  assert.equal((await terminal).includes("ISOLATED_HC_OK"), false);
  await p.eval(() => {
    const input = document.querySelector(".xterm-helper-textarea");
    input.focus();
    // xterm turns the textarea's input events into attach.input bytes; \r is the Enter key.
    const line = 'printf "\\n%s\\n" ISOLATED_HC_OK' + String.fromCharCode(13);
    for (const data of line) input.dispatchEvent(new InputEvent("input", { bubbles: true, data, inputType: "insertText" }));
  });
  await p.until(() => [...document.querySelectorAll(".xterm-rows")].some((el) => el.textContent.includes("ISOLATED_HC_OK")), "hc typed line, Enter and streamed output", 8000);
  // Jump to bottom (A14) on the real stream: 150 lines of scrollback, scroll xterm back, jump, the end shows again.
  await p.eval(() => {
    const input = document.querySelector(".xterm-helper-textarea");
    input.focus();
    const line = "seq 1 150" + String.fromCharCode(13);
    for (const data of line) input.dispatchEvent(new InputEvent("input", { bubbles: true, data, inputType: "insertText" }));
  });
  await p.until(() => [...document.querySelectorAll(".xterm-rows > div")].some((row) => row.textContent.trim() === "150"), "hc scrollback filled", 8000);
  // Wait for the shell prompt after the command so no late line scrolls the view back down.
  await p.until(() => /\$\s*$/.test([...document.querySelectorAll(".xterm-rows > div")].map((row) => row.textContent).filter((text) => text.trim()).at(-1) ?? ""), "prompt after the command", 8000);
  // xterm scrolls its own viewport for Shift+PageUp (an application key, not sent to the PTY).
  const showsEnd = () => p.eval(() => [...document.querySelectorAll(".xterm-rows > div")].some((row) => row.textContent.trim() === "150"));
  for (let pages = 0; pages < 4 && (pages === 0 || await showsEnd()); pages++) {
    await press("PageUp", 33, { shiftKey: true });
    await new Promise((r) => setTimeout(r, 300));
  }
  await p.until(() => !!document.querySelector('button[aria-label="Jump to bottom"]'), "jump button while scrolled back on the real stream", 4000);
  assert.equal(await showsEnd(), false, "the viewport is away from the end");
  await p.textClick("Jump to bottom");
  await p.until(() => [...document.querySelectorAll(".xterm-rows > div")].some((row) => row.textContent.trim() === "150") && !document.querySelector('button[aria-label="Jump to bottom"]'), "jump to bottom returned to the live end", 4000);
  assert.deepEqual(p.err(), []);
  console.log(`Firefox ${browser.ver}: real isolated Herdr 0.9.5 + hc 0.1.21, mobile draft, tab/split/rename/confirmed close, paste vs Enter, and interactive xterm output, and the Herdr pane as a real terminal: 120×40 grid, coloured output, readline history via ArrowUp, bracketed paste, jump to bottom on 150 real scrollback lines`);
} finally { await browser?.close(); bridge.close(); }
