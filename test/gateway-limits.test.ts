/**
 * Regression tests for the shared-address availability audit findings
 * (gateway:shared-address-ip-controls, pairing:unbounded-code-mint).
 *
 * Reproductions of the exact loopback scenarios from security-audit run-1:
 *   1. five bad hellos from one socket must NOT block a client on another socket
 *      (previously: the victim upgrade was refused with HTTP 429);
 *   2. SSH-over-WSS tunnels from one shared address are bounded per connection and
 *      by a configurable global total (previously: hard 6-per-address cap → the
 *      7th tunnel was closed 1013 busy for everyone behind a proxy);
 *   3. pairing-code minting is bounded per client and in total (previously:
 *      300/300 rapid mints accepted).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { WebSocket } from "ws";
import { startCloud } from "../src/cloud/gateway.ts";
import { AgentCodes } from "../src/cloud/pairing.ts";
import { pruneBudget } from "../src/cloud/util.ts";
import { DeviceSock } from "./util2.ts";

const accounts = [{ id: "a", name: "owner", token: "limits-test-owner" }];

/** A raw socket that resolves its upgrade outcome and swallows stray errors. */
const open = (base: string, path: string, headers: Record<string, string> = {}) =>
  new Promise<{ ws: WebSocket; result: string }>((resolve) => {
    const ws = new WebSocket(base + path, { headers });
    ws.on("error", () => {});
    ws.once("open", () => resolve({ ws, result: "open" }));
    ws.once("unexpected-response", (_q, res) => resolve({ ws, result: `HTTP ${res.statusCode}` }));
    ws.once("close", (c, r) => resolve({ ws, result: `closed ${c} ${r}` }));
  });

const badHello = async (base: string, headers: Record<string, string> = {}): Promise<void> => {
  const { ws, result } = await open(base, "/v1/device/ws", headers);
  assert.equal(result, "open", `the attacker socket must upgrade (got ${result})`);
  ws.send(JSON.stringify({ v: 1, t: "hello", accountToken: "wrong" }));
  await new Promise((res) => ws.once("close", res));
};

/** A cloud that trusts a proxy header, so a test's `X-Client-Ip` decides the strike key. */
const proxied = async (realIpHeader: string | undefined) => {
  const cloud = await startCloud({ accounts, trustedProxy: true, ...(realIpHeader ? { realIpHeader } : {}), log: () => {} });
  return { cloud, base: `ws://127.0.0.1:${cloud.port}` };
};

test("trustedProxy alone is enough: the header default is the documented one (G11)", async () => {
  // 2026-12-22: `limits.ts` read a header only when `realIpHeader` was set, and the documented
  // default lived in `main.ts`. A caller that turned `trustedProxy` on and said nothing else got
  // a per-connection key per socket — every strike and every budget silently switched off.
  // Measured before the fix: 12 of 12 ssh tunnels from one address, 8 bad hellos with no block,
  // 11 of 11 mints (docs/specs/2026-12-22-gate-deep-analysis/evidence/measurements.txt).
  const { cloud, base } = await proxied(undefined);
  try {
    for (let i = 0; i < 5; i++) await badHello(base, { "CF-Connecting-IP": "203.0.113.61" });
    const blockedNow = await open(base, "/v1/device/ws", { "CF-Connecting-IP": "203.0.113.61" });
    assert.match(blockedNow.result, /^HTTP 429$/, "the fifth bad hello must block, not fall into a per-connection key");
    blockedNow.ws.terminate();
    const other = await open(base, "/v1/device/ws", { "CF-Connecting-IP": "203.0.113.62" });
    assert.equal(other.result, "open", "another address keeps its own budget");
    other.ws.close();
  } finally {
    await cloud.close();
  }
});

test("an account token is compared in constant time and a near miss is still refused (G3)", async () => {
  // DESIGN.md §5 promised constant time; `stores.ts:146` was the one place that used `===`.
  // The oracle is not reachable over a network on a 256-bit token — what this pins is that the
  // compare is the shared one and that it still answers correctly.
  const cloud = await startCloud({ accounts, log: () => {} });
  const base = `ws://127.0.0.1:${cloud.port}`;
  try {
    const good = new DeviceSock(base + "/v1/device/ws");
    assert.equal((await good.hello({ accountToken: accounts[0].token })).t, "hello");
    good.close();

    const nearMiss = accounts[0].token.slice(0, -1) + (accounts[0].token.endsWith("x") ? "y" : "x");
    for (const token of [nearMiss, accounts[0].token + " ", accounts[0].token.toUpperCase()]) {
      const sock = await open(base, "/v1/device/ws");
      assert.equal(sock.result, "open");
      sock.ws.send(JSON.stringify({ v: 1, t: "hello", accountToken: token }));
      const closed = await new Promise<string>((res) => sock.ws.once("close", (c, r) => res(`${c} ${r}`)));
      assert.match(closed, /^4001 unknown account token/, `token ${JSON.stringify(token)} must be refused`);
    }
  } finally {
    await cloud.close();
  }
});

test("loopback clients never share strike budgets: an attacker cannot lock out another socket", async () => {
  const cloud = await startCloud({ accounts, log: () => {} });
  const base = `ws://127.0.0.1:${cloud.port}`;
  try {
    for (let i = 0; i < 5; i++) await badHello(base);
    const victim = new DeviceSock(base + "/v1/device/ws");
    const hello = await victim.hello({ accountToken: accounts[0].token });
    assert.equal(hello.t, "hello", "a legitimate client on another socket must not be blocked");
    victim.close();
  } finally {
    await cloud.close();
  }
});

test("a trusted proxy header restores per-client strike budgets", async () => {
  const { cloud, base } = await proxied("X-Client-Ip");
  try {
    for (let i = 0; i < 5; i++) await badHello(base, { "X-Client-Ip": "203.0.113.9" });
    const attacker = await open(base, "/v1/device/ws", { "X-Client-Ip": "203.0.113.9" });
    assert.match(attacker.result, /^HTTP 429$/, "the blocked key is refused");
    attacker.ws.terminate();
    // A different client behind the same proxy is unaffected...
    const other = new DeviceSock(base + "/v1/device/ws", );
    const hello = await other.hello({ accountToken: accounts[0].token });
    assert.equal(hello.t, "hello");
    other.close();
    // ...and a missing or malformed header never shares anyone's budget.
    const variants: Array<Record<string, string>> = [{}, { "X-Client-Ip": "not an ip" }, { "X-Client-Ip": "9.9.9.9, 8.8.8.8" }];
    for (const header of variants) {
      const stranger = await open(base, "/v1/device/ws", header);
      assert.equal(stranger.result, "open", `header ${JSON.stringify(header)} must upgrade`);
      stranger.ws.close();
    }
  } finally {
    await cloud.close();
  }
});

test("ssh-ws tunnels from one shared address are bounded per connection and by a configurable total", async () => {
  const cloud = await startCloud({ accounts, ssh: { port: 0 }, log: () => {} });
  const base = `ws://127.0.0.1:${cloud.port}`;
  const hold: WebSocket[] = [];
  try {
    for (let i = 0; i < 8; i++) {
      const { ws, result } = await open(base, "/v1/ssh/ws");
      assert.equal(result, "open");
      await new Promise((r) => setTimeout(r, 200));
      assert.equal(ws.readyState, WebSocket.OPEN, `tunnel ${i + 1} must stay open (regression: was closed 1013 busy from #7)`);
      hold.push(ws);
    }
  } finally {
    for (const ws of hold) ws.terminate();
    await cloud.close();
  }

  // The global total still bounds the whole Gate and is configurable for edge deployments.
  const small = await startCloud({ accounts, ssh: { port: 0 }, sshTunnelLimits: { total: 2 }, log: () => {} });
  const smallBase = `ws://127.0.0.1:${small.port}`;
  const keep: WebSocket[] = [];
  try {
    for (let i = 0; i < 2; i++) {
      const { ws, result } = await open(smallBase, "/v1/ssh/ws");
      assert.equal(result, "open");
      keep.push(ws);
    }
    const third = await open(smallBase, "/v1/ssh/ws");
    assert.equal(third.result, "open");
    await new Promise((res) => {
      const timer = setTimeout(() => res(assert.fail("the third tunnel over the total was not refused")), 2_000);
      third.ws.once("close", (code, reason) => {
        clearTimeout(timer);
        res(assert.equal(`${code} ${reason}`, "1013 busy"));
      });
    });
  } finally {
    for (const ws of keep) ws.terminate();
    await small.close();
  }
});

test("a pairing code that does not exist is counted, and a real one never is (G10)", async () => {
  // 2026-12-22: 150 polls of an unknown code were 150 free 404s. Counted, not struck: a strike would
  // block the key on every leg — the operator's own publish socket among them (G1's defect).
  const cloud = await startCloud({ accounts, trustedProxy: true, realIpHeader: "X-Client-Ip", log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  const poll = (code: string, ip: string) => fetch(`${base}/v1/agent/code/${code}/status`, { headers: { "X-Client-Ip": ip } });
  try {
    for (let i = 0; i < 30; i++) assert.equal((await poll("ZZZZZZZZ", "203.0.113.5")).status, 404, `poll ${i + 1}`);
    assert.equal((await poll("ZZZZZZZZ", "203.0.113.5")).status, 429, "the 31st unknown poll is refused");
    assert.equal((await poll("ZZZZZZZZ", "203.0.113.6")).status, 404, "another address keeps its own budget");

    // A real code is never counted: mint, poll it pending, approve it, poll it again.
    const minted = await (await fetch(`${base}/v1/agent/code`, {
      method: "POST", headers: { "content-type": "application/json", "X-Client-Ip": "203.0.113.5" }, body: JSON.stringify({ name: "host" }),
    })).json() as { code: string };
    for (let i = 0; i < 40; i++) assert.equal((await poll(minted.code, "203.0.113.5")).status, 200, `pending poll ${i + 1}`);
    const approve = await fetch(`${base}/v1/agent/approve`, {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${accounts[0].token}` },
      body: JSON.stringify({ code: minted.code }),
    });
    assert.equal(approve.status, 200);
    const once = await (await poll(minted.code, "203.0.113.5")).json() as { status: string; roomToken?: string };
    assert.equal(once.status, "approved");
    assert.ok(once.roomToken, "the first approved poll hands the token over");
    const twice = await poll(minted.code, "203.0.113.5");
    assert.equal(twice.status, 200, "polling an approved code is still not an unknown-code offence");

    // The meter never blocks a leg: the same key still upgrades a websocket.
    const ws = await open(`ws://127.0.0.1:${cloud.port}`, "/v1/device/ws", { "X-Client-Ip": "203.0.113.5" });
    assert.equal(ws.result, "open", "a metered key is not a blocked key");
    ws.ws.close();
  } finally {
    await cloud.close();
  }
});

test("silent sockets before their hello are capped, and a granted hello frees its slot (G6)", async () => {
  // 2026-12-22: 200 sockets on /v1/device/ws from one address opened at once, none refused; the sshd
  // has had this cap since it was written (sshd.ts inject), the websocket legs had nothing.
  const cloud = await startCloud({ accounts, trustedProxy: true, realIpHeader: "X-Client-Ip", preHelloPerKey: 4, log: () => {} });
  const base = `ws://127.0.0.1:${cloud.port}`;
  const ip = { "X-Client-Ip": "203.0.113.70" };
  try {
    const held: WebSocket[] = [];
    for (let i = 0; i < 4; i++) {
      const one = await open(base, "/v1/device/ws", ip);
      assert.equal(one.result, "open", `socket ${i + 1}`);
      held.push(one.ws);
    }
    const fifth = await open(base, "/v1/device/ws", ip);
    assert.match(fifth.result, /^HTTP 429$/, "the fifth silent socket from one address is refused");
    fifth.ws.terminate();

    // A different address is not affected...
    const elsewhere = await open(base, "/v1/device/ws", { "X-Client-Ip": "203.0.113.71" });
    assert.equal(elsewhere.result, "open");
    elsewhere.ws.close();

    // ...and saying hello gives the slot back.
    held[0].send(JSON.stringify({ v: 1, t: "hello", accountToken: accounts[0].token }));
    await new Promise((res) => held[0].once("message", res));
    const again = await open(base, "/v1/device/ws", ip);
    assert.equal(again.result, "open", "a real hello frees the slot it held");
    for (const w of held) w.close();
    again.ws.close();
  } finally {
    await cloud.close();
  }
});

test("the pre-hello cap is also a total, and the default leaves a reconnect burst alone (G6)", async () => {
  const tiny = await startCloud({ accounts, trustedProxy: true, realIpHeader: "X-Client-Ip", preHelloTotal: 3, log: () => {} });
  const base = `ws://127.0.0.1:${tiny.port}`;
  try {
    for (let i = 0; i < 3; i++) {
      const one = await open(base, "/v1/device/ws", { "X-Client-Ip": `203.0.113.8${i}` });
      assert.equal(one.result, "open", `socket ${i + 1}`);
    }
    const over = await open(base, "/v1/device/ws", { "X-Client-Ip": "203.0.113.90" });
    assert.match(over.result, /^HTTP 429$/, "the total cap holds across addresses");
    over.ws.terminate();
  } finally {
    await tiny.close();
  }

  // The default must not refuse a gate restart's worth of publishers: 60 sockets from 60 addresses.
  const wide = await startCloud({ accounts, trustedProxy: true, realIpHeader: "X-Client-Ip", log: () => {} });
  try {
    const many: WebSocket[] = [];
    for (let i = 0; i < 60; i++) {
      const one = await open(`ws://127.0.0.1:${wide.port}`, "/v1/device/ws", { "X-Client-Ip": `198.51.100.${i + 1}` });
      assert.equal(one.result, "open", `default budget, socket ${i + 1}`);
      many.push(one.ws);
    }
    for (const w of many) w.close();
  } finally {
    await wide.close();
  }
});

test("pairing-code minting is bounded per client and in total", async () => {
  // Unit: the pending inventory refuses beyond its cap.
  let now = 1_000_000;
  const codes = new AgentCodes(() => now, null, 3);
  assert.ok(codes.mint("a"));
  assert.ok(codes.mint("b"));
  assert.ok(codes.mint("c"));
  assert.equal(codes.mint("d"), null, "pending cap reached");
  now += 11 * 60_000;
  assert.ok(codes.mint("d"), "expired entries free the inventory");

  // Route: per-client rate plus the global pending cap. The per-address pending cap
  // (gate-identity #03, default 2 - test/pairing-codes-per-key.test.ts) is sized wide here so
  // this stays a test of the rate budget: ten minted, the eleventh refused.
  const cloud = await startCloud({ accounts, trustedProxy: true, realIpHeader: "X-Client-Ip", tunables: { maxPendingCodes: 64, pendingCodesPerKey: 20 }, log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const mint = (ip: string) => fetch(base + "/v1/agent/code", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Client-Ip": ip },
      body: JSON.stringify({ name: "x" }),
    });
    let ok = 0;
    let limited = 0;
    for (let i = 0; i < 12; i++) {
      const res = await mint("203.0.113.10");
      if (res.status === 200) ok++;
      else if (res.status === 429) limited++;
      else assert.fail(`unexpected mint status ${res.status}`);
    }
    assert.equal(ok, 10, "the per-client budget allows a burst of ten");
    assert.equal(limited, 2, "the 11th rapid mint from one client is refused");
    const other = await mint("203.0.113.11");
    assert.equal(other.status, 200, "a different client can still mint");
  } finally {
    await cloud.close();
  }
});

test("abuse budget pruning drops idle entries and clears an all-fresh map over the hard cap", () => {
  const now = 1_000_000;
  const fresh = new Map([
    ["a", { at: now - 10 }],
    ["b", { at: now - 20 }],
  ]);
  pruneBudget(fresh, 4, 60_000, now);
  assert.equal(fresh.size, 2, "fresh entries under the cap stay");

  const stale = new Map([
    ["a", { at: now - 61_000 }],
    ["b", { at: now - 62_000 }],
    ["c", { at: now - 10 }],
  ]);
  pruneBudget(stale, 2, 60_000, now);
  assert.deepEqual([...stale.keys()], ["c"], "idle entries beyond the cap drop first");

  const hostile = new Map(Array.from({ length: 5 }, (_, i) => [`k${i}`, { at: now }] as const));
  pruneBudget(hostile, 4, 60_000, now);
  assert.equal(hostile.size, 0, "an all-fresh map over the hard cap clears instead of growing forever");
});

test("minting beyond the budget-map cap resets stale client budgets instead of growing forever", { timeout: 120_000 }, async () => {
  // Regression (audit gateway:mint-budget-map-unbounded): behind a same-host
  // proxy every request used to add a permanent Map entry. Overflowing the
  // hard cap must clear the budget map, which an outside observer sees as the
  // first client's rate block disappearing.
  const cloud = await startCloud({ accounts, trustedProxy: true, realIpHeader: "X-Client-Ip", tunables: { maxPendingCodes: 5_000, pendingCodesPerKey: 20 }, log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  const mint = (ip: string | null) => fetch(base + "/v1/agent/code", {
    method: "POST",
    headers: { "content-type": "application/json", ...(ip ? { "X-Client-Ip": ip } : {}) },
    body: JSON.stringify({ name: "x" }),
  });
  try {
    for (let i = 0; i < 10; i++) assert.equal((await mint("203.0.113.1")).status, 200);
    assert.equal((await mint("203.0.113.1")).status, 429, "the per-client rate engages");

    // 4,200 more requests without a usable header each get a per-connection
    // key (the same-host proxy shape); the 4,097th overflows MINTS_MAX and —
    // every entry being fresh — clears the map instead of accumulating.
    for (let i = 0; i < 4_200; i++) await mint(null);

    const again = await mint("203.0.113.1");
    assert.equal(again.status, 200, "the overflowed budget map was pruned, not grown");
  } finally {
    await cloud.close();
  }
});
