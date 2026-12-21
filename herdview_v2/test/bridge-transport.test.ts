import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { HELLO_TIMEOUT_MS } from "../src/lib/protocol/envelope.ts";
import { LIMITS } from "../src/lib/protocol/hv.ts";
import { openTransport, RETRY_DELAYS_MS, type TransportHandlers } from "../src/lib/client/transport.ts";

const rpc = { hv: 1, kind: "rpc", backend: "hc", method: "terminal.list", id: "r1" } as const;
const hello = { hv: 1, kind: "hello", scope: "read", backends: [{ backend: "hc", online: true }], limits: LIMITS } as const;

function fixture(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sockets: Socket[] = [];
  class Socket {
    static OPEN = 1;
    readyState = 0;
    wire: Record<string, unknown>[] = [];
    extensions = "";
    onopen?: () => void;
    onclose?: (event: { code: number; reason: string }) => void;
    onmessage?: (event: { data: string }) => void;
    closedWith?: number;
    constructor() { sockets.push(this); }
    close(code?: number) { this.closedWith = code; this.readyState = 3; }
    send(text: string) { this.wire.push(JSON.parse(text)); }
    open() { this.readyState = 1; this.onopen?.(); }
    loss(code = 1012, reason = "") { this.readyState = 3; this.onclose?.({ code, reason }); }
    message(envelope: Record<string, unknown>) { this.onmessage?.({ data: JSON.stringify({ v: 1, ...envelope }) }); }
  }
  const savedSocket = globalThis.WebSocket;
  globalThis.WebSocket = Socket as unknown as typeof WebSocket;
  t.after(() => { globalThis.WebSocket = savedSocket; });
  const changes: string[] = [];
  const payloads: Parameters<TransportHandlers["onPayload"]>[0][] = [];
  const transport = openTransport("ws://mock/ws", "fixture", {
    onStatus: (status) => changes.push(status),
    onHello: () => changes.push("hello"),
    onPayload: (p) => payloads.push(p),
  });
  t.after(() => transport.close());
  return { transport, sockets, changes, payloads };
}

test("bridge status precedes adapter hello; stale sockets cannot dispatch messages or tear down the replacement", (t) => {
  const { transport, sockets, changes, payloads } = fixture(t);
  const first = sockets[0]!;
  first.open();
  assert.deepEqual(first.wire, [{ v: 1, t: "hello", token: "fixture" }]);
  assert.equal(transport.send(rpc), false);
  first.message({ t: "hello", ...hello });
  assert.deepEqual(changes, ["connecting", "online", "hello"]);
  assert.equal(transport.send(rpc), true);
  first.loss();
  assert.equal(transport.status, "reconnecting");
  t.mock.timers.tick(150);
  const second = sockets[1]!;
  second.open();
  assert.equal(transport.send(rpc), false);
  second.message({ t: "hello", ...hello });
  first.open();
  first.loss();
  first.message({ t: "hello", ...hello });
  const response = { hv: 1, kind: "rpc.result", id: "r1", ok: true, result: {} };
  first.message({ t: "frame", payload: response });
  second.message({ t: "frame", payload: response });
  assert.deepEqual(changes, ["connecting", "online", "hello", "reconnecting", "reconnecting", "online", "hello"]);
  assert.deepEqual(payloads, [response]);
  assert.equal(transport.send(rpc), true);
  second.loss();
  transport.close();
  t.mock.timers.tick(HELLO_TIMEOUT_MS);
  assert.equal(sockets.length, 2);
  assert.equal(transport.status, "idle");
});

test("gate hello alone allows only hello.ask; missing adapter hello hits the handshake deadline", (t) => {
  const { transport, sockets, changes } = fixture(t);
  const socket = sockets[0]!;
  socket.open();
  socket.message({ t: "hello", session: "gate" });
  assert.equal(transport.status, "online");
  assert.equal(transport.send(rpc), false);
  assert.deepEqual(socket.wire[1], { v: 1, t: "frame", payload: { hv: 1, kind: "hello.ask" } });
  socket.message({ t: "frame", payload: { ...hello, scope: "invalid" } });
  t.mock.timers.tick(HELLO_TIMEOUT_MS);
  assert.equal(socket.closedWith, 4001);
  socket.message({ t: "frame", payload: hello });
  assert.deepEqual(changes, ["connecting", "online", "offline"]);
  assert.equal(transport.send(rpc), false);
});

test("gate adapter hello lifts the send barrier and is not delivered twice", (t) => {
  const { transport, sockets, changes } = fixture(t);
  const socket = sockets[0]!;
  socket.open();
  socket.message({ t: "hello", session: "gate" });
  socket.message({ t: "frame", payload: hello });
  socket.message({ t: "frame", payload: hello });
  t.mock.timers.tick(HELLO_TIMEOUT_MS);
  assert.deepEqual(changes, ["connecting", "online", "hello"]);
  assert.equal(transport.send(rpc), true);
});

test("a refused bridge connection stays offline without automatic retries", (t) => {
  const { transport, sockets } = fixture(t);
  const socket = sockets[0]!;
  socket.open();
  socket.message({ t: "error", code: "unauthorized", message: "refused" });
  socket.loss(4003);
  t.mock.timers.tick(HELLO_TIMEOUT_MS);
  assert.equal(sockets.length, 1);
  assert.equal(transport.status, "offline");
});

test("a socket that never opens is retried on the reconnect backoff after the hello deadline, not left offline", (t) => {
  const { transport, sockets, changes } = fixture(t);
  const first = sockets[0]!;
  t.mock.timers.tick(HELLO_TIMEOUT_MS);
  assert.equal(transport.status, "reconnecting");
  assert.equal(first.readyState, 3);
  // Backoff, not a tight loop: no new socket before the first backoff step (150 ms).
  t.mock.timers.tick(149);
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(1);
  assert.equal(sockets.length, 2);
  // A second hung attempt backs off further (500 ms).
  t.mock.timers.tick(HELLO_TIMEOUT_MS);
  t.mock.timers.tick(499);
  assert.equal(sockets.length, 2);
  t.mock.timers.tick(1);
  const third = sockets[2]!;
  // The abandoned socket opening late cannot take over.
  first.open();
  assert.deepEqual(first.wire, []);
  third.open();
  third.message({ t: "hello", ...hello });
  assert.equal(transport.status, "online");
  assert.deepEqual(changes, ["connecting", "reconnecting", "reconnecting", "reconnecting", "reconnecting", "online", "hello"]);
  assert.equal(transport.send(rpc), true);
  assert.equal(changes.includes("offline"), false);
});

test("retry delays follow RETRY_DELAYS_MS, then stay at 30 s from the eighth retry on", (t) => {
  assert.deepEqual([...RETRY_DELAYS_MS], [150, 500, 1000, 2000, 4000, 8000, 16_000]);
  const { transport, sockets } = fixture(t);
  const delays = [150, 500, 1000, 2000, 4000, 8000, 16_000, 30_000, 30_000];
  for (const [index, delay] of delays.entries()) {
    const socket = sockets.at(-1)!;
    socket.loss();
    assert.equal(transport.status, "reconnecting");
    t.mock.timers.tick(delay - 1);
    assert.equal(sockets.length, index + 1, `retry ${index + 1} waits ${delay} ms`);
    t.mock.timers.tick(1);
    assert.equal(sockets.length, index + 2, `retry ${index + 1} dials at ${delay} ms`);
  }
  assert.equal(sockets.length, 10);
});

test("drop closes the socket, takes the reconnecting path, and dials again after 150 ms", (t) => {
  const { transport, sockets, changes } = fixture(t);
  const first = sockets[0]!;
  first.open();
  first.message({ t: "hello", ...hello });
  assert.equal(transport.status, "online");
  transport.drop?.("liveness: 2 pings unanswered");
  assert.equal(transport.status, "reconnecting");
  assert.equal(first.readyState, 3);
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(149);
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(1);
  assert.equal(sockets.length, 2);
  const second = sockets[1]!;
  second.open();
  second.message({ t: "hello", ...hello });
  assert.equal(transport.status, "online");
  assert.deepEqual(changes, ["connecting", "online", "hello", "reconnecting", "reconnecting", "online", "hello"]);
});

test("extensions reports what the socket negotiated, and an empty string when it reports none", (t) => {
  const { transport, sockets } = fixture(t);
  assert.equal(transport.extensions, "");
  const first = sockets[0]!;
  first.extensions = "permessage-deflate; client_max_window_bits";
  first.open();
  first.message({ t: "hello", ...hello });
  assert.equal(transport.extensions, "permessage-deflate; client_max_window_bits");
});
