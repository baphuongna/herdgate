/*
 * Slice S7a, F19: quick replies and the draft insertion they share with F34. A chip inserts; it never
 * sends, so nothing in this module can reach a backend — the assertions are pure strings plus the
 * per-device store, using a fake localStorage like prefs.test.ts.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import {
  DEFAULT_QUICK_REPLIES,
  QUICK_REPLY_LIMIT,
  QUICK_REPLY_MAX,
  caretAfterInsert,
  cleanQuickReplies,
  insertIntoDraft,
  readDictationLang,
  readQuickReplies,
  writeDictationLang,
  writeQuickReplies,
} from "../src/lib/client/s7-prefs.ts";
import { scrollMark, compareScroll, peekReadParams } from "../src/lib/client/s7-prefs.ts";

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  } as Storage;
}

function withStorage(t: TestContext): Storage {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = fakeStorage();
  Object.defineProperty(globalThis, "localStorage", { value: store, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
  return store;
}

test("the device's quick replies start at the default set and live under the s7 namespace", (t) => {
  const store = withStorage(t);
  assert.deepEqual(readQuickReplies(), [...DEFAULT_QUICK_REPLIES]);
  writeQuickReplies(["  yes ", "YES", "no", ""]);
  // Duplicates are dropped case-insensitively and the first spelling wins.
  assert.deepEqual(readQuickReplies(), ["yes", "no"]);
  assert.equal(store.getItem("herdview.pref.s7.quickReplies"), JSON.stringify(["yes", "no"]), "stored in the shared store under s7.*");
  writeQuickReplies([]);
  assert.deepEqual(readQuickReplies(), [], "an empty list is a real choice, not a fall back to the defaults");
});

test("a reply is trimmed, collapsed, capped and counted", () => {
  assert.deepEqual(cleanQuickReplies(["  look   at\nthe diff  "]), ["look at the diff"]);
  assert.equal(cleanQuickReplies(["x".repeat(QUICK_REPLY_MAX + 50)])[0]?.length, QUICK_REPLY_MAX);
  const many = Array.from({ length: QUICK_REPLY_LIMIT + 5 }, (_, i) => `reply ${i}`);
  assert.equal(cleanQuickReplies(many).length, QUICK_REPLY_LIMIT);
  assert.deepEqual(cleanQuickReplies([1, null, {}, "ok"] as unknown[]), ["ok"], "only strings survive");
});

test("a chip inserts at the caret with one separating space, and never replaces the draft", () => {
  assert.equal(insertIntoDraft("", "yes"), "yes");
  assert.equal(insertIntoDraft("please ", "yes"), "please yes", "existing trailing space is kept as the separator");
  assert.equal(insertIntoDraft("please", "yes"), "please yes", "a separator is added where the words would run together");
  assert.equal(insertIntoDraft("a\n", "yes"), "a\nyes");
  // With a selection the insertion replaces exactly the selection and keeps the text around it.
  assert.equal(insertIntoDraft("ask nothing here", "yes", { start: 4, end: 11 }), "ask yes here");
  assert.equal(insertIntoDraft("ask nothing", "yes", { start: 3, end: 3 }), "ask yes nothing", "the caret position gets the same separators");
  assert.equal(insertIntoDraft("ask,", "yes", { start: 4, end: 4 }), "ask, yes", "punctuation still takes a separator");
  // Out-of-range selections clamp instead of throwing.
  assert.equal(insertIntoDraft("abc", "d", { start: 99, end: 120 }), "abc d");
  assert.equal(insertIntoDraft("abc", "   "), "abc", "an empty reply changes nothing");
});

test("the caret lands right after the inserted text", () => {
  assert.equal(caretAfterInsert("please", "yes"), "please yes".length);
  assert.equal(caretAfterInsert("please ", "yes"), "please yes".length);
  assert.equal(caretAfterInsert("ask nothing here", "yes", { start: 4, end: 11 }), 7);
  assert.equal(caretAfterInsert("", "  "), 0);
});

test("the dictation language is kept as a plain tag or cleared", (t) => {
  withStorage(t);
  assert.equal(readDictationLang(), "");
  writeDictationLang("vi-VN");
  assert.equal(readDictationLang(), "vi-VN");
  writeDictationLang("not a tag");
  assert.equal(readDictationLang(), "", "an unrecognized tag is dropped rather than sent to the engine");
});

// ---- A03: the peek's scroll bookkeeping ----

test("the peek compares the pane's own offset when Herdr reports one, and says 'local' when it does not", () => {
  assert.deepEqual(scrollMark({ herdrOffset: 12, localOffset: 400 }), { origin: "herdr", offset: 12 });
  assert.deepEqual(scrollMark({ localOffset: 400 }), { origin: "local", offset: 400 });
  assert.deepEqual(scrollMark(null), { origin: "none", offset: null });
  assert.deepEqual(scrollMark({ herdrOffset: Number.NaN, localOffset: 3 }), { origin: "local", offset: 3 });

  assert.deepEqual(compareScroll({ origin: "herdr", offset: 12 }, { origin: "herdr", offset: 12 }), {
    preserved: true,
    text: "Reading position kept: Herdr scroll offset 12.",
  });
  const local = compareScroll({ origin: "local", offset: 40 }, { origin: "local", offset: 40 });
  assert.equal(local.preserved, true);
  assert.match(local.text, /local, not Herdr's/);
  assert.deepEqual(compareScroll({ origin: "none", offset: null }, { origin: "none", offset: null }).preserved, null);
  assert.equal(compareScroll({ origin: "herdr", offset: 5 }, { origin: "herdr", offset: 9 }).preserved, false);
});

test("a peek reads without an attach: pane.read on the TUI, terminal.read on herdr-core", () => {
  assert.deepEqual(peekReadParams("tui", "wR:p1"), {
    method: "pane.read",
    params: { pane_id: "wR:p1", source: "visible", format: "ansi" },
  });
  assert.deepEqual(peekReadParams("hc", "term_1", 120), {
    method: "terminal.read",
    params: { terminal: "term_1", lines: 120 },
  });
});
