import assert from "node:assert/strict";
import { test } from "node:test";
import { TELEX_PREF, createTelex, telexDefault } from "../src/lib/client/telex.ts";
import { getPref, setPref } from "../src/lib/client/prefs.ts";

/** What a line shows after the engine's output has been applied key by key: backspaces erase. */
function shown(engine: ReturnType<typeof createTelex>, typed: string): { line: string; sent: string[] } {
  let line = "";
  const sent: string[] = [];
  for (const key of typed) {
    const out = engine.transform(key);
    sent.push(out);
    for (const ch of out) { if (ch === "\x7f") line = line.slice(0, -1); else line += ch; }
  }
  return { line, sent };
}

test("telex: the default follows the pointer — a coarse pointer (a phone) types Telex, a desk does not", () => {
  assert.equal(typeof telexDefault(), "boolean");
  // Node has no matchMedia: nothing to follow, so off.
  assert.equal(telexDefault(), false);
});

test("telex: a plain keyboard's letters become Vietnamese — the owner's gotty engine, key by key", () => {
  const cases: readonly [string, string][] = [
    ["dd", "đ"], ["ddi", "đi"], ["dduowng", "đuơng"], ["dduwowng", "đương"],
    ["chaof", "chào"], ["chaos", "cháo"], ["chaor", "chảo"], ["chaoj", "chạo"], ["chaox", "chão"],
    ["aan", "ân"], ["awn", "ăn"], ["een", "ên"], ["tooi", "tôi"], ["towis", "tới"], ["muwon", "mưon"],
    ["hoas", "hóa"], ["hoaf", "hòa"], ["hoans", "hoán"], ["khoong", "không"], ["nguois", "nguói"],
    // Where the tone lands: on the marked vowel of a cluster, on the middle of three, after the q/g glide.
    ["toois", "tối"], ["ngoais", "ngoái"], ["quas", "quá"], ["ngias", "ngiá"], ["tuyeesn", "tuyến"],
    // Not Vietnamese: nothing moves.
    ["hello", "hello"], ["ls", "ls"], ["git", "git"], ["chmod", "chmod"],
  ];
  // One engine per word: typing is separated by spaces, which end the syllable in progress.
  for (const [typed, line] of cases) assert.equal(shown(createTelex(() => true), typed).line, line, typed);
});

test("telex: what goes on the wire — what was typed, then backspaces and the rewritten syllable", () => {
  const fresh = (): ReturnType<typeof createTelex> => createTelex(() => true);
  assert.deepEqual(shown(fresh(), "chaof").sent, ["c", "h", "a", "o", "\x7f\x7fào"]);
  assert.deepEqual(shown(fresh(), "dd").sent, ["d", "\x7fđ"]);
  // A keyboard that commits a whole word: the same, in one go.
  assert.equal(fresh().transform("chaof"), "chao\x7f\x7fào");
  assert.equal(fresh().transform("towis"), "to\x7fơi\x7f\x7fới");
  assert.deepEqual(shown(fresh(), "towis").sent, ["t", "o", "\x7fơ", "i", "\x7f\x7fới"]);
});

test("telex: a tone letter after a vowel is the engine's to spend — the menu's switch is what keeps a shell command plain", () => {
  const engine = createTelex(() => true);
  // `status` ends in a vowel and an s: rewritten like gotty-mobile rewrites it, which is why the ⋯ menu turns Telex off.
  assert.deepEqual(shown(engine, "status").sent, ["s", "t", "a", "t", "u", "\x7fú"]);
  assert.equal(shown(createTelex(() => false), "status").line, "status");
  assert.equal(createTelex(() => false).transform("chaof"), "chaof");
});

test("telex: only one key, or a short run of lowercase letters, is the engine's", () => {
  const engine = createTelex(() => true);
  for (const text of ["Chaof", "chaof!", "chao f", "chaof\n", "abcdefghi", "chào"]) {
    assert.equal(engine.transform(text), text, JSON.stringify(text));
  }
  // Uppercase and punctuation end the syllable in progress: the next tone has nothing to land on.
  const after = shown(engine, "aXas");
  assert.deepEqual(after.sent, ["a", "X", "a", "\x7fá"]);
});

test("telex: a control character ends the syllable in progress", () => {
  const engine = createTelex(() => true);
  assert.deepEqual(shown(engine, "ao\rs").sent, ["a", "o", "\r", "s"], "after an Enter a tone letter is just a letter; without the reset it would land on `ao`");
  assert.deepEqual(shown(engine, `a${"\x7f"}as`).sent, ["a", "\x7f", "a", "\x7fá"], "a typed backspace ends it too");
});

test("telex: the switch is a stored preference read per key, so the ⋯ menu applies to the next letter", () => {
  const original = globalThis.localStorage;
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  } });
  try {
    const engine = createTelex();
    assert.equal(shown(engine, "chaof").line, "chaof", "off by default where the pointer is fine (Node)");
    setPref(TELEX_PREF, true);
    assert.equal(getPref(TELEX_PREF, false), true);
    assert.equal(shown(engine, "chaof").line, "chào", "the same engine, the next keys");
    setPref(TELEX_PREF, false);
    assert.equal(shown(engine, "chaof").line, "chaof");
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: original });
  }
});
