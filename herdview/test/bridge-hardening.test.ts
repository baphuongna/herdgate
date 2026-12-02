/*
 * The bridge's hardening: the health probe answers without detail, a wrong token is compared in
 * constant time, and a peer that keeps failing hello is throttled by its address for a minute.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { rmSync, mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import WebSocket from "ws";
import { HerdviewCore } from "../adapter/core.ts";
import { createBridge } from "../server/bridge.ts";
import { encode } from "../src/lib/protocol/envelope.ts";
import { FakeBackend } from "./helpers.ts";

const TOKEN = "fixture-token-" + "b".repeat(32);

async function fixture(t: TestContext, overrides: Partial<Parameters<typeof createBridge>[0]> = {}) {
  const root = mkdtempSync(join(tmpdir(), "hv-hardening-"));
  const bridge = createBridge({ core: new HerdviewCore({ backends: [] }), dist: join(root, "dist"), vendor: join(root, "vendor"), scope: "act", token: TOKEN, loopback: true, ...overrides });
  const clients: WebSocket[] = [];
  t.after(async () => {
    try {
      for (const ws of clients) ws.terminate();
      const closed = once(bridge.server, "close");
      bridge.close();
      await closed;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const { port } = bridge.server.address() as AddressInfo;
  const connect = (): WebSocket => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    ws.on("error", () => {});
    clients.push(ws);
    return ws;
  };
  return { origin: `http://127.0.0.1:${port}`, connect, bridge };
}

/** Sends one hello with `token` and resolves with the close code the bridge chose. */
async function helloWith(ws: WebSocket, token: unknown): Promise<number> {
  const closed = once(ws, "close");
  // Sent on open; a throttled peer may be closed right after the upgrade, so never wait on hello alone.
  ws.once("open", () => ws.send(encode({ t: "hello", token })));
  return (await closed)[0] as number;
}

test("health answers with backend names and online flags only, never detail or paths", async (t) => {
  const backend = new FakeBackend("hc");
  backend.detail = "connect ENOENT /home/alice/.herdr/herdr.sock";
  const { origin } = await fixture(t, { core: new HerdviewCore({ backends: [backend] }), token: null });
  const res = await fetch(`${origin}/herdview/health`);
  const body = await res.text();
  assert.equal(res.status, 200);
  assert.doesNotMatch(body, /alice|herdr\.sock|ENOENT|detail/);
  assert.deepEqual(JSON.parse(body), { ok: true, backends: [{ name: "hc", online: true }] });
});

test("a wrong token closes 4003 and a right token is accepted, for any token type", async (t) => {
  const { connect } = await fixture(t);
  assert.equal(await helloWith(connect(), "wrong"), 4003);
  assert.equal(await helloWith(connect(), 42), 4003); // a non-string token never matches
  assert.equal(await helloWith(connect(), undefined), 4003);
  const ws = connect();
  await once(ws, "open");
  const reply = once(ws, "message");
  ws.send(encode({ t: "hello", token: TOKEN }));
  const [raw] = await reply;
  assert.match(String(raw), /"t":"hello"/);
});

test("ten failed hellos from one address are answered 4029 for the next minute", async (t) => {
  const { connect } = await fixture(t);
  for (let i = 0; i < 10; i += 1) assert.equal(await helloWith(connect(), "wrong"), 4003);
  assert.equal(await helloWith(connect(), TOKEN), 4029); // throttled even with the right token
});
