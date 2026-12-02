/*
 * Robustness of the hc backend and its framed connection, over a fake herdr-core on a real socket:
 * a failed reopen of the shared events stream must not crash the process, concurrent subscribers
 * share one stream, one throwing listener or consumer must not starve the rest, and a stale attach
 * failure must not unregister a newer attach of the same terminal.
 */

import assert from "node:assert/strict";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { HcBackend } from "../adapter/hc-backend.ts";
import { HcConnection } from "../adapter/hc/connection.ts";
import { socketTransport } from "../adapter/transport.ts";
import type { AttachStream, EventFields } from "../adapter/types.ts";
import { until } from "./helpers.ts";

const HEADER_BYTES = 9;
const FRAME_DATA = 0;
const FRAME_CLOSE = 2;
const HELLO = { generation: 1, framed: true, version: "test", core: { id: "fake", name: "fake core" }, methods: [], features: [] };

interface RpcCall {
  id: number;
  method: string;
  socket: net.Socket;
}

/** A herdr-core stand-in: answers hello, then frames; the test decides every answer. */
interface FakeCore {
  readonly path: string;
  readonly calls: RpcCall[];
  /** frames the client sent on a stream channel (its DATA: attach input, its CLOSE) */
  readonly streamFrames: Array<{ channel: number; kind: number; payload: Buffer; socket: net.Socket }>;
  reply(call: RpcCall, channel: number): void;
  replyError(call: RpcCall, kind: string, message: string): void;
  sendFrame(socket: net.Socket, channel: number, kind: number, payload?: Buffer): void;
  sendLine(socket: net.Socket, channel: number, message: unknown): void;
  close(): Promise<void>;
}

function encodeFrame(channel: number, kind: number, payload: Buffer): Buffer {
  const header = Buffer.alloc(HEADER_BYTES);
  header.writeUInt32LE(channel, 0);
  header[4] = kind;
  header.writeUInt32LE(payload.length, 5);
  return Buffer.concat([header, payload]);
}

/** A socket path no other test or run shares: a named pipe on Windows, a unix socket elsewhere. */
function freshPath(): string {
  const unique = `hvtest-${process.pid}-${Math.random().toString(36).slice(2)}`;
  return process.platform === "win32" ? `\\\\.\\pipe\\${unique}` : join(tmpdir(), `${unique}.sock`);
}

async function startFakeCore(onCall: (call: RpcCall, core: FakeCore) => void = () => {}): Promise<FakeCore> {
  const path = freshPath();
  const sockets: net.Socket[] = [];
  const calls: RpcCall[] = [];
  const streamFrames: FakeCore["streamFrames"] = [];

  const core: FakeCore = {
    path,
    calls,
    streamFrames,
    reply: (call, channel) => core.sendLine(call.socket, 0, { jsonrpc: "2.0", id: call.id, result: { channel } }),
    replyError: (call, kind, message) => core.sendLine(call.socket, 0, { jsonrpc: "2.0", id: call.id, error: { code: -1, message, data: { kind } } }),
    sendFrame: (socket, channel, kind, payload = Buffer.alloc(0)) => {
      socket.write(encodeFrame(channel, kind, payload));
    },
    sendLine: (socket, channel, message) => {
      core.sendFrame(socket, channel, FRAME_DATA, Buffer.from(`${JSON.stringify(message)}\n`));
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };

  const server = net.createServer((socket) => {
    sockets.push(socket);
    let buffer = Buffer.alloc(0);
    let framed = false;
    socket.on("error", () => {});
    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!framed) {
        // the client's hello is one plain line; the answer is one plain line, then framing starts
        const newline = buffer.indexOf(0x0a);
        if (newline < 0) return;
        buffer = buffer.subarray(newline + 1);
        framed = true;
        socket.write(`${JSON.stringify({ jsonrpc: "2.0", id: 0, result: HELLO })}\n`);
      }
      while (buffer.length >= HEADER_BYTES) {
        const length = buffer.readUInt32LE(5);
        if (buffer.length < HEADER_BYTES + length) break;
        const channel = buffer.readUInt32LE(0);
        const kind = buffer[4]!;
        const payload = Buffer.from(buffer.subarray(HEADER_BYTES, HEADER_BYTES + length));
        buffer = buffer.subarray(HEADER_BYTES + length);
        if (channel === 0 && kind === FRAME_DATA) {
          const message = JSON.parse(payload.toString("utf8")) as { id: number; method: string };
          const call: RpcCall = { id: message.id, method: message.method, socket };
          calls.push(call);
          onCall(call, core);
        } else {
          streamFrames.push({ channel, kind, payload, socket });
        }
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(path, () => resolve());
  });
  return core;
}

const callsTo = (core: FakeCore, method: string): RpcCall[] => core.calls.filter((call) => call.method === method);

/** An attach stream that records what the core pushed, so a test can see whether bytes arrived. */
function recordingStream(): AttachStream & { ended: string[] } {
  const ended: string[] = [];
  return {
    ended,
    push: () => {},
    acknowledge: () => {},
    end: (reason: string) => {
      ended.push(reason);
    },
  };
}

test("a failed reopen of the events stream tells every listener subscribe_failed instead of crashing", async (t) => {
  // the first stream opens, then herdr-core drops it; every later open is refused
  let opened = 0;
  const core = await startFakeCore((call, fake) => {
    if (call.method !== "events.subscribe") return;
    opened += 1;
    if (opened === 1) {
      fake.reply(call, 10);
      fake.sendFrame(call.socket, 10, FRAME_CLOSE);
    } else {
      fake.replyError(call, "unavailable", "herdr-core is down");
    }
  });
  t.after(() => core.close());
  const backend = new HcBackend({ socketPath: core.path });
  t.after(() => backend.close());

  const heard: EventFields[] = [];
  await backend.subscribe("A", [], (event) => heard.push(event));

  await until(() => heard.some((event) => event.type === "subscribe_failed"), 15_000);
  assert.ok(opened >= 2, "the reopen was attempted before it gave up");
});

test("concurrent subscribers share one events.subscribe stream and each hears an event once", async (t) => {
  const core = await startFakeCore((call, fake) => {
    if (call.method === "events.subscribe") fake.reply(call, 10);
  });
  t.after(() => core.close());
  const backend = new HcBackend({ socketPath: core.path });
  t.after(() => backend.close());

  const first: EventFields[] = [];
  const second: EventFields[] = [];
  await Promise.all([
    backend.subscribe("A", [], (event) => first.push(event)),
    backend.subscribe("B", [], (event) => second.push(event)),
  ]);
  assert.equal(callsTo(core, "events.subscribe").length, 1, "two devices must not open two streams");

  core.sendLine(core.calls[0]!.socket, 10, { jsonrpc: "2.0", method: "event", params: { type: "pane.created", terminal: "t1" } });
  await until(() => first.length === 1 && second.length === 1);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(first.length, 1, "device A hears the event once");
  assert.equal(second.length, 1, "device B hears the event once");
});

test("a listener that throws does not stop the other listeners hearing the event", async (t) => {
  const core = await startFakeCore((call, fake) => {
    if (call.method === "events.subscribe") fake.reply(call, 10);
  });
  t.after(() => core.close());
  const backend = new HcBackend({ socketPath: core.path });
  t.after(() => backend.close());

  const heard: EventFields[] = [];
  await backend.subscribe("A", [], () => {
    throw new Error("listener bug");
  });
  await backend.subscribe("B", [], (event) => heard.push(event));

  core.sendLine(core.calls[0]!.socket, 10, { jsonrpc: "2.0", method: "event", params: { type: "pane.created" } });
  await until(() => heard.length === 1);
  assert.equal(heard[0]!.type, "pane.created");
});

test("a consumer whose onData throws ends only its own channel, the line keeps serving the others", async (t) => {
  const core = await startFakeCore((call, fake) => {
    if (call.method !== "events.subscribe") return;
    fake.reply(call, callsTo(fake, "events.subscribe").length === 1 ? 10 : 11);
  });
  t.after(() => core.close());
  const connection = new HcConnection(() => socketTransport(core.path));
  t.after(() => connection.close());

  let closedReason: Record<string, unknown> | null | undefined;
  await connection.open("events.subscribe", {}, {
    onData: () => {
      throw new Error("consumer bug");
    },
    onClose: (reason) => {
      closedReason = reason;
    },
  });
  const healthy: Uint8Array[] = [];
  await connection.open("events.subscribe", {}, { onData: (bytes) => healthy.push(bytes), onClose: () => {} });

  const socket = core.calls[0]!.socket;
  core.sendFrame(socket, 10, FRAME_DATA, Buffer.from("boom"));
  core.sendFrame(socket, 11, FRAME_DATA, Buffer.from("fine"));
  await until(() => healthy.length === 1 && closedReason !== undefined);
  assert.equal(closedReason?.["reason"], "consumer_error");
  assert.equal(Buffer.from(healthy[0]!).toString("utf8"), "fine");
});

test("a stale stream closing does not clear or reopen the stream that replaced it", async (t) => {
  const core = await startFakeCore((call, fake) => {
    if (call.method !== "events.subscribe") return;
    fake.reply(call, callsTo(fake, "events.subscribe").length === 1 ? 10 : 11);
  });
  t.after(() => core.close());
  const backend = new HcBackend({ socketPath: core.path });
  t.after(() => backend.close());

  await backend.subscribe("A", [], () => {});
  backend.unsubscribe("A");
  // the new device subscribes before herdr-core answers the old stream's close
  await backend.subscribe("B", [], () => {});
  const staleSocket = core.calls[0]!.socket;
  core.sendFrame(staleSocket, 10, FRAME_CLOSE);
  await new Promise((resolve) => setTimeout(resolve, 700));
  assert.equal(callsTo(core, "events.subscribe").length, 2, "the current stream stays; no third stream is opened");
});

test("a stale failed openAttach does not unregister a newer attach of the same terminal", async (t) => {
  const core = await startFakeCore();
  t.after(() => core.close());
  const backend = new HcBackend({ socketPath: core.path });
  t.after(() => backend.close());

  const firstOpen = backend.openAttach("dev", { terminal: "t", cols: 80, rows: 24, observe: false }, recordingStream());
  await until(() => callsTo(core, "terminal.attach").length === 1);
  const newer = backend.openAttach("dev", { terminal: "t", cols: 80, rows: 24, observe: false }, recordingStream());
  await until(() => callsTo(core, "terminal.attach").length === 2);

  core.replyError(callsTo(core, "terminal.attach")[0]!, "unavailable", "the first attach failed");
  await assert.rejects(firstOpen);
  core.reply(callsTo(core, "terminal.attach")[1]!, 20);
  await newer;

  backend.inputAttach("dev", "t", new TextEncoder().encode("ls\n"));
  await until(() => core.streamFrames.some((frame) => frame.channel === 20 && frame.kind === FRAME_DATA));
});
