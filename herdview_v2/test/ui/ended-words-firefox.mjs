// Spec 2026-12-18-herdview-v2-observed-pane, ticket 02 — what a pane says when the bridge has no Herdr terminal binary,
// over the real bridge with a FAKE TUI backend whose hello carries the reason (`nativeTerminalOff`), as the real one's
// does when it was given no HERDVIEW_HERDR_BIN (the real backend's own words are test/native-terminal.test.ts's).
// Run: FIREFOX_BIN=... node test/ui/ended-words-firefox.mjs   (or `npm run verify -- --only ended-words`)
// Checks, desk 1440x900, a cold /w on the focused Herdr pane each time:
//   1. the ended bar names what is missing — "Herdr was not found on this machine's bridge" and the variable to set —
//      never "not available for this terminal" (7475 until 2026-12-20, and every bridge an agent starts);
//   2. nothing was asked of the backend for that pane: no attach.open, no xterm row drawn;
//   3. an older bridge (a hello with no reason) keeps the old words;
//   4. a device that may only read is told that it cannot, not about the bridge's binary;
//   5. the same page on a backend that has the native terminal mounts the pane: no bar, its text painted.
// Shot goes to the spec's tickets/02-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

const SHOTS = new URL("../../../docs/specs/2026-12-18-herdview-v2-observed-pane/tickets/02-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "deploy", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "idle", msg: "" }],
  layouts: [],
};
/** A bridge with one Herdr pane; `seed` says what its TUI backend is (no native terminal unless told). */
const start = (seed, scope = "act") => startApp({
  fixture: "fake",
  scope,
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.rpcHandler = (method) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.list") return { agents: [] };
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const openAttach = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await openAttach(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
    seed?.(tui);
  },
});
// Sent to the page as is: each one stands alone, no Node-side binding inside or in a caller (the harness notes).
const BAR_THERE = (id) => document.querySelector(`[data-testid="${id}"]`) !== null;
const BAR = (id) => document.querySelector(`[data-testid="${id}"]`)?.textContent?.replace(/\s+/g, " ").trim() ?? null;
const ROWS_WITH_TEXT = (id) => [...document.querySelectorAll(`[data-testid="${id}"] .xterm-rows > div`)].filter((row) => (row.textContent ?? "").trim()).length;

// Every app stays up until the end: the app handler is one Next instance per process, and one closed midway
// leaves the next page unserved (the two-app lanes workbench-firefox and workbench-chat-firefox do the same).
const apps = [];
const bridge = async (seed, scope = "act") => { const app = await start(seed, scope); apps.push(app); return app; };
const browser = await firefox();
try {
  // 1–2.
  const off = await bridge((tui) => { tui.nativeTerminalOff = "no_herdr_bin"; });
  const page = await browser.page(`${off.url}/w`, { width: 1440, height: 900 }, { dpr: 1 });
  await page.until(BAR_THERE, "the ended bar", 15000, TESTID.workbench.ended);
  const bar = await page.eval(BAR, TESTID.workbench.ended);
  assert.match(bar, /Herdr was not found on this machine's bridge/, `the bar names the cause: "${bar}"`);
  assert.match(bar, /HERDVIEW_HERDR_BIN/, "and what to set");
  assert.doesNotMatch(bar, /not available for this terminal/, "not the old words");
  assert.equal(await page.eval(ROWS_WITH_TEXT, TESTID.workbench.paneTerminal), 0, "no xterm row drawn");
  assert.deepEqual(off.tui?.attachOpens, [], "no attach.open reached the backend");
  writeFileSync(new URL("ended-bar-1440x900.png", SHOTS), await page.screenshot());
  console.log(`1–2. the bar: "${bar}"`);
  await page.close();

  // 3.
  const older = await bridge();
  const olderPage = await browser.page(`${older.url}/w`, { width: 1440, height: 900 }, { dpr: 1 });
  await olderPage.until(BAR_THERE, "the ended bar", 15000, TESTID.workbench.ended);
  const olderBar = await olderPage.eval(BAR, TESTID.workbench.ended);
  assert.match(olderBar, /not available for this terminal/, `an older bridge keeps its words: "${olderBar}"`);
  console.log(`3. an older bridge: "${olderBar}"`);
  await olderPage.close();

  // 4.
  const readOnly = await bridge((tui) => { tui.nativeTerminalOff = "no_herdr_bin"; }, "read");
  const readPage = await browser.page(`${readOnly.url}/w`, { width: 1440, height: 900 }, { dpr: 1 });
  await readPage.until(BAR_THERE, "the ended bar", 15000, TESTID.workbench.ended);
  const readBar = await readPage.eval(BAR, TESTID.workbench.ended);
  assert.match(readBar, /not available for this terminal/, `a read-only device is told it cannot: "${readBar}"`);
  assert.doesNotMatch(readBar, /Herdr was not found/, "not about the bridge's binary");
  console.log(`4. a read-only device: "${readBar}"`);
  await readPage.close();

  // 5.
  const on = await bridge((tui) => { tui.nativeTerminal = true; });
  const onPage = await browser.page(`${on.url}/w`, { width: 1440, height: 900 }, { dpr: 1 });
  await onPage.until((id) => document.querySelector(`[data-testid="${id}"] .xterm-rows`)?.textContent.includes("ready$ "), "the terminal mounted and painted", 15000, TESTID.workbench.paneTerminal);
  assert.equal(await onPage.eval(BAR, TESTID.workbench.ended), null, "no ended bar");
  assert.equal(on.tui?.attachOpens.length, 1, "one attach.open");
  console.log("5. with the native terminal: mounted, no bar");
  await onPage.close();
} finally {
  await browser.close();
  for (const app of apps) await app.close();
}
