import assert from "node:assert/strict";
import { test } from "node:test";
import { TerminalInputQueue, type InputItem } from "../src/lib/client/input-queue.ts";

const text = (value: string): InputItem => ({ kind: "text", text: value });
const keys = (...value: string[]): InputItem => ({ kind: "keys", keys: value });
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

function fixture(intervalMs = 40) {
  const sent: InputItem[] = [];
  const errors: string[] = [];
  let failNext: Error | null = null;
  let holdPromise: Promise<void> | null = null;
  const queue = new TerminalInputQueue(async (item) => {
    sent.push(item);
    if (failNext) { const error = failNext; failNext = null; throw error; }
    if (holdPromise) await holdPromise;
  }, { intervalMs, onError: (error) => errors.push(error.message) });
  return { queue, sent, errors, fail: (message: string) => { failNext = new Error(message); }, hold: () => {
    let release!: () => void;
    holdPromise = new Promise<void>((resolve) => { release = resolve; });
    return () => { holdPromise = null; release(); };
  } };
}

test("text typed inside the window leaves as one raw send; named keys follow in order", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { queue, sent } = fixture();
  queue.push(text("l"));
  queue.push(text("s"));
  queue.push(keys("enter"));
  queue.push(text("ec"));
  queue.push(keys("up", "enter"));
  t.mock.timers.tick(40);
  await tick();
  assert.deepEqual(sent, [text("ls"), keys("enter"), text("ec"), keys("up", "enter")]);
  queue.dispose();
});

test("default TUI coalescing waits 25 ms and sends adjacent text once", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: InputItem[] = [];
  const queue = new TerminalInputQueue(async (item) => { sent.push(item); });
  t.after(() => queue.dispose());
  queue.push(text("h"));
  t.mock.timers.tick(10);
  queue.push(text("v"));
  t.mock.timers.tick(14);
  assert.deepEqual(sent, []);
  t.mock.timers.tick(1);
  await tick();
  assert.deepEqual(sent, [text("hv")]);
});

test("while a send is in flight, later keys wait their turn and never overlap", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { queue, sent, hold } = fixture();
  const release = hold();
  queue.push(text("a"));
  t.mock.timers.tick(40);
  await tick();
  assert.deepEqual(sent, [text("a")]);
  queue.push(text("b"));
  queue.push(keys("ctrl+c"));
  t.mock.timers.tick(200);
  await tick();
  assert.deepEqual(sent, [text("a")], "nothing is sent until the first send settles");
  release();
  await tick();
  t.mock.timers.tick(1);
  await tick();
  await tick();
  assert.deepEqual(sent, [text("a"), text("b"), keys("ctrl+c")]);
  queue.dispose();
});

test("a failed send is reported once, drops the rest of that batch and later input still flows", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { queue, sent, errors, fail } = fixture();
  fail("pane gone");
  queue.push(text("lost"));
  queue.push(keys("enter"));
  t.mock.timers.tick(40);
  await tick();
  assert.deepEqual(sent, [text("lost")]);
  assert.deepEqual(errors, ["pane gone"]);
  queue.push(text("still works"));
  t.mock.timers.tick(40);
  await tick();
  assert.deepEqual(sent, [text("lost"), text("still works")]);
  queue.dispose();
  queue.push(text("after dispose"));
  t.mock.timers.tick(200);
  await tick();
  assert.equal(sent.length, 2);
});

test("failure drops unsent items including Enter queued during the failed send", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { promise, reject } = Promise.withResolvers<void>();
  const sent: InputItem[] = [];
  const errors: [string, number][] = [];
  const queue = new TerminalInputQueue(async (item) => {
    sent.push(item);
    if (sent.length === 1) await promise;
  }, { onError: (error, dropped) => errors.push([error.message, dropped]) });
  queue.push(text("first"));
  queue.push(keys("up"));
  t.mock.timers.tick(40);
  await tick();
  queue.push(keys("enter"));
  reject(new Error("write failed"));
  await tick();
  t.mock.timers.tick(40);
  await tick();
  assert.deepEqual(sent, [text("first")]);
  assert.deepEqual(errors, [["write failed", 2]]);
});

test("dispose before the 40 ms flush reports the queued items once", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { queue, sent, errors } = fixture();
  queue.push(text("a"));
  queue.push(text("b"));
  assert.equal(queue.dispose(), 1, "the merged text is one item");
  assert.equal(queue.dispose(), 0);
  t.mock.timers.tick(40);
  await tick();
  assert.deepEqual(sent, []);
  assert.match(errors.join("\n"), /dropped 1 queued item/);
  assert.equal(errors.length, 1);
});

test("dispose reports every unsent item without counting or interrupting the in-flight send", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { queue, sent, errors, hold } = fixture();
  const release = hold();
  queue.push(text("in flight"));
  queue.push(keys("up"));
  t.mock.timers.tick(40);
  await tick();
  const composer = assert.rejects(queue.enqueue(keys("enter")), /dropped 2 queued items/);
  assert.equal(queue.dispose(), 2);
  await composer;
  release();
  await tick();
  t.mock.timers.tick(40);
  await tick();
  assert.deepEqual(sent, [text("in flight")]);
  assert.deepEqual(errors, ["Terminal input closed — dropped 2 queued items"]);
});
