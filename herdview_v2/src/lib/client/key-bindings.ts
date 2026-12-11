/*
 * B16/B17: Herdr's prefix keys and the browser's own shortcuts, as web actions. Herdr's prefix
 * (`Ctrl+B` unless its config says otherwise) followed by one of its keys selects the next or the
 * previous pane — the same actions the toolbar has, run from the keyboard, and only while a
 * terminal pane has the focus so typing in a field is never hijacked. Chords the browser or the OS
 * owns (Ctrl+W/N/T/L, ⌘W…) are refused when a binding is recorded, because the page cannot take
 * them back. Map, recorder and prefix stepping are pure functions so they can be tested without a
 * DOM; the stored table is a per-device preference (`s3.bindings`).
 */

import { getPref, setPref } from "./prefs.ts";

export type BindAction = "pane.next" | "pane.previous" | "input.settings";

export const BIND_ACTIONS: readonly { id: BindAction; label: string }[] = [
  { id: "pane.next", label: "Next pane" },
  { id: "pane.previous", label: "Previous pane" },
  { id: "input.settings", label: "Open input settings" },
];

export type Binding = { action: BindAction; chord: string };

/** Herdr's default prefix, then its own keys for the two pane moves (one press each, not `prefix`). */
export const DEFAULT_PREFIX = "ctrl b";
export const DEFAULT_BINDINGS: readonly Binding[] = [
  { action: "pane.next", chord: "ctrl b n" },
  { action: "pane.previous", chord: "ctrl b p" },
];

export const BINDINGS_PREF = "s3.bindings";

/** A chord: modifiers, an optional prefix key (a two-press chord), and the key itself. */
export type Chord = { ctrl: boolean; alt: boolean; shift: boolean; meta: boolean; prefix?: string; key: string };

const MODIFIERS = ["ctrl", "alt", "shift", "meta"] as const;
const MODIFIER_KEYS = new Set(["Control", "Alt", "Shift", "Meta"]);
/** Key names a chord may end on; anything else is a typo, not a binding. */
const NAMED_KEYS = new Set([
  "up", "down", "left", "right", "home", "end", "pageup", "pagedown",
  "enter", "tab", "esc", "space", "backspace", "delete", "insert",
  ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`),
]);

const validKey = (key: string): boolean => NAMED_KEYS.has(key) || ([...key].length === 1 && key !== "+");

/** `ctrl+w`, `ctrl + w` and `ctrl w` all read the same; the canonical form is space-separated. */
export function parseChord(text: string): Chord | null {
  const parts = text.trim().toLowerCase().split(/[\s+]+/).filter(Boolean);
  if (parts.length < 1) return null;
  const key = parts.at(-1)!;
  const rest = parts.slice(0, -1);
  const modifiers = rest.filter((token) => (MODIFIERS as readonly string[]).includes(token));
  const prefixKeys = rest.filter((token) => !(MODIFIERS as readonly string[]).includes(token));
  if (prefixKeys.length > 1) return null;
  if (!validKey(key) || prefixKeys.some((token) => !validKey(token))) return null;
  const has = (name: string): boolean => modifiers.includes(name);
  return { ctrl: has("ctrl"), alt: has("alt"), shift: has("shift"), meta: has("meta"), ...(prefixKeys.length ? { prefix: prefixKeys[0]! } : {}), key };
}

/** One chord as the canonical string the stored table keeps. */
export function chordText(chord: Chord): string {
  return [chord.ctrl && "ctrl", chord.alt && "alt", chord.shift && "shift", chord.meta && "meta", chord.prefix, chord.key].filter(Boolean).join(" ");
}

/** The chord a keydown stands for, or null for a bare modifier press (the recorder keeps waiting). */
export function chordFromEvent(event: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean; key: string }): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  const named = event.key.toLowerCase();
  const key = event.key === " " ? "space" : named === "escape" ? "esc" : named;
  if (!validKey(key)) return null;
  return [event.ctrlKey && "ctrl", event.altKey && "alt", event.shiftKey && "shift", event.metaKey && "meta", key].filter(Boolean).join(" ");
}

/**
 * Chords the page cannot intercept: the browser's own (closing a tab, a new tab, the address bar)
 * and the OS's. A binding on one of these would look recorded and never fire.
 */
const RESERVED: Readonly<Record<string, string>> = {
  "ctrl w": "closes the browser tab",
  "ctrl n": "opens a browser window",
  "ctrl t": "opens a browser tab",
  "ctrl l": "focuses the address bar",
  "ctrl d": "bookmarks the page",
  "ctrl shift t": "reopens a closed tab",
  "ctrl shift w": "closes the browser window",
  "meta w": "closes the tab (macOS)",
  "meta n": "opens a window (macOS)",
  "meta t": "opens a tab (macOS)",
  "meta l": "focuses the address bar (macOS)",
  "meta q": "quits the browser (macOS)",
  "alt f4": "closes the window",
  "ctrl alt delete": "the operating system owns it",
  "meta space": "the OS opens Spotlight",
};

/** Why a chord cannot be recorded here, or null when the page can have it. */
export function reservedReason(chord: string): string | null {
  const parsed = parseChord(chord);
  if (!parsed) return "Not a chord";
  // A chord with no modifier would swallow plain typing in the terminal.
  if (!parsed.ctrl && !parsed.alt && !parsed.meta) return "Needs Ctrl, Alt or ⌘";
  // A two-press chord: the second press is typed after the prefix, so only the first (the prefix)
  // can collide with a browser shortcut. A one-press chord is checked as it is.
  const checked = parsed.prefix
    ? [parsed.ctrl && "ctrl", parsed.alt && "alt", parsed.shift && "shift", parsed.meta && "meta", parsed.prefix].filter(Boolean).join(" ")
    : [parsed.ctrl && "ctrl", parsed.alt && "alt", parsed.shift && "shift", parsed.meta && "meta", parsed.key].filter(Boolean).join(" ");
  const owner = RESERVED[checked] ?? RESERVED[checked.replace(/^shift /, "")];
  return owner ? `The browser or the OS owns it: ${owner}` : null;
}

/** The stored table, or the defaults; unknown actions and unparsable chords are dropped. */
export function readBindings(value: readonly string[] | null): Binding[] {
  if (!value) return [...DEFAULT_BINDINGS];
  const out: Binding[] = [];
  for (const entry of value) {
    const at = entry.indexOf("=");
    if (at < 1) continue;
    const action = entry.slice(0, at);
    const parsed = parseChord(entry.slice(at + 1));
    if (!parsed || !BIND_ACTIONS.some((item) => item.id === action)) continue;
    out.push({ action: action as BindAction, chord: chordText(parsed) });
  }
  return out;
}

export function serializeBindings(bindings: readonly Binding[]): string[] {
  return bindings.map(({ action, chord }) => `${action}=${chord}`);
}

/** Bind one chord to one action, replacing what that action or chord had. */
export function setBinding(bindings: readonly Binding[], action: BindAction, chord: string): Binding[] {
  const parsed = parseChord(chord);
  if (!parsed) return [...bindings];
  const text = chordText(parsed);
  return [...bindings.filter((item) => item.action !== action && item.chord !== text), { action, chord: text }];
}

export function clearBinding(bindings: readonly Binding[], action: BindAction): Binding[] {
  return bindings.filter((item) => item.action !== action);
}

export function loadBindings(): Binding[] {
  return readBindings(getPref<string[]>(BINDINGS_PREF, serializeBindings(DEFAULT_BINDINGS)));
}

export function saveBindings(bindings: readonly Binding[]): void {
  setPref(BINDINGS_PREF, serializeBindings(bindings));
}

/** The action a single-press chord fires, or null. Two-press chords never fire from one press. */
export function actionFor(event: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean; key: string }, bindings: readonly Binding[]): BindAction | null {
  const chord = chordFromEvent(event);
  if (!chord) return null;
  return bindings.find((item) => item.chord === chord)?.action ?? null;
}

export type PrefixState = { armed: boolean };

/**
 * Herdr's prefix is two presses: the first arms (`Ctrl+B`), the second picks the action. Returns the
 * action to run, whether the prefix is now armed, and whether the press was consumed — a press the
 * prefix owns never also reaches the terminal as typing.
 */
export function stepPrefix(
  state: PrefixState,
  event: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean; key: string },
  bindings: readonly Binding[],
  prefix: string = DEFAULT_PREFIX,
): { action: BindAction | null; armed: boolean; consumed: boolean } {
  const chord = chordFromEvent(event);
  if (!chord) return { action: null, armed: state.armed, consumed: false };
  if (!state.armed) {
    return chord === prefix ? { action: null, armed: true, consumed: true } : { action: null, armed: false, consumed: false };
  }
  const full = `${prefix} ${chord}`;
  return { action: bindings.find((item) => item.chord === full)?.action ?? null, armed: false, consumed: true };
}

/** True when a terminal pane, not a form field or a dialog, has the focus: the listener's own gate. */
export function terminalHasFocus(active: Element | null): boolean {
  if (!active) return false;
  if (active.closest("input, textarea:not(.xterm-helper-textarea), select, [contenteditable=true], dialog[open]")) return false;
  return Boolean(active.closest(".xterm, .hv-tui-terminal, .hv-terminal-composer"));
}
