// node test/perf/rtt-relay.mjs --target 127.0.0.1:<port> [--listen 127.0.0.1:0] [--ms <hold>] [--kbps <rate>]
// node test/perf/rtt-relay.mjs --selftest [--ms <hold>] [--kbps <rate>]
//
// A userland TCP relay that adds delay: `127.0.0.1:<listen> → <target>`, **each direction** holds the
// chunks it receives for `--ms` milliseconds and then writes them out as one write (every chunk that
// arrived inside the window is merged; both sockets are `noDelay`). A round trip through the relay
// therefore costs ≈ 2 × `--ms`; that is the only "network" this harness can add without root (no
// `tc`/netem). Optional `--kbps` is a token bucket per direction (bytes/s with a 0.5 s burst).
//
// `--selftest`: 20 one-byte round trips through the relay (echo server behind it) must each take
// ≈ 2 × ms ± 10 ms; with `--kbps` a 4×-burst transfer is also timed. Exit 0 = pass, 1 = fail.
// The harness (terminal-perf.mjs `--relay-ms`) imports `startRelay` to put the G page in front of
// the loopback Gate: HTTP and the WebSocket upgrade (a plain byte stream after the handshake) both go
// through it. Nothing here knows about Herdview.
import { createServer, connect } from "node:net";
import { once } from "node:events";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

const HIGH_WATER = 1 << 20; // pause the source while more than this is queued (loopback can flood a slow bucket)
const BUCKET_BURST_S = 0.5;
export const SELFTEST_ROUNDS = 20;
export const SELFTEST_TOLERANCE_MS = 10;

/** Token bucket: `kbps` kilobits/s, capacity = BUCKET_BURST_S worth of bytes, first refill at creation. */
function tokenBucket(kbps) {
  const rate = (kbps * 1000) / 8; // bytes per second
  const capacity = Math.max(1, Math.round(rate * BUCKET_BURST_S));
  let tokens = capacity;
  let last = performance.now();
  const refill = () => {
    const now = performance.now();
    tokens = Math.min(capacity, tokens + ((now - last) / 1000) * rate);
    last = now;
  };
  return {
    rate, capacity,
    /** Up to `n` bytes out of the bucket right now (refills first). */
    take(n) { refill(); const t = Math.min(n, Math.floor(tokens)); tokens -= t; return t; },
    /** Milliseconds until `n` bytes are available. */
    msUntil(n) { refill(); return Math.max(0, ((n - tokens) / rate) * 1000); },
  };
}

/**
 * One direction: `src` → `dst`, holding chunks for `holdMs` and merging them into one write.
 * With a bucket, a merged batch is written only as fast as tokens allow (paced by timers).
 */
function makePipe(src, dst, name, holdMs, kbps, stats) {
  const st = { held: 0, batches: 0, bytes: 0, maxBatch: 0 };
  stats.directions[name] = st;
  const bucket = kbps != null ? tokenBucket(kbps) : null;
  let timer = null;
  let queue = [];
  let queued = 0;
  let ended = false; // src sent FIN: dst.end() once everything held has been written
  let blocked = false; // dst.write() said wait: src is paused until dst drains

  const write = (buf) => {
    st.bytes += buf.length;
    if (process.env.HV_PERF_RELAY_LOG) process.stderr.write(JSON.stringify({ relay: name, at: Date.now(), bytes: buf.length }) + "\n");
    if (dst.write(buf)) return true;
    blocked = true;
    src.pause();
    dst.once("drain", () => { blocked = false; src.resume(); drain(); });
    return false;
  };
  const drain = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    while (queue.length && !blocked) {
      const head = queue[0];
      const allow = bucket ? bucket.take(head.length) : head.length;
      if (allow <= 0) {
        const bite = Math.min(queued, Math.max(1, Math.round(bucket.rate * 0.02))); // ≥ 20 ms worth or what is left
        timer = setTimeout(drain, Math.max(1, Math.ceil(bucket.msUntil(bite))));
        return;
      }
      st.batches++;
      if (allow < head.length) { write(head.subarray(0, allow)); queue[0] = head.subarray(allow); queued -= allow; }
      else { write(head); queue.shift(); queued -= head.length; }
    }
    if (queued < HIGH_WATER / 2 && !blocked) src.resume();
    if (ended && !queue.length && timer == null && !blocked) dst.end();
  };
  src.on("data", (chunk) => {
    st.held++;
    queue.push(chunk);
    queued += chunk.length;
    if (timer == null) {
      st.maxBatch = Math.max(st.maxBatch, queue.length);
      timer = holdMs > 0 ? setTimeout(drain, holdMs) : setImmediate(drain); // the window opens at the first chunk
    }
    if (queued > HIGH_WATER) src.pause();
  });
  src.on("end", () => { ended = true; if (!queue.length && timer == null && !blocked) dst.end(); });
  src.on("error", () => { dst.destroy(); });
}

/**
 * Listen on `port` (0 = any) and forward every connection to `targetHost:targetPort`.
 * Returns `{ port, close, stats }`; `close()` stops the listener and destroys live connections.
 */
export async function startRelay({ targetHost = "127.0.0.1", targetPort, listenHost = "127.0.0.1", port = 0, holdMs = 0, kbps = null }) {
  if (!Number.isInteger(targetPort) || targetPort <= 0) throw new Error(`startRelay: bad targetPort ${targetPort}`);
  if (!(holdMs >= 0) || !Number.isFinite(holdMs)) throw new Error(`startRelay: bad holdMs ${holdMs}`);
  if (kbps != null && !(kbps > 0)) throw new Error(`startRelay: bad kbps ${kbps}`);
  const stats = { holdMs, kbps, connections: 0, closed: 0, errors: 0, directions: { c2s: null, s2c: null } };
  const live = new Set();
  const server = createServer((client) => {
    stats.connections++;
    const upstream = connect(targetPort, targetHost);
    live.add(client);
    live.add(upstream);
    client.setNoDelay(true);
    upstream.setNoDelay(true);
    upstream.on("connect", () => upstream.setNoDelay(true)); // once more on the connected handle
    makePipe(client, upstream, "c2s", holdMs, kbps, stats);
    makePipe(upstream, client, "s2c", holdMs, kbps, stats);
    client.on("error", () => { stats.errors++; upstream.destroy(); });
    upstream.on("error", () => { stats.errors++; client.destroy(); });
    const done = () => { live.delete(client); live.delete(upstream); stats.closed++; };
    client.on("close", done);
    upstream.on("close", () => { live.delete(upstream); client.destroy(); });
  });
  server.listen(port, listenHost);
  await once(server, "listening");
  const close = async () => {
    for (const socket of live) socket.destroy();
    live.clear();
    if (server.listening) await new Promise((resolve) => server.close(() => resolve()));
  };
  return { port: server.address().port, host: listenHost, holdMs, kbps, stats, close };
}

/** Nearest-rank percentile (`null` under the brief's minimum: p50 n ≥ 5, p95 n ≥ 20) — same rule as gate-rtt.mjs; this file stays free of harness imports. */
function percentile(values, q) {
  const v = [...values].sort((a, b) => a - b);
  if (v.length < (q >= 0.95 ? 20 : 5)) return null;
  return v[Math.ceil(q * v.length) - 1];
}

/** The echo server the relay is tested against. */
async function echoServer() {
  const server = createServer((socket) => {
    socket.setNoDelay(true);
    socket.on("error", () => {});
    socket.on("data", (chunk) => socket.write(chunk));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { port: server.address().port, close: () => new Promise((resolve) => server.close(() => resolve())) };
}

async function selftest({ holdMs, kbps }) {
  const echo = await echoServer();
  const relay = await startRelay({ targetPort: echo.port, holdMs, kbps });
  const out = { holdMs, kbps, roundTrips: [], pass: true, failures: [] };
  try {
    const sock = connect(relay.port, "127.0.0.1");
    sock.setNoDelay(true);
    await once(sock, "connect");
    sock.setNoDelay(true);
    for (let i = 0; i < SELFTEST_ROUNDS; i++) {
      const t0 = performance.now();
      sock.write("x");
      await once(sock, "data");
      out.roundTrips.push(Math.round((performance.now() - t0) * 100) / 100);
    }
    const expected = 2 * holdMs;
    out.expectedMs = expected;
    out.bad = out.roundTrips.filter((ms) => Math.abs(ms - expected) > SELFTEST_TOLERANCE_MS);
    if (out.bad.length) { out.pass = false; out.failures.push(`${out.bad.length}/${SELFTEST_ROUNDS} vòng lệch quá ±${SELFTEST_TOLERANCE_MS} ms so với 2×${holdMs} = ${expected} ms: ${out.bad.join(" ")}`); }
    out.p50 = percentile(out.roundTrips, 0.5);
    out.p95 = percentile(out.roundTrips, 0.95);
    out.max = Math.max(...out.roundTrips);
    if (kbps != null) {
      // 4 × the bucket capacity: the first capacity is free, the rest at the rate. The echo returns through
      // the s2c bucket, whose own burst refills while the first bytes travel, so it never lags behind.
      const capacity = Math.round(((kbps * 1000) / 8) * BUCKET_BURST_S);
      const bytes = capacity * 4;
      const t0 = performance.now();
      let drained = 0;
      sock.write(Buffer.alloc(bytes, 0x61));
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`rate check: only ${drained}/${bytes} bytes came back`)), 30000);
        const onData = (chunk) => { drained += chunk.length; if (drained >= bytes) { clearTimeout(timer); sock.off("data", onData); resolve(); } };
        sock.on("data", onData);
      });
      out.rateCheck = { bytes, capacity, ms: Math.round(performance.now() - t0), expectedMs: Math.round(((bytes - capacity) / ((kbps * 1000) / 8)) * 1000) };
      const ratio = out.rateCheck.ms / out.rateCheck.expectedMs;
      // A no-op bucket would finish in a few ms; a half-rate one would take twice as long.
      if (!(ratio >= 0.75 && ratio <= 1.4)) { out.pass = false; out.failures.push(`rate check: ${bytes} B mất ${out.rateCheck.ms} ms, mong ≈ ${out.rateCheck.expectedMs} ms (bucket ${capacity} B miễn phí, sau đó ${kbps} kbit/s)`); }
    }
    sock.destroy();
  } finally {
    await relay.close();
    await echo.close();
  }
  return out;
}

function parseArgs(argv) {
  const out = { target: null, listen: "127.0.0.1:0", holdMs: 0, kbps: null, selftest: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--target") out.target = argv[++i];
    else if (arg === "--listen") out.listen = argv[++i];
    else if (arg === "--ms") out.holdMs = Number(argv[++i]);
    else if (arg === "--kbps") out.kbps = Number(argv[++i]);
    else if (arg === "--selftest") out.selftest = true;
    else if (arg === "--help" || arg === "-h") out.help = true;
  }
  return out;
}

const splitHostPort = (text) => {
  const match = /^(?:([^:]*):)?(\d+)$/.exec(text ?? "");
  if (!match) throw new Error(`expected host:port, got ${JSON.stringify(text)}`);
  return { host: match[1] || "127.0.0.1", port: Number(match[2]) };
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || (!args.selftest && !args.target)) {
    console.log("usage: node test/perf/rtt-relay.mjs --target 127.0.0.1:<port> [--listen 127.0.0.1:0] [--ms <hold>] [--kbps <rate>]\n       node test/perf/rtt-relay.mjs --selftest [--ms <hold>] [--kbps <rate>]");
    process.exit(args.help ? 0 : 1);
  }
  if (args.selftest) {
    const result = await selftest({ holdMs: args.holdMs, kbps: args.kbps });
    console.log(JSON.stringify(result));
    console.log(result.pass ? `PASS: ${SELFTEST_ROUNDS} vòng qua relay (hold ${result.holdMs} ms) ≈ 2×${result.holdMs} ± ${SELFTEST_TOLERANCE_MS} ms${result.kbps != null ? ` · kbps ${result.kbps}: ${result.rateCheck.bytes} B trong ${result.rateCheck.ms} ms (mong ≈ ${result.rateCheck.expectedMs})` : ""}` : `FAIL: ${result.failures.join("; ")}`);
    process.exit(result.pass ? 0 : 1);
  }
  const target = splitHostPort(args.target);
  const listen = splitHostPort(args.listen);
  const relay = await startRelay({ targetHost: target.host, targetPort: target.port, listenHost: listen.host, port: listen.port, holdMs: args.holdMs, kbps: args.kbps });
  console.log(JSON.stringify({ listen: `${relay.host}:${relay.port}`, target: `${target.host}:${target.port}`, holdMs: relay.holdMs, kbps: relay.kbps }));
  const stop = async () => { console.error(JSON.stringify(relay.stats)); await relay.close(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error); process.exit(1); });
}
