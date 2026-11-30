import assert from "node:assert/strict";
import { test } from "node:test";
import { createFinder, type SearchDriver } from "../src/lib/client/find.ts";
import { findLabel, isFindShortcut, isScrolledUp } from "../src/lib/client/find-keys.ts";

test("only Mod+F without Alt is the find shortcut, on either modifier and either case", () => {
  const key = (init: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; key: string }>) => isFindShortcut({ metaKey: false, ctrlKey: false, altKey: false, key: "f", ...init });
  assert.equal(key({}), false, "plain f belongs to the terminal");
  assert.equal(key({ ctrlKey: true }), true);
  assert.equal(key({ metaKey: true }), true);
  assert.equal(key({ metaKey: true, key: "F" }), true);
  assert.equal(key({ ctrlKey: true, altKey: true }), false, "Alt chords stay with the app");
  assert.equal(key({ ctrlKey: true, key: "g" }), false);
  assert.equal(key({ ctrlKey: true, key: "Dead" }), false);
});

test("the result label counts from one and says so when nothing matches or no match is active", () => {
  assert.equal(findLabel(0, 3), "1/3");
  assert.equal(findLabel(2, 3), "3/3");
  assert.equal(findLabel(-1, 0), "No matches");
  assert.equal(findLabel(-1, 5000), "5000 matches", "over the highlight limit the addon reports no active index");
});

test("jump to the bottom is offered only when the container is scrolled back by more than a few pixels", () => {
  assert.equal(isScrolledUp({ scrollTop: 0, clientHeight: 300, scrollHeight: 300 }), false);
  assert.equal(isScrolledUp({ scrollTop: 10, clientHeight: 300, scrollHeight: 300 }), false, "within the tolerance");
  assert.equal(isScrolledUp({ scrollTop: 700, clientHeight: 300, scrollHeight: 1008 }), false);
  assert.equal(isScrolledUp({ scrollTop: 400, clientHeight: 300, scrollHeight: 1008 }), true);
  assert.equal(isScrolledUp({ scrollTop: 0, clientHeight: 300, scrollHeight: 2000 }), true);
});

/** A stand-in for SearchAddon: records the steps and lets a test emit what the addon would report. */
function fakeSearch() {
  const calls: string[] = [];
  let listener: ((event: { resultIndex: number; resultCount: number }) => void) | undefined;
  let found = true;
  const driver: SearchDriver = {
    findNext: (term, options) => { calls.push(`next:${term}:${options.caseSensitive}`); return found; },
    findPrevious: (term, options) => { calls.push(`previous:${term}:${options.caseSensitive}`); return found; },
    clearDecorations: () => { calls.push("clearDecorations"); },
    onDidChangeResults: (l) => { listener = l; return { dispose() { listener = undefined; } }; },
  };
  const report = (resultIndex: number, resultCount: number): void => listener?.({ resultIndex, resultCount });
  return { driver, calls, report, setFound: (value: boolean) => { found = value; } };
}

test("a case toggle for the same term clears the addon's cached decorations first; a new term does not need it", () => {
  const search = fakeSearch();
  let cleared = 0;
  const finder = createFinder(search.driver, { clearSelection: () => { cleared++; } });
  assert.equal(finder.next("needle"), true);
  assert.deepEqual(search.calls, ["next:needle:false"]);
  assert.equal(finder.hasQuery(), true);
  // The addon compares options only after storing them, so it would keep the old highlights for the same term.
  finder.next("needle", { caseSensitive: true });
  assert.deepEqual(search.calls, ["next:needle:false", "clearDecorations", "next:needle:true"]);
  finder.previous("needle", { caseSensitive: true });
  assert.deepEqual(search.calls.at(-1), "previous:needle:true", "same term, same options: no extra clear");
  finder.next("Needle", { caseSensitive: true });
  assert.equal(search.calls.at(-1), "next:Needle:true");
  assert.equal(search.calls.filter((c) => c === "clearDecorations").length, 1, "a new term is re-highlighted by the addon itself");
  assert.equal(cleared, 0, "stepping never touches the selection outside clear()");
  finder.clear();
  assert.equal(cleared, 1);
  assert.equal(finder.hasQuery(), false);
  assert.equal(search.calls.at(-1), "clearDecorations");
  // After clear() the term is new to the addon again, so a repeated query is highlighted without help.
  finder.next("needle");
  assert.equal(search.calls.at(-1), "next:needle:false");
});

test("results reach every subscriber with the addon's index and count; clear() reports an empty result and unsubscribes", () => {
  const search = fakeSearch();
  const finder = createFinder(search.driver, { clearSelection() {} });
  const seen: Array<{ index: number; count: number }> = [];
  const other: number[] = [];
  const stop = finder.onResults((r) => seen.push(r));
  const stopOther = finder.onResults((r) => other.push(r.count));
  search.report(0, 2);
  search.report(2, 2);
  assert.deepEqual(seen, [{ index: 0, count: 2 }, { index: 2, count: 2 }]);
  finder.clear();
  assert.deepEqual(seen.at(-1), { index: -1, count: 0 }, "subscribers learn that nothing is highlighted any more");
  stopOther();
  search.report(1, 1);
  assert.deepEqual(other, [2, 2, 0], "an unsubscribed listener hears nothing more");
  assert.equal(seen.length, 4);
  stop();
});

test("the reveal runs only for a step that found a match", () => {
  const search = fakeSearch();
  let revealed = 0;
  const finder = createFinder(search.driver, { clearSelection() {} }, () => { revealed++; });
  search.setFound(false);
  assert.equal(finder.next("zzz"), false);
  assert.equal(revealed, 0, "nothing to bring into view");
  search.setFound(true);
  assert.equal(finder.next("zzz"), true);
  assert.equal(revealed, 1);
});
