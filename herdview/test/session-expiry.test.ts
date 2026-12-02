// S3c — session-expiry.ts: when the operator banner shows, what it counts, and what the endpoint's
// JSON is worth. Pure; the operator's ≤ 2 h lifetime itself is a server decision this never touches.
import assert from "node:assert/strict";
import { test } from "node:test";
import { expiryView, parseExpiry, SESSION_URGENT_MS, SESSION_WARN_MS } from "../src/lib/client/session-expiry.ts";

const minute = 60_000;

test("the banner appears inside the last ten minutes and counts whole minutes up", () => {
  const at = 0;
  assert.deepEqual(expiryView(at, null), { phase: "off", minutes: 0 }, "an unknown expiry shows nothing");
  assert.deepEqual(expiryView(at, 20 * minute), { phase: "off", minutes: 0 }, "twenty minutes left is quiet");
  assert.deepEqual(expiryView(at, 10 * minute + 1), { phase: "off", minutes: 0 }, "one millisecond past the gate is still quiet");
  assert.deepEqual(expiryView(at, 10 * minute), { phase: "warn", minutes: 10 }, "exactly ten minutes warns");
  assert.deepEqual(expiryView(at, 10 * minute - 1_000), { phase: "warn", minutes: 10 }, "the last second of the tenth minute rounds up, never down");
  assert.deepEqual(expiryView(at, 5 * minute), { phase: "warn", minutes: 5 });
  assert.deepEqual(expiryView(at, 90_000), { phase: "warn", minutes: 2 }, "ninety seconds still reads in minutes");
});

test("inside the last minute the tone changes and never reads zero", () => {
  assert.deepEqual(expiryView(0, 61_000), { phase: "warn", minutes: 2 });
  assert.deepEqual(expiryView(0, SESSION_URGENT_MS), { phase: "urgent", minutes: 1 }, "exactly one minute is urgent");
  assert.deepEqual(expiryView(0, 30_000), { phase: "urgent", minutes: 1 }, "seconds left still say one minute");
  assert.deepEqual(expiryView(0, 1), { phase: "urgent", minutes: 1 });
  assert.deepEqual(expiryView(0, 0), { phase: "off", minutes: 0 }, "the server 410s itself at the end; no countdown remains");
  assert.deepEqual(expiryView(0, -5_000), { phase: "off", minutes: 0 });
  assert.ok(SESSION_WARN_MS === 10 * minute && SESSION_URGENT_MS === minute, "the gates are the blueprint's 10 min and 1 min");
});

test("the endpoint's JSON is an epoch, or nothing usable", () => {
  const at = parseExpiry({ expiresAt: "2026-12-01T12:00:00.000Z" });
  assert.equal(at, Date.parse("2026-12-01T12:00:00.000Z"));
  assert.equal(parseExpiry({ expiresAt: "not a date" }), null);
  assert.equal(parseExpiry({}), null);
  assert.equal(parseExpiry({ expiresAt: 123 }), null, "a number is not the endpoint's shape");
  assert.equal(parseExpiry(null), null);
});
