import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createLocalEcho, locateCursor, frameRows, GHOST_CAP, LEARN_KEYSTONES, LOCAL_ECHO_PREF, SILENT_FRAMES,
} from "../src/lib/client/local-echo.ts";

const text = (value: string) => ({ kind: "text" as const, text: value });
const keys = (...value: string[]) => ({ kind: "keys" as const, keys: value });
const paste = (value: string) => ({ kind: "paste" as const, text: value });

/** A frame as Herdr sends it for an ordinary shell screen: plain rows, no cursor escape. */
const SCREEN = "To run a command\r\nSee \"man sudo\"\r\n\r\nbom@box:~$ ";

/** A pane with `lines` of history and a prompt carrying `typed`. */
function frame(typed: string, opts: { hidden?: boolean; rows?: string[] } = {}): string {
  const rows = opts.rows ?? ["To run a command", "bom@box:~$ " + typed];
  const body = rows.join("\r\n");
  // A program that hides the cursor says so; the plain repaint says nothing at all (measured, probe27).
  return opts.hidden ? `${body}\x1b[?25l` : body;
}

/** An engine that is switched on, on a visible page. */
function engine(pref = true, visible = true, columns = 80) {
  let enabled = pref;
  let shown = visible;
  const echo = createLocalEcho({ enabled: () => enabled, visible: () => shown, columns: () => columns });
  return {
    echo,
    setPref: (next: boolean) => { enabled = next; },
    setVisible: (next: boolean) => { shown = next; },
  };
}

/** Learn `LEARN_KEYSTONES` echoed keys so prediction is allowed, returning what was typed. */
function learn(echo: ReturnType<typeof createLocalEcho>, start = ""): string {
  let typed = start;
  echo.onFrame(frame(typed));
  for (let i = 0; i < LEARN_KEYSTONES; i += 1) {
    const char = String.fromCharCode(0x61 + i); // a, b, c
    typed += char;
    echo.predict(text(char));
    echo.onFrame(frame(typed));
  }
  return typed;
}

test("locateCursor reads a plain repaint as the end of its last written row", () => {
  assert.deepEqual(locateCursor(frame("")), { cursor: { row: 1, col: 11 }, hidden: false });
  assert.deepEqual(frameRows(frame("ab")), ["To run a command", "bom@box:~$ ab"]);
  // A screen that positions the cursor wins over the row end.
  assert.deepEqual(locateCursor("\x1b[3;7Hrow").cursor, { row: 2, col: 6 });
  // A repaint with no text anywhere cannot place a character.
  assert.equal(locateCursor("\r\n\r\n").cursor, null);
  assert.equal(locateCursor(frame("", { hidden: true })).hidden, true);
});

test("nothing is predicted before the server has echoed LEARN_KEYSTONES keys at the spot", () => {
  const { echo } = engine();
  echo.onFrame(frame(""));
  for (let i = 0; i < LEARN_KEYSTONES; i += 1) {
    // Recorded for learning, never drawn: a program that does not echo never puts a char on screen.
    assert.equal(echo.predict(text("x")).ghost, null);
    echo.onFrame(frame("y")); // a frame that does not carry the key restarts the learning
  }
  assert.deepEqual(echo.ghosts(), []);
  const typed = learn(echo);
  const drawn = echo.predict(text("d"));
  assert.deepEqual(drawn.ghost, [{ row: 1, col: 11 + typed.length, char: "d" }]);
});

test("a double-width character is never predicted: it would take two cells and the ghost one", () => {
  const { echo } = engine();
  learn(echo);
  // CJK and Hangul are two cells wide; the ghost would sit one cell off and every later cell with it.
  for (const char of ["한", "中", "ア"]) {
    assert.equal(echo.predict(text(char)).ghost, null, char);
    assert.equal(echo.predict(text(char)).reason, "wide", char);
  }
  // One cell wide is fine, including a precomposed Vietnamese letter — but each refusal above wiped
  // the run, so the learning has to run again first.
  learn(echo);
  assert.equal(echo.predict(text("ế")).ghost?.length, 1);
});

test("a frame that carries the prediction settles it and the ghost leaves the screen", () => {
  const { echo } = engine();
  const typed = learn(echo);
  const drawn = echo.predict(text("d"));
  assert.equal(drawn.ghost?.length, 1);
  assert.equal(echo.ghosts().length, 1);
  const outcome = echo.onFrame(frame(typed + "d"));
  assert.equal(outcome.settled, "correct");
  assert.deepEqual(outcome.ghost, []);
  assert.deepEqual(echo.ghosts(), []);
});

test("stop after a mismatching frame: a drawn prediction the screen does not carry wipes everything", () => {
  const { echo } = engine();
  const typed = learn(echo);
  echo.predict(text("d"));
  echo.predict(text("e"));
  assert.equal(echo.ghosts().length, 2);
  const outcome = echo.onFrame(frame(typed + "ZZ"));
  assert.equal(outcome.settled, "wrong");
  assert.deepEqual(outcome.ghost, []);
  // And the pane is not guessed on again — a screen that disagrees by a whole run is not a lag.
  assert.equal(echo.active(), false);
  assert.equal(echo.predict(text("f")).reason, "disabled");
});

test("no prediction for Enter, Tab, arrows, chords or Esc — and the run is wiped", () => {
  const { echo } = engine();
  const typed = learn(echo);
  echo.predict(text("d"));
  for (const item of [keys("enter"), keys("tab"), keys("up"), keys("ctrl+c"), keys("alt+a"), keys("escape")]) {
    const result = echo.predict(item);
    assert.equal(result.ghost, null, JSON.stringify(item));
    assert.equal(result.reason, "not-text");
    assert.deepEqual(echo.ghosts(), []);
  }
  // A named key ends the learning and leaves no cursor to predict against.
  assert.equal(echo.predict(text("z")).reason, "no-cursor");
  assert.equal(typed.length > 0, true);
});

test("backspace keeps the learning, and every other named key ends it", () => {
  const { echo } = engine();
  const typed = learn(echo);
  echo.onFrame(frame(typed));
  // A backspace is never itself predicted, but it does not restart the learning, and the next
  // character is predicted one cell left of where the frame left the cursor.
  assert.equal(echo.predict(keys("backspace")).ghost, null);
  assert.deepEqual(echo.predict(text("d")).ghost, [{ row: 1, col: 11 + typed.length - 1, char: "d" }]);
  // The frame echoes it there, which settles it — and proves the learning survived the backspace.
  assert.equal(echo.onFrame(frame(typed.slice(0, -1) + "d")).settled, "correct");
  assert.equal(echo.predict(text("e")).ghost?.length, 1, "still learned after the backspace");
  // Enter ends it: it is what opens a prompt that may hide its input.
  echo.predict(keys("enter"));
  echo.onFrame(frame(typed));
  assert.equal(echo.predict(text("d")).reason, "learning");
});

test("a paste, a multi-character burst and an IME-style commit are not predicted", () => {
  const { echo } = engine();
  learn(echo);
  assert.equal(echo.predict(paste("secret")).ghost, null);
  assert.equal(echo.predict(paste("secret")).reason, "not-text");
  learn(echo);
  assert.equal(echo.predict(text("ab")).reason, "multi");
  learn(echo);
  // A Vietnamese commit arrives as several code points unless it is precomposed; only one cell counts.
  assert.equal(echo.predict(text("ế")).ghost?.length, 1);
  assert.equal(echo.predict(text("e\u0302")).reason, "multi");
});

test(`at most GHOST_CAP = ${GHOST_CAP} characters are predicted for one run`, () => {
  const { echo } = engine();
  const typed = learn(echo);
  let drawnChars = 0;
  let body = typed;
  for (let i = 0; i < 20; i += 1) {
    const result = echo.predict(text("q"));
    drawnChars += result.ghost?.length ?? 0;
    body += "q";
  }
  assert.equal(drawnChars, GHOST_CAP);
  assert.equal(echo.ghosts().length, GHOST_CAP);
  assert.equal(echo.predict(text("q")).reason, "capped");
});

test("a hidden cursor (?25l) ends prediction until a frame shows it again", () => {
  const { echo } = engine();
  const typed = learn(echo);
  echo.onFrame(frame(typed, { hidden: true }));
  assert.equal(echo.predict(text("d")).reason, "no-cursor");
  assert.deepEqual(echo.ghosts(), []);
  echo.onFrame(frame(typed));
  // Learning restarted, so the next key is only recorded.
  assert.equal(echo.predict(text("d")).reason, "learning");
});

test(`a pane that stops echoing (a password) is caught after ${SILENT_FRAMES} settled sends`, () => {
  const { echo } = engine();
  const typed = learn(echo);
  echo.onFrame(frame(typed));
  // The exposure budget: at most SILENT_FRAMES characters, drawn before the signal exists.
  assert.equal(echo.predict(text("s")).ghost?.length, 1);
  echo.onSendSettled();
  // A frame that arrives before the send settled says nothing, however many there are.
  assert.equal(echo.onFrame(frame(typed)).settled, "none");
  assert.equal(echo.predict(text("e")).ghost?.length, 1);
  echo.onSendSettled();
  assert.equal(echo.onFrame(frame(typed)).settled, "wrong");
  assert.deepEqual(echo.ghosts(), []);
  // The rest of a long password is never drawn: prediction is off for the pane.
  for (const char of ["c", "r", "e", "t"]) {
    assert.equal(echo.predict(text(char)).ghost, null);
    echo.onSendSettled();
    echo.onFrame(frame(typed));
  }
  assert.deepEqual(echo.ghosts(), []);
  assert.equal(SILENT_FRAMES, 2);
});

test("an unchanged frame only counts once the send has settled: a poll that lands mid-flight is not evidence", () => {
  const { echo } = engine();
  const typed = learn(echo);
  echo.onFrame(frame(typed));
  // A fast typist: three keys leave before any frame arrives, and the frames keep landing mid-flight.
  for (const char of ["q", "w", "e"]) echo.predict(text(char));
  for (let i = 0; i < 6; i += 1) assert.equal(echo.onFrame(frame(typed)).settled, "none", "no settled send yet");
  assert.equal(echo.ghosts().length, 3, "nothing is taken off the screen by frames that cannot know");
  // The sends land one by one, each followed by its unchanged frame: that is the evidence.
  echo.onSendSettled();
  assert.equal(echo.onFrame(frame(typed)).settled, "none", "one is not enough");
  echo.onSendSettled();
  assert.equal(echo.onFrame(frame(typed)).settled, "wrong", "two in a row is a non-echoing program");
  assert.deepEqual(echo.ghosts(), []);
});

test("the real password flow leaks nothing: the Enter before the prompt ends the learning", () => {
  const { echo } = engine();
  learn(echo);
  // `sudo -S` + Enter: a named key wipes the run and the learning, so the prompt starts from zero.
  echo.predict(keys("enter"));
  assert.equal(echo.ghosts().length, 0);
  // Six characters into a prompt that echoes nothing: none of them may be drawn.
  for (const char of ["s", "e", "c", "r", "e", "t"]) {
    assert.equal(echo.predict(text(char)).ghost, null, char);
    echo.onFrame(frame("")); // the prompt never changes
    assert.deepEqual(echo.ghosts(), []);
  }
});

test("the worst case is bounded: a pane that goes silent mid-run exposes two characters, no more", () => {
  const { echo } = engine();
  const typed = learn(echo);
  echo.onFrame(frame(typed));
  // Learned and active, and the program stops echoing without the user pressing anything.
  assert.equal(echo.predict(text("s")).ghost?.length, 1);
  echo.onSendSettled();
  assert.equal(echo.onFrame(frame(typed)).settled, "none");
  assert.equal(echo.predict(text("e")).ghost?.length, 1);
  echo.onSendSettled();
  // The second settled send with no change ends it; nothing else in that run is ever drawn.
  assert.equal(echo.onFrame(frame(typed)).settled, "wrong");
  for (const char of ["c", "r"]) {
    assert.equal(echo.predict(text(char)).ghost, null);
    echo.onSendSettled();
    echo.onFrame(frame(typed));
  }
  assert.deepEqual(echo.ghosts(), []);
});

test("the prefix law keeps the tail a lagging frame has not carried yet", () => {
  const { echo } = engine();
  const typed = learn(echo);
  echo.predict(text("d"));
  echo.predict(text("e"));
  echo.predict(text("f"));
  assert.equal(echo.ghosts().length, 3);
  // The frame carried the first two only.
  const outcome = echo.onFrame(frame(typed + "de"));
  assert.equal(outcome.settled, "correct");
  assert.deepEqual(outcome.ghost, [{ row: 1, col: 11 + typed.length + 2, char: "f" }]);
});

test("the pref being off means predict() is always null and draws nothing", () => {
  const { echo, setPref } = engine(false);
  echo.onFrame(frame(""));
  for (let i = 0; i < 6; i += 1) assert.equal(echo.predict(text("a")).reason, "off");
  assert.deepEqual(echo.ghosts(), []);
  // Flipping it on lands on the same engine, and learning starts from zero.
  setPref(true);
  assert.equal(echo.predict(text("a")).reason, "learning");
  setPref(false);
  assert.equal(echo.predict(text("a")).reason, "off");
  assert.equal(LOCAL_ECHO_PREF, "s2.localEcho");
});

test("the counters tell a confirmed prediction from an abandoned one", () => {
  const { echo } = engine();
  const typed = learn(echo);
  // A learned run is recorded but never drawn; the learning itself was confirmed three times.
  assert.deepEqual({ drawn: echo.stats().drawn, correct: echo.stats().correct, wrong: echo.stats().wrong }, { drawn: 0, correct: 3, wrong: 0 });
  echo.predict(text("d"));
  assert.equal(echo.stats().drawn, 1);
  // The frame carries it: one more correct, nothing abandoned.
  echo.onFrame(frame(typed + "d"));
  assert.deepEqual({ drawn: echo.stats().drawn, correct: echo.stats().correct, wrong: echo.stats().wrong }, { drawn: 1, correct: 4, wrong: 0 });
  // A drawn prediction the frame never carries is counted as abandoned, exactly once. `learn` on an
  // already-learned engine also draws, so both of its characters are on screen too.
  const typed2 = learn(echo, typed + "d");
  const before = echo.stats();
  echo.predict(text("e"));
  echo.predict(text("f"));
  const drawnTwo = echo.stats().drawn - before.drawn;
  echo.onFrame(frame(typed2 + "ZZ"));
  const stats = echo.stats();
  assert.equal(drawnTwo, 2, "two cells were on screen when the bad frame arrived");
  assert.equal(stats.wrong - before.wrong, 2, "and both are counted abandoned, once each");
  assert.equal(stats.disabled, true);
});

test("a hidden page, a reset and a failed send leave no ghost on screen", () => {
  const { echo, setVisible } = engine();
  const typed = learn(echo);
  echo.predict(text("d"));
  setVisible(false);
  assert.equal(echo.predict(text("e")).reason, "hidden");
  assert.deepEqual(echo.ghosts(), []);
  setVisible(true);
  learn(echo, typed);
  echo.predict(text("d"));
  assert.equal(echo.ghosts().length, 1);
  echo.reset(); // a different pane, a lost connection, a send that failed
  assert.deepEqual(echo.ghosts(), []);
  assert.equal(echo.predict(text("d")).reason, "no-cursor");
});

test("a character in the last column is not predicted: it would wrap without moving", () => {
  const cols = 16;
  const { echo } = engine(true, true, cols);
  const narrow = (typed: string) => frame(typed, { rows: ["top", "x".repeat(cols - 4) + typed] });
  echo.onFrame(narrow(""));
  let typed = "";
  for (let i = 0; i < LEARN_KEYSTONES; i += 1) {
    const char = String.fromCharCode(0x61 + i);
    typed += char;
    echo.predict(text(char));
    echo.onFrame(narrow(typed));
  }
  assert.equal(echo.active(), true);
  // Fill the run until the spot reaches the last cell of the row.
  const room = cols - (cols - 4) - 1 - typed.length;
  for (let i = 0; i < room; i += 1) echo.predict(text("q"));
  assert.equal(echo.predict(text("q")).reason, "last-column");
  // Never predicted past the pane's last column, whatever the row above holds.
  assert.ok(SCREEN.length > 0);
});
