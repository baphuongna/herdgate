/**
 * gate-data-plane #06 — `ssh.data` on the agent leg is binary once both hellos said so.
 *
 * The layout `[2 bytes LE header length][header JSON][raw bytes]`, negotiated by the publisher's hello
 * and the gate's; forced off by `HERDGATE_AGENT_BINARY=off` on either side; the text path untouched
 * for a peer of another version. Every consumer of an `ssh.data` takes the same bytes from a text
 * frame (`b64`) and a binary one (`bytes`). On the binary path no base64 is made or decoded on the
 * gate for a terminal byte (a spy on `Buffer.from(…, "base64")`), and the budgets charge the same
 * raw bytes on both paths.
 */

import assert from "node:assert/strict";
import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { Client } from "ssh2";
import WebSocket from "ws";
import { HerdGateAgent } from "../src/agent/index.ts";
import {
  AGENT_BINARY_HEADER_MAX,
  SSH_DATA_BYTES_MAX,
  checkPayload,
  decodeAgentBinary as gateDecode,
  encodeAgentBinary as gateEncode,
  streamCharge,
} from "../src/protocol/envelope.ts";
import { startCloud } from "../src/cloud/gateway.ts";
import * as pub from "../plugin/server/agent-binary.mjs";
import { createSshBridge } from "../plugin/server/ssh.mjs";
import { dialSsh, mintRoom, startTunnel } from "./tunnel.helper.ts";

const KiB = 1024;
const header = (device = "d1", extra: Record<string, unknown> = {}) => ({ v: 1, t: "frame", device, payload: { op: "ssh.data", ch: "c1", ...extra } });
const random = (n: number): Buffer => Buffer.from(Array.from({ length: n }, (_, i) => (i * 2654435761) >>> 8));

test("06 layout: [len][header][bytes] round-trips through the other side's codec — both copies agree", () => {
  for (const n of [0, 1, 64 * KiB, SSH_DATA_BYTES_MAX]) {
    const bytes = random(n);
    for (const [enc, dec, tag] of [
      [gateEncode, pub.decodeAgentBinary, "gate → publisher"],
      [pub.encodeAgentBinary, gateDecode, "publisher → gate"],
    ] as const) {
      const wire = enc(header("d_9", { stderr: true }), bytes);
      assert.ok(wire, `${tag}: ${n} bytes encoded`);
      assert.equal(wire.readUInt16LE(0), wire.length - n - 2, `${tag}: the header length is what precedes the bytes`);
      const back = dec(wire);
      assert.ok(back, `${tag}: ${n} bytes decoded`);
      const h = "header" in back ? back.header : back;
      assert.equal(h.device, "d_9", `${tag}: device`);
      assert.equal((h.payload as Record<string, unknown>).ch, "c1", `${tag}: ch`);
      assert.equal((h.payload as Record<string, unknown>).stderr, true, `${tag}: stderr`);
      assert.equal("b64" in (h.payload as object), false, `${tag}: no b64 in a binary header`);
      assert.ok(("bytes" in back ? back.bytes : (h.payload as { bytes: Buffer }).bytes).equals(bytes), `${tag}: ${n} bytes whole`);
    }
  }
});

test("06 layout: the publisher's decoder takes what a browser-style socket hands over — an ArrayBuffer, a view, a Buffer", () => {
  const bytes = random(1000);
  const wire = gateEncode(header(), bytes)!;
  const sliced = wire.buffer.slice(wire.byteOffset, wire.byteOffset + wire.byteLength) as ArrayBuffer;
  const roomy = Buffer.alloc(wire.length + 6);
  wire.copy(roomy, 3);
  const view = new Uint8Array(roomy.buffer, roomy.byteOffset + 3, wire.length); // a window inside a larger buffer: the window is the frame
  for (const [input, expect] of [
    [wire, bytes],
    [sliced, bytes],
    [view, bytes],
  ] as const) {
    const back = pub.decodeAgentBinary(input);
    assert.ok(back, `${input.constructor.name} decoded`);
    assert.ok(back.bytes.equals(expect), `${input.constructor.name}: the bytes, exactly the view's window`);
    assert.ok(gateDecode(input)?.bytes.equals(expect), `${input.constructor.name}: the gate's decoder too`);
  }
});

test("06 layout: a malformed frame is refused by both — truncated, overlong, not JSON, not a frame, not an ssh.data", () => {
  const good = gateEncode(header(), Buffer.from("x"))!;
  // (The bytes' length is the rest of the message — a WebSocket message is delimited, so a "cut payload"
  // is simply a shorter frame; what can lie is the header.)
  const cuts = [good.subarray(0, 1), good.subarray(0, 2), Buffer.alloc(0)];
  for (const cut of cuts) {
    assert.equal(gateDecode(cut), null, `gate refuses ${cut.length} bytes`);
    assert.equal(pub.decodeAgentBinary(cut), null, `publisher refuses ${cut.length} bytes`);
  }
  const lie = Buffer.from(good);
  lie.writeUInt16LE(0xffff, 0); // names a header longer than the frame
  assert.equal(gateDecode(lie), null, "gate: a header length past the frame");
  assert.equal(pub.decodeAgentBinary(lie), null, "publisher: a header length past the frame");
  const notJson = Buffer.concat([Buffer.from([3, 0]), Buffer.from("abc"), Buffer.from("x")]);
  assert.equal(gateDecode(notJson), null, "gate: header not JSON");
  assert.equal(pub.decodeAgentBinary(notJson), null, "publisher: header not JSON");
  for (const [h, why] of [
    [{ ...header(), t: "ping" }, "not a frame"],
    [{ ...header(), v: 2 }, "another version"],
    [{ ...header(), device: 7 }, "no device"],
    [header("d1", { op: "ssh.open", cmd: "hc connect" }), "not an ssh.data"],
    [{ t: "frame", device: "d1", payload: [1, 2] }, "payload not an object"],
  ] as const) {
    const wire = Buffer.concat([Buffer.from([0, 0]), Buffer.from(JSON.stringify(h))]);
    wire.writeUInt16LE(wire.length - 2, 0);
    assert.equal(pub.decodeAgentBinary(wire), null, `publisher refuses: ${why}`);
    if (why !== "not an ssh.data") assert.equal(gateDecode(wire), null, `gate refuses: ${why}`); // the gate's handler checks the op itself
  }
  assert.equal(gateEncode({ v: 1, t: "frame", device: "d1", payload: { op: "ssh.data", ch: "c1", pad: "x".repeat(AGENT_BINARY_HEADER_MAX) } }, Buffer.from("x")), null, "a header over the cap is not encoded");
});

test("06 negotiation: the gate answers `binary: true` only when asked and not forced off; an old publisher gets text and 1003 for a binary frame", async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-agent-binary-"));
  const cloud = await startCloud({ accounts: [{ id: "a1", name: "owner", token: "acct-tok" }], log: () => {}, ssh: { port: 0, keyPath: join(dir, "hostkey.json") } });
  const base = `http://127.0.0.1:${cloud.port}`;
  const wsBase = base.replace("http", "ws");
  const dial = async (hello: Record<string, unknown>): Promise<{ ws: WebSocket; reply: Record<string, unknown> }> => {
    const ws = new WebSocket(`${wsBase}/v1/agent/ws`);
    await new Promise<void>((ok, no) => {
      ws.once("open", () => ok());
      ws.once("error", no);
    });
    ws.send(JSON.stringify(hello));
    const reply = await new Promise<Record<string, unknown>>((ok) => ws.once("message", (data) => ok(JSON.parse(String(data)))));
    return { ws, reply };
  };
  try {
    const prev = process.env.HERDGATE_AGENT_BINARY;
    const { roomToken } = await mintRoom(base, "acct-tok", "negotiation-host");
    const info = { name: "negotiation-host", version: "0" };

    // Asked, nobody forced off → binary.
    let { ws, reply } = await dial({ v: 1, t: "hello", roomToken, info, binary: true } as Record<string, unknown>);
    assert.equal(reply.binary, true, "the gate takes the binary path when asked");
    // On a negotiated socket: a binary frame is for `ssh.data` and nothing else; a malformed one closes 1002.
    const closed = new Promise<{ code: number; reason: string }>((ok) => ws.once("close", (code, reason) => ok({ code, reason: reason.toString() })));
    ws.send(Buffer.from([5, 0, 1, 2]));
    assert.deepEqual(await closed, { code: 1002, reason: "bad binary frame" }, "a malformed binary frame closes 1002");

    ({ ws, reply } = await dial({ v: 1, t: "hello", roomToken, info, binary: true } as Record<string, unknown>));
    assert.equal(reply.binary, true);
    const closed2 = new Promise<{ code: number; reason: string }>((ok) => ws.once("close", (code, reason) => ok({ code, reason: reason.toString() })));
    const notData = gateEncode({ v: 1, t: "frame", device: "d_x", payload: { op: "ssh.open", ch: "c", cmd: "hc connect" } }, Buffer.alloc(0))!;
    ws.send(notData);
    assert.deepEqual(await closed2, { code: 1002, reason: "bad binary frame" }, "binary is for ssh.data only");

    // Asked, the gate forced off → text.
    process.env.HERDGATE_AGENT_BINARY = "off";
    ({ ws, reply } = await dial({ v: 1, t: "hello", roomToken, info, binary: true } as Record<string, unknown>));
    assert.equal(reply.binary, undefined, "HERDGATE_AGENT_BINARY=off on the gate refuses");
    const closed3 = new Promise<{ code: number; reason: string }>((ok) => ws.once("close", (code, reason) => ok({ code, reason: reason.toString() })));
    ws.send(gateEncode(header("d_x"), Buffer.from("x"))!);
    assert.deepEqual(await closed3, { code: 1003, reason: "binary not negotiated" }, "a binary frame on a text socket is a protocol error");
    delete process.env.HERDGATE_AGENT_BINARY;

    // Not asked (a publisher of another version) → text, and a text `ssh.data` is the path.
    ({ ws, reply } = await dial({ v: 1, t: "hello", roomToken, info }));
    assert.equal(reply.binary, undefined, "the gate does not offer what was not asked");
    const anyClose = new Promise<number | null>((ok) => ws.once("close", (c) => ok(c)));
    ws.send(JSON.stringify({ v: 1, t: "frame", device: "d_x", payload: { op: "ssh.data", ch: "c", b64: Buffer.from("hello").toString("base64") } }));
    const verdict = await Promise.race([anyClose, new Promise<null>((ok) => setTimeout(() => ok(null), 300))]);
    assert.equal(verdict, null, "a text ssh.data on a text socket is accepted (no close)");
    ws.close();

    // The publisher side forced off: HerdGateAgent does not ask, and does not take the answer.
    process.env.HERDGATE_AGENT_BINARY = "off";
    const agent = new HerdGateAgent({ endpoint: `${wsBase}/v1/agent/ws`, roomToken, adapter: { info: () => info, onFrame: () => {}, onDevices: () => {}, onPairAsk: () => false }, binary: true });
    agent.start();
    await agent.firstHello;
    assert.equal(agent.binary, false, "HERDGATE_AGENT_BINARY=off on the host refuses too");
    agent.stop();
    delete process.env.HERDGATE_AGENT_BINARY;
    if (prev === undefined) delete process.env.HERDGATE_AGENT_BINARY;
    else process.env.HERDGATE_AGENT_BINARY = prev;

    // Asked with the option off → text.
    const plain = new HerdGateAgent({ endpoint: `${wsBase}/v1/agent/ws`, roomToken, adapter: { info: () => info, onFrame: () => {}, onDevices: () => {}, onPairAsk: () => false }, binary: false });
    plain.start();
    await plain.firstHello;
    assert.equal(plain.binary, false, "the option refuses");
    plain.stop();
  } finally {
    await cloud.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("06 consumers: a text ssh.data and a binary one with the same bytes reach the same Buffer — the plugin bridge, the sshd, the agent client", async () => {
  const x = random(70 * KiB);
  const y = random(64 * KiB);
  // The plugin bridge: device → host. The child's stdin is what the device typed, whichever way it came.
  const stdin = new PassThrough();
  const got: Buffer[] = [];
  stdin.on("data", (d: Buffer) => got.push(d));
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin, kill() {} }) as unknown as ChildProcess & { stdout: PassThrough; stdin: PassThrough };
  const bridge = createSshBridge({ send: () => {}, scopeOf: () => "act", resolve: () => "hc", spawnImpl: () => child });
  bridge.handle("d1", { op: "ssh.open", ch: "c1", cmd: "hc connect" });
  bridge.handle("d1", { op: "ssh.data", ch: "c1", b64: x.toString("base64") });
  bridge.handle("d1", { op: "ssh.data", ch: "c1", bytes: y });
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(Buffer.concat(got).equals(Buffer.concat([x, y])), "plugin bridge: text then binary, the same bytes to the child");
  bridge.closeAll();

  // The sshd: host → device, through a real SSH channel. And the agent client: bytes → binary frame on the wire.
  const t = await startTunnel({ log: () => {}, fakeHc: join(import.meta.dirname, "fake-hc.helper.mjs") });
  try {
    assert.equal(t.agent.binary, true, "the tunnel's host is on the binary path by default");
    const { conn } = await dialSsh(t.sshPort, t.dev.id, t.dev.secret);
    const opened = new Promise<[string, string]>((ok) => {
      const iv = setInterval(() => {
        const c = t.chans()[0];
        if (c) {
          clearInterval(iv);
          ok(c);
        }
      }, 20);
    });
    const out: Buffer[] = [];
    const exec = await new Promise<import("ssh2").ClientChannel>((ok, no) => conn.exec("hc connect", (e, s) => (e ? no(e) : ok(s))));
    exec.on("data", (d: Buffer) => out.push(d));
    const [device, ch] = await opened;
    const sshd = t.cloud.ssh!;
    assert.equal(sshd.onHostFrame(device, { op: "ssh.data", ch, b64: x.toString("base64") }), true, "text ssh.data accepted");
    assert.equal(sshd.onHostFrame(device, { op: "ssh.data", ch, bytes: y }), true, "binary ssh.data accepted");
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(Buffer.concat(out).equals(Buffer.concat([x, y])), `sshd: text then binary, the same bytes to the device (got ${Buffer.concat(out).length})`);
    // The host's agent client: `bytes` rides a binary frame, `b64` is decoded and sent binary too, `sendText` is the text shape.
    out.length = 0;
    t.agent.send(device, { op: "ssh.data", ch, bytes: x });
    t.agent.send(device, { op: "ssh.data", ch, b64: y.toString("base64") });
    t.agent.sendText(device, { op: "ssh.data", ch, bytes: Buffer.concat([x, y]) });
    await new Promise((r) => setTimeout(r, 400));
    assert.ok(Buffer.concat(out).equals(Buffer.concat([x, y, x, y])), `agent client: bytes, b64, and a text frame on the binary socket all arrive (${Buffer.concat(out).length} bytes)`);
    conn.end();
  } finally {
    await t.close();
  }
});

test("06 gate: on the binary path no base64 is made or decoded for a terminal byte; on the text path it is — and both carry the burst whole", async () => {
  const burst = 4 * 1024 * 1024;
  const wide = { sshStreamLimits: { msgPerS: 10_000, msgBurst: 20_000, bytesPerS: 256 * 1024 * 1024, burstBytes: 256 * 1024 * 1024 } };
  const run = async (binary: boolean): Promise<{ bytes: number; b64Calls: number }> => {
    const prev = process.env.HERDGATE_AGENT_BINARY;
    const prevBurst = process.env.BURST_BYTES;
    if (!binary) process.env.HERDGATE_AGENT_BINARY = "off";
    process.env.BURST_BYTES = String(burst); // the burst stand-in reads its size from the environment it inherits
    const t = await startTunnel({ log: () => {}, cloud: wide });
    // The spy: a long string decoded as base64 — a terminal frame on the text path, nothing else in this flow.
    const BF = Buffer as unknown as { from: typeof Buffer.from };
    const orig = Buffer.from;
    let b64Calls = 0;
    try {
      assert.equal(t.agent.binary, binary, `negotiated=${binary}`);
      const { conn } = await dialSsh(t.sshPort, t.dev.id, t.dev.secret);
      const got: Buffer[] = [];
      const exec = await new Promise<import("ssh2").ClientChannel>((ok, no) => conn.exec("hc connect", (e, s) => (e ? no(e) : ok(s))));
      exec.on("data", (d: Buffer) => got.push(d));
      BF.from = function (this: unknown, v: unknown, enc?: string) {
        if (typeof v === "string" && enc === "base64" && v.length > 4096) b64Calls++;
        return (orig as (...a: unknown[]) => Buffer).apply(this === undefined || this === globalThis ? Buffer : this, arguments as unknown as Parameters<typeof Buffer.from>);
      } as typeof Buffer.from;
      const code = await new Promise<number | null>((ok) => exec.on("close", (c: number | null) => ok(c)));
      BF.from = orig;
      const bytes = Buffer.concat(got).length;
      assert.equal(code, 0, `exit code`);
      conn.end();
      return { bytes, b64Calls };
    } finally {
      BF.from = orig;
      await t.close();
      if (prev === undefined) delete process.env.HERDGATE_AGENT_BINARY;
      else process.env.HERDGATE_AGENT_BINARY = prev;
      if (prevBurst === undefined) delete process.env.BURST_BYTES;
      else process.env.BURST_BYTES = prevBurst;
    }
  };
  const bin = await run(true);
  assert.equal(bin.bytes, burst, "binary: the burst whole");
  assert.equal(bin.b64Calls, 0, "binary: no base64 of a terminal byte anywhere in this process (the gate included)");
  const text = await run(false);
  assert.equal(text.bytes, burst, "text: the burst whole");
  assert.ok(text.b64Calls > 0, `text: the gate decoded the frames as base64 (${text.b64Calls} calls)`);
});

test("06 budgets: the same raw bytes cost the same on both paths — the pacer's chars, the gate's stream charge, the table's two limits", () => {
  const raw = 64 * KiB;
  const asText = Math.ceil((raw * 4) / 3);
  assert.equal(pub.frameChars({ op: "ssh.data", ch: "c", bytes: Buffer.alloc(raw) }), asText + 96, "pacer: a raw frame is charged as its base64");
  assert.equal(pub.frameChars({ op: "ssh.data", ch: "c", b64: "A".repeat(asText) }), asText + 96, "pacer: the same frame as text");
  assert.equal(streamCharge(0, raw), asText + 96, "gate: the binary charge is the text it would have been");
  assert.equal(streamCharge(asText + 96), asText + 96, "gate: a text frame is its bytes");
  assert.equal(pub.frameChars({ op: "ssh.closed", ch: "c", code: 0 }), 96, "a frame without bytes is its envelope");
  // The table: one row, both limits; a payload carries its bytes one way.
  assert.equal(checkPayload({ op: "ssh.data", ch: "c", bytes: Buffer.alloc(SSH_DATA_BYTES_MAX) }), null);
  assert.equal(checkPayload({ op: "ssh.data", ch: "c", bytes: Buffer.alloc(SSH_DATA_BYTES_MAX + 1) }), "ssh.data.bytes");
  assert.equal(checkPayload({ op: "ssh.data", ch: "c", b64: "A".repeat(400_000) }), null);
  assert.equal(checkPayload({ op: "ssh.data", ch: "c", b64: "A".repeat(400_001) }), "ssh.data.b64");
  assert.equal(checkPayload({ op: "ssh.data", ch: "c" }), "ssh.data.b64", "no bytes at all");
  assert.equal(checkPayload({ op: "ssh.data", ch: "c", b64: "AA==", bytes: Buffer.from("x") }), "ssh.data.b64", "both ways at once");
  // The publisher's `send` frames what the bridge hands it; the bridge hands raw bytes.
  const sent: Record<string, unknown>[] = [];
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill() {} }) as unknown as ChildProcess & { stdout: PassThrough };
  const bridge = createSshBridge({ send: (_, p) => sent.push(p as Record<string, unknown>), scopeOf: () => "act", resolve: () => "hc", spawnImpl: () => child });
  bridge.handle("d1", { op: "ssh.open", ch: "c1", cmd: "hc connect" });
  child.stdout.write(Buffer.alloc(64 * KiB, 66)); // a full frame leaves at once (FLUSH_BYTES)
  bridge.closeAll();
  const frame = sent.find((p) => p.op === "ssh.data");
  assert.ok(Buffer.isBuffer(frame?.bytes) && (frame?.bytes as Buffer).length === 64 * KiB, "host → device: the frame carries raw bytes");
  assert.equal("b64" in (frame ?? {}), false, "and no b64 — the publisher's send decides the wire");
});

test("06 the publisher's sendFrame: binary on a negotiated socket, the text envelope otherwise, the same bytes either way", () => {
  const bytes = random(64 * KiB);
  const payload = { op: "ssh.data", ch: "c1", bytes };
  // What plugin/server/index.mjs does for `send`, in both modes — through the two codecs.
  const wireBinary = pub.encodeAgentBinary(pub.binaryFrameHeader("d1", payload), bytes)!;
  const wireText = JSON.stringify({ v: 1, t: "frame", device: "d1", payload: { ...payload, bytes: undefined, b64: bytes.toString("base64") } });
  const fromBinary = gateDecode(wireBinary)!;
  const fromText = JSON.parse(wireText) as { payload: { b64: string } };
  assert.ok(fromBinary.bytes.equals(bytes), "binary wire → the gate's decoder");
  assert.ok(Buffer.from(fromText.payload.b64, "base64").equals(bytes), "text wire → JSON + base64");
  assert.equal("bytes" in fromText.payload, false, "JSON never carries a Buffer");
  // A control frame is never binary: it has no bytes to carry.
  assert.equal(pub.frameChars({ op: "ssh.closed", ch: "c1" }), 96);
});

test("06 live loop: the publisher on the binary path carries 12 MiB whole through the tunnel", async () => {
  const t = await startTunnel({ log: () => {}, cloud: { sshStreamLimits: { msgPerS: 10_000, msgBurst: 20_000, bytesPerS: 256 * 1024 * 1024, burstBytes: 256 * 1024 * 1024 } } });
  try {
    const { conn } = await dialSsh(t.sshPort, t.dev.id, t.dev.secret);
    const got: Buffer[] = [];
    const exec = await new Promise<import("ssh2").ClientChannel>((ok, no) => conn.exec("hc connect", (e, s) => (e ? no(e) : ok(s))));
    exec.on("data", (d: Buffer) => got.push(d));
    const code = await new Promise<number | null>((ok) => exec.on("close", (c: number | null) => ok(c)));
    assert.equal(code, 0);
    assert.equal(Buffer.concat(got).length, 12 * 1024 * 1024, "12 MiB, whole");
    conn.end();
  } finally {
    await t.close();
  }
});
