#!/usr/bin/env node
// How long does one paint take to reach a phone, by the TUI adapter's credit window? (No Herdr, no gate: the
// adapter's own pacing, which is the part herdgate owns.)
//
// The real adapter (plugin/server/mobile-tui-core.mjs, or a copy of it under --adapter) speaks framed Core to a
// viewer that behaves like Herdview's "auto" credit — every DATA frame is credited back for what it took — but
// with the credit arriving `--rtt` milliseconds after the frame did, as it would from a phone through the gate.
// A stand-in herdr answers the adapter's calls, and its `terminal session control` paints `--paint` bytes in one
// `terminal.frame`. The table is the time from the attach request to the last byte of that paint on the wire.
//
//   node test/tools/mobile-credit-bench.mjs [--adapter path] [--paint 92709,1442220,4194304,12800000]
//                                           [--rtt 0,40,100,200] [--runs 3] [--cols 120 --rows 45]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const adapter = flag("--adapter", new URL("../../plugin/server/mobile-tui-core.mjs", import.meta.url).pathname);
const paints = flag("--paint", "92709,1442220,4194304,12800000").split(",").map(Number);
const rtts = flag("--rtt", "0,40,100,200").split(",").map(Number);
const runs = Number(flag("--runs", "3"));
const cols = Number(flag("--cols", 120)), rows = Number(flag("--rows", 45));

const dir = mkdtempSync(join(tmpdir(), "hg-credit-"));
for (const s of ["config", "state", "data", "home"]) mkdirSync(join(dir, s), { recursive: true });
const paintFile = join(dir, "paint.json"); // the controller's whole first paint, made before the clock starts
const controller = join(dir, "controller.mjs");
writeFileSync(controller, `
import { readFileSync } from "node:fs";
process.stdout.write(readFileSync(process.argv[2]));
process.stdin.resume();
setInterval(() => {}, 1000);
`);
const herdr = join(dir, "herdr");
writeFileSync(herdr, `#!/bin/sh
case "$1 $2" in
"pane list") printf '%s\\n' '{"result":{"panes":[{"pane_id":"w1:p1","terminal_id":"term_bench1","tab_id":"w1:t1","workspace_id":"w1","terminal_title":"bench","cwd":"/tmp"}]}}';;
"pane get") printf '%s\\n' '{"result":{"pane":{}}}';;
"pane layout") printf '%s\\n' '{"result":{"layout":{"panes":[{"pane_id":"w1:p1","rect":{"x":0,"y":0,"width":${cols},"height":${rows}}}]}}}';;
"pane read") printf 'screen';;
"terminal session") exec "${process.execPath}" "${controller}" "${paintFile}";;
*) exit 9;;
esac
`, { mode: 0o700 });
const env = { PATH: process.env.PATH, HOME: join(dir, "home"), HERDR_BIN_PATH: herdr };

const frame = (channel, kind, body = Buffer.alloc(0)) => {
  const header = Buffer.alloc(9);
  header.writeUInt32LE(channel, 0);
  header[4] = kind;
  header.writeUInt32LE(body.length, 5);
  return Buffer.concat([header, body]);
};
const rpc = (id, method, params) => JSON.stringify({ jsonrpc: "2.0", id, method, params });

/** One attach: the viewer credits each DATA frame `rtt` ms after it arrived. Resolves with what reached it. */
async function measure(paintBytes, rtt) {
  // A truecolour-styled paint of the asked size: cells of 37 bytes (the styled cell of test/mobile-frame-size.test.ts).
  const cell = "\x1b[38;2;123;45;67m\x1b[48;2;201;202;203mX";
  const ansi = Buffer.from(cell.repeat(Math.ceil(paintBytes / 37)), "latin1").subarray(0, paintBytes);
  writeFileSync(paintFile, JSON.stringify({ type: "terminal.frame", encoding: "ansi", width: cols, height: rows, bytes: ansi.toString("base64") }) + "\n");
  const child = spawn(process.execPath, [adapter, "--interactive", "connect"], { env, stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  const stdout = child.stdout[Symbol.asyncIterator]();
  let buffer = Buffer.alloc(0);
  const fill = async () => {
    const part = await stdout.next();
    if (part.done) throw new Error(`adapter closed: ${stderr.slice(0, 200)}`);
    buffer = Buffer.concat([buffer, part.value]);
  };
  const nextFrame = async () => {
    while (buffer.length < 9) await fill();
    const end = 9 + buffer.readUInt32LE(5);
    while (buffer.length < end) await fill();
    const out = { channel: buffer.readUInt32LE(0), kind: buffer[4], body: buffer.subarray(9, end) };
    buffer = buffer.subarray(end);
    return out;
  };
  const call = async (id, method, params) => {
    child.stdin.write(frame(0, 0, Buffer.from(rpc(id, method, params))));
    for (;;) {
      const f = await nextFrame();
      if (f.channel === 0 && f.kind === 0) {
        const message = JSON.parse(f.body.toString());
        if (message.id === id) return message;
      }
    }
  };
  const watchdog = setTimeout(() => child.kill(), 120_000);
  try {
    child.stdin.write(rpc(1, "hello", { framed: true }) + "\n");
    while (buffer.indexOf(10) < 0) await fill();
    const nl = buffer.indexOf(10);
    if (JSON.parse(buffer.subarray(0, nl).toString()).result?.framed !== true) throw new Error("no framed hello");
    buffer = buffer.subarray(nl + 1);
    const list = await call(2, "terminal.list", {});
    const terminal = list.result.terminals[0].address;
    let t0 = 0, last = 0, frames = 0, bytes = 0, biggest = 0, closed = false;
    const creditTimers = new Set();
    let done = () => {};
    const finished = new Promise((resolve) => (done = resolve));
    const pump = (async () => {
      try {
        for (;;) {
          const f = await nextFrame();
          if (f.channel === 0) continue;
          if (f.kind === 2) { closed = true; done(); return; }
          if (f.kind !== 0) continue;
          frames++; bytes += f.body.length; biggest = Math.max(biggest, f.body.length); last = performance.now();
          if (rtt > 0) {
            const timer = setTimeout(() => { creditTimers.delete(timer); if (!closed) child.stdin.write(frame(f.channel, 1, Buffer.from((() => { const b = Buffer.alloc(4); b.writeUInt32LE(f.body.length); return b; })()))); }, rtt);
            creditTimers.add(timer);
          } else if (!closed) child.stdin.write(frame(f.channel, 1, Buffer.from((() => { const b = Buffer.alloc(4); b.writeUInt32LE(f.body.length); return b; })())));
          if (bytes >= paintBytes) { done(); return; }
        }
      } catch { done(); }
    })();
    t0 = performance.now();
    child.stdin.write(frame(0, 0, Buffer.from(rpc(3, "terminal.attach", { terminal, cols, rows, resize_notifications: true }))));
    const deadline = setTimeout(done, 60_000);
    await finished;
    clearTimeout(deadline);
    await pump.catch(() => {});
    for (const t of creditTimers) clearTimeout(t);
    return { ms: Math.round(last - t0), frames, bytes, biggest, closed };
  } finally {
    clearTimeout(watchdog);
    child.kill();
  }
}

const rowsOut = [];
try {
  process.stdout.write(`adapter ${adapter}\npaint bytes | rtt ms | to last byte: min / median of ${runs} (ms) | DATA frames | largest frame\n`);
  for (const paint of paints) {
    for (const rtt of rtts) {
      const samples = [];
      let frames = 0, biggest = 0;
      for (let i = 0; i < runs; i++) {
        const r = await measure(paint, rtt);
        samples.push(r.ms); frames = r.frames; biggest = r.biggest;
        await delay(50);
      }
      samples.sort((a, b) => a - b);
      const line = { paint, rtt, min: samples[0], median: samples[Math.floor(samples.length / 2)], frames, biggest };
      rowsOut.push(line);
      process.stdout.write(`${String(paint).padStart(10)} | ${String(rtt).padStart(6)} | ${String(line.min).padStart(6)} / ${String(line.median).padStart(6)} | ${String(frames).padStart(5)} | ${biggest}\n`);
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (args.includes("--json")) console.log(JSON.stringify(rowsOut));
