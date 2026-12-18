import { test } from "node:test";
import assert from "node:assert/strict";
import { Limiter } from "./limiter.ts";

const limit = { rate: 2, burst: 3 };
const start = 1_000;

test("a burst passes, then it is full", () => {
  const limiter = new Limiter(limit, start);
  assert.equal(limiter.take(start), true);
  assert.equal(limiter.take(start), true);
  assert.equal(limiter.take(start), true);
  assert.equal(limiter.take(start), false);
});

test("tokens come back with time", () => {
  const limiter = new Limiter(limit, start);
  for (let i = 0; i < 3; i++) limiter.take(start);
  assert.equal(limiter.take(start + 250), false);
  assert.equal(limiter.take(start + 500), true);
});

test("it never holds more than a burst", () => {
  const limiter = new Limiter(limit, start);
  const later = start + 60_000;
  for (let i = 0; i < 3; i++) limiter.take(later);
  assert.equal(limiter.take(later), false);
});

test("it says how long to wait", () => {
  const limiter = new Limiter(limit, start);
  for (let i = 0; i < 3; i++) limiter.take(start);
  assert.equal(limiter.retryAfter(), 0.5);
});
