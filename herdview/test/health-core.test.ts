/*
 * HerdviewCore's side of HealthSample (O8): every probe the adapter makes of a backend is filed
 * under the device that asked, the adapter's own answers (busy, act_required) are not, and a
 * device reads its own samples with `health.ask` — on a read channel, under the frame budget,
 * with no host on the wire. Over FakeBackend (helpers.ts); the only clock is the test's own sleeps.
 */

import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { HerdviewCore, MAX_RPC_IN_FLIGHT } from "../adapter/core.ts";
import { HEALTH_FRAME_MAX_BYTES, MAX_HEALTH_SAMPLES } from "../adapter/health.ts";
import { HV, HC_READ_METHODS, TUI_READ_METHODS, frame, type AdapterPayload, type HealthSample } from "../src/lib/protocol/hv.ts";
import { encode, type Scope } from "../src/lib/protocol/envelope.ts";
import { readHealthSamples } from "../src/lib/protocol/health.ts";
import type { EventFields } from "../adapter/types.ts";
import { FAST_PACE, FakeBackend, FakeDevice, until, wait } from "./helpers.ts";

/** A FakeBackend whose every rpc takes `ms`, and may wait for a gate the test opens. */
class SlowBackend extends FakeBackend {
  readonly #ms: number;
  gate: Promise<void> | null = null;
  constructor(backend: "hc" | "tui", ms: number) {
    super(backend);
    this.#ms = ms;
  }
  override async rpc(method: string, params: Record<string, unknown> | undefined, scope: Scope): Promise<unknown> {
    await wait(this.#ms);
    if (this.gate) await this.gate;
    return super.rpc(method, params, scope);
  }
}

const coreOf = (backends: FakeBackend[], options: { msgPerS?: number; burst?: number } = {}) =>
  new HerdviewCore({ backends, ...FAST_PACE, tickMs: 1, statusMs: 60, ...options });

type Health = Extract<AdapterPayload, { kind: "health" }>;
const isHealth = (payload: AdapterPayload): payload is Health => payload.kind === "health";
const isResult = (payload: AdapterPayload): payload is Extract<AdapterPayload, { kind: "rpc.result" }> => payload.kind === "rpc.result";

async function askHealth(core: HerdviewCore, device: FakeDevice): Promise<HealthSample[]> {
  const before = device.sent.length;
  core.handle(device.channel, { hv: HV, kind: "health.ask" });
  await until(() => device.sent.length > before);
  const answer = device.sent[device.sent.length - 1];
  assert.ok(isHealth(answer), `the last answer is health, not ${answer.kind}`);
  return answer.samples;
}

async function rpcs(core: HerdviewCore, device: FakeDevice, backend: "hc" | "tui", method: string, count: number): Promise<void> {
  const before = device.ofKind("rpc.result").length;
  for (let i = 0; i < count; i += 1) core.handle(device.channel, { hv: HV, kind: "rpc", backend, id: `${method}#${i}`, method });
  await until(() => device.ofKind("rpc.result").length >= before + count);
}

const ofFamily = (samples: HealthSample[], backend: string, family: string | null): HealthSample | undefined =>
  samples.find((s) => s.subject.backend === backend && (family === null ? s.probeKind === "backend.status" : s.probeKind === "rpc" && s.subject.family === family));

test("health.ask on a read channel answers the device's probes by backend and family, n = the command count, plus the status probes and the queue reading; no host on the wire", async () => {
  const hc = new SlowBackend("hc", 5);
  const tui = new SlowBackend("tui", 15);
  const core = coreOf([hc, tui]);
  const device = new FakeDevice("d1", "read");
  core.handle(device.channel, { hv: HV, kind: "hello.ask" });
  await until(() => device.ofKind("hello").length === 1);
  await rpcs(core, device, "hc", "terminal.list", 3);
  await rpcs(core, device, "tui", "session.snapshot", 2);
  assert.equal(hc.rpcCalls.length, 3);
  assert.equal(tui.rpcCalls.length, 2);

  const samples = await askHealth(core, device);
  assert.deepEqual(samples.map((s) => [s.source, s.probeKind, s.subject.backend, s.subject.family ?? null, s.n, s.failed, s.queue?.kind ?? null]), [
    ["adapter", "backend.status", "hc", null, 1, 0, null],
    ["adapter", "backend.status", "tui", null, 1, 0, null],
    ["adapter", "rpc", "hc", "terminal", 3, 0, null],
    ["adapter", "rpc", "tui", "session", 2, 0, null],
    ["adapter", null, undefined, null, 1, 0, "transport.events"],
  ]);
  assert.ok(samples.every((s) => !("host" in s.subject)), "the adapter never sends a host");
  assert.ok(samples.every((s) => s.windowMs === 60_000 && s.quota === null && s.p50Ms === null && s.p95Ms === null), "under 5 observations there is no percentile");

  await rpcs(core, device, "hc", "terminal.list", 2);
  const five = ofFamily(await askHealth(core, device), "hc", "terminal");
  assert.equal(five?.n, 5);
  assert.ok(five && five.p50Ms !== null && five.p50Ms >= 4, `p50 of five 5 ms round trips is a whole number of ms, measured ${five?.p50Ms}`);
  assert.equal(five?.p95Ms, null);
});

test("busy is the adapter's own answer and is filed by nobody; the held round trips are", async () => {
  const hc = new SlowBackend("hc", 0);
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");
  let open: () => void = () => {};
  hc.gate = new Promise<void>((resolve) => { open = resolve; });
  for (let i = 0; i <= MAX_RPC_IN_FLIGHT; i += 1) core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: `held#${i}`, method: "terminal.list" });
  await until(() => device.ofKind("rpc.result").length === 1);
  const busy = device.ofKind("rpc.result")[0];
  assert.ok(isResult(busy) && !busy.ok && busy.error.code === "busy");
  open();
  await until(() => device.ofKind("rpc.result").length === MAX_RPC_IN_FLIGHT + 1);
  assert.equal(hc.rpcCalls.length, MAX_RPC_IN_FLIGHT, "the backend saw the 32, never the refused one");
  const terminal = ofFamily(await askHealth(core, device), "hc", "terminal");
  assert.equal(terminal?.n, MAX_RPC_IN_FLIGHT);
  assert.equal(terminal?.failed, 0);
  assert.ok(terminal && terminal.p50Ms !== null && terminal.p95Ms !== null, "32 observations give both percentiles");
});

test("act_required is the adapter's own answer on a read channel and is filed by nobody; health.ask answers at both scopes", async () => {
  const tui = new SlowBackend("tui", 1);
  const core = coreOf([tui]);
  const reader = new FakeDevice("d1", "read");
  await rpcs(core, reader, "tui", "pane.send_keys", 1);
  const refused = reader.ofKind("rpc.result")[0];
  assert.ok(isResult(refused) && !refused.ok && refused.error.code === "act_required");
  assert.equal(tui.rpcCalls.length, 0);
  assert.deepEqual((await askHealth(core, reader)).map((s) => s.probeKind), [null], "only the queue reading");

  const actor = new FakeDevice("d1", "act");
  await rpcs(core, actor, "tui", "pane.send_keys", 2);
  const pane = ofFamily(await askHealth(core, actor), "tui", "pane");
  assert.equal(pane?.n, 2);
  assert.equal(pane?.failed, 0);
});

test("a backend that throws is a failed probe: failed = n = 1, no percentile", async () => {
  const hc = new SlowBackend("hc", 1);
  hc.rpcError = new Error("herdr-core went away");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");
  await rpcs(core, device, "hc", "terminal.list", 1);
  const failed = device.ofKind("rpc.result")[0];
  assert.ok(isResult(failed) && !failed.ok);
  const terminal = ofFamily(await askHealth(core, device), "hc", "terminal");
  assert.deepEqual([terminal?.n, terminal?.failed, terminal?.p50Ms, terminal?.p95Ms], [1, 1, null, null]);
  hc.rpcError = null;
  await rpcs(core, device, "hc", "terminal.list", 1);
  assert.deepEqual((({ n, failed }) => [n, failed])(ofFamily(await askHealth(core, device), "hc", "terminal")!), [2, 1], "the failure stays counted in the window");
});

test("a device's hello carries its health — the status probes just made and the queue reading; the bridge's own hello carries none", async () => {
  const hc = new SlowBackend("hc", 1);
  const tui = new SlowBackend("tui", 1);
  tui.online = false;
  tui.detail = "socket gone";
  const core = coreOf([hc, tui]);
  const bridge = await core.hello("read");
  assert.ok(!("health" in bridge), "the bridge's status call is unchanged");
  const device = new FakeDevice("d1", "act");
  core.handle(device.channel, { hv: HV, kind: "hello.ask" });
  await until(() => device.ofKind("hello").length === 1);
  const hello = device.ofKind("hello")[0];
  assert.ok(hello.kind === "hello" && hello.health);
  assert.deepEqual(hello.health.map((s) => [s.probeKind, s.subject.backend, s.n, s.failed, s.queue?.kind ?? null]), [
    ["backend.status", "hc", 1, 0, null],
    ["backend.status", "tui", 1, 1, null],
    [null, undefined, 1, 0, "transport.events"],
  ], "an offline backend is a failed status probe");
});

test("dropDevice forgets a device's probes; what it asked before is not there when it comes back", async () => {
  const hc = new SlowBackend("hc", 1);
  const core = coreOf([hc]);
  const first = new FakeDevice("d1", "read");
  await rpcs(core, first, "hc", "terminal.list", 2);
  assert.equal(ofFamily(await askHealth(core, first), "hc", "terminal")?.n, 2);
  core.dropDevice("d1");
  const again = new FakeDevice("d1", "read");
  assert.deepEqual((await askHealth(core, again)).map((s) => s.probeKind), [null], "no probe survived the drop");
});

test("one device never sees another's samples", async () => {
  const hc = new SlowBackend("hc", 1);
  const core = coreOf([hc]);
  const a = new FakeDevice("a", "read");
  const b = new FakeDevice("b", "read");
  await rpcs(core, a, "hc", "terminal.list", 2);
  assert.equal(ofFamily(await askHealth(core, a), "hc", "terminal")?.n, 2);
  assert.deepEqual((await askHealth(core, b)).map((s) => s.probeKind), [null]);
  await rpcs(core, b, "hc", "doc.get", 1);
  const bSamples = await askHealth(core, b);
  assert.deepEqual(bSamples.map((s) => s.subject.family ?? s.probeKind), ["doc", null]);
  assert.equal(ofFamily(await askHealth(core, a), "hc", "doc"), undefined);
});

test("every read family of both backends, two status probes and the queue reading fit the frame budget", async () => {
  const hc = new SlowBackend("hc", 0);
  const tui = new SlowBackend("tui", 0);
  const core = coreOf([hc, tui]);
  const device = new FakeDevice("d1", "read");
  core.handle(device.channel, { hv: HV, kind: "hello.ask" });
  await until(() => device.ofKind("hello").length === 1);
  const families = new Map<string, ["hc" | "tui", string]>();
  for (const method of HC_READ_METHODS) if (!families.has(`hc:${method.split(".")[0]}`)) families.set(`hc:${method.split(".")[0]}`, ["hc", method]);
  for (const method of TUI_READ_METHODS) if (!families.has(`tui:${method.split(".")[0]}`)) families.set(`tui:${method.split(".")[0]}`, ["tui", method]);
  for (const [backend, method] of families.values()) await rpcs(core, device, backend, method, 1);
  const samples = await askHealth(core, device);
  assert.equal(samples.filter((s) => s.probeKind === "rpc").length, families.size, "one sample a family");
  assert.ok(samples.length <= MAX_HEALTH_SAMPLES, `${samples.length} samples`);
  const payload: AdapterPayload = { hv: HV, kind: "health", samples };
  const bytes = Math.max(Buffer.byteLength(frame(payload)), Buffer.byteLength(encode({ t: "frame", device: "d1", payload })));
  assert.ok(bytes <= HEALTH_FRAME_MAX_BYTES, `${bytes} bytes over ${HEALTH_FRAME_MAX_BYTES}`);
  console.log(`health.ask: ${samples.length} samples, ${bytes} bytes framed (${Math.round(bytes / samples.length)} a sample), budget ${HEALTH_FRAME_MAX_BYTES}`);
  for (const backend of ["hc", "tui"] as const) assert.ok(samples.some((s) => s.probeKind === "backend.status" && s.subject.backend === backend));
});

test("the wire carries no host; the browser's border stamps the host of the session that asked", async () => {
  const hc = new SlowBackend("hc", 1);
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");
  await rpcs(core, device, "hc", "terminal.list", 1);
  const wire = await askHealth(core, device);
  const json = JSON.parse(JSON.stringify({ hv: HV, kind: "health", samples: wire })) as Health;
  assert.ok(json.samples.every((s) => !("host" in s.subject)));
  const forOne = readHealthSamples(json.samples, { host: "host-1" });
  assert.equal(forOne.length, json.samples.length, "nothing of the adapter's own is dropped at the border");
  assert.ok(forOne.every((s) => s.subject.host === "host-1" && !("gate" in s.subject)));
  assert.ok(readHealthSamples(json.samples, { host: "host-2" }).every((s) => s.subject.host === "host-2"), "the host is the border's to stamp, not the adapter's");
});

test("queue.depth is what the device's transport outbox holds", async () => {
  const hc = new SlowBackend("hc", 0);
  const core = coreOf([hc], { msgPerS: 1, burst: 1 });
  const device = new FakeDevice("d1", "read");
  core.handle(device.channel, { hv: HV, kind: "subscribe", backend: "hc", events: [] });
  await until(() => hc.subscribeCalls.length === 1);
  const idle = (await askHealth(core, device)).at(-1)?.queue;
  assert.deepEqual(idle, { kind: "transport.events", depth: 0, max: 4000 });
  for (let i = 0; i < 5; i += 1) hc.notify("d1", { type: "pane.changed", pane: `p${i}` } satisfies EventFields);
  const busy = (await askHealth(core, device)).at(-1)?.queue;
  const sent = device.ofKind("event").length;
  assert.ok(busy && busy.depth >= 3 && busy.depth + sent === 5, `depth ${busy?.depth} + sent ${sent} = the five pushed`);
  core.dropDevice("d1");
});

test("nothing is filed for a device that only says hello.ask before any rpc", async () => {
  const hc = new SlowBackend("hc", 0);
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");
  core.handle(device.channel, { hv: HV, kind: "hello.ask" });
  await until(() => device.ofKind("hello").length === 1);
  const samples = await askHealth(core, device);
  assert.deepEqual(samples.map((s) => [s.probeKind, s.n]), [["backend.status", 1], [null, 1]]);
});
