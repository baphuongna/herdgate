#!/usr/bin/env node
/**
 * The gate's data path, measured: the per-frame work of each framing on a real `ws` pair over loopback.
 * `01-measurements.md` §1 of docs/specs/2026-12-20-gate-data-plane is this script's output on 2026-12-20.
 *
 *   node test/tools/gate-data-bench.mjs [json|bin|bridge|agent|all]
 *
 * - json:   text JSON + base64, the `bridge.data { sid, b64 }` shape (`gateway.ts` `bridge.data` case)
 * - bin:    binary frames, the `ssh-tcp-edge.ts` shape
 * - bridge: both framings of the bridge socket side by side — text `{t:"bridge.data",sid,b64}` against
 *           the binary `[1 byte sid length][sid][payload]` of ticket 05
 * - agent:  both framings of the agent leg (publisher ↔ gate, ticket 06) — text `{t:"frame",device,payload:{op:"ssh.data",b64}}`
 *           against the binary `[2 bytes LE header length][header JSON][bytes]`
 *
 * "Loop block" is the longest single `message` handler on the server: how long every other session on that
 * gate waited. Not a test — the numbers depend on the box; run it on the box you want to know about.
 */
import { WebSocketServer, WebSocket } from "ws";
import { randomBytes } from "node:crypto";
import { binaryFrameHeader, decodeAgentBinary, encodeAgentBinary } from "../../src/protocol/envelope.ts";

const MiB = 1024 * 1024;
const TOTAL = Number(process.env.BENCH_BYTES ?? 512 * MiB);
const mode = process.argv[2] ?? "all";
const SID = "bs_1";

/** The frame the client sends for one raw block, by shape. */
function frameOf(shape, raw) {
  if (shape === "bin") return { data: raw, binary: true, bytes: raw.length };
  if (shape === "bridge-bin") {
    const sid = Buffer.from(SID, "utf8");
    const head = Buffer.alloc(1 + sid.length);
    head[0] = sid.length;
    sid.copy(head, 1);
    return { data: Buffer.concat([head, raw]), binary: true, bytes: 1 + sid.length + raw.length };
  }
  if (shape === "agent-bin") {
    const data = encodeAgentBinary(binaryFrameHeader("d_1", { op: "ssh.data", ch: "c1" }), raw);
    return { data, binary: true, bytes: data.length };
  }
  if (shape === "agent-text") {
    const text = JSON.stringify({ v: 1, t: "frame", device: "d_1", payload: { op: "ssh.data", ch: "c1", b64: raw.toString("base64") } });
    return { data: text, binary: false, bytes: Buffer.byteLength(text) };
  }
  const b64 = raw.toString("base64");
  const text = JSON.stringify({ v: 1, t: "bridge.data", sid: SID, b64 });
  return { data: text, binary: false, bytes: Buffer.byteLength(text) };
}

/** The server's per-frame work for one received frame, by shape. */
function workOf(shape, data, isBinary) {
  if (shape === "bin") return isBinary ? data : Buffer.alloc(0);
  if (shape === "bridge-bin") return isBinary ? data.subarray(1 + data[0]) : Buffer.from(JSON.parse(data.toString("utf8")).b64, "base64");
  if (shape === "agent-bin") return isBinary ? decodeAgentBinary(data).bytes : Buffer.alloc(0);
  if (shape === "agent-text") return Buffer.from(JSON.parse(data.toString("utf8")).payload.b64, "base64");
  return Buffer.from(JSON.parse(data.toString("utf8")).b64, "base64");
}

async function run(shape, blockSize) {
  const frames = Math.ceil(TOTAL / blockSize);
  const block = randomBytes(blockSize);
  const f = frameOf(shape, block);
  let recv = 0;
  let bytes = 0;
  let maxBlockMs = 0;
  const wss = new WebSocketServer({ port: 0, maxPayload: 256 * 1024, perMessageDeflate: false });
  await new Promise((r) => wss.on("listening", r));
  wss.on("connection", (ws) => {
    ws.on("message", (data, isBinary) => {
      const a = process.hrtime.bigint();
      const out = workOf(shape, data, isBinary);
      const d = Number(process.hrtime.bigint() - a) / 1e6;
      if (d > maxBlockMs) maxBlockMs = d;
      bytes += out.length;
      recv++;
    });
  });
  const ws = new WebSocket(`ws://127.0.0.1:${wss.address().port}`);
  await new Promise((r) => ws.on("open", r));
  const start = process.hrtime.bigint();
  for (let i = 0; i < frames; i++) {
    while (ws.bufferedAmount > 1 * MiB) await new Promise((r) => setTimeout(r, 0));
    ws.send(f.data, { binary: f.binary });
  }
  while (recv < frames) await new Promise((r) => setTimeout(r, 1));
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  ws.close();
  wss.close();
  const gbps = (bytes * 8) / (ms / 1000) / 1e9;
  return { shape, blockSize, frameBytes: f.bytes, gbps, perFrameMs: ms / frames, maxBlockMs, overhead: (f.bytes - blockSize) / blockSize };
}

const SHAPES = {
  json: [["text JSON+b64", "json"]],
  bin: [["binary", "bin"]],
  "bridge-bin": [["bridge binary", "bridge-bin"]],
  "agent-text": [["agent text", "agent-text"]],
  "agent-bin": [["agent binary", "agent-bin"]],
};
const row = (r) =>
  `${r.shape.padEnd(15)} block=${String(r.blockSize / 1024).padStart(4)} KiB  frame=${String(Math.round(r.frameBytes / 1024)).padStart(4)} KiB  ` +
  `throughput=${r.gbps.toFixed(2).padStart(5)} Gbps  per-frame=${r.perFrameMs.toFixed(3).padStart(6)} ms  max loop block=${r.maxBlockMs.toFixed(2).padStart(5)} ms  ` +
  `wire overhead=${(r.overhead * 100).toFixed(0).padStart(3)}%`;

const runs = [];
if (mode === "all" || mode === "json") for (const [n, s] of SHAPES.json) for (const b of [180, 64, 16]) runs.push([n, s, b * 1024]);
if (mode === "all" || mode === "bin") for (const [n, s] of SHAPES.bin) for (const b of [64, 180]) runs.push([n, s, b * 1024]);
if (mode === "bridge") {
  for (const [n, s] of SHAPES.json) runs.push([n, s, 64 * 1024]);
  for (const [n, s] of SHAPES["bridge-bin"]) runs.push([n, s, 64 * 1024]);
}
if (mode === "agent") {
  for (const b of [64, 180]) {
    runs.push([...SHAPES["agent-text"][0], b * 1024]);
    runs.push([...SHAPES["agent-bin"][0], b * 1024]);
  }
}
console.log(`node ${process.version} · ${(TOTAL / MiB).toFixed(0)} MiB per run · loopback · ${runs.length} runs`);
for (const [name, shape, block] of runs) console.log(row({ ...await run(shape, block), shape: name }));
