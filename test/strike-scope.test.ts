/**
 * Whose failure it is (G1, 2026-12-22).
 *
 * "Per-IP" was really per-public-address: one strike chain was the key for every leg, so a client with
 * a stale credential behind a carrier NAT took the door away from every other device behind it. The
 * production journal shows it (18 blocks of one carrier address in a night, docs/specs/
 * 2026-12-22-gate-deep-analysis/README.md G1), and so does experiment E1 — five wrong passwords, then
 * the right password from the same address, refused.
 *
 * After this, a failure that names a device belongs to that device: `d_x@<address>`. A failure that names
 * nobody (an unknown account token, a malformed hello) still belongs to the address.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";
import { Client } from "ssh2";
import { createServer, connect as netConnect, type Server, type Socket } from "node:net";

import { startCloud } from "../src/cloud/gateway.ts";
import { State } from "../src/cloud/stores.ts";


const ACCOUNT = "scopes-owner";
const accounts = [{ id: "a1", name: "owner", token: ACCOUNT }];

/** A room with two paired devices, both `read`, in one state file. */
const twoDevices = () => {
  const dir = mkdtempSync(join(tmpdir(), "hg-scope-"));
  const state = new State(accounts, join(dir, "state.json"));
  const { room, token } = state.addRoom("a1", "scope-host");
  const a = state.addDevice(room, "laptop", "read");
  const b = state.addDevice(room, "phone", "read");
  return { dir, state, room, token, a, b };
};

/** A hello by device id + secret; resolves with the server's answer type. */
const helloSecret = async (port: number, ip: string, id: string, secret: string): Promise<string> => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/device/ws`, { headers: { "X-Client-Ip": ip } });
  ws.on("error", () => {});
  await new Promise((res, rej) => { ws.once("open", res); ws.once("error", rej); });
  ws.send(JSON.stringify({ v: 1, t: "hello", device: id, deviceSecret: secret }));
  // A refused hello is answered by a close, not by a frame: wait for whichever comes.
  const m = await new Promise<{ t: string; reason?: string }>((res) => {
    ws.once("message", (d) => res(JSON.parse(String(d)) as { t: string }));
    ws.once("close", (code, reason) => res({ t: "close", reason: `${code} ${String(reason)}` }));
  });
  ws.close();
  if (m.t === "hello") return "hello";
  // `4001 unknown device credentials` → `unknown device credentials`: the reason the gate chose.
  return String(m.reason ?? m.t).replace(/^\d{4} /, "");
};

test("five wrong secrets for one device leave its neighbours on the same address alone (ws leg)", async () => {
  const rig = twoDevices();
  const cloud = await startCloud({ accounts, statePath: join(rig.dir, "state.json"), trustedProxy: true, realIpHeader: "X-Client-Ip", log: () => {} });
  const SHARED = "203.0.113.20";
  try {
    for (let i = 0; i < 5; i++) assert.equal(await helloSecret(cloud.port, SHARED, rig.a.device.id, "wrong-" + i), "unknown device credentials");
    // The device that earned the strikes cannot get in, even with the right secret...
    assert.equal(await helloSecret(cloud.port, SHARED, rig.a.device.id, rig.a.secret), "blocked");
    // ...and the device next to it, behind the same address, still can.
    assert.equal(await helloSecret(cloud.port, SHARED, rig.b.device.id, rig.b.secret), "hello", "another device behind the same NAT is unaffected");
    // A hello that names nobody — an unknown account token — still earns the address its strikes, and
    // then the address itself is refused at the upgrade (this is the behaviour the fix must keep).
    const OTHER = "203.0.113.21";
    for (let i = 0; i < 5; i++) {
      const ws = new WebSocket(`ws://127.0.0.1:${cloud.port}/v1/device/ws`, { headers: { "X-Client-Ip": OTHER } });
      ws.on("error", () => {});
      await new Promise((res) => ws.once("open", res));
      ws.send(JSON.stringify({ v: 1, t: "hello", accountToken: "not-the-owner" }));
      await new Promise((res) => ws.once("close", res));
    }
    const shut = await new Promise<string>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${cloud.port}/v1/device/ws`, { headers: { "X-Client-Ip": OTHER } });
      ws.on("error", () => {});
      ws.once("open", () => resolve("open"));
      ws.once("unexpected-response", (_q, res) => resolve(`HTTP ${res.statusCode}`));
      ws.once("close", (c) => resolve(`closed ${c}`));
    });
    assert.equal(shut, "HTTP 429", "an address that named no device is still blocked at the upgrade");
  } finally {
    await cloud.close();
    rmSync(rig.dir, { recursive: true, force: true });
  }
});

/** An authenticated SSH session over a live tunnel: `exec` opens an SSH channel (exit code, or -1 when
 *  the server refuses the channel). */
async function openSession(port: number, ip: string, username: string, password: string): Promise<{ exec: () => Promise<number>; close: () => void }> {
  const conns = new Set<WebSocket | Socket>();
  const shim: Server = createServer({ pauseOnConnect: true }, (sock) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/ssh/ws`, { headers: { "X-Client-Ip": ip } });
    conns.add(ws); conns.add(sock);
    ws.on("open", () => sock.resume());
    ws.on("error", () => sock.destroy());
    ws.on("close", () => sock.destroy());
    sock.on("error", () => ws.terminate());
    sock.on("close", () => ws.terminate());
    ws.on("message", (d, binary) => { if (binary) sock.write(Buffer.from(d as Buffer)); });
    sock.on("data", (d) => { if (ws.readyState === WebSocket.OPEN) ws.send(d, { binary: true }); });
  });
  await new Promise<void>((res) => shim.listen(0, "127.0.0.1", () => res()));
  const c = new Client();
  await new Promise<void>((res, rej) => {
    c.on("ready", () => res());
    c.on("error", rej);
    c.connect({ host: "127.0.0.1", port: (shim.address() as { port: number }).port, username, password, readyTimeout: 9_000, keepaliveInterval: 0 });
  });
  return {
    exec: () => new Promise<number>((resolve) => {
      c.exec("hostname", (err, stream) => {
        if (err) return resolve(-1); // the channel was refused: rejectExec
        stream.on("close", (code: number | null) => resolve(code ?? 0));
        stream.on("data", () => {});
        stream.stderr.on("data", () => {});
      });
    }),
    close: () => {
      try { c.end(); } catch { /* gone */ }
      for (const x of conns) { try { (x as WebSocket).terminate?.(); (x as Socket).destroy?.(); } catch { /* gone */ } }
      shim.close();
    },
  };
}

/** One SSH authentication over a fresh `/v1/ssh/ws` tunnel, the way the TCP edge does it. */
const attempt = (port: number, ip: string, username: string, password: string): Promise<{ ok: boolean; why?: string }> =>
  new Promise((resolve) => {
    const conns = new Set<WebSocket | Socket>();
    const shim: Server = createServer({ pauseOnConnect: true }, (sock) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/ssh/ws`, { headers: { "X-Client-Ip": ip } });
      conns.add(ws); conns.add(sock);
      ws.on("open", () => sock.resume());
      ws.on("error", () => sock.destroy());
      ws.on("close", () => sock.destroy());
      sock.on("error", () => ws.terminate());
      sock.on("close", () => ws.terminate());
      ws.on("message", (d, binary) => { if (binary) sock.write(Buffer.from(d as Buffer)); });
      sock.on("data", (d) => { if (ws.readyState === WebSocket.OPEN) ws.send(d, { binary: true }); });
    });
    shim.listen(0, "127.0.0.1", () => {
      const c = new Client();
      const fin = (r: { ok: boolean; why?: string }) => {
        try { c.end(); } catch { /* gone */ }
        for (const x of conns) { try { (x as WebSocket).terminate?.(); (x as Socket).destroy?.(); } catch { /* gone */ } }
        shim.close();
        resolve(r);
      };
      const timer = setTimeout(() => fin({ ok: false, why: "timeout" }), 12_000);
      c.on("ready", () => { clearTimeout(timer); fin({ ok: true }); });
      c.on("error", (e) => { clearTimeout(timer); fin({ ok: false, why: e.message }); });
      c.connect({ host: "127.0.0.1", port: (shim.address() as { port: number }).port, username, password, readyTimeout: 9_000, keepaliveInterval: 0 });
    });
  });

test("five wrong passwords for one device leave its neighbours on the same address alone (sshd leg)", async () => {
  const rig = twoDevices();
  const cloud = await startCloud({
    accounts,
    statePath: join(rig.dir, "state.json"),
    ssh: { port: 0, bind: "127.0.0.1", authBlockMs: 60_000 },
    trustedProxy: true,
    realIpHeader: "X-Client-Ip",
    log: () => {},
  });
  assert.ok(cloud.ssh, "the sshd leg is up");
  const SHARED = "203.0.113.30";

  try {
    assert.equal((await attempt(cloud.port, SHARED, rig.a.device.id, rig.a.secret)).ok, true, "sanity: the right password is accepted");
    for (let i = 0; i < 5; i++) {
      const r = await attempt(cloud.port, SHARED, rig.a.device.id, "wrong-" + i);
      assert.equal(r.ok, false, `attempt ${i + 1} must fail`);
    }
    const victim = await attempt(cloud.port, SHARED, rig.a.device.id, rig.a.secret);
    assert.equal(victim.ok, false, "the device that earned the strikes is blocked even with the right password");
    const neighbour = await attempt(cloud.port, SHARED, rig.b.device.id, rig.b.secret);
    assert.equal(neighbour.ok, true, `another device behind the same address must still get in (${neighbour.why ?? ""})`);
    const elsewhere = await attempt(cloud.port, "198.51.100.9", rig.a.device.id, rig.a.secret);
    assert.equal(elsewhere.ok, true, "and the same device from another address is not blocked");

    // The other half of the ticket: a session that is already authenticated is not evicted by a
    // neighbour's failures on the same address. Open one exec on device B, then burn five wrong
    // passwords for device A on that same address, then ask B for another exec.
    const session = await openSession(cloud.port, SHARED, rig.b.device.id, rig.b.secret);
    try {
      assert.notEqual(await session.exec(), -1, "the first exec is accepted");
      for (let i = 0; i < 5; i++) await attempt(cloud.port, SHARED, rig.a.device.id, "wrong-again-" + i);
      assert.notEqual(await session.exec(), -1, "a neighbour's five failures must not close an authenticated session");
    } finally {
      session.close();
    }
  } finally {
    await cloud.close();
    rmSync(rig.dir, { recursive: true, force: true });
  }
});

test("the owner can see who is blocked, and lift it on either leg (G1)", async () => {
  const rig = twoDevices();
  // The sshd must be up: half of this test is about the sshd's own strike map.
  const cloud = await startCloud({
    accounts, statePath: join(rig.dir, "state.json"), ssh: { port: 0, bind: "127.0.0.1" },
    trustedProxy: true, realIpHeader: "X-Client-Ip", log: () => {},
  });
  const base = `http://127.0.0.1:${cloud.port}`;
  const owner = { authorization: `Bearer ${ACCOUNT}` };
  const SHARED = "203.0.113.40";
  try {
    // Earn a block on the device leg, for one device.
    for (let i = 0; i < 5; i++) await helloSecret(cloud.port, SHARED, rig.a.device.id, "wrong-" + i);
    assert.equal(await helloSecret(cloud.port, SHARED, rig.a.device.id, rig.a.secret), "blocked");

    // The owner sees it, with the device's scope and how long is left.
    const overview = await (await fetch(`${base}/v1/admin/overview`, { headers: owner })).json() as { gate: { blocked: { key: string; leftMs: number }[] } };
    const listed = overview.gate.blocked.find((b) => b.key === `${rig.a.device.id}@${SHARED}`);
    assert.ok(listed, `the blocked scope is listed: ${JSON.stringify(overview.gate.blocked)}`);
    assert.ok(listed.leftMs > 0 && listed.leftMs <= 60_000, "with the time it has left");

    // The block is in the event tail too, so an owner watching the page sees it land.
    const events = await (await fetch(`${base}/v1/admin/events`, { headers: owner })).json() as { items: { line: string }[] };
    assert.ok(events.items.some((e) => /blocked d_\w+@203\.0\.113\.40/.test(e.line)), "the block is an event");

    // A stranger cannot lift it; the owner can.
    const refused = await fetch(`${base}/v1/admin/unblock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: `${rig.a.device.id}@${SHARED}` }) });
    assert.equal(refused.status, 401);
    const lifted = await fetch(`${base}/v1/admin/unblock`, {
      method: "POST", headers: { ...owner, "content-type": "application/json" }, body: JSON.stringify({ key: `${rig.a.device.id}@${SHARED}` }),
    });
    assert.equal(lifted.status, 200);
    assert.equal(await helloSecret(cloud.port, SHARED, rig.a.device.id, rig.a.secret), "hello", "after the lift the device gets in with its own secret");
    const unknown = await fetch(`${base}/v1/admin/unblock`, { method: "POST", headers: { ...owner, "content-type": "application/json" }, body: JSON.stringify({ key: "1.2.3.4" }) });
    assert.equal(unknown.status, 404, "lifting a key that is not blocked says so");

    // The sshd keeps its own map: five wrong passwords for a device that does not exist are blocked
    // there, and the same route lists and lifts it.
    const SSH_ONLY = "203.0.113.41";
    for (let i = 0; i < 5; i++) await attempt(cloud.port, SSH_ONLY, "d_ffffffff", "wrong-" + i);
    const probes = cloud.ssh?.blockedKeys() ?? [];
    assert.ok(probes.some((b) => b.key === SSH_ONLY), `the sshd map holds the address: ${JSON.stringify(probes)}`);
    const after = await (await fetch(`${base}/v1/admin/overview`, { headers: owner })).json() as { gate: { blocked: { key: string }[] } };
    const sshBlock = after.gate.blocked.find((b) => b.key === SSH_ONLY);
    assert.ok(sshBlock, `the sshd's own block is listed too: ${JSON.stringify(after.gate.blocked)}`);
    const liftSsh = await fetch(`${base}/v1/admin/unblock`, { method: "POST", headers: { ...owner, "content-type": "application/json" }, body: JSON.stringify({ key: SSH_ONLY }) });
    assert.equal(liftSsh.status, 200, "and it lifts through the same route");
  } finally {
    await cloud.close();
    rmSync(rig.dir, { recursive: true, force: true });
  }
});
