/**
 * gate-data-plane #07 — every inbound frame is checked against one table, and an oversized `ssh.data`
 * is answered, not dropped.
 *
 * Before: `decode()` checked `v` and `t`, every `case` checked its own fields by hand, and two of them
 * (`sshd.ts`, `plugin/server/ssh.mjs`) returned on a `ssh.data` over 400 000 characters without a word
 * — the one error a user would notice (a terminal that stopped filling). Now `FRAME_SHAPES` /
 * `PAYLOAD_SHAPES` in `src/protocol/envelope.ts` are the table; this test walks it against the handlers
 * and drives both legs with a frame too large.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { Client } from "ssh2";
import { startTunnel } from "./tunnel.helper.ts";
import { DeviceSock } from "./util2.ts";
import { startCloud } from "../src/cloud/gateway.ts";
import { checkFrame, checkPayload, encode, FRAME_SHAPES, PAYLOAD_SHAPES, SSH_DATA_B64_MAX, type Envelope, type SocketKind } from "../src/protocol/envelope.ts";
import { createSshBridge } from "../src/host/ssh.ts";

const root = join(import.meta.dirname, "..");

// ── the table against the handlers ──

test("the table names every `t` each gateway handler accepts, and nothing else", () => {
  // Each leg is its own module (architecture review ticket 02), so a handler's `case "…":` labels are its
  // module's, and the modules are read in the order the legs sit behind the gate.
  const legs: [SocketKind, string][] = [["agent", "src/cloud/legs/agent.ts"], ["bridge", "src/cloud/legs/bridge.ts"], ["device", "src/cloud/legs/ssh-ws.ts"], ["device", "src/cloud/legs/device.ts"]];
  const handlers: { kind: SocketKind; cases: Set<string> }[] = legs.map(([kind, file]) => {
    const src = readFileSync(join(root, file), "utf8");
    assert.equal([...src.matchAll(/\.on\("message"/g)].length, 1, `${file}: one message handler`);
    const cases = new Set<string>();
    for (const line of src.split("\n")) {
      const c = line.match(/case "([a-z][a-z0-9.-]*)":/);
      if (c) cases.add(c[1]);
      const h = line.match(/\bm\.t (!==|===) "(hello(\.prove)?|pair\.propose)"/);
      if (h && h[1] === "!==") cases.add(h[2]); // the hello flows that run before a switch
    }
    return { kind, cases };
  });
  assert.deepEqual(handlers.map((h) => h.kind), ["agent", "bridge", "device", "device"], "four message handlers: the agent, the bridge, /v1/ssh/ws (binary only, no table), the device");
  for (const h of [handlers[0], handlers[1], handlers[3]]) {
    const table = Object.keys(FRAME_SHAPES[h.kind]);
    const listed = [...h.cases].filter((t) => t !== "hello");
    for (const t of listed) assert.ok(table.includes(t), `${h.kind} handler accepts "${t}" — not in FRAME_SHAPES.${h.kind}`);
    for (const t of table) assert.ok(listed.includes(t) || t === "hello", `FRAME_SHAPES.${h.kind} lists "${t}" — the ${h.kind} handler has no such case`);
    if (h.kind === "device") assert.ok(h.cases.has("hello.prove"), "the device handler's hello.prove flow is counted");
  }
  assert.ok(!("frame" in FRAME_SHAPES.device) || "payload" in FRAME_SHAPES.device.frame.fields);
  // The sshd's and the plugin's ops are all on the payload table.
  const sshd = readFileSync(join(root, "src/cloud/sshd.ts"), "utf8");
  const plugin = readFileSync(join(root, "plugin/server/ssh.mjs"), "utf8");
  const index = readFileSync(join(root, "plugin/server/index.mjs"), "utf8");
  // The data plane's ops only: `ssh.*` (the sshd and the plugin's bridge) and `attachment.*` (the plugin).
  const ops = new Set<string>();
  for (const text of [sshd, plugin, index]) for (const m of text.matchAll(/op === "((?:ssh|attachment)\.[a-z.]+)"/g)) ops.add(m[1]);
  const table = Object.keys(PAYLOAD_SHAPES);
  for (const op of ops) assert.ok(table.includes(op) || op === "op", `"${op}" is handled — PAYLOAD_SHAPES must list it`);
  for (const op of table) assert.ok(ops.has(op), `PAYLOAD_SHAPES lists "${op}" — nothing handles it`);
});

test("checkFrame / checkPayload: the field is named, caps hold, and good frames pass", () => {
  const env = (t: string, rest: Record<string, unknown>): Envelope => ({ v: 1, t, ...rest });
  assert.equal(checkFrame(env("frame", { device: "d_1", payload: { op: "view" } }), "agent"), null);
  assert.equal(checkFrame(env("frame", { payload: { op: "view" } }), "agent"), "frame.device");
  assert.equal(checkFrame(env("frame", { device: 7, payload: {} }), "agent"), "frame.device");
  assert.equal(checkFrame(env("pair.response", { requestId: "r".repeat(129) }), "agent"), "pair.response.requestId");
  assert.equal(checkFrame(env("ping", {}), "agent"), null);
  assert.equal(checkFrame(env("ping", { n: "1" }), "agent"), "ping.n");
  assert.equal(checkFrame(env("bridge.open", { sid: "bs_1" }), "bridge"), null);
  assert.equal(checkFrame(env("bridge.data", { sid: "bs_1" }), "bridge"), "bridge.data.b64");
  assert.equal(checkFrame(env("bridge.data", { sid: "bs_1", b64: "A".repeat(SSH_DATA_B64_MAX + 1) }), "bridge"), "bridge.data.b64");
  assert.equal(checkFrame(env("bridge.open", { sid: "x".repeat(65) }), "bridge"), "bridge.open.sid");
  assert.equal(checkFrame(env("nonsense", {}), "bridge"), "nonsense", "a t that is not on the list");
  assert.equal(checkFrame(env("bridge.open", { sid: "bs_1" }), "device"), "bridge.open", "a bridge frame on a device socket");
  assert.equal(checkFrame(env("pair.begin", { roomId: "r_1", name: "phone", scope: "read" }), "device"), null);
  assert.equal(checkFrame(env("pair.begin", { roomId: "r_1", scope: "read" }), "device"), null, "a missing name is the handler's own refusal (it truncates long names, so the table does not cap them)");
  assert.equal(checkFrame(env("pair.begin", { roomId: "r_1", name: "p", scope: "admin" }), "device"), null, "meaning (the scope's value) is the handler's call, not the table's");
  assert.equal(checkFrame(env("hello", { accountToken: "t", name: "n" }), "device"), null);
  assert.equal(checkFrame(env("hello", { accountToken: 5 }), "device"), "hello.accountToken");
  assert.equal(checkFrame(env("wake", { device: "d", note: "n".repeat(70_000) }), "agent"), "wake.note");

  assert.equal(checkPayload({ op: "ssh.data", ch: "c1", b64: "AAAA" }), null);
  assert.equal(checkPayload({ op: "ssh.data", ch: "c1", b64: "A".repeat(SSH_DATA_B64_MAX + 1) }), "ssh.data.b64");
  assert.equal(checkPayload({ op: "ssh.data", ch: "c1" }), "ssh.data.b64");
  assert.equal(checkPayload({ op: "ssh.open", ch: "c1", cmd: "hc connect" }), null);
  assert.equal(checkPayload({ op: "ssh.open", ch: "c1", cmd: "x".repeat(20_000) }), "ssh.open.cmd");
  assert.equal(checkPayload({ op: "attachment.begin", id: "u1", name: "p.png", size: 10 }), null);
  assert.equal(checkPayload({ op: "attachment.chunk", id: "u1", seq: 0, dataBase64: "A".repeat(96 * 1024 + 1) }), "attachment.chunk.dataBase64");
  assert.equal(checkPayload({ op: "view" }), null, "a control op: the plugin's dispatch decides");
  assert.equal(checkPayload({ op: 5 }), "payload.op");
  assert.equal(checkPayload(null), "payload");
});

// ── through the gate ──

test("the gate answers a bad shape with bad-message naming the field — on the device and agent sockets", async () => {
  const ACCOUNT = "shapes-owner";
  const cloud = await startCloud({ accounts: [{ id: "a", name: "owner", token: ACCOUNT }], log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const dev = new DeviceSock(base.replace("http", "ws") + "/v1/device/ws");
    await dev.hello({ accountToken: ACCOUNT });
    await dev.send({ t: "pair.begin", name: "phone", scope: "read" }); // no roomId
    const err = await dev.expect("error");
    assert.equal(err.code, "bad-message");
    assert.equal(err.message, "pair.begin.roomId");
    await dev.send({ t: "pair.begin", roomId: "r".repeat(200), name: "phone", scope: "read" });
    assert.equal((await dev.expect("error")).message, "pair.begin.roomId");
    await dev.send({ t: "bridge.open", sid: "bs_1" }); // a bridge frame on a device socket
    assert.equal((await dev.expect("error")).message, "bridge.open");
    await dev.send({ t: "ping", n: 1 });
    assert.equal((await dev.expect("pong")).t, "pong", "a good frame still goes through");
    dev.close();

    // The agent, raw: a frame without its device is refused before anything is routed.
    const WebSocket = (await import("ws")).default;
    const code = (await fetch(`${base}/v1/agent/code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "h" }) }).then((r) => r.json())) as { code: string };
    await fetch(`${base}/v1/agent/approve`, { method: "POST", headers: { authorization: `Bearer ${ACCOUNT}`, "content-type": "application/json" }, body: JSON.stringify({ code: code.code }) });
    const st = (await fetch(`${base}/v1/agent/code/${code.code}/status`).then((r) => r.json())) as { roomToken: string };
    const agent = new WebSocket(base.replace("http", "ws") + "/v1/agent/ws");
    await new Promise<void>((res, rej) => { agent.once("open", () => res()); agent.once("error", rej); });
    const got: { t: string; code?: string; message?: string }[] = [];
    agent.on("message", (d) => got.push(JSON.parse(String(d))));
    agent.send(encode({ t: "hello", roomToken: st.roomToken }));
    await new Promise((r) => setTimeout(r, 200));
    agent.send(encode({ t: "frame", payload: { op: "view" } }));
    await new Promise((r) => setTimeout(r, 200));
    const refused = got.find((m) => m.t === "error" && m.code === "bad-message");
    assert.equal(refused?.message, "frame.device");
    assert.equal(agent.readyState, WebSocket.OPEN, "a bad shape is answered, the socket stays");
    agent.close();
  } finally {
    await cloud.close();
  }
});

test("an oversized ssh.data from the host: the device is told, the host is answered, the channel closes with the reason", { timeout: 60_000 }, async () => {
  const lines: string[] = [];
  // The echo stand-in, not the burst one: the channel's output is only what this test makes the host send.
  const t = await startTunnel({ log: (l) => lines.push(l), fakeHc: join(import.meta.dirname, "fake-hc.helper.mjs") });
  try {
    const result = await new Promise<{ out: string; code: number | null }>((resolve, reject) => {
      const conn = new Client();
      conn.on("error", reject);
      conn.on("ready", () => {
        conn.exec("hc connect", (err, stream) => {
          if (err) return reject(err);
          let out = "";
          stream.on("data", (d: Buffer) => (out += d.toString()));
          stream.stderr?.on?.("data", (d: Buffer) => (out += d.toString()));
          stream.on("close", (code: number | null) => { conn.end(); resolve({ out, code }); });
          // Once the gate has opened the channel on the host, the "host" sends one frame past the budget.
          // It is handed to the sshd the way the agent leg would (a frame that size cannot even cross
          // the agent socket's 256 KiB cap — the gate closes that socket, which is its own answer).
          const until = Date.now() + 5_000;
          const poll = setInterval(() => {
            const open = t.chans();
            if (open.length) {
              clearInterval(poll);
              const sshd = t.cloud.ssh!;
              for (const [device, ch] of open) assert.equal(sshd.onHostFrame(device, { op: "ssh.data", ch, b64: "A".repeat(SSH_DATA_B64_MAX + 1) }), true);
            } else if (Date.now() > until) {
              clearInterval(poll);
              conn.end();
              resolve({ out: "the gate never opened the channel on the host", code: null });
            }
          }, 20);
        });
      }).connect({ host: "127.0.0.1", port: t.sshPort, username: t.dev.id, password: t.dev.secret, readyTimeout: 8_000 });
    });
    assert.match(result.out, /frame from the host was too large/, `the device is told: ${JSON.stringify(result.out)}`);
    assert.equal(result.code, 111, "the channel closed with the gate's exit code");
    assert.ok(lines.some((l) => /frame too large/.test(l)), `the reason is on the gate's log: ${lines.filter((l) => /frame too large|closed/.test(l)).join(" | ")}`);
    // The gate answers the host before it ends the device's channel (sshd.ts: onHostFrame, an oversized
    // ssh.data), but that answer crosses the agent socket while the device's close does not: under the
    // suite's load it landed after this test had read the host (gate on c2930475, 1,134 green, this red;
    // alone 5 / 5). So the host's answer is waited for, not assumed.
    for (const until = Date.now() + 5_000; !t.hostReceived.some((h) => h.payload.op === "ssh.close") && Date.now() < until; ) await new Promise((r) => setTimeout(r, 20));
    const errs = t.hostReceived.map((h) => h.payload).filter((p) => p.op === "ssh.error" || p.op === "ssh.close");
    assert.ok(errs.some((p) => p.op === "ssh.error" && p.reason === "frame too large"), `the host is answered: ssh.error frame too large — got ${JSON.stringify(errs)}`);
    assert.ok(errs.some((p) => p.op === "ssh.close"), "and the channel is closed host-side");
  } finally {
    await t.close();
  }
});

test("an oversized ssh.data from the device: the plugin answers ssh.error and closes the channel, on the log", async () => {
  const sent: { op: string; [k: string]: unknown }[] = [];
  const lines: string[] = [];
  const bridge = createSshBridge({
    send: (_device, payload) => sent.push(payload as { op: string }),
    scopeOf: () => "act",
    log: (l) => lines.push(l),
    resolveHc: () => "hc",
    spawnImpl: () =>
      // A child that never says anything and never exits; the test ends the channel itself.
      spawn(process.execPath, ["-e", "process.stdin.on('data', () => {}); setInterval(() => {}, 1 << 30)"], { stdio: ["pipe", "pipe", "pipe"] }),
  });
  try {
    assert.equal(bridge.handle("d_phone", { op: "ssh.open", ch: "c1", cmd: "hc connect" }), true);
    assert.ok(sent.some((p) => p.op === "ssh.granted"), "the channel opened");
    bridge.handle("d_phone", { op: "ssh.data", ch: "c1", b64: "A".repeat(SSH_DATA_B64_MAX + 1) });
    const error = sent.find((p) => p.op === "ssh.error");
    assert.deepEqual(error, { op: "ssh.error", ch: "c1", reason: "frame too large" }, `the device is answered: ${JSON.stringify(sent)}`);
    assert.ok(sent.some((p) => p.op === "ssh.closed"), "the channel is closed");
    assert.ok(lines.some((l) => /frame too large/.test(l)), `on the host's log: ${lines.join(" | ")}`);
    // A frame inside the budget is fed as before (nothing said, nothing closed).
    sent.length = 0;
    bridge.handle("d_phone", { op: "ssh.open", ch: "c2", cmd: "hc connect" });
    bridge.handle("d_phone", { op: "ssh.data", ch: "c2", b64: "QUJD" });
    assert.ok(!sent.some((p) => p.op === "ssh.error" || (p.op === "ssh.closed" && p.ch === "c2")), "a frame inside the budget is not an error");
  } finally {
    bridge.closeAll();
  }
});
