// Matrix rows `workbench`, `terminal-input`, `terminal-find`, `s5-workbench`, `s3-input`, `s7-chat`, `s7b-composer`,
// `ux-chat-sheet` (ticket 07, FAKE backends over the real /ws and the real adapter: acceptance for behaviour, never for
// the real-herdr rows). Run: FIREFOX_BIN=... node test/ui/workbench-firefox.mjs  (or `npm run verify -- --only workbench`)
// Checks, hc app: the pane attaches; first-byte latency (median of 10, printed); typed input arrives in order, once;
// a key press is one `terminal.keys`; the composer sends once and clears its draft; the chat sheet opens over the pane
// and closes back; the xterm DOM node is mounted once across a theme change, the sheet and a tab-less re-render;
// Mod+F finds; a reload lands on the same pane; a `#pane=` link opens its pane. Read app: input off and says why.
// Herdr app: tabs, a split drawn from Herdr's rectangles, a divider drag sends `layout.set_split_ratio` inside the
// floor, the keyboard moves it too, "Paste without Enter" sends `pane.send_input` with no keys.
// Shots (1440x900 and 390x844, dark and light, plus after a split) go to tickets/07-shots/.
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
const text = (bytes) => new TextDecoder().decode(bytes);
const median = (values) => { const s = [...values].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const until = async (check, label, ms = 8000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "Alpha workspace", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "Tab one", focused: true }, { workspace_id: "w1", tab_id: "t2", label: "Tab two" }],
  panes: [
    { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "First pane", focused: true, cwd: "/work/alpha" },
    { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p4", label: "Sibling pane", cwd: "/work/alpha" },
    { workspace_id: "w1", tab_id: "t2", pane_id: "w1:p2", label: "Second pane", cwd: "/work/beta" },
  ],
  layouts: [{
    workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 },
    panes: [{ pane_id: "w1:p1", focused: true, rect: { x: 0, y: 0, width: 60, height: 40 } }, { pane_id: "w1:p4", rect: { x: 60, y: 0, width: 40, height: 40 } }],
    splits: [{ path: [], direction: "right", ratio: 0.6, area: { x: 0, y: 0, width: 100, height: 40 } }],
  }],
};

const hcApp = (scope = "act") => startApp({ fixture: "fake", scope, seed: (hc) => {
  hc.rpcHandler = (method) => (method === "terminal.list" ? { terminals: [{ address: "t1" }] } : null);
} });
const tuiApp = () => startApp({ fixture: "fake", seed: (hc) => { hc.online = false; }, seedTui: (tui) => {
  tui.nativeTerminal = true;
  tui.rpcHandler = (method, params) => {
    if (method === "session.snapshot") return { snapshot };
    if (method === "pane.read") return { text: `Peek of ${params.pane_id}\r\n$ ` };
    return null;
  };
} });

const attached = async (backend) => {
  await until(() => backend.attachOpens.length >= 1, "an attach was opened");
  const { device, params } = backend.attachOpens.at(-1);
  return { stream: backend.streamOf(device, params.terminal), terminal: params.terminal };
};
const typed = (backend) => backend.inputs.map((entry) => text(entry.bytes)).join("");

const browser = await firefox();
const apps = [];
try {
  // ---- hc: attach, latency, input, keys, composer, sheet, no remount, find, reload, deep link ----
  const hc = await hcApp(); apps.push(hc);
  const page = await browser.page(`${hc.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  const count = (selector) => page.eval((s) => document.querySelectorAll(s).length, selector);
  const attr = (selector, name) => page.eval((s, n) => document.querySelector(s)?.getAttribute(n) ?? null, selector, name);
  await page.until(() => !!document.querySelector('[data-testid="workbench-pane-terminal"][data-live]'), "the terminal is live", 12000).catch(async () => {
    await until(async () => (await count(id(W.paneTerminal))) > 0, "a pane terminal", 12000);
  });
  const { stream } = await attached(hc.hc);
  stream.push(bytesOf("ready$ "));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("ready$"), "first frame", 8000);
  assert.equal(await attr(id(W.paneTerminal), "data-live"), "true", "the view says it is live");
  const mountsBefore = await attr(id(W.paneTerminal), "data-mount");

  // first-byte latency: Date.now() before the push (node) and when the row shows the marker (page); one clock.
  const samples = [];
  for (let i = 0; i < 10; i += 1) {
    const marker = `m${i}x`;
    await page.eval((mark) => {
      window.__seen = null;
      new MutationObserver((_, observer) => {
        if (document.querySelector(".xterm-rows")?.textContent.includes(mark)) { window.__seen = Date.now(); observer.disconnect(); }
      }).observe(document.querySelector(".xterm-rows"), { subtree: true, childList: true, characterData: true });
    }, marker);
    const sent = Date.now();
    stream.push(bytesOf(marker));
    await page.until(() => window.__seen !== null, `marker ${marker}`, 5000);
    samples.push((await page.eval(() => window.__seen)) - sent);
    await delay(60);
  }
  const first = median(samples);
  console.log(`first-byte latency (push -> painted), ms: median ${first} of ${samples.join(",")}`);
  assert.ok(first < 500, `first byte painted within 500 ms (median ${first})`);

  // typed input: in order, exactly once.
  await page.eval(() => document.querySelector(".xterm-helper-textarea")?.focus());
  for (const ch of "abc") await page.key(ch);
  await until(() => typed(hc.hc) === "abc", `input arrived once, in order (got ${JSON.stringify(typed(hc.hc))})`);
  await delay(300);
  assert.equal(typed(hc.hc), "abc", "no byte arrived twice");

  // a key press is one terminal.keys; Ctrl latches for one key.
  const keysBefore = hc.hc.rpcCalls.filter((call) => call.method === "terminal.keys").length;
  await page.click(`${id(W.key)}[data-key="Esc"]`);
  await until(() => hc.hc.rpcCalls.filter((call) => call.method === "terminal.keys").length === keysBefore + 1, "one terminal.keys for Esc");
  assert.deepEqual(hc.hc.rpcCalls.filter((call) => call.method === "terminal.keys").at(-1).params.keys, ["Escape"]);

  // chat sheet: opens over the pane, composer sends once and clears, Escape closes back to the row.
  await page.click(`${id(W.chatRow)} button`);
  await page.until(() => !!document.querySelector("dialog[open]"), "the sheet opened");
  await page.eval(() => {
    const field = document.querySelector('[data-testid="workbench-composer-draft"]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, "ls -la");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.click(id(W.composerSend));
  await until(() => hc.hc.rpcCalls.filter((call) => call.method === "terminal.send").length === 1, "one terminal.send");
  assert.equal(hc.hc.rpcCalls.find((call) => call.method === "terminal.send").params.text, "ls -la");
  await page.until(() => document.querySelector('[data-testid="workbench-composer-draft"]').value === "", "draft cleared");
  assert.equal(await count(id(W.composerPaste)), 0, "hc has no Paste without Enter (the lib refuses it there)");
  await page.key("");
  await page.until(() => !document.querySelector("dialog[open]"), "the sheet closed");

  // no remount: theme change and the sheet leave the same xterm node (data-mount unchanged).
  await page.eval(() => { document.documentElement.dataset.theme = "light"; });
  await delay(300);
  await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
  assert.equal(await attr(id(W.paneTerminal), "data-mount"), mountsBefore, "the terminal was mounted once");

  // find.
  stream.push(bytesOf("\r\nneedle in a haystack\r\n"));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("needle"), "needle drawn");
  await page.eval(() => document.querySelector(".xterm-helper-textarea")?.focus());
  await page.eval(() => document.querySelector('[data-testid="workbench-pane-terminal"]').dispatchEvent(new KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true, cancelable: true })));
  await page.until(() => !!document.querySelector('[data-testid="workbench-find"]'), "the find bar opened");
  // The query outlives the bar: Escape unmounts the bar, Mod+F brings it back with the same query (ticket 12 open item:
  // the split that moved the query into the bar lost it on every close).
  await page.eval(() => {
    const input = document.querySelector('[data-testid="workbench-find"] input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "needle");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.until(() => document.querySelector('[data-testid="workbench-find"] input')?.value === "needle", "query typed");
  await page.eval(() => document.querySelector('[data-testid="workbench-find"] input').dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  await page.until(() => !document.querySelector('[data-testid="workbench-find"]'), "the find bar closed");
  await page.eval(() => document.querySelector('[data-testid="workbench-pane-terminal"]').dispatchEvent(new KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true, cancelable: true })));
  await page.until(() => !!document.querySelector('[data-testid="workbench-find"]'), "the find bar reopened");
  assert.equal(await page.eval(() => document.querySelector('[data-testid="workbench-find"] input')?.value), "needle", "the find query survives closing the bar");

  // shots: dark/light at both sizes.
  for (const theme of ["dark", "light"]) {
    await page.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
    await delay(200);
    writeFileSync(new URL(`workbench-1440-${theme}.png`, SHOTS), await page.screenshot());
  }
  const phone = await browser.page(`${hc.url}/`, { width: 390, height: 844 });
  await until(async () => (await phone.eval(() => document.querySelectorAll('[data-testid="workbench-key"]').length)) > 0, "phone key row");
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const theme of ["dark", "light"]) {
    await phone.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
    await delay(200);
    writeFileSync(new URL(`workbench-390-${theme}.png`, SHOTS), await phone.screenshot());
  }
  await phone.click(id(W.phoneKeyboard));
  await phone.until((sel) => !!document.querySelector(sel), "phone input opened at 390", 5000, `${id(W.chatRow)} button`);
  await phone.click(`${id(W.chatRow)} button`);
  await phone.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.textContent.trim() === "Session tools"), "Session tools in input ⋯ menu at 390", 5000);
  await phone.eval(() => [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent.trim() === "Session tools").click());
  await phone.until(() => !!document.querySelector("dialog[open]"), "the sheet opened at 390");
  for (const theme of ["dark", "light"]) {
    await phone.eval((value) => { document.documentElement.dataset.theme = value; }, theme);
    await delay(900); // let the sheet's open transition and the theme settle before the shot
    // every button in the sheet shows its words (a blank pill was the bug this guards)
    assert.equal(await phone.eval(() => [...document.querySelectorAll("dialog[open] button")].filter((b) => b.getAttribute("aria-label") === null && !b.textContent.trim()).length), 0, `no unlabeled sheet button (${theme})`);
    writeFileSync(new URL(`chat-sheet-390-${theme}.png`, SHOTS), await phone.screenshot());
  }
  await phone.key("");

  // reload lands on a pane; a #pane= link opens its pane.
  await page.navigate(`${hc.url}/`);
  await until(async () => (await count(id(W.paneTerminal))) === 1, "the pane after reload", 12000);
  assert.equal(await attr(id(W.paneTerminal), "data-key"), "hc:t1");
  await page.navigate(`${hc.url}/#pane=t1`);
  await until(async () => (await attr(id(W.paneTerminal), "data-key")) === "hc:t1", "legacy #pane= link");
  assert.deepEqual(page.err(), [], "no console errors");

  // ---- read scope: input off and the reason shown ----
  const read = await hcApp("read"); apps.push(read);
  const readPage = await browser.page(`${read.url}/`, { width: 1440, height: 900 });
  await until(async () => (await readPage.eval(() => document.querySelectorAll('[data-testid="workbench-scope-note"]').length)) === 1, "the read-only note");
  assert.equal(await readPage.eval(() => [...document.querySelectorAll('[data-testid="workbench-key"]')].every((b) => b.disabled)), true, "keys disabled in read scope");

  // ---- Herdr: tabs, split, divider, paste ----
  const herdr = await tuiApp(); apps.push(herdr);
  const tui = herdr.tui;
  const hp = await browser.page(`${herdr.url}/`, { width: 1440, height: 900 });
  await until(async () => (await hp.eval(() => document.querySelectorAll('[data-testid="workbench-pane"]').length)) === 2, "two panes of the split", 12000);
  const strip = await hp.eval(() => [...document.querySelectorAll('[data-testid="workbench-tabs"] [role="tab"]')].map((el) => el.dataset.tab));
  assert.deepEqual(strip, ["t1", "t2"], `two tabs in the workbench strip: ${strip}`);
  assert.equal(await hp.eval(() => document.querySelectorAll('[data-testid="workbench-divider"]').length), 1, "one divider");
  const boxes = await hp.eval(() => [...document.querySelectorAll('[data-testid="workbench-pane"]')].map((el) => Math.round(el.getBoundingClientRect().width)));
  assert.ok(Math.abs(boxes[0] / (boxes[0] + boxes[1]) - 0.6) < 0.03, `the split follows Herdr's 60/40 (${boxes})`);
  // the native panes attach (scope act + nativeTerminal): bytes pushed on the first pane's stream are painted there.
  await until(() => tui.attachOpens.some((open) => open.params.terminal === "tui:w1:p1"), "the first Herdr pane attached");
  const open = tui.attachOpens.find((entry) => entry.params.terminal === "tui:w1:p1");
  tui.streamOf(open.device, "tui:w1:p1").push(bytesOf("native p1$ "));
  await hp.until(() => [...document.querySelectorAll('[data-testid="workbench-pane"][data-key="tui:w1:p1"] .xterm-rows')].some((rows) => rows.textContent.includes("native p1$")), "native bytes painted in the first pane", 8000);
  await hp.eval(() => document.querySelector('[data-testid="workbench-pane"][data-key="tui:w1:p1"] .xterm-helper-textarea')?.focus());
  for (const ch of "ok") await hp.key(ch);
  await until(() => typed(tui) === "ok", `native input arrived once (got ${JSON.stringify(typed(tui))})`);
  writeFileSync(new URL("workbench-split-1440-dark.png", SHOTS), await hp.screenshot());

  // keyboard on the divider: ArrowRight asks for a larger ratio, inside the floor.
  await hp.eval(() => document.querySelector('[data-testid="workbench-divider"]').focus());
  await hp.key("");
  await until(() => tui.rpcCalls.some((call) => call.method === "layout.set_split_ratio"), "layout.set_split_ratio");
  const ratio = tui.rpcCalls.find((call) => call.method === "layout.set_split_ratio").params.ratio;
  assert.ok(ratio > 0.6 && ratio <= 0.8, `ratio ${ratio} within the floor`);

  // a drag to the far right is clamped to the floor (20 columns of 100 = 0.8).
  tui.rpcCalls.length = 0;
  const handle = await hp.eval(() => { const r = document.querySelector('[data-testid="workbench-divider"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, right: document.querySelector('[data-testid="workbench-area"]').getBoundingClientRect().right }; });
  await hp.drag({ x: handle.x, y: handle.y }, { x: handle.right - 1, y: handle.y });
  await until(() => tui.rpcCalls.some((call) => call.method === "layout.set_split_ratio"), "drag wrote a ratio");
  const dragged = tui.rpcCalls.filter((call) => call.method === "layout.set_split_ratio").at(-1).params.ratio;
  assert.ok(dragged <= 0.8 + 1e-9, `the floor holds: ratio ${dragged} <= 0.8`);

  // Paste without Enter on a Herdr pane: pane.send_input with no keys.
  await hp.click(`${id(W.chatRow)} button`);
  await hp.until(() => !!document.querySelector("dialog[open]"), "the sheet opened (Herdr)");
  await hp.eval(() => {
    const field = document.querySelector('[data-testid="workbench-composer-draft"]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, "rm -rf build");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await hp.click(id(W.composerPaste));
  await until(() => tui.rpcCalls.some((call) => call.method === "pane.send_input"), "pane.send_input");
  const pasted = tui.rpcCalls.filter((call) => call.method === "pane.send_input");
  assert.equal(pasted.length, 1, "pasted once");
  assert.deepEqual(pasted[0].params.keys, [], "no Enter appended on paste");
  assert.equal(pasted[0].params.text, "rm -rf build");
  console.log("workbench ok");
} finally {
  await browser.close();
  for (const app of apps) await app.close();
}
