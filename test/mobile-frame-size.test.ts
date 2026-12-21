import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { openTerminal } from "../plugin/server/mobile-tui-stream.mjs";

// F2 of spec 2026-12-20-gate-data-plane — "terminal hiển thị không đẩy đủ", H2c. The native Herdr
// reader refused a frame line past 1 MiB: the stream closed on the phone mid-TUI, or the attach failed
// on its first frame, and nothing said why. Measured on Herdr 0.9.5 (2026-12-20): a full truecolour
// repaint is 92,709 bytes on the line at 80×24 and 1,442,220 at 300×100 — a cell painted in its own
// foreground and background is 48 bytes of ANSI, 64 of base64 — while the core allows 500×300.

const adapter = new URL("../plugin/server/mobile-tui-core.mjs", import.meta.url).pathname;
const MiB = 1024 * 1024;
const cell = "\x1b[38;2;123;45;67m\x1b[48;2;201;202;203mX"; // its own foreground, background, a glyph: 37 bytes
const paint = (cells: number) => Buffer.from(cell.repeat(cells), "latin1");
const frameLine = (cols: number, rows: number, bytes: Buffer) => Buffer.concat([
  Buffer.from(JSON.stringify({ type: "terminal.frame", encoding: "ansi", width: cols, height: rows, bytes: bytes.toString("base64") })),
  Buffer.from("\n"),
]);
const closedLine = Buffer.from(JSON.stringify({ type: "terminal.closed" }) + "\n");

/** A Herdr that writes the given lines on stdout, `chunkSize` at a time with a tick between them — a
 *  pipe's own pace, so the reader sees them one at a time — then ends it. */
function herdrSending(lines: Buffer[], chunkSize = 64 * 1024) {
  const stdout = new PassThrough();
  const stdin = new PassThrough();
  const child = { stdout, stdin, on() { return child; }, once() { return child; }, kill() {} };
  const spawnImpl = (() => {
    setImmediate(() => {
      void (async () => {
        for (const line of lines) {
          for (let offset = 0; offset < line.length; offset += chunkSize) {
            stdout.write(line.subarray(offset, Math.min(line.length, offset + chunkSize)));
            await new Promise<void>((resolve) => setImmediate(resolve));
          }
        }
        stdout.end();
      })();
    });
    return child;
  }) as unknown as typeof spawn;
  return spawnImpl;
}

/** What the reader hands to Buffer.concat while `body` runs, in bytes. */
async function copiedByTheReader(body: () => Promise<void>) {
  const real = Buffer.concat;
  let copied = 0;
  (Buffer as unknown as { concat: typeof Buffer.concat }).concat = (list, totalLength) => {
    copied += list.reduce((sum, part) => sum + part.length, 0);
    return real(list, totalLength);
  };
  try {
    await body();
  } finally {
    (Buffer as unknown as { concat: typeof Buffer.concat }).concat = real;
  }
  return copied;
}

test("a Herdr frame line past 1 MiB — a 300×100 truecolour repaint — is read whole, with the frame after it", { timeout: 8_000 }, async () => {
  const big = paint(29_190); // 1,080,030 bytes of ANSI, 1,440,040 of base64: the frame measured at 300×100
  assert.ok(big.length >= 1_080_000 && big.length < 1_081_000, String(big.length));
  const next = paint(5);
  const session = await openTerminal("herdr", "term_abc123", 300, 100, herdrSending([frameLine(300, 100, big), frameLine(80, 24, next), closedLine]));
  assert.equal(session.first.cols, 300);
  assert.equal(session.first.rows, 100);
  // Length, then `equals` — a deepEqual of two unequal megabyte buffers costs Node a diff it builds in memory
  // faster than their size (4 MiB took 8 GiB and an OOM kill on 2026-12-21).
  assert.equal(session.first.bytes.length, big.length);
  assert.ok(session.first.bytes.equals(big), "the frame's bytes are the paint's");
  const after: Buffer[] = [];
  for await (const frame of session.frames) after.push(frame.bytes); // terminal.closed ends it
  assert.deepEqual(after, [next]);
});

test("the reader joins a long line once: its chunks are not copied again at every arrival", { timeout: 8_000 }, async () => {
  const big = paint(29_190);
  const line = frameLine(300, 100, big); // 1.4 MB: 22 chunks of 64 KiB
  const copied = await copiedByTheReader(async () => {
    const session = await openTerminal("herdr", "term_abc123", 300, 100, herdrSending([line, closedLine]));
    assert.equal(session.first.bytes.length, big.length);
  });
  // No byte is copied twice. A concat per chunk — the old reader — copied the line's parts again at every
  // arrival: about 64 KiB × (1 + 2 + … + 22) ≈ 16 MiB for this one line, 80 MB of copying at 32 MiB.
  assert.ok(copied <= line.length, `${copied} bytes copied for a ${line.length}-byte line`);
});

test("a line with no newline past 32 MiB is still refused — then the child is broken, not the terminal big", { timeout: 8_000 }, async () => {
  const broken = herdrSending([Buffer.alloc(33 * MiB, 0x20)], MiB);
  await assert.rejects(openTerminal("herdr", "term_abc123", 500, 300, broken), /frame too large/);
});

/** The core with a Herdr that answers `pane list` with one live pane and `terminal session control` with
 *  the lines of the file in `FRAMES`. Returns the framed reader of the first test's shape. */
function core(frames: Buffer[]) {
  const dir = mkdtempSync(join(tmpdir(), "hg-mobile-frame-"));
  const herdr = join(dir, "herdr");
  writeFileSync(join(dir, "frames"), Buffer.concat(frames));
  writeFileSync(herdr, `#!/bin/sh
case "$1/$2" in
pane/list) printf '%s\\n' '{"result":{"panes":[{"pane_id":"w1:p1","terminal_id":"term_abc123","terminal_title":"one"}]}}';;
terminal/session) cat "$FRAMES";;
*) exit 9;;
esac
`, { mode: 0o700 });
  const child = spawn(process.execPath, [adapter, "--interactive", "connect"], { env: { ...process.env, HERDR_BIN_PATH: herdr, FRAMES: join(dir, "frames") } });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (part: string) => { stderr += part; });
  const exit = once(child, "close");
  const watchdog = setTimeout(() => child.kill(), 7_000);
  const stdout = child.stdout[Symbol.asyncIterator]();
  let buffer = Buffer.alloc(0);
  const fill = async () => {
    const part = await stdout.next();
    assert.equal(part.done, false, "the adapter closed unexpectedly");
    buffer = Buffer.concat([buffer, part.value]);
  };
  const header = Buffer.alloc(9);
  const send = (channel: number, kind: number, body = Buffer.alloc(0)) => {
    header.writeUInt32LE(channel, 0);
    header[4] = kind;
    header.writeUInt32LE(body.length, 5);
    child.stdin.write(Buffer.concat([header, body]));
  };
  const rpc = (id: number, method: string, params?: object) => send(0, 0, Buffer.from(JSON.stringify({ jsonrpc: "2.0", id, method, params })));
  // hello is the one request that is a line — it is what turns the framing on — and so is its reply:
  // it is consumed before the first framed frame is read.
  const hello = async () => {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "hello", params: { framed: true } }) + "\n");
    while (buffer.indexOf(10) < 0) await fill();
    assert.equal(JSON.parse(buffer.subarray(0, buffer.indexOf(10)).toString()).result.framed, true);
    buffer = buffer.subarray(buffer.indexOf(10) + 1);
  };
  const next = async () => {
    while (buffer.length < 9) await fill();
    const end = 9 + buffer.readUInt32LE(5);
    while (buffer.length < end) await fill();
    const result = { channel: buffer.readUInt32LE(0), kind: buffer[4], body: buffer.subarray(9, end) };
    buffer = buffer.subarray(end);
    return result;
  };
  const response = async (id: number) => {
    const f = await next();
    assert.equal(f.channel, 0);
    assert.equal(f.kind, 0);
    const message = JSON.parse(f.body.toString());
    assert.equal(message.id, id);
    return message;
  };
  const finish = async () => {
    clearTimeout(watchdog);
    child.stdin.end();
    await exit;
    rmSync(dir, { recursive: true, force: true });
    return stderr;
  };
  return { rpc, hello, next, response, send, finish };
}

test("through the core: a first frame of 1.4 MB on the line attaches, and arrives whole in its 32 KiB pieces", { timeout: 8_000 }, async () => {
  const big = paint(29_190);
  const c = core([frameLine(300, 100, big), closedLine]);
  try {
    c.hello();
    c.rpc(2, "terminal.list");
    const address = (await c.response(2)).result.terminals[0].address as string;
    c.rpc(3, "terminal.attach", { terminal: address, cols: 300, rows: 100 });
    const attached = await c.response(3);
    assert.ok(attached.result, JSON.stringify(attached.error)); // before: "Herdr terminal frame too large"
    assert.equal(attached.result.terminal.cols, 300);
    assert.equal(attached.result.terminal.rows, 100);
    const channel = attached.result.channel as number;
    const pieces: Buffer[] = [];
    const credit = Buffer.alloc(4);
    for (;;) {
      const f = await c.next();
      assert.equal(f.channel, channel);
      if (f.kind === 2) break; // the stream's close, after Herdr's terminal.closed
      assert.equal(f.kind, 0, `an unexpected frame of kind ${f.kind}`);
      assert.ok(f.body.length <= 32 * 1024, `a piece is at most 32 KiB, got ${f.body.length}`);
      pieces.push(f.body);
      credit.writeUInt32LE(f.body.length, 0);
      c.send(channel, 1, credit);
    }
    const stream = Buffer.concat(pieces);
    assert.equal(stream.length, big.length);
    assert.ok(stream.equals(big), "the pieces are the paint's, in order");
    const stderr = await c.finish();
    assert.equal(stderr, "");
  } catch (error) {
    await c.finish();
    throw error;
  }
});

test("through the core: a stream Herdr breaks off is closed on the phone's side and the reason is on stderr", { timeout: 8_000 }, async () => {
  const first = paint(7);
  const c = core([frameLine(80, 24, first), Buffer.from("{this is not a frame\n")]);
  try {
    c.hello();
    c.rpc(2, "terminal.list");
    const address = (await c.response(2)).result.terminals[0].address as string;
    c.rpc(3, "terminal.attach", { terminal: address, cols: 80, rows: 24 });
    const channel = (await c.response(3)).result.channel as number;
    const f = await c.next();
    assert.deepEqual({ channel: f.channel, kind: f.kind, body: f.body }, { channel, kind: 0, body: first });
    assert.deepEqual(await c.next(), { channel, kind: 2, body: Buffer.alloc(0) });
  } finally {
    const stderr = await c.finish();
    assert.match(stderr, /herdgate: mobile TUI stream closed early: /);
  }
});

/** The stream's frames as they come, behind a reader that never stops reading: resolves null when `quietMs`
 *  passes without a frame (a frame that lands after that is kept for the next call). */
function readerWithPatience(c: ReturnType<typeof core>, quietMs: number) {
  const queue: Awaited<ReturnType<typeof c.next>>[] = [];
  // One promise per wait for the next frame; the reader resolves the current one when a frame lands.
  let arrived = Promise.resolve();
  let wake: () => void = () => {};
  const arm = () => { arrived = new Promise<void>((resolve) => { wake = resolve; }); };
  arm();
  void (async () => {
    try {
      for (;;) {
        queue.push(await c.next());
        wake();
        arm();
      }
    } catch { /* the adapter closed: what came is in the queue */ }
  })();
  return async () => {
    if (!queue.length) await Promise.race([arrived, new Promise<void>((resolve) => setTimeout(resolve, quietMs))]);
    return queue.shift() ?? null;
  };
}

// gate-data-plane #10 — the credit window. A stream may have in flight what a real herdr-core holds
// unacknowledged: 256 KiB, eight 32 KiB pieces. Before, 64 KiB: two pieces, then a wait for the phone's
// credit — a round trip each, 4.5 s for this paint on a phone 180 ms away (08-f2-reevaluation.md §2).
test("through the core: a viewer that has not credited yet is offered 256 KiB — eight pieces — and the rest as it credits", { timeout: 10_000 }, async () => {
  const big = paint(39_030); // 1,444,110 bytes of ANSI: 45 pieces of 32 KiB
  const c = core([frameLine(300, 100, big), closedLine]);
  try {
    c.hello();
    c.rpc(2, "terminal.list");
    const address = (await c.response(2)).result.terminals[0].address as string;
    c.rpc(3, "terminal.attach", { terminal: address, cols: 300, rows: 100 });
    const channel = (await c.response(3)).result.channel as number;
    const nextFrame = readerWithPatience(c, 1_500);
    // Nothing credited yet: the adapter sends its window and then waits.
    const offered: Buffer[] = [];
    for (;;) {
      const f = await nextFrame();
      if (f === null) break;
      assert.equal(f.channel, channel);
      assert.equal(f.kind, 0, `an unexpected frame of kind ${f.kind}`);
      offered.push(f.body);
    }
    assert.equal(offered.length, 8, `${offered.length} pieces before any credit — the window is 32 KiB × this`);
    assert.ok(offered.every((p) => p.length === 32 * 1024), "each a full piece");
    // From here the phone credits what it took, and the rest of the paint follows, piece for piece.
    const credit = Buffer.alloc(4);
    const whole = [...offered];
    for (const piece of offered) {
      credit.writeUInt32LE(piece.length, 0);
      c.send(channel, 1, credit);
    }
    for (;;) {
      const f = await nextFrame();
      assert.ok(f, "the stream stalled: credit bought nothing");
      assert.equal(f.channel, channel);
      if (f.kind === 2) break; // the stream's close, after Herdr's terminal.closed
      assert.equal(f.kind, 0);
      assert.ok(f.body.length <= 32 * 1024);
      whole.push(f.body);
      credit.writeUInt32LE(f.body.length, 0);
      c.send(channel, 1, credit);
    }
    assert.equal(whole.length, 45);
    assert.equal(whole.reduce((n, p) => n + p.length, 0), big.length);
    assert.ok(Buffer.concat(whole).equals(big), "the 45 pieces are the paint's, in order");
    const stderr = await c.finish();
    assert.equal(stderr, "");
  } catch (error) {
    await c.finish();
    throw error;
  }
});
