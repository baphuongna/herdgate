// S3c — session-expiry.ts: when the operator banner shows, what it counts, and what the endpoint's
// JSON is worth. Pure; the operator's ≤ 2 h lifetime itself is a server decision this never touches.
import assert from "node:assert/strict";
import { test } from "node:test";
import { expiryView, parseExpiry, readShareExpiry, shareExpired, SESSION_URGENT_MS, SESSION_WARN_MS } from "../src/lib/client/session-expiry.ts";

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

test("expiry reader distinguishes absence, failure and expired sessions", async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const reply = (response: Response) => { globalThis.fetch = async () => response; };
  reply(new Response(null, { status: 204 }));
  assert.deepEqual(await readShareExpiry(), { kind: "none" });
  reply(new Response(null, { status: 404 }));
  assert.deepEqual(await readShareExpiry(), { kind: "none" });
  for (const status of [401, 410]) {
    reply(new Response(null, { status }));
    const result = await readShareExpiry();
    assert.deepEqual(result, { kind: "unreadable", why: "expired" });
    assert.equal(shareExpired(result, 0), true);
  }
  reply(Response.json({ expiresAt: "2026-12-01T12:00:00.000Z" }));
  const at = Date.parse("2026-12-01T12:00:00.000Z");
  assert.deepEqual(await readShareExpiry(), { kind: "at", at });
  assert.equal(shareExpired({ kind: "at", at }, at - 1), false);
  assert.equal(shareExpired({ kind: "at", at }, at), true);
  reply(new Response("<html></html>", { headers: { "content-type": "text/html; charset=utf-8" } }));
  assert.deepEqual(await readShareExpiry(), { kind: "none" }, "dev server SPA fallback");
  reply(new Response("bad json"));
  assert.deepEqual(await readShareExpiry(), { kind: "unreadable", why: "json" });
  reply(new Response(null, { status: 500 }));
  assert.deepEqual(await readShareExpiry(), { kind: "unreadable", why: "http" });
  globalThis.fetch = async () => { throw new Error("offline"); };
  assert.deepEqual(await readShareExpiry(), { kind: "unreadable", why: "network" });
});

test("the resident response is a shared window without an expiry banner or lock", async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => Response.json({ resident: true, expiresAt: null });
  const result = await readShareExpiry();
  assert.deepEqual(result, { kind: "resident" });
  assert.equal(shareExpired(result, 0), false);
  assert.deepEqual(expiryView(0, null), { phase: "off", minutes: 0 });
});

test("a resident answer that still names a deadline is read as that deadline — a stated expiry is never ignored", async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => Response.json({ resident: true, expiresAt: "2026-12-08T00:00:00.000Z" });
  assert.deepEqual(await readShareExpiry(), { kind: "at", at: Date.parse("2026-12-08T00:00:00.000Z") });
});

test("the endpoint's JSON is an epoch, or nothing usable", () => {
  const at = parseExpiry({ expiresAt: "2026-12-01T12:00:00.000Z" });
  assert.equal(at, Date.parse("2026-12-01T12:00:00.000Z"));
  assert.equal(parseExpiry({ expiresAt: "not a date" }), null);
  assert.equal(parseExpiry({}), null);
  assert.equal(parseExpiry({ expiresAt: 123 }), null, "a number is not the endpoint's shape");
  assert.equal(parseExpiry(null), null);
});
