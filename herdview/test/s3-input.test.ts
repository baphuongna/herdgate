/* S3 group 1–2: hold-to-repeat, input mode, KeyBar order and chords, OSC 52 parsing. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { KEY_REPEAT_DELAY_MS, KEY_REPEAT_INTERVAL_MS, createKeyRepeat, isRepeatableKey } from "../src/lib/client/key-repeat.ts";
import {
  INPUT_MODES,
  OSC52_POLICIES,
  inputModeAllowsDirect,
  pushRecentPath,
  storedChoice,
  storedRange,
} from "../src/lib/client/input-mode.ts";
import { DEFAULT_KEY_BAR, KEY_BAR_PREF, chordFor, chordForTyped, moveKeyBar, readKeyBar, toggleKeyBar } from "../src/lib/client/keys.ts";
import { MAX_OSC52_BYTES, parseOsc52 } from "../src/lib/client/osc52.ts";

/** A clock the test advances by hand: no waiting, exact intervals. */
function fakeClock() {
  let now = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  let next = 1;
  return {
    clock: {
      setTimeout: (run: () => void, delay: number) => {
        const id = next++;
        timers.set(id, { at: now + delay, run });
        return id;
      },
      clearTimeout: (id: unknown) => { timers.delete(id as number); },
    },
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].run();
      }
      now = end;
    },
  };
}

test("a held arrow repeats after the delay, then at the interval, and stops on release", () => {
  const { clock, advance } = fakeClock();
  let presses = 0;
  const repeat = createKeyRepeat(() => { presses++; }, clock);
  repeat.press(10, 10);
  advance(KEY_REPEAT_DELAY_MS - 1);
  assert.equal(presses, 0, "nothing before the delay");
  advance(1);
  assert.equal(presses, 1, "the first repeat lands exactly at the delay");
  advance(KEY_REPEAT_INTERVAL_MS * 3);
  assert.equal(presses, 4, "then one per interval");
  assert.equal(repeat.release(), true, "release reports that it repeated");
  advance(KEY_REPEAT_INTERVAL_MS * 5);
  assert.equal(presses, 4, "a released key stays quiet");
  assert.equal(repeat.takeClick(), false, "the click after a repeat must not send a single press too");
  assert.equal(repeat.takeClick(), true, "the flag is consumed once");
});

test("a quick tap sends once and a drag off the key stops the repeat", () => {
  const { clock, advance } = fakeClock();
  let presses = 0;
  const repeat = createKeyRepeat(() => { presses++; }, clock);
  repeat.press(0, 0);
  advance(50);
  assert.equal(repeat.release(), false, "a tap never repeated");
  assert.equal(repeat.takeClick(), true, "so its click sends the one press");
  repeat.press(0, 0);
  advance(KEY_REPEAT_DELAY_MS - 50);
  assert.equal(repeat.move(2, 2), false, "a small wobble is not a drag");
  assert.equal(repeat.move(40, 2), true, "a drag cancels the hold");
  advance(500);
  assert.equal(presses, 0, "a dragged key never repeats");
  assert.equal(repeat.takeClick(), true);
});

test("only move/edit keys repeat; Escape, Enter and chords stay single", () => {
  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Backspace", "Delete", "Home", "End", "PageUp", "PageDown"]) {
    assert.equal(isRepeatableKey(key), true, key);
  }
  for (const key of ["Escape", "Enter", "Tab", "ctrl+c"]) assert.equal(isRepeatableKey(key), false, key);
});

test("input mode: auto follows the pointer, line never opens the terminal, direct always does", () => {
  assert.equal(inputModeAllowsDirect("auto", true), true, "a touch device types straight into the terminal too");
  assert.equal(inputModeAllowsDirect("auto", false), true, "a desktop types straight into the terminal");
  assert.equal(inputModeAllowsDirect("line", false), false, "line mode never sends from the terminal");
  assert.equal(inputModeAllowsDirect("direct", true), true, "direct mode is always direct");
});

test("stored choices and ranges fall back instead of trusting the storage", () => {
  assert.equal(storedChoice("s3.inputMode", INPUT_MODES, "auto"), "auto", "nothing stored reads as auto");
  assert.equal(storedChoice("s3.osc52", OSC52_POLICIES, "ask"), "ask");
  assert.equal(storedRange("s3.wheelSpeed", 3), 3);
  assert.equal(storedRange("s3.missing", 3, 1, 10), 3);
});

test("the recent path list keeps the newest first, without duplicates, bounded", () => {
  assert.deepEqual(pushRecentPath([], "  /a  "), ["/a"]);
  assert.deepEqual(pushRecentPath(["/a", "/b"], "/b"), ["/b", "/a"]);
  assert.deepEqual(pushRecentPath(["/a"], "   "), ["/a"]);
  const many = Array.from({ length: 12 }, (_, i) => `/p${i}`);
  assert.deepEqual(pushRecentPath(many, "/new").length, 8);
});

test("key bar: the default row, a broken preference and unknown labels", () => {
  assert.deepEqual(readKeyBar(null), [...DEFAULT_KEY_BAR]);
  assert.deepEqual(readKeyBar([]), [...DEFAULT_KEY_BAR], "an empty row falls back rather than showing nothing");
  assert.deepEqual(readKeyBar(["Esc", "Nope", "Esc", "Tab"]), ["Esc", "Tab"], "unknown and duplicate labels are dropped");
  assert.equal(KEY_BAR_PREF, "s3.keybar");
});

test("key bar: reorder and toggle keep the row sane", () => {
  const row = ["Esc", "Tab", "Enter"];
  assert.deepEqual(moveKeyBar(row, "Enter", -1), ["Esc", "Enter", "Tab"]);
  assert.deepEqual(moveKeyBar(row, "Esc", -1), row, "the first entry cannot move left");
  assert.deepEqual(moveKeyBar(row, "Enter", 1), row, "the last entry cannot move right");
  assert.deepEqual(moveKeyBar(row, "Missing", 1), row);
  assert.deepEqual(toggleKeyBar(row, "PgUp"), ["Esc", "Tab", "Enter", "PgUp"]);
  assert.deepEqual(toggleKeyBar(row, "Tab"), ["Esc", "Enter"]);
  assert.deepEqual(toggleKeyBar(row, "Nope"), row);
});

test("a latched modifier turns a key into one chord, and only for keys Herdr names", () => {
  assert.deepEqual(chordFor("Esc", true, false), ["ctrl+esc"]);
  assert.deepEqual(chordFor("←", true, false), ["ctrl+left"]);
  assert.deepEqual(chordFor("←", true, true), ["ctrl+alt+left"]);
  assert.deepEqual(chordFor("PgUp", true, false), null, "a multi-byte navigation key is not a chord");
  assert.deepEqual(chordFor("Ctrl", true, false), null, "a modifier is not a key");
  assert.deepEqual(chordFor("Enter", false, true), ["alt+enter"]);
});

test("OSC 52 parsing accepts a clipboard set and refuses the rest", () => {
  const b64 = (text: string) => Buffer.from(text, "utf8").toString("base64");
  assert.deepEqual(parseOsc52(`c;${b64("hello")}`), { kind: "set", text: "hello" });
  assert.deepEqual(parseOsc52("c;?"), { kind: "query" });
  assert.deepEqual(parseOsc52("c;"), { kind: "query" });
  assert.equal(parseOsc52("nope").kind, "error");
  assert.equal(parseOsc52("??;" + b64("x")).kind, "error");
  assert.equal(parseOsc52("c;not base64!!").kind, "error");
  assert.equal(parseOsc52(`c;${b64("bell\u0007")}`).kind, "error", "a control character in the payload is refused");
  const big = "x".repeat(MAX_OSC52_BYTES + 8);
  assert.equal(parseOsc52(`c;${b64(big)}`).kind, "error", "an oversized payload is refused, not truncated");
  assert.equal(parseOsc52(`p;${b64("primary")}`).kind, "set", "the primary selection is accepted");
});

test("a latched Ctrl or Alt turns the next typed letter into one chord", () => {
  assert.deepEqual(chordForTyped("c", true, false), ["ctrl+c"], "Ctrl on the row, c on the soft keyboard");
  assert.deepEqual(chordForTyped("D", true, false), ["ctrl+d"], "case does not matter");
  assert.deepEqual(chordForTyped("x", true, true), ["ctrl+alt+x"]);
  assert.deepEqual(chordForTyped(" ", true, false), ["ctrl+space"]);
  assert.equal(chordForTyped("c", false, false), null, "nothing latched: typed as it is");
  assert.equal(chordForTyped("1", true, false), null, "a digit is not a chord the backends name");
  assert.ok(DEFAULT_KEY_BAR.includes("^C"), "the default row carries ^C");
});
