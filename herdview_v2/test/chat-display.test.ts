// learn-04: the chat display levels — grouping, the three projections, the summary text, the pref reader. Pure.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CHAT_DISPLAY_DEFAULT, CHAT_DISPLAY_LEVELS, CHAT_DISPLAY_PREF, formatDuration, groupTurns, groupsTools, projectTurns, readChatDisplay, turnFailed,
  turnSummaryText, writeChatDisplay, type ChatDisplay,
} from "../src/lib/client/chat-display.ts";
import type { TranscriptEntry } from "../src/lib/protocol/transcript.ts";

type Tool = Extract<TranscriptEntry, { kind: "tool" }>;
const user = (id: string, text: string): TranscriptEntry => ({ kind: "user", id, text, at: null, imageCount: 0 });
const assistant = (id: string, text: string): TranscriptEntry => ({ kind: "assistant", id, text, at: null });
const tool = (id: string, status: Tool["status"], durationMs: number | null = 1000, summary = `call ${id}`): TranscriptEntry =>
  ({ kind: "tool", id, name: "bash", summary, status, hasBody: true, imageCount: 0, truncated: false, at: null, durationMs });

// Three turns: the first with five calls (7 + 20 + 3 + 60 + 40 = 130 s), the second ending in error, the third live.
const session: TranscriptEntry[] = [
  user("u:1", "pull code mới"), assistant("a:2", "Mình pull ngay."),
  tool("t:3", "ok", 7000), tool("t:4", "ok", 20_000), tool("t:5", "ok", 3000), tool("t:6", "ok", 60_000), tool("t:7", "ok", 40_000),
  assistant("a:8", "Xong bước một."),
  user("u:9", "chạy test"), tool("t:10", "ok", 2500), tool("t:11", "error", null),
  user("u:12", "sửa lại test"), tool("t:13", "running", null),
];

test("groupTurns: a turn opens at every user line; the last is live while its last call runs", () => {
  const turns = groupTurns(session);
  assert.equal(turns.length, 3);
  assert.deepEqual(turns.map((t) => t.id), ["u:1", "u:9", "u:12"]);
  assert.equal(turns[0]!.tools.length, 5);
  assert.deepEqual(turns[0]!.prose.map((p) => p.id), ["a:2", "a:8"]);
  assert.equal(turns[0]!.live, false);
  assert.equal(turns[1]!.live, false);
  assert.equal(turns[2]!.live, true, "the last turn with a running last call is live");
  // what precedes the first user line is a "lead" turn without a user
  const lead = groupTurns([assistant("a:0", "old tail"), ...session]);
  assert.equal(lead[0]!.id, "lead");
  assert.equal(lead[0]!.user, null);
  assert.equal(lead.length, 4);
  // once the live call completes, the turn is no longer live
  const done = session.map((e) => (e.kind === "tool" && e.id === "t:13" ? { ...e, status: "ok" as const, durationMs: 900 } : e));
  assert.equal(groupTurns(done).at(-1)!.live, false);
});

test("projectTurns: full and collapse-tools list every entry; collapse-turns folds ended turns with tools into a summary", () => {
  const turns = groupTurns(session);
  for (const level of ["full", "collapse-tools"] as const) {
    const rows = projectTurns(turns, level);
    assert.equal(rows.length, session.length, `${level}: every entry`);
    assert.ok(rows.every((r) => r.kind === "entry"));
    assert.deepEqual(rows.map((r) => (r.kind === "entry" ? r.entry.id : "")), session.map((e) => e.id), `${level}: in file order`);
  }
  assert.deepEqual(CHAT_DISPLAY_LEVELS.map((level) => groupsTools(level)), [false, true, true], "Full: a card per call; the other two: a card per run");
  const folded = projectTurns(turns, "collapse-turns");
  const shape = folded.map((r) => (r.kind === "summary" ? `S(${r.turn.id})` : r.entry.id));
  assert.deepEqual(shape, ["u:1", "S(u:1)", "u:9", "S(u:9)", "u:12", "t:13"], "the user line stays as the heading; the live turn is flat");
  assert.ok(turnFailed(folded[3]!.kind === "summary" ? folded[3]!.turn : groupTurns(session)[1]!), "the second turn ended in error");
  assert.equal(turnFailed(turns[0]!), false);
  // an opened turn stays open; the others stay folded
  const opened = projectTurns(turns, "collapse-turns", new Set(["u:9"]));
  assert.deepEqual(opened.map((r) => (r.kind === "summary" ? `S(${r.turn.id})` : r.entry.id)), ["u:1", "S(u:1)", "u:9", "S(u:9)", "t:10", "t:11", "u:12", "t:13"], "the summary stays as the disclosure, the rows under it");
  // the live turn is flat at every level, and folds once its last call completes
  const done = session.map((e) => (e.kind === "tool" && e.id === "t:13" ? { ...e, status: "ok" as const, durationMs: 900 } : e));
  assert.deepEqual(projectTurns(groupTurns(done), "collapse-turns").map((r) => (r.kind === "summary" ? `S(${r.turn.id})` : r.entry.id)), ["u:1", "S(u:1)", "u:9", "S(u:9)", "u:12", "S(u:12)"]);
  for (const level of ["full", "collapse-tools"] as const) assert.ok(projectTurns(turns, level).some((r) => r.kind === "entry" && r.entry.id === "t:13"), `${level}: the live call is a row`);
  // a turn without tools keeps its prose (no summary)
  const prose = groupTurns([user("u:1", "hi"), assistant("a:2", "chào")]);
  assert.deepEqual(projectTurns(prose, "collapse-turns").map((r) => (r.kind === "entry" ? r.entry.id : "S")), ["u:1", "a:2"]);
});

test("the summary text: the count of calls and the sum of real durations in the tool row's format; an error badge on a failed turn", () => {
  const [first, second] = groupTurns(session);
  const count = (n: number) => `${n} tools`;
  assert.equal(turnSummaryText(first!, count), "5 tools · 2m 10s");
  assert.equal(turnSummaryText(second!, count), "2 tools · 2.5s", "a call without a duration counts 0");
  assert.equal(formatDuration(318), "318ms");
  assert.equal(formatDuration(11_200), "11.2s");
  assert.equal(formatDuration(130_000), "2m 10s");
  assert.equal(formatDuration(3_600_000), "60m 0s");
});

test("the pref: chat.display, default collapse-tools; anything else reads as the default; the writer round-trips", () => {
  const g = globalThis as { localStorage?: Storage };
  const saved = g.localStorage;
  const box = new Map<string, string>();
  g.localStorage = { get length() { return box.size; }, clear() { box.clear(); }, getItem: (k) => box.get(k) ?? null, key: (i) => [...box.keys()][i] ?? null, removeItem: (k) => { box.delete(k); }, setItem: (k, v) => { box.set(k, String(v)); } } as Storage;
  try {
    assert.equal(CHAT_DISPLAY_PREF, "chat.display");
    assert.equal(CHAT_DISPLAY_DEFAULT, "collapse-tools");
    assert.equal(readChatDisplay(), "collapse-tools");
    for (const level of CHAT_DISPLAY_LEVELS) { writeChatDisplay(level as ChatDisplay); assert.equal(readChatDisplay(), level); }
    box.set("herdview.pref.chat.display", JSON.stringify("everything"));
    assert.equal(readChatDisplay(), "collapse-tools", "an unknown level reads as the default");
    box.set("herdview.pref.chat.display", "{not json");
    assert.equal(readChatDisplay(), "collapse-tools", "a corrupt value reads as the default, never throws");
  } finally {
    if (saved) g.localStorage = saved; else delete g.localStorage;
  }
});
