/*
 * D13 — ghi chú: sự đồng ý (mặc định tắt), trần 200 với xác nhận, cửa sổ chia sẻ luôn chỉ RAM.
 * `notes-store.ts` thuần; `session-expiry.ts` (kho cửa sổ chia sẻ) cũng thuần.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addAfterConfirm, addNote, clampNotes, consentOf, evictOldest, isNote, isShareWindow, MAX_NOTES, notesHome, parseNotes, type StoredNote,
} from "../src/lib/client/notes-store.ts";
import { publishShareWindow, readShareWindow, subscribeShareWindow } from "../src/lib/client/session-expiry.ts";

const note = (n: number, at = n): StoredNote => ({ id: `n${n}`, pane: "hc:p1", text: `note ${n}`, at });
const many = (count: number): StoredNote[] => Array.from({ length: count }, (_, index) => note(index + 1, index + 1));

test("consent is opt-in: only the stored \"1\" is a yes; missing, empty or anything else is no", () => {
  assert.equal(consentOf("1"), true);
  assert.equal(consentOf(""), false);
  assert.equal(consentOf(null), false);
  assert.equal(consentOf(undefined), false);
  assert.equal(consentOf("true"), false);
  assert.equal(consentOf("0"), false);
});

test("where notes live: no consent → RAM; consent → prefs; a share window → RAM whatever the switch says", () => {
  assert.equal(notesHome(false, { kind: "none" }), "ram", "the default: drafts in memory");
  assert.equal(notesHome(true, { kind: "none" }), "prefs");
  assert.equal(notesHome(true, { kind: "at", at: Date.now() }), "ram", "a share window is never a place to keep someone's notes");
  assert.equal(notesHome(true, { kind: "unreadable", why: "network" }), "ram", "an unreadable answer is not 'no share window'");
  assert.equal(notesHome(true, null), "ram", "not known yet: nothing is written");
  assert.equal(isShareWindow({ kind: "none" }), false);
  assert.equal(isShareWindow({ kind: "at", at: 1 }), true);
  assert.equal(isShareWindow({ kind: "unreadable", why: "expired" }), true);
});

test("under the cap a note is appended; at the cap nothing is written until the oldest is confirmed dropped", () => {
  assert.equal(MAX_NOTES, 200);
  const full = many(200);
  const refused = addNote(full, note(201, 201));
  assert.deepEqual(refused, { notes: full, full: true, evicted: null }, "at 200 the new note is not added silently");
  const ninetyNine = many(199);
  const added = addNote(ninetyNine, note(200, 200));
  assert.equal(added.full, false);
  assert.equal(added.notes.length, 200);
  assert.equal(added.notes.at(-1)?.id, "n200");

  const confirmed = addAfterConfirm(full, note(201, 201));
  assert.equal(confirmed.full, false);
  assert.equal(confirmed.evicted?.id, "n1", "exactly the oldest goes");
  assert.equal(confirmed.notes.length, 200);
  assert.equal(confirmed.notes.at(-1)?.id, "n201");
  assert.equal(confirmed.notes.some((item) => item.id === "n1"), false);
});

test("the oldest is the smallest `at`, wherever it sits; ties keep the list order", () => {
  const outOfOrder = [note(3, 300), note(1, 100), note(2, 200)];
  assert.deepEqual(evictOldest(outOfOrder), { kept: [note(3, 300), note(2, 200)], evicted: note(1, 100) });
  const tied = [note(9, 5), note(8, 5)];
  assert.equal(evictOldest(tied).evicted?.id, "n9", "the first of a tie is the oldest");
  assert.deepEqual(evictOldest([]), { kept: [], evicted: null });
  // A list already past the cap (an old pref) comes back to it on the confirmed add, never above it.
  const over = many(205);
  const fixed = addAfterConfirm(over, note(206, 206));
  assert.equal(fixed.notes.length, 200);
  assert.equal(fixed.notes.at(-1)?.id, "n206");
});

test("reading: a stored list is read back whole and safe; a broken or hand-edited pref is empty", () => {
  assert.deepEqual(parseNotes(JSON.stringify([note(1), note(2)])), [note(1), note(2)]);
  assert.deepEqual(parseNotes("[]"), []);
  assert.deepEqual(parseNotes(""), []);
  assert.deepEqual(parseNotes(null), []);
  assert.deepEqual(parseNotes("{"), []);
  assert.deepEqual(parseNotes('{"a":1}'), []);
  assert.deepEqual(parseNotes(JSON.stringify([{ id: "x", pane: "p", text: "t", at: 1 }, { id: "bad" }])), [{ id: "x", pane: "p", text: "t", at: 1 }], "a row missing a field is dropped, the rest kept");
  assert.equal(isNote({ id: "x", pane: "p", text: "t", at: 1 }), true);
  assert.equal(isNote({ id: "x", pane: "p", text: "t", at: "1" }), false);
  assert.equal(clampNotes(many(205)).length, 200);
  assert.equal(clampNotes(many(3)).length, 3);
});

test("the share-window store: unknown until read, then what the read said; listeners hear a publish", () => {
  assert.deepEqual(readShareWindow(), { known: false, value: { kind: "none" } }, "module start: nothing known yet");
  let heard = 0;
  const stop = subscribeShareWindow(() => { heard += 1; });
  publishShareWindow({ kind: "at", at: 5 });
  assert.equal(heard, 1);
  assert.deepEqual(readShareWindow(), { known: true, value: { kind: "at", at: 5 } });
  stop();
  publishShareWindow({ kind: "none" });
  assert.equal(heard, 1, "an unsubscribed listener hears nothing");
  publishShareWindow({ kind: "at", at: 5 });
});
