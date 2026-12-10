/*
 * Kit recipe 25 — Focus (2026-12-10 TavrixUI rebuild, W-settings): `focusAfterRemove` and `focusRowAt`,
 * the two helpers the settings' touch key row uses when a row comes or goes. Learned from
 * `screens/settings-security/focus.ts` of TavrixUI `main 7a8b511`, but checked against Herdview's own
 * lists: settings rows are `<li>` in an `<ol>`, so the position is a child index and the control is a
 * `button` inside the row.
 *
 * No DOM here: a 40-line fake element tree supplies exactly what the helpers touch (closest, children,
 * querySelector, focus, tabIndex, isConnected), so the arithmetic is checked without a browser. The
 * measured behaviour itself is asserted in `test/ui/keybindings-firefox.mjs` on a real page.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { focusAfterRemove, focusRowAt } from "../src/components/kit/Focus.ts";

/** The helpers take real elements; the fake supplies exactly the surface they read. */
const asEl = (node: Fake): HTMLElement => node as unknown as HTMLElement;

type Fake = {
  tag: string;
  /** What `closest()` may find it by: its own tag, or one of these */
  matches: string[];
  children: Fake[];
  parent: Fake | null;
  parentElement: Fake | null;
  focused: boolean;
  tabIndex: number;
  isConnected: boolean;
  closest<T>(selector: string): T | null;
  querySelector<T>(selector: string): T | null;
  focus(): void;
};

function el(tag: string, matches: string[] = [], children: Fake[] = []): Fake {
  const node: Fake = {
    tag,
    matches: [tag, ...matches],
    children,
    parent: null,
    parentElement: null,
    focused: false,
    tabIndex: -1,
    isConnected: true,
    closest<T>(selector: string) {
      let cursor: Fake | null = node;
      while (cursor) {
        if (selector.split(",").some((part) => cursor!.matches.includes(part.trim()))) return cursor as unknown as T;
        cursor = cursor.parent;
      }
      return null;
    },
    querySelector<T>(selector: string) {
      for (const child of node.children) {
        if (child.matches.includes(selector)) return child as unknown as T;
        const deep = child.querySelector<T>(selector);
        if (deep) return deep;
      }
      return null;
    },
    focus() { node.focused = true; },
  };
  for (const child of children) {
    child.parent = node;
    child.parentElement = node;
  }
  return node;
}

/** `<ol>` of `<li>` rows, each one `<button>` (the control) — the shape Settings' key row has. */
function list(count: number) {
  const buttons: Fake[] = [];
  const rows = Array.from({ length: count }, () => {
    const button = el("button");
    buttons.push(button);
    return el("li", [], [button]);
  });
  const ol = el("ol", [], rows);
  const section = el("div", [], [ol]);
  return { ol, section, rows, buttons };
}

/**
 * The helper reads the page *now* and works on it one task later. `run` is the call; `then` is what
 * React does to the page before that task runs (take the row away, swap the list out).
 */
const afterReact = <T>(run: () => T, then?: () => void): T => {
  const previous = globalThis.window;
  const scheduled: Array<() => void> = [];
  Object.defineProperty(globalThis, "window", {
    value: { setTimeout: (fn: () => void) => { scheduled.push(fn); return 0; } },
    configurable: true,
    writable: true,
  });
  try {
    const result = run();
    then?.();
    for (const fn of scheduled) fn();
    return result;
  } finally {
    if (previous === undefined) delete (globalThis as { window?: unknown }).window;
    else Object.defineProperty(globalThis, "window", { value: previous, configurable: true, writable: true });
  }
};

test("a removed row hands the keyboard to the same control in the row that took its place", () => {
  const { ol, rows, buttons } = list(4);
  afterReact(() => focusAfterRemove(asEl(buttons[1])), () => { rows.splice(1, 1); });
  // Row 1 (buttons[1]) is gone, so the row that moved up into index 1 is the old row 2, whose control is buttons[2].
  assert.deepEqual(buttons.map((button) => button.focused), [false, false, true, false], "the control now at index 1 takes the focus");
  assert.equal(ol.tabIndex, -1, "the list is not made a tab stop while rows remain");
  assert.equal(rows.length, 3, "the row that was removed is gone from the list");
});

test("the last row removed hands it to the new last row, not to nothing", () => {
  const { rows, buttons } = list(3);
  // The helper reads index 2 while the row is still there; React then takes it away, and 2 is past the end.
  afterReact(() => focusAfterRemove(asEl(buttons[2])), () => { rows.pop(); });
  assert.deepEqual(buttons.slice(0, 2).map((button) => button.focused), [false, true], "the clamped index is the new last row");
});

test("with no row left the list itself takes the focus, once, and is a tab stop for that", () => {
  const { ol, rows } = list(1);
  const only = rows[0]!;
  afterReact(() => focusAfterRemove(asEl(only.children[0]!)), () => { rows.length = 0; });
  assert.equal(ol.focused, true, "the empty list takes the focus");
  assert.equal(ol.tabIndex, -1, "a programmatic stop, never a Tab stop");
});

test("a list that went away entirely gives the focus to the control of whatever replaced it", () => {
  const { ol, buttons } = list(2);
  const replacementButton = el("button");
  const replacement = el("div", [], [replacementButton]);
  const section = el("div", [], [ol]);
  afterReact(() => focusAfterRemove(asEl(buttons[0]!)), () => {
    // The section swapped its list for something else while the task was pending.
    ol.isConnected = false;
    const position = section.children.indexOf(ol);
    section.children[position] = replacement;
    replacement.parent = section;
  });
  assert.equal(replacementButton.focused, true, "the first button where the list was gets the focus");
});

test("a control that is not in a row is left alone: no focus is stolen", () => {
  const loose = el("button");
  const wrapper = el("div", [], [loose]);
  afterReact(() => focusAfterRemove(asEl(loose)));
  assert.equal(loose.focused, false);
  assert.equal(wrapper.focused, false);
});

test("focusRowAt takes the named row's control, clamps a large index and ignores a detached list", () => {
  const { ol, buttons } = list(3);
  focusRowAt(asEl(ol), 0);
  assert.deepEqual(buttons.map((button) => button.focused), [true, false, false]);
  focusRowAt(asEl(ol), 99);
  assert.equal(buttons[2]!.focused, true, "an index past the end is the last row");
  focusRowAt(asEl(ol), -5);
  assert.equal(buttons[0]!.focused, true, "a negative index is the first row");
  ol.isConnected = false;
  buttons.forEach((button) => { button.focused = false; });
  focusRowAt(asEl(ol), 1);
  assert.deepEqual(buttons.map((button) => button.focused), [false, false, false], "a list that left the page is not focused");
  focusRowAt(null, 0);
});
