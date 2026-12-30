/**
 * gate-data-plane #04 — the herdgate-via/mobile bridge (`src/cloud/ssh-bridge.ts`) under slow readers.
 *
 * The bridge runs on Node's global WebSocket, which cannot be paused, and until #04 pumped both ways
 * with no backpressure at all. Now: the local TCP socket is paused while the gate has more than 512 KiB
 * of the bridge's data waiting, and resumed under 256 KiB; a TCP end that stays over 1 MiB for
 * `stallMs` has its session closed with the reason. A fake gate on a `ws` server stands in for the
 * cloud so each side can be made slow on purpose.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { connect, type Socket } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import { startSshBridge } from "../src/cloud/ssh-bridge.ts";

const MiB = 1024 * 1024;
const waitFor = async (label: string, check: () => boolean | Promise<boolean>, ms = 8_000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.fail(`timed out: ${label}`);
};

/** A fake cloud: accepts the bridge, answers its hello, records `bridge.data` per sid, can be made slow. */
function fakeGate() {
  const received = new Map<string, Buffer[]>();
  const frames: string[] = [];
  let gate: WebSocket | null = null;
  const wss = new WebSocketServer({ port: 0 });
  wss.on("connection", (ws) => {
    gate = ws;
    ws.on("message", (d) => {
      const m = JSON.parse(String(d)) as { t: string; sid?: string; b64?: string };
      if (m.t === "hello") ws.send(JSON.stringify({ v: 1, t: "hello", ok: true }));
      if (m.t === "bridge.open") received.set(m.sid!, []);
      if (m.t === "bridge.data") received.get(m.sid!)?.push(Buffer.from(m.b64!, "base64"));
      if (m.t === "bridge.close") frames.push(`close:${m.sid}`);
    });
  });
  return {
    wss,
    received,
    frames,
    get ws() { return gate; },
    port: () => (wss.address() as { port: number }).port,
    bytesOf: (sid: string) => Buffer.concat(received.get(sid) ?? []).length,
  };
}

test("bridge: a slow gate pauses the phone's socket and resumes it — nothing is closed, every byte crosses", async () => {
  const gate = fakeGate();
  await wssOnce(gate);
  const lines: string[] = [];
  const br = await startSshBridge({ cloudUrl: `http://127.0.0.1:${gate.port()}`, token: "t", bind: "127.0.0.1", port: 0, log: (l) => lines.push(l), stallMs: 5_000 });
  await br.whenReady;
  let sock: Socket | null = null;
  try {
    sock = connect(br.port, "127.0.0.1");
    await new Promise<void>((res, rej) => { sock!.once("connect", () => res()); sock!.once("error", rej); });
    const sid = await (async () => { await waitFor("bridge.open", () => gate.received.size > 0); return [...gate.received.keys()][0]; })();
    // The gate stops reading: its socket to the bridge is paused.
    (gate.ws as unknown as { _socket: { pause(): void } })._socket.pause();
    const chunk = Buffer.alloc(64 * 1024, 7);
    for (let i = 0; i < 48; i++) sock.write(chunk); // 3 MiB
    await new Promise((r) => setTimeout(r, 600));
    assert.ok(!sock.destroyed, "the phone's socket is alive while the gate is slow");
    assert.ok(!gate.frames.some((f) => f.startsWith("close:")), "no session was closed");
    assert.ok(!lines.some((l) => /closed|progress/.test(l)), `no stall was declared: ${lines.join(" | ")}`);
    (gate.ws as unknown as { _socket: { resume(): void } })._socket.resume();
    await waitFor("every byte at the gate", () => gate.bytesOf(sid) === 3 * MiB);
    assert.equal(gate.bytesOf(sid), 3 * MiB, "every byte crossed once the gate read again");
  } finally {
    sock?.destroy();
    await br.close();
    gate.wss.close();
  }
});

test("bridge: a phone that stops reading past the deadline loses its session with the reason; one that comes back keeps it", async () => {
  const gate = fakeGate();
  await wssOnce(gate);
  const lines: string[] = [];
  const br = await startSshBridge({ cloudUrl: `http://127.0.0.1:${gate.port()}`, token: "t", bind: "127.0.0.1", port: 0, log: (l) => lines.push(l), stallMs: 1_200 });
  await br.whenReady;
  try {
    // --- comes back in time: the stream waits and arrives whole ---
    let sock = connect(br.port, "127.0.0.1");
    await new Promise<void>((res, rej) => { sock.once("connect", () => res()); sock.once("error", rej); });
    await waitFor("bridge.open (1)", () => gate.received.size === 1);
    const sid1 = [...gate.received.keys()][0];
    let got = 0;
    sock.on("data", (d: Buffer) => { got += d.length; });
    sock.pause(); // not reading
    const push = (sid: string, total: number) => {
      const block = Buffer.alloc(64 * 1024, 9);
      for (let off = 0; off < total; off += block.length) gate.ws!.send(JSON.stringify({ v: 1, t: "bridge.data", sid, b64: block.toString("base64") }));
    };
    push(sid1, 6 * MiB); // past what the kernel takes for a paused socket: the bridge is holding
    await new Promise((r) => setTimeout(r, 700)); // under the deadline
    assert.ok(!sock.destroyed, "a phone back within the deadline keeps its session");
    sock.resume();
    await waitFor("the 6 MiB arrive", () => got >= 6 * MiB);
    assert.equal(got, 6 * MiB, "every byte arrived after the pause");
    assert.ok(!gate.frames.some((f) => f === `close:${sid1}`), "the session was not closed");
    sock.destroy();

    // --- never comes back: closed with the reason ---
    sock = connect(br.port, "127.0.0.1");
    await new Promise<void>((res, rej) => { sock.once("connect", () => res()); sock.once("error", rej); });
    await waitFor("bridge.open (2)", () => gate.received.size === 2);
    const sid2 = [...gate.received.keys()].find((s) => s !== sid1)!;
    sock.pause(); // never reads again
    const closed = new Promise<void>((res) => sock.on("close", () => res()));
    push(sid2, 12 * MiB);
    await waitFor("the bridge declares the stall", () => lines.some((l) => l.includes(sid2) && /no progress/.test(l)), 6_000);
    await waitFor("bridge.close reaches the gate", () => gate.frames.includes(`close:${sid2}`));
    // A paused socket only learns of the close when it reads again: EOF is waiting for it.
    sock.resume();
    await closed;
  } finally {
    await br.close();
    gate.wss.close();
  }
});

function wssOnce(gate: { wss: WebSocketServer }): Promise<void> {
  if (gate.wss.address()) return Promise.resolve();
  return new Promise((r) => gate.wss.once("listening", () => r()));
}
