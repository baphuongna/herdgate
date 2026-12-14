// learn-06: the earlier-pages model — pure state, no I/O.
import assert from "node:assert/strict";
import { test } from "node:test";
import { EARLIER_IDLE, earlierArrived, earlierAsk, earlierFailed, earlierLoading, earlierRow } from "../src/ui/chat/earlier-pages.ts";
import type { TranscriptEntry } from "../src/lib/protocol/transcript.ts";

const user = (offset: number, text: string): TranscriptEntry => ({ kind: "user", id: `u:${offset}`, text, at: null, imageCount: 0 });
const tail = [user(700, "q7"), user(800, "q8"), user(900, "q9")]; // oldest → newest, as the adapter orders them; tail[0] is the oldest on screen

test("the first ask names the oldest entry on screen; then the adapter's nextBefore; never while loading or at the end", () => {
  assert.equal(earlierAsk(EARLIER_IDLE, tail[0]!.id), "u:700");
  assert.equal(earlierAsk(EARLIER_IDLE, undefined), null, "nothing on screen yet: nothing to ask");
  const ready = earlierArrived(EARLIER_IDLE, { entries: [user(600, "q6"), user(500, "q5")], nextBefore: "u:500" });
  assert.equal(ready.status, "ready");
  assert.equal(earlierAsk(ready, tail[0]!.id), "u:500");
  assert.equal(earlierAsk(earlierLoading(ready), tail[0]!.id), null);
  const end = earlierArrived(ready, { entries: [user(400, "q4")], nextBefore: null });
  assert.equal(end.status, "end");
  assert.equal(earlierAsk(end, tail[0]!.id), null);
});

test("a page is prepended above what is there, ordered by byte offset, without duplicates", () => {
  let page = earlierArrived(EARLIER_IDLE, { entries: [user(600, "q6"), user(500, "q5"), user(700, "q7 again")], nextBefore: "u:500" }, tail[0]!.id);
  assert.deepEqual(page.entries.map((entry) => entry.id), ["u:500", "u:600"], "an id at or below the oldest entry on screen is dropped");
  page = earlierArrived(page, { entries: [user(300, "q3"), user(400, "q4"), user(550, "dup")], nextBefore: "u:300" });
  assert.deepEqual(page.entries.map((entry) => entry.id), ["u:300", "u:400", "u:500", "u:600"], "oldest first whatever order the reply came in; the default floor is the first earlier entry");
  assert.equal(page.nextBefore, "u:300");
});

test("an old adapter's reply (no nextBefore field) ends the walk with nothing loaded; the tail is untouched", () => {
  const page = earlierArrived(EARLIER_IDLE, { entries: tail, nextBefore: undefined });
  assert.deepEqual(page, { status: "end", entries: [], nextBefore: null });
  assert.equal(earlierRow(page, true), "none", "the old note stays, no row is added");
});

test("a failed ask returns to the state before it, so the top of the list can ask again", () => {
  const back = earlierFailed(earlierLoading(EARLIER_IDLE));
  assert.equal(back.status, "idle");
  const ready = earlierArrived(EARLIER_IDLE, { entries: [user(600, "q6")], nextBefore: "u:600" });
  assert.equal(earlierFailed(earlierLoading(ready)).status, "ready");
});

test("the row: loading while asking, a button while more exists, the end line once something was loaded, nothing otherwise", () => {
  assert.equal(earlierRow(EARLIER_IDLE, false), "none", "a tail that is whole has no row");
  assert.equal(earlierRow(EARLIER_IDLE, true), "button", "a cut tail offers the first page");
  assert.equal(earlierRow(earlierLoading(EARLIER_IDLE), true), "loading");
  const ready = earlierArrived(EARLIER_IDLE, { entries: [user(600, "q6")], nextBefore: "u:600" });
  assert.equal(earlierRow(ready, false), "button", "pages loaded, more to come");
  const end = earlierArrived(ready, { entries: [user(500, "q5")], nextBefore: null });
  assert.equal(earlierRow(end, false), "end", "the reader is told the file's start is on screen");
});
