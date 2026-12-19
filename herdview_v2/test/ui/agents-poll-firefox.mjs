// Spec 2026-12-19-herdview-v2-performance, ticket 01 — one poll and a failed poll waits, over the real bridge with a
// FAKE Herdr. Measured on the deployed 0.19.0: every mounted consumer (ShellFrame, AgentSidePanel, WorkbenchChatView,
// SubagentsPanel) ran its own 5 s poll with no backoff, and a reply the bridge refused (`frame_too_large`: 302 KB over
// the 256 KB frame limit) was asked for again 5 s later, by each of them — about four asks per 10 s per open tab, forever.
// Run: FIREFOX_BIN=... node test/ui/agents-poll-firefox.mjs   (about 40 s: it waits for real polls)
// Checks, /w with a Herdr pane (ShellFrame and the Workbench's chat view both read the list there):
//   1. a window of three polls holds three `agents.list` on the wire — not six, one per consumer;
//   2. a list that fails is asked for again 10 s later, not 5;
//   3. after a success the cadence is 5 s again.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { startApp } from "../helpers.ts";

const POLL_MS = 5_000;
const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "deploy", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "idle", msg: "" }],
  layouts: [],
};

/** Every `agents.list` the page put on the wire, as it arrived; `failing` makes the next one fail, once. */
const asks = [];
let failing = false;
// HV_APP_DIR=<an app dir with its own .next>: the same checks on another build (a "before", read-only).
const app = await startApp({
  fixture: "fake",
  ...(process.env.HV_APP_DIR ? { dir: process.env.HV_APP_DIR } : {}),
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") {
        asks.push({ at: Date.now(), cursor: params?.cursor });
        if (failing) { failing = false; throw new Error("the plugin is down"); }
        return { online: true, workers: [] };
      }
      if (method === "agent.list") return { agents: [] };
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const openAttach = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await openAttach(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
  },
});

/** Waits until the page has sent `count` asks (never longer than a wide window, so a missing poll is the failure). */
const asked = async (count, ms) => {
  for (const end = Date.now() + ms; asks.length < count && Date.now() < end;) await delay(25);
  return asks.length >= count;
};
const gaps = (from) => asks.slice(from).map((ask, at, all) => at ? ask.at - all[at - 1].at : null).slice(1);
/** A poll's wait: POLL_MS × 2^failures, with room for a slow headless run (a tenth either way, and a second). */
const about = (ms) => [ms * 0.9 - 1_000, ms * 1.1 + 1_000];

const browser = await firefox();
try {
  const page = await browser.page(`${app.url}/w`, { width: 1440, height: 900 }, { dpr: 1 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("ready$ "), "the terminal mounted and painted", 15000);
  // 1. The first ask comes with the mount; then one every POLL_MS, whoever else is mounted.
  assert.ok(await asked(4, POLL_MS * 4 + 4_000), `four asks in the first window (got ${asks.length})`);
  assert.equal(asks.length, 4, "a window of three polls holds three asks, not one per consumer");
  for (const gap of gaps(0)) {
    const [low, high] = about(POLL_MS);
    assert.ok(gap >= low && gap <= high, `a poll every ${POLL_MS} ms (got ${gap} ms)`);
  }
  console.log(`1. three polls, three asks: gaps ${gaps(0).join(", ")} ms; cursors ${asks.map((ask) => JSON.stringify(ask.cursor)).join(" ")}`);

  // 2. The next ask fails; the one after it waits twice as long.
  failing = true;
  const failedAt = asks.length;
  assert.ok(await asked(failedAt + 2, POLL_MS * 4 + 4_000), `the list is asked for again after a failure (got ${asks.length})`);
  const [retry] = gaps(failedAt);
  const [low, high] = about(POLL_MS * 2);
  assert.ok(retry >= low && retry <= high, `after a failure the next ask waits ${POLL_MS * 2} ms, not ${POLL_MS} (got ${retry} ms)`);
  assert.equal(asks.length, failedAt + 2, "one retry, not one per consumer");
  console.log(`2. after the failing ask: asked again ${retry} ms later`);

  // 3. That one succeeded (the list fails once); the cadence is back to POLL_MS.
  assert.ok(await asked(failedAt + 3, POLL_MS * 3 + 4_000), `the list is asked for again after a success (got ${asks.length})`);
  const [again] = gaps(failedAt + 1);
  const [okLow, okHigh] = about(POLL_MS);
  assert.ok(again >= okLow && again <= okHigh, `a success puts the cadence back to ${POLL_MS} ms (got ${again} ms)`);
  console.log(`3. after the success: asked again ${again} ms later`);
  await page.close();
} finally {
  await browser.close();
  await app.close();
}
