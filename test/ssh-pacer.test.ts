/**
 * The bridge's pacer: what a host puts on its agent socket as bridged stream frames waits in one
 * queue and leaves inside the gate's stream budget — a burst up to `msgBurst`/`burstBytes`, then the
 * sustained rate — in order per channel, small frames of other channels ahead of a channel that is
 * carrying something big, and the children's output no longer read once too much is waiting.
 *
 * Caught live on 2026-12-01: the publisher sent each 64 KiB chunk at once, the gate counted every
 * frame as one message out of 120 burst / 60 per s, and one 10 MiB image closed the whole publisher.
 */

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { ChildProcess } from "node:child_process";
import test from "node:test";
import { sshDataBytes } from "../plugin/server/agent-binary.mjs";
import { createSshBridge, LEGACY_SSH_LIMITS } from "../plugin/server/ssh.mjs";

/** A frame the bridge sends: an `ssh.data` carries its bytes raw (`bytes`, gate-data-plane #06). */
type Payload = Record<string, unknown> & { op: string; ch?: string; b64?: string; bytes?: Buffer; code?: number };
type Budget = { msgPerS: number; msgBurst: number; bytesPerS: number; burstBytes: number };

/** A child whose stdout/stderr are plain streams the test writes to and inspects. */
function fakeProc() {
  return Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill() {} }) as unknown as ChildProcess & { stdout: PassThrough; stderr: PassThrough; stdin: PassThrough };
}

/** `letter × count` for a frame of one repeated byte. */
const shape = (buf: Buffer) => `${String.fromCharCode(buf[0])}×${buf.length}`;
/** One full frame (64 KiB) of a repeated letter: A, B, … */
const frame = (i: number) => Buffer.alloc(64 * 1024, 65 + i);

/**
 * Mock time moves in steps: one `tick(ms)` advances `Date.now()` by `ms` and fires the timers that
 * were due when it started, so a chain of short timers needs one tick per link. Each step here is
 * one flush interval; the assertions allow for the pacer's own timer falling inside a step.
 */
function pump(t: { mock: { timers: { tick(ms: number): unknown } } }, steps: number, stepMs = 20): void {
  for (let i = 0; i < steps; i++) t.mock.timers.tick(stepMs);
}

/** A bridge over stand-ins spawned in order; `text(ch)` is what left for one channel, `lanes` the channel of every data frame in send order. */
function bridgeOver(procs: ChildProcess[], limits: Budget, pauseChars?: number) {
  const sent: Payload[] = [];
  let next = 0;
  const bridge = createSshBridge({
    send: (_, p) => sent.push(p as Payload),
    scopeOf: () => "act",
    resolve: () => "hc",
    limits,
    ...(pauseChars === undefined ? {} : { queuePauseChars: pauseChars }),
    spawnImpl: () => {
      const proc = procs[next];
      next += 1;
      if (!proc) throw new Error("no stand-in left");
      return proc;
    },
  });
  const data = () => sent.filter((p) => p.op === "ssh.data");
  const text = (ch: string) => data().filter((p) => p.ch === ch).map((p) => shape(sshDataBytes(p) as Buffer));
  return { bridge, sent, data, text, lanes: () => data().map((p) => p.ch) };
}

test("pacer: a burst leaves at once up to the budget, the rest at the sustained rate, each channel in order and closed last", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const proc = fakeProc();
  const { bridge, sent, text } = bridgeOver([proc], { msgPerS: 100, msgBurst: 10, bytesPerS: 1e9, burstBytes: 1e9 });
  bridge.handle("phone", { op: "ssh.open", ch: "c", cmd: "hc connect" });
  const letters = Array.from({ length: 30 }, (_, i) => String.fromCharCode(65 + i));
  const expected = letters.map((letter) => `${letter}×65536`);
  for (let i = 0; i < 30; i++) proc.stdout.write(frame(i));
  assert.deepEqual(text("c"), expected.slice(0, 10), "the burst: exactly msgBurst frames at once");
  pump(t, 3); // 60 ms at 100/s: 3..6 more, by how the pacer's timer falls inside the steps
  const more = text("c").length - 10;
  assert.ok(more >= 3 && more <= 6, `about six more in 60 ms at 100/s (got ${more})`);
  pump(t, 400);
  assert.deepEqual(text("c"), expected, "the rest at the sustained rate, in order");
  proc.emit("close", 0, null);
  pump(t, 1);
  assert.deepEqual(sent.slice(-1).map((p) => [p.op, p.code]), [["ssh.closed", 0]], "ssh.closed follows the channel's last data");
});

test("pacer: bytes are a budget of their own — full frames leave at bytesPerS once burstBytes is spent, each frame whole", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const proc = fakeProc();
  // 300 KB of burst is three 64 KiB frames (≈87.5 KB of base64 each); the fourth needs ~25 ms of refill at 2 MB/s.
  const { bridge, text } = bridgeOver([proc], { msgPerS: 1e9, msgBurst: 1e9, bytesPerS: 2_000_000, burstBytes: 300_000 });
  bridge.handle("phone", { op: "ssh.open", ch: "c", cmd: "hc connect" });
  for (let i = 0; i < 8; i++) proc.stdout.write(frame(i));
  assert.deepEqual(text("c"), ["A×65536", "B×65536", "C×65536"], "full frames go as they come, up to burstBytes");
  pump(t, 1); // 20 ms: the fourth is still 5 ms short
  assert.equal(text("c").length, 3, "…and wait there");
  pump(t, 2); // 60 ms in: 120 KB refilled, enough for one more
  assert.equal(text("c").length, 4, "the fourth left once its bytes had refilled");
  pump(t, 300);
  assert.deepEqual(text("c"), Array.from({ length: 8 }, (_, i) => `${String.fromCharCode(65 + i)}×65536`), "the rest at bytesPerS, no frame cut, merged or reordered");
  bridge.closeAll();
});

test("pacer: another channel's keystroke goes ahead of a channel carrying something big; that channel's own order holds", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const big = fakeProc();
  const typing = fakeProc();
  // 100 ms per frame past a burst of four: nothing more of the bulk channel leaves within a flush interval.
  const { bridge, lanes, text } = bridgeOver([big, typing], { msgPerS: 10, msgBurst: 4, bytesPerS: 1e9, burstBytes: 1e9 });
  bridge.handle("laptop", { op: "ssh.open", ch: "big", cmd: "hc connect" });
  bridge.handle("phone", { op: "ssh.open", ch: "keys", cmd: "hc connect" });
  for (let i = 0; i < 8; i++) big.stdout.write(frame(i));
  assert.equal(text("big").length, 4, "the bulk channel spends the burst");
  typing.stdout.write("key");
  pump(t, 1); // the typing channel's flush
  typing.stdout.write("tail-of-typing");
  big.stdout.write("small-tail");
  pump(t, 1); // both flushes
  assert.deepEqual(text("keys"), [], "the typing channel waits for a frame budget like everyone");
  pump(t, 250);
  assert.deepEqual(lanes(), ["big", "big", "big", "big", "keys", "keys", "big", "big", "big", "big", "big"], "the keystrokes left ahead of the remaining bulk frames");
  assert.deepEqual(text("keys"), ["k×3", "t×14"]);
  assert.deepEqual(text("big"), [...Array.from({ length: 8 }, (_, i) => `${String.fromCharCode(65 + i)}×65536`), "s×10"], "a channel's own later frame waits behind its earlier ones, whatever their size");
  bridge.closeAll();
});

test("pacer: past queuePauseChars the host stops reading its children, and reads again once a quarter is left", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const proc = fakeProc();
  // A burst of two (the floor: a budget never goes below what one stream needs to move), then 100/s.
  const { bridge, text } = bridgeOver([proc], { msgPerS: 100, msgBurst: 2, bytesPerS: 1e9, burstBytes: 1e9 }, 200_000);
  bridge.handle("phone", { op: "ssh.open", ch: "c", cmd: "hc connect" });
  for (let i = 0; i < 8; i++) proc.stdout.write(frame(i));
  assert.deepEqual(text("c"), ["A×65536", "B×65536"], "the burst left");
  assert.equal(proc.stdout.isPaused(), true, "with ~520 KB waiting, the child's stdout is no longer read");
  // A resumed stream flows on a later turn of the event loop, as a real child's pipe does.
  pump(t, 20);
  await new Promise<void>((done) => setImmediate(done));
  pump(t, 100);
  await new Promise<void>((done) => setImmediate(done));
  pump(t, 100);
  assert.deepEqual(text("c"), Array.from({ length: 8 }, (_, i) => `${String.fromCharCode(65 + i)}×65536`), "everything left at the sustained rate, in order");
  assert.equal(proc.stdout.isPaused(), false, "and the child is read again");
  bridge.closeAll();
});

test("pacer: a channel the gate holds whose child exits — its final frames wait for the release, then leave; the channel retires", (t) => {
  // Seen as a 1-in-3 hang of the edge road with a 10 s pause (2026-12-20): the child exited while the
  // gate held the channel, the channel was deleted on exit, and the release that came found nothing —
  // the device got every byte and a stream that never closed.
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const proc = fakeProc();
  const { bridge, sent, text } = bridgeOver([proc], { msgPerS: 100, msgBurst: 10, bytesPerS: 1e9, burstBytes: 1e9 });
  bridge.handle("phone", { op: "ssh.open", ch: "c", cmd: "hc connect" });
  proc.stdout.write(frame(0));
  assert.deepEqual(text("c"), ["A×65536"]);
  proc.stdout.write(Buffer.alloc(1000, 66)); // read before the hold arrived: in the channel's buffer, waiting for its flush
  bridge.handle("phone", { op: "ssh.flow", ch: "c", paused: true });
  proc.emit("close", 0); // the child is done; its last frame and `ssh.closed` are queued under the hold
  pump(t, 2);
  assert.deepEqual(sent.map((p) => p.op), ["ssh.granted", "ssh.data"], "nothing leaves while the gate holds");
  bridge.handle("phone", { op: "ssh.flow", ch: "c", paused: false });
  assert.deepEqual(text("c"), ["A×65536", "B×1000"], "the held frame leaves on the release");
  assert.deepEqual(sent.map((p) => p.op), ["ssh.granted", "ssh.data", "ssh.data", "ssh.closed"], "and the close after it");
  assert.equal(sent.at(-1)?.code, 0);
  // A second release, or a device's ssh.close for the retired channel, is a no-op.
  bridge.handle("phone", { op: "ssh.flow", ch: "c", paused: false });
  bridge.handle("phone", { op: "ssh.close", ch: "c" });
  assert.equal(sent.length, 4, "the grant, two frames, the close — a second release and the retired channel's ssh.close add nothing");
  // The same with the device closing the channel under a hold: the frames are dropped, not stranded.
  const proc2 = fakeProc();
  const b2 = bridgeOver([proc2], { msgPerS: 100, msgBurst: 10, bytesPerS: 1e9, burstBytes: 1e9 });
  b2.bridge.handle("phone", { op: "ssh.open", ch: "c2", cmd: "hc connect" });
  b2.bridge.handle("phone", { op: "ssh.flow", ch: "c2", paused: true });
  proc2.stdout.write(Buffer.alloc(1000, 68));
  proc2.emit("close", 0); // queued under the hold, child gone
  b2.bridge.handle("phone", { op: "ssh.close", ch: "c2" });
  pump(t, 2);
  assert.equal(b2.sent.filter((p) => p.ch === "c2" && p.op === "ssh.data").length, 0, "nothing was sent while held");
  b2.bridge.handle("phone", { op: "ssh.flow", ch: "c2", paused: false });
  assert.deepEqual(b2.sent.filter((p) => p.ch === "c2").map((p) => p.op), ["ssh.granted"], "only the grant: the closed channel's frames were dropped, not sent later");
});

test("pacer: a dropped device's queued frames never leave; other devices' still do", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const a = fakeProc();
  const b = fakeProc();
  const { bridge, sent, lanes } = bridgeOver([a, b], { msgPerS: 10, msgBurst: 2, bytesPerS: 1e9, burstBytes: 1e9 });
  bridge.handle("devA", { op: "ssh.open", ch: "a", cmd: "hc connect" });
  bridge.handle("devB", { op: "ssh.open", ch: "b", cmd: "hc connect" });
  for (let i = 0; i < 2; i++) a.stdout.write(frame(i));
  for (let i = 0; i < 2; i++) b.stdout.write(frame(2 + i));
  a.stdout.write("a-tail");
  assert.deepEqual(lanes(), ["a", "a"], "A's two frames out: the burst");
  bridge.dropDevice("devB");
  pump(t, 250);
  assert.deepEqual(lanes(), ["a", "a", "a"], "only A's frames left, in order");
  assert.equal(sent.some((p) => p.ch === "b" && p.op !== "ssh.granted"), false, "nothing of the dropped device left afterwards");
  bridge.closeAll();
});

test("pacer: ssh.flow holds one channel — its child is not read, its queued frames wait, other channels pass — and releases it in order", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const img = fakeProc();
  const keys = fakeProc();
  const { bridge, text } = bridgeOver([img, keys], { msgPerS: 10, msgBurst: 2, bytesPerS: 1e9, burstBytes: 1e9 });
  bridge.handle("laptop", { op: "ssh.open", ch: "img", cmd: "hc connect" });
  bridge.handle("phone", { op: "ssh.open", ch: "keys", cmd: "hc connect" });
  for (let i = 0; i < 6; i++) img.stdout.write(frame(i));
  assert.equal(text("img").length, 2, "the burst");
  assert.equal(bridge.handle("laptop", { op: "ssh.flow", ch: "img", paused: true }), true, "the gate's pause is a bridged frame");
  assert.equal(img.stdout.isPaused(), true, "the host stops reading the held channel's child");
  assert.equal(keys.stdout.isPaused(), false, "and only that one");
  keys.stdout.write("k");
  pump(t, 250); // its flush, then a frame budget at 10/s
  assert.deepEqual(text("keys"), ["k×1"], "another channel's frame goes while img is held");
  pump(t, 1000);
  assert.equal(text("img").length, 2, "nothing more of the held channel leaves, however long the wait");
  bridge.handle("laptop", { op: "ssh.flow", ch: "img", paused: false });
  assert.equal(img.stdout.isPaused(), false, "released");
  pump(t, 1000);
  assert.deepEqual(text("img"), Array.from({ length: 6 }, (_, i) => `${String.fromCharCode(65 + i)}×65536`), "the held frames follow in order");
  assert.equal(bridge.handle("laptop", { op: "ssh.flow", ch: "gone", paused: true }), true, "a pause for a channel that already ended is acknowledged, not an error");
  bridge.closeAll();
});

test("pacer: a channel held by ssh.flow stays paused when the queue-pressure pause lifts", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const img = fakeProc();
  const keys = fakeProc();
  const { bridge } = bridgeOver([img, keys], { msgPerS: 10, msgBurst: 2, bytesPerS: 1e9, burstBytes: 1e9 }, 150_000);
  bridge.handle("laptop", { op: "ssh.open", ch: "img", cmd: "hc connect" });
  bridge.handle("phone", { op: "ssh.open", ch: "keys", cmd: "hc connect" });
  for (let i = 0; i < 6; i++) keys.stdout.write(frame(i)); // ~350 KB of base64 waiting: past the pause mark
  assert.equal(keys.stdout.isPaused(), true, "queue pressure stops every child");
  assert.equal(img.stdout.isPaused(), true);
  bridge.handle("laptop", { op: "ssh.flow", ch: "img", paused: true });
  pump(t, 1000); // the keys frames drain at 10/s, the queue empties, the pressure lifts
  assert.equal(keys.stdout.isPaused(), false, "the other channel is read again");
  assert.equal(img.stdout.isPaused(), true, "the held one is not");
  bridge.handle("laptop", { op: "ssh.flow", ch: "img", paused: false });
  assert.equal(img.stdout.isPaused(), false, "until the gate releases it");
  bridge.closeAll();
});

test("pacer: the default budget fits the old gate's per-message ceiling; a gate's published budget replaces it at nine tenths, garbage does not", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const proc = fakeProc();
  const { bridge, text } = bridgeOver([proc], LEGACY_SSH_LIMITS);
  assert.deepEqual(bridge.limits, { ...LEGACY_SSH_LIMITS }, "without a gate budget the host stays inside the old 120/60 message contract");
  assert.ok(LEGACY_SSH_LIMITS.msgBurst < 120 && LEGACY_SSH_LIMITS.msgPerS < 60, "with room left for view replies and pings");
  assert.equal(bridge.setLimits({ msgPerS: 100, msgBurst: 0, bytesPerS: 1000, burstBytes: 1000 }), false, "a zero field is not a budget");
  assert.equal(bridge.setLimits("fast"), false);
  assert.deepEqual(bridge.limits, { ...LEGACY_SSH_LIMITS }, "unchanged by garbage");
  bridge.handle("phone", { op: "ssh.open", ch: "c", cmd: "hc connect" });
  for (let i = 0; i < 100; i++) proc.stdout.write(frame(i % 60));
  assert.equal(text("c").length, LEGACY_SSH_LIMITS.msgBurst, "the old contract's burst, at once");
  assert.equal(bridge.setLimits({ msgPerS: 1000, msgBurst: 500, bytesPerS: 1e9, burstBytes: 1e9 }), true);
  assert.deepEqual(bridge.limits, { msgPerS: 900, msgBurst: 450, bytesPerS: 9e8, burstBytes: 9e8 }, "nine tenths of what the gate said");
  assert.equal(text("c").length, 100, "a lifted budget drains what was waiting at once");
  assert.equal(bridge.setLimits({ msgPerS: 1, msgBurst: 1, bytesPerS: 1, burstBytes: 1 }), true);
  assert.deepEqual(bridge.limits, { msgPerS: 1, msgBurst: 2, bytesPerS: 65536, burstBytes: 262144 }, "a published budget is floored at what one stream needs to move");
  bridge.closeAll();
});
