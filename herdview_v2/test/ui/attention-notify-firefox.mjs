// learn-orca-paseo-3 ticket 03 — the server's attention plan, end to end over the real bridge (fake Herdr):
//   1. two pages report themselves (`presence.heartbeat`): the one looking at the pane, the one elsewhere;
//   2. a status edge from Herdr → `attention.notify`: the page looking at the pane is never told, the other one
//      shows the OS note with the agent's words (when its tab is the visible one; a visible owner suppresses all);
//   3. once per unread: after the owner's page has seen the pane (its heartbeat's `seen`), the next edge is news;
//   4. nobody around → one push to the device that allowed the reason, with the pane's link and the entry;
//   5. that link, opened cold, opens the pane's chat at the entry.
// Shots (1440×900 dark) go to HV_LEARN_SHOTS or /tmp/hv-learn3-03/shots.
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { join } from "node:path";
import { createTranscript } from "../../adapter/transcript.ts";
import { writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { setTimeout as hold } from "node:timers/promises";
import { startApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const SHOTS = process.env.HV_LEARN_SHOTS ?? "/tmp/hv-learn3-03/shots";
mkdirSync(SHOTS, { recursive: true });

// ---- the session file: a few turns, the last assistant line is the one a notification quotes ----
const file = join(mkdtempSync(join(tmpdir(), "hv-attention-")), "sessions", "--herdgate--", "s.jsonl");
const root = join(file, "..", "..", "..");
mkdirSync(join(file, ".."), { recursive: true });
const line = (message, t) => JSON.stringify({ type: "message", id: "x", timestamp: t, message });
const out = [];
let at = Date.parse("2026-12-11T10:00:00Z");
let bytes = 0;
const push = (m) => {
  const text = `${line(m, new Date((at += 1500)).toISOString())}\n`;
  const offset = String(bytes);
  bytes += Buffer.byteLength(text);
  out.push(text);
  return offset;
};
for (let i = 0; i < 6; i++) {
  push({ role: "user", content: [{ type: "text", text: `Câu hỏi ${i}` }] });
  push({ role: "assistant", content: [{ type: "text", text: `Trả lời ${i}` }] });
}
const ENTRY_ID = `a:${push({ role: "assistant", content: [{ type: "text", text: "Deploy needs your approval." }] })}`;
writeFileSync(file, out.join(""));

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "deploy", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "working", msg: "Running" }],
  layouts: [],
};
const agentsOf = () => ({ agents: [{ agent: "pi", pane_id: "w1:p1", agent_session: { agent: "pi", kind: "path", source: "herdr:pi", value: file } }] });
const adapter = createTranscript({ listAgents: async () => agentsOf(), roots: () => [join(root, "sessions")], log: () => {} });
const subscription = { id: "phone", endpoint: "https://push.example/phone", keys: { p256dh: "a".repeat(87), auth: "b".repeat(22) }, device: "two words", lang: "en", createdAt: 1, prefs: { waiting: true, finished: false, quiet: false, quietStart: "22:00", quietEnd: "07:00" } };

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
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await origOpen(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
  },
  attention: {
    paneTitle: async () => "deploy",
    preview: async () => ({ text: "Deploy needs your approval.", entry: ENTRY_ID }),
    subscriptions: [subscription],
  },
});
const presence = app.attention.presence;
const watch = app.attention.watch;

/** The page's own `Notification` is replaced by a recorder: the OS note the notifier would post lands in `__notes`. */
const NOTES = () => {
  window.__notes = [];
  class Note {
    static permission = "granted";
    constructor(title, options) { this.title = title; this.options = options; this.click = null; window.__notes.push(this); }
    set onclick(fn) { this.click = fn; }
    get onclick() { return this.click; }
    close() { this.closed = true; }
  }
  window.Notification = Note;
};
/** A touch inside the page: the heartbeat goes out at once (throttled to 5 s by the tracker). */
const touch = () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift" })); };
const presenceList = () => Object.values(presence.all());
const waitFor = async (label, ms, probe) => {
  const until = Date.now() + ms;
  let last;
  while (Date.now() < until) {
    last = await probe();
    if (last) return last;
    await hold(250);
  }
  throw new Error(`timeout: ${label} (last ${JSON.stringify(last)})`);
};

const edge = (status) => app.tui.notify("@attention", { pane: "w1:p1", data: { agent_status: status } });

// Functions sent to the page are serialized: no Node-side binding may appear inside them (the harness notes).
const browser = await firefox();
try {
  // ---- page A: the owner, looking at the pane's chat ----
  const a = await browser.page(`${app.url}/w`, { width: 1440, height: 900 }, { firstRun: true });
  await a.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s9.notify.os", "true"); localStorage.setItem("herdview.pref.s4.sound", "false"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await a.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await a.eval(NOTES);
  await a.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench", 15000);
  await a.eval(() => { document.querySelector('[data-testid="workbench-view-chat"]').click(); });
  await a.until(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === "ready", "transcript ready", 15000);

  // 1. the heartbeat says what the page does: looking at the pane in its chat, visible, nothing touched yet
  const beatA = await waitFor("A's heartbeat with the focus", 20000, async () => { await a.eval(touch); const mine = presenceList().find((p) => p.focus?.paneKey === "tui:w1:p1"); return mine && mine.lastActivityAt !== null ? mine : null; });
  assert.equal(beatA.appVisible, true, "A's tab is the visible one");
  assert.equal(typeof beatA.lastActivityAt, "number", "the touch was reported");
  assert.deepEqual(beatA.muted, [], "A muted nothing");
  assert.ok(beatA.seen.some((pane) => pane.paneKey === "tui:w1:p1"), "A looked at the pane in its chat: it is in `seen`");
  assert.equal(watch.journal.size, 0, "nothing unread yet");

  // ---- page B: elsewhere (the Needs you page, no workbench) ----
  const b = await browser.page(`${app.url}/needs-you`, { width: 1440, height: 900 });
  await b.eval(() => { localStorage.setItem("herdview.pref.s9.notify.os", "true"); localStorage.setItem("herdview.pref.s4.sound", "false"); });
  await b.eval(NOTES);
  await b.until(() => !!document.querySelector("main"), "needs-you", 15000);
  let diagB = null;
  const beatB = await waitFor("B's heartbeat with no focus", 20000, async () => {
    await b.eval(touch);
    const other = presenceList().find((p) => p.focus === null);
    diagB = { href: await b.eval(() => location.href), visible: await b.eval(() => document.visibilityState), records: presenceList().map((p) => ({ focus: p.focus, visible: p.appVisible, touched: p.lastActivityAt !== null })) };
    return other && typeof other.lastActivityAt === "number" ? other : null;
  }).catch((error) => { throw new Error(`${error.message} :: ${JSON.stringify(diagB)}`); });
  assert.equal(presenceList().length, 2, "two clients, two records");
  const aNow = presenceList().find((p) => p.focus?.paneKey === "tui:w1:p1");
  assert.equal(beatB.appVisible, true, "B's tab is visible");
  assert.equal(aNow.appVisible, false, "A's tab went to the background when B opened");
  assert.equal(beatB.focus, null, "B looks at no pane");
  const latestTouch = () => { const [first, second] = presenceList(); return (first.lastActivityAt ?? 0) >= (second.lastActivityAt ?? 0) ? first : second; };
  assert.equal(latestTouch().focus, null, "B touched last: it is the client the plan names");

  // 2. the edge: one OS note in the whole fleet, on the page the plan named (B: elsewhere, touched last);
  //    A is looking at the pane — a hidden tab looking at it can be told, a visible one suppresses everything
  edge("blocked");
  await hold(600);
  const notesA = await a.eval(() => window.__notes.length);
  assert.equal(notesA, 0, "not A this time (B touched last)");
  const notesB = await b.eval(() => window.__notes.map((n) => ({ title: n.title, body: n.options.body, tag: n.options.tag })));
  assert.equal(notesB.length, 1, "B, elsewhere, is the one client told");
  assert.match(notesB[0].title, /^Waiting for you · deploy$/);
  assert.equal(notesB[0].body, "Deploy needs your approval.");
  assert.match(notesB[0].tag, /^[0-9a-f]{12}\|tui:w1:p1$/, "one note per pane (the tag folds repeats)");
  assert.equal(watch.journal.size, 1, "one unread: the pane is waiting");
  assert.equal(app.attention.pushed.length, 0, "somebody is around: no push");

  // 3. once per unread: A's next heartbeat says it saw the pane; the same edge is not news; a new one is
  await waitFor("A's seen clearing the mark", 20000, async () => { await a.eval(touch); return watch.journal.size === 0 ? true : null; });
  edge("blocked");
  await hold(400);
  assert.equal((await b.eval(() => window.__notes.length)), 1, "blocked again without a change: no edge");
  // B touched last again, so it is the one told the second time
  await waitFor("B touched after A", 20000, async () => { await b.eval(touch); return latestTouch().focus === null ? true : null; });
  edge("working");
  edge("blocked");
  await hold(600);
  assert.equal(watch.journal.size, 1, "blocked again after the pane was seen is news again");
  assert.equal((await b.eval(() => window.__notes.length)), 2, "B is told again");
  assert.equal((await a.eval(() => window.__notes.length)), 0, "A still not");

  // 4. everybody gone → the push to the device that allowed the reason, with the pane's link and the entry
  await b.close();
  await a.close();
  await waitFor("both clients forgotten", 10000, () => (presenceList().length === 0 ? true : null));
  // the mark of the second wait may or may not have been cleared by A's last beat (A had the chat open): start
  // from a clean journal so the next edge is news
  watch.seen([{ paneKey: "tui:w1:p1" }]);
  edge("working");
  edge("blocked");
  const pushed = await waitFor("one push", 10000, () => (app.attention.pushed.length > 0 ? app.attention.pushed : null));
  assert.equal(pushed.length, 1);
  assert.equal(pushed[0].subscription.id, "phone");
  assert.equal(pushed[0].payload.url, `/#pane=${encodeURIComponent("tui:w1:p1")}&entry=${encodeURIComponent(ENTRY_ID)}`);
  assert.equal(pushed[0].payload.pane, "tui:w1:p1");
  assert.equal(pushed[0].payload.entry, ENTRY_ID);
  assert.equal(pushed[0].payload.host, "local");
  assert.match(pushed[0].payload.body, /Deploy needs your approval/);

  // 5. the link, opened cold: the pane's chat opens and the entry is revealed
  const c = await browser.page(`${app.url}/#pane=${encodeURIComponent("tui:w1:p1")}&entry=${encodeURIComponent(ENTRY_ID)}`, { width: 1440, height: 900 });
  await c.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await c.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await c.until((tid) => document.querySelector('.hv-revealed[data-row-key="' + tid + '"]') !== null, "the entry revealed from the link", 25000, ENTRY_ID).catch(async (error) => {
    const diag = await c.eval((tid) => ({
      href: location.href,
      view: document.querySelector('[data-testid="workbench-view-chat"]')?.getAttribute("aria-pressed") ?? null,
      chat: document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript ?? null,
      rows: document.querySelectorAll("[data-row-key]").length,
      targetRow: document.querySelector('[data-row-key="' + tid + '"]') !== null,
      revealed: [...document.querySelectorAll(".hv-revealed")].map((el) => el.getAttribute("data-row-key")),
      toasts: [...document.querySelectorAll('[role="status"], [data-testid^="toast"]')].map((el) => el.textContent).join("|"),
      workbench: !!document.querySelector('[data-testid="workbench"]'),
      title: document.title,
      text: document.body.innerText.slice(0, 240),
      testids: [...document.querySelectorAll("[data-testid]")].map((el) => el.dataset.testid).slice(0, 40),
    }), ENTRY_ID);
    throw new Error(`${error.message} :: ${JSON.stringify(diag)}`);
  });
  assert.equal(await c.eval(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript), "ready", "the chat view opened for it");
  writeFileSync(join(SHOTS, "attention-notify-1440-dark.png"), await c.screenshot());
  await c.close();

  console.log(JSON.stringify({ verified: "attention-notify", beatA: { visible: beatA.appVisible, touched: beatA.lastActivityAt !== null }, beatB: { visible: beatB.appVisible }, notesB: notesB.length, pushed: pushed.length, entry: ENTRY_ID }));
  console.log("attention-notify ok");
} finally {
  await browser.close();
  await app.close();
}
