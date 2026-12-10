import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeTerminalInput, type InputItem } from "../src/lib/client/keys.ts";

const items = (data: string): InputItem[] => decodeTerminalInput(data);
const text = (value: string) => ({ kind: "text", text: value });
const keys = (...value: string[]) => ({ kind: "keys", keys: value });

test("typed text stays raw bytes; Enter, Tab, Backspace and Esc become Herdr key names", () => {
  assert.deepEqual(items("ls"), [text("ls")]);
  assert.deepEqual(items("tiếng Việt 😀"), [text("tiếng Việt 😀")]);
  assert.deepEqual(items("\r"), [keys("enter")]);
  assert.deepEqual(items("\t"), [keys("tab")]);
  assert.deepEqual(items("\x1b[Z"), [keys("shift+tab")]);
  assert.deepEqual(items("\x7f"), [keys("backspace")]);
  assert.deepEqual(items("\x1b"), [keys("esc")]);
});

test("arrows and ctrl/alt/shift chords are named so Herdr encodes them for the app's modes", () => {
  assert.deepEqual(items("\x1b[A"), [keys("up")]);
  assert.deepEqual(items("\x1bOB"), [keys("down")]);
  assert.deepEqual(items("\x1b[1;5C"), [keys("ctrl+right")]);
  assert.deepEqual(items("\x1b[1;2D"), [keys("shift+left")]);
  assert.deepEqual(items("\x1b[1;6A"), [keys("ctrl+shift+up")]);
  assert.deepEqual(items("\x03"), [keys("ctrl+c")]);
  assert.deepEqual(items("\x1a"), [keys("ctrl+z")]);
  assert.deepEqual(items("\x1b"), [keys("esc")]);
  assert.deepEqual(items("\x1bx"), [keys("alt+x")]);
  assert.deepEqual(items("\x1bX"), [keys("alt+shift+x")]);
  assert.deepEqual(items("\x1b\r"), [keys("alt+enter")]);
  assert.deepEqual(items("\x1bOP"), [keys("f1")]);
  assert.deepEqual(items("\x1b[24~"), [keys("f12")]);
});

test("keys Herdr cannot name go through as raw bytes, and mixed input keeps its order", () => {
  assert.deepEqual(items("\x1b[H"), [text("\x1b[H")]);
  assert.deepEqual(items("\x1b[5~"), [text("\x1b[5~")]);
  assert.deepEqual(items("\x1b[3;5~"), [text("\x1b[3;5~")]);
  assert.deepEqual(items("ec\x7fh\x1b[A\r"), [text("ec"), keys("backspace"), text("h"), keys("up"), keys("enter")]);
});
