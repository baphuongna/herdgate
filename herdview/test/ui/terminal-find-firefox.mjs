// node test/ui/terminal-find-firefox.mjs <isolated build>
// Checklist A13 (find in history) and A14 (jump to bottom) on the TUI mirror, phone viewport, read scope:
// the query only touches xterm's buffer — no RPC beyond the inventory reads, no input, focus or resize.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { bytesOf, FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const tui = new FakeBackend("tui");
const hc = new FakeBackend("hc");
const hcRpc = hc.rpc.bind(hc);
hc.rpc = (method, params, scope) => {
  hc.rpcResult = method === "terminal.list" ? { terminals: [{ address: "hc-fixture", name: "hc find" }] } : {};
  return hcRpc(method, params, scope);
};
const live = Array.from({ length: 200 }, (_, i) => `${i === 9 || i === 59 || i === 159 ? "needle" : "filler"} line ${i + 1}\r\n`).join("");
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Find fixture" };
const history = Array.from({ length: 120 }, (_, i) => (i === 4 || i === 39 || i === 94 ? `line ${i + 1} has a needle here` : `line ${i + 1} padding text`));
const visible = Array.from({ length: 40 }, (_, i) => (i === 2 ? `row ${i + 1} with Needle inside` : i === 29 ? `row ${i + 1} with needle inside` : `row ${i + 1} nothing to see`));
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: { focused_pane_id: "p", panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane] } }
    : method === "pane.read" ? { text: (params.source === "recent" ? history : visible).join("\r\n") } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor, scope: "read", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");

// Every snippet below runs in the page, so each carries its own selectors.
const BAR = '[role="search"][aria-label="Find in pane"]';
const INPUT = 'input[aria-label="Find in pane"]';
const LABEL = `${BAR} span[aria-live]`;
const PAGE_SCROLLER = '[aria-label="Herdr pane terminal"]';
const keyOn = (p, selector, init) => p.eval((sel, init) => {
  document.querySelector(sel).dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
}, selector, init);
const typeQuery = (p, value) => p.eval((sel, value) => {
  const el = document.querySelector(sel);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, INPUT, value);
const labelIs = (p, text, ms = 6000) => p.until((sel, text) => document.querySelector(sel)?.textContent === text, `find label ${text}`, ms, LABEL, text);
/** The active match may stay where it was after a case toggle; only the count has to follow. */
const countIs = (p, count, ms = 6000) => p.until((sel, count) => new RegExp(`^(\\d+/|\\d+ matches$)`).test(document.querySelector(sel)?.textContent ?? "") && (document.querySelector(sel)?.textContent ?? "").endsWith(`/${count}`) || document.querySelector(sel)?.textContent === `${count} matches`, `find count ${count}`, ms, LABEL, count);
const decorations = (p, op, n) => p.until((op, n) => { const c = document.querySelectorAll(".xterm-decoration").length; return op === ">=" ? c >= n : c === n; }, `decorations ${op} ${n}`, 6000, op, n);
const scrollTop = (p) => p.eval((sel) => document.querySelector(sel).parentElement.scrollTop, PAGE_SCROLLER);
const gap = (p) => p.eval((sel) => { const el = document.querySelector(sel).parentElement; return el.scrollHeight - el.scrollTop - el.clientHeight; }, PAGE_SCROLLER);

let browser;
try {
  await once(bridge.server, "listening");
  browser = await firefox();
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 390, height: 740 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("row 3"), "viewport frame");

  // Viewport: Mod+F on the terminal opens the bar and suppresses the browser's own find.
  await keyOn(page, ".xterm-helper-textarea", { key: "f", code: "KeyF", ctrlKey: true });
  await page.until((sel) => !!document.querySelector(sel), "find bar opens from Mod+F", 4000, BAR);
  assert.equal(await page.eval((sel) => document.activeElement.matches(sel), INPUT), true, "the find input takes focus");
  await typeQuery(page, "needle");
  await labelIs(page, "1/2");
  await decorations(page, ">=", 2);
  await keyOn(page, INPUT, { key: "Enter", code: "Enter" });
  await labelIs(page, "2/2");
  await keyOn(page, INPUT, { key: "Enter", code: "Enter", shiftKey: true });
  await labelIs(page, "1/2");
  await page.textClick("Match case: off");
  await page.until(() => !!document.querySelector('button[aria-label="Match case: on"]'), "case toggle flips");
  await labelIs(page, "1/1", 4000); // "Needle" no longer matches
  await page.textClick("Match case: on");
  await countIs(page, 2); // both "Needle" and "needle" again; the active match stays on its row
  await page.textClick("Close find");
  await page.until((sel) => !document.querySelector(sel), "bar closes", 4000, BAR);
  await decorations(page, "==", 0);
  assert.equal(await page.eval(() => document.activeElement.matches(".xterm-helper-textarea")), true, "focus returns to the terminal");

  // Mod+F with the bar already open (focus back in the terminal) brings the focus to the query again.
  await keyOn(page, ".xterm-helper-textarea", { key: "f", code: "KeyF", ctrlKey: true });
  await page.until((sel) => !!document.querySelector(sel), "bar reopens", 4000, BAR);
  await typeQuery(page, "needle");
  await labelIs(page, "1/2");
  await page.eval(() => document.querySelector(".xterm-helper-textarea").focus());
  assert.equal(await page.eval((sel) => document.activeElement.matches(sel), INPUT), false, "focus moved to the terminal");
  await keyOn(page, ".xterm-helper-textarea", { key: "f", code: "KeyF", ctrlKey: true });
  await page.until((sel) => document.activeElement.matches(sel) && document.activeElement.selectionEnd === document.activeElement.value.length, "Mod+F refocuses the open bar and selects the query", 4000, INPUT);
  await labelIs(page, "1/2");
  await keyOn(page, INPUT, { key: "Escape", code: "Escape" });
  await page.until((sel) => !document.querySelector(sel), "Escape closes the bar again", 4000, BAR);

  // History (600): three matches down a long grid the page scrolls; each step brings its row into view.
  await page.textClick("History (600)");
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("line 120"), "history frame", 8000);
  await page.until(() => !!document.querySelector('button[aria-label="Jump to bottom"]'), "jump button while scrolled up", 4000);
  await page.textClick("Find in pane");
  await page.until((sel) => !!document.querySelector(sel), "find bar opens from the toolbar", 4000, BAR);
  await typeQuery(page, "needle");
  await labelIs(page, "1/3");
  await decorations(page, ">=", 3);
  const before = await scrollTop(page);
  await page.textClick("Next match");
  await labelIs(page, "2/3");
  await page.until((sel, expected) => document.querySelector(sel).parentElement.scrollTop > expected, "the page scrolled to the second match", 4000, PAGE_SCROLLER, before);
  assert.ok((await gap(page)) > 0, "the history grid is taller than the pane");
  await page.textClick("Next match");
  await labelIs(page, "3/3");
  await page.textClick("Previous match");
  await labelIs(page, "2/3");
  await keyOn(page, INPUT, { key: "Escape", code: "Escape" });
  await page.until((sel) => !document.querySelector(sel), "Escape closes the bar", 4000, BAR);

  // Jump to bottom: scroll back to the top, then the button returns to the latest line.
  await page.eval((sel) => { const el = document.querySelector(sel).parentElement; el.scrollTop = 0; el.dispatchEvent(new Event("scroll")); }, PAGE_SCROLLER);
  await page.until(() => !!document.querySelector('button[aria-label="Jump to bottom"]'), "jump button after scrolling up");
  assert.equal(await page.eval(() => getComputedStyle(document.querySelector('button[aria-label="Jump to bottom"]')).position), "absolute", "the mirror's jump button floats over the mirror");
  await page.textClick("Jump to bottom");
  await page.until((sel) => { const el = document.querySelector(sel).parentElement; return el.scrollHeight - el.scrollTop - el.clientHeight <= 8; }, "scrolled to the bottom", 4000, PAGE_SCROLLER);
  await page.until(() => !document.querySelector('button[aria-label="Jump to bottom"]'), "jump button hides at the bottom", 4000);
  assert.equal(await page.eval(() => { const main = document.querySelector("main"); return main.scrollWidth <= main.clientWidth + 1; }), true, "no horizontal overflow of the pane");

  assert.deepEqual(page.err(), []);

  // hc live stream on a desktop viewport: the same bar searches xterm's own scrollback and the addon
  // scrolls xterm's viewport to each match; "jump to bottom" returns to the live end.
  const desktop = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1280, height: 800 });
  await desktop.until(() => !!document.querySelector('[role="treeitem"][data-id="hc:hc-fixture"] .ui-tvc__row'), "hc row in the explorer");
  await desktop.eval(() => document.querySelector('[role="treeitem"][data-id="hc:hc-fixture"] .ui-tvc__row').click());
  await until(() => hc.attachOpens.length === 1, 8000);
  const { device, params } = hc.attachOpens[0];
  const stream = hc.streamOf(device, params.terminal);
  stream.push(bytesOf(live));
  await desktop.until(() => document.querySelector(".xterm-rows")?.textContent.includes("line 200"), "live frame");
  await desktop.until(() => !!document.querySelector('button[aria-label="Find in pane"]:not([disabled])'), "live find button", 6000);
  await desktop.textClick("Find in pane");
  await desktop.until((sel) => !!document.querySelector(sel), "live find bar", 4000, BAR);
  await desktop.eval((sel, value) => {
    const el = document.querySelector(sel);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, INPUT, "needle");
  await desktop.until((sel) => document.querySelector(sel)?.textContent === "1/3", "live matches counted", 6000, LABEL);
  // Only rows inside xterm's viewport get decoration elements; the other two matches are off-screen.
  await desktop.until(() => document.querySelectorAll(".xterm-decoration").length >= 1, "live match highlighted");
  // xterm 6 scrolls through its own scrollable element, so the proof is what the viewport shows.
  const rowsText = () => document.querySelector(".xterm-rows")?.textContent ?? "";
  await desktop.until(() => document.querySelector(".xterm-rows")?.textContent.includes("needle line 10"), "live viewport scrolled back to the first match", 4000);
  await desktop.until(() => !!document.querySelector('button[aria-label="Jump to bottom"]'), "jump button on the live view");
  assert.equal(await desktop.eval(() => getComputedStyle(document.querySelector('button[aria-label="Jump to bottom"]')).position), "absolute", "the jump button floats over the mirror, never in its flow");
  await desktop.textClick("Jump to bottom");
  // The stream ends with CRLF, so the live end is the row "filler line 199" plus the empty prompt line.
  await desktop.until(() => { const text = document.querySelector(".xterm-rows")?.textContent ?? ""; return text.includes("filler line 199") && !text.includes("needle line 10"); }, "live view back at the bottom", 4000);
  await desktop.until(() => !document.querySelector('button[aria-label="Jump to bottom"]'), "live jump button hides");
  // A jump may leave the active match anywhere, and the addon re-highlights ~200 ms after the scroll
  // bar's appearance changes the layout (which drops the active index), so wait for the label to hold
  // still for 600 ms, then check "next" relative to where the active match is (from the top if none).
  const settledLabel = async (p) => {
    let last = null;
    let stable = 0;
    for (let i = 0; i < 40; i++) {
      const now = await p.eval((sel) => document.querySelector(sel)?.textContent ?? "", LABEL);
      stable = now === last ? stable + 1 : 0;
      if (now && stable >= 4) return now;
      last = now;
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error(`live label never settled (${last})`);
  };
  const settled = await settledLabel(desktop);
  const match = /^(\d+)\/(\d+)$/.exec(settled);
  const total = match ? Number(match[2]) : Number(/^(\d+) matches$/.exec(settled)?.[1]);
  const beforeIndex = match ? Number(match[1]) : 0;
  const expected = (beforeIndex % total) + 1;
  await desktop.textClick("Next match");
  await desktop.until((sel, text) => document.querySelector(sel)?.textContent === text, `live next match ${expected}/${total}`, 4000, LABEL, `${expected}/${total}`);
  await desktop.until((line) => document.querySelector(".xterm-rows")?.textContent.includes(`needle line ${line}`), "live viewport moved to that match", 4000, [0, 10, 60, 160][expected]);

  // A reopened stream is a new xterm: the open bar runs its query again once output arrives.
  stream.end("fixture closed");
  await desktop.until(() => !!document.querySelector("button") && [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Reopen stream"), "stream ended banner", 4000);
  await desktop.textClick("Reopen stream");
  await until(() => hc.attachOpens.length === 2, 8000);
  const reopened = hc.attachOpens[1];
  const stream2 = hc.streamOf(reopened.device, reopened.params.terminal);
  stream2.push(bytesOf(live));
  // The addon resumes at the match nearest the cursor (the end of the stream): the last one.
  await desktop.until((sel) => document.querySelector(sel)?.textContent === "3/3", "the open bar's query runs again on the reopened stream", 8000, LABEL);
  await desktop.textClick("Next match");
  await desktop.until((sel) => document.querySelector(sel)?.textContent === "1/3", "stepping wraps on the reopened stream", 4000, LABEL);
  await desktop.until(() => document.querySelector(".xterm-rows")?.textContent.includes("needle line 10"), "the viewport moved to the first match", 4000);
  // Only matches inside xterm's viewport get decoration elements; the first one is now on screen.
  await desktop.until(() => document.querySelectorAll(".xterm-decoration").length >= 1, "highlights are back on the reopened stream");

  // Leaving the pane with the bar open and a query active unmounts xterm under the find bar cleanly.
  await desktop.eval(() => document.querySelector('[role="treeitem"][data-id="tui:p"] .ui-tvc__row').click());
  await desktop.until(() => !document.querySelector('[role="search"][aria-label="Find in pane"]'), "the bar went away with its pane", 4000);
  await desktop.until(() => document.querySelector(".xterm-rows")?.textContent.includes("row 3"), "the TUI mirror took its place", 4000);

  const writes = [...tui.rpcCalls, ...hc.rpcCalls].filter(({ scope, method }) => scope !== "read" || !["session.snapshot", "pane.read", "terminal.list", "doc.get"].includes(method));
  assert.deepEqual(writes, []);
  for (const backend of [tui, hc]) {
    assert.deepEqual(backend.inputs, []);
    assert.deepEqual(backend.resizes, []);
    assert.deepEqual(backend.focuses, []);
  }
  assert.deepEqual(desktop.err(), []);
  console.log(`Firefox ${browser.ver}: find in pane (Mod+F, refocus on a second Mod+F, count, Enter/Shift+Enter, case toggle, Esc, highlights) on the TUI viewport and a 120-line history with page-scroll reveal and jump to bottom, and on a hc live stream with xterm scrollback, reopened under the open bar; read scope, no writes`);
} finally {
  await browser?.close();
  bridge.close();
}
