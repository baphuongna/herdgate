/*
 * D13 — ghi chú: sự đồng ý (mặc định tắt), trần 200 với xác nhận, cửa sổ chia sẻ luôn chỉ RAM.
 * `notes-store.ts` thuần; `session-expiry.ts` (kho cửa sổ chia sẻ) cũng thuần.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addAfterConfirm, addNote, carryOver, carryOverRecord, clampNotes, consentOf, consentPref, evictOldest, isNote, isShareWindow, MAX_NOTES, notesHome,
  parseNotes, type StoredNote,
} from "../src/lib/client/notes-store.ts";
import { publishShareWindow, readShareWindow, subscribeShareWindow } from "../src/lib/client/session-expiry.ts";

const note = (n: number, at = n): StoredNote => ({ id: `n${n}`, pane: "hc:p1", text: `note ${n}`, at });
const many = (count: number): StoredNote[] => Array.from({ length: count }, (_, index) => note(index + 1, index + 1));

test("consent is on by default (O5b-2b): a missing pref or \"1\" is yes; only \"0\" is no", () => {
  assert.equal(consentOf("1"), true);
  assert.equal(consentOf(null), true, "never touched: on");
  assert.equal(consentOf(undefined), true);
  assert.equal(consentOf(""), true, "the empty string an earlier build wrote for off reads as never touched");
  assert.equal(consentOf("0"), false);
  assert.equal(consentOf("false"), true, "an unknown value is not a no — only the written \"0\" is");
  assert.equal(consentPref(true), "1");
  assert.equal(consentPref(false), "0");
  assert.equal(consentOf(consentPref(false)), false);
  assert.equal(consentOf(consentPref(true)), true);
});

test("home with the default: personal app → prefs; share window → ram whatever the switch says; not known yet → ram", () => {
  assert.equal(notesHome(consentOf(null), { kind: "none" }), "prefs");
  assert.equal(notesHome(consentOf("0"), { kind: "none" }), "ram");
  assert.equal(notesHome(consentOf("1"), { kind: "at", at: 1 }), "ram");
  assert.equal(notesHome(consentOf(null), null), "ram");
});

test("carry-over from drafts to the saved store: nothing is lost, the draft wins on the same id", () => {
  // prefs trống + nháp 2 ghi chú → prefs có 2.
  assert.deepEqual(carryOver([note(1, 10), note(2, 20)], []), [note(1, 10), note(2, 20)]);
  // prefs có 3 + nháp 0 → giữ 3.
  const stored = [note(1, 10), note(2, 20), note(3, 30)];
  assert.deepEqual(carryOver([], stored), stored);
  // cùng id ở cả hai → nháp thắng, giữ chỗ của bản đã lưu; bản chỉ có ở nháp đi cuối.
  const draft = [{ ...note(2, 20), text: "rewritten in RAM" }, note(4, 40)];
  assert.deepEqual(carryOver(draft, stored), [note(1, 10), { ...note(2, 20), text: "rewritten in RAM" }, note(3, 30), note(4, 40)]);
  // The cap holds after a carry-over: the oldest saved notes go first, drafts just written stay.
  const full = many(200);
  const carried = carryOver([note(201, 201)], full);
  assert.equal(carried.length, 200);
  assert.equal(carried.at(-1)?.id, "n201");
  assert.equal(carried.some((item) => item.id === "n1"), false);
  // Pure: the inputs are not touched.
  assert.equal(stored.length, 3);
  assert.equal(draft.length, 2);
});

test("carry-over for the two record stores: a draft key is added or wins; an object value merges one level", () => {
  type Thumb = "up" | "down";
  const storedThumbs: Record<string, Thumb> = { "hc:a": "up", "hc:b": "down" };
  const draftThumbs: Record<string, Thumb> = { "hc:c": "up", "hc:b": "up" };
  assert.deepEqual(carryOverRecord(draftThumbs, storedThumbs), { "hc:a": "up", "hc:b": "up", "hc:c": "up" });
  assert.deepEqual(carryOverRecord({}, storedThumbs), storedThumbs);
  type Reaction = { like?: { count: number; active?: boolean }; comment?: { count: number; active?: boolean } };
  const storedReactions: Record<string, Reaction> = { n1: { comment: { count: 2 } } };
  const draftReactions: Record<string, Reaction> = { n1: { like: { count: 1, active: true } }, n2: { like: { count: 1, active: true } } };
  assert.deepEqual(carryOverRecord(draftReactions, storedReactions), {
    n1: { comment: { count: 2 }, like: { count: 1, active: true } }, n2: { like: { count: 1, active: true } },
  }, "the draft's like does not erase the saved comment of the same notice");
  // A key the draft merely lacks is not a decision: the saved value stays (un-rating while in memory
  // is not carried as a tombstone — see the handoff's residual notes).
  assert.deepEqual(carryOverRecord({ "hc:c": "up" }, storedThumbs), { ...storedThumbs, "hc:c": "up" });
});

test("where notes live: consent off → RAM; on → prefs; a share window → RAM whatever the switch says", () => {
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
