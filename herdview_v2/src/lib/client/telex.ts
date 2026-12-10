/*
 * V1 (10/12/2026): Vietnamese by Telex on a phone — the owner's own way. His gotty (gotty-mobile.js
 * v3.0) converts on the way out: a plain keyboard's letters are rewritten as they are sent —
 * `aa`→â, `aw`→ă, `ee`→ê, `oo`→ô, `ow`→ơ, `uw`→ư, `dd`→đ, and a tone letter (s f r x j) lands on
 * the syllable's main vowel — by sending backspaces for what was already typed and the corrected
 * syllable, so the program on the pane erases and redraws. The engine below is that one with its
 * logic unchanged, on Herdview's own door: every text xterm emits (and the V2 net forwards) passes
 * `transform` before it is decoded, so a phone with no Vietnamese keyboard types `chaof` and the
 * pane reads `chào`. On by default where the pointer is coarse (a phone), off elsewhere; the pane's
 * ⋯ menu turns it off for a shell command (`ls` is safe anyway — a tone letter only acts after a
 * vowel — `status` is not).
 */
import { useSyncExternalStore } from "react";
import { getPref, setPref, subscribePrefs } from "./prefs.ts";

export const TELEX_PREF = "s3.telex";

/** On for a coarse pointer (a phone), like the owner's gotty; off on a desk. */
export function telexDefault(): boolean {
  try {
    return globalThis.matchMedia?.("(pointer: coarse)").matches === true;
  } catch {
    return false;
  }
}

export function telexEnabled(): boolean {
  return getPref(TELEX_PREF, telexDefault());
}

export function setTelex(on: boolean): void {
  setPref(TELEX_PREF, on);
}

export function useTelex(): boolean {
  return useSyncExternalStore(subscribePrefs, telexEnabled, () => false);
}

const MARKS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  a: { a: "â", w: "ă" }, e: { e: "ê" }, o: { o: "ô", w: "ơ" }, u: { w: "ư" }, d: { d: "đ" },
};
const CARRY = "âêôăơ";
const TONES: Readonly<Record<string, string>> = { s: "\u0301", f: "\u0300", r: "\u0309", x: "\u0303", j: "\u0323" };
const OFFGLIDE = "iuy";
const VOWELS = "aeiouyăâêôơư"
  + "áàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ";
const TONE_CHARS = "\u0301\u0300\u0309\u0303\u0323";

function isVowel(c: string): boolean {
  return VOWELS.includes(c);
}
function isVowelCluster(s: string): boolean {
  return s.length > 0 && [...s].every(isVowel);
}
function stripTone(ch: string): string {
  return [...ch.normalize("NFD")].filter((c) => !TONE_CHARS.includes(c)).join("");
}

/** The syllable's main vowel in the cluster `cl` that follows the consonants `cons` after the word's first letter `p`. */
function mainIndex(cl: string, cons: string, p: string): number {
  let c = cl;
  let skip = 0;
  if (c.length >= 2 && c[0] === "u" && p === "q") skip = 1;
  if (c.length >= 2 && c[0] === "i" && p === "g") skip = 1;
  if (skip) c = c.slice(1);
  const base = skip;
  for (let i = c.length - 1; i >= 0; i--) if (CARRY.includes(c[i])) return base + i;
  if (c.length >= 2 && OFFGLIDE.includes(c[c.length - 1])) return base + (c.length >= 3 ? 1 : 0);
  if (c === "oa" && cons !== "") return base + 1;
  return base;
}

export interface Telex {
  /**
   * What to send for text the keyboard produced: the same text, or backspaces and the rewritten
   * syllable. One key at a time, or a short run of lowercase letters (a keyboard that commits a
   * whole word); anything else passes through and ends the syllable in progress.
   */
  transform(text: string): string;
  /** Forget the syllable in progress. */
  reset(): void;
}

/** The engine with its syllable state; `enabled` is read per text, so the ⋯ menu's switch applies to the next key. */
export function createTelex(enabled: () => boolean = telexEnabled): Telex {
  const tx = { cl: "", cons: "", p: "" };
  let toneMark = "";
  const reset = (): void => { tx.cl = ""; tx.cons = ""; tx.p = ""; };
  const applyTone = (): string => {
    const idx = mainIndex(tx.cl, tx.cons, tx.p);
    const base = stripTone(tx.cl.charAt(idx));
    const fixed = tx.cl.slice(0, idx) + (base + toneMark).normalize("NFC") + tx.cl.slice(idx + 1);
    const consText = tx.cons;
    const backspaces = tx.cl.length + consText.length;
    tx.cl = fixed;
    tx.cons = "";
    return "\x7f".repeat(backspaces) + fixed + consText;
  };
  const process = (text: string): string => {
    let out = "";
    for (const c of text) {
      if (c < " " || c === "\x7f") { reset(); out += c; continue; }
      const last = tx.cl.charAt(tx.cl.length - 1);
      let handled = false;
      if (tx.cl === "" && tx.cons === "" && tx.p === "d" && c === "d") {
        out += "\x7f" + "đ";
        tx.p = "đ";
        handled = true;
      }
      if (!handled && tx.cl !== "" && tx.cons === "" && MARKS[last]?.[c]) {
        const marked = tx.cl.slice(0, -1) + MARKS[last][c];
        out += "\x7f".repeat(tx.cl.length) + marked;
        tx.cl = marked;
        handled = true;
      }
      if (!handled && tx.cl !== "" && TONES[c]) {
        toneMark = TONES[c];
        out += applyTone();
        handled = true;
      }
      if (!handled) {
        out += c;
        if (c >= "a" && c <= "z") {
          if (isVowel(c) && tx.cons === "" && tx.cl !== "" && isVowelCluster(tx.cl) && tx.cl.length < 3) tx.cl += c;
          else if (isVowel(c)) { tx.cl = c; tx.cons = ""; }
          else if (tx.cl !== "" && tx.cons.length < 2) tx.cons += c;
          else { reset(); tx.p = c; }
        } else reset();
      }
    }
    return out;
  };
  return {
    transform(text) {
      if (!enabled()) { reset(); return text; }
      const lettersOnly = /^[a-z]+$/.test(text);
      if (!(text.length === 1 || (lettersOnly && text.length <= 8))) { reset(); return text; }
      return process(text);
    },
    reset,
  };
}
