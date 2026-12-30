import assert from "node:assert/strict";
import test from "node:test";
import { HELD_MAX_BYTES, HELLO_TIMEOUT_MS, PAIR_ANSWER_MS, SEND_PAUSE_BYTES, STALL_MS } from "../src/protocol/index.ts";
import { CLOUD_TUNABLES, resolveTunables } from "../src/cloud/tunables.ts";

// Architecture review ticket 02, box 2: the test seams and tunables are one nested object (`CloudConfig.tunables`,
// resolved into `CloudTunables`) with a documented default (`CLOUD_TUNABLES`), and `CloudConfig` keeps its flat
// fields. The environment is mapped onto the config in main.ts alone.
const cfg = (extra: Record<string, unknown> = {}) => ({ accounts: [], ...extra });

test("the tunables' default is CLOUD_TUNABLES, and it is frozen", () => {
  assert.ok(Object.isFrozen(CLOUD_TUNABLES));
  assert.ok(Object.isFrozen(CLOUD_TUNABLES.logBudget));
  assert.ok(Object.isFrozen(CLOUD_TUNABLES.sshTunnelLimits));
  assert.equal(CLOUD_TUNABLES.helloTimeoutMs, HELLO_TIMEOUT_MS);
  assert.equal(CLOUD_TUNABLES.stallMs, STALL_MS);
  assert.equal(CLOUD_TUNABLES.sendPauseBytes, SEND_PAUSE_BYTES);
  assert.equal(CLOUD_TUNABLES.heldMaxBytes, HELD_MAX_BYTES);
  assert.equal(CLOUD_TUNABLES.pairAnswerMs, PAIR_ANSWER_MS);
  assert.deepEqual(resolveTunables(cfg()), CLOUD_TUNABLES);
});

test("CloudConfig.tunables sets the tunables as one object, field by field", () => {
  const t = resolveTunables(cfg({
    tunables: {
      helloTimeoutMs: 123,
      keyChallengeTtlMs: 456,
      logBudget: { lines: 5, windowMs: 1_000 },
      sshTunnelLimits: { perKey: 2 },
    },
  }));
  assert.equal(t.helloTimeoutMs, 123);
  assert.equal(t.keyChallengeTtlMs, 456);
  assert.equal(t.heartbeatMs, CLOUD_TUNABLES.heartbeatMs);
  assert.deepEqual(t.logBudget, { lines: 5, windowMs: 1_000 });
  assert.deepEqual(t.sshTunnelLimits, { perKey: 2, total: CLOUD_TUNABLES.sshTunnelLimits.total });
});

test("a flat CloudConfig field still works and wins over the nested object", () => {
  const t = resolveTunables(cfg({
    heartbeatMs: 111,
    proposerIdleMs: 22,
    logBudget: { lines: 9, windowMs: 2_000 },
    sshTunnelLimits: { total: 10 },
    tunables: { heartbeatMs: 999, proposerIdleMs: 7, pairOfferTtlMs: 55, logBudget: { lines: 1, windowMs: 500 }, sshTunnelLimits: { perKey: 3, total: 4 } },
  }));
  assert.equal(t.heartbeatMs, 111); // flat wins
  assert.equal(t.proposerIdleMs, 22); // flat wins
  assert.equal(t.pairOfferTtlMs, 55); // nested, no flat
  assert.deepEqual(t.logBudget, { lines: 9, windowMs: 2_000 }); // top-level place read field by field
  assert.deepEqual(t.sshTunnelLimits, { perKey: 3, total: 10 }); // nested perKey, top-level total
});

test("resolving the tunables reads no environment variable (main.ts maps it)", () => {
  const before = process.env.HERDGATE_STALL_MS;
  process.env.HERDGATE_STALL_MS = "7777";
  try {
    assert.equal(resolveTunables(cfg()).stallMs, STALL_MS);
    assert.equal(resolveTunables(cfg({ tunables: { stallMs: 42 } })).stallMs, 42);
  } finally {
    if (before === undefined) delete process.env.HERDGATE_STALL_MS;
    else process.env.HERDGATE_STALL_MS = before;
  }
});
