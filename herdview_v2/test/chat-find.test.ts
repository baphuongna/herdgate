// learn-05: find in chat — the fold with exact positions, the visible text, the matches in order, the count. Pure.
import assert from "node:assert/strict";
import { test } from "node:test";
import { findInChat, foldText, foldWithMap, visibleText } from "../src/lib/client/chat-find.ts";
import type { TranscriptEntry } from "../src/lib/protocol/transcript.ts";

const user = (id: string, text: string): TranscriptEntry => ({ kind: "user", id, text, at: null, imageCount: 0 });
const assistant = (id: string, text: string): TranscriptEntry => ({ kind: "assistant", id, text, at: null });
const tool = (id: string, summary: string): TranscriptEntry => ({ kind: "tool", id, name: "bash", summary, status: "ok", hasBody: true, imageCount: 0, truncated: false, at: null, durationMs: 10 });

const session: TranscriptEntry[] = [
  user("u:1", "pull code mới nhánh main về"),
  assistant("a:2", "Mình pull ngay. Sau đó **chạy test** rồi test lại."),
  tool("t:3", "git pull --ff-only"),
  user("u:4", "Tiếng Việt: đi và Đi"),
];

test("findInChat: matches over the three kinds of visible text, in file order, each occurrence counted", () => {
  const pulls = findInChat(session, "pull");
  assert.deepEqual(pulls, [
    { entryId: "u:1", kind: "user", start: 0, end: 4 },
    { entryId: "a:2", kind: "assistant", start: 5, end: 9 },
    { entryId: "t:3", kind: "tool", start: 4, end: 8 },
  ]);
  assert.equal(findInChat(session, "test").length, 2, "twice in one entry, each counted");
  assert.deepEqual(findInChat(session, "test").map((m) => [m.start, m.end]), [[30, 34], [41, 45]], "positions in the original text (the ** markers counted)");
  assert.equal(findInChat(session, "PULL").length, 3, "case-insensitive");
  assert.equal(findInChat(session, "pull code mới").length, 1, "a phrase");
  assert.equal(findInChat(session, "ff-only").length, 1);
  assert.equal(findInChat(session, "Already up to date").length, 0, "a tool body is not loaded, so not searched");
  assert.equal(findInChat(session, "bash").length, 0, "a tool's name is not its summary");
});

test("the fold: case and Vietnamese diacritics, with the original positions kept", () => {
  assert.equal(foldText("Tiếng Việt: đi và Đi"), "tieng viet: di va di");
  assert.equal(foldText("ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúý"), "aaaaeeeiioooouuyaaaaeeeiioooouuy");
  const { folded, map } = foldWithMap("aếb");
  assert.equal(folded, "aeb");
  assert.deepEqual(map, [0, 1, 2], "each folded character maps to its original index (a decomposed input's marks are dropped)");
  assert.deepEqual(foldWithMap("e\u0302\u0301x"), { folded: "ex", map: [0, 3] }, "already-decomposed text: the marks vanish, x keeps its index");
  const tieng = findInChat(session, "Tieng");
  assert.deepEqual(tieng, [{ entryId: "u:4", kind: "user", start: 0, end: 5 }], "Tieng finds Tiếng, the range covers the composed characters");
  assert.deepEqual(findInChat(session, "tieng viet").map((m) => [m.start, m.end]), [[0, 10]]);
  assert.deepEqual(findInChat(session, "di va").map((m) => [m.start, m.end]), [[12, 17]], "đ folds to d");
  assert.deepEqual(findInChat(session, "ĐI").map((m) => [m.start, m.end]), [[12, 14], [18, 20]], "Đ folds to d, case-insensitive: both");
  assert.equal(foldText(" déjà\r\n\t"), " deja\r\n\t", "whitespace is kept (positions), only case and diacritics fold");
});

test("nothing to find: a blank query or no hit gives no match (the bar reads 0 / 0 and never jumps)", () => {
  assert.deepEqual(findInChat(session, ""), []);
  assert.deepEqual(findInChat(session, "   "), []);
  assert.deepEqual(findInChat(session, "không có"), []);
  assert.deepEqual(findInChat([], "pull"), []);
  assert.equal(findInChat(session, "Ⓟⓤⓛⓛ").length, 0, "what the fold does not know, it does not match");
});

test("visibleText: user text, assistant prose, a tool summary; the count over what is loaded is the model's input", () => {
  assert.equal(visibleText(session[0]!), "pull code mới nhánh main về");
  assert.equal(visibleText(session[1]!), session[1]!.kind === "assistant" ? session[1]!.text : "");
  assert.equal(visibleText(session[2]!), "git pull --ff-only");
  assert.equal(findInChat(session.slice(0, 2), "pull").length, 2, "the count is exact for what is loaded");
});
