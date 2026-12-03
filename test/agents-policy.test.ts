import assert from "node:assert/strict";
import test from "node:test";
import { describeRetry, nextAttempt, parsePolicy, ruleFor, type Policy } from "../plugin/agents/server/policy.mjs";

const policyOf = (text: string): Policy => parsePolicy(text) as Policy;

const ERROR_CLASSES = ["rate_limit", "usage_limit", "context_overflow", "auth", "billing", "unknown"];

test("a policy is a few class rules: stop, a bounded retry with a growing wait, or another model", () => {
  const policy = policyOf("rate_limit:retry 3 in 3-5m; usage_limit:model zai/glm-5.3 max; *:stop");
  assert.ok(policy);
  assert.equal(policy.text, "rate_limit:retry 3 in 3-5m; usage_limit:model zai/glm-5.3 max; *:stop");
  assert.deepEqual(policy.rules.rate_limit, { action: "retry", count: 3, minMs: 180_000, maxMs: 300_000 });
  assert.deepEqual(policy.rules.usage_limit, { action: "model", model: "zai/glm-5.3", thinking: "max" });
  assert.deepEqual(policy.rules["*"], { action: "stop" });
  assert.equal(parsePolicy(" none "), null, "none asks for no policy");
  assert.deepEqual(policyOf("rate_limit:retry 2").rules.rate_limit, { action: "retry", count: 2, minMs: 60_000, maxMs: 60_000 }, "the wait defaults to a minute");
  assert.deepEqual(policyOf("rate_limit:retry 2 in 1h").rules.rate_limit, { action: "retry", count: 2, minMs: 3_600_000, maxMs: 3_600_000 });
  assert.deepEqual(policyOf("billing:MODEL chiase/deepseek-v4.1-flash XHigh").rules.billing, { action: "model", model: "chiase/deepseek-v4.1-flash", thinking: "xhigh" }, "case is not syntax");
});

test("a rule is found by class, else the default, else stop", () => {
  const policy = policyOf("rate_limit:retry 1 in 30s; *:stop");
  for (const name of ERROR_CLASSES) {
    assert.equal(ruleFor(policy, name).action, name === "rate_limit" ? "retry" : "stop", name);
  }
  assert.equal(ruleFor(null, "rate_limit").action, "stop", "no policy means every error is a result");
  assert.equal(ruleFor({ text: "", rules: {} }, "rate_limit").action, "stop");
  assert.equal(ruleFor({ text: "", rules: { "*": { action: "retry", count: 2, minMs: 1, maxMs: 1 } } }, "auth").action, "retry");
});

test("each retry waits longer, up to the maximum; a stated reset time is never run ahead of; a far cap ends the chain", () => {
  const rule = policyOf("rate_limit:retry 3 in 3-5m").rules.rate_limit!;
  const now = Date.parse("2026-12-02T10:00:00Z");
  const first = nextAttempt(rule, 0, undefined, now)!;
  const second = nextAttempt(rule, 1, undefined, now)!;
  const third = nextAttempt(rule, 2, undefined, now)!;
  assert.deepEqual([first.waitMs, second.waitMs, third.waitMs], [180_000, 240_000, 300_000]);
  assert.equal(first.dueAt, now + 180_000);
  assert.equal(nextAttempt(rule, 3, undefined, now), null, "fired as often as allowed");
  const flat = policyOf("rate_limit:retry 2 in 90s").rules.rate_limit!;
  assert.deepEqual([nextAttempt(flat, 0, undefined, now)!.waitMs, nextAttempt(flat, 1, undefined, now)!.waitMs], [90_000, 90_000]);
  // The provider says the limit lifts in an hour: the retry waits for it, within a day.
  const resetAt = new Date(now + 3_600_000).toISOString();
  const forReset = nextAttempt(rule, 0, { resetAt }, now)!;
  assert.equal(forReset.forReset, true);
  assert.equal(forReset.dueAt, now + 3_600_000);
  // A reset further than a day is not waited for: the error is the parent's to see.
  assert.equal(nextAttempt(rule, 0, { resetAt: new Date(now + 30 * 3_600_000).toISOString() }, now), null);
  // A model rule fires once, whatever the reset time.
  const model = policyOf("usage_limit:model chiase/deepseek-v4.1-flash").rules.usage_limit!;
  assert.deepEqual(nextAttempt(model, 0, { resetAt }, now), { kind: "model", waitMs: 0, dueAt: now, forReset: false });
  assert.equal(nextAttempt(model, 1, undefined, now), null, "the same cap on the new model ends the chain");
  assert.equal(nextAttempt({ action: "stop" }, 0, undefined, now), null);
});

test("the grammar refuses what it cannot read before anything is opened", () => {
  const refused = (text: string, pattern: RegExp) => assert.throws(() => parsePolicy(text), pattern, text);
  refused("", /Give the policy/);
  refused("x".repeat(501), /max 500 characters/);
  refused("rate_limit", /expected <class>:<action>/);
  refused("flaky:retry 2", /unknown error class "flaky"/);
  refused("rate_limit:retry 2; rate_limit:stop", /given twice/);
  refused("rate_limit:retry 0", /retry count for rate_limit must be 1 to 10/);
  refused("rate_limit:retry 11", /1 to 10/);
  refused("rate_limit:retry 2 in 3-1m", /ends before it starts/);
  refused("rate_limit:retry 2 in 30h", /at most 24h/);
  refused("rate_limit:retry 2 in a while", /must be like 30s, 3-5m or 1-2h/);
  refused("rate_limit:model terra", /provider\/model-id/);
  refused("rate_limit:model chiase/terra turbo", /thinking level/);
  refused("rate_limit:wait 5m", /must be stop, retry/);
  refused("rate_limit:retry 2 in 3-5m; extra", /expected <class>:<action>/);
});

test("describeRetry names the attempt or the schedule for status and history", () => {
  assert.equal(describeRetry({ phase: "attempt", n: 2, class: "rate_limit", limit: 3 }), "retry 2/3 (rate_limit)");
  assert.equal(describeRetry({ phase: "attempt", n: 1, class: "usage_limit" }), "retry 1 (usage_limit)");
  assert.equal(describeRetry({ phase: "scheduled", n: 1, class: "rate_limit", limit: 2, waitMs: 30_000, forReset: false, kind: "retry" }), "retry 1/2 scheduled after 30s (rate_limit)");
  assert.equal(describeRetry({ phase: "scheduled", n: 2, class: "rate_limit", limit: 2, waitMs: 240_000, forReset: false, kind: "retry" }), "retry 2/2 scheduled after 4m (rate_limit)");
  assert.equal(describeRetry({ phase: "scheduled", n: 1, class: "usage_limit", waitMs: 0, forReset: true, kind: "retry" }), "retry 1 scheduled at the provider's reset time (usage_limit)");
  assert.equal(describeRetry({ phase: "scheduled", n: 1, class: "usage_limit", waitMs: 0, forReset: false, kind: "model", model: "zai/glm-5.3" }), "retry 1 scheduled after 1s (usage_limit, on zai/glm-5.3)");
  assert.equal(describeRetry(null), "");
});
