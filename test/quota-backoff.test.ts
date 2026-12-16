import { statSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
import {
  WAIT_FLOOR_MS,
  assertNotRateLimited,
  backoffFilePath,
  decayRateLimit,
  rateLimitWait,
  recordRateLimit,
} from "../plugin/server/quota-backoff.mjs";
import { tmpdir } from "node:os";
import test, { type TestContext } from "node:test";
import { join } from "node:path";

function tempState(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-quota-backoff "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { home: join(dir, "home"), env: { HERDGATE_STATE_DIR: join(dir, "state") } };
}

test("floors step 5, 15, 30, 60 minutes and cap there", t => {
  const ctx = tempState(t);
  const now = 1_800_000_000_000;
  assert.deepEqual(WAIT_FLOOR_MS, [300_000, 900_000, 1_800_000, 3_600_000]);
  const waits = [];
  for (let i = 0; i < 5; i++) waits.push(recordRateLimit("claude", null, now, 0, ctx) - now);
  assert.equal(waits[0], 300_000);
  assert.equal(waits[1], 900_000);
  assert.equal(waits[2], 1_800_000);
  assert.equal(waits[3], 3_600_000);
  assert.equal(waits[4], 3_600_000);
  assert.equal(recordRateLimit("claude", "7200", now, 0, ctx) - now, 3_600_000);
});

test("jitter stays within one fifth and two minutes", t => {
  const ctx = tempState(t);
  const now = 1_800_000_000_000;
  assert.equal(recordRateLimit("a", null, now, 0, ctx) - now, 300_000);
  const half = recordRateLimit("b", null, now, 0.5, ctx) - now;
  assert.equal(half, 330_000);
  const most = recordRateLimit("c", null, now, 1, ctx) - now;
  assert.equal(most, 360_000);
  assert.ok(most - 300_000 <= Math.min(300_000 * 0.2, 120_000));
  const capped = recordRateLimit("d", "1800", now, 1, ctx) - now;
  assert.equal(capped, 1_800_000 + 120_000);
});

test("retry-after longer than the floor wins until the hour cap", t => {
  const ctx = tempState(t);
  const now = 1_800_000_000_000;
  assert.equal(recordRateLimit("claude", "500", now, 0, ctx) - now, 500_000);
  assert.equal(recordRateLimit("claude", "9000", now, 0, ctx) - now, 3_600_000);
  const date = new Date(now + 120_000).toUTCString();
  assert.equal(recordRateLimit("codex", date, now, 0, ctx) - now, 300_000);
});

test("wait persists across calls, blocks while active and releases after retryAt", t => {
  const ctx = tempState(t);
  const now = 1_800_000_000_000;
  const path = backoffFilePath(ctx.home, ctx.env);
  assert.equal(path, join(ctx.env.HERDGATE_STATE_DIR, "quota", "backoff.json"));
  const retryAt = recordRateLimit("claude", null, now, 0, ctx);
  const stored = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(stored.accounts.claude.strikes, 1);
  assert.equal(stored.accounts.claude.retryAt, retryAt);
  if (process.platform !== "win32") assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.throws(() => assertNotRateLimited("claude", now + 1, ctx), (error: Error & { retryAt?: number }) => {
    assert.equal(error.retryAt, retryAt);
    return true;
  });
  assert.equal(rateLimitWait("claude", retryAt, ctx), null);
  assert.doesNotThrow(() => assertNotRateLimited("claude", retryAt, ctx));
});

test("success decays one step; oscillation never goes below the first floor", t => {
  const ctx = tempState(t);
  const now = 1_800_000_000_000;
  recordRateLimit("claude", null, now, 0, ctx);
  recordRateLimit("claude", null, now, 0, ctx);
  recordRateLimit("claude", null, now, 0, ctx);
  assert.equal(recordRateLimit("claude", null, now, 0, ctx) - now, 3_600_000);
  decayRateLimit("claude", ctx);
  assert.equal(recordRateLimit("claude", null, now, 0, ctx) - now, 3_600_000);
  decayRateLimit("claude", ctx);
  decayRateLimit("claude", ctx);
  assert.equal(recordRateLimit("claude", null, now, 0, ctx) - now, 1_800_000);
  decayRateLimit("claude", ctx);
  decayRateLimit("claude", ctx);
  decayRateLimit("claude", ctx);
  const path = backoffFilePath(ctx.home, ctx.env);
  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")).accounts, {});
  const first = recordRateLimit("claude", null, now, 0, ctx) - now;
  decayRateLimit("claude", ctx);
  const second = recordRateLimit("claude", null, now, 0, ctx) - now;
  assert.equal(first, 300_000);
  assert.equal(second, 300_000);
  assert.ok(second >= WAIT_FLOOR_MS[0]);
});
