// Matrix row `terminal-pi` (ticket 12): Pi's REAL fullscreen renderer (pi-tui's TuiAltScreen, no agent, model or
// credentials) in a disposable Herdr session, drawn by the v2 Workbench. Only a /tmp/hv-real.* fixture.
//   node test/ui/terminal-pi-firefox.mjs <build> /tmp/hv-real.XXXXXX <herdr-bin> <pi-tui-dist>   (or `npm run verify -- --real --only terminal-pi`)
// What it proves: the pane reported as Pi opens from the Explorer as a live native pane and shows Pi's latest transcript
// line; Ctrl+Home scrolls Pi itself and Pi draws its own "Jump to latest message" row; a real hover and click on that
// row's text reach Pi, which returns to the latest message; Herdview draws no jump button of its own.
// v1 ran this twice (snapshot mirror and native); v2 draws a Herdr pane only natively, so the native run is the one.
// Shots: tickets/12-shots/terminal-pi-*.png.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { NdjsonClient } from "../../adapter/index.ts";
import { TESTID } from "../../scripts/testids.ts";
import { startRealApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const [, scratch, bin, piTui] = process.argv.slice(2);
if (!/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(scratch ?? "") || !bin || !piTui) throw new Error("Pass build, disposable fixture path, Herdr binary and Pi TUI dist");
const socket = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
assert.ok((await stat(socket)).isSocket());
for (const [name, dir] of [["XDG_CONFIG_HOME", "config"], ["XDG_STATE_HOME", "state"], ["XDG_DATA_HOME", "data"]]) {
  process.env[name] = join(scratch, dir);
  await mkdir(process.env[name], { recursive: true });
}
const W = TESTID.workbench;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/12-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const api = new NdjsonClient(socket);
const snapshot = async () => { const result = await api.request("session.snapshot", {}); return result.snapshot ?? result; };
const script = join(scratch, `pi-renderer-${process.pid}.mjs`);
const step = async (name, body) => { await body(); console.log(`ok - ${name}`); };

let app, browser, space;
try {
  await writeFile(script, `import { ProcessTerminal, Text, TuiAltScreen } from ${JSON.stringify(pathToFileURL(resolve(piTui, "index.js")).href)};
const ui = new TuiAltScreen(new ProcessTerminal(), false, undefined, { scrollToEndIndicator: () => ' ↓ Jump to latest message · Ctrl+End ' });
ui.addChild(new Text(Array.from({length: 220}, (_, i) => i === 219 ? 'PI_LATEST_FIXTURE' : 'Transcript line ' + (i + 1)).join('\\n')));
ui.start();
`);
  const label = `Pi fullscreen fixture ${process.pid}`;
  // Herdr 0.9.5 starts empty; the suite owns this space and all its tabs.
  space = (await api.request("workspace.create", { label: "fixture", cwd: scratch })).workspace.workspace_id;
  await api.request("tab.create", { workspace_id: space, label, focus: true });
  const tab = (await snapshot()).tabs.find((t) => t.label === label).tab_id;
  const paneId = (await snapshot()).panes.find((p) => p.tab_id === tab).pane_id;
  await api.request("pane.send_input", { pane_id: paneId, text: `node ${script}`, keys: ["Enter"] });
  // Report a Pi identity the way the integration does; no user session is touched.
  await api.request("pane.report_agent", { pane_id: paneId, source: "herdview-e2e", agent: "pi", state: "idle" });
  const snap = await snapshot();
  assert.ok(snap.panes.some((p) => p.pane_id === paneId && p.agent === "pi") || snap.agents.some((a) => a.pane_id === paneId && a.agent === "pi"), "Herdr knows the pane as Pi");

  app = await startRealApp({ backends: ["tui"], tuiSocketPath: socket, tuiTerminalBin: bin, log: (line) => { if (process.env.HV_SUITE_LOG) console.log("[core]", line); } });
  browser = await firefox();
  const page = await browser.page(`${app.url}/agents`, { width: 1440, height: 900 });
  const pane = `[data-testid="${W.pane}"][data-key="tui:${paneId}"]`;
  const text = (sel, needle) => document.querySelector(`${sel} .xterm-rows`)?.textContent.includes(needle) ?? false;
  const indicator = "Jump to latest message · Ctrl+End";

  await step("the Pi pane opens from the Explorer as a live native pane with Pi's latest line", async () => {
    await page.until((paneId) => {
      const suffix = `\x1F${encodeURIComponent(`tui:${paneId}`)}`;
      return [...document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="p:"]')].some((el) => el.dataset.id.endsWith(suffix));
    }, "the Pi pane in the Explorer", 15000, paneId);
    await page.eval((paneId) => {
      const suffix = `\x1F${encodeURIComponent(`tui:${paneId}`)}`;
      [...document.querySelectorAll('[data-testid="explorer-tree"] [role=treeitem][data-id^="p:"]')].find((el) => el.dataset.id.endsWith(suffix)).querySelector("button, .ui-tvc__row").click();
    }, paneId);
    await page.until((sel) => !!document.querySelector(`${sel} [data-testid="workbench-pane-terminal"][data-live]`) && !!document.querySelector(`${sel} [data-native-lease]`), "a live native pane", 15000, pane);
    await page.until(text, "Pi shows its latest transcript line", 8000, pane, "PI_LATEST_FIXTURE");
  });

  await step("Ctrl+Home scrolls Pi itself and Pi draws its own jump row", async () => {
    // Lease first (a click on a transcript row): the PTY takes the browser's grid now, so no later resize can be what
    // brings Pi back to its end.
    const row = await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 40, y: r.top + 30 }; }, pane);
    await page.clickAt(row);
    await page.until((sel) => document.querySelector(`${sel} [data-native-lease]`)?.dataset.nativeLease === "control", "the click leases the Pi pane", 8000, pane);
    await page.until(text, "Pi redrawn at the browser's grid, still at its latest line", 8000, pane, "PI_LATEST_FIXTURE");
    await new Promise((done) => setTimeout(done, 800));
    await api.request("pane.send_text", { pane_id: paneId, text: "\x1b[1;5H" }); // Ctrl+Home, Pi's own key
    await page.until(text, "Pi draws its jump indicator", 8000, pane, indicator);
    assert.equal(await page.eval(text, pane, "PI_LATEST_FIXTURE"), false, "the latest line scrolled out of Pi's view");
    writeFileSync(new URL("terminal-pi-1440-indicator.png", SHOTS), await page.screenshot());
  });

  await step("a real hover and click on Pi's row return Pi to the latest message; Herdview draws no jump button", async () => {
    const point = await page.eval((sel, indicator) => {
      const row = [...document.querySelectorAll(`${sel} .xterm-rows > div`)].find((el) => el.textContent.includes(indicator));
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const index = node.textContent.indexOf("latest");
        if (index < 0) continue;
        const range = document.createRange();
        range.setStart(node, index); range.setEnd(node, index + 1);
        const r = range.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      return null;
    }, pane, indicator);
    assert.ok(point, "Pi's indicator has a rendered click target");
    // A click elsewhere in the transcript is not a jump: Pi keeps its scrolled view.
    await page.clickAt(await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 40, y: r.top + 30 }; }, pane));
    await new Promise((done) => setTimeout(done, 800));
    assert.equal(await page.eval(text, pane, indicator), true, "a click on a transcript row leaves Pi scrolled back");
    await page.hover(point);
    await page.clickAt(point);
    await page.until(text, "the click returns Pi to the latest message", 6000, pane, "PI_LATEST_FIXTURE");
    assert.equal(await page.eval(text, pane, indicator), false, "Pi's own indicator is gone");
    assert.equal(await page.eval((sel) => [...document.querySelectorAll(`${sel} button`)].some((b) => /jump|latest|bottom/i.test(`${b.textContent} ${b.getAttribute("aria-label") ?? ""}`)), pane), false, "no Herdview jump button in the pane");
    writeFileSync(new URL("terminal-pi-1440-latest.png", SHOTS), await page.screenshot());
  });

  assert.deepEqual(page.err(), [], "no console errors");
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll("[data-frames-lost]")].map((pane) => `${pane.tagName}#${pane.id}:${pane.dataset.framesLost}`)), [], "no frame was lost to xterm (whole-screen: a pane counts what it could not draw)");
  console.log(`Firefox ${browser.ver}: Pi fullscreen (pi-tui ${piTui.split("/releases/")[1]?.split("/")[0] ?? piTui}) in v2's native Herdr pane: Ctrl+Home scrolls Pi, a click on Pi's own row reaches the latest message; no Herdview jump button`);
} finally {
  await browser?.close();
  await app?.close();
  if (space) {
    for (const { tab_id } of (await snapshot()).tabs.filter((t) => t.workspace_id === space)) await api.request("tab.close", { tab_id }).catch(() => {});
    await api.request("workspace.close", { workspace_id: space }).catch(() => {});
  }
  await unlink(script).catch(() => {});
  api.close?.();
}
