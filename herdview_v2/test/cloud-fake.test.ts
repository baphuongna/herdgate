import assert from "node:assert/strict";
import { test } from "node:test";
import { encode, type Scope } from "../src/lib/protocol/envelope.ts";
import { HV, LIMITS, type AdapterPayload, type Hello } from "../src/lib/protocol/hv.ts";
import { CloudDevice } from "../src/lib/client/cloudCredentials.ts";
import { createCloudPairing, type PairState } from "../src/lib/client/cloudPairing.ts";
import { adapterHello, gateEndpoint } from "../src/lib/client/cloudProtocol.ts";
import { cloudOpener, cloudRetryMs } from "../src/lib/client/cloudTransport.ts";
import { RETRY_DELAYS_MS, type Transport, type TransportHandlers, type TransportStatus } from "../src/lib/client/transport.ts";
import { until } from "./helpers.ts";

const GATE = "ws://127.0.0.1:7777/v1/device/ws";
const OWNER = "synthetic-owner-value";
const SECRET = "synthetic-device-value";
const room = { roomId: "room-one", name: "Fixture host", online: true, scope: null };
const identity = { id: "fixture-id", roomId: room.roomId, name: "Fixture browser", scope: "read" } as const;
const hvHello: Hello = { hv: HV, kind: "hello", scope: "read", backends: [], limits: LIMITS };

class FakeSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: Pick<CloseEvent, "code" | "reason">) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: Record<string, unknown>[] = [];
  send(text: string) { this.sent.push(JSON.parse(text)); }
  open() { this.readyState = 1; this.onopen?.(); }
  close() { this.readyState = 3; }
  drop(code = 1006, reason = "") { this.close(); this.onclose?.({ code, reason }); }
  reply(msg: Record<string, unknown>) { this.onmessage?.({ data: encode(msg) } as MessageEvent); }
  frame(seq: number, payload: unknown) { this.reply({ t: "frame", seq, payload }); }
}
const fixture = () => {
  const sockets: FakeSocket[] = [];
  const socket = (url: string) => {
    assert.equal(url, GATE);
    const ws = new FakeSocket();
    sockets.push(ws);
    return ws as unknown as WebSocket;
  };
  const states: { status: TransportStatus; detail?: string }[] = [];
  const hellos: Hello[] = [];
  const payloads: AdapterPayload[] = [];
  const handlers: TransportHandlers = {
    onStatus: (status, detail) => states.push({ status, detail }),
    onHello: (hello) => hellos.push(hello),
    onPayload: (payload) => payloads.push(payload),
  };
  return { socket, sockets, handlers, states, hellos, payloads };
};
const gateHello = (ws: FakeSocket, opts: Record<string, unknown> = {}) => ws.reply({
  t: "hello", session: "s", resumed: false, agents: [room], device: identity, stream: { gen: "g1", seq: 10 }, ...opts,
});

test("Gate endpoints canonicalize securely and refuse URL secrets or remote plaintext", () => {
  const canonical = "wss://gate.example/v1/device/ws";
  for (const input of ["Gate.Example:443", "https://GATE.EXAMPLE/", canonical]) assert.equal(gateEndpoint(input), canonical);
  for (const input of ["ws://gate.example", "http://127.0.0.1", "https://gate.example/wrong", "wss://u:p@gate.example", "wss://gate.example/?", "wss://gate.example/#x"]) {
    assert.throws(() => gateEndpoint(input), /Gate|gate/);
  }
  assert.equal(gateEndpoint("ws://[::1]:9876"), "ws://[::1]:9876/v1/device/ws");
  assert.equal(gateEndpoint("ws://localhost:7777"), "ws://localhost:7777/v1/device/ws");
});

test("a Cloud hello keeps the native-terminal mark the adapter advertised, and invents none", () => {
  const base = { hv: HV, kind: "hello", scope: "act", limits: LIMITS, attachStreamIds: true, attachReady: true };
  // Measured 05/12 on the real page: the mark was dropped here, so a page paired through a Cloud Gate
  // fell back to the polled mirror (1024x768: 221 px clipped horizontally, 171 px vertically) while the
  // same host through the local bridge opened a native terminal that fit.
  const kept = adapterHello({ ...base, backends: [{ backend: "tui", online: true, nativeTerminal: true }, { backend: "hc", online: false, detail: "no socket" }] });
  assert.deepEqual(kept?.backends, [{ backend: "tui", online: true, nativeTerminal: true }, { backend: "hc", online: false, detail: "no socket" }]);
  assert.equal(kept?.attachStreamIds, true);
  const absent = adapterHello({ ...base, scope: "read", backends: [{ backend: "tui", online: true }, { backend: "hc", online: true, nativeTerminal: "yes", extra: 1 }] });
  assert.deepEqual(absent?.backends, [{ backend: "tui", online: true }, { backend: "hc", online: true }]);
  // The TUI backend's reason for having none rides beside the mark (observed pane 02, 2026-12-20): kept in the one
  // shape and on the one backend the protocol names it for, dropped elsewhere — as `nativeTerminal: "yes"` is.
  const reason = adapterHello({ ...base, backends: [{ backend: "tui", online: true, nativeTerminalOff: "no_herdr_bin" }, { backend: "hc", online: true, nativeTerminalOff: "no_herdr_bin" }] });
  assert.deepEqual(reason?.backends, [{ backend: "tui", online: true, nativeTerminalOff: "no_herdr_bin" }, { backend: "hc", online: true }]);
  const otherReason = adapterHello({ ...base, backends: [{ backend: "tui", online: true, nativeTerminalOff: "no_socket" }] });
  assert.deepEqual(otherReason?.backends, [{ backend: "tui", online: true }]);
});

test("owner roster → default read grant → new device-only hello, with no secret in callbacks", (t) => {
  const f = fixture();
  const states: PairState[] = [];
  const flow = createCloudPairing(GATE, (state) => states.push(state), { socket: f.socket });
  t.after(() => flow.close());
  flow.start(OWNER);
  const ws = f.sockets[0];
  ws.open();
  assert.deepEqual(ws.sent.map(({ t, accountToken, token }) => [t, accountToken === OWNER, token]), [["hello", true, undefined]]);
  gateHello(ws, { device: null, agents: [room, { ...room, roomId: "other-room", name: OWNER }] });
  assert.deepEqual(states.at(-1), { stage: "choose", rooms: [room, { ...room, roomId: "other-room", name: "Unnamed host" }] });
  flow.pair(room.roomId, " Browser ");
  assert.deepEqual(ws.sent.at(-1), { v: 1, t: "pair.begin", roomId: room.roomId, name: "Browser", scope: "read" });
  ws.reply({ t: "pair.granted", device: identity, deviceSecret: SECRET });
  assert.equal(ws.readyState, 3);
  assert.deepEqual(states.at(-1), { stage: "paired" });
  const device = flow.takeDevice();
  assert.ok(device);
  const transport = cloudOpener(device, { socket: f.socket })(GATE, null, f.handlers);
  t.after(() => transport.close());
  f.sockets[1].open();
  const hello = f.sockets[1].sent[0];
  assert.equal(hello.device, identity.id);
  assert.ok(hello.deviceSecret === SECRET && !hello.accountToken && !hello.token);
  assert.ok(!JSON.stringify({ states, device, status: f.states }).includes(OWNER));
  assert.ok(!JSON.stringify({ states, device, status: f.states }).includes(SECRET));
});

test("saved devices are opt-in, keyed by normalized endpoint and device identity, and forget is local", () => {
  const data = new Map<string, string>();
  const storage = {
    get length() { return data.size; }, key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
  };
  const d = new CloudDevice("https://Gate.Example", identity, SECRET);
  assert.equal(storage.length, 0);
  assert.ok(d.remember(storage));
  assert.ok(new CloudDevice(d.gate, { ...identity, id: "fixture-other" }, "other-device-value").remember(storage));
  const saved = CloudDevice.saved("gate.example:443", storage);
  assert.deepEqual(saved.map(({ id }) => id), [identity.id, "fixture-other"]);
  assert.deepEqual(CloudDevice.saved("gate.example:8443", storage), []);
  assert.deepEqual(CloudDevice.saved("other.example", storage), []);
  assert.throws(() => cloudOpener(saved[0])("other.example", null, fixture().handlers), /different Gate/);
  assert.ok(saved[0].forget(storage));
  d.discard();
  assert.equal(storage.length, 1);
  assert.equal(CloudDevice.saved("gate.example", storage)[0]?.id, "fixture-other");
});

test("pairing denial, timeout, and cancellation do not retain a grant or echo untrusted errors", async (t) => {
  for (const cause of ["deny", "timeout", "cancel", "bad-credential", "host-left"] as const) {
    const f = fixture();
    const states: PairState[] = [];
    const flow = createCloudPairing(GATE, (state) => states.push(state), { socket: f.socket, pairMs: 20 });
    t.after(() => flow.close());
    flow.start(OWNER);
    const ws = f.sockets[0];
    ws.open();
    if (cause === "bad-credential") ws.drop(4001, "unknown account token");
    else {
      gateHello(ws, { device: null });
      flow.pair(room.roomId, "Browser", "act");
      assert.equal(states.at(-1)?.stage, "waiting");
      if (cause === "deny") ws.reply({ t: "pair.denied", reason: OWNER });
      if (cause === "host-left") ws.reply({ t: "pair.denied", reason: "host disconnected; try Pair again once it is online" });
      if (cause === "cancel") {
        const stale = ws.onmessage;
        flow.close();
        stale?.({ data: encode({ t: "pair.granted", device: { ...identity, scope: "act" }, deviceSecret: SECRET }) } as MessageEvent);
        assert.equal(states.at(-1)?.stage, "waiting", "no callback after cancellation");
      }
    }
    if (cause !== "cancel") await until(() => states.at(-1)?.stage === "error");
    assert.ok(!JSON.stringify(states).includes(OWNER));
    assert.equal(flow.takeDevice(), null);
    assert.equal(ws.readyState, 3);
  }
});

test("reconnect discards replay through room watermark, follows live envelope seq and rehydrates before payloads", async (t) => {
  const f = fixture();
  const device = new CloudDevice(GATE, identity, SECRET);
  const sent = { hv: HV, kind: "rpc", backend: "tui", method: "pane.send_text", id: "edit" } as const;
  const order: string[] = [];
  let tr: Transport;
  tr = cloudOpener(device, { socket: f.socket, retryMs: () => 5 })(GATE, null, {
    onStatus(status, detail) { order.push(status); f.handlers.onStatus(status, detail); },
    onHello(hello) {
      order.push("hello");
      f.handlers.onHello(hello);
      assert.equal(tr.send({ hv: HV, kind: "subscribe", backend: "tui" }), true);
      assert.equal(tr.send({ hv: HV, kind: "rpc", backend: "tui", method: "session.snapshot", id: "snapshot" }), true);
    },
    onPayload: f.handlers.onPayload,
  });
  t.after(() => tr.close());
  const ws = f.sockets[0];
  ws.open();
  gateHello(ws);
  assert.equal(tr.send(sent), false);
  assert.equal(ws.sent.length, 2);
  assert.deepEqual(ws.sent[1].payload, { hv: HV, kind: "hello.ask" });
  ws.frame(11, { ...hvHello, backends: [null] });
  assert.equal(f.hellos.length, 0);
  ws.frame(14, hvHello); // other devices consumed seq 12 and 13
  assert.deepEqual(order.slice(-2), ["online", "hello"]);
  assert.deepEqual(ws.sent.slice(1).map((m) => (m.payload as { kind: string }).kind), ["hello.ask", "subscribe", "rpc"]);
  const wireId = (ws.sent[3].payload as { id: string }).id;
  ws.frame(15, { hv: HV, kind: "rpc.result", id: wireId, ok: true, result: [] });
  assert.equal((f.payloads[0] as { id: string }).id, "snapshot");
  tr.send(sent);
  const oldEdit = (ws.sent[4].payload as { id: string }).id;
  const staleClose = ws.onclose;
  const staleMessage = ws.onmessage;
  ws.drop();
  assert.equal(tr.send(sent), false);
  await until(() => f.sockets.length === 2);
  const next = f.sockets[1];
  next.open();
  assert.deepEqual(next.sent[0].resume, { room: room.roomId, gen: "g1", seq: 15 });
  gateHello(next, { resumed: true, stream: { gen: "g1", seq: 21, gap: true } });
  next.reply({ t: "presence", roomId: room.roomId, seq: 20, online: false });
  next.frame(21, { ...hvHello, scope: "act" }); // stale hello, even after asking
  staleMessage?.({ data: encode({ t: "frame", seq: 1000, payload: hvHello }) } as MessageEvent);
  staleClose?.({ code: 4001, reason: SECRET });
  assert.equal(f.hellos.length, 1);
  next.frame(23, hvHello);
  assert.equal(f.hellos.length, 2);
  assert.match(f.states.at(-1)?.detail ?? "", /resume gap/);
  next.frame(24, { hv: HV, kind: "rpc.result", id: oldEdit, ok: true, result: null });
  next.frame(25, { hv: HV, kind: "attach.data", terminal: "stale", seq: 0, chunk: "AA==" });
  next.frame(27, { hv: HV, kind: "event", backend: "tui", type: "live", seq: 999 });
  next.frame(26, { hv: HV, kind: "event", backend: "tui", type: "lower-seq" });
  assert.deepEqual(f.payloads.map(({ kind }) => kind), ["rpc.result", "event"]);
  assert.ok(!JSON.stringify(next.sent).includes("pane.send_text"));
  const old = { hv: HV, terminal: "fresh", streamId: "a".repeat(32) } as const;
  const fresh = { ...old, streamId: "b".repeat(32) };
  for (const target of [old, fresh]) {
    assert.ok(tr.send({ ...target, kind: "attach.open", backend: "hc", cols: 80, rows: 24 }));
  }
  next.frame(28, { ...old, kind: "attach.end", reason: "late close" });
  next.frame(29, { ...old, kind: "attach.data", seq: 0, chunk: "AA==" });
  next.frame(30, { ...fresh, kind: "attach.data", seq: 0, chunk: "AQ==" });
  assert.deepEqual(f.payloads.slice(2), [{ ...fresh, kind: "attach.data", seq: 0, chunk: "AQ==" }]);
  next.frame(31, { ...fresh, kind: "attach.end", reason: "reopened" });
  next.frame(32, { ...fresh, kind: "attach.data", seq: 1, chunk: "AA==" });
  assert.deepEqual(f.payloads.at(-1), { ...fresh, kind: "attach.end", reason: "reopened" });
  next.drop();
  await until(() => f.sockets.length === 3);
  const third = f.sockets[2];
  third.open();
  assert.deepEqual(third.sent[0].resume, { room: room.roomId, gen: "g1", seq: 32 });
  assert.ok(!JSON.stringify(third.sent).includes("attach.open"));
  gateHello(third, { stream: { gen: "new-gen", seq: 0 } });
  third.frame(1, hvHello);
  assert.match(f.states.at(-1)?.detail ?? "", /could not resume/);
});

test("offline host waits for live presence; missing adapter and invalid device stop safely", async (t) => {
  const f = fixture();
  let invalidated = 0;
  const transport = () => cloudOpener(new CloudDevice(GATE, identity, SECRET), {
    socket: f.socket, helloMs: 40, retryMs: () => 5, onInvalidated: () => invalidated++,
  })(GATE, null, f.handlers);
  const tr = transport();
  t.after(() => tr.close());
  const ws = f.sockets[0];
  ws.open();
  gateHello(ws, { agents: [{ ...room, online: false }] });
  assert.equal(tr.status, "reconnecting");
  assert.equal(ws.sent.length, 1);
  ws.reply({ t: "presence", roomId: room.roomId, seq: 11, online: true });
  assert.deepEqual(ws.sent[1].payload, { hv: HV, kind: "hello.ask" });
  ws.frame(12, { op: "view", metadata: SECRET });
  await until(() => tr.status === "offline");
  assert.match(f.states.at(-1)?.detail ?? "", /did not answer.*Herdview adapter hello/);
  assert.deepEqual(f.payloads, []);
  const tr2 = transport();
  t.after(() => tr2.close());
  f.sockets[1].open();
  f.sockets[1].drop(4001, "unknown device credentials");
  assert.equal(tr2.status, "offline");
  assert.equal(invalidated, 1);
  assert.match(f.states.at(-1)?.detail ?? "", /Pair a new device/);
  assert.ok(!JSON.stringify(f.states).includes(SECRET));
});

test("the Gate transport drops when the session asks, reports its extensions, and keeps its cursor for the retry", async (t) => {
  const f = fixture();
  const seen: number[] = [];
  let tr: Transport;
  tr = cloudOpener(new CloudDevice(GATE, identity, SECRET), { socket: f.socket, retryMs: (attempt) => { seen.push(attempt); return 5; } })(GATE, null, f.handlers);
  t.after(() => tr.close());
  assert.equal(tr.extensions, ""); // no socket yet
  const ws = f.sockets[0];
  Object.assign(ws, { extensions: "permessage-deflate; client_max_window_bits" });
  ws.open();
  gateHello(ws);
  ws.frame(11, hvHello);
  assert.equal(tr.status, "online");
  assert.equal(tr.extensions, "permessage-deflate; client_max_window_bits");
  assert.equal(typeof tr.drop, "function");
  tr.drop!("liveness: 2 pings unanswered");
  assert.equal(ws.readyState, 3);
  assert.equal(tr.status, "reconnecting");
  assert.match(f.states.at(-1)?.detail ?? "", /liveness: 2 pings unanswered/);
  assert.equal(tr.extensions, "");
  assert.equal(tr.send({ hv: HV, kind: "subscribe", backend: "tui" }), false);
  await until(() => f.sockets.length === 2);
  assert.deepEqual(seen, [1]);
  const next = f.sockets[1];
  next.open();
  assert.deepEqual(next.sent[0].resume, { room: room.roomId, gen: "g1", seq: 11 });
  gateHello(next, { resumed: true, stream: { gen: "g1", seq: 21, gap: true } });
  next.frame(23, hvHello);
  assert.equal(f.hellos.length, 2);
  assert.equal(tr.status, "online");
  tr.close();
  tr.drop!("after close");
  assert.equal(f.sockets.length, 2);
  assert.equal(tr.status, "idle");
});

test("the Gate path and the bridge path wait the same before each reconnect, then 30 s", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 40].map(cloudRetryMs), [150, 500, 1000, 2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000]);
  assert.equal(cloudRetryMs(RETRY_DELAYS_MS.length), RETRY_DELAYS_MS.at(-1));
  assert.equal(cloudRetryMs(0), 30_000);
});
