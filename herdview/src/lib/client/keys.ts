/*
 * What xterm.js hands over from the keyboard (`onData`), translated into what Herdr's socket API
 * takes. Herdr encodes a *named* key with the pane's own modes (application cursor keys, kitty
 * protocol…), so arrows and chords are named; printable text is sent as the raw UTF-8 bytes the
 * program would have read from a real terminal. Sequences Herdr cannot name (Home, End, PageUp,
 * PageDown, Insert, Delete) stay raw bytes. Order is kept item by item.
 */

export type InputItem =
  | { kind: "text"; text: string }
  /** A paste: Herdr brackets it when the program enabled bracketed paste. */
  | { kind: "paste"; text: string }
  | { kind: "keys"; keys: string[] };

const text = (value: string): InputItem => ({ kind: "text", text: value });
const keys = (...value: string[]): InputItem => ({ kind: "keys", keys: value });

/** xterm's modifier numbers: 2 shift, 3 alt, 4 shift+alt, 5 ctrl, 6 ctrl+shift, 7 ctrl+alt, 8 all. */
const MODIFIERS: Readonly<Record<string, string>> = {
  "2": "shift", "3": "alt", "4": "shift+alt", "5": "ctrl", "6": "ctrl+shift", "7": "ctrl+alt", "8": "ctrl+shift+alt",
};
const CURSOR_KEYS: Readonly<Record<string, string>> = { A: "up", B: "down", C: "right", D: "left" };
const FUNCTION_SS3: Readonly<Record<string, string>> = { P: "f1", Q: "f2", R: "f3", S: "f4" };
const FUNCTION_TILDE: Readonly<Record<string, string>> = { "15": "f5", "17": "f6", "18": "f7", "19": "f8", "20": "f9", "21": "f10", "23": "f11", "24": "f12" };
const CSI = /^\x1b\[(\d*)(?:;(\d+))?([A-~])$/;
const SS3 = /^\x1bO(\d*)(?:;(\d+))?([A-~])$/;

function c0(byte: number): InputItem | null {
  if (byte === 0x1b) return keys("esc");
  if (byte === 0x09) return keys("tab");
  if (byte === 0x0d) return keys("enter");
  if (byte === 0x7f) return keys("backspace");
  if (byte === 0x08) return keys("ctrl+h");
  if (byte === 0x00) return keys("ctrl+space");
  if (byte >= 0x01 && byte <= 0x1a) return keys(`ctrl+${String.fromCharCode(96 + byte)}`);
  if (byte === 0x1c) return keys("ctrl+\\");
  if (byte === 0x1d) return keys("ctrl+]");
  if (byte === 0x1e) return keys("ctrl+^");
  if (byte === 0x1f) return keys("ctrl+_");
  return null;
}

/** An escape sequence Herdr can name, or null to send it raw. */
function escapeItem(sequence: string): InputItem | null {
  const csi = CSI.exec(sequence);
  if (csi) {
    const [, , modifier = "", final] = csi;
    const prefix = MODIFIERS[modifier] ? `${MODIFIERS[modifier]}+` : "";
    if (CURSOR_KEYS[final]) return keys(`${prefix}${CURSOR_KEYS[final]}`);
    if (!modifier && FUNCTION_TILDE[csi[1]]) return keys(FUNCTION_TILDE[csi[1]]);
    if (final === "Z" && !csi[1] && !modifier) return keys("shift+tab");
    return null;
  }
  const ss3 = SS3.exec(sequence);
  if (ss3) {
    const [, , modifier = "", final] = ss3;
    if (modifier) return null;
    if (CURSOR_KEYS[final]) return keys(CURSOR_KEYS[final]);
    if (FUNCTION_SS3[final]) return keys(FUNCTION_SS3[final]);
  }
  return null;
}

function altItem(char: string): InputItem | null {
  if (char === "\r") return keys("alt+enter");
  if (char === "\t") return keys("alt+tab");
  if (char === "\x1b") return keys("alt+esc");
  if (char === "\x7f") return keys("alt+backspace");
  if (/^[a-z]$/i.test(char)) return keys(/^[A-Z]$/.test(char) ? `alt+shift+${char.toLowerCase()}` : `alt+${char}`);
  return null;
}

function longestEscape(data: string, at: number): number {
  // ESC alone; ESC + one char; CSI/SS3 with their parameters and final byte.
  const next = data[at + 1];
  if (next === undefined) return 1;
  if (next === "[") {
    // "[" + parameters, then ESC before it and the final byte after it.
    return /^[?[0-9;]*/.exec(data.slice(at + 1, at + 16))![0].length + 2;
  }
  if (next === "O") return data[at + 2] === undefined ? 2 : 3;
  return 2;
}

export function decodeTerminalInput(data: string): InputItem[] {
  const out: InputItem[] = [];
  let plain = "";
  const flush = () => {
    if (plain) out.push(text(plain));
    plain = "";
  };
  for (let i = 0; i < data.length;) {
    const code = data.charCodeAt(i);
    if (code === 0x1b) {
      const length = longestEscape(data, i);
      const sequence = data.slice(i, i + length);
      const named = length === 1 ? c0(0x1b) : escapeItem(sequence) ?? altItem(data[i + 1]);
      if (named) {
        flush();
        out.push(named);
        i += length;
        continue;
      }
      // Unknown: raw bytes, in order with the rest of the text.
      plain += sequence;
      i += length;
      continue;
    }
    if (code < 0x20 || code === 0x7f) {
      const named = c0(code);
      if (named) {
        flush();
        out.push(named);
        i += 1;
        continue;
      }
    }
    plain += data[i];
    i += 1;
  }
  flush();
  return out;
}

/** The keys a bar may carry, in the order the editor offers them. */
export const KEY_SPECS: Readonly<Record<string, { label: string; keys: string[]; aria?: string }>> = {
  Esc: { label: "Esc", keys: ["Escape"] },
  Tab: { label: "Tab", keys: ["Tab"] },
  "Shift+Tab": { label: "⇤", keys: ["Shift+Tab"], aria: "Shift Tab" },
  "^C": { label: "^C", keys: ["ctrl+c"], aria: "Control C" },
  Ctrl: { label: "Ctrl", keys: [] },
  Alt: { label: "Alt", keys: [] },
  Enter: { label: "Enter", keys: ["Enter"] },
  "←": { label: "←", keys: ["Left"] },
  "↑": { label: "↑", keys: ["Up"] },
  "↓": { label: "↓", keys: ["Down"] },
  "→": { label: "→", keys: ["Right"] },
  Home: { label: "Home", keys: ["Home"] },
  End: { label: "End", keys: ["End"] },
  PgUp: { label: "PgUp", keys: ["PageUp"] },
  PgDn: { label: "PgDn", keys: ["PageDown"] },
  Bksp: { label: "⌫", keys: ["Backspace"], aria: "Backspace" },
  Del: { label: "Del", keys: ["Delete"] },
};

/**
 * Esc, ^C, Tab, Ctrl, Enter, the arrows, PgUp/PgDn, Home/End — the brief's default row, plus ^C:
 * interrupting is the one chord a phone needs most, so it is one tap rather than Ctrl then c.
 */
export const DEFAULT_KEY_BAR: readonly string[] = ["Esc", "^C", "Tab", "Ctrl", "Enter", "←", "↑", "↓", "→", "PgUp", "PgDn", "Home", "End"];
export const KEY_BAR_PREF = "s3.keybar";
const MAX_ITEM = 24;

/** The stored order, filtered to known labels; a broken or empty value falls back to the default. */
export function readKeyBar(value: readonly string[] | null): string[] {
  if (!value) return [...DEFAULT_KEY_BAR];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const label of value) {
    if (!Object.hasOwn(KEY_SPECS, label) || seen.has(label) || out.length >= MAX_ITEM) continue;
    seen.add(label);
    out.push(label);
  }
  return out.length ? out : [...DEFAULT_KEY_BAR];
}

/** Move one entry within the row; an unknown label or an out-of-range target leaves it alone. */
export function moveKeyBar(labels: readonly string[], label: string, delta: number): string[] {
  const at = labels.indexOf(label);
  const to = at + delta;
  if (at < 0 || to < 0 || to >= labels.length) return [...labels];
  const next = [...labels];
  next.splice(at, 1);
  next.splice(to, 0, label);
  return next;
}

/** Add a label the row does not carry yet (no duplicates, bounded). */
export function toggleKeyBar(labels: readonly string[], label: string): string[] {
  if (!Object.hasOwn(KEY_SPECS, label)) return [...labels];
  if (labels.includes(label)) return labels.filter((item) => item !== label);
  return labels.length >= MAX_ITEM ? [...labels] : [...labels, label];
}

/**
 * The accessible name of one bar key: the spelled-out name where the face is a glyph (`⌫` is
 * "Backspace", `⇤` is "Shift Tab"), so a screen reader and the tests read the key, not the glyph.
 */
export function keyAriaName(label: string): string {
  const spec = Object.hasOwn(KEY_SPECS, label) ? KEY_SPECS[label] : undefined;
  return spec?.aria ?? spec?.label ?? label;
}

export function keyForLabel(label: string): string[] | null {
  const spec = Object.hasOwn(KEY_SPECS, label) ? KEY_SPECS[label] : undefined;
  return spec && spec.keys.length ? [...spec.keys] : null;
}


/** Keyboard names for the Ctrl/Alt row: Herdr spells chords `ctrl+a`, `alt+left`. */
const CTRL_NAMES: Readonly<Record<string, string>> = { "\r": "enter", "\t": "tab", " ": "space", "\x7f": "backspace", Escape: "esc" };

/**
 * The chord one key bar press sends while Ctrl/Alt is latched (B03): the bare key name from
 * `KEY_SPECS` with the latched modifiers in front, or null when Herdr cannot name that key.
 */
/**
 * A character typed on the (soft) keyboard while Ctrl or Alt is latched on the key bar, as one chord:
 * `c` with Ctrl → `ctrl+c`. Letters and space only; anything else is typed as it is (null).
 */
export function chordForTyped(char: string, ctrl: boolean, alt: boolean): string[] | null {
  if (!ctrl && !alt) return null;
  const name = char === " " ? "space" : char.toLowerCase();
  if (!/^[a-z]$|^space$/.test(name)) return null;
  return [[ctrl && "ctrl", alt && "alt", name].filter(Boolean).join("+")];
}

export function chordFor(label: string, ctrl: boolean, alt: boolean): string[] | null {
  const bare = keyForLabel(label);
  if (!bare || bare.length !== 1) return null;
  const top = bare[0]!;
  const name = CTRL_NAMES[top] ?? top.toLowerCase();
  if (!/^[a-z]$|^enter$|^tab$|^space$|^backspace$|^left$|^right$|^up$|^down$|^esc$|^home$|^end$/.test(name)) return null;
  return [[ctrl && "ctrl", alt && "alt", name].filter(Boolean).join("+")];
}
