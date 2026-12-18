// learn-orca-paseo-4 ticket 03 (round 2): the one layer stack (`src/lib/client/layer-stack.ts`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createLayerStack } from "../src/lib/client/layer-stack.ts";

test("one target at a time: opening a second layer closes the first through its owner; the same target again is not a change", () => {
  const stack = createLayerStack();
  const closed: string[] = [];
  assert.deepEqual(stack.state, { target: null, revision: 0 });
  const drawer = stack.open("drawer", () => { closed.push("drawer"); });
  assert.equal(stack.state.target, "drawer");
  assert.equal(stack.state.revision, 1);
  stack.open("drawer", () => { closed.push("drawer-again"); });
  assert.equal(stack.state.revision, 1, "the same target: no new revision");
  const palette = stack.open("palette", () => { closed.push("palette"); });
  assert.deepEqual(closed, ["drawer-again"], "the drawer was closed by its latest callback");
  assert.equal(stack.state.target, "palette");
  assert.equal(stack.state.revision, 2);
  drawer.release();
  assert.equal(stack.state.target, "palette", "a replaced member's late release changes nothing");
  palette.release();
  assert.deepEqual(stack.state, { target: null, revision: 3 });
});

test("back closes the open layer through its owner and says whether there was one", () => {
  const stack = createLayerStack();
  assert.equal(stack.back(), false, "nothing open");
  let closes = 0;
  const member = stack.open("chat-sheet", () => { closes += 1; });
  assert.equal(stack.back(), true);
  assert.equal(closes, 1);
  member.release();
  assert.equal(stack.state.target, null);
});

test("a subscriber hears every change; an owner closing itself empties the stack", () => {
  const stack = createLayerStack();
  const seen: Array<string | null> = [];
  const stop = stack.subscribe(() => { seen.push(stack.state.target); });
  const member = stack.open("new", () => {});
  member.release();
  assert.deepEqual(seen, ["new", null]);
  stop();
  stack.open("reading", () => {});
  assert.deepEqual(seen, ["new", null], "unsubscribed: hears nothing more");
});
