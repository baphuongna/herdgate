// Run against two disposable backends only. No backend discovery or live socket fallback.
// hv/redesign-apply (02/12/2026): the terminal (pane, toolbar, composer, menus, field label) is the signed-off one,
// the shell around it (the New… dialog's Segmented, the tab strip) is the redesign's — the steps below follow each.// node test/ui/terminal-real-firefox.mjs /private/build /tmp/hv-real.XXXXXX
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
// Teardown closes what the run opened, through Herdr itself, so the next real suite finds the fixture as it was.
const ownTabs = new Set((await snapshot()).tabs.map((tab) => tab.tab_id));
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
  // The shell's one New… dialog (redesign, S2e) picks its kind on a Segmented (radiogroup), not a <select>;
  // the pane, its toolbar and its menus below are the signed-off terminal's.
  await p.textClick("Tab", 'dialog[open] [role="radio"]');
  await p.until(() => document.querySelector('dialog[open] [role="radio"][aria-checked="true"]')?.textContent.includes("Tab"), "Tab kind");
  const label = `HV isolated ${Date.now()}`;
  await fill(p, 'dialog[open] input', label);
  await p.textClick("Create Tab");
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
  // On a desk the tab is drawn whole and its divider is a real drag: a real pointer drag on the
  // grip moves the split in Herdr itself (the ratio under the pointer is written on release).
  {
    const d = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1440, height: 900 });
    await d.until(() => !!document.querySelector('[role="treeitem"]'), "desk explorer", 15000);
    await d.until((label) => [...document.querySelectorAll('[role="treeitem"]')].some((el) => !el.querySelector('[role="treeitem"]') && el.textContent.includes("Fixture renamed") && el.textContent.includes(label)), "the split tab's row in the explorer", 15000, label);
    await d.eval((label) => {
      const leaf = [...document.querySelectorAll('[role="treeitem"]')].find((el) => !el.querySelector('[role="treeitem"]') && el.textContent.includes("Fixture renamed") && el.textContent.includes(label));
      leaf.querySelector(".ui-tvc__row").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }, label);
    await d.until(() => document.querySelectorAll('[data-testid="s5-tab-pane"] .xterm-rows').length === 2, "the split tab drawn whole on the desk", 15000);
    await d.until(() => !!document.querySelector('[data-testid="s5-divider-root"]'), "the split's divider", 8000);
    const line = await d.eval(() => {
      const r = document.querySelector('[data-testid="s5-divider-root"]').getBoundingClientRect();
      const area = document.querySelector('[data-testid="s5-dividers"]').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, rise: area.height * 0.25, grip: getComputedStyle(document.querySelector('[data-testid="s5-divider-root"]'), "::after").width };
    });
    assert.equal(line.grip, "36px", "the grip is drawn at rest");
    const splitOf = async () => (await snapshot()).layouts.find((layout) => layout.tab_id === row.tab_id)?.splits?.[0]?.ratio;
    const position = () => d.eval(() => {
      const area = document.querySelector('[data-testid="s5-dividers"]').getBoundingClientRect();
      const panes = [...document.querySelectorAll('[data-testid="s5-tab-pane"]')].map((el) => el.getBoundingClientRect()).sort((a, b) => a.top - b.top);
      return { first: panes[0].bottom, second: panes[1].top, ratio: panes[0].height / area.height };
    });
    await d.drag({ x: line.x, y: line.y }, { x: line.x, y: line.y - line.rise }, { held: async () => {
      const mid = await position();
      assert.ok(Math.abs(mid.first - (line.y - line.rise)) < 2 && Math.abs(mid.first - mid.second) < 1, `both pane edges follow the pointer before release: ${JSON.stringify(mid)}`);
      assert.equal(await splitOf(), 0.5, "drag preview is local until release");
    } });
    await d.until(() => !document.querySelector('.hv-s5-divider-hint') && document.querySelector('[data-testid="s5-divider-root"]')?.getAttribute("aria-label") === "Split ratio 25 percent", "the desk confirms the new ratio", 8000);
    for (let i = 0; i < 40 && Math.abs((await splitOf()) - 0.25) > 0.02; i++) await new Promise((resolve) => setTimeout(resolve, 100));
    const ratio = await splitOf();
    assert.ok(Math.abs(ratio - 0.25) <= 0.02, `Herdr applied the dragged ratio: ${ratio}`);
    assert.ok(Math.abs((await position()).ratio - 0.25) < 0.02, "the browser keeps the resized box after commit");
    console.log(`Web resize: joined edges followed the held pointer; Herdr confirmed ${Math.round(ratio * 100)}% on release`);
    // Generate scrollback only on the disposable fixture. Real wheel events must read older output
    // in this pane, stay scrolled after polling would have run, and return to the live screen.
    await tui.request("pane.send_input", { pane_id: paneId, text: "for i in $(seq 1 100); do echo HV_WHEEL_$i; done", keys: ["Enter"] });
    const scroller = `[data-testid="s5-tab-pane"][data-pane="${paneId}"] .hv-term-scroll`;
    await d.until((sel) => document.querySelector(sel)?.textContent.includes("HV_WHEEL_100"), "live output before wheel", 8000, scroller);
    const point = await d.eval((sel) => {
      const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect();
      return { x: r.left + 24, y: r.top + 24 };
    }, scroller);
    await d.wheel(point, -180);
    await d.until((sel) => document.querySelector(sel)?.textContent.includes("HV_WHEEL_30") && document.querySelector(sel)?.scrollTop > 0, "wheel opens real scrollback in the pane", 8000, scroller);
    const top = () => d.eval((sel) => document.querySelector(sel).scrollTop, scroller);
    const initial = await top();
    await d.wheel(point, -120);
    await d.until((sel, start) => document.querySelector(sel).scrollTop < start - 20, "second wheel scrolls the displayed history", 4000, scroller, initial);
    await d.click(`${scroller.replace(" .hv-term-scroll", "")} [aria-label="Back to live"]`);
    await d.until((sel) => !document.querySelector(sel)?.textContent.includes("HV_WHEEL_30") && document.querySelector(sel)?.textContent.includes("HV_WHEEL_100"), "return to live output", 8000, scroller);
    console.log("Web scroll: real mouse wheel moved through Herdr scrollback; Back to live restored the current screen");
    await d.close();
  }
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
  await p.textClick("Terminal", 'dialog[open] [role="radio"]');
  await p.until(() => document.querySelector('dialog[open] [role="radio"][aria-checked="true"]')?.textContent.includes("Terminal"), "Terminal kind");
  await fill(p, "dialog[open] input", `hv-fixture-${Date.now()}`);
  await p.textClick("Create Terminal");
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
  // Real hc stream: scroll back through 150 lines and return to the end using xterm's own keys.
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
  assert.equal(await showsEnd(), false, "the viewport is away from the end");
  assert.equal(await p.eval(() => !!document.querySelector('button[aria-label="Jump to bottom"]')), false);
  for (let pages = 0; pages < 4 && !(await showsEnd()); pages++) {
    await press("PageDown", 34, { shiftKey: true });
    await new Promise((r) => setTimeout(r, 300));
  }
  assert.equal(await showsEnd(), true, "Shift+PageDown returned to the live end");
  assert.deepEqual(p.err(), []);
  console.log(`Firefox ${browser.ver}: real isolated Herdr 0.9.5 + hc 0.1.21, mobile draft, tab/split/rename/confirmed close, paste vs Enter, and interactive xterm output, a real pointer drag of a tab divider that Herdr applies, and the Herdr pane as a real terminal: 120×40 grid, coloured output, readline history via ArrowUp, bracketed paste, xterm scroll keys on 150 real scrollback lines`);
} finally {
  await browser?.close();
  bridge.close();
  for (const tab of (await snapshot().catch(() => ({ tabs: [] }))).tabs) {
    if (!ownTabs.has(tab.tab_id)) await tui.request("tab.close", { tab_id: tab.tab_id }).catch(() => {});
  }
}
