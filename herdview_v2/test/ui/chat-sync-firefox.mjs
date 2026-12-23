// Ticket 01 chat sync law through the real bridge and v2's own DOM (FAKE Herdr TUI, fake transcript responses):
// an underfilled first page requests one earlier page and leaves later pages to the reader; a pane whose reads
// fail makes five transcript.read calls through the first 30 seconds and the sixth after 31 s; the status line
// says "Retrying in 1s" and Try again posts a retrying phase before landing; a failed Try again returns to
// failed with the ladder's delay still in place. Shot at the retry state goes to 01-shots/.
//   FIREFOX_BIN=... node test/ui/chat-sync-firefox.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { AdapterError } from "../../adapter/types.ts";
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { setTimeout as hold } from "node:timers/promises";
import { startApp } from "../helpers.ts";

const W = TESTID.workbench;
const C = TESTID.chat;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-16-herdview-v2-learn-orca-paseo-4/tickets/01-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "sync", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "sync", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "done", msg: "Done" }],
  layouts: [],
};
const entry = (id, text) => ({ kind: "user", id, text, at: null, imageCount: 0 });
const okResult = (params) => params?.before
  ? { agent: "pi", entries: [entry("u:0", "First prompt")], truncated: true, nextBefore: null, totalLines: 12 }
  : { agent: "pi", entries: [entry("u:200", "Tail prompt")], truncated: false, nextBefore: null, totalLines: 12 };
let mode = "underfill";
const calls = [];
let earlierReply = null;
let held = null;
const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "transcript.read") {
        calls.push({ at: Date.now(), mode, before: params?.before ?? null });
        if (mode === "underfill") {
          if (!params?.before) return { agent: "pi", entries: [entry("u:200", "Tail prompt")], truncated: true, nextBefore: "u:200", totalLines: 12 };
          if (params.before === "u:200") return new Promise((resolve) => { earlierReply = () => resolve({ agent: "pi", entries: [entry("u:100", "Earlier prompt")], truncated: true, nextBefore: "u:100", totalLines: 12 }); });
          return { agent: "pi", entries: [entry("u:0", "First prompt")], truncated: true, nextBefore: null, totalLines: 12 };
        }
        if (mode === "fail") throw new AdapterError("transcript_failed", "sync law test failure");
        if (mode === "manualHold") return new Promise((resolve, reject) => { held = { resolve: () => resolve(okResult(params)), reject: () => reject(new AdapterError("transcript_failed", "manual retry refused")) }; });
        return okResult(params);
      }
      if (method === "pane.read") return { text: "sync$ ", complete: true };
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await origOpen(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("sync$ ")); } catch {} }, 50); };
  },
});

const openChat = async (page) => {
  await page.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench", 15000);
  await page.eval(() => { document.querySelector('[data-testid="workbench-view-chat"]').click(); });
};
/** A Node-side predicate (the rpc log lives here, not in the page): poll it every 100 ms. */
const waitNode = async (predicate, what, ms = 8000) => {
  for (const end = Date.now() + ms; ; await hold(100)) {
    if (predicate()) return;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
  }
};
/** The backend's handler has the read in hand. The view says "retrying" on the click, before the read that click
 *  posts has reached the handler — under load that took longer than the state change, and `held` was still null
 *  (herdview-verify-flakes 02). */
const heldIn = async (what, since, ms = 5000) => {
  for (const end = Date.now() + ms; !held; await hold(20)) {
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
  }
  return { held, afterMs: Date.now() - since };
};
const waitState = (page, state, ms = 15000) => page.until((wanted) => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === wanted, `transcript ${state}`, ms, state);
const theme = (page, value) => page.eval((v) => {
  const style = document.createElement("style");
  style.textContent = "*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }";
  document.head.appendChild(style);
  document.documentElement.dataset.theme = v;
}, value);
const columnShape = (page) => page.eval(() => {
  const view = document.querySelector('[data-testid="workbench-chat-view"]');
  const column = view?.querySelector('[class*="max-w-[720px]"]');
  const scroller = view?.querySelector('[class*="overflow-y-auto"]');
  return column && scroller ? { scrollHeight: column.scrollHeight, clientHeight: scroller.clientHeight, rows: column.children.length } : null;
});

const browser = await firefox();
const measured = {};
try {
  // ---- A. underfilled first page: one automatic earlier read, later pages user-driven
  const first = await browser.page(`${app.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  await openChat(first);
  await waitState(first, "ready");
  await waitNode(() => calls.length === 2 && calls[1].before === "u:200", "one automatic earlier read");
  await hold(700);
  const short = await columnShape(first);
  assert.ok(short.scrollHeight < short.clientHeight * 1.2, `the first page is underfilled (${JSON.stringify(short)})`);
  assert.equal(calls.length, 2, `the first page triggers exactly one earlier read (${JSON.stringify(calls)})`);
  earlierReply();
  assert.equal(calls.length, 2, "the held earlier page did not make the page ask again");
  await first.until(() => document.body.innerText.includes("Earlier prompt"), "the earlier page drawn", 8000);
  await hold(1200);
  assert.equal(calls.length, 2, "no automatic second earlier page");
  await first.click(id(W.chatLoadEarlier));
  await waitNode(() => calls.length === 3 && calls[2].before === "u:100", "a user-driven page");
  await first.until((sel) => !!document.querySelector(sel), "the start of the session", 8000, id(W.chatNoEarlier));
  assert.deepEqual(await first.err(), [], "no console errors on the first page");
  measured.underfill = short;
  await first.close();

  // ---- B. the ladder: 5 reads through 30 s, the sixth after 31 s; Try again owns retrying, a failed retry stays on the ladder
  mode = "fail";
  calls.length = 0; // the ladder is counted on this page alone
  const page = await browser.page(`${app.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  await openChat(page);
  await waitState(page, "failed");
  await page.until((sel) => /^Retrying in 1s$/.test(document.querySelector(sel)?.textContent ?? ""), "the countdown after the first failure", 5000, id(C.retry));
  await theme(page, "dark");
  await hold(200);
  writeFileSync(new URL("chat-sync-retry-1440-dark.png", SHOTS), await page.screenshot());
  assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, id(C.retryButton)), 1, "Try again when failed");
  const ladderStart = calls[0].at;
  const waitTo = async (ms) => {
    const left = ms - (Date.now() - ladderStart);
    if (left > 0) await hold(left);
  };
  await waitTo(30_000);
  const at30 = calls.length;
  assert.equal(at30, 5, `thirty seconds of failed reads = 5 (${JSON.stringify(calls.map((c) => c.at - ladderStart))})`);
  assert.equal(await page.eval((sel) => /^Retrying in \d+s$/.test(document.querySelector(sel)?.textContent ?? ""), id(C.retry)), true, "the countdown stays on screen");
  await waitTo(32_500);
  assert.equal(calls.length, 6, `the sixth read after 31 s (${calls.length})`);
  assert.ok(calls[5].at - ladderStart >= 30_900 && calls[5].at - ladderStart <= 32_500, `the sixth wait is the cap (${calls[5].at - ladderStart} ms)`);
  measured.ladder = calls.slice(0, 6).map((c) => c.at - ladderStart);

  // Manual retry while the 30 s countdown is running: it holds in retrying, a failed retry returns to failed with
  // the countdown unchanged at 30 s, and a second Try again lands on ready.
  assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", id(C.retry)), /^Retrying in 30s$/);
  mode = "manualHold";
  const beforeManual = calls.length;
  const click1 = Date.now();
  await page.click(id(C.retryButton));
  await waitState(page, "retrying", 5000);
  assert.equal(calls.length, beforeManual + 1, "Try again posts one read");
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.length ?? 0, id(C.retry)), 0, "no countdown while retrying");
  const hold1 = await heldIn("the handler holding the first manual read", click1);
  hold1.held.reject();
  held = null;
  await waitState(page, "failed", 5000);
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", id(C.retry)), "Retrying in 30s", "a failed retry keeps the ladder's delay");
  const click2 = Date.now();
  await page.click(id(C.retryButton));
  await waitState(page, "retrying", 5000);
  const hold2 = await heldIn("the handler holding the second manual read", click2);
  hold2.held.resolve();
  held = null;
  measured.heldAfterMs = [hold1.afterMs, hold2.afterMs];
  await waitState(page, "ready", 8000);
  assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, id(C.retryButton)), 0, "the failed state is gone after landing");
  assert.deepEqual(await page.err(), [], "no console errors on the ladder page");
  await page.close();
  console.log(JSON.stringify({ verified: "chat-sync", ...measured, totalCalls: calls.length }));
} finally {
  await browser.close();
  await app.close();
}
console.log("chat-sync ok");
