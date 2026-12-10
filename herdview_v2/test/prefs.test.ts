import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { clearPref, getPref, prefKeys, setPref, subscribePrefs } from "../src/lib/client/prefs.ts";

/** A localStorage stand-in with the same throwing semantics for bad JSON. */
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

function withStorage(t: TestContext): void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
}

test("preferences are typed by their fallback: a stored value of another type is ignored", (t) => {
  withStorage(t);
  assert.equal(getPref("s2.fontSize", 13), 13, "absent");
  setPref("s2.fontSize", 11.5);
  assert.equal(getPref("s2.fontSize", 13), 11.5);
  setPref("s2.fontSize", "big" as unknown as number);
  assert.equal(getPref("s2.fontSize", 13), 13, "a string is not the number the caller expects");
  setPref("s3.keybar", ["Esc", "Tab"]);
  assert.deepEqual(getPref("s3.keybar", []), ["Esc", "Tab"]);
  setPref("s3.keybar", "Esc" as unknown as string[]);
  assert.deepEqual(getPref("s3.keybar", ["Enter"]), ["Enter"], "a non-array falls back");
  setPref("s2.fold", true);
  assert.equal(getPref("s2.fold", false), true);
  clearPref("s2.fold");
  assert.equal(getPref("s2.fold", false), false);
  assert.deepEqual(prefKeys(), ["s2.fontSize", "s3.keybar"]);
});

test("without localStorage every read is the fallback and writes are harmless", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: undefined, configurable: true });
  try {
    setPref("s8.theme", "dark");
    assert.equal(getPref("s8.theme", "system"), "system");
    assert.deepEqual(prefKeys(), []);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test("subscribers hear changes once per write and stop after unsubscribing", (t) => {
  withStorage(t);
  let heard = 0;
  const stop = subscribePrefs(() => { heard++; });
  setPref("s8.theme", "dark");
  clearPref("s8.theme");
  assert.equal(heard, 2);
  stop();
  setPref("s8.theme", "light");
  assert.equal(heard, 2);
});
