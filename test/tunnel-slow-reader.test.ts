/**
 * gate-data-plane #01/#04 — a slow reader on the SSH leg.
 *
 * A phone stops reading right after the exec starts (it is rendering an image), then catches up.
 * Measured 2026-12-20 (`01-measurements.md` §3): the SSH window plus `ssh.flow` carry a 12 MiB stream
 * whole through a 2 s pause — on the gate's own TCP listener and through the TCP edge, the road the
 * mobile app takes. Ticket 04 adds the pauses that used to be kills.
 *
 * Switches: `VIA_EDGE=1` only the edge road, `VIA_EDGE=0` only the direct road (default both);
 * `BURST_BYTES` the stream's size; `PAUSE_MS` how long the reader stops.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "ssh2";
import { startTcpEdge } from "../src/cloud/ssh-tcp-edge.ts";
import type { CloudConfig } from "../src/cloud/gateway.ts";
import { dialSsh, startTunnel, type Tunnel } from "./tunnel.helper.ts";
import { encode } from "../src/protocol/envelope.ts";

const TOTAL = Number(process.env.BURST_BYTES ?? 12 * 1024 * 1024);
const PAUSE_MS = Number(process.env.PAUSE_MS ?? 2000);
const ROAD = process.env.VIA_EDGE === "1" ? "edge" : process.env.VIA_EDGE === "0" ? "direct" : "both";

/** The offset-encoded burst, checked word by word as it arrives; `pause`/`resume` are the reader's. */
function readBurst(port: number, username: string, password: string, pause: { afterMs: number; forMs: number | null }) {
  return new Promise<{ bytes: number; ordered: boolean; error?: string; closed: boolean }>((resolve) => {
    let bytes = 0;
    let ordered = true;
    let expectedOff = 0;
    let closed = false;
    const done = (error?: string) => resolve({ bytes, ordered, error, closed });
    dialSsh(port, username, password).then(({ conn, sock }) => {
      conn.on("error", (e) => done(e.message));
      conn.on("end", () => { if (!closed) done("connection ended by peer"); });
      conn.exec("hc connect", (err, stream) => {
        if (err) return done(String(err));
        stream.on("data", (d: Buffer) => {
          bytes += d.length;
          for (let i = (4 - (expectedOff % 4)) % 4; i + 4 <= d.length; i += 4) {
            if (d.readUInt32BE(i) !== (expectedOff + i) >>> 0) ordered = false;
          }
          expectedOff += d.length;
        });
        stream.on("close", () => { closed = true; done(); });
        setTimeout(() => sock.pause(), pause.afterMs);
        if (pause.forMs !== null) setTimeout(() => sock.resume(), pause.afterMs + pause.forMs);
      });
    }, (e) => done(String(e)));
  });
}

async function run(road: "direct" | "edge", pause: { afterMs: number; forMs: number | null }, cloud?: Partial<CloudConfig>) {
  const t = await startTunnel({ cloud });
  const edge = road === "edge" ? await startTcpEdge({ gate: t.base, host: "127.0.0.1", port: 0 }) : null;
  const port = edge ? edge.port : t.sshPort;
  try {
    const result = await readBurst(port, t.dev.id, t.dev.secret, pause);
    assert.equal(result.error, undefined, `connection error: ${result.error}`);
    assert.equal(result.bytes, TOTAL, "every byte of the stream arrived");
    assert.ok(result.ordered, "bytes arrived in order without gaps");
    return result;
  } finally {
    await edge?.close();
    await t.close();
  }
}

const roads = (ROAD === "both" ? ["direct", "edge"] : [ROAD]) as ("direct" | "edge")[];
for (const road of roads) {
  test(`${road} road, slow reader: a ${TOTAL >> 20} MiB stream arrives whole through a ${PAUSE_MS} ms pause`, async () => {
    await run(road, { afterMs: 150, forMs: PAUSE_MS });
  });
}

/** The publisher is still connected: a fresh device hello lists the room's agent as online. */
async function agentOnline(t: Tunnel): Promise<boolean> {
  const WebSocket = (await import("ws")).default;
  const ws = new WebSocket(t.base.replace("http", "ws") + "/v1/device/ws");
  await new Promise<void>((res, rej) => { ws.once("open", () => res()); ws.once("error", rej); });
  try {
    return await new Promise<boolean>((res, rej) => {
      const timer = setTimeout(() => rej(new Error("no hello")), 5_000);
      ws.on("message", (d) => {
        const m = JSON.parse(String(d));
        if (m.t !== "hello") return;
        clearTimeout(timer);
        res(Array.isArray(m.agents) && m.agents.some((a: { online?: boolean }) => a.online === true));
      });
      ws.send(encode({ t: "hello", device: t.dev.id, deviceSecret: t.dev.secret, name: "probe" }));
    });
  } finally {
    ws.close();
  }
}

for (const road of roads) {
  test(`${road} road, a reader gone for 10 s: the stream waits and arrives whole after the pause`, async () => {
    await run(road, { afterMs: 150, forMs: 10_000 });
  });

  test(`${road} road, a reader that never comes back: the channel is closed "stalled" within the deadline, the publisher stays up`, async () => {
    const lines: string[] = [];
    const stallMs = 3_000;
    const t = await startTunnel({ cloud: { stallMs }, log: (l) => lines.push(l) });
    const edge = road === "edge" ? await startTcpEdge({ gate: t.base, host: "127.0.0.1", port: 0, stallMs, log: (l) => lines.push(l) }) : null;
    const port = edge ? edge.port : t.sshPort;
    try {
      // The reader stops at 150 ms and only looks again well after the deadline: what the gate did
      // it did on its own (the log says so), and what the reader then finds is a closed stream, not a
      // silent half of the burst.
      const result = await readBurst(port, t.dev.id, t.dev.secret, { afterMs: 150, forMs: stallMs + 4_000 });
      assert.ok(lines.some((l) => /stalled|no progress/.test(l)), `the reason is on the log: ${lines.filter((l) => /stall|progress/.test(l)).join(" | ")}`);
      assert.ok(result.bytes < TOTAL, `the stream was cut, not delivered (${result.bytes} of ${TOTAL} bytes)`);
      assert.ok(!result.error || /ended by peer|ECONNRESET/.test(result.error), `no odd error: ${result.error}`);
      assert.ok(await agentOnline(t), "the publisher's socket is still up — only the one channel was closed");
    } finally {
      await edge?.close();
      await t.close();
    }
  });
}
