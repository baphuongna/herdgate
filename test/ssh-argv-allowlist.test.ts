/**
 * gate-data-plane #02 — a `read` device runs only the probes: `hc` argv is an allowlist per scope.
 *
 * Until 2026-12-20 the plugin answered `ssh.granted` and spawned ANY `hc <verb>` a paired device
 * asked for, `read` included: `hc exec -- sh -c …` on the host, from a phone that paired without
 * the host's approval. The table is `HC_ARGV` (plugin/server/ssh.mjs); this test walks it through
 * the real leg — ssh2 client, the cloud's sshd, the real bridge, a stand-in herdr-core that puts
 * every spawn on record.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { Client } from "ssh2";
import WebSocket from "ws";
import { startCloud } from "../src/cloud/gateway.ts";
import { HerdGateAgent } from "../src/agent/index.ts";
import { type AgentAdapter, type PairAsk } from "../src/agent/adapter.ts";
import { createSshBridge, HC_ARGV } from "../src/host/ssh.ts";
import { encode } from "../src/protocol/envelope.ts";

const FAKE_HC = join(import.meta.dirname, "fake-hc.helper.mjs");
const READ_REASON = /not available to read devices/;
const ACT_REASON = /not a supported Herdr or herdr-core command/;

type Scope = "read" | "act";
interface ExecResult { code: number | null; out: string }

function sshExec(opts: { port: number; username: string; password: string; cmd: string; write?: string[]; maxMs?: number }): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let out = "";
    const done = (r: ExecResult) => {
      try { conn.end(); } catch { /* already closed */ }
      resolve(r);
    };
    const timer = setTimeout(() => done({ code: null, out }), opts.maxMs ?? 8_000);
    conn
      .on("ready", () => {
        conn.exec(opts.cmd, (err, stream) => {
          if (err) return done({ code: -1, out: String(err) });
          stream.on("data", (d: Buffer) => (out += d.toString()));
          stream.stderr?.on?.("data", (d: Buffer) => (out += d.toString()));
          stream.on("close", (code: number | null) => { clearTimeout(timer); done({ code, out }); });
          if (opts.write) {
            let i = 0;
            const iv = setInterval(() => {
              if (i >= opts.write!.length) return clearInterval(iv);
              stream.write(opts.write![i]);
              i += 1;
            }, 30);
          }
        });
      })
      .on("error", (e) => { clearTimeout(timer); reject(e); })
      .connect({ host: "127.0.0.1", port: opts.port, username: opts.username, password: opts.password, readyTimeout: 8_000 });
  });
}

async function pairDevice(base: string, token: string, roomId: string, name: string, scope: Scope) {
  const ws = new WebSocket(base.replace("http", "ws") + "/v1/device/ws");
  await new Promise<void>((res, rej) => { ws.once("open", () => res()); ws.once("error", rej); });
  const inbox: Record<string, unknown>[] = [];
  const waiters: ((m: Record<string, unknown>) => void)[] = [];
  ws.on("message", (d) => { const m = JSON.parse(String(d)); const w = waiters.shift(); if (w) w(m); else inbox.push(m); });
  const next = (t: string) => new Promise<Record<string, unknown>>((res, rej) => {
    const hit = inbox.find((m) => m.t === t);
    if (hit) return res(hit);
    const timer = setTimeout(() => rej(new Error(`no ${t} in time`)), 5_000);
    waiters.push((m) => { if (m.t === t) { clearTimeout(timer); res(m); } });
  });
  const send = (m: Record<string, unknown>) => ws.send(encode(m));
  send({ t: "hello", accountToken: token, name });
  await next("hello");
  send({ t: "pair.begin", roomId, name, scope });
  const granted = (await next("pair.granted")) as { device: { id: string }; deviceSecret?: string };
  assert.ok(granted.deviceSecret, "pair.granted carries the one-time device secret");
  return { id: granted.device.id, secret: granted.deviceSecret!, ws };
}

const waitFor = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("hc argv is an allowlist per scope: read runs the probes, act runs the listed verbs, the rest is denied", async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-argv-"));
  const hcLog = join(dir, "hc.log");
  process.env.FAKE_HC_LOG = hcLog;
  const ACCOUNT = "argv-account-tok";
  const denials: string[] = [];

  let agent: HerdGateAgent;
  const bridge = createSshBridge({
    send: (device, payload) => agent.send(device, payload),
    scopeOf: (device) => agent.scopeOf(device),
    log: (line) => { if (String(line).includes("denied: hc")) denials.push(String(line)); },
    resolveHc: () => "hc",
    spawnImpl: (bin, args, opts) => spawn(process.execPath, [FAKE_HC, ...args], opts),
  });
  const adapter: AgentAdapter = {
    info: () => ({ name: "ssh-host", version: "0.0.0" }),
    onFrame: (device, payload) => { bridge.handle(device, payload); },
    onDevices: () => {},
    onPairAsk: (ask: PairAsk) => ask.scope === "act",
  };

  const cloud = await startCloud({ accounts: [{ id: "a1", name: "owner", token: ACCOUNT }], log: () => {}, ssh: { port: 0, keyPath: join(dir, "hostkey.json") } });
  const port = cloud.ssh?.port ?? 0;
  assert.ok(port > 0, "the ssh listener came up");
  const base = `http://127.0.0.1:${cloud.port}`;
  const hcLogText = () => (existsSync(hcLog) ? readFileSync(hcLog, "utf8") : "");
  const spawned = async (argv: string[], withinMs = 3_000) => {
    const needle = JSON.stringify({ argv });
    const until = Date.now() + withinMs;
    while (Date.now() < until) {
      if (hcLogText().includes(needle)) return true;
      await waitFor(50);
    }
    return false;
  };

  try {
    const code = (await fetch(`${base}/v1/agent/code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "ssh-host" }) }).then((r) => r.json())) as { code: string };
    await fetch(`${base}/v1/agent/approve`, { method: "POST", headers: { authorization: `Bearer ${ACCOUNT}`, "content-type": "application/json" }, body: JSON.stringify({ code: code.code }) });
    const st = (await fetch(`${base}/v1/agent/code/${code.code}/status`).then((r) => r.json())) as { roomToken?: string };
    agent = new HerdGateAgent({ endpoint: base.replace("http", "ws") + "/v1/agent/ws", roomToken: st.roomToken!, adapter, log: () => {} });
    agent.start();
    await agent.firstHello;

    // The room id through the owner's device-leg hello.
    const owner = new WebSocket(base.replace("http", "ws") + "/v1/device/ws");
    await new Promise<void>((res, rej) => { owner.once("open", () => res()); owner.once("error", rej); });
    const roomId = await new Promise<string>((res, rej) => {
      const t = setTimeout(() => rej(new Error("no hello with a room")), 5_000);
      owner.on("message", (d) => {
        const m = JSON.parse(String(d));
        if (m.t === "hello" && Array.isArray(m.agents) && m.agents[0]?.roomId) { clearTimeout(t); res(m.agents[0].roomId); }
      });
      owner.send(encode({ t: "hello", accountToken: ACCOUNT, name: "owner" }));
    });
    owner.close();

    const act = await pairDevice(base, ACCOUNT, roomId, "phone-act", "act");
    const read = await pairDevice(base, ACCOUNT, roomId, "phone-read", "read");

    // -- the table itself: read ⊂ act, and neither carries a verb that changes the trust boundary --
    for (const v of HC_ARGV.read) assert.ok(HC_ARGV.act.includes(v), `read's "${v}" is on act's list too`);
    for (const v of ["server stop", "update", "machine add", "rm", "put", "attach"]) {
      assert.ok(!HC_ARGV.read.includes(v) && !HC_ARGV.act.includes(v), `"${v}" is on no list`);
    }

    // -- 1. read: everything but the probes is refused, and nothing is spawned --
    const readDenied = ["hc run abc", "hc exec -- sh -c id", "hc send abc hello", "hc kill abc", "hc file get a", "hc server stop", "hc update", "hc machine add x", "hc rm abc", "hc put a b", "hc attach abc", "hc server", "hc", "hc --help"];
    for (const cmd of readDenied) {
      const r = await sshExec({ port, username: read.id, password: read.secret, cmd, maxMs: 5_000 });
      assert.equal(r.code, 111, `read + "${cmd}" is refused with exit 111`);
      assert.match(r.out, READ_REASON, `read + "${cmd}" says why`);
    }
    await waitFor(300);
    const afterRead = hcLogText();
    for (const cmd of readDenied) {
      const argv = cmd.split(/\s+/).slice(1);
      assert.ok(!afterRead.includes(JSON.stringify({ argv })), `read + "${cmd}" never spawned`);
    }
    assert.ok(denials.some((l) => l.includes("denied: hc exec (read)")), "the denial is on the host's log, with the verb and the scope");

    // -- 2. read: the probes run --
    for (const cmd of ["hc --version", "hc server status"]) {
      const argv = cmd.split(/\s+/).slice(1);
      await sshExec({ port, username: read.id, password: read.secret, cmd, maxMs: 1_500 });
      assert.ok(await spawned(argv), `read + "${cmd}" is spawned`);
    }
    assert.ok(HC_ARGV.read.includes("connect"), "read keeps the attach transport");

    // -- 3. act: the listed verbs run, the trust-boundary verbs do not --
    for (const cmd of ["hc run abc", "hc exec -- sh -c id", "hc send abc hi", "hc kill abc", "hc file get a", "hc server status"]) {
      const argv = cmd.split(/\s+/).slice(1);
      await sshExec({ port, username: act.id, password: act.secret, cmd, maxMs: 1_500 });
      assert.ok(await spawned(argv), `act + "${cmd}" is spawned`);
    }
    for (const cmd of ["hc server stop", "hc update", "hc machine add x", "hc rm abc", "hc put a b"]) {
      const r = await sshExec({ port, username: act.id, password: act.secret, cmd, maxMs: 5_000 });
      assert.equal(r.code, 111, `act + "${cmd}" is refused with exit 111`);
      assert.match(r.out, ACT_REASON, `act + "${cmd}" says why`);
    }
    await waitFor(300);
    const afterAct = hcLogText();
    assert.ok(!afterAct.includes(JSON.stringify({ argv: ["server", "stop"] })), "act never spawned `hc server stop`");
    assert.ok(!afterAct.includes(JSON.stringify({ argv: ["update"] })), "act never spawned `hc update`");

    // -- 4. inside `hc connect`, the JSON-RPC filter is unchanged: a mutating method never reaches herdr-core --
    const before = hcLogText();
    await sshExec({
      port, username: read.id, password: read.secret, cmd: "hc connect",
      write: [JSON.stringify({ jsonrpc: "2.0", id: 1, method: "server.stop", params: {} }) + "\n"],
      maxMs: 3_000,
    });
    const seen = hcLogText().slice(before.length);
    assert.ok(!seen.includes('"method":"server.stop"'), "the mutating method never reaches herdr-core under read");

    bridge.closeAll();
    agent.stop();
    read.ws.close();
    act.ws.close();
  } finally {
    await cloud.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
