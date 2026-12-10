/*
 * NdjsonClient against a Herdr server that is a fake: a unix socket in a temp directory, one JSON
 * line per message, closed by the server after each answer (only an `events.subscribe` line stays
 * open — the server's own rule). `socketTransport` is checked over the same kind of socket: the
 * raw byte pipe the vendored framed client takes.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NdjsonClient, RpcError } from "../adapter/ndjson.ts";
import { socketTransport } from "../adapter/transport.ts";
import { until, wait } from "./helpers.ts";

/** A Herdr server stand-in: newline JSON in, one line per message, `onLine` decides the answer. */
class FakeHerdrServer {
  readonly path: string;
  readonly server: Server;
  connections = 0;
  readonly requests: Array<{ socket: Socket; line: Record<string, unknown> }> = [];
  onLine: (line: Record<string, unknown>, socket: Socket) => void = () => {};

  constructor(path: string) {
    this.path = path;
    this.server = createServer((socket) => {
      this.connections += 1;
      socket.setEncoding("utf8");
      let buffer = "";
      socket.on("data", (chunk: string) => {
        buffer += chunk;
        for (let nl = buffer.indexOf("\n"); nl >= 0; nl = buffer.indexOf("\n")) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (line.trim() === "") continue;
          const parsed = JSON.parse(line) as Record<string, unknown>;
          this.requests.push({ socket, line: parsed });
          this.onLine(parsed, socket);
        }
      });
      socket.on("end", () => socket.end());
    });
  }

  listen(): Promise<void> {
    return new Promise((resolve) => this.server.listen(this.path, () => resolve()));
  }

  close(): Promise<void> {
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}

interface Suite {
  dir: string;
  server: FakeHerdrServer;
  cleanup(): Promise<void>;
}

const suite = (onLine: (line: Record<string, unknown>, socket: Socket) => void): Promise<Suite> => {
  const dir = mkdtempSync(join(tmpdir(), "hv-ndjson-"));
  const server = new FakeHerdrServer(join(dir, "herdr.sock"));
  server.onLine = onLine;
  return server.listen().then(() => ({
    dir,
    server,
    cleanup: () => server.close().then(() => rmSync(dir, { recursive: true, force: true })),
  }));
};

test("one request opens one connection and takes the server's one answer", async () => {
  const { server, cleanup } = await suite((line, socket) => {
    socket.write(`${JSON.stringify({ id: line.id, result: { pong: true, echoed: line.params } })}\n`);
    socket.end();
  });
  try {
    const client = new NdjsonClient(server.path, 500);
    const result = await client.request<{ pong: boolean; echoed: Record<string, unknown> }>("ping", { x: 1 });
    assert.deepEqual(result, { pong: true, echoed: { x: 1 } });
    assert.equal(server.connections, 1);
    assert.equal(server.requests[0]?.line.method, "ping");
    assert.deepEqual(server.requests[0]?.line.params, { x: 1 });
    await client.request("ping", {}); // the next request is a connection of its own
    assert.equal(server.connections, 2);
  } finally {
    await cleanup();
  }
});

test("multi-byte UTF-8 split mid-codepoint across socket writes arrives intact", async () => {
  const text = "Tiếng Việt 🚀 π — box ─│┌┐";
  const { server, cleanup } = await suite((line, socket) => {
    const raw = Buffer.from(`${JSON.stringify({ id: line.id, result: { text } })}\n`, "utf8");
    // Split right in the middle of multi-byte UTF-8 sequences
    socket.write(raw.subarray(0, 29));
    setTimeout(() => {
      socket.write(raw.subarray(29, 41));
      setTimeout(() => {
        socket.write(raw.subarray(41));
        socket.end();
      }, 5);
    }, 5);
  });
  try {
    const client = new NdjsonClient(server.path, 500);
    const answer = await client.request<{ text: string }>("pane.read", {});
    assert.equal(answer.text, text);
  } finally {
    await cleanup();
  }
});

test("an error answer rejects as RpcError, code and message verbatim", async () => {
  const { server, cleanup } = await suite((line, socket) => {
    socket.write(`${JSON.stringify({ id: line.id, error: { code: "not_found", message: "no such pane" } })}\n`);
    socket.end();
  });
  try {
    const client = new NdjsonClient(server.path, 500);
    await assert.rejects(
      client.request("pane.get", { pane_id: "w2:none" }),
      (error: unknown) => error instanceof RpcError && error.code === "not_found" && error.message === "no such pane",
    );
  } finally {
    await cleanup();
  }
});

test("a server that never answers fails the request by its own timeout", async () => {
  const { server, cleanup } = await suite(() => {}); // hears the line, says nothing, stays open
  try {
    const client = new NdjsonClient(server.path, 80);
    await assert.rejects(
      client.request("pane.get", {}),
      (error: unknown) => error instanceof RpcError && error.code === "timeout" && error.message.includes("pane.get"),
    );
  } finally {
    await cleanup();
  }
});

test("a socket that is not there rejects with the connect error itself", async () => {
  const client = new NdjsonClient(join(tmpdir(), "hv-no-such-herdr.sock"), 200);
  await assert.rejects(
    client.request("ping", {}),
    (error: unknown) => error instanceof Error && !(error instanceof RpcError) && error.message.includes("ENOENT"),
  );
});

test("events.subscribe stays open, forwards every pushed line, and ends by stop()", async () => {
  const { server, cleanup } = await suite((line, socket) => {
    if (line.method === "events.subscribe") socket.write(`${JSON.stringify({ id: line.id, result: { ok: true } })}\n`); // the ack; the line stays open
  });
  try {
    const client = new NdjsonClient(server.path, 500);
    const events: Array<Record<string, unknown>> = [];
    const lost: RpcError[] = [];
    let subscribed = 0;
    const entries = [{ type: "pane.created" }, { type: "tab.focused" }];
    const stop = client.subscribe(entries, (event) => events.push(event), (error) => lost.push(error), () => {
      subscribed += 1;
    });
    try {
      await until(() => subscribed === 1);
      const line = server.requests[0]?.line;
      assert.equal(line?.method, "events.subscribe");
      assert.deepEqual(line?.params, { subscriptions: entries }); // the entries went on the wire verbatim
      const socket = server.requests[0]!.socket;
      let closed = false;
      socket.once("close", () => { closed = true; });
      socket.write(`${JSON.stringify({ result: { type: "pane.created", pane_id: "w2:pEG" } })}\n`);
      socket.write(`${JSON.stringify({ result: { type: "pane.created", pane_id: "w8:p1" } })}\n`);
      await wait(10);
      socket.write('{"result":{"type":"tab.focus'); // one line split across two writes
      await wait(10);
      socket.write('ed","pane_id":"wR:p1"}}\n');
      await until(() => events.length === 3);
      assert.deepEqual(events[0], { result: { type: "pane.created", pane_id: "w2:pEG" } });
      assert.deepEqual(events[1], { result: { type: "pane.created", pane_id: "w8:p1" } });
      assert.deepEqual(events[2], { result: { type: "tab.focused", pane_id: "wR:p1" } });
      assert.equal(lost.length, 0);
      stop();
      await until(() => closed); // the server saw the line end
      socket.write(`${JSON.stringify({ result: { type: "pane.closed" } })}\n`); // nothing more arrives
      await wait(30);
      assert.equal(events.length, 3);
    } finally {
      stop();
    }
  } finally {
    await cleanup();
  }
});

test("the server's events_lost answer surfaces as onLost with its code", async () => {
  const { server, cleanup } = await suite((line, socket) => {
    if (line.method === "events.subscribe") {
      socket.write(`${JSON.stringify({ id: line.id, result: { ok: true } })}\n`);
      socket.write(`${JSON.stringify({ error: { code: "events_lost", message: "the server fell behind" } })}\n`);
    }
  });
  try {
    const client = new NdjsonClient(server.path, 500);
    const lost: RpcError[] = [];
    const events: Array<Record<string, unknown>> = [];
    let subscribed = 0;
    const stop = client.subscribe([{ type: "pane.created" }], (event) => events.push(event), (error) => lost.push(error), () => {
      subscribed += 1;
    });
    try {
      await until(() => subscribed === 1);
      await until(() => lost.length === 1);
      assert.ok(lost[0] instanceof RpcError);
      assert.equal(lost[0].code, "events_lost");
      assert.equal(lost[0].message, "the server fell behind");
      assert.equal(events.length, 0); // nothing but the loss arrived
    } finally {
      stop();
    }
  } finally {
    await cleanup();
  }
});

test("events.subscribe that is never acknowledged fails by its own timeout", async () => {
  const { server, cleanup } = await suite(() => {}); // hears the subscribe, never answers it
  try {
    const client = new NdjsonClient(server.path, 60);
    const lost: RpcError[] = [];
    const stop = client.subscribe([{ type: "pane.created" }], () => {}, (error) => lost.push(error));
    try {
      await until(() => lost.length === 1);
      assert.ok(lost[0] instanceof RpcError);
      assert.equal(lost[0].code, "timeout");
      assert.ok(lost[0].message.includes("events.subscribe"));
    } finally {
      stop();
    }
  } finally {
    await cleanup();
  }
});

// ---- socketTransport: the raw byte pipe the framed client takes ----

test("socketTransport round-trips bytes with a socket server and reports its end", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hv-transport-"));
  const path = join(dir, "hc.sock");
  const received: Buffer[] = [];
  const serverSockets: Socket[] = []; // caught in the connection handler, before any event can race
  const server = createServer((socket) => {
    serverSockets.push(socket);
    socket.on("data", (chunk: Buffer) => {
      received.push(chunk);
      socket.write(new Uint8Array([0xc0, 0xff, 0xfe])); // bytes > 127, as a stream's frames carry
    });
    socket.on("end", () => socket.end());
    socket.on("error", () => {}); // a killed line is no error of the server's
  });
  await new Promise<void>((resolve) => server.listen(path, () => resolve()));
  try {
    const transport = socketTransport(path);
    const reader = transport.readable.getReader();
    transport.write(new TextEncoder().encode("ping"));
    const { value } = await reader.read();
    assert.deepEqual([...value!], [0xc0, 0xff, 0xfe]); // the echo came back through the web stream
    assert.equal(Buffer.concat(received).toString("utf8"), "ping");
    transport.kill(); // the line is ours to end
    await transport.exited; // ...and its end is reported
    await transport.exited; // and again, settled the same

    const second = socketTransport(path); // a second line to its own end: the server hangs up
    const secondReader = second.readable.getReader();
    second.write(new TextEncoder().encode("bye"));
    const echo = await secondReader.read();
    assert.deepEqual([...echo.value!], [0xc0, 0xff, 0xfe]);
    const serverSocket = serverSockets[serverSockets.length - 1]!; // the second line's server end, already caught
    serverSocket.end();
    await second.exited;
  } finally {
    for (const socket of serverSockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});
