import assert from "node:assert/strict";
import { test } from "node:test";
import { createFinder, watchTerminalTheme, type SearchDriver } from "../src/lib/client/find.ts";
import { findLabel, isFindShortcut } from "../src/lib/client/find-keys.ts";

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

test("find highlight decorations read --aui-term-find* CSS tokens in both themes and refresh on theme switch", () => {
  const seen: Array<{ decorations?: Record<string, string | undefined>; cleared?: boolean }> = [];
  const driver: SearchDriver = {
    findNext: (_term, opts) => { seen.push({ decorations: opts.decorations as Record<string, string | undefined> | undefined }); return true; },
    findPrevious: (_term, opts) => { seen.push({ decorations: opts.decorations as Record<string, string | undefined> | undefined }); return true; },
    clearDecorations: () => { seen.push({ cleared: true }); },
    onDidChangeResults: () => ({ dispose() {} }),
  };
  const themes: Record<"dark" | "light", Record<string, string>> = {
    dark: {
      "--aui-term-find": "#1e3a5f",
      "--aui-term-find-border": "#4fb0fe",
      "--aui-term-find-active": "#9a5a18",
      "--aui-term-find-active-border": "#ffb35c",
    },
    light: {
      "--aui-term-find": "#cde4ff",
      "--aui-term-find-border": "#005db5",
      "--aui-term-find-active": "#ffd394",
      "--aui-term-find-active-border": "#944a00",
    },
  };
  let mode: "dark" | "light" = "dark";
  const prevDoc = globalThis.document;
  const prevStyle = globalThis.getComputedStyle;
  Object.defineProperty(globalThis, "document", { value: { documentElement: {} }, configurable: true });
  Object.defineProperty(globalThis, "getComputedStyle", {
    value: () => ({ getPropertyValue: (name: string) => themes[mode][name] ?? "" }),
    configurable: true,
  });
  try {
    const finder = createFinder(driver, { clearSelection() {} });
    finder.next("needle");
    assert.deepEqual(seen[0]?.decorations, {
      matchBackground: "#1e3a5f",
      matchBorder: "#4fb0fe",
      matchOverviewRuler: "#4fb0fe",
      activeMatchBackground: "#9a5a18",
      activeMatchBorder: "#ffb35c",
      activeMatchColorOverviewRuler: "#ffb35c",
    });

    mode = "light";
    finder.next("needle");
    assert.equal(seen[1]?.cleared, true, "switching theme clears cached addon decorations for the same term");
    assert.deepEqual(seen[2]?.decorations, {
      matchBackground: "#cde4ff",
      matchBorder: "#005db5",
      matchOverviewRuler: "#005db5",
      activeMatchBackground: "#ffd394",
      activeMatchBorder: "#944a00",
      activeMatchColorOverviewRuler: "#944a00",
    });

    // Live theme switch with an active query refreshes decorations in place via refreshTheme().
    mode = "dark";
    finder.refreshTheme();
    assert.equal(seen[3]?.cleared, true, "refreshTheme clears stale decorations when theme tokens change");
    assert.deepEqual(seen[4]?.decorations, {
      matchBackground: "#1e3a5f",
      matchBorder: "#4fb0fe",
      matchOverviewRuler: "#4fb0fe",
      activeMatchBackground: "#9a5a18",
      activeMatchBorder: "#ffb35c",
      activeMatchColorOverviewRuler: "#ffb35c",
    });
    // Calling refreshTheme again with unchanged tokens is a no-op.
    const countBefore = seen.length;
    finder.refreshTheme();
    assert.equal(seen.length, countBefore);
  } finally {
    if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else Object.defineProperty(globalThis, "document", { value: prevDoc, configurable: true });
    if (prevStyle === undefined) delete (globalThis as Record<string, unknown>).getComputedStyle;
    else Object.defineProperty(globalThis, "getComputedStyle", { value: prevStyle, configurable: true });
  }
});

test("watchTerminalTheme reacts to OS prefers-color-scheme flips (System theme) and data-theme/style changes, and cleans up", async () => {
  const mediaListeners: Array<() => void> = [];
  let matchesDark = true;
  const media = {
    get matches() { return matchesDark; },
    addEventListener(_type: string, listener: () => void) { mediaListeners.push(listener); },
    removeEventListener(_type: string, listener: () => void) {
      const idx = mediaListeners.indexOf(listener);
      if (idx >= 0) mediaListeners.splice(idx, 1);
    },
  };
  const observerCallbacks: Array<() => void> = [];
  let observedAttrs: string[] = [];
  let disconnected = 0;
  const prevMO = globalThis.MutationObserver;
  class FakeMutationObserver {
    #cb: () => void;
    constructor(cb: () => void) { this.#cb = cb; observerCallbacks.push(cb); }
    observe(_target: unknown, opts?: { attributeFilter?: string[] }) { observedAttrs = opts?.attributeFilter ?? []; }
    disconnect() { disconnected++; }
  }
  Object.defineProperty(globalThis, "MutationObserver", { value: FakeMutationObserver, configurable: true });
  try {
    const root = { dataset: { theme: "dark" } };
    const doc = {
      documentElement: root,
      defaultView: { matchMedia: () => media },
    };
    const appliedThemes: string[] = [];
    const stop = watchTerminalTheme({ ownerDocument: doc as unknown as Document }, () => {
      appliedThemes.push(root.dataset.theme);
    });
    assert.deepEqual(observedAttrs, ["data-theme", "class", "style"]);

    // Simulate watchChrome registering its media listener AFTER watchTerminalTheme:
    // on OS switch dark -> light, watchTerminalTheme runs first (sees old theme), then watchChrome
    // sets data-theme="light", and the queued microtask re-reads the resolved light palette.
    mediaListeners.push(() => { root.dataset.theme = matchesDark ? "dark" : "light"; });
    matchesDark = false;
    for (const listener of [...mediaListeners]) listener();
    await Promise.resolve();
    assert.equal(appliedThemes.at(-1), "light", "microtask re-read picks up resolved light theme even if watchChrome ran after us");

    // Flip back light -> dark.
    matchesDark = true;
    for (const listener of [...mediaListeners]) listener();
    await Promise.resolve();
    assert.equal(appliedThemes.at(-1), "dark");

    // Explicit data-theme mutation triggers via MutationObserver.
    root.dataset.theme = "light";
    observerCallbacks[0]?.();
    assert.equal(appliedThemes.at(-1), "light");

    // Cleanup unsubscribes both observer and matchMedia listener.
    stop();
    assert.equal(disconnected, 1);
    assert.equal(mediaListeners.length, 1, "only watchChrome's simulated listener remains");
  } finally {
    if (prevMO === undefined) delete (globalThis as Record<string, unknown>).MutationObserver;
    else Object.defineProperty(globalThis, "MutationObserver", { value: prevMO, configurable: true });
  }
});
