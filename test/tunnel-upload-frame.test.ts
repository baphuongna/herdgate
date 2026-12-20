/**
 * gate-data-plane #01/#03 — the photo that never crossed.
 *
 * The PWA used to send a photo as one `attachment.upload` frame; the gate caps a frame at 256 KiB
 * (`MAX_FRAME_BYTES`) while the host allows 4 MiB — so a 300 KiB photo (410 KB base64) closed the
 * device socket with 1009 and nothing was ever uploaded (`01-measurements.md` §2). Now the PWA sends
 * `attachment.begin / chunk / commit`, 64 KiB raw per block. This harness drives the real leg — device
 * socket → gate → agent socket → the host's adapter — for both shapes. The host's reassembly is
 * test/uploads.test.ts.
 */
import assert from "node:assert/strict";
import test from "node:test";
import WebSocket from "ws";
import { startTunnel, type Tunnel } from "./tunnel.helper.ts";
import { encode, MAX_FRAME_BYTES } from "../src/protocol/envelope.ts";
import { UPLOAD_BLOCK_BYTES } from "../plugin/server/uploads.mjs";

interface HostSide {
  ops: { op: string; size: number; id?: string; seq?: number; bytes?: number }[];
}

/** A tunnel whose host answers attachment ops like the plugin does and records every op's wire size. */
async function tunnelWithAttachments(): Promise<{ t: Tunnel; host: HostSide }> {
  const host: HostSide = { ops: [] };
  const t = await startTunnel({
    onFrame: (device, payload) => {
      const p = payload as { op?: string; id?: string; seq?: number; dataBase64?: string; size?: number };
      if (typeof p.op !== "string") return;
      host.ops.push({ op: p.op, size: JSON.stringify(payload).length, id: p.id, seq: p.seq, bytes: p.dataBase64 ? Buffer.from(p.dataBase64, "base64").length : undefined });
      if (p.op === "attachment.upload") t.agent.send(device, { op: "attachment.uploaded", id: "one-frame", path: "/tmp/one.jpg", hint: "open it" });
      if (p.op === "attachment.begin") t.agent.send(device, { op: "attachment.begun", id: p.id, blockSize: UPLOAD_BLOCK_BYTES });
      if (p.op === "attachment.commit") t.agent.send(device, { op: "attachment.uploaded", id: p.id, path: "/tmp/blocks.jpg", hint: "open it" });
    },
  });
  return { t, host };
}

/** A device socket for the tunnel's paired device, paired and said hello to. */
async function deviceSocket(t: Tunnel) {
  const ws = new WebSocket(t.base.replace("http", "ws") + "/v1/device/ws");
  await new Promise<void>((res, rej) => { ws.once("open", () => res()); ws.once("error", rej); });
  const inbox: Record<string, unknown>[] = [];
  const waiters: ((m: Record<string, unknown>) => void)[] = [];
  ws.on("message", (d) => { const m = JSON.parse(String(d)); const w = waiters.shift(); if (w) w(m); else inbox.push(m); });
  const next = (pred: (m: Record<string, unknown>) => boolean, label: string) => new Promise<Record<string, unknown>>((res, rej) => {
    const hit = inbox.find(pred);
    if (hit) return res(hit);
    const timer = setTimeout(() => rej(new Error(`no ${label} in time`)), 5_000);
    waiters.push((m) => { if (pred(m)) { clearTimeout(timer); res(m); } });
  });
  const send = (m: Record<string, unknown>) => ws.send(encode(m));
  send({ t: "hello", device: t.dev.id, deviceSecret: t.dev.secret, name: "phone" });
  await next((m) => m.t === "hello", "hello");
  /** The next `frame` whose payload op is `op`, as the host sent it. */
  const payload = async (op: string) => (await next((m) => m.t === "frame" && (m.payload as { op?: string })?.op === op, op)).payload as Record<string, unknown>;
  return { ws, send, payload };
}

test("by design: one attachment.upload frame over the 256 KiB cap closes the device socket with 1009", async () => {
  const { t } = await tunnelWithAttachments();
  const d = await deviceSocket(t);
  try {
    const raw = Buffer.alloc(300 * 1024, 0x89); // 300 KiB "photo"
    const frame = encode({ t: "frame", payload: { op: "attachment.upload", name: "photo.jpg", dataBase64: raw.toString("base64") } });
    assert.ok(frame.length > MAX_FRAME_BYTES, `the frame (${frame.length} B) is over the cap`);
    const outcome = await new Promise<{ closed: number | null; reason: string }>((resolve) => {
      d.ws.on("close", (code, reason) => resolve({ closed: code, reason: String(reason) }));
      d.ws.on("error", () => {});
      d.ws.send(frame);
      setTimeout(() => resolve({ closed: null, reason: "" }), 1_500);
    });
    assert.equal(outcome.closed, 1009, `the gate closes the socket 1009, not something else: ${outcome.closed} ${outcome.reason}`);
  } finally {
    d.ws.close();
    await t.close();
  }
});

test("a 300 KiB photo in 64 KiB blocks crosses the gate whole: begin → 5 chunks → commit → attachment.uploaded", async () => {
  const { t, host } = await tunnelWithAttachments();
  const d = await deviceSocket(t);
  try {
    const raw = Buffer.alloc(300 * 1024, 0x89);
    const blocks = Math.ceil(raw.length / UPLOAD_BLOCK_BYTES);
    d.send({ t: "frame", payload: { op: "attachment.begin", id: "u_tunnel", name: "photo.jpg", size: raw.length } });
    const begun = await d.payload("attachment.begun");
    assert.equal(begun.id, "u_tunnel");
    for (let seq = 0; seq < blocks; seq++) {
      d.send({ t: "frame", payload: { op: "attachment.chunk", id: "u_tunnel", seq, dataBase64: raw.subarray(seq * UPLOAD_BLOCK_BYTES, (seq + 1) * UPLOAD_BLOCK_BYTES).toString("base64") } });
    }
    d.send({ t: "frame", payload: { op: "attachment.commit", id: "u_tunnel" } });
    const uploaded = await d.payload("attachment.uploaded");
    assert.equal(uploaded.id, "u_tunnel", "the host's reply reaches the device");
    assert.equal(d.ws.readyState, WebSocket.OPEN, "the device socket is still open");

    const chunks = host.ops.filter((o) => o.op === "attachment.chunk");
    assert.equal(chunks.length, blocks, "every chunk reached the host");
    assert.deepEqual(chunks.map((c) => c.seq), [...Array(blocks).keys()], "in order, no gaps");
    assert.equal(chunks.reduce((n, c) => n + (c.bytes ?? 0), 0), raw.length, "every byte crossed");
    const largest = Math.max(...host.ops.map((o) => o.size));
    assert.ok(largest < 100_000, `no frame on the wire exceeds 100 KB during the upload (largest ${largest} B)`);
    assert.ok(!host.ops.some((o) => o.op === "attachment.upload"), "the photo did not ride the one-frame path");
  } finally {
    d.ws.close();
    await t.close();
  }
});
