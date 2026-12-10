/*
 * The TUI backend and its NDJSON client against a socket that is missing or dies: devices hear a
 * generic reason, the socket path and raw connect errors stay in the local log, `events_lost`
 * reconnects with a capped backoff instead of a hot loop, and a subscription the server drops
 * after its ack is reported lost exactly once.
 *
 * Servers listen on a named pipe on Windows: a Unix socket file in a temp directory fails there
 * with EACCES, and the pipe behaves the same for this client.
 */

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync, mkdtempSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NdjsonClient, RpcError } from "../adapter/ndjson.ts";
import { EVENTS_LOST_BASE_MS, EVENTS_LOST_MAX_MS, TuiBackend, eventsLostDelayMs } from "../adapter/tui-backend.ts";
import { AdapterError, type EventFields } from "../adapter/types.ts";
import { until, wait } from "./helpers.ts";

const GENERIC_DETAIL = "Herdr TUI socket unavailable";

type Line = { id?: string; method?: string; params?: { subscriptions?: Array<Record<string, unknown>> } };

function socketPath(): { path: string; cleanup: () => void } {
  if (process.platform === "win32") return { path: `\\\\.\\pipe\\hv-robust-${randomUUID()}`, cleanup: () => {} };
  const dir = mkdtempSync(join(tmpdir(), "hv-robust-"));
  return { path: join(dir, "herdr.sock"), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** A Herdr stand-in: newline JSON in, `onLine` decides what goes back on that socket. */
function serveLines(path: string, onLine: (line: Line, socket: Socket) => void): Promise<Server> {
  const server = createServer((socket: Socket) => {
    socket.setEncoding("utf8");
    socket.on("error", () => {});
    let buffer = "";
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      for (let nl = buffer.indexOf("\n"); nl >= 0; nl = buffer.indexOf("\n")) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        if (line.trim() !== "") onLine(JSON.parse(line) as Line, socket);
      }
    });
  });
  return new Promise((resolve) => server.listen(path, () => resolve(server)));
}

const isSessionSubscribe = (line: Line): boolean =>
  line.method === "events.subscribe" && !(line.params?.subscriptions ?? []).some((entry) => "pane_id" in entry);

test("status without a reachable socket says a generic reason and logs the specifics locally", async () => {
  const { path, cleanup } = socketPath();
  const logged: string[] = [];
  try {
    const status = await new TuiBackend({ socketPath: path, timeoutMs: 500, log: (line) => logged.push(line) }).status();
    assert.equal(status.online, false);
    assert.equal(status.detail, GENERIC_DETAIL);
    assert.ok(logged.some((line) => line.includes(path)), "the socket path is kept for the local log");
  } finally {
    cleanup();
  }
});

test("status with no socket at all says the same generic reason", async () => {
  const logged: string[] = [];
  const status = await new TuiBackend({ socketPath: null, log: (line) => logged.push(line) }).status();
  assert.deepEqual(status, { online: false, detail: GENERIC_DETAIL });
  assert.equal(logged.length, 1);
});

test("an rpc over a missing socket raises a generic socket error, not the raw connect error", async () => {
  const { path, cleanup } = socketPath();
  try {
    const backend = new TuiBackend({ socketPath: path, timeoutMs: 500, log: () => {} });
    await assert.rejects(backend.rpc("pane.read", {}), (error: unknown) => {
      assert.ok(error instanceof AdapterError);
      assert.equal(error.code, "socket");
      assert.equal(error.message, GENERIC_DETAIL);
      assert.ok(!error.message.includes(path));
      return true;
    });
  } finally {
    cleanup();
  }
});

test("the events_lost backoff grows from a base and is capped", () => {
  assert.equal(eventsLostDelayMs(1), EVENTS_LOST_BASE_MS);
  assert.equal(eventsLostDelayMs(2), EVENTS_LOST_BASE_MS * 2);
  assert.equal(eventsLostDelayMs(100), EVENTS_LOST_MAX_MS);
  let previous = 0;
  for (let losses = 1; losses <= 20; losses += 1) {
    const delay = eventsLostDelayMs(losses);
    assert.ok(delay >= previous && delay <= EVENTS_LOST_MAX_MS);
    previous = delay;
  }
});

test("events_lost waits out the backoff before subscribing again, rather than at once", async () => {
  const { path, cleanup } = socketPath();
  const arrivals: number[] = [];
  const server = await serveLines(path, (line, socket) => {
    if (!isSessionSubscribe(line)) return socket.end(`${JSON.stringify({ id: line.id, result: {} })}\n`);
    arrivals.push(Date.now());
    socket.write(`${JSON.stringify({ id: line.id, result: { ok: true } })}\n`);
    if (arrivals.length === 1) {
      socket.write(`${JSON.stringify({ error: { code: "events_lost", message: "the server fell behind" } })}\n`);
      socket.end();
    }
  });
  const backend = new TuiBackend({ socketPath: path, timeoutMs: 1000, log: () => {} });
  try {
    const events: EventFields[] = [];
    await backend.subscribe("d1", [], (event) => events.push(event));
    await until(() => arrivals.length === 2, 4000);
    assert.ok(arrivals[1]! - arrivals[0]! >= EVENTS_LOST_BASE_MS - 10, `resubscribed after ${arrivals[1]! - arrivals[0]!} ms`);
    assert.equal(events[0]?.type, "events_lost");
  } finally {
    backend.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    cleanup();
  }
});

test("a subscription the server drops after its ack is reported lost, once", async () => {
  const { path, cleanup } = socketPath();
  const server = await serveLines(path, (line, socket) => {
    if (line.method !== "events.subscribe") return;
    socket.write(`${JSON.stringify({ id: line.id, result: { ok: true } })}\n`);
    setTimeout(() => socket.destroy(), 10); // a Herdr restart: the line dies with the server
  });
  try {
    const client = new NdjsonClient(path, 500);
    const lost: RpcError[] = [];
    let subscribed = 0;
    const stop = client.subscribe([{ type: "tab.created" }], () => {}, (error) => lost.push(error), () => {
      subscribed += 1;
    });
    try {
      await until(() => lost.length >= 1);
      await wait(50); // the close after the error must not report the same loss again
      assert.equal(subscribed, 1);
      assert.equal(lost.length, 1);
      assert.notEqual(lost[0]!.code, "events_lost");
    } finally {
      stop();
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    cleanup();
  }
});

test("ending a live subscription on purpose is not reported as a loss", async () => {
  const { path, cleanup } = socketPath();
  const server = await serveLines(path, (line, socket) => {
    if (line.method === "events.subscribe") socket.write(`${JSON.stringify({ id: line.id, result: { ok: true } })}\n`);
  });
  try {
    const client = new NdjsonClient(path, 500);
    const lost: RpcError[] = [];
    let subscribed = 0;
    const stop = client.subscribe([{ type: "tab.created" }], () => {}, (error) => lost.push(error), () => {
      subscribed += 1;
    });
    await until(() => subscribed === 1);
    stop();
    await wait(50);
    assert.equal(lost.length, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    cleanup();
  }
});
