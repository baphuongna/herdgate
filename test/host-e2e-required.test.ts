/**
 * gate-identity #01 (review 2026-12-19, HIGH-1): the host closes its own plaintext door.
 *
 * The publisher speaks Noise_XX to every paired device, but until now a frame that arrived in the clear
 * went straight to its op handler — even for a device whose session was already up. A relay that wants
 * the data only has to swallow the handshake and ask in the device's name (`{op:"view"}`): the host
 * answered. Two rules fix that, both here, against the real publisher:
 *
 *   Rule A (always): a device whose session is READY may send only `e2e`, `e2e.*` and `ping` in the
 *                    clear; anything else answers `{op:"error", code:"e2e-required"}` and the op never runs.
 *   Rule B (`HERDGATE_REQUIRE_E2E=1`): the same before the handshake. Off by default — the host SDK
 *                                    (`src/host/*`) has no E2E and an older PWA cannot say why it is stuck.
 *
 * The SSH leg (`ssh.*`) is not this door: it has no encrypted form until gate-identity 06.
 *
 *   node --test test/host-e2e-required.test.ts
 */
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import { DeviceChannel, generateKeyPair } from "../plugin/server/e2e.mjs";

const INDEX = new URL("../plugin/server/index.mjs", import.meta.url).pathname;
const DEVICE = "d1";

type Recv = Record<string, unknown> & { t?: string };

/** A herdr that answers `api snapshot` and `pane list`, and records every call it gets. */
function recordingHerdr(dir: string): { bin: string; calls: () => string[] } {
  const snap = { id: "cli:api:snapshot", result: { snapshot: { version: "0.9.5", protocol: 22, workspaces: [], agents: [] } } };
  const panes = { id: "cli:pane:list", result: { panes: [{ pane_id: "w1:p1", workspace_id: "w1", cwd: "/src", terminal_title: "bash", terminal_id: "t1" }] } };
  const log = join(dir, "herdr-calls");
  writeFileSync(log, "");
  const bin = join(dir, "herdr");
  writeFileSync(bin, `#!/bin/sh
echo "$1 $2" >> "${log}"
case "$1 $2" in
  "api snapshot") printf '%s\\n' '${JSON.stringify(snap)}' ;;
  "pane list") printf '%s\\n' '${JSON.stringify(panes)}' ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  return { bin, calls: () => readFileSync(log, "utf8").split("\n").filter(Boolean) };
}

interface Host {
  hello: () => Recv;
  fromHost: Recv[];
  calls: () => string[];
  stderr: () => string;
  send: (payload: Record<string, unknown>) => void;
  /** The first frame from the host at or after `since` that satisfies `check`. */
  wait: (check: (p: Recv) => boolean, what: string, since?: number) => Promise<Recv>;
  /** A frame check by op name. */
  op: (name: string) => (p: Recv) => boolean;
  /** The device's half of the handshake, driven the way the PWA drives it. */
  handshake: () => Promise<DeviceChannel>;
  close: () => Promise<void>;
}

async function startHost(env: Record<string, string> = {}): Promise<Host> {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-e2e-required-"));
  const herdr = recordingHerdr(dir);
  const server = createServer();
  const wss = new WebSocketServer({ noServer: true });
  let hello: Recv | null = null;
  const fromHost: Recv[] = [];
  const sockets = new Set<WebSocket>();
  server.on("upgrade", (req, sock, head) => wss.handleUpgrade(req, sock, head, (ws) => {
    sockets.add(ws);
    ws.on("message", (d) => {
      const m = JSON.parse(String(d)) as Recv;
      if (m.t === "hello") {
        hello = m;
        ws.send(JSON.stringify({ v: 1, t: "hello", roomId: "r", devices: [{ id: DEVICE, name: "phone", scope: "read" }] }));
        return;
      }
      if (m.t === "frame" && m.device === DEVICE) fromHost.push(m.payload as Recv);
    });
  }));
  await new Promise<void>((res) => server.listen(0, "127.0.0.1", res));
  const port = (server.address() as AddressInfo).port;

  const configDir = join(dir, "config");
  const stateDir = join(dir, "state");
  mkdirSync(configDir, { recursive: true });
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(join(configDir, "herdgate.env"), `HERDGATE_URL=http://127.0.0.1:${port}\nHERDGATE_ROOM_TOKEN=rt\n`);
  const child = spawn(process.execPath, [INDEX, "serve"], {
    env: {
      ...process.env,
      ...env,
      HERDR_ENV: "1",
      HERDR_PLUGIN_ID: "dev.herdgate.host",
      HERDR_PLUGIN_CONFIG_DIR: configDir,
      HERDR_PLUGIN_STATE_DIR: stateDir,
      HERDR_BIN_PATH: herdr.bin,
      HERDGATE_SETTINGS: join(dir, "settings.json"),
      HERDGATE_PUBLISHER_CHILD: "1",
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (d: Buffer) => (stderr += d));

  const wait = async (check: (p: Recv) => boolean, what: string, since = 0): Promise<Recv> => {
    const t0 = Date.now();
    for (;;) {
      const hit = fromHost.slice(since).find(check);
      if (hit) return hit;
      if (Date.now() - t0 > 15_000) throw new Error(`no ${what} in time — stderr: ${stderr.slice(0, 400)}`);
      await new Promise((r) => setTimeout(r, 25));
    }
  };
  const op = (name: string) => (p: Recv) => p?.op === name;
  const send = (payload: Record<string, unknown>) => {
    for (const ws of sockets) ws.send(JSON.stringify({ v: 1, t: "frame", device: DEVICE, payload }));
  };
  // The publisher says hello the moment its socket opens; its connect-time publish settles just after.
  for (let i = 0; i < 400 && !hello; i++) await new Promise((r) => setTimeout(r, 25));
  if (!hello) throw new Error(`no hello — stderr: ${stderr.slice(0, 400)}`);
  await new Promise((r) => setTimeout(r, 600));

  const handshake = async (): Promise<DeviceChannel> => {
    const ch = new DeviceChannel(await generateKeyPair());
    send({ op: "e2e.init", ...(await ch.begin()) });
    const reply = await wait(op("e2e.reply"), "e2e.reply");
    send({ op: "e2e.finish", ...(await ch.acceptReply(reply as unknown as { e: string; c: string })) });
    await wait(op("e2e.ready"), "e2e.ready");
    assert.ok(ch.ready());
    return ch;
  };

  return {
    hello: () => hello!,
    fromHost,
    calls: herdr.calls,
    stderr: () => stderr,
    send,
    wait,
    op,
    handshake,
    close: async () => {
      child.kill("SIGKILL");
      await new Promise<void>((res) => server.close(() => res()));
      wss.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

const e2eRequired = (p: Recv) => p?.op === "error" && p.code === "e2e-required";
/** The herdr calls a term op makes - what "the op ran" looks like from outside. */
const termCalls = (host: Host) => host.calls().filter((c) => c === "pane list" || c.startsWith("agent read")).length;

test("Rule A: once a device's session is up, its plaintext frames answer e2e-required and the op never runs", async () => {
  const host = await startHost();
  try {
    const caps = (host.hello().info as { capabilities: string[] }).capabilities;
    assert.ok(caps.includes("e2e"), "the publisher says it speaks E2E");
    assert.ok(!caps.includes("e2e-required"), "and that it does not insist - Rule B is off");

    // Before the handshake the old behaviour stays: a plaintext term.list is served.
    let mark = host.fromHost.length;
    host.send({ op: "term.list" });
    await host.wait(host.op("term.list"), "a plaintext term.list before the handshake", mark);
    assert.equal(termCalls(host), 1, "the op ran");

    const ch = await host.handshake();

    // The encrypted path is the path. (The term ops are throttled to one a second per device, and the
    // plaintext call above used this second.)
    await new Promise((r) => setTimeout(r, 1_100));
    mark = host.fromHost.length;
    host.send(await ch.send({ op: "term.list" }));
    const sealed = await host.wait(host.op("e2e"), "the encrypted term.list", mark);
    assert.equal((await ch.recv(sealed as unknown as { op: string; n: number; c: string })).op, "term.list");
    assert.equal(termCalls(host), 2, "the encrypted op ran");
    const ranBefore = termCalls(host);

    // Now the same ops in the clear: refused - and because the session is up, the refusal itself arrives
    // sealed, like every other answer to this device - and herdr was not asked again.
    mark = host.fromHost.length;
    host.send({ op: "term.list" });
    host.send({ op: "term.read", target: "w1:p1", lines: 20 });
    host.send({ op: "term.list" });
    for (let i = 0; i < 3; i++) {
      const sealed = await host.wait(host.op("e2e"), `sealed refusal ${i + 1}`, mark);
      mark = host.fromHost.indexOf(sealed) + 1; // the next refusal is the next sealed frame, in order
      assert.deepEqual(await ch.recv(sealed as unknown as { op: string; n: number; c: string }), { op: "error", code: "e2e-required", message: "this host answers this device only over its E2E session" });
    }
    assert.equal(host.fromHost.filter((p) => p.op === "e2e").length, 4, "the view before, then three refusals - nothing else was answered");
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(termCalls(host), ranBefore, "a refused op never reaches herdr");
    assert.equal(host.stderr().split("refused a plaintext").length - 1, 1, "one log line per device, not one per frame");
    assert.ok(!host.stderr().includes("w1:p1"), "the refusal log names the op, never its payload");

    // Ping is the exception: a liveness probe in the clear passes (and its answer comes back sealed).
    mark = host.fromHost.length;
    host.send({ op: "ping", n: 7 });
    const sealedPong = await host.wait(host.op("e2e"), "the pong", mark);
    const pong = await ch.recv(sealedPong as unknown as { op: string; n: number; c: string });
    assert.equal(pong.op, "pong");
    assert.equal(pong.n, 7);
  } finally {
    await host.close();
  }
});

test("Rule B (HERDGATE_REQUIRE_E2E=1): before the handshake only the handshake and ping pass; the hello says so", async () => {
  const host = await startHost({ HERDGATE_REQUIRE_E2E: "1" });
  try {
    const caps = (host.hello().info as { capabilities: string[] }).capabilities;
    assert.ok(caps.includes("e2e-required"), "a PWA can tell why nothing arrives");
    assert.ok(!host.fromHost.some((p) => p.op === "view"), "nothing was pushed in the clear on connect");

    let mark = host.fromHost.length;
    host.send({ op: "term.list" });
    await host.wait(e2eRequired, "e2e-required before the handshake", mark);
    mark = host.fromHost.length;
    host.send({ op: "term.read", target: "w1:p1", lines: 20 });
    await host.wait(e2eRequired, "e2e-required for a second op", mark);
    assert.equal(termCalls(host), 0, "neither op ran");

    mark = host.fromHost.length;
    host.send({ op: "ping", n: 1 });
    assert.equal((await host.wait(host.op("pong"), "pong before the handshake", mark)).n, 1, "ping passes");

    // The handshake is what a strict host waits for: both messages pass, then the op runs encrypted.
    const ch = await host.handshake();
    mark = host.fromHost.length;
    host.send(await ch.send({ op: "term.list" }));
    const sealed = await host.wait(host.op("e2e"), "the encrypted term.list", mark);
    assert.equal((await ch.recv(sealed as unknown as { op: string; n: number; c: string })).op, "term.list");
    assert.equal(termCalls(host), 1, "herdr ran for the encrypted op only");
  } finally {
    await host.close();
  }
});

test("the malicious-gate shape: a relay that swallows the handshake and asks in the device's name", async () => {
  // A relay between device and host can drop `e2e.reply` and send frames itself. With Rule B the host answers
  // nothing; with Rule B off the door is open until the device's session is up - which is why Rule B exists,
  // and why this test pins both halves.
  const strict = await startHost({ HERDGATE_REQUIRE_E2E: "1" });
  try {
    const ch = new DeviceChannel(await generateKeyPair());
    strict.send({ op: "e2e.init", ...(await ch.begin()) });
    const mark = strict.fromHost.length;
    strict.send({ op: "term.list" });
    strict.send({ op: "term.read", target: "w1:p1", lines: 20 });
    strict.send({ op: "view" });
    for (let i = 0; i < 3; i++) await strict.wait(e2eRequired, `refusal ${i + 1}`, mark);
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(termCalls(strict), 0, "the forged ops never ran");
    assert.ok(!strict.fromHost.slice(mark).some((p) => p.op === "term.list" || p.op === "view"), "and nothing was answered");
  } finally {
    await strict.close();
  }

  const lenient = await startHost();
  try {
    const mark = lenient.fromHost.length;
    lenient.send({ op: "term.list" });
    await lenient.wait(lenient.op("term.list"), "the forged term.list answered before any session exists (Rule B off)", mark);
  } finally {
    await lenient.close();
  }
});
