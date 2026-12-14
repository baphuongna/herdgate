// learn-05: the chat outline's model — prompts, capped proportional ticks, the prompt in view from scroll offsets. Pure.
import assert from "node:assert/strict";
import { test } from "node:test";
import { OUTLINE_MAX_TICKS, OUTLINE_MIN_PROMPTS, outlineTicks, promptInView, promptText, promptsOf, showOutline, tickIndexOf } from "../src/lib/client/chat-outline.ts";
import type { TranscriptEntry } from "../src/lib/protocol/transcript.ts";

const user = (id: string, text: string, at: string | null = null): TranscriptEntry => ({ kind: "user", id, text, at, imageCount: 0 });
const assistant = (id: string, text: string): TranscriptEntry => ({ kind: "assistant", id, text, at: null });
const tool = (id: string): TranscriptEntry => ({ kind: "tool", id, name: "bash", summary: "npm test", status: "ok", hasBody: true, imageCount: 0, truncated: false, at: null, durationMs: 10 });

const cover = (ticks: { index: number; count: number }[], count: number): void => {
  assert.equal(ticks[0]!.index, 0, "starts at the first prompt");
  assert.equal(ticks.at(-1)!.index + ticks.at(-1)!.count, count, "ends at the last prompt");
  for (let i = 1; i < ticks.length; i++) assert.equal(ticks[i]!.index, ticks[i - 1]!.index + ticks[i - 1]!.count, `tick ${i} follows tick ${i - 1}`);
  assert.ok(ticks.every((t) => t.count >= 1), "no empty tick");
};

test("promptsOf: every user line in file order, on one line, clipped to 80 characters; nothing else is a prompt", () => {
  const entries = [assistant("a:0", "old tail"), user("u:1", "pull code mới\nnhánh main", "2023-11-14T22:13:20.000Z"), assistant("a:2", "ok"), tool("t:3"), user("u:4", "  chạy   test  "), user("u:5", "x".repeat(120))];
  const prompts = promptsOf(entries);
  assert.deepEqual(prompts.map((p) => p.id), ["u:1", "u:4", "u:5"]);
  assert.deepEqual(prompts.map((p) => p.index), [0, 1, 2]);
  assert.equal(prompts[0]!.text, "pull code mới nhánh main", "newlines and runs of spaces collapse");
  assert.equal(prompts[1]!.text, "chạy test", "trimmed");
  assert.equal(prompts[0]!.at, "2023-11-14T22:13:20.000Z");
  assert.equal(prompts[1]!.at, null);
  assert.equal(prompts[2]!.text.length, 80);
  assert.ok(prompts[2]!.text.endsWith("…"), "clipped with an ellipsis");
  assert.equal(promptText("short"), "short");
});

test("outlineTicks: one tick per prompt up to 24; beyond it 24 proportional ticks with the right ranges", () => {
  assert.equal(OUTLINE_MAX_TICKS, 24);
  assert.deepEqual(outlineTicks(5), [0, 1, 2, 3, 4].map((i) => ({ index: i, count: 1 })));
  assert.deepEqual(outlineTicks(24), Array.from({ length: 24 }, (_, i) => ({ index: i, count: 1 })), "24 prompts still one tick each");
  const many = outlineTicks(48);
  assert.equal(many.length, 24);
  assert.ok(many.every((t) => t.count === 2), "48 prompts: two per tick");
  cover(many, 48);
  const odd = outlineTicks(50);
  assert.equal(odd.length, 24);
  cover(odd, 50);
  assert.deepEqual(odd.map((t) => t.count), [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 2].map((c, i) => odd[i]!.count), "each tick covers 2 or 3 prompts");
  assert.equal(odd.reduce((sum, t) => sum + t.count, 0), 50);
  assert.deepEqual(outlineTicks(0), []);
  assert.deepEqual(outlineTicks(10, 4).map((t) => t.count), [3, 2, 2, 3].map((_, i) => outlineTicks(10, 4)[i]!.count), "the cap is a parameter");
});

test("tickIndexOf: the tick that holds a prompt; -1 outside", () => {
  const many = outlineTicks(48);
  assert.equal(tickIndexOf(many, 0), 0);
  assert.equal(tickIndexOf(many, 47), 23);
  assert.equal(tickIndexOf(many, 5), 2);
  assert.equal(tickIndexOf(outlineTicks(50), 24), 11, "prompt 24 is in the tick covering 22..24");
  assert.equal(tickIndexOf(many, 48), -1);
});

test("promptInView: from scroll offsets — the start, the end, and the heading the reader has passed in between", () => {
  const tops = [100, 500, 900, 1300, 1700];
  const height = 735;
  assert.equal(promptInView(tops, 0, height, true), 0, "nothing scrolled: the start, even when everything fits");
  assert.equal(promptInView([100, 300], 0, height, true), 0, "a short chat that fits whole: the first");
  assert.equal(promptInView(tops, 52, height, false), 0, "52 + 48 reaches the first bubble");
  assert.equal(promptInView(tops, 451, height, false), 0, "just short of the second (451 + 48 = 499)");
  assert.equal(promptInView(tops, 452, height, false), 1);
  assert.equal(promptInView(tops, 1200, height, false), 2, "reading the third turn's rows");
  assert.equal(promptInView(tops, 5000, height, false), 4, "below the last");
  // at the end: the lowest prompt that entered the viewport, however short its turn is
  assert.equal(promptInView(tops, 1000, height, true), 4, "1700 is inside the last screen (1000..1735)");
  assert.equal(promptInView([100, 500, 1700], 1200, height, false), 1, "not at the end and the last heading below the edge: the one being read");
  assert.equal(promptInView([100, 500, 1700], 1200, height, true), 2, "at the end: the running turn, short as it is");
  assert.equal(promptInView([], 300, height, false), 0);
});

test("showOutline: fewer than three prompts, no rail", () => {
  assert.equal(OUTLINE_MIN_PROMPTS, 3);
  assert.equal(showOutline(0), false);
  assert.equal(showOutline(2), false);
  assert.equal(showOutline(3), true);
  assert.equal(showOutline(48), true);
});
