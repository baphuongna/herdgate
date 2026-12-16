/*
 * learn-10: the row hint's four states, and the 200 ms gate in front of `busy` (04-spec §5; decisions L9 and L10).
 *
 * node's type stripping reads `.ts` but not `.tsx`, so this run cannot render a component (the reason `hosts.ts` builds
 * its provider with `createElement`). The box is therefore split: what it *is* is `row-hint-model.ts` and is asserted
 * here slot by slot; that `row-hint.tsx` still draws exactly that is asserted by reading the component, as the kit's own
 * tests read the tree they gate.
 *
 * The timing is driven on `armHint`, the one timer `useDelayedFlag` uses, with node's fake timers: 199 ms says nothing,
 * 200 ms says "Restarting…", and a write that settles first says nothing at all.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import {
  HINT_BOX, HINT_RESERVED, HINT_SLOTS, hintBox,
} from "../src/ui/settings/row-hint-model.ts";
import {
  HINT_DELAY_MS, armHint, failRun, hintOf, idleRun, pendingHint, settleRun, startRun, type RowHintView,
} from "../src/ui/settings/machine/hint-state.ts";

const plain: RowHintView = { status: null, text: "Dial this machine again", retry: false };
const busy: RowHintView = { status: "busy", text: "Restarting…", retry: false };
const pending: RowHintView = pendingHint("Reading the backends…");
const failed: RowHintView = { status: "error", text: "No answer from this machine", retry: true };

test("the four states are one box: the same three slots in the same order, and the same reserved line", () => {
  for (const [name, view] of Object.entries({ plain, busy, pending, failed })) {
    const box = hintBox(view);
    assert.deepEqual(box.slots, HINT_SLOTS, `${name}: lead, words, one action — in that order`);
    assert.deepEqual([...box.slots], ["lead", "text", "action"]);
    assert.equal(box.reserve, true, `${name}: the line is held`);
    assert.ok(box.className.includes(HINT_RESERVED), `${name}: the reserving class is on the box`);
    assert.ok(box.className.includes(HINT_BOX), `${name}: the same box, whatever it says`);
  }
  // The state is on the element, so a reader (and a suite) can name it without reading the words.
  assert.deepEqual([plain, busy, pending, failed].map((view) => hintBox(view).status), ["plain", "busy", "pending", "error"]);
});

test("`error` offers exactly one action; no other state offers any", () => {
  assert.equal(hintBox(failed).actions, 1, "one Retry, never two");
  assert.equal(hintBox({ status: "error", text: "No answer", retry: false }).actions, 0, "an error with no retry has no button");
  assert.equal(hintBox(busy).actions, 0);
  assert.equal(hintBox(pending).actions, 0);
  assert.equal(hintBox(plain).actions, 0);
});

test("a row with neither a hint nor a state keeps today's height: the box is drawn, the line is not reserved", () => {
  const empty = hintBox({ status: null, text: "", retry: false });
  assert.equal(empty.reserve, false, "the 30-odd rows that never say anything do not grow a line each");
  assert.equal(empty.className, HINT_BOX);
  assert.deepEqual(empty.slots, HINT_SLOTS, "one DOM order everywhere, whatever a row has to say");
});

test("the component draws the model: three slots in that order, the reserved class from the model, one action", () => {
  const source = readFileSync(new URL("../src/ui/settings/row-hint.tsx", import.meta.url), "utf8");
  const at = HINT_SLOTS.map((slot) => source.indexOf(`data-slot="${slot}"`));
  assert.ok(at.every((index) => index > 0), `every slot is drawn: ${HINT_SLOTS.join(", ")}`);
  assert.ok(at[0]! < at[1]! && at[1]! < at[2]!, "drawn in the model's order");
  assert.match(source, /className=\{box\.className\}/, "the class list comes from the model, not from a literal here");
  assert.match(source, /data-status=\{box\.status\}/, "the state comes from the model too");
  assert.match(source, /box\.actions === 1/, "the action is drawn only where the model allows one");
  assert.match(source, /t\("common\.retry"\)/, "the one action is translated, never a literal");
});

test("`busy` shows only after 200 ms: the control is disabled at once, the word lands a fifth of a second later", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const T0 = 1_000_000;
    const labels = { busy: "Restarting…", done: "Bridge restarted" };
    let shown = false;
    const run = startRun(T0);
    const cancel = armHint(run, () => { shown = true; }, { now: T0 });
    assert.equal(run.phase, "running", "the phase is running at t=0, which is what disables the control");
    mock.timers.tick(HINT_DELAY_MS - 1);
    assert.equal(shown, false, "199 ms: nothing is said");
    assert.deepEqual(hintOf(run, labels, shown), { status: null, text: "", retry: false });
    mock.timers.tick(1);
    assert.equal(shown, true, "200 ms: the word lands");
    assert.deepEqual(hintOf(run, labels, shown), { status: "busy", text: "Restarting…", retry: false });
    cancel();

    // A write that settles inside 200 ms shows nothing at all: the timer is cancelled, not fired late.
    shown = false;
    const fast = armHint(startRun(T0), () => { shown = true; }, { now: T0 });
    fast();
    mock.timers.tick(1_000);
    assert.equal(shown, false, "a fast write never flashes a word");
    // A run already past the gate when it is armed says so at once (a re-render after the fact).
    let immediate = false;
    armHint(startRun(T0), () => { immediate = true; }, { now: T0 + 500 });
    assert.equal(immediate, true);
  } finally {
    mock.timers.reset();
  }
});

test("the result line is a verb only after the write answered, and a failure keeps the machine's words", () => {
  const labels = { busy: "Restarting…", done: "Bridge restarted" };
  const running = startRun(1_000);
  assert.deepEqual(hintOf(idleRun(), labels, false), { status: null, text: "", retry: false }, "nothing before the press");
  assert.deepEqual(hintOf(settleRun(running), labels, false), { status: null, text: "Bridge restarted", retry: false });
  assert.deepEqual(hintOf(failRun(running, "No answer from this machine"), labels, true), {
    status: "error", text: "No answer from this machine", retry: true,
  });
  // A settled run cannot be failed or settled again: the first outcome is the outcome.
  assert.equal(failRun(settleRun(running), "late").phase, "done");
  assert.equal(settleRun(failRun(running, "early")).phase, "failed");
  assert.equal(HINT_DELAY_MS, 200, "L9's number, in one place");
});
