// V2 (09/12/2026): the keyboard log — what a soft keyboard sent to a pane — keeps kinds, key codes
// and lengths, never a character (a terminal takes passwords, and the report is pasted to someone
// else). The DOM half and the net are proved in test/ui/ime-chrome.mjs through Chrome's own IME.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IME_LOG_LIMIT, IME_REPORT_LIMIT, clearImeLog, imeEntries, imeEntryOf, imeEnvLine, imeKeyCode, imeLine, imeNetTakes,
  recordIme, subscribeImeLog, type ImeEntry, type ImeEnv, type ImeNetEvent,
} from "../src/lib/client/ime-log.ts";
import { buildReport, type ReportInput } from "../src/lib/client/diagnostics-report.ts";

/** The fields imeEntryOf reads — node has no KeyboardEvent/InputEvent, the functions only read these. */
const keyEvent = (type: string, fields: Record<string, unknown>) => ({ type, defaultPrevented: false, isComposing: false, ...fields }) as unknown as Event;
const inputEvent = (type: string, fields: Record<string, unknown>) => ({ type, defaultPrevented: false, isComposing: false, ...fields }) as unknown as Event;
const ENV: ImeEnv = { coarse: true, hover: null, touchPoints: 5, viewport: "390x844", visual: "390x520", inputMode: "auto", lang: "vi-VN", platform: "Linux armv81", telex: true };
/** An entry as a reader sees it: a property that is undefined is absent. */
const clean = (entry: ImeEntry): ImeEntry => Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined)) as ImeEntry;
const reportInput = (ime?: ReportInput["ime"]): ReportInput => ({
  version: "0123456789ab", online: true, scope: "act", backends: ["tui"], expiresAt: null, panes: 1, events: [],
  userAgent: "test", viewport: { width: 390, height: 844 }, ime,
});

test("a keyCode is kept when it names a key, masked when it would name a character", () => {
  assert.equal(imeKeyCode("a", 65), -1, "a letter's own code names the letter");
  assert.equal(imeKeyCode("Â", 192), -1, "a shifted letter's code names the letter");
  assert.equal(imeKeyCode("5", 53), -1, "a digit's code names the digit");
  assert.equal(imeKeyCode("Process", 229), 229, "the composition key");
  assert.equal(imeKeyCode("Unidentified", 0), 0, "a soft keyboard's unnamed key");
  assert.equal(imeKeyCode("Enter", 13), 13);
  assert.equal(imeKeyCode("Backspace", 8), 8);
  assert.equal(imeKeyCode("ArrowUp", 38), 38);
  assert.equal(imeKeyCode(undefined, 65), -1, "no key name: a printable code is still masked");
  assert.equal(imeKeyCode(undefined, 229), 229);
  assert.equal(imeKeyCode(undefined, undefined), undefined, "no code at all");
});

test("an entry keeps the event's shape and lengths, never its characters", () => {
  const keydown = clean(imeEntryOf(keyEvent("keydown", { key: "â", keyCode: 192, isComposing: false }), 1, 4, 1000.4));
  assert.deepEqual(keydown, { at: 1000, kind: "keydown", key: "<chr>", keyCode: -1, composing: false, valueLen: 1, emitted: 4 });
  const process = clean(imeEntryOf(keyEvent("keydown", { key: "Process", keyCode: 229, isComposing: true, defaultPrevented: true }), 3, 5, 1000.6));
  assert.deepEqual(process, { at: 1001, kind: "keydown", key: "Process", keyCode: 229, composing: true, valueLen: 3, emitted: 5, prevented: true });
  const inserted = clean(imeEntryOf(inputEvent("input", { inputType: "insertText", data: "chào ", isComposing: false }), 6, 4, 2000));
  assert.deepEqual(inserted, { at: 2000, kind: "input", inputType: "insertText", composing: false, dataLen: 5, valueLen: 6, emitted: 4 });
  const composing = clean(imeEntryOf(inputEvent("compositionupdate", { data: "ch", isComposing: true }), 2, 4, 2001));
  assert.deepEqual(composing, { at: 2001, kind: "compositionupdate", composing: true, dataLen: 2, valueLen: 2, emitted: 4 });
  const start = clean(imeEntryOf(inputEvent("compositionstart", { data: "" }), 0, 4, 1999));
  assert.deepEqual(start, { at: 1999, kind: "compositionstart", composing: false, valueLen: 0, emitted: 4 });
  assert.deepEqual(clean(imeEntryOf(inputEvent("input", { inputType: "insertText", data: "x", isComposing: true }), 1, 0, 0)), { at: 0, kind: "input", inputType: "insertText", composing: true, dataLen: 1, valueLen: 1, emitted: 0 });
  // Astral characters count once.
  assert.equal(imeEntryOf(inputEvent("input", { inputType: "insertText", data: "😀😀" }), 2, 0, 0).dataLen, 2);
  // A browser could put anything in inputType; only the spec's names pass.
  assert.equal(imeEntryOf(inputEvent("input", { inputType: "insertText chào" }), 0, 0, 0).inputType, "other");
  assert.equal(imeEntryOf(keyEvent("blur", {}), 0, 0, 0).kind, "blur");
  for (const entry of [keydown, process, inserted, composing]) {
    for (const typed of ["â", "chào", "à "]) assert.equal(JSON.stringify(entry).includes(typed), false, `${entry.kind} carries "${typed}"`);
  }
});

test("one entry is one short line", () => {
  assert.equal(imeLine({ at: 12, kind: "keydown", key: "<chr>", keyCode: -1, emitted: 3 }), "+12ms keydown key=<chr> kc=-1 emitted=3");
  assert.equal(
    imeLine({ at: 20, kind: "input", inputType: "insertText", composing: false, dataLen: 1, valueLen: 7, emitted: 10 }),
    "+20ms input:insertText comp=no data=1 value=7 emitted=10",
  );
  assert.equal(imeLine({ at: 21, kind: "emit", via: "net", chars: 1, emitted: 11 }), "+21ms emit via=net chars=1 emitted=11");
  assert.equal(imeLine({ at: 22, kind: "focus", act: true, emitted: 0 }), "+22ms focus act=yes emitted=0");
  assert.equal(imeLine({ at: 23, kind: "resize", cols: 73, rows: 50, emitted: 0 }), "+23ms resize grid=73x50 emitted=0");
  assert.equal(imeLine({ at: 24, kind: "keydown", key: "Enter", keyCode: 13, prevented: true, emitted: 0 }), "+24ms keydown key=Enter kc=13 prevented=yes emitted=0");
});

test("the device line names the pointer, the sizes and the input mode", () => {
  assert.equal(
    imeEnvLine(ENV),
    "device: pointer=coarse hover=? touch=5 viewport=390x844 visual=390x520 input=auto lang=vi-VN platform=Linux armv81 telex=on",
  );
  assert.match(imeEnvLine({ ...ENV, coarse: null, hover: false, touchPoints: null, visual: null }), /^device: pointer=\? hover=hover touch=\? .* visual=\? /);
});

test("the net takes only new text outside a composition, never a cancelled event, never when typing is off", () => {
  const yes: ImeNetEvent = { composing: false, isComposing: false, inputType: "insertText", data: "â", prevented: false, grew: true, canType: true };
  assert.equal(imeNetTakes(yes), true, "the character xterm left behind");
  assert.equal(imeNetTakes({ ...yes, composing: true }), false, "a composition is open: xterm's path sends the whole text at its end");
  assert.equal(imeNetTakes({ ...yes, isComposing: true }), false, "the event says it is composing");
  assert.equal(imeNetTakes({ ...yes, inputType: "insertCompositionText" }), false, "a composition update");
  assert.equal(imeNetTakes({ ...yes, inputType: "insertFromPaste" }), false, "a paste has its own path");
  assert.equal(imeNetTakes({ ...yes, inputType: "insertReplacementText" }), false, "an autocorrection");
  assert.equal(imeNetTakes({ ...yes, data: "" }), false, "no text");
  assert.equal(imeNetTakes({ ...yes, prevented: true }), false, "cancelled by an earlier listener");
  assert.equal(imeNetTakes({ ...yes, grew: false }), false, "a re-report of a composition's committed text (Safari)");
  assert.equal(imeNetTakes({ ...yes, canType: false }), false, "the pane is read-only here");
});

test("the log keeps the newest 80 entries, tells its readers, and clears", () => {
  clearImeLog();
  assert.deepEqual(imeEntries(), []);
  let notified = 0;
  const stop = subscribeImeLog(() => { notified += 1; });
  for (let index = 1; index <= 100; index += 1) recordIme({ at: index, kind: "emit", via: "xterm", chars: 1, emitted: index });
  assert.equal(IME_LOG_LIMIT, 80, "the budget is 80");
  assert.equal(imeEntries().length, 80, "bounded to 80");
  assert.equal(imeEntries()[0].at, 21, "the oldest fall off");
  assert.equal(imeEntries().at(-1)?.at, 100, "the newest stay");
  assert.equal(notified, 100);
  clearImeLog();
  assert.equal(notified, 101, "clearing tells too");
  stop();
  recordIme({ at: 1, kind: "focus", act: true, emitted: 0 });
  assert.equal(notified, 101, "a stopped reader is not told");
  clearImeLog();
  assert.deepEqual(imeEntries(), []);
});

test("the report carries the Keyboard section only when something was typed, newest last, without a character", () => {
  const base = buildReport(reportInput());
  assert.equal(base.includes("Keyboard"), false, "nothing typed: no section");
  assert.equal(buildReport(reportInput({ env: ENV, entries: [] })).includes("Keyboard"), false, "an empty log: no section");
  const entries: ImeEntry[] = [
    { at: 31000, kind: "focus", act: true, emitted: 0 },
    { at: 31001, kind: "keydown", key: "<chr>", keyCode: -1, valueLen: 0, emitted: 0 },
    { at: 31002, kind: "input", inputType: "insertText", dataLen: 1, valueLen: 1, emitted: 0 },
    { at: 31003, kind: "emit", via: "net", chars: 1, emitted: 1 },
  ];
  const report = buildReport(reportInput({ env: ENV, entries }));
  const lines = report.split("\n");
  const at = lines.indexOf("## Keyboard (IME)");
  assert.ok(at > 0, "the section is there");
  assert.deepEqual(lines.slice(at + 1, at + 6), [
    "",
    "- device: pointer=coarse hover=? touch=5 viewport=390x844 visual=390x520 input=auto lang=vi-VN platform=Linux armv81 telex=on",
    "- last 4 entries, newest last; kinds, key codes and lengths only, never a character:",
    "+31000ms focus act=yes emitted=0",
    "+31001ms keydown key=<chr> kc=-1 value=0 emitted=0",
  ]);
  assert.equal(lines.filter((line) => line === "+31003ms emit via=net chars=1 emitted=1").length, 1);
  // Only the report's budget of the newest entries.
  const many: ImeEntry[] = Array.from({ length: IME_REPORT_LIMIT + 10 }, (_, index): ImeEntry => ({ at: index, kind: "emit", via: "xterm", chars: 1, emitted: index }));
  const section = buildReport(reportInput({ env: ENV, entries: many })).split("\n");
  assert.match(section.find((line) => line.startsWith("- last "))!, new RegExp(`^- last ${IME_REPORT_LIMIT} entries,`));
  assert.equal(section.filter((line) => /^\+\d+ms emit/.test(line)).length, IME_REPORT_LIMIT);
  assert.ok(section.includes(`+${IME_REPORT_LIMIT + 9}ms emit via=xterm chars=1 emitted=${IME_REPORT_LIMIT + 9}`), "the newest");
  assert.equal(section.includes("+0ms emit"), false, "the oldest are dropped first");
});
