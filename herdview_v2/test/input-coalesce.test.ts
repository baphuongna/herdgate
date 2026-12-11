import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { Session } from "../src/lib/client/session.ts";
import type { TransportHandlers, TransportStatus } from "../src/lib/client/transport.ts";
import { decodeBase64, LIMITS, type DevicePayload, type Hello, type Rpc } from "../src/lib/protocol/hv.ts";

// O8-3b: typed bytes on the live attach path are coalesced per task (microtask), keep absolute order against every other frame,
// stay within 64 KiB a frame, and are never dropped silently. Same fake link as session.test.ts, plus a switch that makes the
// transport refuse `attach.input` frames so the flush can be seen reporting instead of retrying.

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const INPUT_FRAME_BYTES = 64 * 1024;
const inventory = { panes: [{ pane_id: "p0", workspace_id: "w", tab_id: "t" }], workspaces: [{ workspace_id: "w" }], tabs: [{ tab_id: "t", workspace_id: "w" }] };
const decoder = new TextDecoder();
const inputFrames = (wire: DevicePayload[]) => wire.filter((p): p is Extract<DevicePayload, { kind: "attach.input" }> => p.kind === "attach.input");
const textOf = (frame: { data: string }) => decoder.decode(decodeBase64(frame.data));
const rawBytes = (frame: { data: string }) => decodeBase64(frame.data).length;

function fake() {
  let handlers: TransportHandlers;
  let status: TransportStatus = "idle";
  const wire: DevicePayload[] = [];
  const hello: Hello = { hv: 1, kind: "hello", scope: "act", limits: LIMITS, backends: [{ backend: "hc", online: true }, { backend: "tui", online: true }] };
  const state = { refuseInput: false };
  const reply = (req: Rpc, result: unknown) => handlers.onPayload({ hv: 1, kind: "rpc.result", id: req.id, ok: true, result });
  const setStatus = (next: TransportStatus) => {
    status = next;
    handlers.onStatus(next);
  };
  return {
    hello, wire, setStatus, reply, state,
    rpcs: (method?: string) => wire.filter((p): p is Rpc => p.kind === "rpc" && (method === undefined || p.method === method)),
    sendHello: () => handlers.onHello(hello),
    push: (payload: Parameters<TransportHandlers["onPayload"]>[0]) => handlers.onPayload(payload),
    opener: (_url: string, _token: string | null, incoming: TransportHandlers) => {
      handlers = incoming;
      setStatus("connecting");
      return {
        get status() { return status; },
        close() { setStatus("idle"); },
        send(payload: DevicePayload) {
          if (status !== "online" || (state.refuseInput && payload.kind === "attach.input")) return false;
          wire.push(payload);
          if (payload.kind === "rpc") {
            switch (payload.method) {
              case "session.snapshot": reply(payload, inventory); break;
              case "terminal.list": reply(payload, { terminals: [{ address: "hc1" }, { address: "hc2" }] }); break;
              default: reply(payload, {});
            }
          }
          return true;
        },
      };
    },
  };
}

async function connected(t: TestContext, scope: Hello["scope"] = "act", extraHello: Record<string, unknown> = {}) {
  const session = new Session();
  const link = fake();
  link.hello.scope = scope;
  Object.assign(link.hello, { attachStreamIds: true, ...extraHello });
  t.after(() => session.disconnect());
  session.connect("ws://mock", null, link.opener);
  link.setStatus("online");
  link.sendHello();
  await tick();
  assert.equal(session.state.syncStatus, "ready");
  return { session, link };
}

test("600 inputs in one task leave as one attach.input frame after one microtask, in call order", async (t) => {
  const { session, link } = await connected(t);
  const terminal = session.terminal("hc:hc1")!;
  const ends: string[] = [];
  const controller = session.attach(terminal, { onChunk: () => {}, onEnd: (reason) => ends.push(reason) });
  const chars = Array.from({ length: 600 }, (_, i) => String.fromCharCode(48 + (i % 10)));
  for (const char of chars) assert.equal(controller.input(char), true);
  assert.equal(inputFrames(link.wire).length, 0, "nothing leaves while the task is still running");
  await Promise.resolve(); // one microtask: the flush is not a timer
  const frames = inputFrames(link.wire);
  assert.equal(frames.length, 1);
  assert.equal(textOf(frames[0]!), chars.join(""));
  assert.equal(rawBytes(frames[0]!), 600);
  await tick();
  assert.equal(inputFrames(link.wire).length, 1, "a later turn sends nothing more");
  assert.deepEqual(ends, [], "the stream never ended");
});

test("input typed in two tasks leaves as two frames, in order; a per-key task is still one frame per key", async (t) => {
  const { session, link } = await connected(t);
  const terminal = session.terminal("hc:hc1")!;
  const ends: string[] = [];
  const controller = session.attach(terminal, { onChunk: () => {}, onEnd: (reason) => ends.push(reason) });
  controller.input("first");
  controller.input("-part");
  await turn(); // the next task
  controller.input("second");
  await Promise.resolve();
  const frames = inputFrames(link.wire).map(textOf);
  assert.deepEqual(frames, ["first-part", "second"]);
  assert.deepEqual(ends, []);
});

test("any other frame sends the typed bytes first: input, then resize, then a session RPC in the same task", async (t) => {
  const { session, link } = await connected(t);
  const terminal = session.terminal("hc:hc1")!;
  const ends: string[] = [];
  const controller = session.attach(terminal, { onChunk: () => {}, onEnd: (reason) => ends.push(reason) });
  link.wire.length = 0;
  controller.input("typed");
  controller.resize(100, 32);
  void session.rpc("tui", "session.snapshot");
  assert.deepEqual(link.wire.map((p) => p.kind), ["attach.input", "attach.resize", "rpc"]);
  assert.equal(textOf(inputFrames(link.wire)[0]!), "typed");
  assert.deepEqual(ends, []);
});

test("100 KiB typed in one task is split into frames of at most 64 KiB that reassemble to the original", async (t) => {
  const { session, link } = await connected(t);
  const terminal = session.terminal("hc:hc1")!;
  const ends: string[] = [];
  const controller = session.attach(terminal, { onChunk: () => {}, onEnd: (reason) => ends.push(reason) });
  const page = "x".repeat(4096);
  const pieces = [...Array.from({ length: 25 }, () => page), "tail".repeat(12)];
  const total = pieces.reduce((sum, piece) => sum + piece.length, 0);
  assert.equal(total, 100 * 1024 + 48);
  for (const piece of pieces) assert.equal(controller.input(piece), true);
  await Promise.resolve();
  const frames = inputFrames(link.wire);
  assert.equal(frames.length, 2);
  assert.deepEqual(frames.map(rawBytes), [65536, 36912]);
  assert.equal(frames.map(textOf).join(""), pieces.join(""));
  assert.equal(controller.input("y".repeat(INPUT_FRAME_BYTES + 1)), false, "one call above the frame limit is refused at once");
  await tick();
  assert.equal(inputFrames(link.wire).length, 2);
  assert.deepEqual(ends, []);
});

test("read scope, a stream not ready yet and a reconnecting link all refuse input at once and hold nothing back", async (t) => {
  const read = await connected(t, "read");
  const readOnly = read.session.attach(read.session.terminal("hc:hc1")!, { onChunk: () => {}, onEnd: () => {} });
  assert.equal(readOnly.input("no"), false);
  assert.equal(read.session.canAct, false);

  const { session, link } = await connected(t, "act", { attachReady: true });
  const handlers = { onChunk: () => {}, onEnd: () => {} };
  const controller = session.attach(session.terminal("hc:hc1")!, handlers);
  assert.equal(controller.input("early"), false, "attachReady hello: not ready until attach.ready");
  const open = link.wire.find((p) => p.kind === "attach.open")!;
  link.push({ hv: 1, kind: "attach.ready", terminal: open.terminal, streamId: open.streamId });
  assert.equal(controller.input("ready"), true);
  link.setStatus("reconnecting");
  assert.equal(controller.input("late"), false);
  await tick();
  assert.deepEqual(inputFrames(link.wire).map(textOf), [], "the ready stream's buffer was dropped with the reconnect, and the refused calls never buffered");
  assert.deepEqual(link.wire.filter((p) => p.kind.startsWith("attach.")).map((p) => p.kind), ["attach.open"]);
});

test("a stream that stops being live before the flush drops the buffer, reports the character count and sends nothing", async (t) => {
  const { session, link } = await connected(t);
  const dropped: number[] = [];
  const controller = session.attach(session.terminal("hc:hc1")!, { onChunk: () => {}, onEnd: () => {}, onInputDropped: (chars) => dropped.push(chars) });
  assert.equal(controller.input("chào 😀"), true);
  link.setStatus("reconnecting"); // same task, after the keystroke
  await Promise.resolve();
  assert.deepEqual(dropped, [6], "code points: 4 letters, a space, one emoji");
  assert.equal(inputFrames(link.wire).length, 0);
  assert.equal(link.wire.some((p) => p.kind === "attach.input"), false);

  // The transport itself refusing the frame is the same report, and the rest of the batch is not retried.
  link.setStatus("online");
  link.sendHello();
  await tick();
  link.state.refuseInput = true;
  const again = session.attach(session.terminal("hc:hc1")!, { onChunk: () => {}, onEnd: () => {}, onInputDropped: (chars) => dropped.push(chars) });
  assert.equal(again.input("abc"), true);
  assert.equal(again.input("de"), true);
  await Promise.resolve();
  assert.deepEqual(dropped, [6, 5]);
  assert.equal(link.wire.some((p) => p.kind === "attach.input"), false);

  // A controller replaced in the same task leaves its bytes unsent too: the flush never writes on behalf of a stream that is no longer current,
  // even while the link is open and accepting frames.
  link.state.refuseInput = false;
  link.wire.length = 0;
  const reopened: string[] = [];
  const replaced = session.attach(session.terminal("hc:hc1")!, { onChunk: () => {}, onEnd: (reason) => reopened.push(reason), onInputDropped: (chars) => dropped.push(chars) });
  assert.equal(replaced.input("old"), true);
  session.attach(session.terminal("hc:hc1")!, { onChunk: () => {}, onEnd: () => {} });
  await Promise.resolve();
  assert.deepEqual(reopened, ["reopened"]);
  assert.deepEqual(dropped, [6, 5, 3]);
  assert.equal(link.wire.some((p) => p.kind === "attach.input"), false);
});

test("closing the stream with bytes still held back sends nothing and raises nothing", async (t) => {
  const { session, link } = await connected(t);
  const dropped: number[] = [];
  const controller = session.attach(session.terminal("hc:hc1")!, { onChunk: () => {}, onEnd: () => {}, onInputDropped: (chars) => dropped.push(chars) });
  assert.equal(controller.input("unsent"), true);
  controller.close();
  await tick();
  assert.deepEqual(dropped, []);
  assert.deepEqual(link.wire.filter((p) => p.kind.startsWith("attach.")).map((p) => p.kind), ["attach.open", "attach.close"]);
});
