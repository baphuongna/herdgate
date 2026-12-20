/**
 * gate-data-plane #05 — bridge frames are binary, like the TCP edge.
 *
 * After a hello in which both sides said `binary: true`, `bridge.data` rides one binary WebSocket frame per
 * chunk — `[n][sid][payload]` (`src/protocol/envelope.ts`, a copy in `src/cloud/ssh-bridge.ts`, which ships
 * alone). Text is the fallback for an old bridge or an old gate; a malformed binary header closes 1002.
 * A fake gate on a `ws` server stands in for the cloud so the frames can be read raw.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { connect, type Socket } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import { startSshBridge } from "../src/cloud/ssh-bridge.ts";
import { startCloud } from "../src/cloud/gateway.ts";
import WebSocketClient from "ws";
import { decodeBridgeBinary, encodeBridgeBinary, encode } from "../src/protocol/envelope.ts";

function listening(wss: WebSocketServer) {
  if (wss.address()) return Promise.resolve();
  return new Promise<void>((r) => wss.once("listening", () => r()));
}
const waitFor = async (label: string, check: () => boolean, ms = 8_000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.fail(`timed out: ${label}`);
};

/** A fake cloud that answers the bridge's hello, records raw frames, and can push frames back. */
function fakeGate(sayBinary: boolean) {
  const raw: { binary: boolean; data: Buffer }[] = [];
  let gate: WebSocket | null = null;
  const wss = new WebSocketServer({ port: 0 });
  wss.on("connection", (ws) => {
    gate = ws;
    ws.on("message", (data, isBinary) => {
      raw.push({ binary: isBinary, data: Buffer.from(data as Buffer) });
      if (!isBinary) {
        const m = JSON.parse(String(data)) as { t?: string };
        if (m.t === "hello") ws.send(JSON.stringify({ v: 1, t: "hello", ok: true, ...(sayBinary ? { binary: true } : {}) }));
      }
    });
  });
  return { wss, raw, get ws() { return gate; }, port: () => (wss.address() as { port: number }).port };
}

async function tcpClient(port: number): Promise<{ sock: Socket; got: Buffer[]; closed: Promise<void> }> {
  const sock = connect(port, "127.0.0.1");
  await new Promise<void>((res, rej) => { sock.once("connect", () => res()); sock.once("error", rej); });
  const got: Buffer[] = [];
  sock.on("data", (d: Buffer) => got.push(d));
  const closed = new Promise<void>((res) => sock.on("close", () => res()));
  return { sock, got, closed };
}

test("the codec: [n][sid][payload] round-trips, and refuses what does not fit", () => {
  const cases: [string, Buffer][] = [["bs_1", Buffer.alloc(0)], ["bs_1", Buffer.alloc(64 * 1024, 3)], ["a".repeat(64), Buffer.from("x")]];
  for (const [sid, payload] of cases) {
    const frame = encodeBridgeBinary(sid, payload)!;
    assert.equal(frame[0], sid.length);
    const back = decodeBridgeBinary(frame)!;
    assert.equal(back.sid, sid);
    assert.ok(back.payload.equals(payload), "payload bytes intact");
  }
  assert.equal(encodeBridgeBinary("", Buffer.from("x")), null, "no empty sid");
  assert.equal(encodeBridgeBinary("a".repeat(65), Buffer.from("x")), null, "no sid over 64");
  assert.equal(decodeBridgeBinary(Buffer.alloc(0)), null);
  assert.equal(decodeBridgeBinary(Buffer.from([0, 1, 2])), null, "n = 0");
  assert.equal(decodeBridgeBinary(Buffer.from([5, 1, 2])), null, "sid cut short");
  assert.equal(decodeBridgeBinary(Buffer.from([255, 1])), null, "n over the cap");
  // A view into a larger buffer (what undici's arraybuffer path may hand over) decodes by its own bounds.
  const big = Buffer.concat([Buffer.from([9, 9, 9]), encodeBridgeBinary("bs_9", Buffer.from("hey"))!]);
  const view = big.subarray(3);
  assert.deepEqual(decodeBridgeBinary(new Uint8Array(view.buffer, view.byteOffset, view.byteLength)), { sid: "bs_9", payload: Buffer.from("hey") });
});

test("a gate that says binary gets binary `bridge.data`, and its binary frames reach the phone's TCP socket", async () => {
  const gate = fakeGate(true);
  await listening(gate.wss);
  const lines: string[] = [];
  const br = await startSshBridge({ cloudUrl: `http://127.0.0.1:${gate.port()}`, token: "t", bind: "127.0.0.1", port: 0, log: (l) => lines.push(l) });
  await br.whenReady;
  assert.ok(lines.some((l) => l.includes("binary frames")), `the bridge logged the negotiation: ${lines.join(" | ")}`);
  let sock: Socket | null = null;
  try {
    const phone = await tcpClient(br.port);
    sock = phone.sock;
    await waitFor("bridge.open at the gate", () => gate.raw.some((r) => !r.binary && String(r.data).includes("bridge.open")));
    const open = JSON.parse(String(gate.raw.find((r) => !r.binary && String(r.data).includes("bridge.open"))!.data)) as { sid: string };
    const sid = open.sid;
    assert.ok(sid, "the session id is on the (text) bridge.open");

    // phone → gate: binary frames, no base64 anywhere.
    const bytes = Buffer.alloc(300 * 1024);
    for (let i = 0; i < bytes.length; i += 4) bytes.writeUInt32BE(i >>> 0, i);
    phone.sock.write(bytes);
    await waitFor("every chunk at the gate", () => {
      const got = gate.raw.filter((r) => r.binary).map((r) => decodeBridgeBinary(r.data)).filter((f): f is NonNullable<typeof f> => !!f && f.sid === sid);
      return got.reduce((n, f) => n + f.payload.length, 0) >= bytes.length;
    });
    const frames = gate.raw.filter((r) => r.binary).map((r) => decodeBridgeBinary(r.data));
    assert.ok(frames.length > 0 && frames.every((f) => f && f.sid === sid), "every data frame is binary, addressed to the session");
    const rejoined = Buffer.concat(frames.map((f) => f!.payload));
    assert.ok(rejoined.equals(bytes), "the gate's side reads the phone's bytes back intact, in order");
    assert.ok(!gate.raw.some((r) => !r.binary && String(r.data).includes('"b64"')), "no text bridge.data on a binary socket");

    // gate → phone: a binary frame lands on the TCP socket.
    const reply = Buffer.from("SSH-2.0-herdgate\r\n");
    gate.ws!.send(encodeBridgeBinary(sid, reply)!);
    await waitFor("the reply on the phone's socket", () => Buffer.concat(phone.got).length >= reply.length);
    assert.ok(Buffer.concat(phone.got).subarray(0, reply.length).equals(reply), "the phone reads the gate's bytes");
    phone.sock.end();
    await phone.closed;
  } finally {
    sock?.destroy();
    await br.close();
    gate.wss.close();
  }
});

test("a gate that does not say binary keeps the text path — both ways", async () => {
  const gate = fakeGate(false);
  await listening(gate.wss);
  const lines: string[] = [];
  const br = await startSshBridge({ cloudUrl: `http://127.0.0.1:${gate.port()}`, token: "t", bind: "127.0.0.1", port: 0, log: (l) => lines.push(l) });
  await br.whenReady;
  assert.ok(!lines.some((l) => l.includes("binary frames")), "no binary was agreed");
  let sock: Socket | null = null;
  try {
    const phone = await tcpClient(br.port);
    sock = phone.sock;
    await waitFor("bridge.open at the gate", () => gate.raw.some((r) => String(r.data).includes("bridge.open")));
    phone.sock.write(Buffer.from("hello phone"));
    await waitFor("the text bridge.data at the gate", () => gate.raw.some((r) => !r.binary && String(r.data).includes('"b64"')));
    assert.ok(gate.raw.every((r) => !r.binary), "nothing binary was sent");
    const m = JSON.parse(String(gate.raw.find((r) => String(r.data).includes('"b64"'))!.data)) as { t: string; sid: string; b64: string };
    assert.equal(m.t, "bridge.data");
    assert.equal(Buffer.from(m.b64, "base64").toString(), "hello phone");
    gate.ws!.send(JSON.stringify({ v: 1, t: "bridge.data", sid: m.sid, b64: Buffer.from("text back").toString("base64") }));
    await waitFor("the text reply on the phone's socket", () => Buffer.concat(phone.got).length > 0);
    assert.equal(Buffer.concat(phone.got).toString(), "text back");
  } finally {
    sock?.destroy();
    await br.close();
    gate.wss.close();
  }
});

test("the gate: binary only after both hellos; a malformed binary header closes 1002; text bridge.data still accepted on a binary socket", async () => {
  const ACCOUNT = "bridge-binary-owner";
  const cloud = await startCloud({ accounts: [{ id: "a", name: "owner", token: ACCOUNT }], log: () => {}, ssh: { port: 0, keyPath: `${process.env.TMPDIR ?? "/tmp"}/hg-bridge-binary-$$.json` } });
  const base = `http://127.0.0.1:${cloud.port}`;
  const url = base.replace("http", "ws") + "/v1/bridge/ws";
  const open = () => new Promise<WebSocketClient>((res, rej) => { const ws = new WebSocketClient(url); ws.on("error", () => {}); ws.once("open", () => res(ws)); ws.once("error", rej); });
  const nextMessage = (ws: WebSocketClient) => new Promise<{ data: Buffer; isBinary: boolean }>((res) => ws.once("message", (data, isBinary) => res({ data: Buffer.from(data as Buffer), isBinary: isBinary })));
  const closed = (ws: WebSocketClient) => new Promise<{ code: number; reason: string }>((res) => ws.on("close", (code, reason) => res({ code, reason: String(reason) })));
  try {
    // --- binary before hello: not a bridge socket's language yet ---
    const w0 = await open();
    const c0 = closed(w0);
    w0.send(Buffer.from([3, 97, 98, 99, 1, 2, 3]));
    assert.equal((await c0).code, 1003, "a binary frame before the hello is refused 1003");

    // --- hello without `binary`: the gate does not offer it, and binary is still refused ---
    const w1 = await open();
    const c1 = closed(w1);
    w1.send(encode({ t: "hello", bridgeToken: ACCOUNT }));
    const h1 = await nextMessage(w1);
    assert.equal(JSON.parse(String(h1.data)).binary, undefined, "no binary offered unless asked");
    w1.send(Buffer.from([3, 97, 98, 99]));
    assert.equal((await c1).code, 1003, "binary is refused on a text bridge socket");

    // --- hello with `binary: true`: offered back; a malformed frame closes 1002 ---
    const w2 = await open();
    const c2 = closed(w2);
    w2.send(encode({ t: "hello", bridgeToken: ACCOUNT, binary: true }));
    const h2 = await nextMessage(w2);
    assert.equal(JSON.parse(String(h2.data)).binary, true, "the gate answers binary: true when asked");
    w2.send(Buffer.from([9, 1, 2, 3])); // n = 9, three bytes of sid
    const how = await c2;
    assert.equal(how.code, 1002, `a malformed binary header closes 1002: ${how.code} ${how.reason}`);
    assert.equal(how.reason, "bad-frame");

    // --- on a binary socket, text is still the language of everything else ---
    const w3 = await open();
    const c3 = closed(w3);
    w3.send(encode({ t: "hello", bridgeToken: ACCOUNT, binary: true }));
    await nextMessage(w3);
    w3.send(encode({ t: "bridge.data", sid: "bs_none", b64: Buffer.from("x").toString("base64") })); // unknown sid: ignored, not fatal
    w3.send(encodeBridgeBinary("bs_none", Buffer.from("y"))!);
    w3.send(encode({ t: "bridge.close", sid: "bs_none" }));
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(w3.readyState, WebSocketClient.OPEN, "text and binary `bridge.data` for an unknown session are both harmless");
    w3.close();
    await c3;
  } finally {
    await cloud.close();
  }
});
