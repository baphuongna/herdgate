/*
 * The `gate.hello` marks of the live Gate connection (O8 §1, client/cloudTransport.ts): one mark per
 * connection attempt — a hello that came, one that never did, one the Gate timed out itself — and
 * none when the Gate refused the device (it answered; a refusal is not a round trip that failed to
 * complete). Each test uses its own Gate, because the marks live per Gate for the page's lifetime.
 * No network: a fake socket. The dead-Gate probe (gateRoster.ts) has its own marks in
 * health-protocol.test.ts.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { CloudDevice } from "../src/lib/client/cloudCredentials.ts";
import { cloudOpener } from "../src/lib/client/cloudTransport.ts";
import { gateHealthSamples } from "../src/lib/client/gateRoster.ts";
import type { TransportHandlers, TransportStatus } from "../src/lib/client/transport.ts";
import { encode } from "../src/lib/protocol/envelope.ts";
import { HV, LIMITS, type Hello } from "../src/lib/protocol/hv.ts";
import { until } from "./helpers.ts";

const identity = { id: "fixture-id", roomId: "room-one", name: "Fixture browser", scope: "read" } as const;
const room = { roomId: "room-one", name: "Fixture host", online: true, scope: null };
const SECRET = "synthetic-device-value";
const gate = (port: number) => `ws://127.0.0.1:${port}/v1/device/ws`;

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
}

function fixture(url: string) {
  const sockets: FakeSocket[] = [];
  const socket = (target: string) => {
    assert.equal(target, url);
    const ws = new FakeSocket();
    sockets.push(ws);
    return ws as unknown as WebSocket;
  };
  const states: { status: TransportStatus; detail?: string }[] = [];
  const handlers: TransportHandlers = {
    onStatus: (status, detail) => states.push({ status, detail }),
    onHello: () => {},
    onPayload: () => {},
  };
  return { sockets, states, handlers, options: { socket, retryMs: () => 60_000 } };
}

const hvHello: Hello = { hv: HV, kind: "hello", scope: "read", backends: [], limits: LIMITS };
const gateHelloMsg = { t: "hello", session: "s", resumed: false, agents: [room], device: identity, stream: { gen: "g1", seq: 10 } };
const marks = (gateUrl: string) => gateHealthSamples().filter((sample) => sample.subject.gate === gateUrl);
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

test("a live Gate connection files one ok gate.hello mark when its hello comes, stamped with the Gate only", async (t) => {
  const url = gate(7801);
  const f = fixture(url);
  const transport = cloudOpener(new CloudDevice(url, identity, SECRET), f.options)(url, null, f.handlers);
  t.after(() => transport.close());
  f.sockets[0].open();
  f.sockets[0].reply(gateHelloMsg);
  await until(() => f.sockets[0].sent.some((msg) => "t" in msg && msg.t === "frame"));
  const [sample, ...rest] = marks(url);
  assert.equal(rest.length, 0, "one mark for one connection");
  assert.equal(sample?.source, "browser");
  assert.equal(sample?.probeKind, "gate.hello");
  assert.deepEqual(sample?.subject, { gate: url });
  assert.equal(sample?.n, 1);
  assert.equal(sample?.failed, 0);
  assert.equal(sample?.p50Ms, null, "one hello says no percentile");
  // A later adapter hello on the same connection is not a second Gate hello.
  f.sockets[0].reply({ t: "frame", seq: 11, payload: hvHello });
  await until(() => f.states.some((s) => s.status === "online"));
  assert.equal(marks(url).length, 1);
});

test("a live Gate connection files one failed gate.hello mark when no hello comes in time — once, not per tick", async (t) => {
  const url = gate(7802);
  const f = fixture(url);
  const transport = cloudOpener(new CloudDevice(url, identity, SECRET), { ...f.options, helloMs: 20 })(url, null, f.handlers);
  t.after(() => transport.close());
  f.sockets[0].open();
  await until(() => marks(url).length === 1);
  const [sample] = marks(url);
  assert.equal(sample?.failed, 1);
  assert.equal(sample?.n, 1);
  assert.equal(f.states.some((s) => s.status === "reconnecting"), true, "the connection did not quietly stay");
  await wait(60);
  assert.equal(marks(url).length, 1, "the deadline fired once for this attempt");
});

test("a Gate-side hello timeout (4001) files one failed mark; the local deadline of the same attempt does not add another", async (t) => {
  const url = gate(7803);
  const f = fixture(url);
  const transport = cloudOpener(new CloudDevice(url, identity, SECRET), { ...f.options, helloMs: 40 })(url, null, f.handlers);
  t.after(() => transport.close());
  f.sockets[0].open();
  f.sockets[0].drop(4001, "hello timeout");
  assert.equal(marks(url).length, 1);
  assert.equal(marks(url)[0]?.failed, 1);
  await wait(120);
  assert.equal(marks(url).length, 1, "one attempt, one mark");
});

test("a Gate that refuses the device files no mark: it answered", async (t) => {
  // Both refusal branches of the live connection: rejected credentials, and a policy close.
  for (const [port, code, reason] of [[7804, 4001, "unknown device credentials"], [7805, 1008, "policy violation"]] as const) {
    const url = gate(port);
    const f = fixture(url);
    const transport = cloudOpener(new CloudDevice(url, identity, SECRET), { ...f.options, helloMs: 20 })(url, null, f.handlers);
    t.after(() => transport.close());
    f.sockets[0].open();
    f.sockets[0].drop(code, reason);
    await wait(60);
    assert.deepEqual(marks(url), [], `${reason}: the Gate answered`);
    assert.equal(f.states.at(-1)?.status, "offline");
  }
});
