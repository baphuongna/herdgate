// learn-orca-paseo-3 ticket 01: the chat's prose from the markdown model (FAKE Herdr TUI over the real /ws and the REAL transcript
// adapter, fed a synthetic 701-entry pi session; `fs.read` answered from the suite so the Files tool opens the referenced file).
//   FIREFOX_BIN=... node test/ui/chat-prose-firefox.mjs   (or `npm run verify -- --only chat-prose`)
// What it proves, through v2's own DOM (scripts/testids.ts):
//  - the last assistant text is drawn as blocks: a heading, a table that counts its hidden rows, a quote, a fence with a Copy control;
//  - Copy writes the fence's text to the clipboard (the page's `navigator.clipboard.writeText` is captured; the live clipboard is
//    tried too and reported);
//  - `src/x.ts:12` in the words is a link; it opens the Files tool of the pane's root at line 12 (the status bar says so);
//  - `hv:reveal-entry` for an entry two pages up reads two earlier pages and brings its row into view.
// Shots (1440×900 dark) go to HV_LEARN_SHOTS or /tmp/hv-learn3-01/shots.
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { join } from "node:path";
import { createTranscript } from "../../adapter/transcript.ts";
import { writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { setTimeout as hold } from "node:timers/promises";
import { startApp } from "../helpers.ts";
import { TESTID } from "../../scripts/testids.ts";
import { firefox } from "./firefox.mjs";

const W = TESTID.workbench;
const C = TESTID.chat;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = process.env.HV_LEARN_SHOTS ?? "/tmp/hv-learn3-01/shots";
mkdirSync(SHOTS, { recursive: true });

// The synthetic session: 125 pairs, the TARGET line, 225 more pairs, then the showcase (701 entries; the tail is the last 200).
const file = join(mkdtempSync(join(tmpdir(), "hv-chat-prose-")), "sessions", "--herdgate--", "s.jsonl");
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
let targetId = "";
for (let i = 0; i < 125; i++) {
  push({ role: "user", content: [{ type: "text", text: `Câu hỏi ${i}` }] });
  push({ role: "assistant", content: [{ type: "text", text: `Trả lời ${i}` }] });
}
// ids are the parser's prefix and the line's byte offset: `u:` a user line, `a:` an assistant line, `t:` a tool result
{ push({ role: "user", content: [{ type: "text", text: "TARGET question" }] }); targetId = `a:${push({ role: "assistant", content: [{ type: "text", text: "TARGET answer: the row a jump brings into view." }] })}`; }
for (let i = 125; i < 350; i++) {
  push({ role: "user", content: [{ type: "text", text: `Câu hỏi ${i}` }] });
  push({ role: "assistant", content: [{ type: "text", text: `Trả lời ${i}` }] });
}
const FENCE = "const shown = rows.slice(0, TABLE_ROWS_SHOWN);";
const tableRows = Array.from({ length: 15 }, (_, i) => `| ${i + 1} | row ${i + 1} |`).join("\n");
push({ role: "user", content: [{ type: "text", text: "Tóm tắt lại." }] });
push({
  role: "assistant",
  content: [{ type: "text", text: [
    "## Kết quả",
    "",
    "| # | Tên |",
    "|---|---|",
    tableRows,
    "",
    "> Một dòng trích dẫn.",
    "",
    "```ts",
    FENCE,
    "```",
    "",
    `Sửa ở src/x.ts:12 và \`docs/README.md\`; xem [docs](https://example.dev/a) và [x](javascript:alert(1)).`,
    "Dòng thứ hai của cùng một đoạn.",
  ].join("\n") }],
});

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "prose", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "prose", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "done", msg: "Done" }],
  layouts: [],
};
writeFileSync(file, out.join("")); // every line already ends with its newline: the offsets above are the file's

const agentsOf = () => ({ agents: [{ agent: "pi", pane_id: "w1:p1", agent_session: { agent: "pi", kind: "path", source: "herdr:pi", value: file } }] });
const reads = [];
const adapter = createTranscript({ listAgents: async () => agentsOf(), roots: () => [join(root, "sessions")], log: () => {} });
const FILE_TEXT = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n");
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
      if (method === "fs.read") return { text: FILE_TEXT, mtimeMs: 1, size: FILE_TEXT.length };
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await origOpen(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
  },
});

// Functions sent to the page are serialized: no Node-side binding may appear inside them (the harness notes).
const browser = await firefox();
try {
  const page = await browser.page(`${app.url}/w`, { width: 1440, height: 900 }, { firstRun: true });
  await page.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); });
  const theme = (value) => page.eval((v) => {
    localStorage.setItem("herdview.pref.s2.theme", v);
    document.documentElement.dataset.theme = v;
  }, value);
  await theme("dark");
  await page.until(() => !!document.querySelector('[data-testid="workbench-view-chat"]'), "workbench", 15000);
  await page.eval(() => { document.querySelector('[data-testid="workbench-view-chat"]').click(); });
  await page.until(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript === "ready", "transcript ready", 15000);
  await page.until(() => !!document.querySelector('[role="heading"][aria-level="2"]'), "the heading", 10000);

  // 1. the blocks
  const blocks = await page.eval(() => {
    const column = document.querySelector('[data-testid="workbench-chat-view"]');
    const table = column.querySelector('[data-testid="chat-table"]');
    const tableBox = table?.getBoundingClientRect();
    const columnBox = column.getBoundingClientRect();
    return {
      heading: column.querySelector('[role="heading"][aria-level="2"]')?.textContent,
      tableRows: table?.querySelectorAll("tbody tr").length,
      tableMore: [...(table?.querySelectorAll("p") ?? [])].map((p) => p.textContent).join("|"),
      tableInside: !!tableBox && tableBox.right <= columnBox.right + 1,
      quote: column.querySelector("blockquote")?.textContent,
      pre: column.querySelector('[data-testid="chat-copy-block"]')?.parentElement?.querySelector("pre")?.textContent,
      copyButtons: column.querySelectorAll('[data-testid="chat-copy-block"]').length,
      links: [...column.querySelectorAll('[data-testid="chat-file-link"]')].map((a) => [a.getAttribute("href"), a.textContent, a.title]),
      unsafe: [...column.querySelectorAll("a")].filter((a) => /javascript/.test(a.getAttribute("href") ?? "")).length,
      paragraph: [...column.querySelectorAll("p")].map((p) => p.textContent).filter((t) => t?.includes("second line") || t?.includes("Dòng thứ hai")),
      breaks: [...column.querySelectorAll("p")].filter((p) => p.querySelector("br")).length,
      plainOneLiners: [...column.querySelectorAll('[data-row-key]')].filter((row) => /^(Trả lời|Câu hỏi) \d+$/.test(row.textContent ?? "")).length,
    };
  });
  assert.equal(blocks.heading, "Kết quả");
  assert.equal(blocks.tableRows, 12, "twelve rows shown");
  assert.match(blocks.tableMore, /^3 more lines$/, "the rest is counted in words");
  assert.equal(blocks.tableInside, true, "the table stays inside the column");
  assert.equal(blocks.quote, "Một dòng trích dẫn.");
  assert.equal(blocks.pre, FENCE, "the fence shows its code");
  assert.equal(blocks.copyButtons, 1);
  assert.deepEqual(blocks.links, [
    ["#file=src%2Fx.ts&line=12", "src/x.ts:12", "Open src/x.ts at line 12"],
    ["#file=docs%2FREADME.md", "docs/README.md", "Open docs/README.md"],
  ], "a reference in the words and one in backticks are links");
  assert.equal(blocks.unsafe, 0, "an unsafe link never becomes an anchor");
  assert.equal(blocks.breaks >= 1, true, "a single newline inside a paragraph stays a break");
  assert.ok(blocks.plainOneLiners > 100, "the one-liners keep today's row markup");

  writeFileSync(join(SHOTS, "chat-prose-1440-dark.png"), await page.screenshot());

  // 2. Copy writes the fence's text; the live clipboard is tried too and only reported
  await page.eval(() => {
    window.__copied = null;
    const real = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = async (text) => { window.__copied = text; try { await real(text); window.__copiedLive = true; } catch { window.__copiedLive = false; } };
  });
  await page.click(id(C.copyBlock));
  await page.until(() => window.__copied !== null, "the copy", 5000);
  const copied = await page.eval(() => ({ text: window.__copied, live: window.__copiedLive, word: document.querySelector('[data-testid="chat-copy-block"]')?.textContent }));
  assert.equal(copied.text, FENCE, "the fence's text went to the clipboard");
  assert.equal(copied.word, "Copied");
  await page.until(() => document.querySelector('[data-testid="chat-copy-block"]')?.textContent === "Copy", "the word returns", 5000);

  // 3. the link opens the Files tool at line 12
  await page.click(`${id(C.fileLink)}[data-file="src/x.ts"][data-line="12"]`);
  await page.until(() => !!document.querySelector('[data-testid="files-editor"]'), "the Files tool", 15000);
  await page.until(() => /Ln 12, Col \d+/.test(document.querySelector('[data-testid="files-status-bar"]')?.textContent ?? ""), "the status bar at line 12", 15000);
  const statusBar = await page.eval(() => document.querySelector('[data-testid="files-status-bar"]')?.textContent ?? "");
  // no column was named, so the line itself is selected (the jump's existing rule): the cursor sits at its end
  assert.match(statusBar, /^Ln 12, Col 8 \(7 sel\)/, statusBar);

  // 4. a jump two pages up: two earlier pages are read, the row comes into view
  // back in the chat: the file tab is closed from the tab strip (the way a reader returns to the pane)
  await page.eval(() => { document.querySelector('[role="tablist"] button[aria-label="Close tab: x.ts"]')?.click(); });
  await page.until(() => !!document.querySelector('[data-testid="workbench-chat-view"] [data-testid="chat-copy-block"]'), "back in the chat", 10000);
  const readsBefore = reads.length;
  await page.eval((tid) => { window.dispatchEvent(new CustomEvent("hv:reveal-entry", { detail: { id: tid } })); }, targetId);
  await page.until((tid) => {
    const row = document.querySelector(`[data-row-key="${tid}"]`);
    if (!row) return false;
    const scroller = row.closest('[data-testid="workbench-chat-view"] .overflow-y-auto');
    if (!scroller) return false;
    const r = row.getBoundingClientRect();
    const s = scroller.getBoundingClientRect();
    return r.top >= s.top - 1 && r.bottom <= s.bottom + 1;
  }, "the target row in view", 20000, targetId);
  const earlierReads = reads.slice(readsBefore).filter((p) => typeof p?.before === "number" || typeof p?.before === "string").length;
  assert.ok(earlierReads >= 2, `at least two earlier pages read for an entry two pages up (${earlierReads})`);
  assert.equal(await page.eval((tid) => document.querySelector(`[data-row-key="${tid}"]`)?.classList.contains("hv-revealed") ?? false, targetId), true, "the row glows once");

  console.log(JSON.stringify({ verified: "chat-prose", blocks: { rows: blocks.tableRows, links: blocks.links.length }, clipboard: { captured: true, live: copied.live }, earlierReads, targetId }));
  await page.close();
  console.log("chat-prose ok");
} finally {
  await browser.close();
  await app.close();
}
