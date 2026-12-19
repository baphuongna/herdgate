/*
 * HerdviewCore over fake backends: hello, the allow-list, the read/act scope, events, and one
 * attach pumped at the device's pace (seq order, the window, the acks that drive the backend's
 * credit). No socket anywhere — the backends are FakeBackend (helpers.ts) and every answer the
 * core gives is collected by a FakeDevice.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { HerdviewCore, MAX_ATTACHES_PER_DEVICE, MAX_HISTORY_LINES, MAX_RPC_IN_FLIGHT } from "../adapter/core.ts";
import { AdapterError } from "../adapter/types.ts";
import { HV, LIMITS, decodeBase64, encodeBase64, frame } from "../src/lib/protocol/hv.ts";
import { encode } from "../src/lib/protocol/envelope.ts";
import { FAST_PACE, FakeBackend, FakeDevice, bytesOf, dataOf, rpcResultOf, until, wait } from "./helpers.ts";

const coreOf = (backends: FakeBackend[], options: { windowBytes?: number; chunkBytes?: number; tickMs?: number; statusMs?: number } = {}) =>
  new HerdviewCore({ backends, ...FAST_PACE, tickMs: 1, statusMs: 60, ...options });

// ---- hello ----

test("hello says what is behind, at what scope, and at what pace", async () => {
  const hc = new FakeBackend("hc", "0.1.21");
  const tui = new FakeBackend("tui", "/run/user/1000/herdr.sock");
  const core = coreOf([hc, tui]);
  assert.deepEqual(await core.hello("read"), {
    hv: HV,
    kind: "hello",
    scope: "read",
    backends: [
      { backend: "hc", online: true, detail: "0.1.21" },
      { backend: "tui", online: true, detail: "/run/user/1000/herdr.sock" },
    ],
    limits: LIMITS,
    attachStreamIds: true,
    attachReady: true,
  });
  const act = await core.hello("act");
  assert.ok(act.kind === "hello");
  assert.equal(act.scope, "act");
});

test("hello.ask inside a frame answers the device with hello at its scope", async () => {
  const hc = new FakeBackend("hc", "0.1.21");
  const core = coreOf([hc]);
  const device = new FakeDevice("d-gate", "act");
  core.handle(device.channel, { hv: HV, kind: "hello.ask" });
  await until(() => device.sent.length === 1);
  // O8 §3: a device's hello also carries its connection-time health — the backend.status probes just made and the queue reading, no host on the wire.
  const answer = device.sent[0];
  assert.ok(answer.kind === "hello");
  const { health, ...hello } = answer;
  assert.deepEqual(hello, {
    hv: HV,
    kind: "hello",
    scope: "act",
    backends: [{ backend: "hc", online: true, detail: "0.1.21" }],
    limits: LIMITS,
    attachStreamIds: true,
    attachReady: true,
  });
  assert.deepEqual(health?.map((sample) => [sample.source, sample.probeKind, sample.subject, sample.n, sample.p50Ms, sample.p95Ms, sample.queue?.kind ?? null]), [
    ["adapter", "backend.status", { backend: "hc" }, 1, null, null, null],
    ["adapter", null, {}, 1, null, null, "transport.events"],
  ]);
  assert.ok(health?.every((sample) => !("host" in sample.subject)));
});

test("hello answers for a backend whose status never settles", async () => {
  const hc = new FakeBackend("hc");
  hc.hangStatus = true;
  const core = coreOf([hc], { statusMs: 30 });
  assert.deepEqual(await core.hello("read"), {
    hv: HV,
    kind: "hello",
    scope: "read",
    backends: [{ backend: "hc", online: false, detail: "no answer" }],
    limits: LIMITS,
    attachStreamIds: true,
    attachReady: true,
  });
});

test("native TUI attach requires act; resize, wheel and close stay with the owning backend", async (t) => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const wheels: unknown[] = [];
  const core = coreOf([hc, Object.assign(tui, { scrollAttach: (...args: unknown[]) => wheels.push(args) })]);
  t.after(() => core.close());
  const reader = new FakeDevice("reader", "read");
  const writer = new FakeDevice("writer", "act");
  const target = { hv: HV, terminal: "tui:w1:p1", streamId: "a".repeat(32) } as const;
  const open = { ...target, kind: "attach.open", backend: "tui", cols: 80, rows: 24, notifyReady: true };
  core.handle(reader.channel, open);
  assert.deepEqual(reader.sent, [{ ...target, kind: "attach.end", reason: "native_pane_unavailable" }]);
  assert.equal(tui.attachOpens.length, 0);
  core.handle(writer.channel, open);
  await until(() => writer.sent.some((p) => p.kind === "attach.ready"));
  assert.equal(tui.attachOpens.length, 1);
  assert.equal(hc.attachOpens.length, 0);
  core.handle(writer.channel, { ...target, kind: "attach.resize", cols: 91, rows: 25 });
  core.handle(writer.channel, { ...target, kind: "attach.repaint" });
  const wheel = { ...target, kind: "attach.scroll", direction: "up", lines: 3, source: "wheel" };
  core.handle(writer.channel, { ...wheel, streamId: "b".repeat(32) });
  core.handle(writer.channel, wheel);
  assert.deepEqual(tui.resizes, [{ device: "writer", terminal: target.terminal, cols: 91, rows: 25 }]);
  assert.deepEqual(wheels, [["writer", target.terminal, wheel]]);
  assert.deepEqual(tui.repaints, [{ device: "writer", terminal: target.terminal }], "a lost frame is asked back from the backend that owns the pane");
  assert.deepEqual(hc.resizes, []);
  assert.deepEqual(hc.repaints, []);
  core.handle(writer.channel, { ...target, kind: "attach.close" });
  await until(() => tui.attachCloses.length === 1);
  assert.deepEqual(hc.attachCloses, []);
});

test("a Herdr TUI pane opens observed on request; the device's focus leases control and the backend's lease report reaches the device", async (t) => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const core = coreOf([hc, tui]);
  t.after(() => core.close());
  const device = new FakeDevice("writer", "act");
  const target = { hv: HV, terminal: "tui:w1:p1", streamId: "c".repeat(32) } as const;
  core.handle(device.channel, { ...target, kind: "attach.open", backend: "tui", cols: 80, rows: 24, notifyReady: true, observe: true });
  await until(() => device.sent.some((p) => p.kind === "attach.ready"));
  assert.equal(tui.attachOpens[0]?.params.observe, true, "the device asked to observe first");
  tui.streamOf("writer", target.terminal)?.lease?.("control");
  tui.streamOf("writer", target.terminal)?.lease?.("denied", "Another device took control of this pane");
  assert.deepEqual(device.sent.filter((p) => p.kind === "attach.lease"), [
    { ...target, kind: "attach.lease", state: "control" },
    { ...target, kind: "attach.lease", state: "denied", reason: "Another device took control of this pane" },
  ]);
  const other = { ...target, streamId: "e".repeat(32) } as const;
  core.handle(device.channel, { ...other, kind: "attach.open", backend: "tui", cols: 80, rows: 24, notifyReady: true });
  await until(() => device.sent.some((p) => p.kind === "attach.ready" && p.streamId === other.streamId));
  assert.equal(tui.attachOpens[1]?.params.observe, false, "without the request an act device controls, as before");
  core.handle(device.channel, { ...other, kind: "attach.focus", focused: true });
  core.handle(device.channel, { ...other, kind: "attach.focus", focused: false, streamId: "d".repeat(32) }); // not this stream
  assert.deepEqual(tui.focuses, [{ device: "writer", terminal: target.terminal, focused: true }]);
});

// ---- payloads the core refuses to route ----

test("a payload that is not this hv is answered with error, never thrown", async () => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const core = coreOf([hc, tui]);
  const device = new FakeDevice("d1", "act");

  core.handle(device.channel, { hv: 2, kind: "rpc", backend: "hc", id: "r9", method: "hello" }); // another hv
  assert.deepEqual(device.sent, [{ hv: HV, kind: "error", message: "not a herdview payload", id: "r9" }]);

  core.handle(device.channel, { hv: HV, kind: "nope" }); // no such kind
  assert.deepEqual(device.sent.at(-1), { hv: HV, kind: "error", message: "not a herdview payload" });

  core.handle(device.channel, null);
  core.handle(device.channel, "rpc");
  core.handle(device.channel, 9);
  assert.equal(device.sent.length, 5); // every one of them answered, none routed
  assert.equal(hc.rpcCalls.length, 0); // nothing of it reached a backend
  assert.equal(tui.rpcCalls.length, 0);
});

test("a method no backend lists is unknown, and never leaves the core", async () => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const core = coreOf([hc, tui]);
  const device = new FakeDevice("d1", "act");

  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "u1", method: "doc.delete", params: {} });
  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "tui", id: "u2", method: "pane.bogus" });
  await until(() => device.sent.length === 2);
  assert.deepEqual(rpcResultOf(device.sent, "u1"), { hv: HV, kind: "rpc.result", id: "u1", ok: false, error: { code: "unknown_method", message: "doc.delete", backend: "hc" } });
  const second = rpcResultOf(device.sent, "u2");
  assert.ok(!second.ok && second.error.code === "unknown_method" && second.error.backend === "tui");
  assert.equal(hc.rpcCalls.length + tui.rpcCalls.length, 0); // the allow-list refused it before any backend
});

test("a backend that is not there is backend_unavailable", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]); // no tui behind this host
  const device = new FakeDevice("d1", "act");

  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "tui", id: "b1", method: "session.snapshot" });
  await until(() => device.sent.length === 1);
  const result = rpcResultOf(device.sent, "b1");
  assert.ok(!result.ok && result.error.code === "backend_unavailable" && result.error.backend === "tui");

  core.handle(device.channel, { hv: HV, kind: "subscribe", backend: "tui", events: [] });
  await until(() => device.ofKind("event").length === 1);
  assert.deepEqual(device.ofKind("event"), [{ hv: HV, kind: "event", backend: "tui", type: "subscribe_failed", data: { message: "backend unavailable" } }]);
});

// ---- scope: what a `read` device may not do ----

test("a write method under `read` is act_required and never reaches a backend", async () => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const core = coreOf([hc, tui]);
  const device = new FakeDevice("d1", "read");

  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "w1", method: "terminal.send", params: { data: "x" } });
  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "tui", id: "w2", method: "pane.send_text" });
  await until(() => device.sent.length === 2);
  assert.deepEqual(rpcResultOf(device.sent, "w1"), {
    hv: HV,
    kind: "rpc.result",
    id: "w1",
    ok: false,
    error: { code: "act_required", message: "terminal.send needs scope act", backend: "hc" },
  });
  const second = rpcResultOf(device.sent, "w2");
  assert.ok(!second.ok && second.error.code === "act_required" && second.error.backend === "tui");
  assert.equal(hc.rpcCalls.length + tui.rpcCalls.length, 0); // refused in the core, not by a backend
});

test("file.read under `read` is act_required and never reaches herdr-core", async () => {
  // herdr-core's `file.read` opens any path the host user can read (herdgate.env, ~/.ssh, ...).
  // A `read` device pairs without the host's approval, so this must stay behind `act`, the same as
  // the SSH leg's READ_METHODS (plugin/server/ssh.mjs), which never listed it.
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");

  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "f1", method: "file.read", params: { path: "/home/u/.ssh/id_ed25519" } });
  await until(() => device.sent.length === 1);
  assert.deepEqual(rpcResultOf(device.sent, "f1"), {
    hv: HV,
    kind: "rpc.result",
    id: "f1",
    ok: false,
    error: { code: "act_required", message: "file.read needs scope act", backend: "hc" },
  });
  assert.equal(hc.rpcCalls.length, 0);

  const owner = new FakeDevice("d2", "act"); // the host's approved device still reads files
  core.handle(owner.channel, { hv: HV, kind: "rpc", backend: "hc", id: "f2", method: "file.read", params: { path: "README.md", limit: 1 } });
  await until(() => hc.rpcCalls.length === 1);
  assert.deepEqual(hc.rpcCalls[0], { method: "file.read", params: { path: "README.md", limit: 1 }, scope: "act" });
});

test("a read method under `read` goes to the backend, with the scope passed on", async () => {
  const hc = new FakeBackend("hc");
  hc.rpcResult = { terminals: [{ address: "term_1" }] };
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");

  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "r1", method: "terminal.list", params: { hidden: false } });
  await until(() => device.sent.length === 1);
  assert.deepEqual(hc.rpcCalls, [{ method: "terminal.list", params: { hidden: false }, scope: "read" }]);
  assert.deepEqual(rpcResultOf(device.sent, "r1"), { hv: HV, kind: "rpc.result", id: "r1", ok: true, result: { terminals: [{ address: "term_1" }] } });

  const writer = new FakeDevice("d2", "act"); // the same method under `act` reaches it as `act`
  core.handle(writer.channel, { hv: HV, kind: "rpc", backend: "hc", id: "r2", method: "terminal.send", params: { data: "x" } });
  await until(() => hc.rpcCalls.length === 2);
  assert.deepEqual(hc.rpcCalls.at(-1), { method: "terminal.send", params: { data: "x" }, scope: "act" });
});

test("a backend's error answer keeps its code; anything else is backend_error", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");

  hc.rpcError = new AdapterError("blocked", "the core is busy");
  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "e1", method: "terminal.list" });
  await until(() => device.sent.length === 1);
  let result = rpcResultOf(device.sent, "e1");
  assert.ok(!result.ok && result.error.code === "blocked" && result.error.message === "the core is busy");

  hc.rpcError = new Error("boom");
  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "e2", method: "terminal.list" });
  await until(() => device.sent.length === 2);
  result = rpcResultOf(device.sent, "e2");
  // a raw error stays in the local log: the device gets the code and a fixed message
  assert.ok(!result.ok && result.error.code === "backend_error" && result.error.message !== "boom");
});

// ---- a `read` device's attach: watching only ----

test("under `read`, attach input, resize and focus never reach a backend", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");

  core.handle(device.channel, { hv: HV, kind: "attach.input", terminal: "t9", data: encodeBase64(bytesOf("ls\n")) });
  assert.deepEqual(device.sent, [{ hv: HV, kind: "attach.end", terminal: "t9", reason: "act_required" }]);
  core.handle(device.channel, { hv: HV, kind: "attach.focus", terminal: "t9", focused: true });
  assert.equal(device.ofKind("attach.end").length, 2); // refused the same way
  core.handle(device.channel, { hv: HV, kind: "attach.resize", terminal: "t9", cols: 100, rows: 30 });
  assert.equal(device.sent.length, 2); // a resize under `read` is silently ignored
  core.handle(device.channel, { hv: HV, kind: "attach.repaint", terminal: "t9" });
  assert.equal(device.sent.length, 2); // no stream to ask for: nothing, and no end either
  assert.equal(hc.inputs.length + hc.focuses.length + hc.resizes.length, 0);
});

test("an attach opened by a `read` device watches; an `act` device takes the terminal", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const reader = new FakeDevice("d1", "read");
  const actor = new FakeDevice("d2", "act");

  core.handle(reader.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24, history: 500 });
  core.handle(actor.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t2", cols: 120, rows: 30 });
  await until(() => hc.attachOpens.length === 2);
  assert.deepEqual(hc.attachOpens[0], { device: "d1", params: { terminal: "t1", cols: 80, rows: 24, history: 500, observe: true } });
  assert.deepEqual(hc.attachOpens[1], { device: "d2", params: { terminal: "t2", cols: 120, rows: 30, history: undefined, observe: false } });
  // The screen may be asked for under `read` — it is not changed — and goes to the pane's own stream.
  core.handle(reader.channel, { hv: HV, kind: "attach.repaint", terminal: "t1" });
  core.handle(actor.channel, { hv: HV, kind: "attach.repaint", terminal: "t2" });
  await until(() => hc.repaints.length === 2);
  assert.deepEqual(hc.repaints, [{ device: "d1", terminal: "t1" }, { device: "d2", terminal: "t2" }]);
  assert.deepEqual(reader.sent.filter((p) => p.kind === "attach.end"), [], "watching may ask");
});

test("forbidden attach input ends a read-only stream without reaching the backend", async (t) => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  t.after(() => core.close());
  const device = new FakeDevice("d1", "read");
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  const stream = hc.streamOf(device.id, "t1")!;
  stream.push(bytesOf("queued output"));
  core.handle(device.channel, { hv: HV, kind: "attach.input", terminal: "t1", data: encodeBase64(bytesOf("input")) });
  await until(() => hc.attachCloses.length === 1);
  assert.equal(hc.inputs.length, 0);
  assert.deepEqual(device.sent, [{ hv: HV, kind: "attach.end", terminal: "t1", reason: "act_required" }]);
});

// ---- events ----

test("subscribe hands the backend what the device wants, and its events come back with the backend", async () => {
  const tui = new FakeBackend("tui");
  const core = coreOf([tui]);
  const device = new FakeDevice("d1", "read");

  core.handle(device.channel, { hv: HV, kind: "subscribe", backend: "tui", events: ["pane.created", "tab.focused"] });
  await until(() => tui.subscribeCalls.length === 1);
  assert.deepEqual(tui.subscribeCalls, [{ device: "d1", events: ["pane.created", "tab.focused"] }]);

  tui.notify("d1", { type: "pane.created", pane: "w2:pEG", data: { pane_id: "w2:pEG" } });
  tui.notify("d1", { type: "events_lost", data: { message: "the server fell behind" } });
  await until(() => device.ofKind("event").length === 2);
  assert.deepEqual(device.ofKind("event")[0], { hv: HV, kind: "event", backend: "tui", type: "pane.created", pane: "w2:pEG", data: { pane_id: "w2:pEG" } });
  assert.deepEqual(device.ofKind("event")[1], { hv: HV, kind: "event", backend: "tui", type: "events_lost", data: { message: "the server fell behind" } });

  core.handle(device.channel, { hv: HV, kind: "unsubscribe", backend: "tui" });
  assert.deepEqual(tui.unsubscribeCalls, ["d1"]); // the backend hears the device went
  tui.notify("d1", { type: "pane.created", data: {} }); // and the device hears no more
  await wait(20);
  assert.equal(device.ofKind("event").length, 2);
});

test("a subscribe the backend refuses turns into one subscribe_failed event", async () => {
  const tui = new FakeBackend("tui");
  tui.subscribeError = new AdapterError("denied", "not for this device");
  const core = coreOf([tui]);
  const device = new FakeDevice("d1", "read");

  core.handle(device.channel, { hv: HV, kind: "subscribe", backend: "tui", events: [] });
  await until(() => device.ofKind("event").length === 1);
  assert.deepEqual(tui.subscribeCalls, [{ device: "d1", events: [] }]);
  assert.deepEqual(device.ofKind("event"), [{ hv: HV, kind: "event", backend: "tui", type: "subscribe_failed", data: { message: "not for this device" } }]);
});

// ---- one attach, pumped at the device's pace ----

test("attach data leaves in order, numbered, and never more than the window unacknowledged", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc], { windowBytes: 20, chunkBytes: 10 }); // two chunks a window
  const device = new FakeDevice("d1", "act");
  /** bytes sent to the device and not yet acknowledged past `acked` */
  const unackedAfter = (acked: number): number => dataOf(device.sent, "t1").filter((chunk) => chunk.seq > acked).reduce((sum, chunk) => sum + chunk.bytes.length, 0);

  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24, history: 2000 });
  await until(() => hc.attachOpens.length === 1);
  const stream = hc.streamOf("d1", "t1")!;

  stream.push(bytesOf("0123456789ABCDEFGHIJ")); // 20 bytes: two full chunks
  stream.push(bytesOf("KLMNOPQRST")); // 10 more: behind the window
  await until(() => dataOf(device.sent, "t1").length === 2);
  assert.deepEqual(dataOf(device.sent, "t1").map((chunk) => chunk.seq), [0, 1]); // numbered from 0
  assert.deepEqual([...dataOf(device.sent, "t1")[0]!.bytes], [...bytesOf("0123456789")]); // in push order
  assert.deepEqual([...dataOf(device.sent, "t1")[1]!.bytes], [...bytesOf("ABCDEFGHIJ")]);
  await wait(30); // the window is full: nothing else leaves
  assert.equal(dataOf(device.sent, "t1").length, 2);
  assert.equal(unackedAfter(-1), 20); // the whole window, never more

  core.handle(device.channel, { hv: HV, kind: "attach.ack", terminal: "t1", seq: 1 }); // the device wrote it all
  await until(() => dataOf(device.sent, "t1").length === 3);
  assert.deepEqual([...dataOf(device.sent, "t1")[2]!.bytes], [...bytesOf("KLMNOPQRST")]); // the held-back chunk goes on
  assert.deepEqual(hc.credits, [{ device: "d1", terminal: "t1", bytes: 20 }]); // and the backend is credited
  assert.equal(unackedAfter(1), 10);

  core.handle(device.channel, { hv: HV, kind: "attach.ack", terminal: "t1", seq: 0 }); // an old ack is not a credit
  assert.equal(hc.credits.length, 1);

  stream.push(bytesOf("uvwxyz")); // a short tail: one small chunk
  await until(() => dataOf(device.sent, "t1").length === 4);
  assert.deepEqual([...dataOf(device.sent, "t1")[3]!.bytes], [...bytesOf("uvwxyz")]);
  assert.equal(unackedAfter(1), 16); // still under the window
});

test("attach.data names the grid its bytes were drawn for, and a chunk carries one grid", async () => {
  // Spec 2026-12-18-herdview-v2-observed-pane 01: a Herdr frame is drawn for one grid, and the device drops a chunk
  // that arrives after its terminal moved to another one (attach.ts, FrameGate) — so it must know the grid, and a
  // chunk that merged two grids could be neither dropped nor parsed.
  const hc = new FakeBackend("hc");
  const core = coreOf([hc], { windowBytes: 100, chunkBytes: 10 });
  const device = new FakeDevice("d1", "act");
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24, history: 2000 });
  await until(() => hc.attachOpens.length === 1);
  const stream = hc.streamOf("d1", "t1")!;
  stream.push(bytesOf("AAAA"), { cols: 80, rows: 24 });
  stream.push(bytesOf("BBBBBBBB"), { cols: 80, rows: 24 }); // the same grid: coalesces with the bytes before it, up to the chunk
  stream.push(bytesOf("CC"), { cols: 100, rows: 30 }); // another grid: its own chunk, never merged with the grid before
  stream.push(bytesOf("DD")); // drawn for no grid (a plain PTY's output): untagged
  await until(() => dataOf(device.sent, "t1").length === 4);
  await wait(20); // nothing more leaves
  const sent = device.ofKind("attach.data");
  assert.deepEqual(sent.map((p) => (p.kind === "attach.data" ? { grid: p.grid, text: new TextDecoder().decode(decodeBase64(p.chunk)) } : null)), [
    { grid: [80, 24], text: "AAAABBBBBB" },
    { grid: [80, 24], text: "BB" },
    { grid: [100, 30], text: "CC" },
    { grid: undefined, text: "DD" },
  ]);
  assert.deepEqual(dataOf(device.sent, "t1").map((chunk) => chunk.seq), [0, 1, 2, 3], "numbered as before");
  assert.equal("grid" in sent[3]!, false, "an untagged chunk carries no grid at all");
  assert.equal(dataOf(device.sent, "t1").reduce((sum, chunk) => sum + chunk.bytes.length, 0), 16, "every byte left");
});

test("an echo after a quiet spell leaves at once, even while an earlier chunk awaits its coalesced ack", async (t) => {
  // The client gathers acks for ACK_COALESCE_MS (100 ms, session.ts), so a typed key's echo nearly always finds the
  // previous chunk unacknowledged. The tick batches a burst; it must not hold a keystroke that follows a pause.
  const hc = new FakeBackend("hc");
  const core = coreOf([hc], { tickMs: 200 });
  t.after(() => core.close());
  const device = new FakeDevice("d1", "act");
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  await until(() => hc.attachOpens.length === 1);
  const stream = hc.streamOf("d1", "t1")!;

  stream.push(bytesOf("a"));
  await until(() => dataOf(device.sent, "t1").length === 1); // idle: at once
  await wait(230); // a pause longer than the tick, the chunk still unacknowledged
  const pushed = Date.now();
  stream.push(bytesOf("b"));
  await until(() => dataOf(device.sent, "t1").length === 2);
  assert.ok(Date.now() - pushed < 100, `the echo after a pause waited ${Date.now() - pushed} ms`);

  stream.push(bytesOf("c")); // a burst right behind it still coalesces on the tick
  stream.push(bytesOf("d"));
  await wait(60);
  assert.equal(dataOf(device.sent, "t1").length, 2);
  await until(() => dataOf(device.sent, "t1").length === 3);
  assert.deepEqual([...dataOf(device.sent, "t1")[2]!.bytes], [...bytesOf("cd")]);
});

test("attach slices a chunk to the remaining credit, then coalesces and drains in order", async (t) => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc], { windowBytes: 20, chunkBytes: 10 });
  const device = new FakeDevice("d1", "act");
  const unackedAfter = (acked: number): number => dataOf(device.sent, "t1").filter((chunk) => chunk.seq > acked).reduce((sum, chunk) => sum + chunk.bytes.length, 0);

  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  await until(() => hc.attachOpens.length === 1);
  const stream = hc.streamOf("d1", "t1")!;

  stream.push(bytesOf("0123456789")); // a whole chunk
  await until(() => dataOf(device.sent, "t1").length === 1);
  stream.push(bytesOf("uvwxyz")); // a 6-byte tail: 16 unacknowledged, still under the window
  await until(() => dataOf(device.sent, "t1").length === 2);
  t.after(() => core.close());
  stream.push(bytesOf("abcdefghij")); // only the first 4 bytes fit
  await until(() => dataOf(device.sent, "t1").length === 3);
  assert.deepEqual(dataOf(device.sent, "t1")[2], { seq: 2, bytes: bytesOf("abcd") });
  assert.equal(unackedAfter(-1), 20);
  stream.push(bytesOf("klmnop"));
  await wait(25);
  assert.equal(dataOf(device.sent, "t1").length, 3);

  const ack = (seq: number): void => core.handle(device.channel, { hv: HV, kind: "attach.ack", terminal: "t1", seq });
  ack(99); // future acknowledgements cannot free the window
  ack(1.5);
  assert.deepEqual(hc.credits, []);
  ack(0); // free 10 bytes; take the sliced tail before the next part
  await until(() => dataOf(device.sent, "t1").length === 4);
  assert.deepEqual(dataOf(device.sent, "t1")[3], { seq: 3, bytes: bytesOf("efghijklmn") });
  assert.equal(unackedAfter(0), 20);
  ack(0);
  assert.deepEqual(hc.credits.map(({ bytes }) => bytes), [10]);

  ack(3);
  await until(() => dataOf(device.sent, "t1").length === 5);
  assert.deepEqual(dataOf(device.sent, "t1")[4], { seq: 4, bytes: bytesOf("op") });
  assert.equal(unackedAfter(3), 2);
  ack(4);
  assert.equal(unackedAfter(4), 0);
  assert.deepEqual(hc.credits.map(({ bytes }) => bytes), [10, 20, 2]);
  await wait(25);
  assert.equal(dataOf(device.sent, "t1").length, 5);
});

test("attach.data fits the Local Bridge and both Cloud envelopes at the byte boundary", async (t) => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  t.after(() => core.close());
  // Include JSON escapes and multibyte IDs; cover a short real-format Cloud id and a longer one.
  for (const deviceId of ["d_12345678", 'device界"\\'.repeat(12)]) {
    const device = new FakeDevice(deviceId, "act");
    const terminal = '界"\\'.repeat(120);
    const bytes = new Uint8Array(192 * 1024).fill(240);
    core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal, streamId: "f".repeat(32), cols: 80, rows: 24 });
    hc.streamOf(device.id, terminal)!.push(bytes);
    await until(() => dataOf(device.sent, terminal).length === 2);
    for (const payload of device.ofKind("attach.data")) {
      for (const [leg, text] of Object.entries({
        local: frame(payload),
        host: encode({ t: "frame", device: deviceId, payload }),
        browser: encode({ t: "frame", seq: Number.MAX_SAFE_INTEGER, payload }),
      })) {
        assert.ok(Buffer.byteLength(text) <= LIMITS.frameBytes, `${leg} envelope: ${Buffer.byteLength(text)} bytes`);
      }
    }
    assert.deepEqual(Buffer.concat(dataOf(device.sent, terminal).map(({ bytes }) => Buffer.from(bytes))), Buffer.from(bytes));
  }
});

test("closing a stream makes delayed data and acknowledgements inert", async (t) => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc], { windowBytes: 20, chunkBytes: 10 });
  const device = new FakeDevice("d1", "act");

  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  await until(() => hc.attachOpens.length === 1);
  const stream = hc.streamOf("d1", "t1")!;
  t.after(() => core.close());
  stream.push(bytesOf("hello"));
  await until(() => dataOf(device.sent, "t1").length === 1);
  stream.push(bytesOf("pending when closed"));
  core.handle(device.channel, { hv: HV, kind: "attach.close", terminal: "t1" });
  core.handle(device.channel, { hv: HV, kind: "attach.ack", terminal: "t1", seq: 0 });
  assert.deepEqual(hc.credits, []);
  await until(() => device.ofKind("attach.end").length === 1);
  assert.deepEqual(device.ofKind("attach.end"), [{ hv: HV, kind: "attach.end", terminal: "t1", reason: "closed_by_device" }]);
  await until(() => hc.attachCloses.length === 1); // the backend's attach is closed too
  stream.push(bytesOf("too late")); // the pump is gone: nothing of it leaves
  await wait(30);
  assert.equal(dataOf(device.sent, "t1").length, 1);
  assert.equal(device.ofKind("attach.end").length, 1);
});

test("an attach that cannot open ends with why, and a second open of a terminal closes the first", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "act");


  hc.openAttachError = new AdapterError("not_found", "no such terminal");
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "gone", cols: 80, rows: 24 });
  await until(() => device.ofKind("attach.end").length === 1);
  assert.deepEqual(device.ofKind("attach.end"), [{ hv: HV, kind: "attach.end", terminal: "gone", reason: "not_found: no such terminal" }]);

  hc.openAttachError = null;
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  await until(() => hc.attachOpens.filter((open) => open.params.terminal === "t1").length === 1);
  const first = hc.streamOf("d1", "t1")!;
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 }); // the same terminal again
  await until(() => hc.attachOpens.filter((open) => open.params.terminal === "t1").length === 2 && device.ofKind("attach.end").length === 2);
  assert.deepEqual(device.ofKind("attach.end")[1], { hv: HV, kind: "attach.end", terminal: "t1", reason: "reopened" });
  assert.deepEqual(hc.attachCloses, [{ device: "d1", terminal: "t1" }]); // the first attach was closed at the backend
  first.push(bytesOf("stale")); // and its pump is ended: nothing of it leaves
  await wait(30);
  assert.equal(dataOf(device.sent, "t1").length, 0);
});

test("reopen waits for the old owner; a late failure cannot cancel the replacement", async (t) => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  t.after(() => core.close());
  const device = new FakeDevice("d1", "act");
  const open = () => core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  const openBackend = hc.openAttach.bind(hc);
  let failFirst!: (reason: Error) => void;
  hc.openAttach = async (...args) => {
    await openBackend(...args);
    if (hc.attachOpens.length === 1) await new Promise<void>((_resolve, reject) => { failFirst = reject; });
  };
  open();
  const stale = hc.streamOf(device.id, "t1")!;
  await until(() => failFirst !== undefined);
  open();
  core.handle(device.channel, { hv: HV, kind: "attach.input", terminal: "t1", data: "eA==" });
  assert.deepEqual(hc.inputs, [], "replacement input must not reach the pending old backend handle");
  assert.deepEqual(device.ofKind("attach.end").map((p) => "reason" in p && p.reason), ["reopened"]);
  assert.equal(hc.attachOpens.length, 1);
  failFirst(new Error("old open failed"));
  await until(() => hc.attachOpens.length === 2);
  stale.end("late end");
  stale.push(bytesOf("stale"));
  hc.streamOf(device.id, "t1")!.push(bytesOf("replacement"));
  await until(() => dataOf(device.sent, "t1").length === 1);
  core.handle(device.channel, { hv: HV, kind: "attach.ack", terminal: "t1", seq: 0 });
  assert.deepEqual(hc.credits, [{ device: device.id, terminal: "t1", bytes: 11 }]);
  assert.deepEqual(dataOf(device.sent, "t1"), [{ seq: 0, bytes: bytesOf("replacement") }]);
  assert.equal(device.ofKind("attach.end").length, 1);
});

test("an opted-in attach signals ready only once the backend can accept input", async (t) => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  t.after(() => core.close());
  const device = new FakeDevice("ready", "act");
  const open = hc.openAttach.bind(hc);
  let finish!: () => void;
  hc.openAttach = async (...params) => { await open(...params); await new Promise<void>((r) => { finish = r; }); };
  const target = { hv: HV, terminal: "t1", streamId: "a".repeat(32) };
  core.handle(device.channel, { ...target, kind: "attach.open", backend: "hc", cols: 80, rows: 24, notifyReady: true });
  await until(() => finish !== undefined);
  core.handle(device.channel, { ...target, kind: "attach.input", data: "eA==" });
  assert.equal(hc.inputs.length, 0);
  assert.deepEqual(device.ofKind("attach.ready"), []);
  finish();
  await until(() => device.ofKind("attach.ready").length === 1);
  assert.deepEqual(device.ofKind("attach.ready"), [{ ...target, kind: "attach.ready" }]);
  core.handle(device.channel, { ...target, kind: "attach.input", data: "eA==" });
  assert.deepEqual(hc.inputs.map((p) => p.bytes), [bytesOf("x")]);
});

test("stale or untagged controls cannot mutate a replacement attach", async (t) => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  t.after(() => core.close());
  const device = new FakeDevice("d1", "act");
  const base = { hv: HV, terminal: "t1" };
  const open = (streamId: string) => core.handle(device.channel, { ...base, kind: "attach.open", backend: "hc", cols: 80, rows: 24, streamId });
  const previousId = "a".repeat(32), streamId = "b".repeat(32);
  open(previousId);
  const previous = hc.streamOf(device.id, "t1")!;
  previous.push(bytesOf("previous"));
  await until(() => device.ofKind("attach.data").length === 1);
  open(streamId);
  await until(() => hc.attachOpens.length === 2);
  previous.end("late failure");
  hc.streamOf(device.id, "t1")!.push(bytesOf("replacement"));
  await until(() => device.ofKind("attach.data").length === 2);
  for (const stale of [previousId, undefined]) {
    const target = { ...base, streamId: stale };
    core.handle(device.channel, { ...target, kind: "attach.ack", seq: 0 });
    core.handle(device.channel, { ...target, kind: "attach.resize", cols: 120, rows: 40 });
    core.handle(device.channel, { ...target, kind: "attach.focus", focused: true });
    core.handle(device.channel, { ...target, kind: "attach.input", data: "eA==" });
    core.handle(device.channel, { ...target, kind: "attach.close" });
  }
  assert.equal(hc.credits.length + hc.resizes.length + hc.focuses.length + hc.inputs.length, 0);
  assert.equal(hc.attachCloses.length, 1);
  assert.deepEqual(device.ofKind("attach.end"), [{ ...base, kind: "attach.end", streamId: previousId, reason: "reopened" }]);
  assert.deepEqual(device.ofKind("attach.data"), [
    { ...base, kind: "attach.data", streamId: previousId, seq: 0, chunk: "cHJldmlvdXM=" },
    { ...base, kind: "attach.data", streamId, seq: 0, chunk: "cmVwbGFjZW1lbnQ=" },
  ]);
  core.handle(device.channel, { ...base, streamId, kind: "attach.ack", seq: 0 });
  assert.deepEqual(hc.credits.map(({ bytes }) => bytes), [11]);
});

test("dropDevice while a terminal is closing cancels any queued reopen", async (t) => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  t.after(() => core.close());
  const device = new FakeDevice("d1", "act");
  const open = () => core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  open();
  let release!: () => void;
  hc.closeAttach = () => new Promise<void>((resolve) => { release = resolve; });
  core.handle(device.channel, { hv: HV, kind: "attach.close", terminal: "t1" });
  await until(() => release !== undefined);
  open();
  core.dropDevice(device.id);
  release();
  await wait(25);
  assert.equal(hc.attachOpens.length, 1);
});

test("an attach.open with no hc behind it fails as backend_unavailable", async () => {
  const tui = new FakeBackend("tui");
  const core = coreOf([tui]);
  const device = new FakeDevice("d1", "act");
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  await until(() => device.ofKind("attach.end").length === 1);
  assert.deepEqual(device.ofKind("attach.end"), [{ hv: HV, kind: "attach.end", terminal: "t1", reason: "backend_unavailable" }]);
});

// ---- devices going, the host going ----

test("dropDevice takes the device's attaches and subscriptions with it, and only its", async () => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const core = coreOf([hc, tui], { windowBytes: 20, chunkBytes: 10 });
  const d1 = new FakeDevice("d1", "act");
  const d2 = new FakeDevice("d2", "read");

  core.handle(d1.channel, { hv: HV, kind: "subscribe", backend: "tui", events: [] });
  core.handle(d2.channel, { hv: HV, kind: "subscribe", backend: "tui", events: [] });
  core.handle(d1.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24 });
  await until(() => hc.attachOpens.length === 1 && tui.subscribeCalls.length === 2);
  const stream = hc.streamOf("d1", "t1")!;

  core.dropDevice("d1");
  await until(() => d1.ofKind("attach.end").length === 1);
  assert.deepEqual(d1.ofKind("attach.end"), [{ hv: HV, kind: "attach.end", terminal: "t1", reason: "device_left" }]);
  assert.deepEqual(hc.dropDeviceCalls, ["d1"]); // every backend hears it
  assert.deepEqual(tui.dropDeviceCalls, ["d1"]);
  stream.push(bytesOf("gone with the device")); // the device's pump is ended
  await wait(30);
  assert.equal(dataOf(d1.sent, "t1").length, 0);

  tui.notify("d2", { type: "pane.created", pane: "w2:pEG", data: {} }); // another device is untouched
  await until(() => d2.ofKind("event").length === 1);
  assert.equal(d1.ofKind("event").length, 0);
});

test("close drops every device, then every backend, and closes each backend", async () => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const core = coreOf([hc, tui]);
  const device = new FakeDevice("d1", "read");
  core.handle(device.channel, { hv: HV, kind: "subscribe", backend: "tui", events: [] });
  await until(() => tui.subscribeCalls.length === 1);

  core.close();
  assert.deepEqual(tui.dropDeviceCalls, ["d1", "*"]); // the device first, then the host's own going
  assert.deepEqual(hc.dropDeviceCalls, ["d1", "*"]);
  assert.equal(hc.closeCount, 1); // each backend's own socket went with it
  assert.equal(tui.closeCount, 1);
  core.close(); // and again, for whoever asks twice
  assert.equal(hc.closeCount, 2);
  assert.equal(tui.closeCount, 2);
  assert.deepEqual(tui.dropDeviceCalls, ["d1", "*", "*"]);
});

// ---- bounds, and what a device may learn ----

test("a device past the per-device attach cap is refused with too_many_attaches", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "act");
  for (let i = 0; i < MAX_ATTACHES_PER_DEVICE; i++) {
    core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: `t${i}`, cols: 80, rows: 24 });
  }
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "extra", cols: 80, rows: 24 });
  await until(() => device.ofKind("attach.end").length === 1);
  assert.deepEqual(device.ofKind("attach.end"), [{ hv: HV, kind: "attach.end", terminal: "extra", reason: "too_many_attaches" }]);
  assert.ok(!hc.attachOpens.some((open) => open.params.terminal === "extra"), "the refused attach never reaches a backend");
});

test("a device past the in-flight rpc cap gets busy at once and the backend never sees it", async () => {
  const hc = new FakeBackend("hc");
  let started = 0;
  hc.rpc = () => { started += 1; return new Promise<never>(() => {}); }; // every call waits forever
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "act");
  for (let i = 0; i < MAX_RPC_IN_FLIGHT; i++) {
    core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: `p${i}`, method: "terminal.list" });
  }
  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "over", method: "terminal.list" });
  await until(() => device.sent.length === 1);
  assert.deepEqual(rpcResultOf(device.sent, "over"), { hv: HV, kind: "rpc.result", id: "over", ok: false, error: { code: "busy", message: "too many requests in flight; retry", backend: "hc" } });
  assert.equal(started, MAX_RPC_IN_FLIGHT);
});

test("a backend's raw error text stays in the log; the device gets backend_error and a generic message", async () => {
  const hc = new FakeBackend("hc");
  const logged: string[] = [];
  const core = new HerdviewCore({ backends: [hc], ...FAST_PACE, statusMs: 60, log: (line) => logged.push(line) });
  const device = new FakeDevice("d1", "act");
  hc.rpcError = new Error("connect ENOENT C:\Users\someone\herdr.sock");
  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "x1", method: "terminal.list" });
  await until(() => device.sent.length === 1);
  const result = rpcResultOf(device.sent, "x1");
  assert.ok(!result.ok && result.error.code === "backend_error");
  assert.ok(!JSON.stringify(device.sent).includes("C:\Users"), "no host path reaches the device");
  assert.ok(logged.some((line) => line.includes("C:\Users")), "the detail is kept in the local log");
});

test("an attach that fails with a raw error ends with backend_error, not the raw message", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "act");
  hc.openAttachError = new Error("spawn C:\Users\someone\secret-token-env failed");
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t9", cols: 80, rows: 24 });
  await until(() => device.ofKind("attach.end").length === 1);
  assert.deepEqual(device.ofKind("attach.end"), [{ hv: HV, kind: "attach.end", terminal: "t9", reason: "backend_error" }]);
});

test("a read device's terminal.list and terminal.get show each terminal's program, not its arguments", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const reader = new FakeDevice("r1", "read");
  const actor = new FakeDevice("a1", "act");
  const terminal = { address: "t1", argv: ["claude", "--token=abc123"], cwd: "C:\work", foreground: { argv: ["node", "--secret=x"], cwd: "C:\work", name: "node", pid: 1 } };
  hc.rpcResult = { terminals: [terminal], hidden_finished: 0, machines: [] };
  core.handle(reader.channel, { hv: HV, kind: "rpc", backend: "hc", id: "l1", method: "terminal.list" });
  await until(() => reader.sent.length === 1);
  const listed = rpcResultOf(reader.sent, "l1") as { result: { terminals: Array<{ argv: string[]; foreground: { argv: string[] } }> } };
  assert.deepEqual(listed.result.terminals[0]!.argv, ["claude"]);
  assert.deepEqual(listed.result.terminals[0]!.foreground.argv, ["node"]);
  assert.ok(!JSON.stringify(reader.sent).includes("abc123"), "the secret argument never reaches a read device");

  hc.rpcResult = terminal;
  core.handle(actor.channel, { hv: HV, kind: "rpc", backend: "hc", id: "g1", method: "terminal.get", params: { terminal: "t1" } });
  await until(() => actor.sent.length === 1);
  const got = rpcResultOf(actor.sent, "g1") as { result: { argv: string[] } };
  assert.deepEqual(got.result.argv, ["claude", "--token=abc123"], "an act device sees the full argv");
});

test("a read device's rpc that targets another machine with `on` is act_required and never reaches a backend", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");
  core.handle(device.channel, { hv: HV, kind: "rpc", backend: "hc", id: "o1", method: "terminal.list", params: { on: "remote-box" } });
  await until(() => device.sent.length === 1);
  assert.deepEqual(rpcResultOf(device.sent, "o1"), { hv: HV, kind: "rpc.result", id: "o1", ok: false, error: { code: "act_required", message: "terminal.list with a remote machine needs scope act", backend: "hc" } });
  assert.equal(hc.rpcCalls.length, 0);
});

test("attach history is clamped to MAX_HISTORY_LINES before the backend sees it", async () => {
  const hc = new FakeBackend("hc");
  const core = coreOf([hc]);
  const device = new FakeDevice("d1", "read");
  core.handle(device.channel, { hv: HV, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24, history: 50_000_000 });
  await until(() => hc.attachOpens.length === 1);
  assert.equal(hc.attachOpens[0]!.params.history, MAX_HISTORY_LINES);
});
