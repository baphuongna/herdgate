/**
 * gate-data-plane #11 — compression on the SSH leg is the device's call, and the gate answers it.
 *
 * Nothing else on a phone's path compresses: cloudflared compresses no stream of ours, and the framed Core
 * protocol is opaque to herdgate. The most compressible bytes on the wire are a truecolour ANSI repaint —
 * a styled cell repeated, 5–20× by zlib. SSH takes the first algorithm of the *client's* list that the server
 * also offers (RFC 4253 §6.2): `none` for every default OpenSSH and ssh2 client, `zlib@openssh.com` for
 * `ssh -C`. The gate's sshd is ssh2 with its default lists, which offer both. Whether Herdr Mobile asks is
 * not known; the line the gate writes when something is compressed is how the owner's phone answers it.
 */
import assert from "node:assert/strict";
import net from "node:net";
import test from "node:test";
import { Client, type ConnectConfig } from "ssh2";
import { startTunnel, type Tunnel } from "./tunnel.helper.ts";

/** A client's compression list, as a device would configure it (`none` first for every default client). */
type Compress = NonNullable<NonNullable<ConnectConfig["algorithms"]>["compress"]>;

const TOTAL = Number(process.env.BURST_BYTES ?? 4 * 1024 * 1024);
const cell = "\x1b[38;2;123;45;67m\x1b[48;2;201;202;203mX"; // 37 bytes: its own foreground, background, a glyph
const painted = Buffer.from(cell.repeat(Math.ceil(TOTAL / cell.length)), "latin1").subarray(0, TOTAL);

/** `hc connect` through the SSH leg with the stand-in herdr-core painting `TOTAL` bytes of ANSI: what arrived,
 *  what crossed the socket, what was negotiated. `compress` is the client's list, as a device would config it. */
function paintThrough(t: Tunnel, compress?: Compress): Promise<{ payload: Buffer; onWire: number; negotiated: string[]; ms: number }> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    const sock = net.connect(t.sshPort, "127.0.0.1");
    let onWire = 0;
    sock.on("data", (d: Buffer) => { onWire += d.length; });
    const negotiated: string[] = [];
    conn.on("error", reject);
    conn.on("handshake", (n) => negotiated.push(n.cs.compress, n.sc.compress));
    conn.on("ready", () => {
      const t0 = performance.now();
      conn.exec("hc connect", (err, stream) => {
        if (err) return reject(err);
        const parts: Buffer[] = [];
        stream.on("data", (d: Buffer) => parts.push(d));
        stream.on("close", () => {
          conn.end();
          resolve({ payload: Buffer.concat(parts), onWire, negotiated, ms: performance.now() - t0 });
        });
        stream.on("error", reject);
      });
    });
    sock.once("connect", () => conn.connect({ sock, username: t.dev.id, password: t.dev.secret, readyTimeout: 8_000, ...(compress ? { algorithms: { compress } } : {}) }));
  });
}

process.env.BURST_ANSI = "1"; // the stand-in paints instead of sending offset words (read by it at spawn)
process.env.BURST_BYTES = String(TOTAL);

test("a device that asks for zlib gets it: the repaint crosses the socket a fraction of its size, byte-exact, and the gate says so", { timeout: 30_000 }, async () => {
  const lines: string[] = [];
  const t = await startTunnel({ log: (line) => lines.push(line) });
  try {
    const zlib = await paintThrough(t, ["zlib@openssh.com"]);
    assert.deepEqual(zlib.negotiated, ["zlib@openssh.com", "zlib@openssh.com"]);
    // Length, then `equals`. Not deepEqual on the buffers: when two differ, Node builds their diff in
    // memory faster than their size — 4 MiB cost 8 GiB and an OOM kill on 2026-12-21.
    assert.equal(zlib.payload.length, TOTAL);
    assert.ok(zlib.payload.equals(painted), "the repaint arrived byte-exact");
    assert.ok(zlib.onWire < zlib.payload.length / 8, `${zlib.onWire} bytes on the socket for ${zlib.payload.length} on the channel`);
    assert.ok(lines.some((line) => /ssh: compression from 127\.0\.0\.1: device→gate zlib@openssh\.com, gate→device zlib@openssh\.com/.test(line)), lines.filter((l) => l.includes("compression")).join("\n") || "the gate said nothing");
  } finally {
    await t.close();
  }
});

test("a device with a default list still gets none — no surprise CPU on the gate, no line in its log", { timeout: 30_000 }, async () => {
  const lines: string[] = [];
  const t = await startTunnel({ log: (line) => lines.push(line) });
  try {
    const plain = await paintThrough(t);
    assert.deepEqual(plain.negotiated, ["none", "none"]);
    assert.equal(plain.payload.length, TOTAL);
    assert.ok(plain.payload.equals(painted), "the repaint arrived byte-exact");
    assert.ok(plain.onWire >= plain.payload.length, `${plain.onWire} on the socket for ${plain.payload.length} on the channel: uncompressed`);
    assert.ok(!lines.some((line) => line.includes("ssh: compression")), lines.filter((l) => l.includes("compression")).join("\n"));
  } finally {
    await t.close();
  }
});
