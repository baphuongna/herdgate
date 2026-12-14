// learn-06: earlier pages of a pane's transcript (FAKE Herdr TUI over the real /ws and the REAL transcript adapter, fed a
// synthetic 600-entry pi session).   FIREFOX_BIN=... node test/ui/chat-earlier-firefox.mjs   (or `npm run verify -- --only chat-earlier`)
// What it proves, through v2's own DOM (scripts/testids.ts):
//  - a 600-entry session opens with the last 200 and a "Load earlier" control; the old "the tail is shown" note is gone;
//  - scrolling within 96 px of the top asks for the page above: a busy row, then 200 more rows, and the row that was
//    first stays at the same y (the reader's line does not move);
//  - the control can be clicked too: a third page brings the file's first entries and the row reads "No earlier entries";
//  - a tool row of the TAIL still opens after two earlier pages were read (the adapter's file fallback for `transcript.entry`);
//  - at 390 px the same: one page on reaching the top, the first row keeps its y.
// Shots (after the first earlier page, 1440 and 390, dark) go to /tmp/hv-learn-06/shots/ when HV_LEARN_SHOTS is set.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";
import { createTranscript } from "../../adapter/transcript.ts";

const W = TESTID.workbench;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = process.env.HV_LEARN_SHOTS ? process.env.HV_LEARN_SHOTS : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

// The synthetic session: 280 user/assistant pairs, then 20 tool calls with results (the tail has rows that open).
const root = mkdtempSync(join(tmpdir(), "hv-chat-earlier-"));
const dir = join(root, "sessions", "--herdgate--");
mkdirSync(dir, { recursive: true });
const file = join(dir, "s.jsonl");
const line = (message, t) => JSON.stringify({ type: "message", id: "x", timestamp: t, message });
const out = [];
let at = Date.parse("2026-12-11T10:00:00Z");
const push = (m) => out.push(line(m, new Date((at += 1500)).toISOString()));
for (let i = 0; i < 280; i++) {
  push({ role: "user", content: [{ type: "text", text: `Câu hỏi ${i}: làm tiếp phần hiển thị ở sidebar.` }] });
  push({ role: "assistant", content: [{ type: "text", text: `Trả lời ${i}: mình xem lại **sidebar** rồi sửa.` }] });
}
for (let i = 0; i < 20; i++) {
  push({ role: "assistant", content: [{ type: "toolCall", id: `b${i}`, name: "bash", arguments: { command: `npm test -- --only s${i}` } }] });
  push({ role: "toolResult", toolCallId: `b${i}`, toolName: "bash", content: [{ type: "text", text: `ok ${i} — kết quả chạy test thứ ${i}` }], isError: false, durationMs: 1200 });
}
writeFileSync(file, out.join("\n") + "\n");
// 280 × 2 + 20 tool entries = 580 entries: the tail is 200, the first earlier page 200, the last 180.

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "learn", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "learn", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "done", msg: "Done" }],
  layouts: [],
};
const agentsOf = () => ({ agents: [{ agent: "pi", pane_id: "w1:p1", agent_session: { agent: "pi", kind: "path", source: "herdr:pi", value: file } }] });
const reads = [];
const adapter = createTranscript({ listAgents: async () => agentsOf(), roots: () => [join(root, "sessions")], log: () => {} });
const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.list") return agentsOf();
      if (method === "transcript.read") { reads.push(params); return adapter.call(method, params ?? {}); }
      if (method === "transcript.entry" || method === "transcript.image") return adapter.call(method, params ?? {});
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await origOpen(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
  },
});

// Functions sent to the page are serialized: no Node-side binding may appear inside them (the harness notes). So the
// row counter is one source string, evaluated in the page.
const ROWS = `(() => {
  const view = document.querySelector('[data-testid="workbench-chat-view"]');
  const column = view.querySelector('[class*="max-w-[720px]"]');
  const rows = [...column.children].filter((el) => !["workbench-chat-load-earlier", "workbench-chat-no-earlier"].includes(el.dataset.testid ?? ""));
  // Entries, not DOM rows: consecutive tool calls share one card, so a card counts its own rows.
  const tools = view.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded]').length;
  const count = rows.filter((el) => el.dataset.testid !== "chat-tool-card").length + tools;
  const first = rows[0];
  return { count, firstY: first ? Math.round(first.getBoundingClientRect().top) : null, firstText: first ? (first.textContent ?? "").slice(0, 40) : "" };
})`;
const atLeast = (n) => `(() => { const r = ${ROWS}(); return r.count >= ${n}; })`;
const rowsOf = (page) => page.eval(ROWS);
/** The y of the row whose text starts with `text` — the row the reader had under their eyes before the page arrived. */
const yOfRow = (page, text) => page.eval(`(() => {
  const view = document.querySelector('[data-testid="workbench-chat-view"]');
  const column = view.querySelector('[class*="max-w-[720px]"]');
  const el = [...column.children].find((node) => (node.textContent ?? "").startsWith(${JSON.stringify(text)}));
  return el ? Math.round(el.getBoundingClientRect().top) : null;
})`);
const twoFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
/** Scroll to the top and, in the same tick (before the scroll event asks for the page), read the y of the row `text`. */
const topAndY = (page, text) => page.eval(`(() => {
  const view = document.querySelector('[data-testid="workbench-chat-view"]');
  const el = view.querySelector('[class*="overflow-y-auto"]');
  el.scrollTop = 0;
  const column = view.querySelector('[class*="max-w-[720px]"]');
  const row = [...column.children].find((node) => (node.textContent ?? "").startsWith(${JSON.stringify(text)}));
  return row ? Math.round(row.getBoundingClientRect().top) : null;
})`);

const browser = await firefox();
try {
  const page = await browser.page(`${app.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  await page.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench", 15000);
  await page.eval(() => { document.querySelector('[data-testid="workbench-view-chat"]').click(); });
  await page.until(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === "ready", "transcript ready", 20000);
  await page.until(atLeast(200), "200 rows of the tail", 15000);
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="workbench-chat-no-earlier"]')), false, "not at the file's start yet");
  assert.equal(await page.eval(() => document.body.innerText.includes("the tail is shown")), false, "the old note is replaced by the control");
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="workbench-chat-load-earlier"]')), true, "a Load earlier control is on screen");
  const before = await rowsOf(page);
  assert.equal(before.count, 200, "the tail is 200 entries");

  // Reaching the top asks for the page above; the row that was first stays at the same y.
  const beforeY = await topAndY(page, before.firstText);
  assert.notEqual(beforeY, null, "the first row is found by its text");
  await page.until(atLeast(400), "an earlier page arrived", 15000);
  await page.eval(twoFrames);
  const after = await rowsOf(page);
  assert.equal(after.count, 400, "tail + one page");
  assert.notEqual(after.firstText, before.firstText, "an earlier entry is now the first row");
  const afterY = await yOfRow(page, before.firstText);
  assert.ok(afterY !== null && Math.abs(afterY - beforeY) <= 2, `the reader's line stays: y ${beforeY} → ${afterY}`);
  assert.ok(reads.some((p) => typeof p.before === "string" && /^u:\d+$/.test(p.before)), "the ask named the oldest entry on screen");
  if (SHOTS) writeFileSync(join(SHOTS, "chat-earlier-1440-dark.png"), await page.screenshot());

  // The control can be clicked too: a third page brings the file's first entries; then the row says so.
  await page.eval(() => { document.querySelector('[data-testid="workbench-chat-load-earlier"]').click(); });
  await page.until(() => !!document.querySelector('[data-testid="workbench-chat-no-earlier"]'), "the file's start is on screen", 15000);
  const whole = await rowsOf(page);
  assert.equal(whole.count, 580, "the whole session, every entry once");
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="workbench-chat-load-earlier"]')), false, "no control once the start is reached");
  assert.ok(reads.filter((p) => p.before).length >= 2, "two asks with `before`");

  // A tool row of the TAIL still opens after two earlier pages (the adapter reads the body from the entry's offset).
  await page.eval(() => { const rows = [...document.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded]')]; const last = rows.at(-1); last.scrollIntoView({ block: "center" }); last.click(); });
  await page.until(() => [...document.querySelectorAll('[data-testid="chat-tool-card"] button[aria-expanded="true"]')].some((b) => (b.parentElement?.textContent ?? "").includes("kết quả chạy test thứ 19")), "the tail tool row's body, read from the file", 15000);
  assert.deepEqual(await page.err(), [], "no console errors at 1440");

  // Phone: one page on reaching the top, the first row keeps its y.
  const phone = await browser.page(`${app.url}/`, { width: 390, height: 844 }, { firstRun: true });
  await phone.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench on the phone", 15000);
  await phone.eval(() => { document.querySelector('[data-testid="workbench-view-chat"]').click(); });
  await phone.until(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === "ready", "transcript ready (phone)", 20000);
  await phone.until(atLeast(200), "200 rows (phone)", 15000);
  const phoneBefore = await rowsOf(phone);
  const phoneBeforeY = await topAndY(phone, phoneBefore.firstText);
  await phone.until(atLeast(400), "an earlier page (phone)", 15000);
  await phone.eval(twoFrames);
  const phoneAfter = await rowsOf(phone);
  assert.notEqual(phoneAfter.firstText, phoneBefore.firstText, "an earlier entry is now the first row (phone)");
  const phoneAfterY = await yOfRow(phone, phoneBefore.firstText);
  assert.ok(phoneAfterY !== null && Math.abs(phoneAfterY - phoneBeforeY) <= 2, `the reader's line stays (phone): y ${phoneBeforeY} → ${phoneAfterY}`);
  if (SHOTS) writeFileSync(join(SHOTS, "chat-earlier-390-dark.png"), await phone.screenshot());
  assert.deepEqual(await phone.err(), [], "no console errors at 390");
} finally {
  await browser.close();
  await app.close();
}
console.log("chat-earlier ok");
