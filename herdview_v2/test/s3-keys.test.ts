/* S3 group 4: the shortcut table, the recorder's refusals, and the prefix stepping. */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_BINDINGS,
  actionFor,
  chordFromEvent,
  clearBinding,
  parseChord,
  readBindings,
  reservedReason,
  serializeBindings,
  setBinding,
  stepPrefix,
} from "../src/lib/client/key-bindings.ts";

const press = (key: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) =>
  ({ ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, key, ...mods });

test("a chord is modifiers plus one key, and a bare modifier is not a chord", () => {
  assert.deepEqual(parseChord("ctrl+b n"), { ctrl: true, alt: false, shift: false, meta: false, prefix: "b", key: "n" });
  assert.equal(parseChord("hyper+b"), null, "an unknown modifier is refused");
  assert.equal(parseChord("nope+x"), null);
  assert.equal(parseChord("ctrl"), null);
  assert.equal(parseChord("ctrl+x+y+z"), null, "two prefix keys are not a chord");
  assert.equal(parseChord("ctrl+nosuchkey"), null, "an unknown key name is not a chord");
  assert.deepEqual(parseChord("ctrl + W"), { ctrl: true, alt: false, shift: false, meta: false, key: "w" }, "spacing does not matter");
  assert.equal(chordFromEvent(press("Control", { ctrlKey: true })), null, "the recorder keeps waiting");
  assert.equal(chordFromEvent(press("N", { ctrlKey: true })), "ctrl n");
  assert.equal(chordFromEvent(press(" ", { altKey: true })), "alt space");
});

test("the browser's and the OS's chords are refused with a reason", () => {
  for (const chord of ["ctrl+w", "ctrl+n", "ctrl+t", "ctrl+l", "meta+w", "alt+f4"]) {
    assert.ok(reservedReason(chord), `${chord} must be refused`);
  }
  assert.match(reservedReason("ctrl+w")!, /browser|OS/);
  assert.equal(reservedReason("ctrl+b n"), null, "a Herdr chord the page can have");
  assert.equal(reservedReason("n"), "Needs Ctrl, Alt or ⌘", "an unmodified key would swallow typing");
});

test("the stored table drops unknown actions and unparsable chords", () => {
  assert.deepEqual(readBindings(null), [...DEFAULT_BINDINGS]);
  assert.deepEqual(readBindings([]), [], "an explicitly emptied table stays empty");
  assert.deepEqual(readBindings(["pane.next=ctrl+b n", "bogus=ctrl+b x", "pane.previous=ctrl+b p", "input.settings=ctrl b n o"]),
    [{ action: "pane.next", chord: "ctrl b n" }, { action: "pane.previous", chord: "ctrl b p" }]);
  assert.deepEqual(serializeBindings([{ action: "pane.next", chord: "ctrl b n" }]), ["pane.next=ctrl b n"]);
});

test("binding an action replaces both its old chord and any action that held the new one", () => {
  const start = [...DEFAULT_BINDINGS];
  const one = setBinding(start, "pane.next", "ctrl+b n");
  assert.equal(one.length, start.length);
  const moved = setBinding(start, "pane.next", "ctrl+alt j");
  assert.deepEqual(moved.find((item) => item.action === "pane.next"), { action: "pane.next", chord: "ctrl alt j" });
  assert.equal(moved.length, start.length, "the old chord of that action is gone");
  const stolen = setBinding(start, "pane.next", "ctrl+b p");
  assert.deepEqual(stolen.filter((item) => item.action === "pane.previous"), [], "the action that held the chord loses it");
  assert.deepEqual(clearBinding(start, "pane.next").map((item) => item.action), ["pane.previous"]);
});

test("a single chord fires its action; the Herdr prefix needs two presses", () => {
  const bindings = [...DEFAULT_BINDINGS, { action: "input.settings" as const, chord: "ctrl alt s" }];
  assert.equal(actionFor(press("s", { ctrlKey: true, altKey: true }), bindings), "input.settings");
  assert.equal(actionFor(press("s"), bindings), null, "an unmodified key is typing, not an action");
  let state = { armed: false };
  // Ctrl+B alone arms and is consumed, so the browser never sees it.
  const arm = stepPrefix(state, press("b", { ctrlKey: true }), bindings);
  assert.deepEqual(arm, { action: null, armed: true, consumed: true });
  state = { armed: arm.armed };
  const run = stepPrefix(state, press("n"), bindings);
  assert.deepEqual(run, { action: "pane.next", armed: false, consumed: true });
  // An unrelated key while armed is consumed and does nothing: never both an action and typing.
  state = { armed: true };
  assert.deepEqual(stepPrefix(state, press("z"), bindings), { action: null, armed: false, consumed: true });
  // Not armed, not the prefix: left for the terminal.
  assert.deepEqual(stepPrefix({ armed: false }, press("a"), bindings), { action: null, armed: false, consumed: false });
});
