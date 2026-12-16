// learn-03: the composer's surroundings in one frame, and the "Jump to latest" pill (Orca's rule: the composer never renders
// alone — the waiting card, the sent log, the peek panel, the pill, the tools bar, the field, Send — at 320, 390 and 720 px,
// both themes; Paseo's bottom anchor that knows why it jumps). FAKE Herdr TUI over the real /ws and the REAL transcript
// adapter, fed a synthetic session the test grows while the reader is detached.
//   FIREFOX_BIN=... node test/ui/composer-fixture-firefox.mjs   (or `npm run verify -- --only composer-fixture`)
// What it proves, through v2's own DOM (scripts/testids.ts):
//  - scrolling up 600 px in a 200-entry transcript shows the pill ("Jump to latest": detached, nothing new yet);
//  - three lines appended to the session file reach the next poll: the pill reads "3 new lines" (by id, not by poll);
//  - the pill never moves the composer (its top edge is the same y before and after);
//  - a click brings the last entry into view and the pill is gone;
//  - the surroundings at 320 / 390 / 720 px, dark and light, go to 03-shots/ (6 shots, looked at by the parent).
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";
import { createTranscript } from "../../adapter/transcript.ts";

const W = TESTID.workbench;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-14-herdview-v2-learn-orca-paseo/tickets/03-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

// The synthetic session: 120 user/assistant pairs = 240 entries (the tail shows 200), then a tool call still running —
// a running last entry is what makes the view poll every 4 s, so lines appended to the file reach the reader.
const root = mkdtempSync(join(tmpdir(), "hv-composer-fixture-"));
const dir = join(root, "sessions", "--herdgate--");
mkdirSync(dir, { recursive: true });
const file = join(dir, "s.jsonl");
let clock = Date.parse("2026-12-14T09:00:00Z");
const line = (message) => JSON.stringify({ type: "message", id: "x", timestamp: new Date((clock += 1500)).toISOString(), message });
const out = [];
for (let i = 0; i < 120; i++) {
  out.push(line({ role: "user", content: [{ type: "text", text: `Câu hỏi ${i}: làm tiếp phần hiển thị ở sidebar.` }] }));
  out.push(line({ role: "assistant", content: [{ type: "text", text: `Trả lời ${i}: mình xem lại **sidebar** rồi sửa.` }] }));
}
out.push(line({ role: "assistant", content: [{ type: "toolCall", id: "running-1", name: "bash", arguments: { command: "npm test" } }] }));
writeFileSync(file, out.join("\n") + "\n");

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "learn", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "learn", focused: true, cwd: "/home/bom/source/herdgate" }],
  // the agent waits: the waiting card sits above the composer
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "blocked", msg: "Run npm test — --only s4-agents? Do you want to proceed?" }],
  layouts: [],
};
const agentsOf = () => ({ agents: [{ agent: "pi", pane_id: "w1:p1", agent_session: { agent: "pi", kind: "path", source: "herdr:pi", value: file } }] });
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
      if (method === "transcript.read" || method === "transcript.entry" || method === "transcript.image") return adapter.call(method, params ?? {});
      if (method === "pane.read") return { text: "$ ", complete: true };
      return null;
    };
  },
});

const setDraft = (p, text) => p.eval((sel, value) => {
  const el = document.querySelector(sel);
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, id(W.chatInput), text);
const pill = (p) => p.eval((sel) => {
  const el = document.querySelector(sel);
  return el ? { text: el.innerText.trim(), top: Math.round(el.getBoundingClientRect().top), bottom: Math.round(el.getBoundingClientRect().bottom) } : null;
}, id(W.jumpLatest));
const composerTop = (p) => p.eval((sel) => Math.round(document.querySelector(sel).closest("form").getBoundingClientRect().top), id(W.chatInput));
const scroller = "[data-testid=\"workbench-chat-view\"] [class*=\"overflow-y-auto\"]";
const atTheEnd = (p) => p.eval((sel) => { const el = document.querySelector(sel); return el.scrollHeight - el.scrollTop - el.clientHeight < 48; }, scroller);
const lastRowInView = (p) => p.eval((sel) => {
  const view = document.querySelector(sel);
  const column = view.querySelector('[class*="max-w-[720px]"]');
  const rows = [...column.children].filter((el) => el.dataset.testid !== "workbench-waiting-card");
  const last = rows[rows.length - 1];
  const r = last.getBoundingClientRect(), s = view.querySelector('[class*="overflow-y-auto"]').getBoundingClientRect();
  return { text: (last.textContent ?? "").slice(0, 30), inView: r.top >= s.top && r.bottom <= s.bottom + 1 };
}, id(W.chatView));
const until = async (check, label, ms = 12000) => {
  for (let waited = 0; waited < ms; waited += 100) { if (await check()) return; await delay(100); }
  throw new Error(`timed out: ${label}`);
};

const browser = await firefox();
const measured = {};
try {
  for (const width of [320, 390, 720]) {
    const p = await browser.page(`${app.url}/`, { width, height: 844 }, { firstRun: true });
    await p.until((sel) => !!document.querySelector(sel), "workbench", 15000, id(W.viewChat));
    await p.click(id(W.viewChat));
    await p.until((sel) => document.querySelectorAll(sel).length >= 200, "the 200-entry tail", 15000, '[data-testid="workbench-chat-view"] [class*="max-w-[720px]"] > *');
    await p.until((sel) => !!document.querySelector(sel), "the waiting card", 8000, id(W.waitingCard));
    await p.until((sel) => !!document.querySelector(sel), "Load earlier (the tail is truncated)", 8000, id(W.chatLoadEarlier));
    // the composer's surroundings: Agent mode with a two-line draft, the tools bar open
    await p.click(id(W.sendMode));
    await p.until(() => !!document.querySelector('[role="menu"] [role="menuitemradio"]'), "the mode menu", 4000);
    await p.eval(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((el) => /^Agent/.test(el.innerText.trim()))?.click());
    await p.until((sel) => document.querySelector(sel)?.dataset.mode === "agent", "agent mode", 4000, id(W.sendMode));
    await setDraft(p, "làm tiếp phần hiển thị ở sidebar\nrồi chạy test");
    await p.click(id(W.chatToolsToggle));
    await p.until((sel) => document.querySelector(sel)?.getAttribute("aria-expanded") === "true", "the tools bar", 4000, id(W.chatToolsToggle));
    await delay(400);
    assert.equal(await pill(p), null, `${width}: no pill while stuck`);
    const topBefore = await composerTop(p);
    // scroll up 600 px: detached, nothing new yet
    await p.eval((sel) => { document.querySelector(sel).scrollTop = document.querySelector(sel).scrollTop - 600; }, scroller);
    await until(async () => (await pill(p)) !== null, `${width}: the pill appears once detached`);
    assert.match((await pill(p)).text, /Jump to latest|Về cuối/);
    // three lines land in the session file; the next poll brings them
    appendFileSync(file, [1, 2, 3].map((n) => line({ role: "assistant", content: [{ type: "text", text: `Dòng mới ${n} đến khi người đọc đang xem phía trên.` }] })).join("\n") + "\n");
    await until(async () => /3 new lines|3 dòng mới/.test((await pill(p))?.text ?? ""), `${width}: the pill counts the three new lines`, 15000);
    const topAfter = await composerTop(p);
    assert.equal(topAfter, topBefore, `${width}: the pill never moves the composer (${topBefore} → ${topAfter})`);
    measured[width] = { pill: await pill(p), composerTop: topBefore };
    writeFileSync(new URL(`composer-${width}-dark.png`, SHOTS), await p.screenshot());
    await p.eval(() => { document.documentElement.dataset.theme = "light"; });
    await delay(300);
    writeFileSync(new URL(`composer-${width}-light.png`, SHOTS), await p.screenshot());
    await p.eval(() => { document.documentElement.dataset.theme = "dark"; });
    // a click: the last entry is in view, the pill is gone
    await p.click(id(W.jumpLatest));
    await until(async () => (await pill(p)) === null && (await atTheEnd(p)), `${width}: back at the end, the pill gone`, 8000);
    const last = await lastRowInView(p);
    assert.ok(last.inView && /Dòng mới 3/.test(last.text), `${width}: the last entry is in view (${last.text})`);
    // learn-05: find over the loaded entries — the count is exact for what is loaded, and the bar says so when the tail is cut
    await p.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true })));
    await p.until((sel) => !!document.querySelector(sel), `${width}: the find bar`, 4000, '[data-testid="workbench-chat-find"]');
    await p.eval(() => {
      const el = document.querySelector('[data-testid="workbench-chat-find-input"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "sidebar");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await until(async () => /^\d+ \/ \d+$/.test((await p.eval(() => document.querySelector('[data-testid="workbench-chat-find-count"]')?.textContent ?? ""))), `${width}: a count`, 4000);
    const find = await p.eval(() => ({ count: document.querySelector('[data-testid="workbench-chat-find-count"]').textContent.trim(), bar: document.querySelector('[data-testid="workbench-chat-find"]').innerText.replace(/\s+/g, " ") }));
    assert.match(find.bar, /in the last \d+ entries|trong \d+ mục cuối/, `${width}: the bar says what it searched: ${find.bar}`);
    assert.match(find.count, /^1 \/ \d+$/, `${width}: the first match is shown (${find.count})`);
    assert.ok(Number(find.count.split("/")[1]) >= 100, `${width}: matches over the loaded tail (${find.count})`);
    await p.key("\uE00C");
    await p.until((sel) => !document.querySelector(sel), `${width}: the bar closed`, 3000, '[data-testid="workbench-chat-find"]');
    // a running tool call ends the file again, so the next width polls
    appendFileSync(file, line({ role: "assistant", content: [{ type: "toolCall", id: `running-${width}`, name: "bash", arguments: { command: `npm test ${width}` } }] }) + "\n");
    await p.close();
  }
  console.log("composer-fixture ok", JSON.stringify(measured));
} finally {
  await browser.close();
  await app.close();
}
