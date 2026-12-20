/**
 * gate-data-plane #01 — the photo that never crossed.
 *
 * The PWA sends a photo as one `attachment.upload` frame; the gate caps a frame at 256 KiB
 * (`MAX_FRAME_BYTES`) while the host allows 4 MiB — so a 300 KiB photo (410 KB base64) closed the
 * device socket with 1009 and nothing was ever uploaded (`01-measurements.md` §2). This harness drives
 * the real leg: device socket → gate → agent socket → the host's adapter. Kept as a `todo` until
 * ticket #03 teaches the PWA to send blocks; `npm test` stays green while the red loop stays visible.
 */
import assert from "node:assert/strict";
import test from "node:test";
import WebSocket from "ws";
import { startTunnel, type Tunnel } from "./tunnel.helper.ts";
import { encode } from "../src/protocol/envelope.ts";

interface HostSide {
  ops: { op: string; size: number }[];
}

/** A tunnel whose host answers attachment ops like the plugin will after #03 and records every op's wire size. */
async function tunnelWithAttachments(): Promise<{ t: Tunnel; host: HostSide }> {
  const host: HostSide = { ops: [] };
  const t = await startTunnel({
    onFrame: (device, payload) => {
      const p = payload as { op?: string; id?: string };
      if (typeof p.op !== "string") return;
      host.ops.push({ op: p.op, size: JSON.stringify(payload).length });
      if (p.op === "attachment.upload") t.agent.send(device, { op: "attachment.uploaded", id: "x", path: "/tmp/x.jpg", hint: "open it" });
      if (p.op === "attachment.begin") t.agent.send(device, { op: "attachment.begun", id: p.id, blockSize: 64 * 1024 });
      if (p.op === "attachment.commit") t.agent.send(device, { op: "attachment.uploaded", id: p.id, path: "/tmp/x.jpg", hint: "open it" });
    },
  });
  return { t, host };
}

test("a phone photo (300 KiB raw, 410 KB base64) as ONE attachment.upload frame", { todo: "gate-data-plane #03 — the PWA learns to send blocks; until then the gate closes the socket 1009" }, async () => {
  const { t, host } = await tunnelWithAttachments();
  const ws = new WebSocket(t.base.replace("http", "ws") + "/v1/device/ws");
  await new Promise<void>((res, rej) => { ws.once("open", () => res()); ws.once("error", rej); });
  const hello = new Promise<void>((res) => ws.on("message", (d) => { if (JSON.parse(String(d)).t === "hello") res(); }));
  ws.send(encode({ t: "hello", device: t.dev.id, deviceSecret: t.dev.secret, name: "phone" }));
  await hello;
  try {
    const raw = Buffer.alloc(300 * 1024, 0x89); // 300 KiB "photo"
    const frame = encode({ t: "frame", payload: { op: "attachment.upload", name: "photo.jpg", dataBase64: raw.toString("base64") } });
    const outcome = await new Promise<{ closed: number | null; reason: string }>((resolve) => {
      ws.on("close", (code, reason) => resolve({ closed: code, reason: String(reason) }));
      ws.on("error", () => {});
      ws.send(frame);
      setTimeout(() => resolve({ closed: null, reason: "" }), 1_500);
    });
    assert.equal(outcome.closed, null, `gate closed the device socket: ${outcome.closed} ${outcome.reason}`);
    assert.ok(host.ops.some((o) => o.op === "attachment.upload" && o.size > 400_000), "the host saw the whole photo in one frame");
  } finally {
    ws.close();
    await t.close();
  }
});
