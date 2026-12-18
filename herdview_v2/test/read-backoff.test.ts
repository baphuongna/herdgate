import { deepStrictEqual, equal } from "node:assert/strict";
import { it } from "node:test";
import { ladder, next } from "../src/lib/client/read-backoff.ts";

it("failed reads double their delay up to thirty seconds", () => {
  const retry = ladder();
  deepStrictEqual(Array.from({ length: 9 }, () => retry.next()), [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000, 30_000]);
  equal(next(null), 1_000);
  equal(next(16_000), 30_000);
});

it("a reset starts a fresh ladder without affecting another reader", () => {
  const a = ladder();
  const b = ladder();
  a.next();
  a.next();
  b.next();
  a.reset();
  equal(a.next(), 1_000);
  equal(b.next(), 2_000);
});
