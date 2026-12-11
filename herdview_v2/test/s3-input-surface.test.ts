/*
 * S3 group 4: the preference-backed parts that have no DOM in Node — the shortcut table (B16/B17),
 * the wake lock (B19), copy-on-select (B11), the type-ahead count (B07) and the OSC 52 gate (B13).
 * `prefs.ts` reads and writes `localStorage`, so the test installs a small in-memory one (the real
 * one lives in the browser); nothing else is faked.
 */

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { until } from "./helpers.ts";

/** A `Storage` with just what `prefs.ts` uses; installed before the modules under test load. */
const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    get length() { return store.size; },
    key: (index: number) => [...store.keys()][index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, String(value)); },
    removeItem: (key: string) => { store.delete(key); },
    clear: () => { store.clear(); },
  },
});

const {
  BINDINGS_PREF, DEFAULT_BINDINGS, actionFor, chordFromEvent, chordText, clearBinding,
  loadBindings, parseChord, readBindings, reservedReason, saveBindings, serializeBindings,
  setBinding, stepPrefix, terminalHasFocus,
} = await import("../src/lib/client/key-bindings.ts");
const { copyOnSelect, pushRecentPath, storedRange } = await import("../src/lib/client/input-mode.ts");
const { WAKE_LOCK_IDLE_MS, holdWakeLock, interactionClock, probeWakeLock, wakeLockSupported, wakeWanted } = await import("../src/lib/client/wake-lock.ts");
const { TerminalInputQueue, queuedInputCount, subscribeQueuedInput } = await import("../src/lib/client/input-queue.ts");
const { offerOsc52, osc52Policy, parseOsc52, pendingOsc52, resolveOsc52, subscribeOsc52 } = await import("../src/lib/client/osc52.ts");
const { getPref, setPref } = await import("../src/lib/client/prefs.ts");

beforeEach(() => {
  store.clear();
});

test("a chord reads the same however it is typed, and a typo is not a chord", () => {
  assert.deepEqual(parseChord("ctrl+w"), { ctrl: true, alt: false, shift: false, meta: false, key: "w" });
  assert.deepEqual(parseChord("CTRL + Alt + Left"), { ctrl: true, alt: true, shift: false, meta: false, key: "left" });
  assert.deepEqual(parseChord("  meta   space "), { ctrl: false, alt: false, shift: false, meta: true, key: "space" });
  assert.equal(chordText(parseChord("shift+ctrl+F5")!), "ctrl shift f5");
  assert.equal(parseChord(""), null);
  assert.equal(parseChord("hi"), null, "a bare word is not a chord");
  assert.equal(parseChord("ctrl+notakey"), null);
  assert.deepEqual(parseChord("ctrl+b+n")?.prefix, "b", "a three-token chord reads the middle as its prefix");
});

test("a keydown becomes a chord, but a bare modifier keeps waiting", () => {
  assert.equal(chordFromEvent({ ctrlKey: true, altKey: false, shiftKey: false, metaKey: false, key: "b" }), "ctrl b");
  assert.equal(chordFromEvent({ ctrlKey: true, altKey: false, shiftKey: false, metaKey: false, key: "B" }), "ctrl b", "case is not a chord");
  assert.equal(chordFromEvent({ ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, key: "Escape" }), "esc");
  assert.equal(chordFromEvent({ ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, key: " " }), "space");
  for (const key of ["Control", "Alt", "Shift", "Meta"]) {
    assert.equal(chordFromEvent({ ctrlKey: true, altKey: false, shiftKey: false, metaKey: false, key }), null, key);
  }
  assert.equal(chordFromEvent({ ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, key: "Unidentified" }), null);
});

test("the browser's and the OS's chords are refused, with the reason", () => {
  for (const chord of ["ctrl w", "ctrl n", "ctrl t", "ctrl l", "meta w", "meta t", "meta q", "alt f4", "ctrl shift t"]) {
    assert.match(reservedReason(chord) ?? "", /browser or the OS owns it/, chord);
  }
  assert.match(reservedReason("ctrl alt delete") ?? "", /browser or the OS owns it/);
  assert.equal(reservedReason("ctrl alt j"), null, "a chord no one else owns is free");
  assert.equal(reservedReason("ctrl b p"), null, "a two-press chord only checks its prefix, which is free");
  assert.equal(reservedReason("ctrl b w"), null, "the second press of a prefix chord is not the browser's (it is typed after Ctrl+B)");
  assert.equal(reservedReason("j"), "Needs Ctrl, Alt or ⌘", "an unmodified key would swallow typing");
  assert.equal(reservedReason("nonsense"), "Not a chord");
});

test("the stored table survives a broken value, and one chord belongs to one action", () => {
  // The table is what the recorder wrote, so reading it does not re-run the browser-chord refusal
  // (the recorder is where a chord is refused); it drops what it cannot parse and what it cannot name.
  const saved = ["pane.next=ctrl alt j", "garbage", "unknown.action=ctrl u", "pane.previous=ctrl+w", "pane.previous=ctrl b p"];
  assert.deepEqual(readBindings(saved), [
    { action: "pane.next", chord: "ctrl alt j" },
    { action: "pane.previous", chord: "ctrl w" },
    { action: "pane.previous", chord: "ctrl b p" },
  ], "unknown actions and unparsable entries are dropped, the table keeps the order it was written in");
  assert.deepEqual(readBindings(null), [...DEFAULT_BINDINGS], "no table means the defaults");
  assert.deepEqual(serializeBindings(DEFAULT_BINDINGS), ["pane.next=ctrl b n", "pane.previous=ctrl b p"]);

  const rebound = setBinding(DEFAULT_BINDINGS, "pane.next", "ctrl+alt+k");
  assert.deepEqual(rebound.at(-1), { action: "pane.next", chord: "ctrl alt k" }, "the new binding replaces the old one");
  assert.deepEqual(clearBinding(rebound, "pane.next").map((item) => item.action), ["pane.previous"]);
  assert.deepEqual(setBinding([], "pane.next", "nonsense"), [], "an unparsable chord changes nothing");
});

test("the table is a per-device preference", () => {
  assert.deepEqual(loadBindings(), [...DEFAULT_BINDINGS], "nothing stored reads as the defaults");
  saveBindings([{ action: "input.settings", chord: "ctrl alt s" }]);
  assert.deepEqual(getPref(BINDINGS_PREF, []), ["input.settings=ctrl alt s"]);
  assert.deepEqual(loadBindings(), [{ action: "input.settings", chord: "ctrl alt s" }]);
});

test("a one-press chord runs its action; the prefix needs its second press", () => {
  const bindings = [...DEFAULT_BINDINGS, { action: "input.settings" as const, chord: "ctrl alt s" }];
  const press = (key: string, ctrl = false, alt = false) => ({ ctrlKey: ctrl, altKey: alt, shiftKey: false, metaKey: false, key });
  assert.equal(actionFor(press("s", true, true), bindings), "input.settings");
  assert.equal(actionFor(press("b", true), bindings), null, "the prefix alone is not an action");

  let state = { armed: false };
  const first = stepPrefix(state, press("b", true), bindings);
  assert.deepEqual(first, { action: null, armed: true, consumed: true }, "Ctrl+B arms the prefix and is swallowed");
  state = { armed: first.armed };
  assert.deepEqual(stepPrefix(state, press("n"), bindings), { action: "pane.next", armed: false, consumed: true });
  assert.deepEqual(stepPrefix(state, press("p"), bindings), { action: "pane.previous", armed: false, consumed: true });
  assert.deepEqual(stepPrefix(state, press("z"), bindings), { action: null, armed: false, consumed: true }, "an unknown key is still swallowed");
  assert.deepEqual(stepPrefix({ armed: true }, press("q", true), bindings), { action: null, armed: false, consumed: true });
  assert.deepEqual(stepPrefix({ armed: false }, press("x"), bindings), { action: null, armed: false, consumed: false }, "plain typing passes through");
  assert.deepEqual(stepPrefix({ armed: false }, press("Control", true), bindings), { action: null, armed: false, consumed: false });
  assert.deepEqual(stepPrefix({ armed: false }, press("n"), bindings, "ctrl a"), { action: null, armed: false, consumed: false }, "a configured prefix is what arms");
});

test("a chord only runs while a terminal has the focus, never from a field or a sheet", () => {
  const make = (selector: string) => {
    const element = { closest: (query: string) => (query.split(", ").some((part) => selector.includes(part.replace(/:not\([^)]*\)/, ""))) ? element : null) };
    return element as unknown as Element;
  };
  assert.equal(terminalHasFocus(make(".xterm")), true);
  assert.equal(terminalHasFocus(make(".hv-tui-terminal")), true);
  assert.equal(terminalHasFocus(make(".hv-terminal-composer")), true);
  assert.equal(terminalHasFocus(make("textarea:not(.xterm-helper-textarea)")), false, "the composer field keeps its keys");
  assert.equal(terminalHasFocus(make('dialog[open]')), false, "a sheet keeps its keys");
  assert.equal(terminalHasFocus(null), false);
});

test("copy-on-select follows the device: touch copies, a mouse uses the copy button", () => {
  assert.equal(copyOnSelect(true), true);
  assert.equal(copyOnSelect(false), false);
});

test("the wheel speed is a stored 1–10 that falls back rather than trusting the storage", () => {
  setPref("s3.wheelSpeed", 7);
  assert.equal(storedRange("s3.wheelSpeed", 3), 7);
  setPref("s3.wheelSpeed", 40);
  assert.equal(storedRange("s3.wheelSpeed", 3), 10, "above the range clamps to the top");
  setPref("s3.wheelSpeed", -2);
  assert.equal(storedRange("s3.wheelSpeed", 3), 1, "below it clamps to the bottom");
  setPref("s3.wheelSpeed", 4.6);
  assert.equal(storedRange("s3.wheelSpeed", 3), 5, "a fraction rounds");
  assert.equal(storedRange("s3.missing", 3), 3);
});

test("the recent path list stays newest-first, unique and bounded", () => {
  assert.deepEqual(pushRecentPath(["/a", "/b"], "/a"), ["/a", "/b"]);
  const many = Array.from({ length: 20 }, (_, index) => `/p${index}`);
  assert.equal(pushRecentPath(many, "/new").length, 8);
});

test("a wake lock is requested when visible, dropped when hidden, and released on dispose", async () => {
  const calls: string[] = [];
  const hooks: { listener: (() => void) | null } = { listener: null };
  let visible = true;
  const wakeLock = {
    request: async (type: "screen") => {
      calls.push(`request:${type}`);
      return { release: async () => { calls.push("release"); } };
    },
  };
  const off = holdWakeLock(
    (run) => { hooks.listener = run; return () => { hooks.listener = null; }; },
    () => visible,
    wakeLock,
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ["request:screen"], "a visible pane takes the lock at once");
  visible = false;
  hooks.listener?.();
  assert.deepEqual(calls, ["request:screen", "release"], "losing the want gives it back");
  visible = true;
  hooks.listener?.();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ["request:screen", "release", "request:screen"], "coming back takes it again");
  off();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.at(-1), "release", "disposing releases what is held");
  assert.equal(hooks.listener, null, "and unsubscribes");
});

test("a lock is only wanted after a touch, and only for a few minutes", () => {
  assert.equal(wakeWanted(0, 1000, true), false, "a page nobody touched keeps no screen lit");
  assert.equal(wakeWanted(0, 1000, false), false);
  const touched = 1_000_000;
  assert.equal(wakeWanted(touched, touched, true), true, "the touch itself wants it");
  assert.equal(wakeWanted(touched, touched + WAKE_LOCK_IDLE_MS - 1, true), true, "and so does the quiet minute after");
  assert.equal(wakeWanted(touched, touched + WAKE_LOCK_IDLE_MS, true), false, "an idle pane lets the screen sleep");
  assert.equal(wakeWanted(touched, touched + 1, false), false, "the switch off means off");

  let now = 5_000;
  const clock = interactionClock(() => now);
  let heard = 0;
  const stop = clock.subscribe(() => { heard++; });
  assert.equal(clock.last(), 0, "nothing has used the pane yet");
  clock.note();
  assert.equal(clock.last(), 5_000);
  assert.ok(heard >= 1, "the holder is told to take the lock");
  now = 5_000 + WAKE_LOCK_IDLE_MS;
  assert.equal(wakeWanted(clock.last(), now, true), false, "and that it is no longer wanted once idle");
  stop();
});

test("a refused wake lock is silent, and a lock that arrives late is let go", async () => {
  const calls: string[] = [];
  const settle: { run: ((lock: { release(): Promise<void> }) => void) | null } = { run: null };
  let visible = true;
  const off = holdWakeLock(
    () => () => undefined,
    () => visible,
    {
      request: () => new Promise((resolve) => { settle.run = resolve; }),
    },
  );
  visible = false;
  settle.run?.({ release: async () => { calls.push("late"); } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ["late"], "a lock granted after the page hid is released at once");
  off();

  const refused = await holdWakeLock(() => () => undefined, () => true, { request: () => Promise.reject(new Error("denied")) })();
  assert.equal(refused, undefined, "a refused request does not throw");
});

test("the wake-lock probe asks the browser, and a browser without the API gets no switch", async () => {
  let requested = 0;
  const granted = await probeWakeLock({ request: async () => { requested++; return { release: async () => undefined }; } }, true);
  assert.equal(granted, true, "a granted lock means the sheet offers the switch");
  assert.equal(requested, 1);
  assert.equal(await probeWakeLock(undefined, true), false, "no API means no switch");
  assert.equal(await probeWakeLock({ request: async () => Promise.reject(new Error("refused")) }, true), false, "a refusal means no switch");
  assert.equal(await probeWakeLock({ request: async () => ({ release: async () => undefined }) }, false), false, "an insecure page cannot lock the screen");
  assert.equal(typeof wakeLockSupported(), "boolean");
});

test("the queued count rises and falls with what the backend has not taken yet", async () => {
  const seen: number[] = [];
  const stop = subscribeQueuedInput(() => seen.push(queuedInputCount()));
  const sent: string[] = [];
  const queue = new TerminalInputQueue(async (item) => { sent.push(item.kind); }, { intervalMs: 1 });
  const before = queuedInputCount();
  queue.push({ kind: "text", text: "hi" });
  void queue.enqueue({ kind: "keys", keys: ["Tab"] });
  assert.equal(queuedInputCount(), before + 2, "both entries are waiting");
  await until(() => queuedInputCount() === before);
  assert.equal(queuedInputCount(), before, "sent entries are no longer queued");
  assert.deepEqual(sent.length > 0, true, "and they did leave");
  stop();
  assert.ok(seen.length > 0, "the subscription heard every change");
  assert.equal(queuedInputCount(), before, "the count never goes negative");
});

test("the OSC 52 gate: ask waits for a decision, allow writes, deny drops", async () => {
  const writes: string[] = [];
  const write = async (text: string) => { writes.push(text); };
  const requests: Array<{ text: string } | null> = [];
  const stop = subscribeOsc52((request) => requests.push(request));

  setPref("s3.osc52", "ask");
  assert.equal(osc52Policy(), "ask");
  offerOsc52("first", write);
  assert.equal(pendingOsc52()?.text, "first", "the chip has the text");
  assert.deepEqual(writes, [], "nothing is written before a decision");
  resolveOsc52(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(writes, [], "deny writes nothing");
  assert.equal(pendingOsc52(), null, "and clears the chip");

  offerOsc52("second", write);
  resolveOsc52(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(writes, ["second"], "allow writes exactly the program's text");

  setPref("s3.osc52", "allow");
  offerOsc52("third", write);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(writes, ["second", "third"], "the allow policy needs no chip");
  assert.equal(pendingOsc52(), null);

  setPref("s3.osc52", "deny");
  offerOsc52("fourth", write);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(writes, ["second", "third"], "the deny policy writes nothing");
  assert.equal(pendingOsc52(), null, "and shows no chip");
  assert.ok(requests.length >= 3, "the composer heard each waiting request");
  stop();
});

test("a clipboard write that fails is reported once and never retried", async () => {
  const errors: unknown[] = [];
  setPref("s3.osc52", "allow");
  offerOsc52("boom", () => Promise.reject(new Error("clipboard blocked")), (error) => errors.push(error));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(errors.length, 1);
  assert.match(String(errors[0]), /clipboard blocked/);
});

test("OSC 52 parsing refuses what cannot be a clipboard set", () => {
  assert.equal(parseOsc52("c;?INVALID").kind, "error");
  assert.equal(parseOsc52("c;").kind, "query");
  assert.equal(parseOsc52("c;c29tZQ==").kind, "set");
});
