/*
 * HealthSample at the protocol border (O8): `health.ask` is a device payload at every scope, `health`
 * an adapter payload on both transports (the cloud protocol rebuilds what it lets through), the
 * frame round-trips, and the browser's Session files its own `device.rpc` probes, asks the adapter
 * once and stamps the answer with its host. No socket: a fake transport answers on `send`.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { Session } from "../src/lib/client/session.ts";
import type { TransportHandlers, TransportStatus } from "../src/lib/client/transport.ts";
import { adapterPayload } from "../src/lib/client/cloudProtocol.ts";
import { HV, LIMITS, frame, isAdapterPayload, isDevicePayload, unframe, type DevicePayload, type HealthSample, type Hello, type Rpc } from "../src/lib/protocol/hv.ts";
import { readHealthSamples } from "../src/lib/protocol/health.ts";
import { encode } from "../src/lib/protocol/envelope.ts";
import { CloudDevice } from "../src/lib/client/cloudCredentials.ts";
import { gateHealthSamples, probeGateRoster } from "../src/lib/client/gateRoster.ts";

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test("health.ask is a device payload at every scope; health is an adapter payload; both frame and unframe", () => {
  const ask: DevicePayload = { hv: HV, kind: "health.ask" };
  assert.ok(isDevicePayload(ask));
  assert.ok(!isAdapterPayload(ask));
  const answer = { hv: HV, kind: "health", samples: [] };
  assert.ok(isAdapterPayload(answer));
  assert.ok(!isDevicePayload(answer));
  assert.deepEqual(unframe(frame(ask)), ask);
  assert.deepEqual(unframe(frame(answer)), answer);
  assert.equal(isDevicePayload({ hv: HV, kind: "health" }), false, "a device never sends samples");
  assert.equal(isAdapterPayload({ hv: HV, kind: "health.ask" }), false, "the adapter never asks");
  assert.equal(isDevicePayload({ hv: 2, kind: "health.ask" }), false);
});

test("the cloud protocol lets health and a hello's health fragment through, and nothing shaped wrong", () => {
  const samples = [{ v: 1, source: "adapter", subject: { backend: "hc" }, probeKind: "backend.status", observedAt: "2026-12-06T16:50:00.000Z", windowMs: 60_000, n: 1, p50Ms: null, p95Ms: null, failed: 0, quota: null, queue: null }];
  assert.deepEqual(adapterPayload({ hv: HV, kind: "health", samples }), { hv: HV, kind: "health", samples });
  assert.equal(adapterPayload({ hv: HV, kind: "health" }), null, "samples are required");
  assert.equal(adapterPayload({ hv: HV, kind: "health", samples: "junk" }), null);
  const hello = adapterPayload({ hv: HV, kind: "hello", scope: "read", backends: [{ backend: "hc", online: true }], limits: LIMITS, health: samples }) as Hello | null;
  assert.deepEqual(hello?.health, samples, "the connection-time fragment survives the rebuild");
  assert.equal("health" in (adapterPayload({ hv: HV, kind: "hello", scope: "read", backends: [{ backend: "hc", online: true }], limits: LIMITS }) as Hello), false, "an older adapter's hello stays as it was");
});

// ---- the browser's Session ----

const inventory = {
  panes: Array.from({ length: 12 }, (_, i) => ({ pane_id: `p${i}`, workspace_id: "w", tab_id: "t" })),
  workspaces: [{ workspace_id: "w" }],
  tabs: [{ tab_id: "t", workspace_id: "w" }],
};

function fake() {
  let handlers: TransportHandlers;
  let status: TransportStatus = "idle";
  const wire: DevicePayload[] = [];
  const hello: Hello = { hv: HV, kind: "hello", scope: "act", limits: LIMITS, backends: [{ backend: "hc", online: true }, { backend: "tui", online: true }] };
  const adapterSamples: unknown[] = [
    { v: 1, source: "adapter", subject: { backend: "hc", family: "terminal" }, probeKind: "rpc", observedAt: "2026-12-06T16:50:00.000Z", windowMs: 60_000, n: 6, p50Ms: 3, p95Ms: null, failed: 1, quota: null, queue: null },
    { v: 1, source: "adapter", subject: { backend: "hc" }, probeKind: "backend.status", observedAt: "2026-12-06T16:50:00.000Z", windowMs: 60_000, n: 1, p50Ms: null, p95Ms: null, failed: 0, quota: null, queue: null },
    { v: 1, source: "adapter", subject: {}, probeKind: null, observedAt: "2026-12-06T16:50:00.000Z", windowMs: 60_000, n: 1, p50Ms: null, p95Ms: null, failed: 0, quota: null, queue: { kind: "transport.events", depth: 2, max: 4000 } },
    { v: 1, source: "adapter", subject: { backend: "hc", family: "terminal" }, probeKind: "input.echo", observedAt: "2026-12-06T16:50:00.000Z", windowMs: 60_000, n: 6, p50Ms: 3, p95Ms: null, failed: 0, quota: null, queue: null },
  ];
  const setStatus = (next: TransportStatus) => { status = next; handlers.onStatus(next); };
  const state = { holdHealth: false };
  return {
    wire, hello, adapterSamples, state,
    healthAsks: () => wire.filter((p) => p.kind === "health.ask").length,
    setStatus,
    sendHello: () => handlers.onHello(hello),
    push: (payload: Parameters<TransportHandlers["onPayload"]>[0]) => handlers.onPayload(payload),
    opener: (_url: string, _token: string | null, incoming: TransportHandlers) => {
      handlers = incoming;
      setStatus("connecting");
      return {
        get status() { return status; },
        close() { setStatus("idle"); },
        send(payload: DevicePayload) {
          if (status !== "online") return false;
          wire.push(payload);
          if (payload.kind === "rpc") {
            const req = payload as Rpc;
            if (req.method === "pane.send_keys") handlers.onPayload({ hv: HV, kind: "rpc.result", id: req.id, ok: false, error: { code: "busy", message: "too many requests in flight; retry", backend: req.backend } });
            else if (req.method === "machine.list") handlers.onPayload({ hv: HV, kind: "rpc.result", id: req.id, ok: false, error: { code: "internal", message: "hc is gone" } });
            else if (req.method === "session.snapshot") handlers.onPayload({ hv: HV, kind: "rpc.result", id: req.id, ok: true, result: inventory });
            else if (req.method === "terminal.list") handlers.onPayload({ hv: HV, kind: "rpc.result", id: req.id, ok: true, result: { terminals: [{ address: "hc1" }, { address: "hc2" }] } });
            else handlers.onPayload({ hv: HV, kind: "rpc.result", id: req.id, ok: true, result: {} });
          }
          if (payload.kind === "health.ask" && !state.holdHealth) handlers.onPayload({ hv: HV, kind: "health", samples: adapterSamples as unknown as HealthSample[] });
          return true;
        },
      };
    },
  };
}

async function connected(t: TestContext, scope: Hello["scope"] = "act") {
  const session = new Session();
  session.healthHost = "host-1";
  const link = fake();
  link.hello.scope = scope;
  t.after(() => session.disconnect());
  session.connect("ws://mock", null, link.opener);
  link.setStatus("online");
  link.sendHello();
  await tick();
  assert.equal(session.state.syncStatus, "ready");
  return { session, link };
}

test("Session.health asks the adapter once, stamps its samples with the host, and adds the browser's own device.rpc samples", async (t) => {
  const { session, link } = await connected(t);
  for (let i = 0; i < 3; i += 1) await session.rpc("hc", "terminal.list");
  await session.rpc("tui", "session.snapshot");
  await session.rpc("tui", "session.snapshot");
  assert.equal(link.healthAsks(), 0, "nothing is asked until asked");
  const samples = await session.health();
  assert.equal(link.healthAsks(), 1, "one purposeful read, no polling");
  assert.deepEqual(samples.map((s) => [s.source, s.probeKind, s.subject.host, s.subject.backend, s.subject.family ?? null, s.n, s.queue?.depth ?? null]), [
    ["adapter", "rpc", "host-1", "hc", "terminal", 6, null],
    ["adapter", "backend.status", "host-1", "hc", null, 1, null],
    ["adapter", null, "host-1", undefined, null, 1, 2],
    ["browser", "device.rpc", "host-1", "hc", "doc", 1, null],
    ["browser", "device.rpc", "host-1", "hc", "terminal", 4, null],
    ["browser", "device.rpc", "host-1", "tui", "session", 3, null],
  ], "the adapter's samples come first, the invented probeKind dropped at the border; then this browser's own — the refresh's three reads included");
  assert.ok(samples.every((s) => s.source !== "adapter" || s.subject.host === "host-1"));
  assert.ok(samples.filter((s) => s.source === "browser").every((s) => s.p50Ms === null && s.p95Ms === null && s.failed === 0 && s.windowMs === 60_000));
  // The reader is the border for what arrives from the adapter — no host on the wire, the stamp is the border's alone —
  // so the adapter's samples pass it again once their stamp is taken off, and come back stamped the same.
  const wire = samples.filter((s) => s.source === "adapter").map((s) => ({ ...s, subject: { ...(s.subject.backend ? { backend: s.subject.backend } : {}), ...(s.subject.family ? { family: s.subject.family } : {}) } }));
  assert.deepEqual(readHealthSamples(wire, { host: "host-1" }), samples.filter((s) => s.source === "adapter"), "what the adapter sent is whole at the border");
  assert.deepEqual(readHealthSamples(samples.filter((s) => s.source === "adapter"), { host: "host-1" }), [], "a stamped sample is not accepted back: no sample on the wire may name a host");
});

test("Session.health on a read session asks too: health.ask needs no act scope, and the browser's samples survive without an adapter", async (t) => {
  const { session, link } = await connected(t, "read");
  await session.rpc("hc", "terminal.list");
  const online = await session.health();
  assert.equal(link.healthAsks(), 1);
  assert.equal(online.filter((s) => s.source === "adapter").length, 3);
  session.disconnect();
  const offline = await session.health();
  assert.equal(link.healthAsks(), 1, "no adapter, no ask");
  assert.deepEqual(offline.map((s) => [s.source, s.probeKind, s.subject.family, s.n]), [["browser", "device.rpc", "doc", 1], ["browser", "device.rpc", "terminal", 2], ["browser", "device.rpc", "session", 1]]);
});

test("the browser files what the adapter answered itself (busy) nowhere, and a backend error as failed", async (t) => {
  const { session } = await connected(t);
  await session.rpc("hc", "pane.send_keys").catch(() => {});
  await session.rpc("hc", "pane.send_keys").catch(() => {});
  await session.rpc("hc", "machine.list").catch(() => {});
  const samples = await session.health();
  const browser = Object.fromEntries(samples.filter((s) => s.source === "browser").map((s) => [s.subject.family, [s.n, s.failed]]));
  assert.deepEqual(browser.machine, [1, 1], "the backend's error is a failed probe");
  assert.equal(browser.pane, undefined, "busy is the adapter's own answer and is filed nowhere");
});

test("a health.ask left unanswered by the adapter fails with the connection when the session disconnects", async (t) => {
  const { session, link } = await connected(t);
  link.state.holdHealth = true;
  const asked = session.health();
  await tick();
  assert.equal(link.healthAsks(), 1);
  session.disconnect();
  await assert.rejects(asked, /Disconnected/);
});

// ---- the browser's own Gate hellos ----

const GATE = "ws://127.0.0.1:7778/v1/device/ws";
class FakeSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: Pick<CloseEvent, "code" | "reason">) => void) | null = null;
  onerror: (() => void) | null = null;
  send(text: string) { void text; }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.(); }
  reply(msg: Record<string, unknown>) { this.onmessage?.({ data: encode(msg) } as MessageEvent); }
}

test("a Gate hello this browser made is a gate.hello sample about that Gate; one that never came is a failed one", async () => {
  const sockets: FakeSocket[] = [];
  const socket = (url: string) => {
    assert.equal(url, GATE);
    const ws = new FakeSocket();
    sockets.push(ws);
    return ws as unknown as WebSocket;
  };
  const device = new CloudDevice(GATE, { id: "dev-1", roomId: "r1", name: "Browser", scope: "act" }, "synthetic-device-value");
  assert.deepEqual(gateHealthSamples(Date.now()), [], "nothing before a hello");
  const answered = probeGateRoster(device, { socket });
  sockets[0]!.open();
  sockets[0]!.reply({ t: "hello", session: "s", resumed: false, device: { id: "dev-1", roomId: "r1", name: "Browser", scope: "act" }, agents: [] });
  await answered;
  const unanswered = probeGateRoster(device, { socket, timeoutMs: 5 });
  sockets[1]!.open();
  await assert.rejects(unanswered, /did not answer/);
  const now = Date.now();
  const samples = gateHealthSamples(now);
  assert.deepEqual(samples.map((s) => [s.source, s.probeKind, s.subject, s.n, s.failed, s.p50Ms, s.p95Ms, s.queue, s.observedAt]), [
    ["browser", "gate.hello", { gate: GATE }, 2, 1, null, null, null, new Date(now).toISOString()],
  ], "no host on a Gate sample; the Gate's own answer is its subject; a hello that never came counts as failed");
});
