/*
 * Pacer and Outbox: the gate's pace. The refill is `Date.now()` math and the queue's timer is
 * `setTimeout`, so both run under `t.mock.timers` — no real waiting, no flakes.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_QUEUED_EVENTS, Outbox, Pacer, type AdapterPayloadLike } from "../adapter/pacer.ts";

const payload = (type: string): AdapterPayloadLike => ({ hv: 1, kind: "event", backend: "tui", type });

test("Pacer hands out `burst` tokens and then holds", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const pacer = new Pacer(1000, 3);
  assert.equal(pacer.waitMs(), 0); // a token is there now
  assert.equal(pacer.take(), true);
  assert.equal(pacer.take(), true);
  assert.equal(pacer.take(), true);
  assert.equal(pacer.take(), false); // the burst is spent
  assert.equal(pacer.waitMs(), 1); // 1000/s → one token per ms
});

test("Pacer refills at ratePerS and caps at burst", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const pacer = new Pacer(1000, 2);
  assert.equal(pacer.take(), true);
  assert.equal(pacer.take(), true);
  assert.equal(pacer.take(), false);
  t.mock.timers.tick(1); // exactly one token back
  assert.equal(pacer.take(), true);
  assert.equal(pacer.take(), false);
  t.mock.timers.tick(10_000); // ten seconds of refill — capped at the burst, not past it
  assert.equal(pacer.take(), true);
  assert.equal(pacer.take(), true);
  assert.equal(pacer.take(), false);
});

test("Pacer does not refill before a whole token is due", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const pacer = new Pacer(100, 1); // one token per 10 ms
  assert.equal(pacer.take(), true);
  t.mock.timers.tick(9);
  assert.equal(pacer.take(), false); // 0.9 of a token is not a token
  t.mock.timers.tick(1);
  assert.equal(pacer.take(), true);
});

test("Outbox sends what the pacer allows, in push order, and holds the rest", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: AdapterPayloadLike[] = [];
  const outbox = new Outbox((p) => { sent.push(p); }, new Pacer(2, 2)); // 2/s → 500 ms a token
  outbox.push(payload("a"));
  outbox.push(payload("b"));
  outbox.push(payload("c"));
  assert.deepEqual(sent.map((p) => p.type), ["a", "b"]); // the burst, in order
  assert.equal(outbox.pending, 1);
  t.mock.timers.tick(499); // not a whole token back yet → the queued payload stays queued
  assert.deepEqual(sent.map((p) => p.type), ["a", "b"]);
  t.mock.timers.tick(1); // the 500 ms timer fires with a token refilled
  assert.deepEqual(sent.map((p) => p.type), ["a", "b", "c"]);
  assert.equal(outbox.pending, 0);
});

test("Outbox paces a burst of many messages across refills", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: AdapterPayloadLike[] = [];
  const outbox = new Outbox((p) => { sent.push(p); }, new Pacer(10, 3)); // 10/s, burst 3
  for (let i = 0; i < 6; i++) outbox.push(payload(`m${i}`));
  assert.equal(sent.length, 3); // the burst goes out at once
  assert.equal(outbox.pending, 3);
  t.mock.timers.tick(1000); // a second of refill — the rest goes out in order
  assert.deepEqual(sent.map((p) => p.type), ["m0", "m1", "m2", "m3", "m4", "m5"]);
  assert.equal(outbox.pending, 0);
});

test("Outbox reattach carries the queue to the new send", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const first: AdapterPayloadLike[] = [];
  const second: AdapterPayloadLike[] = [];
  const outbox = new Outbox((p) => { first.push(p); }, new Pacer(2, 2));
  outbox.push(payload("one"));
  outbox.push(payload("two"));
  outbox.push(payload("three")); // queued behind the burst
  outbox.reattach((p) => { second.push(p); });
  t.mock.timers.tick(600);
  assert.deepEqual(first.map((p) => p.type), ["one", "two"]); // what already went out stays on the old send
  assert.deepEqual(second.map((p) => p.type), ["three"]); // the queue went on to the new one, not dropped
  assert.equal(outbox.pending, 0);
});

test("Outbox clear drops what is queued and stops the timer", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: AdapterPayloadLike[] = [];
  const outbox = new Outbox((p) => { sent.push(p); }, new Pacer(1, 1)); // one token, then 1000 ms each
  outbox.push(payload("first"));
  outbox.push(payload("second"));
  outbox.push(payload("third"));
  assert.deepEqual(sent.map((p) => p.type), ["first"]);
  assert.equal(outbox.pending, 2);
  outbox.clear();
  assert.equal(outbox.pending, 0);
  t.mock.timers.tick(10_000); // nothing queued, no timer left → nothing more is sent
  assert.deepEqual(sent.map((p) => p.type), ["first"]);
  outbox.push(payload("fourth")); // a cleared outbox still works afterwards
  assert.deepEqual(sent.map((p) => p.type), ["first", "fourth"]);
});

test("Outbox caps queued events and tells the device once with events_lost", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: AdapterPayloadLike[] = [];
  const outbox = new Outbox((p) => { sent.push(p); }, new Pacer(1000, 1)); // one a millisecond
  outbox.push(payload("e-first")); // goes out at once; the rest queue behind it
  const flood = MAX_QUEUED_EVENTS + 50;
  for (let i = 0; i < flood; i++) outbox.push(payload(`e${i}`));
  assert.ok(outbox.pending <= MAX_QUEUED_EVENTS + 1, `queue is bounded, pending ${outbox.pending}`);
  drain(t); // drain everything that is left
  const types = sent.map((p) => p.type);
  assert.equal(types[0], "e-first");
  assert.ok(types.includes("events_lost"), "the device is told events were lost");
  assert.equal(types.filter((type) => type === "events_lost").length, 1, "one marker per overflow, not one per drop");
  assert.equal(types.at(-1), `e${flood - 1}`, "the newest event is kept");
  assert.ok(!types.includes("e0"), "the oldest queued event is the one dropped");
});

test("Outbox overflow never drops rpc results or attach frames", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const sent: AdapterPayloadLike[] = [];
  const outbox = new Outbox((p) => { sent.push(p); }, new Pacer(1000, 1));
  outbox.push(payload("e-first"));
  outbox.push({ hv: 1, kind: "attach.data", terminal: "t1", seq: 0, chunk: "" });
  for (let i = 0; i < MAX_QUEUED_EVENTS + 50; i++) outbox.push(payload(`e${i}`));
  outbox.push({ hv: 1, kind: "rpc.result", id: "r1", ok: true, result: null });
  drain(t);
  const kinds = sent.map((p) => p.kind);
  assert.ok(kinds.includes("attach.data"), "attach data survives the overflow");
  assert.ok(kinds.includes("rpc.result"), "rpc results survive the overflow");
});

/** Mock timers chain one flush per fake millisecond; a single large tick does not run the chain. */
function drain(t: { mock: { timers: { tick(ms: number): void } } }): void {
  for (let i = 0; i < MAX_QUEUED_EVENTS + 100; i++) t.mock.timers.tick(1);
}
