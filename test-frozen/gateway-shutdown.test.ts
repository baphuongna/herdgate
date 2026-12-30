/**
 * What a client hears when the gate stops (G12, 2026-12-22).
 *
 * `close()` used to call `terminate()` on every socket, so a deploy looked exactly like a network drop:
 * 1006, no reason. The publisher answered it by doubling its backoff, and the journal could not tell a
 * restart from an outage (89 × 1006 over ten days, 3 × 1000 for the deploys that did close cleanly).
 *
 * 1001 "going away" is the code for this. A peer that will not answer the close frame is terminated a
 * second later, so `close()` still returns promptly.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { WebSocket } from "ws";
import { startCloud } from "../src/cloud/gateway.ts";

const ACCOUNT = "shutdown-test-owner";
const accounts = [{ id: "a", name: "owner", token: ACCOUNT }];

/** A socket that is open and has said nothing: enough to be standing when the gate closes. */
const openSilent = (url: string): Promise<WebSocket> =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.on("error", reject);
    ws.once("open", () => resolve(ws));
  });

test("every socket is told 1001 going away, and close() keeps its promise", async () => {
  const cloud = await startCloud({ accounts, ssh: { port: 0, bind: "127.0.0.1" }, log: () => {} });
  const base = `ws://127.0.0.1:${cloud.port}`;
  const sockets = {
    agent: await openSilent(base + "/v1/agent/ws"),
    device: await openSilent(base + "/v1/device/ws"),
    tunnel: await openSilent(base + "/v1/ssh/ws"),
  };
  const heard = Object.entries(sockets).map(([leg, ws]) =>
    new Promise<{ leg: string; code: number; reason: string }>((resolve) => {
      ws.once("close", (code, reason) => resolve({ leg, code, reason: String(reason) }));
    }));

  const started = Date.now();
  await cloud.close();
  const elapsed = Date.now() - started;
  const codes = await Promise.all(heard);

  for (const { leg, code, reason } of codes) {
    assert.equal(code, 1001, `${leg} must hear 1001, not ${code}`);
    assert.equal(reason, "going away", `${leg} must be told why`);
  }
  assert.ok(elapsed < 1_500, `close() returned in ${elapsed} ms — the wait must not outlast its deadline`);
});

test("a peer that ignores the close frame is terminated, not waited on", async () => {
  const cloud = await startCloud({ accounts, log: () => {} });
  const ws = await openSilent(`ws://127.0.0.1:${cloud.port}/v1/device/ws`);
  // Hold the close frame: do not answer it. `ws` answers by itself unless the socket is paused,
  // so this stands in for a peer that never replies (a half-open path, a frozen client).
  const raw = (ws as unknown as { _socket: { pause: () => void; destroy: () => void } })._socket;
  raw.pause();
  const closed = new Promise<number>((resolve) => ws.once("close", (code) => resolve(code)));
  const started = Date.now();
  await cloud.close();
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 1_600, `close() waited ${elapsed} ms on a peer that never answered`);
  raw.destroy();
  await Promise.race([closed, new Promise((res) => setTimeout(res, 200))]);
});
