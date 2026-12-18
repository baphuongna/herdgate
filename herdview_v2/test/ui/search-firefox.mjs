// learn-orca-paseo-3 ticket 05 — search across every session file on this machine, over the real bridge with a fake
// Herdr TUI (behaviour, not the real-herdr row):
//   1. the page's empty state says in one clause that it searches this machine, and through the gate only the
//      operator's window reaches it;
//   2. typing `herdgate usage` while the reply is held shows "Searching…" — the status never says "No matches"
//      before the reply lands (asserted by timing: the answer is held by the test);
//   3. the reply's rows draw: one row per hit keyed `file:line`, the match marked in the snippet, a mapped pane
//      titled from the snapshot, a closed session said in words with its folder; the status is "{n} matches in
//      {files} files";
//   4. the same words asked again keep the placed rows and land only what is new below them;
//   5. other words drop a row that no longer holds them; "No matches" shows only once the reply landed empty;
//   6. a click on a row opens the Workbench on that pane and the chat reveals the entry (`hv-revealed`);
//   7. a refused ask (the Gate's `search_local_only` words) is one error row, nothing pending, no row drawn;
//   8. 390 px: no sideways scroll, the field, status and rows fit.
// Shots (1440×900 and 390×844, dark) go to HV_LEARN_SHOTS or /tmp/hv-learn3-05/shots.
import assert from "node:assert/strict";
import * as fsMod from "node:fs";
import { tmpdir as tempDir } from "node:os";
import { AdapterError } from "../../adapter/index.ts";
import { createTranscript } from "../../adapter/transcript.ts";
import { createTranscriptSearch } from "../../adapter/transcript-search.ts";
import { startApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
const { mkdirSync, mkdtempSync, utimesSync, writeFileSync } = fsMod;
const pause = (ms) => new Promise((done) => { const t = setTimeout(() => done(true), ms); if (typeof t === "object") t.unref?.(); });
const under = (...parts) => parts.join("/");

const SHOTS = process.env.HV_LEARN_SHOTS ?? "/tmp/hv-learn3-05/shots";
fsMod.mkdirSync(SHOTS, { recursive: true });
const S = TESTID.search;
const T = (value) => `[data-testid="${value}"]`;
const ENTER = "\uE007";

// ---- the fixture roots: one mapped session file and one closed session file, pi's shape ----
const base = mkdtempSync(under(tempDir(), "hv-search-ui-"));
const sessions = under(base, "sessions");
fsMod.mkdirSync(sessions, { recursive: true });
const file = under(sessions, "hits.jsonl");
const line = (role, text, timestamp) => JSON.stringify({ type: "message", id: "x", timestamp, message: { role, content: [{ type: "text", text }] } });
const rows = [
  line("user", "we should check herdgate usage before the release", "2026-12-16T08:00:00.000Z"),
  line("assistant", "I ran `herdgate usage` and the quota is fine. The table is in docs/x.md:12.", "2026-12-16T08:00:05.000Z"),
  line("assistant", "nothing about that word here", "2026-12-16T08:01:00.000Z"),
];
let bytes = 0;
const offsets = [];
for (const text of rows) { offsets.push(bytes); bytes += Buffer.byteLength(text) + 1; }
writeFileSync(file, rows.join("\n") + "\n");
const ENTRY_ID = `a:${offsets[1]}`;
const closed = under(sessions, "a".repeat(40), "b".repeat(40), "c".repeat(40), "closed.jsonl");
fsMod.mkdirSync(under(sessions, "a".repeat(40), "b".repeat(40), "c".repeat(40)), { recursive: true });
writeFileSync(closed, [
  line("user", "a closed session mentions herdgate usage too", "2026-12-15T08:00:00.000Z"),
  line("assistant", "older words", "2026-12-15T08:00:05.000Z"),
].join("\n") + "\n");
// the mapped file is the newest by mtime, the closed one older: the walk reads them in that order
utimesSync(closed, new Date("2026-12-15T09:00:00Z"), new Date("2026-12-15T09:00:00Z"));
utimesSync(file, new Date("2026-12-16T09:00:00Z"), new Date("2026-12-16T09:00:00Z"));

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "deploy", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "done", msg: "Done" }],
  layouts: [],
};
const agentsOf = () => ({ agents: [{ agent: "pi", pane_id: "w1:p1", agent_session: { agent: "pi", kind: "path", source: "herdr:pi", value: file } }] });
const transcript = createTranscript({ listAgents: async () => agentsOf(), roots: () => [sessions], log: () => {} });
const search = createTranscriptSearch({
  roots: () => [sessions],
  files: async () => new Map([["w1:p1", { agent: "pi", file }]]),
  titles: async () => new Map([["w1:p1", "deploy"]]),
});
const FILE_TEXT = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n");
const searches = [];
let causeNext = null;
const capSearch = createTranscriptSearch({ roots: () => [sessions], files: async () => new Map([["w1:p1", { agent: "pi", file }]]), titles: async () => new Map([["w1:p1", "deploy"]]), maxFileBytes: 1 });
const budgetSearch = createTranscriptSearch({ roots: () => [sessions], files: async () => new Map([["w1:p1", { agent: "pi", file }]]), titles: async () => new Map([["w1:p1", "deploy"]]), budgetMs: 1 });
let holdNext = null;
let refuseNext = null;
let badShapeNext = false;
let tooBigNext = false;
const answerSearch = async (params) => {
  searches.push(params);
  if (refuseNext !== null) { const why = refuseNext; refuseNext = null; throw new AdapterError("search_local_only", why); }
  if (badShapeNext) { badShapeNext = false; return { nonsense: true }; }
  if (causeNext === "limit") { causeNext = null; return search.search({ ...params, limit: 1 }); }
  if (causeNext === "budget") { causeNext = null; return budgetSearch.search(params); }
  if (causeNext === "files") { causeNext = null; return capSearch.search(params); }
  if (holdNext !== null) { const release = holdNext; holdNext = null; await release; }
  const reply = await search.search(params);
  // A reply with two over-cap files is shaped the way the adapter shapes it: the over-cap files are among the unopened.
  return tooBigNext ? { ...reply, tooBig: 2, unopened: reply.unopened + 2, truncated: true, stoppedBy: "files" } : reply;
};

const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.list") return agentsOf();
      if (method === "transcript.search") return answerSearch(params ?? {});
      if (method === "fs.read") return { text: FILE_TEXT, mtimeMs: 1, size: FILE_TEXT.length };
      if (method === "transcript.read" || method === "transcript.entry" || method === "transcript.image") return transcript.call(method, params ?? {});
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await origOpen(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
  },
});

const field = T(S.input);
const status = T(S.status);
const row = T(S.row);
const hit = T(S.hit);
const statusText = (p) => p.eval((sel) => document.querySelector(sel)?.textContent ?? "", status);
const typeIn = (p, text) => p.eval((sel, value) => {
  const node = document.querySelector(sel);
  node.focus();
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  proto.set.call(node, value);
  node.dispatchEvent(new Event("input", { bubbles: true }));
}, field, text);
const rowKeys = (p) => p.eval((sel) => [...document.querySelectorAll(sel)].map((el) => el.dataset.key), row);
const holdReply = () => {
  let release;
  holdNext = new Promise((resolve) => { release = resolve; });
  return () => release();
};

// Functions sent to the page are serialized: no Node-side binding may appear inside them (the harness notes).
const browser = await firefox();
try {
  const page = await browser.page(`${app.url}/search`, { width: 1440, height: 900 }, { firstRun: true });
  await page.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await page.until((sel) => !!document.querySelector(sel), "the search field", 15000, field);

  // 1. the empty state, one clause: this machine, and through the gate only the operator's window
  const emptyWords = await page.eval((sel) => document.body.innerText, status);
  assert.match(emptyWords, /Search every session on this machine/, "the empty state says it searches this machine");
  assert.match(emptyWords, /through the gate only the operator['’]s window reaches it/i, "and what reaches it through the gate");
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.textContent, status), "", "nothing landed yet: the status is empty, not No matches");
  writeFileSync(`${SHOTS}/search-empty-1440-dark.png`, await page.screenshot());

  // 2. typing shows Searching… while the reply is held; never No matches before it lands
  const releaseFirst = holdReply();
  await typeIn(page, "herdgate usage");
  await page.key(ENTER);
  await page.until((sel) => /Searching/.test(document.querySelector(sel)?.textContent ?? ""), "Searching… while the reply is out", 6000, status);
  assert.equal(await page.eval((sel) => /No matches/.test(document.body.innerText), status), false, "no No matches before the reply lands");
  assert.equal(searches.length, 1, "one transcript.search for one Enter");
  assert.deepEqual(searches[0], { q: "herdgate usage", limit: 200 }, "the field's words, the protocol's limit");
  await pause(200);
  assert.match(await statusText(page), /Searching/, "still searching while the reply is held");
  releaseFirst();

  // 3. the reply's rows: mapped pane titled, closed session in words with its folder, the match marked
  await page.until((sel) => document.querySelectorAll(sel).length === 3, "three rows (two mapped, one closed)", 10000, row);
  assert.deepEqual(await rowKeys(page), [`${file}:1`, `${file}:2`, `${closed}:1`], "rows keyed file:line, newest file first, the line order the parser gave");
  const shown = await page.eval((sel, mark) => [...document.querySelectorAll(sel)].map((el) => ({
    key: el.dataset.key, pane: el.dataset.pane, line: el.dataset.line, text: el.textContent,
    marks: [...el.querySelectorAll("mark")].map((m) => m.textContent),
    hit: el.querySelector(mark)?.textContent ?? "",
  })), row, hit);
  assert.equal(shown[0].pane, "w1:p1", "the mapped hit names its pane");
  assert.match(shown[0].text, /deploy/, "the mapped pane is titled from the snapshot");
  assert.match(shown[0].text, /w1:p1 · 1/, "the row names the pane key and the line");
  assert.equal(shown[2].pane, "", "a closed session has no pane");
  assert.match(shown[2].text, /closed session/, "said in words");
  assert.match(shown[2].text, /a closed session mentions herdgate usage too/, "with the snippet");
  assert.ok(shown.some((r) => r.marks.some((m) => /herdgate usage/i.test(m))), "the match is marked in the snippet");
  assert.match(await statusText(page), /^3 matches in 2 files$/, `the count line: ${await statusText(page)}`);
  writeFileSync(`${SHOTS}/search-1440-dark.png`, await page.screenshot());

  // 4. the same words asked again keep the placed rows and land only what is new below them
  writeFileSync(file, rows.join("\n") + "\n" + line("user", "and another herdgate usage line", "2026-12-16T08:02:00.000Z") + "\n");
  await page.key(ENTER);
  await page.until((sel) => document.querySelectorAll(sel).length === 4, "the new row landed below the placed ones", 10000, row);
  assert.deepEqual((await rowKeys(page)).slice(0, 3), [`${file}:1`, `${file}:2`, `${closed}:1`], "the placed rows kept their place");
  assert.equal((await rowKeys(page))[3], `${file}:4`, "the new hit is the file's fourth line");

  // 5. other words: a row that no longer holds them is dropped; No matches only once the reply lands empty
  const releaseSecond = holdReply();
  await typeIn(page, "zzz-no-such-words");
  await page.key(ENTER);
  await page.until((sel) => /Searching/.test(document.querySelector(sel)?.textContent ?? ""), "Searching… for the other words", 6000, status);
  assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, row), 0, "no placed row holds the new words");
  assert.equal(await page.eval(() => /No matches/.test(document.body.innerText)), false, "still searching: no No matches yet");
  releaseSecond();
  await page.until((sel) => /^No matches$/.test(document.querySelector(sel)?.textContent ?? ""), "No matches once landed empty", 10000, status);

  // 6. a click on a row opens the Workbench on that pane and the chat reveals the entry
  await typeIn(page, "herdgate usage");
  await page.key(ENTER);
  await page.until((sel) => document.querySelectorAll(sel).length >= 1, "rows back for the mapped words", 10000, row);
  await page.eval((sel, key) => { const el = [...document.querySelectorAll(sel)].find((r) => r.dataset.key === key)?.querySelector("button.hv-search-open"); el.click(); }, row, `${file}:2`);
  await page.until((sel) => document.querySelector('.hv-revealed[data-row-key="' + sel + '"]') !== null, "the entry revealed in the chat", 25000, ENTRY_ID).catch(async (error) => {
    const diag = await page.eval(() => ({ href: location.href, rows: document.querySelectorAll("[data-row-key]").length, revealed: [...document.querySelectorAll(".hv-revealed")].map((el) => el.getAttribute("data-row-key")), body: document.body.innerText.slice(0, 200) }));
    throw new Error(`${error.message} :: ${JSON.stringify(diag)}`);
  });
  assert.equal(await page.eval(() => document.querySelector('[data-testid="workbench-chat-view"]')?.dataset.transcript), "ready", "the chat view opened for the pane");
  assert.equal(await page.eval((sel) => document.querySelector(`.hv-revealed[data-row-key="${sel}"]`) !== null, ENTRY_ID), true, "the entry's own row wears the revealed mark");

  // 7. a refused ask is one error row in words, nothing pending, no row drawn
  await page.navigate(`${app.url}/search`);
  await page.until((sel) => !!document.querySelector(sel), "back on the search field", 10000, field);
  // the page was navigated to anew: wait until React owns the field and the local host is connected (act scope) before typing
  await page.until((sel) => { const node = document.querySelector(sel); return node !== null && Object.keys(node).some((k) => k.startsWith("__react")) && /Connected/.test(document.body.innerText); }, "the field hydrated on a connected host", 15000, field);
  refuseNext = "Search runs here, not through the gate.";
  await typeIn(page, "herdgate");
  await page.key(ENTER);
  await page.until((sel) => /not through the gate/.test(document.querySelector(sel)?.textContent ?? ""), "the refusal in words", 8000, status);
  assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, row), 0, "a refused ask draws no row");

  // 8. 390 px: no sideways scroll, the field, status and rows fit
  const phone = await browser.page(`${app.url}/search`, { width: 390, height: 844 }, { firstRun: true });
  await phone.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await phone.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await phone.until((sel) => !!document.querySelector(sel), "the search field at 390", 15000, field);
  await typeIn(phone, "herdgate usage");
  await phone.key(ENTER);
  await phone.until((sel) => document.querySelectorAll(sel).length >= 1, "rows at 390", 10000, row);
  const fit = await phone.eval((sel, rowSel, atSel, ageSel, closedKey) => {
    const box = (node) => node === null ? null : { right: node.getBoundingClientRect().right, text: node.textContent };
    const closedRow = [...document.querySelectorAll(rowSel)].find((el) => el.dataset.key === closedKey) ?? null;
    const lineNode = closedRow === null ? null : closedRow.querySelector(`[data-testid="${atSel}"]`);
    return {
      scrollWidth: document.documentElement.scrollWidth, inner: window.innerWidth,
      field: document.querySelector(sel)?.getBoundingClientRect().right ?? -1,
      where: box(closedRow?.querySelector(".hv-search-where") ?? null), at: box(lineNode), age: box(closedRow?.querySelector(ageSel) ?? null),
    };
  }, field, row, S.line, ".hv-search-age", `${closed}:1`);
  assert.equal(fit.scrollWidth, 390, `no sideways scroll at 390 (${fit.scrollWidth})`);
  assert.ok(fit.field > 0 && fit.field <= 390, `the field fits (${fit.field})`);
  assert.ok(fit.where !== null && fit.where.right > 0 && fit.where.right <= 390, `the folder is inside the viewport (${JSON.stringify(fit.where)})`);
  assert.ok(fit.at !== null && fit.at.right > 0 && fit.at.right <= 390, `the line number stays in view (${JSON.stringify(fit.at)})`);
  assert.ok(fit.age !== null && fit.age.right > 0 && fit.age.right <= 390, `the age stays in view (${JSON.stringify(fit.age)})`);
  assert.ok(fit.at !== null && fit.where !== null && fit.where.right < fit.at.right, "the long folder gives way to the line number");
  writeFileSync(`${SHOTS}/search-390-dark.png`, await phone.screenshot());
  await phone.close();

  // 9. Vietnamese: a query under two characters is refused locally in the page's own words (no call reaches Herdr),
  //    and the Gate's refusal is the page's Vietnamese gateRefused, not the adapter's English message
  const vi = await browser.page(`${app.url}/search`, { width: 1440, height: 900 }, { firstRun: true });
  await vi.eval(() => { localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi")); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await vi.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await vi.navigate(`${app.url}/search`);
  await vi.until((sel) => { const node = document.querySelector(sel); return node !== null && Object.keys(node).some((k) => k.startsWith("__react")) && document.documentElement.lang === "vi" && node.placeholder === "Tìm trong mọi phiên trên máy này" && document.body.innerText.includes("Đã kết nối"); }, "the search field in Vietnamese (chunk loaded, hydrated, connected)", 15000, field);
  const before = searches.length;
  await typeIn(vi, "h");
  await vi.key(ENTER);
  await vi.until((sel) => document.querySelector(sel)?.textContent === "Gõ ít nhất 2 ký tự để tìm", "search.tooShort in Vietnamese", 6000, status);
  assert.equal(searches.length, before, "a one-character query is refused locally: no transcript.search reaches the fake");
  assert.equal(await vi.eval((sel) => document.querySelectorAll(sel).length, row), 0, "no row for a refused short query");
  // one grapheme that folds to two letters (ﬁ → fi) is two characters after NFKC: the adapter takes it, so the page asks
  await typeIn(vi, "\uFB01");
  await vi.key(ENTER);
  let waited = 0;
  while (searches.length === before && waited < 6000) { await pause(100); waited += 100; }
  assert.equal(searches.length, before + 1, "the ligature query reaches the fake once");
  assert.deepEqual(searches[searches.length - 1], { q: "\uFB01", limit: 200 }, "the ligature is sent as typed; the adapter counts it after NFKC");
  await vi.until((sel) => !/Đang tìm/.test(document.querySelector(sel)?.textContent ?? ""), "the ligature reply landed", 8000, status);
  refuseNext = "Search runs here, not through the gate.";
  await typeIn(vi, "herdgate");
  await vi.key(ENTER);
  await vi.until((sel) => document.querySelector(sel)?.textContent === "Tìm kiếm chạy tại đây, không qua cổng.", "search.gateRefused in Vietnamese by error code", 8000, status);
  assert.equal(searches.length, before + 2, "the gate refusal did reach the fake once");
  badShapeNext = true;
  await typeIn(vi, "no such words");
  await vi.key(ENTER);
  await vi.until((sel) => document.querySelector(sel)?.textContent === "Không đọc được câu trả lời tìm kiếm.", "the unreadable reply in one error row of the page's words", 8000, status);
  assert.equal(await vi.eval((sel) => document.querySelectorAll(sel).length, row), 0, "an unreadable answer draws no row");
  await vi.close();

  // 10. Enter during an IME composition does not ask; the next real Enter asks once (Vietnamese is typed with composition)
  const ime = await browser.page(`${app.url}/search`, { width: 1440, height: 900 }, { firstRun: true });
  await ime.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await ime.navigate(`${app.url}/search`);
  await ime.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await ime.until((sel) => { const node = document.querySelector(sel); return node !== null && Object.keys(node).some((k) => k.startsWith("__react")) && /Connected/.test(document.body.innerText); }, "the field hydrated for the IME test", 15000, field);
  await typeIn(ime, "herdgate usage");
  const beforeIme = searches.length;
  const composing = await ime.eval((sel) => {
    const node = document.querySelector(sel);
    node.focus();
    node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "her" }));
    const event = new KeyboardEvent("keydown", { cancelable: true, bubbles: true, key: "Enter" });
    Object.defineProperty(event, "isComposing", { value: true });
    node.dispatchEvent(event);
    node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "her" }));
    return event.isComposing;
  }, field);
  assert.equal(composing, true, "the dispatched keydown said it was composing");
  await pause(400);
  assert.equal(searches.length, beforeIme, "Enter while composing sends no transcript.search");
  assert.equal(await statusText(ime), "", "and nothing is asked: the status stays empty");
  // keyCode 229 is what a composing press reports where isComposing is not reliable (Safari); it sends nothing too
  await ime.eval((sel) => {
    const node = document.querySelector(sel);
    node.focus();
    const event = new KeyboardEvent("keydown", { cancelable: true, bubbles: true, key: "Enter", keyCode: 229 });
    Object.defineProperty(event, "keyCode", { value: 229 });
    node.dispatchEvent(event);
  }, field);
  await pause(400);
  assert.equal(searches.length, beforeIme, "a keydown Enter with keyCode 229 sends no transcript.search");
  assert.equal(await statusText(ime), "", "and asks nothing either");
  await ime.key(ENTER);
  await ime.until((sel) => document.querySelectorAll(sel).length >= 1, "the real Enter after the composition asks", 10000, row);
  await pause(300);
  assert.equal(searches.length, beforeIme + 1, "the real Enter sends exactly one transcript.search");
  await ime.close();

  // 11. the status line says what stopped the walk: the time, the hit limit, or only the files not opened
  //     (capSearch caps at one byte, so every file is too big: the too-big sentence follows the files words)
  const causes = await browser.page(`${app.url}/search`, { width: 1440, height: 900 }, { firstRun: true });
  await causes.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await causes.navigate(`${app.url}/search`);
  await causes.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await causes.until((sel) => { const node = document.querySelector(sel); return node !== null && Object.keys(node).some((k) => k.startsWith("__react")) && /Connected/.test(document.body.innerText); }, "the field hydrated for the stop causes", 15000, field);
  for (const [cause, words] of [
    ["budget", /^Stopped at 2 s — \d+ files not opened\. Narrow the words\.$/],
    ["limit", /^Stopped at 1 hits — \d+ files not opened\. Narrow the words\.$/],
    ["files", /^\d+ files not opened\. \d+ files are too large to open\.$/],
  ]) {
    causeNext = cause;
    await typeIn(causes, "herdgate usage");
    await causes.key(ENTER);
    await causes.until((sel, source) => new RegExp(source).test(document.querySelector(sel)?.textContent ?? ""), `the ${cause} status`, 10000, status, words.source);
  }
  await causes.close();

  // 12. "Open the file": a hit whose words name docs/x.md:12 offers the action; a tap lands on the workbench with
  //     &file= in the link and the Files tool opens that file at line 12; a closed session (no root) offers none
  const open = await browser.page(`${app.url}/search`, { width: 1440, height: 900 }, { firstRun: true });
  await open.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await open.navigate(`${app.url}/search`);
  await open.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await open.until((sel) => { const node = document.querySelector(sel); return node !== null && Object.keys(node).some((k) => k.startsWith("__react")) && document.body.innerText.includes("Connected"); }, "the field hydrated for the open-file step", 15000, field);
  await typeIn(open, "herdgate usage");
  await open.key(ENTER);
  await open.until((sel) => document.querySelectorAll(sel).length === 4, "four rows for the open-file step", 10000, row);
  const actions = await open.eval((sel) => [...document.querySelectorAll(sel)].map((el) => ({
    key: el.dataset.key, open: [...el.querySelectorAll("button.hv-search-action")].some((b) => /Open the file/.test(b.textContent ?? "")),
  })), row);
  assert.deepEqual(actions.map((a) => a.open), [false, true, false, false], "only the row whose snippet names docs/x.md:12 offers the action; the closed session has no root");
  const clicked = await open.eval((sel, key) => {
    const rowEl = [...document.querySelectorAll(sel)].find((el) => el.dataset.key === key);
    const button = [...rowEl.querySelectorAll("button.hv-search-action")].find((b) => /Open the file/.test(b.textContent ?? ""));
    button.click();
    return true;
  }, row, `${file}:2`);
  assert.equal(clicked, true);
  await open.until(() => /[?&]file=docs%2Fx.md%3A12/.test(location.href), "the workbench link carries &file=docs/x.md:12", 15000);
  await open.until(() => !!document.querySelector('[data-testid="files-editor"] .cm-content'), "the Files tool's editor", 20000);
  await open.until(() => /Ln 12, Col \d+/.test(document.querySelector('[data-testid="files-status-bar"]')?.textContent ?? ""), "the Files tool at line 12", 15000);
  const bar = await open.eval(() => document.querySelector('[data-testid="files-status-bar"]')?.textContent ?? "");
  assert.match(bar, /^Ln 12, Col /, "opened at line 12");
  await open.close();

  // 13. files over the cap: the reply's tooBig count is a sentence after the status, EN and VI; never while pending.
  //     The adapter never lands an untruncated reply with files over the cap (they are unopened, and unopened
  //     files stop the walk), so the fixture's reply carries the same shape: stopped by the files, two more unopened.
  const big = await browser.page(`${app.url}/search`, { width: 1440, height: 900 }, { firstRun: true });
  await big.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await big.navigate(`${app.url}/search`);
  await big.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await big.until((sel) => { const node = document.querySelector(sel); return node !== null && Object.keys(node).some((k) => k.startsWith("__react")) && document.body.innerText.includes("Connected"); }, "the field hydrated for the too-big step", 15000, field);
  tooBigNext = true;
  const releaseBig = holdReply();
  await typeIn(big, "herdgate usage");
  await big.key(ENTER);
  await big.until((sel) => /Searching/.test(document.querySelector(sel)?.textContent ?? ""), "Searching… for the too-big ask", 6000, status);
  const pendingText = await statusText(big);
  assert.equal(/too large/.test(pendingText), false, "pending: the too-big sentence is not spoken yet");
  releaseBig();
  await big.until((sel) => /^\d+ files not opened\. 2 files are too large to open\.$/.test(document.querySelector(sel)?.textContent ?? ""), "the too-big sentence in English after the count", 10000, status);
  await big.eval(() => { localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi")); });
  await big.navigate(`${app.url}/search`);
  await big.until((sel) => { const node = document.querySelector(sel); return node !== null && Object.keys(node).some((k) => k.startsWith("__react")) && document.documentElement.lang === "vi" && node.placeholder === "Tìm trong mọi phiên trên máy này" && document.body.innerText.includes("Đã kết nối"); }, "the field in Vietnamese for the too-big step", 15000, field);
  await typeIn(big, "herdgate usage");
  await big.key(ENTER);
  await big.until((sel) => /^\d+ tệp chưa mở\. 2 tệp quá lớn nên chưa mở\.$/.test(document.querySelector(sel)?.textContent ?? ""), "the too-big sentence in Vietnamese after the count", 10000, status);
  tooBigNext = false;
  await big.close();

  console.log(JSON.stringify({ verified: "search", searches: searches.length, rows: shown.length, entry: ENTRY_ID }));
  await page.close();
  console.log("search ok");
} finally {
  await browser.close();
  await app.close();
}
