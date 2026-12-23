/**
 * gate-identity #03 (review 2026-12-19, MEDIUM-3): a host's pending pairing codes are capped per
 * client address, not only in total.
 *
 * Before: `AgentCodes.mint()` knew one cap — 256 pending codes in all — and the route added a
 * rate of 10 mints per client per 10 minutes. Twenty-six addresses minting ten each (260) filled
 * the total, and the real host got `429 too many pending pairing codes` for ten minutes, for as
 * long as the loop ran. Now one address holds at most `pendingCodesPerKey` codes that still wait
 * for a decision (default 2, like `OFFERS_PER_IP` for device pairing); the total is 1024.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { startCloud, type CloudConfig } from "../src/cloud/gateway.ts";
import { AgentCodes } from "../src/cloud/pairing.ts";
import { CLOUD_TUNABLES, resolveTunables } from "../src/cloud/tunables.ts";

const accounts = [{ id: "a", name: "owner", token: "pairing-codes-per-key-owner" }];

const mintOn = (base: string, ip: string) =>
  fetch(base + "/v1/agent/code", {
    method: "POST",
    headers: { "content-type": "application/json", "X-Client-Ip": ip },
    body: JSON.stringify({ name: "x" }),
  });

test("unit: two pending codes per key, then null; another key keeps its slots; deny, approval and expiry free one", () => {
  let now = 1_000_000;
  const codes = new AgentCodes(() => now, null, 1024, 2);
  const a1 = codes.mint("a", "203.0.113.1");
  const a2 = codes.mint("a", "203.0.113.1");
  assert.ok(a1 && a2, "two codes from one address are fine");
  assert.equal(codes.mint("a", "203.0.113.1"), null, "the third pending code from one address is refused");
  assert.ok(codes.mint("b", "203.0.113.2"), "another address is not affected");
  assert.equal(codes.pending().length, 3, "the cap counts only codes still waiting for a decision");

  assert.equal(codes.deny(a1.code), true);
  assert.ok(codes.mint("a", "203.0.113.1"), "a refused code frees its slot");
  assert.equal(codes.mint("a", "203.0.113.1"), null, "…and the address is full again");

  assert.equal(codes.fulfill(a2.code, "room-token", "room-1"), true);
  assert.ok(codes.mint("a", "203.0.113.1"), "an approved code no longer holds a slot");
  assert.equal(codes.mint("a", "203.0.113.1"), null);

  now += 11 * 60_000;
  assert.ok(codes.mint("a", "203.0.113.1"), "expired entries free the slot");
});

test("unit: a caller that names no key keeps the old contract - only the total cap applies", () => {
  const codes = new AgentCodes(() => 1_000_000, null, 3, 2);
  assert.ok(codes.mint("a") && codes.mint("b") && codes.mint("c"));
  assert.equal(codes.mint("d"), null, "pending cap reached");
});

test("tunables: two pending codes per address and 1024 in all, each overridable (grouped or flat)", () => {
  assert.equal(CLOUD_TUNABLES.pendingCodesPerKey, 2);
  assert.equal(CLOUD_TUNABLES.maxPendingCodes, 1024, "the total is 1024: filling it takes ~512 addresses, not 26");
  const grouped = resolveTunables({ tunables: { pendingCodesPerKey: 1, maxPendingCodes: 8 } } as CloudConfig);
  assert.equal(grouped.pendingCodesPerKey, 1);
  assert.equal(grouped.maxPendingCodes, 8);
  const flat = resolveTunables({ pendingCodesPerKey: 4, maxPendingCodes: 9 } as CloudConfig);
  assert.equal(flat.pendingCodesPerKey, 4, "a flat field wins, like preHelloPerKey");
  assert.equal(flat.maxPendingCodes, 9);
});

test("route: the third pending code from one address is 429 `too many pending pairing codes`; another address still mints", async () => {
  const cloud = await startCloud({ accounts, trustedProxy: true, realIpHeader: "X-Client-Ip", log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    assert.equal((await mintOn(base, "203.0.113.1")).status, 200);
    assert.equal((await mintOn(base, "203.0.113.1")).status, 200);
    const third = await mintOn(base, "203.0.113.1");
    assert.equal(third.status, 429);
    assert.deepEqual(
      await third.json(),
      { error: "too many pending pairing codes" },
      "the same refusal the total cap gives - health and the refusal counters keep their meaning",
    );
    assert.equal((await mintOn(base, "203.0.113.2")).status, 200, "one abusive address does not lock out another");
    const health = await fetch(base + "/healthz");
    assert.equal(health.status, 200);
  } finally {
    await cloud.close();
  }
});

test("route: the per-address cap is the tunable, not a literal", async () => {
  const cloud = await startCloud({ accounts, trustedProxy: true, realIpHeader: "X-Client-Ip", tunables: { pendingCodesPerKey: 1 }, log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    assert.equal((await mintOn(base, "203.0.113.1")).status, 200);
    assert.equal((await mintOn(base, "203.0.113.1")).status, 429, "one pending code per address when sized so");
  } finally {
    await cloud.close();
  }
});

test("route: the total cap is still there - with a wide per-address cap one address reaches it", async () => {
  const cloud = await startCloud({
    accounts,
    trustedProxy: true,
    realIpHeader: "X-Client-Ip",
    tunables: { pendingCodesPerKey: 100, maxPendingCodes: 3 },
    log: () => {},
  });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    for (let i = 0; i < 3; i++) assert.equal((await mintOn(base, "203.0.113.1")).status, 200, `mint ${i + 1}`);
    const fourth = await mintOn(base, "203.0.113.1");
    assert.equal(fourth.status, 429);
    assert.deepEqual(await fourth.json(), { error: "too many pending pairing codes" });
    assert.equal((await mintOn(base, "203.0.113.2")).status, 429, "the total is shared: another address is refused too");
  } finally {
    await cloud.close();
  }
});
