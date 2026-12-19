/*
 * The `hv` application protocol: framing inside herdgate's envelope, payload validation, the
 * per-backend method allow-lists, and base64 for attach bytes. `envelope.ts` is imported by its
 * relative path — the re-export chain down into herdgate's own `src/protocol/` must resolve under
 * plain Node, the way the adapter runs it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import * as envelope from "../src/lib/protocol/envelope.ts";
import {
  LIMITS,
  classify,
  decodeBase64,
  encodeBase64,
  frame,
  isAdapterPayload,
  isBackend,
  isDevicePayload,
  unframe,
  type HvPayload,
} from "../src/lib/protocol/hv.ts";

const devicePayloads: HvPayload[] = [
  { hv: 1, kind: "hello.ask" },
  { hv: 1, kind: "rpc", backend: "hc", id: "r1", method: "terminal.list", params: { hidden: false } },
  { hv: 1, kind: "subscribe", backend: "tui", events: ["pane.created", "tab.focused"] },
  { hv: 1, kind: "unsubscribe", backend: "hc" },
  { hv: 1, kind: "attach.open", backend: "hc", terminal: "t1", cols: 80, rows: 24, history: 2000 },
  { hv: 1, kind: "attach.input", terminal: "t1", data: "aGk=" },
  { hv: 1, kind: "attach.resize", terminal: "t1", cols: 120, rows: 30 },
  { hv: 1, kind: "attach.scroll", terminal: "tui:w1:p1", streamId: "a".repeat(32), direction: "up", lines: 3, source: "wheel", column: 12, row: 4 },
  { hv: 1, kind: "attach.focus", terminal: "t1", focused: true },
  { hv: 1, kind: "attach.ack", terminal: "t1", seq: 3 },
  { hv: 1, kind: "attach.repaint", terminal: "t1" },
  { hv: 1, kind: "attach.close", terminal: "t1" },
];

const adapterPayloads: HvPayload[] = [
  { hv: 1, kind: "hello", scope: "read", backends: [{ backend: "hc", online: true, detail: "0.1.21" }], limits: LIMITS },
  { hv: 1, kind: "rpc.result", id: "r1", ok: true, result: { terminals: [] } },
  { hv: 1, kind: "rpc.result", id: "r2", ok: false, error: { code: "act_required", message: "terminal.send needs scope act", backend: "hc" } },
  { hv: 1, kind: "attach.data", terminal: "t1", seq: 0, chunk: "QUJD" },
  { hv: 1, kind: "attach.end", terminal: "t1", reason: "closed_by_device" },
  { hv: 1, kind: "event", backend: "tui", type: "pane.created", data: { pane_id: "w2:pEG" } },
  { hv: 1, kind: "error", message: "not a herdview payload", id: "r3" },
];

test("envelope.ts resolves under Node through its relative re-export", () => {
  assert.equal(envelope.PROTOCOL_VERSION, 1);
  assert.equal(envelope.MAX_FRAME_BYTES, 256 * 1024);
  assert.equal(envelope.RATE_MSG_PER_S, 60);
  assert.equal(envelope.RATE_BURST, 120);
  assert.deepEqual(LIMITS, { frameBytes: envelope.MAX_FRAME_BYTES, msgPerS: envelope.RATE_MSG_PER_S, burst: envelope.RATE_BURST });
  assert.equal(envelope.isScope("read"), true);
  assert.equal(envelope.isScope("act"), true);
  assert.equal(envelope.isScope("admin"), false);
  const text = envelope.encode({ t: "frame" });
  assert.equal(text, '{"v":1,"t":"frame"}');
  assert.equal(envelope.decode(text)?.["t"], "frame");
  assert.equal(envelope.decode("not json"), null);
  assert.equal(envelope.decode('{"v":2,"t":"frame"}'), null);
});

test("frame/unframe round-trips every payload kind", () => {
  for (const payload of [...devicePayloads, ...adapterPayloads]) {
    const text = frame(payload);
    const asEnvelope = JSON.parse(text) as Record<string, unknown>;
    assert.equal(asEnvelope["v"], 1); // inside herdgate's envelope
    assert.equal(asEnvelope["t"], "frame");
    assert.deepEqual(unframe(text), payload);
  }
});

test("unframe rejects anything that is not a `frame` envelope of this hv", () => {
  assert.equal(unframe(envelope.encode({ t: "hello" })), null); // a herdgate envelope, but not a frame
  assert.equal(unframe('{"v":2,"t":"frame","payload":{"hv":1,"kind":"error","message":"x"}}'), null); // another envelope version
  assert.equal(unframe('{"v":1,"t":"frame"}'), null); // no payload
  assert.equal(unframe('{"v":1,"t":"frame","payload":"a string"}'), null); // the payload is not an object
  assert.equal(unframe('{"v":1,"t":"frame","payload":{"hv":2,"kind":"rpc","backend":"hc","id":"x","method":"hello"}}'), null); // another hv
  assert.equal(unframe('{"v":1,"t":"frame","payload":{"hv":1,"kind":"nope"}}'), null); // no such kind
  assert.equal(unframe("not json"), null);
  assert.equal(unframe(""), null);
});

test("isDevicePayload accepts only well-formed device payloads", () => {
  for (const payload of devicePayloads) assert.equal(isDevicePayload(payload), true, JSON.stringify(payload));
  assert.equal(isDevicePayload({ hv: 1, kind: "rpc", backend: "hc", method: "hello" }), false); // no id
  assert.equal(isDevicePayload({ hv: 1, kind: "rpc", backend: "hc", id: 7, method: "hello" }), false); // id not a string
  assert.equal(isDevicePayload({ hv: 1, kind: "rpc", backend: "local", id: "r", method: "hello" }), false); // no such backend
  assert.equal(isDevicePayload({ hv: 1, kind: "subscribe", backend: 5 }), false);
  assert.equal(isDevicePayload({ hv: 1, kind: "attach.open", backend: "hc" }), false); // no terminal
  const scroll = { hv: 1, kind: "attach.scroll", terminal: "tui:w1:p1", direction: "up", lines: 3, source: "wheel" };
  for (const invalid of [{ lines: 0 }, { lines: 129 }, { lines: 1.5 }, { source: "key" }, { column: -1 }, { modifiers: 8 }]) {
    assert.equal(isDevicePayload({ ...scroll, ...invalid }), false);
  }
  assert.equal(isDevicePayload({ hv: 1, kind: "attach.ack", terminal: 9, seq: 0 }), false); // terminal not a string
  assert.equal(isDevicePayload({ hv: 1, kind: "attach.ack", terminal: "t1", seq: 0, streamId: "a".repeat(31) }), false);
  assert.equal(isDevicePayload({ hv: 1, kind: "hello", scope: "read" }), false); // an adapter payload is not a device one
  assert.equal(isDevicePayload({ hv: 2, kind: "rpc", backend: "hc", id: "r", method: "hello" }), false);
  assert.equal(isDevicePayload(null), false);
  assert.equal(isDevicePayload("rpc"), false);
  assert.equal(isDevicePayload(9), false);
});

test("isAdapterPayload accepts only the adapter's kinds", () => {
  for (const payload of adapterPayloads) assert.equal(isAdapterPayload(payload), true, JSON.stringify(payload));
  assert.equal(isAdapterPayload({ hv: 1, kind: "rpc", backend: "hc", id: "r", method: "hello" }), false); // a device payload
  assert.equal(isAdapterPayload({ hv: 1, kind: "wat" }), false);
  assert.equal(isAdapterPayload({ hv: 1, kind: "attach.end", terminal: "t1", streamId: null, reason: "closed" }), false);
  assert.equal(isAdapterPayload({ hv: 1 }), false); // no kind
  assert.equal(isAdapterPayload({ hv: 2, kind: "hello" }), false);
  assert.equal(isAdapterPayload("hello"), false);
  assert.equal(isAdapterPayload(null), false);
});

test("classify reads the allow-lists per backend", () => {
  assert.equal(classify("hc", "terminal.list"), "read");
  assert.equal(classify("hc", "hello"), "read");
  assert.equal(classify("hc", "doc.get"), "read");
  assert.equal(classify("hc", "terminal.send"), "write");
  assert.equal(classify("hc", "machine.exec"), "write");
  assert.equal(classify("tui", "session.snapshot"), "read");
  assert.equal(classify("tui", "pane.read"), "read");
  assert.equal(classify("tui", "agent.read"), "read");
  // F27: the agent manifests are a read on the TUI and unknown everywhere else.
  assert.equal(classify("tui", "server.agent_manifests"), "read");
  assert.equal(classify("hc", "server.agent_manifests"), "unknown");
  assert.equal(classify("tui", "pane.send_text"), "write");
  assert.equal(classify("tui", "agent.prompt"), "write");
  assert.equal(classify("hc", "session.snapshot"), "unknown"); // a tui method is not hc's
  assert.equal(classify("tui", "terminal.list"), "unknown"); // nor the other way around
  assert.equal(classify("hc", "doc.delete"), "unknown"); // no such method
  assert.equal(classify("tui", "pane.bogus"), "unknown");
  // S7b (operator decision 01/12): the composer's five herdr-core methods, each on the side that
  // matches what it does to the host — reads observe, writes change. `file.read` changes nothing but
  // reaches any path on the host, so it needs `act` with the writes (a `read` device pairs unapproved).
  assert.equal(classify("hc", "templates.list"), "read");
  assert.equal(classify("hc", "file.read"), "write");
  assert.equal(classify("hc", "terminal.put"), "write");
  assert.equal(classify("hc", "file.write"), "write");
  assert.equal(classify("hc", "file.edit"), "write");
  // None of them exists on the Herdr TUI socket API (herdr 0.9.5, protocol 22).
  for (const method of ["templates.list", "file.read", "terminal.put", "file.write", "file.edit"]) {
    assert.equal(classify("tui", method), "unknown", `${method} is not a tui method`);
  }
  // machine.exec stays a write and stays out of the operator (its own test proves the refusal).
  assert.equal(classify("hc", "machine.exec"), "write");
});

test("isBackend knows the two backends", () => {
  assert.equal(isBackend("hc"), true);
  assert.equal(isBackend("tui"), true);
  assert.equal(isBackend("ovis"), false);
  assert.equal(isBackend(null), false);
});

test("encodeBase64/decodeBase64 round-trip every byte, >127 included", () => {
  const bytes = new Uint8Array(256);
  for (let i = 0; i < 256; i++) bytes[i] = i;
  assert.equal(encodeBase64(bytes), Buffer.from(bytes).toString("base64"));
  const back = decodeBase64(encodeBase64(bytes));
  assert.equal(back.length, 256);
  for (let i = 0; i < 256; i++) assert.equal(back[i], i, `byte ${i}`);
  assert.deepEqual([...decodeBase64(encodeBase64(new Uint8Array([0, 127, 128, 255])))], [0, 127, 128, 255]);
});

test("decodeBase64 refuses what is not base64", () => {
  assert.throws(() => decodeBase64("this is not base64!!"));
  assert.throws(() => decodeBase64("###"));
});

// S6c: managing the hc core's machines is a write at the bridge (scope `act`); `machine.exec`
// stays a write too and is refused one layer up, at the operator endpoint.
test("classify makes the machine-management methods hc writes and nothing else", () => {
  for (const method of ["machine.add", "machine.connect", "machine.rename", "machine.rm"] as const) {
    assert.equal(classify("hc", method), "write", `${method} changes the core's fleet`);
    assert.equal(classify("tui", method), "unknown", `${method} does not exist on Herdr`);
  }
  assert.equal(classify("hc", "machine.exec"), "write");
  assert.equal(classify("hc", "machine.list"), "read");
});
