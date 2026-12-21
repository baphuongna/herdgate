/**
 * Bridged streams through the gate, end to end: a real SSH client, the real sshd, the real
 * publisher (HerdGateAgent over the bridge) and a stand-in `hc connect` that writes a burst the
 * size of an image — then a bare publisher socket against the gate's budgets alone.
 *
 * Caught live on 2026-12-01: the agent leg budgeted every `ssh.data` frame as one message (120
 * burst, 60/s — the budget of `view` replies), the publisher sent each 64 KiB chunk at once, so one
 * 10 MiB image was ~160 "messages" in 300 ms; the gate closed the publisher with 1008 `rate` and
 * every bridged session on the host died with it (the phone saw 8.5 of 10 MiB, then nothing).
 */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { Client } from "ssh2";
import WebSocket from "ws";
import { startCloud } from "../src/cloud/gateway.ts";
import { HerdGateAgent } from "../src/agent/index.ts";
import { type AgentAdapter, type PairAsk } from "../src/agent/adapter.ts";
import { createSshBridge } from "../src/host/ssh.ts";
import { LEGACY_SSH_LIMITS } from "../plugin/server/ssh.mjs";
import { encode, SSH_STREAM_LIMITS } from "../src/protocol/envelope.ts";

const ACCOUNT = "stream-account-tok";
const MiB = 1024 * 1024;

/** Provision one room through the device flow (code → owner's approval → room token). */
async function provision(base: string): Promise<string> {
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const code = (await post("/v1/agent/code", { name: "stream-host" }).then((r) => r.json())) as { code: string };
  await post("/v1/agent/approve", { code: code.code }, { authorization: `Bearer ${ACCOUNT}` });
  const st = (await fetch(`${base}/v1/agent/code/${code.code}/status`).then((r) => r.json())) as { roomToken?: string };
  assert.ok(st.roomToken);
  return st.roomToken!;
}

/** Pair one `act` device over the device leg (the owner's hello, then pair.begin). */
async function pairAct(base: string, roomId: string, name: string): Promise<{ id: string; secret: string }> {
  const ws = new WebSocket(base.replace("http", "ws") + "/v1/device/ws");
  await new Promise<void>((res, rej) => { ws.once("open", () => res()); ws.once("error", rej); });
  const inbox: Record<string, unknown>[] = [];
  ws.on("message", (d) => inbox.push(JSON.parse(String(d))));
  ws.send(encode({ t: "hello", accountToken: ACCOUNT, name: "owner" }));
  await until(() => inbox.some((m) => m.t === "hello"));
  ws.send(encode({ t: "pair.begin", roomId, name, scope: "act" }));
  await until(() => inbox.some((m) => m.t === "pair.granted"));
  const granted = inbox.find((m) => m.t === "pair.granted") as unknown as { device: { id: string }; deviceSecret?: string };
  ws.close();
  return { id: granted.device.id, secret: granted.deviceSecret! };
}

/** The owner's hello names the room; the agent's own device list is private. */
async function roomIdOf(base: string): Promise<string> {
  const ws = new WebSocket(base.replace("http", "ws") + "/v1/device/ws");
  await new Promise<void>((res, rej) => { ws.once("open", () => res()); ws.once("error", rej); });
  ws.send(encode({ t: "hello", accountToken: ACCOUNT, name: "prober" }));
  const hello = await new Promise<Record<string, unknown>>((res, rej) => {
    ws.on("message", (d) => { const m = JSON.parse(String(d)) as Record<string, unknown>; if (m.t === "hello") res(m); });
    ws.once("error", rej);
  });
  ws.close();
  return (hello.agents as { roomId: string }[])[0].roomId;
}

async function until(cond: () => boolean, ms = 5_000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("timeout");
    await new Promise((r) => setTimeout(r, 10));
  }
}

/** One `hc connect` over SSH; collects until `expected` bytes arrived, the channel closed, or `maxMs`. */
function collect(port: number, username: string, password: string, expected: number, maxMs: number): Promise<{ bytes: number; code: number | null; ended: "complete" | "closed" | "timeout" }> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let bytes = 0;
    let done = false;
    const finish = (code: number | null, ended: "complete" | "closed" | "timeout") => {
      if (done) return;
      done = true;
      try { conn.end(); } catch { /* gone */ }
      resolve({ bytes, code, ended });
    };
    const timer = setTimeout(() => finish(null, "timeout"), maxMs);
    conn
      .on("ready", () => {
        conn.exec("hc connect", (err, stream) => {
          if (err) return reject(err);
          stream.on("data", (d: Buffer) => {
            bytes += d.length;
            if (bytes >= expected) setTimeout(() => { clearTimeout(timer); finish(0, "complete"); }, 1_000);
          });
          stream.on("close", (code: number | null) => { clearTimeout(timer); finish(code, "closed"); });
        });
      })
      .on("error", (e) => { if (!done) { done = true; clearTimeout(timer); reject(e); } })
      .connect({ host: "127.0.0.1", port, username, password, readyTimeout: 8_000 });
  });
}

/** A stand-in for `hc connect` / `herdr remote-client-bridge` that writes `mib` MiB in 64 KiB chunks, then idles. */
const emitter = (mib: number) =>
  `const c=Buffer.alloc(65536,65);(async()=>{for(let i=0;i<${mib}*16;i++){if(!process.stdout.write(c))await new Promise(r=>process.stdout.once("drain",r));}})();setInterval(()=>{},1e9);`;

/** A real publisher behind a real bridge, one stand-in process per channel; `frames` is every payload the gate sent the host. */
function publisher(mib: number, frames: Record<string, unknown>[], log: (l: string) => void, ignoreFlow = false) {
  let agent: HerdGateAgent;
  const bridge = createSshBridge({
    send: (device, payload) => agent.send(device, payload),
    scopeOf: (device) => agent.scopeOf(device),
    resolveHc: () => "hc",
    spawnImpl: (_bin, _args, opts) => spawn(process.execPath, ["-e", emitter(mib)], opts),
  });
  const adapter: AgentAdapter = {
    info: () => ({ name: "stream-host", version: "0.0.0" }),
    // `ignoreFlow`: a publisher from before the hold existed — it never sees `ssh.flow`.
    onFrame: (device, payload) => {
      frames.push(payload as Record<string, unknown>);
      if (!ignoreFlow || (payload as { op?: string }).op !== "ssh.flow") bridge.handle(device, payload);
    },
    onDevices: () => {},
    onPairAsk: (ask: PairAsk) => ask.scope === "act",
    onCloudHello: (hello) => { bridge.setLimits(hello.limits?.ssh); },
  };
  return {
    bridge,
    async start(base: string, roomToken: string) {
      agent = new HerdGateAgent({ endpoint: base.replace("http", "ws") + "/v1/agent/ws", roomToken, adapter, log });
      agent.start();
      await agent.firstHello;
      return agent;
    },
  };
}

/**
 * One `hc connect` over SSH whose reader stalls until `release` — a phone on a link slower than the host.
 * `expected: Infinity` never completes on its own: the channel has to be closed for it.
 */
function collectStalled(port: number, username: string, password: string, expected: number, maxMs: number, release: Promise<void>) {
  let bytes = 0;
  const result = new Promise<{ bytes: number; code: number | null; ended: "complete" | "closed" | "timeout" }>((resolve, reject) => {
    const conn = new Client();
    let done = false;
    let watch: NodeJS.Timeout | null = null;
    const finish = (code: number | null, ended: "complete" | "closed" | "timeout") => {
      if (done) return;
      done = true;
      if (watch) clearInterval(watch);
      try { conn.end(); } catch { /* gone */ }
      resolve({ bytes, code, ended });
    };
    const timer = setTimeout(() => finish(null, "timeout"), maxMs);
    conn
      .on("ready", () => {
        conn.exec("hc connect", (err, stream) => {
          if (err) return reject(err);
          stream.pause();
          stream.on("data", (d: Buffer) => { bytes += d.length; });
          stream.on("close", (code: number | null) => { clearTimeout(timer); finish(code, "closed"); });
          void release.then(() => {
            stream.resume();
            if (!Number.isFinite(expected)) return;
            watch = setInterval(() => { if (bytes >= expected) { clearTimeout(timer); finish(0, "complete"); } }, 20);
          });
        });
      })
      .on("error", (e) => { if (!done) { done = true; clearTimeout(timer); reject(e); } })
      .connect({ host: "127.0.0.1", port, username, password, readyTimeout: 8_000 });
  });
  return { result, bytes: () => bytes };
}

test("a 20 MiB burst on a bridged channel arrives whole: the gate budgets stream frames by bytes and names them, the publisher paces inside them", { timeout: 120_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-stream-"));
  const cloudLog: string[] = [];
  const agentLog: string[] = [];
  let agent: HerdGateAgent;
  const bridge = createSshBridge({
    send: (device, payload) => agent.send(device, payload),
    scopeOf: (device) => agent.scopeOf(device),
    resolveHc: () => "hc",
    spawnImpl: (_bin, _args, opts) => spawn(process.execPath, ["-e", emitter(20)], opts),
  });
  const adapter: AgentAdapter = {
    info: () => ({ name: "stream-host", version: "0.0.0" }),
    onFrame: (device, payload) => { bridge.handle(device, payload); },
    onDevices: () => {},
    onPairAsk: (ask: PairAsk) => ask.scope === "act",
    onCloudHello: (hello) => { bridge.setLimits(hello.limits?.ssh); },
  };
  assert.deepEqual(bridge.limits, { ...LEGACY_SSH_LIMITS }, "before any gate has spoken, the host keeps the old contract");

  const cloud = await startCloud({
    accounts: [{ id: "a1", name: "owner", token: ACCOUNT }],
    log: (l: string) => cloudLog.push(l),
    ssh: { port: 0, keyPath: join(dir, "hostkey.json") },
  });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const roomToken = await provision(base);
    agent = new HerdGateAgent({ endpoint: base.replace("http", "ws") + "/v1/agent/ws", roomToken, adapter, log: (l: string) => agentLog.push(l) });
    agent.start();
    await agent.firstHello;
    assert.deepEqual(agent.limits, { ssh: SSH_STREAM_LIMITS }, "the gate's hello names its stream budget");
    assert.deepEqual(bridge.limits, { msgPerS: 540, msgBurst: 1080, bytesPerS: 0.9 * 16 * MiB, burstBytes: 0.9 * 64 * MiB }, "and the bridge took it, at nine tenths");
    assert.ok(20 * MiB * 4 / 3 < bridge.limits.burstBytes, "20 MiB of image is inside one burst");

    const device = await pairAct(base, await roomIdOf(base), "laptop");
    const expected = 20 * MiB;
    const r = await collect(cloud.ssh!.port!, device.id, device.secret, expected, 60_000);
    assert.equal(r.ended, "complete", `the stream ended by completing, not by ${r.ended}`);
    assert.equal(r.bytes, expected, "every byte of the 20 MiB arrived");
    assert.ok(!agentLog.some((l) => l.includes("disconnected")), `the publisher was never dropped: ${agentLog.join(" | ")}`);
    assert.ok(!cloudLog.some((l) => /rate/.test(l)), `the gate saw no flood: ${cloudLog.filter((l) => /rate/.test(l)).join(" | ")}`);
    bridge.closeAll();
    agent.stop();
  } finally {
    await cloud.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

/** A publisher socket with no bridge behind it: only the gate's budgets are under test. */
function rawAgent(base: string, roomToken: string) {
  const ws = new WebSocket(base.replace("http", "ws") + "/v1/agent/ws");
  const closed = new Promise<{ code: number; reason: string }>((res) => ws.once("close", (code, reason) => res({ code, reason: String(reason) })));
  const hello = new Promise<Record<string, unknown>>((res, rej) => {
    ws.on("message", (d) => { const m = JSON.parse(String(d)) as Record<string, unknown>; if (m.t === "hello") res(m); });
    ws.once("error", rej);
  });
  ws.on("open", () => ws.send(encode({ t: "hello", roomToken, info: { name: "raw", version: "0" } })));
  return { ws, closed, hello };
}

const dataFrame = (device: string, bytes: number) =>
  encode({ t: "frame", device, payload: { op: "ssh.data", ch: "x", b64: Buffer.alloc(bytes, 65).toString("base64") } });

test("the gate still cuts a publisher that outruns the stream budget by bytes — 1008 rate, said once", { timeout: 30_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-stream-cut-"));
  const lines: string[] = [];
  const cloud = await startCloud({
    accounts: [{ id: "a1", name: "owner", token: ACCOUNT }],
    log: (l: string) => lines.push(l),
    sshStreamLimits: { burstBytes: 2 * MiB, bytesPerS: MiB },
  });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const agent = rawAgent(base, await provision(base));
    const hello = await agent.hello;
    const limits = (hello.limits as { ssh: Record<string, number> }).ssh;
    assert.deepEqual([limits.burstBytes, limits.bytesPerS], [2 * MiB, MiB], "the hello names the configured budget");
    // 60 × 64 KiB frames (≈87 KB each on the wire) in one burst: 5 MiB against a 2 MiB burst.
    for (let i = 0; i < 60; i++) agent.ws.send(dataFrame("d_none", 64 * 1024));
    assert.deepEqual(await agent.closed, { code: 1008, reason: "rate" });
    const said = lines.filter((l) => /^refused agent 127\.0\.0\.1(#\S+)? rate$/.test(l));
    assert.equal(said.length, 1, `refused once, with the reason and without the token: ${lines.filter((l) => /rate/.test(l)).join(" | ")}`);
  } finally {
    await cloud.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("stream frames are not charged to the reply budget, and replies are still cut by count", { timeout: 30_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-stream-reply-"));
  const lines: string[] = [];
  const cloud = await startCloud({ accounts: [{ id: "a1", name: "owner", token: ACCOUNT }], log: (l: string) => lines.push(l) });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const agent = rawAgent(base, await provision(base));
    await agent.hello;
    // 1000 stream frames at once: eight times the reply budget, inside the stream's own message burst.
    for (let i = 0; i < 1000; i++) agent.ws.send(dataFrame("d_none", 8 * 1024));
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(agent.ws.readyState, WebSocket.OPEN, "a thousand stream frames did not trip the reply budget");
    for (let i = 0; i < 300; i++) agent.ws.send(encode({ t: "frame", device: "d_none", payload: { op: "view", n: i } }));
    assert.deepEqual(await agent.closed, { code: 1008, reason: "rate" }, "three hundred replies still do");
  } finally {
    await cloud.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a device slower than its host: the gate has the host hold that channel once the device's window shuts, and releases it when the device catches up", { timeout: 90_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-stream-slow-"));
  const cloudLog: string[] = [];
  const agentLog: string[] = [];
  const frames: Record<string, unknown>[] = [];
  const cloud = await startCloud({
    accounts: [{ id: "a1", name: "owner", token: ACCOUNT }],
    log: (l: string) => cloudLog.push(l),
    ssh: { port: 0, keyPath: join(dir, "hostkey.json") },
  });
  const base = `http://127.0.0.1:${cloud.port}`;
  const host = publisher(12, frames, (l: string) => agentLog.push(l));
  let agent: HerdGateAgent | null = null;
  try {
    const roomToken = await provision(base);
    agent = await host.start(base, roomToken);
    const device = await pairAct(base, await roomIdOf(base), "slow-phone");
    const expected = 12 * MiB;
    let release!: () => void;
    const client = collectStalled(cloud.ssh!.port!, device.id, device.secret, expected, 60_000, new Promise<void>((r) => (release = r)));
    await until(() => frames.some((f) => f.op === "ssh.flow" && f.paused === true), 30_000);
    const held = client.bytes();
    assert.ok(held < expected, `the host was told to hold the channel before the stream was through (${held} bytes read)`);
    assert.ok(!frames.some((f) => f.op === "ssh.closed"), "the channel stays open while held — a slow device is not a dropped one");
    release();
    const r = await client.result;
    assert.equal(r.ended, "complete", `the stream ended by completing, not by ${r.ended}`);
    assert.equal(r.bytes, expected, "every byte arrived once the device caught up");
    // Held first, released last, never twice in a row. How many cycles depends on timing: a host whose
    // pacer refilled during the hold may fill the gate's write buffer a second time before the device
    // catches up (seen as [true, false, true, false] under a loaded box) — each cycle is a hold and a release.
    // The release leaves the gate on drain, while the reader can finish the bytes already in flight first
    // (seen as [true] at the instant of completion under a loaded box): give the release frame its moment.
    const flows = () => frames.filter((f) => f.op === "ssh.flow").map((f) => f.paused);
    await until(() => flows().at(-1) === false, 5_000).catch(() => {});
    const seen = flows();
    assert.equal(seen[0], true, `held: ${JSON.stringify(seen)}`);
    assert.equal(seen.at(-1), false, `released last: ${JSON.stringify(seen)}`);
    assert.ok(seen.every((p, i) => i === 0 || p !== seen[i - 1]), `hold and release alternate: ${JSON.stringify(seen)}`);
    assert.ok(!agentLog.some((l) => l.includes("disconnected")), `the publisher was never dropped: ${agentLog.join(" | ")}`);
    assert.ok(!cloudLog.some((l) => /rate/.test(l)), `the gate saw no flood: ${cloudLog.filter((l) => /rate/.test(l)).join(" | ")}`);
  } finally {
    host.bridge.closeAll();
    agent?.stop();
    await cloud.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a host that ignores the hold: the gate closes that one channel past a bounded backlog instead of buffering the stream without end", { timeout: 90_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-stream-cap-"));
  const cloudLog: string[] = [];
  const agentLog: string[] = [];
  const frames: Record<string, unknown>[] = [];
  const cloud = await startCloud({
    accounts: [{ id: "a1", name: "owner", token: ACCOUNT }],
    log: (l: string) => cloudLog.push(l),
    ssh: { port: 0, keyPath: join(dir, "hostkey.json") },
  });
  const base = `http://127.0.0.1:${cloud.port}`;
  // 72 MiB from a process that is never held: the device's window (2 MiB) and the gate's write
  // buffer (2 MiB) fill, the hold is asked for and dropped on the floor, and the backlog climbs
  // to the cap at the stream budget's pace (~5 s) — or would, without the cap, without end.
  const host = publisher(72, frames, (l: string) => agentLog.push(l), true);
  let agent: HerdGateAgent | null = null;
  try {
    const roomToken = await provision(base);
    agent = await host.start(base, roomToken);
    const device = await pairAct(base, await roomIdOf(base), "stalled-phone");
    let release!: () => void;
    const client = collectStalled(cloud.ssh!.port!, device.id, device.secret, Infinity, 60_000, new Promise<void>((r) => (release = r)));
    await until(() => frames.some((f) => f.op === "ssh.close"), 30_000);
    const ops = frames.map((f) => f.op);
    assert.deepEqual(ops.filter((op) => op === "ssh.flow" || op === "ssh.close"), ["ssh.flow", "ssh.close"], `the hold was asked for exactly once, then the host was told to close: ${ops.filter((op) => op !== "ssh.data").join(",")}`);
    assert.ok(cloudLog.some((l) => /too slow/.test(l)), `the gate said why: ${cloudLog.filter((l) => /ssh/.test(l)).join(" | ")}`);
    // SSH semantics: a client learns of a close only once it has drained what was already sent
    // its way — the stalled device sees it the moment it reads again, with the gate's exit code.
    release();
    const r = await client.result;
    assert.equal(r.ended, "closed", "the channel was closed, not left to time out");
    assert.equal(r.code, 111, "closed the way the gate refuses a channel");
    assert.ok(!agentLog.some((l) => l.includes("disconnected")), `the publisher socket itself stays: ${agentLog.join(" | ")}`);
    assert.ok(!cloudLog.some((l) => /rate/.test(l)), `and nothing was a flood: ${cloudLog.filter((l) => /rate/.test(l)).join(" | ")}`);
  } finally {
    host.bridge.closeAll();
    agent?.stop();
    await cloud.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
