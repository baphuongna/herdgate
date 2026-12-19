/*
 * TuiBackend over a Herdr server that is a fake: a unix socket in a temp directory speaking the
 * server's NDJSON API (herdr 0.9.5). The subscription is the interesting part: the session-wide
 * event types go on one line, the two pane-scoped types go on lines of their own — one entry per
 * (type, pane), the panes read from `session.snapshot` and read again when panes come or go.
 * `eventOfLine` and `paneIds` are pure and checked on their own, with the real snapshot fixture.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PANE_SCOPED_EVENT_TYPES, TUI_EVENT_TYPES, TuiBackend, eventOfLine, paneIds } from "../adapter/tui-backend.ts";
import { AdapterError, type EventFields } from "../adapter/types.ts";
import { tuiSnapshot } from "./fixtures/tui-snapshot.ts";
import { until } from "./helpers.ts";

const write = (socket: Socket, line: Record<string, unknown>): void => {
  socket.write(`${JSON.stringify(line)}\n`);
};

/** The Herdr server stand-in: requests are answered and closed, `events.subscribe` lines stay open. */
class FakeTuiServer {
  readonly path: string;
  private readonly server: Server;
  readonly subscribeRequests: Array<{ socket: Socket; subscriptions: Array<Record<string, unknown>> }> = [];
  readonly requests: Array<{ socket: Socket; method: string }> = [];
  readonly closedSockets = new Set<Socket>();
  connections = 0;
  /** what `session.snapshot` answers; the test may change it as panes come and go */
  snapshot: unknown = tuiSnapshot;
  /** answer the first N `events.subscribe` lines with an error instead of the ack */
  failSubscribeAcks = 0;

  constructor() {
    this.path = join(mkdtempSync(join(tmpdir(), "hv-tui-")), "herdr.sock");
    this.server = createServer((socket) => {
      this.connections += 1;
      socket.setEncoding("utf8");
      socket.on("close", () => this.closedSockets.add(socket));
      socket.on("end", () => socket.end());
      let buffer = "";
      socket.on("data", (chunk: string) => {
        buffer += chunk;
        for (let nl = buffer.indexOf("\n"); nl >= 0; nl = buffer.indexOf("\n")) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (line.trim() === "") continue;
          const message = JSON.parse(line) as { id: string; method: string; params?: { subscriptions?: Array<Record<string, unknown>> } };
          this.requests.push({ socket, method: message.method });
          if (message.method === "events.subscribe") {
            this.subscribeRequests.push({ socket, subscriptions: message.params?.subscriptions ?? [] });
            if (this.failSubscribeAcks > 0) {
              this.failSubscribeAcks -= 1;
              write(socket, { id: message.id, error: { code: "denied", message: "not for this device" } });
              return; // the line stays open; the client is the one to end it
            }
            write(socket, { id: message.id, result: { ok: true } });
            return; // the ack; the line stays open for the events
          }
          if (message.method === "session.snapshot") write(socket, { id: message.id, result: this.snapshot });
          else if (message.method === "ping") write(socket, { id: message.id, result: { pong: true } });
          else if (message.method === "boom") write(socket, { id: message.id, error: { code: "not_found", message: "no such method" } });
          else write(socket, { id: message.id, result: {} });
          socket.end();
        }
      });
    });
  }

  listen(): Promise<void> {
    return new Promise((resolve) => this.server.listen(this.path, () => resolve()));
  }

  close(): Promise<void> {
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}

const withServer = async (): Promise<{ server: FakeTuiServer; cleanup: () => Promise<void> }> => {
  const server = new FakeTuiServer();
  await server.listen();
  return { server, cleanup: () => server.close().then(() => rmSync(join(server.path, ".."), { recursive: true, force: true })) };
};

const backendOn = (server: FakeTuiServer): TuiBackend => new TuiBackend({ socketPath: server.path, timeoutMs: 2000 });

/** the session-wide types the backend asks for: every listed type but the two pane-scoped ones */
const sessionTypes = [...TUI_EVENT_TYPES].filter((type) => !PANE_SCOPED_EVENT_TYPES.has(type));
/** the pane-scoped entries for the panes of the fixture snapshot, in the backend's order */
const paneEntries = (panes: string[]): Array<Record<string, unknown>> =>
  ["pane.agent_status_changed", "pane.scroll_changed"].flatMap((type) => panes.map((pane_id) => ({ type, pane_id })));

// ---- the pure halves ----

test("paneIds reads a snapshot's panes, wrapped or not", () => {
  assert.deepEqual(paneIds(tuiSnapshot), ["w2:pEG", "w8:p1", "w8:p5V", "wR:p1"]);
  assert.deepEqual(paneIds({ snapshot: { panes: [{ id: "a" }, { pane_id: "b" }, "not a pane", {}] } }), ["a", "b"]); // `id` is kept for another day's shape
  assert.deepEqual(paneIds({ panes: [{ pane_id: "b" }] }), ["b"]);
  assert.deepEqual(paneIds(null), []);
  assert.deepEqual(paneIds({ panes: "no" }), []);
});

test("eventOfLine reads the server's own shapes per field", () => {
  assert.deepEqual(eventOfLine({ event: "pane.agent_status_changed", data: { pane_id: "w8:p1", agent: "pi", agent_status: "working" }, seq: 3 }), {
    type: "pane.agent_status_changed",
    pane: "w8:p1",
    seq: 3,
    data: { pane_id: "w8:p1", agent: "pi", agent_status: "working" },
  });
  assert.deepEqual(eventOfLine({ event: "workspace.renamed", data: { workspace_id: "w2", label: "renamed" } }), {
    type: "workspace.renamed",
    data: { workspace_id: "w2", label: "renamed" },
  });
  assert.deepEqual(eventOfLine({ method: "pane.closed", params: { pane_id: "x" } }), { type: "pane.closed", pane: "x", data: { pane_id: "x" } });
  assert.deepEqual(eventOfLine({ result: { type: "tab.focused" } }), { type: "tab.focused", data: { type: "tab.focused" } });
  assert.deepEqual(eventOfLine({}), { type: "event", data: {} });
});

test("eventOfLine names Herdr 0.9.5's underscored session events by their dotted name (insights-real, ticket 12)", () => {
  // The lines as a real Herdr 0.9.5 pushed them for a pane closed through its socket, and a workspace created.
  assert.deepEqual(eventOfLine({ event: "pane_closed", data: { pane_id: "w1:p2", type: "pane_closed", workspace_id: "w1" } }),
    { type: "pane.closed", pane: "w1:p2", data: { pane_id: "w1:p2", type: "pane_closed", workspace_id: "w1" } });
  assert.equal(eventOfLine({ event: "workspace_metadata_updated", data: {} }).type, "workspace.metadata_updated");
  assert.equal(eventOfLine({ event: "layout_updated", data: {} }).type, "layout.updated");
  assert.equal(eventOfLine({ event: "pane_agent_status_changed", data: {} }).type, "pane.agent_status_changed");
  // Every type the adapter subscribes to comes back as itself, in either spelling.
  for (const type of TUI_EVENT_TYPES) {
    assert.equal(eventOfLine({ event: type }).type, type);
    assert.equal(eventOfLine({ event: type.replace(".", "_") }).type, type);
  }
  // Not a session event: left alone.
  assert.equal(eventOfLine({ event: "events_lost" }).type, "events_lost");
  assert.equal(eventOfLine({ event: "subscribe_failed" }).type, "subscribe_failed");
});

// ---- status and rpc ----

test("status is online over the socket, and says why when there is none", async () => {
  const { server, cleanup } = await withServer();
  try {
    // No socket path in an online answer: devices hear it on every hello (tui-robust.test.ts). The fixed reason the
    // backend has no native terminal (no terminal binary was given) is the one thing an online answer adds (observed pane 02).
    assert.deepEqual(await backendOn(server).status(), { online: true, nativeTerminalOff: "no_herdr_bin" });
  } finally {
    await cleanup();
  }
  assert.deepEqual(await new TuiBackend({ socketPath: null, log: () => {} }).status(), { online: false, detail: "Herdr TUI socket unavailable" });
});

test("rpc passes a method through, and an error answer keeps its code as AdapterError", async () => {
  const { server, cleanup } = await withServer();
  try {
    const backend = backendOn(server);
    assert.deepEqual(await backend.rpc("ping", {}), { pong: true });
    // S7a's one new RPC: the backend forwards it generically, so no adapter change was needed.
    const manifests = await backend.rpc("server.agent_manifests", {});
    assert.deepEqual(manifests, {}, "a method the fake does not model still goes through untouched");
    assert.equal(server.requests.at(-1)?.method, "server.agent_manifests", "and reaches Herdr by its own name");
    await assert.rejects(
      backend.rpc("boom", {}),
      (error: unknown) => error instanceof AdapterError && error.code === "not_found" && error.message === "no such method",
    );
  } finally {
    await cleanup();
  }
});

// ---- subscribe: the two lines ----

test("subscribe opens the session line, then the pane-scoped lines for the snapshot's panes", async () => {
  const { server, cleanup } = await withServer();
  const backend = backendOn(server);
  try {
    const events: EventFields[] = [];
    await backend.subscribe("d1", [], (event) => events.push(event));
    await until(() => server.subscribeRequests.length >= 1);
    assert.deepEqual(server.subscribeRequests[0]!.subscriptions, sessionTypes.map((type) => ({ type }))); // one line, every session-wide type
    assert.ok(!server.subscribeRequests[0]!.subscriptions.some((entry) => "pane_id" in entry)); // the pane-scoped types are not on it

    await until(() => server.subscribeRequests.length >= 2 && server.requests.some((request) => request.method === "session.snapshot"));
    assert.deepEqual(server.subscribeRequests[1]!.subscriptions, paneEntries(["w2:pEG", "w8:p1", "w8:p5V", "wR:p1"])); // a line per pane, an entry per (type, pane)

    write(server.subscribeRequests[0]!.socket, { event: "workspace.renamed", data: { workspace_id: "w2", label: "renamed" }, seq: 7 });
    write(server.subscribeRequests[1]!.socket, { event: "pane.agent_status_changed", data: { pane_id: "w8:p1", agent: "pi", agent_status: "idle" } });
    await until(() => events.length === 2); // two lines, no order between them
    assert.deepEqual(events.find((event) => event.type === "workspace.renamed"), { type: "workspace.renamed", data: { workspace_id: "w2", label: "renamed" }, seq: 7 });
    assert.deepEqual(events.find((event) => event.type === "pane.agent_status_changed"), { type: "pane.agent_status_changed", pane: "w8:p1", data: { pane_id: "w8:p1", agent: "pi", agent_status: "idle" } });

    backend.unsubscribe("d1"); // the device is gone: both lines end
    await until(() => server.closedSockets.has(server.subscribeRequests[0]!.socket) && server.closedSockets.has(server.subscribeRequests[1]!.socket));
    write(server.subscribeRequests[0]!.socket, { event: "workspace.renamed", data: {} }); // nothing more is heard
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(events.length, 2);
  } finally {
    backend.close();
    await cleanup();
  }
});

test("a pane-scoped-only subscription opens no session line at all", async () => {
  const { server, cleanup } = await withServer();
  const backend = backendOn(server);
  try {
    const events: EventFields[] = [];
    await backend.subscribe("d2", ["pane.scroll_changed"], (event) => events.push(event)); // resolves with no session line to wait for
    await until(() => server.subscribeRequests.length === 1);
    assert.deepEqual(server.subscribeRequests[0]!.subscriptions, ["pane.scroll_changed"].flatMap((type) => ["w2:pEG", "w8:p1", "w8:p5V", "wR:p1"].map((pane_id) => ({ type, pane_id }))));
    assert.equal(server.requests.filter((request) => request.method === "events.subscribe" && !request.socket.destroyed).length, 1);
  } finally {
    backend.close();
    await cleanup();
  }
});

test("events_lost on the session line tells the device and opens the line again", async () => {
  const { server, cleanup } = await withServer();
  const backend = backendOn(server);
  try {
    const events: EventFields[] = [];
    await backend.subscribe("d1", [], (event) => events.push(event));
    await until(() => server.subscribeRequests.length >= 2);
    const sessionLines = () => server.subscribeRequests.filter((request) => !request.subscriptions.some((entry) => "pane_id" in entry));
    const before = sessionLines().length;
    write(sessionLines().at(-1)!.socket, { error: { code: "events_lost", message: "the server fell behind" } });
    await until(() => events.some((event) => event.type === "events_lost"));
    assert.deepEqual(events[0], { type: "events_lost", data: { message: "the server fell behind" } }); // the device knows its cache is stale
    await until(() => sessionLines().length === before + 1); // and the line was opened again
    assert.deepEqual(sessionLines().at(-1)!.subscriptions, sessionTypes.map((type) => ({ type })));
  } finally {
    backend.close();
    await cleanup();
  }
});

test("a pane coming or going re-reads the snapshot and re-opens the pane-scoped lines", async () => {
  const { server, cleanup } = await withServer();
  const backend = backendOn(server);
  try {
    const events: EventFields[] = [];
    await backend.subscribe("d1", [], (event) => events.push(event));
    await until(() => server.subscribeRequests.length >= 2);

    server.snapshot = { type: "session_snapshot", snapshot: { panes: [...paneIds(tuiSnapshot), "w9:pX"].map((pane_id) => ({ pane_id })) } }; // a pane came
    write(server.subscribeRequests[0]!.socket, { event: "pane.created", data: { pane_id: "w9:pX" } });
    await until(() => server.subscribeRequests.some((request) => request.subscriptions.some((entry) => entry["pane_id"] === "w9:pX")));
    const withNewPane = server.subscribeRequests.filter((request) => request.subscriptions.some((entry) => entry["pane_id"] === "w9:pX")).at(-1)!;
    assert.deepEqual(withNewPane.subscriptions, paneEntries(["w2:pEG", "w8:p1", "w8:p5V", "wR:p1", "w9:pX"]));
    assert.deepEqual(events, [{ type: "pane.created", pane: "w9:pX", data: { pane_id: "w9:pX" } }]); // the event itself was heard too
  } finally {
    backend.close();
    await cleanup();
  }
});

test("a first subscribe answer that fails is retried, and the device hears nothing of it", async () => {
  const { server, cleanup } = await withServer();
  const backend = backendOn(server);
  try {
    server.failSubscribeAcks = 1;
    const events: EventFields[] = [];
    await backend.subscribe("d1", [], (event) => events.push(event)); // the retry settled it
    await until(() => server.subscribeRequests.filter((request) => !request.subscriptions.some((entry) => "pane_id" in entry)).length === 2);
    assert.equal(events.length, 0);
  } finally {
    backend.close();
    await cleanup();
  }
});

test("a subscribe that keeps failing rejects with the server's own code", async () => {
  const { server, cleanup } = await withServer();
  const backend = backendOn(server);
  try {
    server.failSubscribeAcks = Number.POSITIVE_INFINITY;
    await assert.rejects(
      backend.subscribe("d1", [], () => {}),
      (error: unknown) => error instanceof AdapterError && error.code === "denied" && error.message === "not for this device",
    );
    const sessionLines = server.subscribeRequests.filter((request) => !request.subscriptions.some((entry) => "pane_id" in entry));
    assert.equal(sessionLines.length, 6); // one try, then five retries, then the refusal
  } finally {
    backend.close();
    await cleanup();
  }
});
