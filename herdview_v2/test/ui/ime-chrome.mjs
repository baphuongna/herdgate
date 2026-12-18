// Matrix row `ime` (ticket 09 owns the Diagnostics half; 07's workbench-ime-chrome.mjs owns the input half). Run:
//   HV_CHROME_BIN=... node test/ui/ime-chrome.mjs   (manifest: suite "ime", browser "chrome")
// A phone's soft keyboard through Chrome's own input pipeline types into the Workbench's native pane (a composing
// word, then a character the pane's xterm leaves behind), and the suite ENDS on Settings > About > Diagnostics >
// Keyboard: the tab names the device (pointer=coarse), the Telex switch, the echo state, the events with their
// `via=` and `key=` words and NEVER the typed text; "Copy report" puts the `## Keyboard (IME)` section on the
// clipboard with `+Nms` lines oldest first. A fake backend; nothing here touches a real Herdr.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";
import { chrome } from "./chrome.mjs";

const input = ".xterm-helper-textarea";
const DIAG = `[data-testid="${TESTID.settings.diagnostics}"]`;
const KEYBOARD = `[data-testid="${TESTID.settings.diagnosticsKeyboard}"]`;
// The button said "Copy report" until learn-4 ticket 06 made it "Copy"; an id does not change with a word.
const COPY = `[data-testid="${TESTID.settings.diagnosticsCopy}"]`;
const bytesOf = (text) => new TextEncoder().encode(text);
const app = await startApp({ fixture: "fake", seed: (backend) => {
  backend.rpcHandler = (method) => (method === "terminal.list" ? { terminals: [{ address: "t1" }] } : null);
} });
const browser = await chrome({ mobile: true, width: 390, height: 844 });
const p = browser.page;
try {
  // The setup guide opens once on a first run and would take the focus; its own suite (guide-firefox) covers it.
  await p.goto(`${app.url}/`);
  await delay(800);
  await p.eval(() => { localStorage.setItem("herdview.pref.s8.guideDone", "true"); localStorage.setItem("herdview.pref.s8.tipsDone", "true"); });
  const before = app.hc.attachOpens.length;
  await p.goto(`${app.url}/`);
  for (const end = Date.now() + 12000; app.hc.attachOpens.length <= before;) { assert.ok(Date.now() < end, "the native terminal attached"); await delay(50); }
  await delay(500);
  const open = app.hc.attachOpens.at(-1);
  app.hc.streamOf(open.device, open.params.terminal)?.push(bytesOf("\x1b[?2004h\x1b[33mREADY\x1b[0m\r\n$ "));
  await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("READY"), "first frame", 10000);
  await delay(600);
  const [x, y] = await p.eval(() => { const r = document.querySelector(".xterm-screen").getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + Math.min(200, r.height / 2))]; });
  await p.tap(x, y);
  await p.until((sel) => document.activeElement?.matches(sel) ?? false, "the tap focused the terminal", 6000, input);
  await delay(300);

  // A composing keyboard: keydown 229 before each step, the word committed, then one plain letter.
  for (const text of ["c", "ch", "cha", "chao"]) { await p.keyDown("Process", "", 229); await p.ime(text); await delay(120); }
  await p.keyDown("Process", "", 229); await p.ime("chào "); await delay(120);
  await p.keyDown("Process", "", 229); await p.commit("chào ");
  await delay(700);
  await p.key("l", "KeyL", 76, "l");
  await delay(500);

  // The Keyboard tab: Settings > About > Diagnostics (a layer on top of the Workbench; the pane stays attached below).
  await p.eval(() => { location.hash = "#settings/about"; });
  const open9 = `[data-testid="${TESTID.settings.diagnosticsOpen}"]`;
  await p.until((sel) => !!document.querySelector(sel), "the About section", 8000, open9);
  await p.eval((sel) => document.querySelector(sel).click(), open9);
  await p.until((sel) => !!document.querySelector(sel), "the diagnostics dialog", 6000, DIAG);
  await delay(400);
  await p.eval((sel) => { [...document.querySelectorAll(`${sel} [role="tab"]`)].find((n) => n.getClientRects().length && /^Keyboard/.test((n.innerText ?? "").trim()))?.click(); }, DIAG);
  await p.until((sel) => !!document.querySelector(sel), "the Keyboard tab", 6000, KEYBOARD);
  await delay(300);
  const tab = await p.eval((sel) => document.querySelector(sel).innerText, KEYBOARD);
  assert.match(tab, /pointer=coarse/, "the tab names the device: a coarse pointer");
  assert.match(tab, / telex=/, "the tab names the Telex switch");
  assert.match(tab, /emitted=\d+/, "each entry names what the pane was sent (a count, not the text)");
  for (const word of ["compositionstart", "via=xterm"]) assert.ok(tab.includes(word), `the tab shows "${word}"`);
  for (const typed of ["chào", "chao"]) assert.equal(tab.includes(typed), false, `the tab never shows the typed text "${typed}"`);

  // "Copy": the same section, on the clipboard (faked).
  await p.eval(() => {
    const writes = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (text) => { writes.push(text); return Promise.resolve(); } } });
    window.__reportWrites = writes;
  });
  await p.eval((sel) => { [...document.querySelectorAll(sel)].find((b) => b.getClientRects().length)?.click(); }, COPY);
  await p.until(() => (window.__reportWrites ?? []).length === 1, "one clipboard write", 4000);
  const report = await p.eval(() => window.__reportWrites[0]);
  assert.match(report, /^## Keyboard \(IME\)$/m, "the report carries the Keyboard section");
  assert.match(report, /^- device: pointer=coarse/m, "the report carries the device line");
  const times = [...report.matchAll(/^\+(\d+)ms /gm)].map((match) => Number(match[1]));
  assert.ok(times.length >= 5, `the report lists the entries (${times.length} lines)`);
  assert.deepEqual(times, [...times].sort((a, b) => a - b), "the report lists the entries oldest first");

  // "Clear feed" empties the tab.
  await p.eval((sel) => { [...document.querySelectorAll(`${sel} button`)].find((b) => b.getClientRects().length && (b.innerText ?? "").trim() === "Clear feed")?.click(); }, DIAG);
  await p.until((sel) => /No keyboard events recorded yet/.test(document.querySelector(sel)?.innerText ?? ""), "the cleared feed", 4000, KEYBOARD);
  // Known, not mine: the app-wide CSP (default-src none) blocks /manifest.webmanifest in Chrome; reported to the coordinator.
  assert.deepEqual(p.errors().filter((text) => !/manifest\.webmanifest/.test(text)), [], "no page errors");
  console.log("PASS ime: the Keyboard tab names the device and the events without the typed text; Copy report and Clear feed work");
} finally {
  await browser.close();
  await app.close();
}
process.exit(0);
