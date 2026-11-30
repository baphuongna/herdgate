// Compare RPC snapshot visibility, not browser paint. Writes go only to an owned tab in hv-e2e.
import assert from "node:assert/strict";
import { once } from "node:events";
import { lstat, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { NdjsonClient } from "../../adapter/ndjson.ts";
import { PaneReads, paneText } from "../../src/lib/client/workbench-reads.ts";

const modes = [
  { id: "poll200", pollMs: 200, hintGapMs: null },
  { id: "current200", pollMs: 200, hintGapMs: 0 },
  { id: "hint200", pollMs: 200, hintGapMs: 100 },
  { id: "hint700", pollMs: 700, hintGapMs: 100 },
];
const kinds = ["newlines", "in-place", "scrolling", "burst"];
// Abort timer waits on deadline/SIGTERM so finally closes the owned tab before an outer kill.
const interrupted = new AbortController();
const signal = AbortSignal.any([interrupted.signal, AbortSignal.timeout(215_000)]);
const pause = (delay) => sleep(delay, undefined, { signal });
const onTerm = () => interrupted.abort(new Error("probe interrupted"));
const ns = () => process.hrtime.bigint();
const ms = (a, b) => Number(a - b) / 1e6;
const roundMs = (n) => Math.round(n * 10) / 10;
const [fixture, output, ...extra] = process.argv.slice(2);
if (!fixture || !output || extra.length || !/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(fixture)) {
  throw new Error("Usage: node test/perf/tui-scroll-invalidation.mjs /tmp/hv-real.XXXXXX /tmp/results.json");
}
const herdrSocket = join(fixture, "config/herdr/sessions/hv-e2e/herdr.sock");
assert.equal(await realpath(herdrSocket), herdrSocket, "no symlink or socket fallback");
assert.ok((await lstat(herdrSocket)).isSocket());
assert.equal((await lstat(fixture)).uid, process.getuid());
const tui = new NdjsonClient(herdrSocket, 2000);
const snapshot = async () => { const r = await tui.request("session.snapshot", {}); return r.snapshot ?? r; };
const ids = (s) => Object.fromEntries(["workspaces", "tabs", "panes"].map((kind) => [kind,
  s[kind].map((row) => row[`${kind.slice(0, -1)}_id`] ?? row.id).sort(),
]));
const fixtureBefore = await snapshot();
const workspace = fixtureBefore.workspaces.find((w) => /fixture/i.test(w.label));
assert.ok(workspace?.workspace_id, "no labelled fixture workspace — refuse writes");

// The writer runs in the pane, and listens only via a private Unix socket created by this script.
// ACKs carry the instant immediately before writeSync to the PTY (same-host monotonic clock).
const writer = String.raw`
const { createConnection } = require("node:net");
const { writeSync } = require("node:fs");
const { createInterface } = require("node:readline");
const socket = createConnection(process.argv[2]);
createInterface({ input: socket }).on("line", (line) => {
  const text = JSON.parse(line);
  const before = process.hrtime.bigint();
  writeSync(1, text);
  socket.write(before + "\n");
});
socket.on("end", () => process.exit(0));
`;
const scratch = await mkdtemp("/tmp/hv-scroll.");
const driverPath = join(scratch, "writer.cjs");
const writerSocket = join(scratch, "writer.sock");
const server = createServer();
let tabId, paneId, driver, stopFeed, stopWatch, hintTimer;
const result = { fixture, startedAt: new Date().toISOString(), rows: null, modes, blocks: [], cleanup: false };
const paneReads = new PaneReads(async (params) => {
  const set = active;
  const start = ns();
  lastReadStart = start;
  set?.readStarts.push(start);
  try { return await tui.request("pane.read", params); }
  finally { set?.rpcMs.push(roundMs(ms(ns(), start))); }
});
let active, lastReadStart = 0n, feedError;
let outputBuffer = "", pendingWrite;

function driverWrite(text) {
  assert.ok(driver && !driver.destroyed && !pendingWrite);
  const sent = ns();
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => { pendingWrite = undefined; fail(new Error("writer ACK timeout")); }, 2000);
    pendingWrite = (line) => {
      clearTimeout(timer);
      const start = BigInt(line);
      if (start < sent || start > ns()) fail(new Error("writer clock is not comparable"));
      else ok(start);
    };
    driver.write(`${JSON.stringify(text)}\n`);
  });
}

function invalidateFromHint() {
  const gap = active?.mode.hintGapMs;
  if (gap == null || hintTimer) return;
  const wait = Math.ceil(gap - ms(ns(), lastReadStart));
  if (wait > 0) {
    hintTimer = setTimeout(() => { hintTimer = undefined; invalidateFromHint(); }, wait);
  } else paneReads.invalidate(paneId);
}

function checkFeed() { if (feedError) throw feedError; }
function onRead(value) {
  if (!active) return;
  const at = ns();
  const sample = active.sample;
  if (sample && sample.seen === undefined && paneText(value).includes(sample.token)) sample.seen = at;
}

function stopBlock() {
  clearTimeout(hintTimer);
  hintTimer = undefined;
  stopWatch?.();
  stopWatch = undefined;
  active = undefined;
}

async function runBlock(mode, rotation) {
  await driverWrite("\x1b[2J\x1b[H");
  await pause(200);
  const block = { mode: mode.id, rotation, samples: [], idle: null, sustained: null, reads: 0, errors: [] };
  active = { mode, events: [], readStarts: [], rpcMs: [], sample: undefined };
  const set = active;
  stopWatch = paneReads.watch(paneId, {
    source: "visible", format: "ansi", intervalMs: () => mode.pollMs, isVisible: () => true,
    onRead, onError: (err) => block.errors.push(err.message),
  });
  try {
    await pause(750);
    const idleStart = ns();
    await pause(2000);
    const idleEnd = ns();
    block.idle = { ms: roundMs(ms(idleEnd, idleStart)),
      reads: set.readStarts.filter((t) => t >= idleStart && t < idleEnd).length,
      events: set.events.filter((t) => t >= idleStart && t < idleEnd).length };
    for (const kind of kinds) {
      // Top-of-screen for non-scrolling writes; bottom of an already-filled screen otherwise.
      const scroll = kind === "scrolling" || kind === "burst";
      await driverWrite("\x1b[2J\x1b[H" + (scroll ? "warm\r\n".repeat(80) : ""));
      await pause(750);
      for (let i = 0; i < 3; ++i) {
        checkFeed();
        await pause(35 + ((i * 83 + rotation * 59 + kinds.indexOf(kind) * 97) % 173));
        const token = `HV_${rotation}_${mode.id}_${kind}_${i}`;
        const sample = { token, seen: undefined };
        const text = kind === "in-place" ? `\r\x1b[K${token}`
          : kind === "burst" ? "burst\r\n".repeat(350) + token + "\r\n" : token + "\r\n";
        set.sample = sample;
        const written = await driverWrite(text);
        while (!sample.seen && ms(ns(), written) < 2000) await pause(10);
        // Leave a quiet interval so a late hint is not assigned to the next sample.
        await pause(135);
        const end = ns();
        const events = set.events.filter((t) => t >= written && t <= end);
        const reads = set.readStarts.filter((t) => t >= written && t <= end);
        block.samples.push({ kind, token, snapshotMs: sample.seen ? roundMs(ms(sample.seen, written)) : null,
          firstEventMs: events.length ? roundMs(ms(events[0], written)) : null,
          firstReadStartMs: reads.length ? roundMs(ms(reads[0], written)) : null,
          eventCount: events.length, readCount: reads.length });
        set.sample = undefined;
      }
    }
    // A single 350-line write may yield just one scroll event. Test a sustained producer too.
    const sustainedStart = ns();
    for (let i = 0; i < 64; i++) {
      await driverWrite(`paced ${i}\r\n`);
      await pause(20);
    }
    const sustainedEnd = ns();
    const inside = (t) => t >= sustainedStart && t < sustainedEnd;
    const starts = set.readStarts.filter(inside);
    block.sustained = {
      ms: roundMs(ms(sustainedEnd, sustainedStart)),
      lines: 64,
      readCount: starts.length,
      events: set.events.filter(inside).length,
      minReadGapMs: starts.length > 1 ? roundMs(Math.min(...starts.slice(1).map((t, i) => ms(t, starts[i])))) : null,
    };
    block.reads = set.readStarts.length;
    block.rpcMs = set.rpcMs;
    assert.deepEqual(block.errors, []);
    return block;
  } finally { stopBlock(); }
}

function stats(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const quantile = (p) => sorted[Math.ceil(p * sorted.length) - 1] ?? null;
  return { n: sorted.length, p50: quantile(0.5), p95: quantile(0.95), max: sorted.at(-1) ?? null };
}

process.once("SIGTERM", onTerm);
try {
  await writeFile(driverPath, writer, { mode: 0o600 });
  await new Promise((ok, fail) => { server.once("error", fail); server.listen(writerSocket, ok); });
  const created = await tui.request("tab.create", { workspace_id: workspace.workspace_id, label: `HV scroll probe ${process.pid}`, cwd: fixture, focus: false });
  tabId = created.tab?.tab_id ?? created.tab?.id;
  paneId = created.root_pane?.pane_id ?? created.root_pane?.id;
  assert.ok(tabId && paneId, "expected tab/root_pane in result");
  assert.ok(!ids(fixtureBefore).tabs.includes(tabId) && !ids(fixtureBefore).panes.includes(paneId));
  const pane = await tui.request("pane.get", { pane_id: paneId });
  result.rows = (pane.pane ?? pane).scroll?.viewport_rows ?? null;
  assert.ok(Number.isInteger(result.rows) && result.rows > 8 && result.rows < 80, "workload expects a viewport between 9 and 79 rows");
  const connected = once(server, "connection", { signal: AbortSignal.timeout(4000) });
  // Silence the early rejection window if the Herdr send itself fails before we await the socket.
  void connected.catch(() => {});
  const quote = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
  await tui.request("pane.send_input", { pane_id: paneId, text: `exec ${[process.execPath, driverPath, writerSocket].map(quote).join(" ")}`, keys: ["Enter"] });
  [driver] = await connected;
  driver.setEncoding("utf8");
  driver.on("error", () => {});
  driver.on("data", (data) => {
    outputBuffer += data;
    const end = outputBuffer.indexOf("\n");
    if (end < 0) return;
    const done = pendingWrite;
    pendingWrite = undefined;
    const line = outputBuffer.slice(0, end);
    outputBuffer = outputBuffer.slice(end + 1);
    done?.(line);
  });
  await new Promise((ok, fail) => {
    stopFeed = tui.subscribe([{ type: "pane.scroll_changed", pane_id: paneId }], (event) => {
      if (event.event !== "pane.scroll_changed" || event.data?.pane_id !== paneId || !active) return;
      active.events.push(ns());
      invalidateFromHint();
    }, (error) => { feedError = error; fail(error); }, ok, 2000);
  });
  paneReads.setReady(true);
  // Balance both position and the immediately preceding mode across rotations.
  const order = [0, 1, 3, 2];
  for (let rotation = 0; rotation < modes.length; ++rotation) {
    for (const i of order) {
      const block = await runBlock(modes[(rotation + i) % modes.length], rotation);
      result.blocks.push(block);
      console.log(`${block.mode} rotation ${rotation + 1}: ${block.samples.filter((s) => s.snapshotMs !== null).length}/${block.samples.length} snapshots, ${block.idle.reads} reads/2 s idle`);
    }
  }
  // Explicitly drop the event source. An in-place update must still appear without a subscription.
  stopFeed();
  stopFeed = undefined;
  const fallback = { token: "HV_subscription_stopped", seen: undefined };
  active = { mode: modes.at(-1), events: [], readStarts: [], rpcMs: [], sample: undefined };
  const initialRead = Promise.withResolvers();
  stopWatch = paneReads.watch(paneId, { source: "visible", format: "ansi", intervalMs: () => 700,
    isVisible: () => true,
    onRead(value) { onRead(value); initialRead.resolve(); }, onError: initialRead.reject });
  await initialRead.promise;
  active.sample = fallback;
  const start = await driverWrite(`\r\x1b[K${fallback.token}`);
  while (!fallback.seen && ms(ns(), start) < 2000) await pause(10);
  result.disconnectedFallbackMs = fallback.seen ? roundMs(ms(fallback.seen, start)) : null;
  assert.ok(result.disconnectedFallbackMs !== null && active.readStarts.some((time) => time > start),
    "a subsequent poll must see the output without a subscription");
  checkFeed();
} finally {
  stopBlock();
  paneReads.setReady(false);
  stopFeed?.();
  try {
    // Keep the writer alive until tab.close; otherwise exit could auto-close it first.
    if (tabId && !ids(fixtureBefore).tabs.includes(tabId)) await tui.request("tab.close", { tab_id: tabId });
    assert.deepEqual(ids(await snapshot()), ids(fixtureBefore), "fixture inventory changed");
    result.cleanup = true;
  } finally {
    process.removeListener("SIGTERM", onTerm);
    driver?.destroy();
    server.close();
    await rm(scratch, { recursive: true, force: true });
    result.summary = modes.map(({ id }) => {
      const blocks = result.blocks.filter((b) => b.mode === id);
      return { mode: id, idleReads: blocks.map((b) => b.idle.reads), totalReads: blocks.reduce((n, b) => n + b.reads, 0),
        sustainedReadsPerSec: stats(blocks.map((b) => roundMs(1000 * b.sustained.readCount / b.sustained.ms))),
        sustainedEventsPerSec: stats(blocks.map((b) => roundMs(1000 * b.sustained.events / b.sustained.ms))),
        rpcMs: stats(blocks.flatMap((b) => b.rpcMs)), kinds: Object.fromEntries(kinds.map((kind) => {
          const samples = blocks.flatMap((b) => b.samples).filter((s) => s.kind === kind);
          return [kind, { samples: samples.length, snapshotMs: stats(samples.map((s) => s.snapshotMs)),
            eventMs: stats(samples.map((s) => s.firstEventMs)) }];
        })) };
    });
    await writeFile(resolve(output), JSON.stringify(result, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  }
}
assert.ok(result.blocks.every((b) => b.samples.every((s) => s.snapshotMs !== null)), "missing sample — inspect JSON");
