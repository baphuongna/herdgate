// A slow link in front of a local server: every HTTP request waits `--latency` ms before it is forwarded, and
// the response body is paced to `--kbps` kilobytes per second (0 = unpaced). WebSocket upgrades are piped
// through after the same delay. For measuring what a navigation costs on a slow link (ticket 12, prefetch).
//   node scripts/slow-proxy.mjs --target http://127.0.0.1:7475 [--port 0] [--latency 150] [--kbps 200] [--block /sw.js]
// Prints `slow-proxy listening on http://127.0.0.1:<port>` once it accepts connections.
import { createServer, request } from "node:http";
import { connect } from "node:net";

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const target = new URL(arg("--target", "http://127.0.0.1:7475"));
const latency = Number(arg("--latency", 150));
const kbps = Number(arg("--kbps", 0));
const port = Number(arg("--port", 0));
// --block /sw.js: answer these paths 404 at once, e.g. to measure a visit without the service worker.
const blocked = new Set(arg("--block", "").split(",").filter(Boolean));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pace(from, to) {
  if (!kbps) { from.pipe(to); return; }
  const bytesPerTick = Math.max(1, Math.round((kbps * 1024) / 20)); // 50 ms ticks
  from.pause();
  let buffered = [];
  let ended = false;
  from.on("data", (chunk) => buffered.push(chunk));
  from.on("end", () => { ended = true; });
  from.resume();
  while (!ended || buffered.length) {
    let budget = bytesPerTick;
    while (budget > 0 && buffered.length) {
      const chunk = buffered[0];
      if (chunk.length <= budget) { to.write(chunk); budget -= chunk.length; buffered.shift(); }
      else { to.write(chunk.subarray(0, budget)); buffered[0] = chunk.subarray(budget); budget = 0; }
    }
    await sleep(50);
  }
  to.end();
}

const server = createServer(async (req, res) => {
  await sleep(latency);
  if (blocked.has((req.url ?? "/").split("?", 1)[0])) { res.writeHead(404); res.end(); return; }
  const upstream = request({ host: target.hostname, port: target.port, method: req.method, path: req.url, headers: req.headers }, (up) => {
    res.writeHead(up.statusCode ?? 502, up.headers);
    void pace(up, res);
  });
  upstream.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(upstream);
});
server.on("upgrade", async (req, socket, head) => {
  await sleep(latency);
  const up = connect(Number(target.port), target.hostname, () => {
    const lines = [`${req.method} ${req.url} HTTP/1.1`, ...Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`), "", ""];
    up.write(lines.join("\r\n"));
    if (head.length) up.write(head);
    up.pipe(socket);
    socket.pipe(up);
  });
  up.on("error", () => socket.destroy());
  socket.on("error", () => up.destroy());
});
server.listen(port, "127.0.0.1", () => {
  console.log(`slow-proxy listening on http://127.0.0.1:${server.address().port} -> ${target.origin} (latency ${latency} ms, ${kbps || "unpaced"} KB/s${blocked.size ? `, 404 for ${[...blocked].join(" ")}` : ""})`);
});
