// learn-02: the kept chat draft — pure store rules over a fake localStorage (the prefs store reads globalThis.localStorage at call time).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearAllDrafts, clearDraft, decodeDraft, DRAFT_KEEP, DRAFT_KEEP_MS, DRAFT_MAX_CHARS, DRAFT_PREF_PREFIX, draftPaneKeys, encodeDraft,
  pruneDrafts, readDraft, readMode, readStoredDraft, writeDraft, writeMode,
} from "../src/lib/client/composer-draft.ts";
import { prefKeys } from "../src/lib/client/prefs.ts";
import { IMPORTABLE_KEY } from "../src/lib/client/settings-data.ts";

function fakeStore(): { box: Map<string, string>; restore(): void } {
  const g = globalThis as { localStorage?: Storage };
  const saved = g.localStorage;
  const box = new Map<string, string>();
  g.localStorage = {
    get length() { return box.size; },
    clear() { box.clear(); },
    getItem: (k) => box.get(k) ?? null,
    key: (i) => [...box.keys()][i] ?? null,
    removeItem: (k) => { box.delete(k); },
    setItem: (k, v) => { box.set(k, String(v)); },
  } as Storage;
  return { box, restore() { if (saved) g.localStorage = saved; else delete g.localStorage; } };
}

const raw = (box: Map<string, string>, paneKey: string) => box.get(`herdview.pref.${DRAFT_PREF_PREFIX}${paneKey}`);

test("write → read round trip; the stored value is a stamp line plus the text under the pane's own key; clearDraft removes it", () => {
  const { box, restore } = fakeStore();
  try {
    assert.equal(readDraft("tui:w1:p1"), "", "nothing kept reads as empty");
    writeDraft("tui:w1:p1", "half typed", "agent", 1_000);
    assert.equal(readDraft("tui:w1:p1"), "half typed");
    assert.deepEqual(readStoredDraft("tui:w1:p1"), { at: 1_000, text: "half typed" });
    assert.deepEqual([...box.keys()].sort(), ["herdview.pref.s7.composer.draft.tui:w1:p1", "herdview.pref.s7.composer.mode.tui:w1:p1"], "one key per pane, plus the mode");
    assert.equal(raw(box, "tui:w1:p1"), JSON.stringify("1000\nhalf typed"), "the pref store's one JSON layer, nothing more");
    assert.equal(readMode("tui:w1:p1"), "agent");
    assert.deepEqual(draftPaneKeys(), ["tui:w1:p1"]);
    clearDraft("tui:w1:p1");
    assert.equal(readDraft("tui:w1:p1"), "");
    assert.equal(raw(box, "tui:w1:p1"), undefined);
    assert.equal(readMode("tui:w1:p1"), "agent", "clearing the draft keeps the mode");
    // an empty text is a clear, not an empty record
    writeDraft("tui:w1:p2", "x", undefined, 1_000);
    writeDraft("tui:w1:p2", "", undefined, 2_000);
    assert.equal(raw(box, "tui:w1:p2"), undefined);
  } finally { restore(); }
});

test("a 5 000-char draft is stored clipped at 4 000, in both the writer and the decoder", () => {
  const { restore } = fakeStore();
  try {
    const long = "a".repeat(5_000);
    writeDraft("hc:dev:7", long, undefined, 5);
    assert.equal(readDraft("hc:dev:7").length, DRAFT_MAX_CHARS);
    assert.equal(decodeDraft(encodeDraft(long, 5))?.text.length, 4_000);
    assert.equal(DRAFT_MAX_CHARS, 4_000);
  } finally { restore(); }
});

test("201 drafts → the oldest is pruned on the next write; a draft older than 30 days goes first", () => {
  const { restore } = fakeStore();
  try {
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < DRAFT_KEEP + 1; i++) writeDraft(`tui:w:p${i}`, `draft ${i}`, undefined, t0 + i);
    assert.equal(draftPaneKeys().length, DRAFT_KEEP, `only the newest ${DRAFT_KEEP} remain`);
    assert.equal(readDraft("tui:w:p0"), "", "the oldest (p0) was pruned");
    assert.equal(readDraft(`tui:w:p${DRAFT_KEEP}`), `draft ${DRAFT_KEEP}`, "the newest stayed");
    // the 31-day-old draft is dropped, the 29-day-old one is kept, even when the set is not full
    clearAllDrafts();
    writeDraft("tui:a:p1", "recent", undefined, t0);
    writeDraft("tui:a:p2", "old", undefined, t0 - 31 * 24 * 3600 * 1000);
    writeDraft("tui:a:p3", "edge", undefined, t0 - 29 * 24 * 3600 * 1000);
    const removed = pruneDrafts(t0);
    assert.deepEqual(removed, ["tui:a:p2"]);
    assert.equal(readDraft("tui:a:p3"), "edge");
    assert.equal(DRAFT_KEEP_MS, 30 * 24 * 60 * 60 * 1000);
    // a key whose value does not decode counts as the oldest and goes first
    writeDraft("tui:b:p1", "broken", undefined, t0);
    globalThis.localStorage!.setItem(`herdview.pref.${DRAFT_PREF_PREFIX}tui:b:p1`, "{not json");
    assert.equal(readDraft("tui:b:p1"), "", "a corrupt value reads as empty, never throws");
    assert.deepEqual(pruneDrafts(t0), ["tui:b:p1"]);
  } finally { restore(); }
});

test("decodeDraft: a value whose first line is not a finite stamp reads as null; the text keeps its own newlines", () => {
  assert.equal(decodeDraft(""), null);
  assert.equal(decodeDraft("[]"), null);
  assert.equal(decodeDraft('{"at":"1","text":"x"}'), null);
  assert.equal(decodeDraft("soon\nx"), null);
  assert.equal(decodeDraft(42), null);
  assert.deepEqual(decodeDraft("1\nx"), { at: 1, text: "x" });
  assert.deepEqual(decodeDraft("5\nline one\nline two"), { at: 5, text: "line one\nline two" });
  assert.deepEqual(decodeDraft("5"), { at: 5, text: "" });
});

test("the mode key round-trips and validates; a pane keeps its mode when the draft is cleared", () => {
  const { restore } = fakeStore();
  try {
    assert.equal(readMode("tui:w1:p1"), null, "no mode kept");
    writeMode("tui:w1:p1", "key");
    assert.equal(readMode("tui:w1:p1"), "key");
    globalThis.localStorage!.setItem("herdview.pref.s7.composer.mode.tui:w1:p1", JSON.stringify("voice"));
    assert.equal(readMode("tui:w1:p1"), null, "an unknown mode reads as none");
  } finally { restore(); }
});

test("privacy: a draft key never matches the data export's IMPORTABLE_KEY; clearAllDrafts removes every draft and only drafts", () => {
  const { restore } = fakeStore();
  try {
    for (const paneKey of ["tui:w1:p1", "hc:dev:3", "tui:space:tab:pane"]) {
      writeDraft(paneKey, "secret-ish text", "shell", 1);
      assert.ok(!IMPORTABLE_KEY.test(`${DRAFT_PREF_PREFIX}${paneKey}`), `${paneKey} is never exported`);
    }
    globalThis.localStorage!.setItem("herdview.pref.s9.terminal.touchKeys", "true");
    assert.equal(clearAllDrafts(), 3);
    assert.deepEqual(prefKeys().filter((key) => key.startsWith(DRAFT_PREF_PREFIX)), []);
    assert.ok(prefKeys().includes("s9.terminal.touchKeys"), "other prefs are untouched");
    assert.equal(prefKeys().filter((key) => key.startsWith("s7.composer.mode.")).length, 3, "modes stay");
  } finally { restore(); }
});
