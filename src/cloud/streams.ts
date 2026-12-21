/**
 * Room streams (resume) and wakes: what a phone must not lose while it is away, stamped with the room's `seq`
 * and kept briefly; and the push that asks it to come back.
 */
import { encode } from "../protocol/index.ts";
import { type RoomStream, type CloudContext } from "./context.ts";
import { type WakeNote } from "./gateway.ts";
import { pushEndpoint, canPayload, encryptPayload, sendPush } from "./push.ts";
import { randomId } from "./util.ts";


  // ---- room streams (resume support) ----
  // Messages a phone must not lose while it is away (host frames, presence) are
  // stamped with a room-scoped `seq` and buffered briefly. A reconnecting device
  // says how far it read (`resume: { room, gen, seq }`) and gets the tail back;
  // `gen` changes whenever the gateway process is (re)started, which invalidates
  // stale bookkeeping in one comparison. `ssh.*` frames are ephemeral by
  // contract — they belong to an SSH channel that died with the drop — so they
  // are sent raw and never buffered or replayed.
  const STREAM_KEEP_MS = 120_000;

  const STREAM_MAX_BYTES = 256 * 1024;

/** What `makeStreams` hands to the context. */
export interface Streams {
  streamOf: (roomId: string) => RoomStream;
  wakeFor: (deviceId: string, note?: WakeNote) => { endpoint: URL; body: Buffer | null; urgency: "normal" | "high"; } | null;
  sendWake: (wake: { endpoint: URL; body: Buffer | null; urgency: "normal" | "high"; }) => Promise<void>;
  wakeDevice: (deviceId: string, note?: WakeNote) => void;
  streamEmit: (roomId: string, msg: Record<string, unknown>, device?: string) => void;
}

export function makeStreams(ctx: CloudContext): Streams {
  const streamOf = (roomId: string): RoomStream => {
    let s = ctx.streams.get(roomId);
    if (!s) {
      s = { gen: randomId("g"), seq: 0, buf: [], bytes: 0, evictedUpTo: 0 };
      ctx.streams.set(roomId, s);
    }
    return s;
  };
  /** Push a wake to an away device. `note` (from the host) upgrades the ping to an
   *  encrypted payload when the subscription captured its p256dh/auth keys — the
   *  provider still sees only ciphertext; keyless subscriptions keep the silent ping. */
  /** What a wake to this device is: its subscription, the body (an encrypted payload when the
   *  subscription captured its keys and something is worth saying, else the silent nothing) and
   *  the urgency. Null when there is nothing to send to. */
  const wakeFor = (deviceId: string, note?: WakeNote): { endpoint: URL; body: Buffer | null; urgency: "normal" | "high" } | null => {
    const push = ctx.cfg.push;
    const rec = ctx.state.deviceById(deviceId);
    const endpoint = pushEndpoint(rec?.push?.endpoint ?? "");
    if (!push || !endpoint) return null;
    const keys = rec?.push;
    if (note && keys && canPayload(keys)) {
      const payload = Buffer.from(JSON.stringify({
        v: 1, kind: note.kind, room: rec!.roomId, ...(note.agent ? { agent: note.agent } : {}),
      }), "utf8");
      return {
        endpoint,
        body: encryptPayload(payload, keys.p256dh!, keys.auth!),
        urgency: note.kind === "needs-you" || note.kind === "died" ? "high" : "normal",
      };
    }
    return { endpoint, body: null, urgency: "normal" };
  };
  const sendWake = (wake: { endpoint: URL; body: Buffer | null; urgency: "normal" | "high" }): Promise<void> => {
    const send = ctx.cfg.push!.send ?? sendPush;
    return send(wake.endpoint, ctx.cfg.push!.keys, ctx.cfg.push!.sub, wake.body, wake.urgency);
  };
  const wakeDevice = (deviceId: string, note?: WakeNote): void => {
    if (!ctx.cfg.push || ctx.pendingWakes.has(deviceId) || ctx.pendingWakes.size >= 8) return;
    const wake = wakeFor(deviceId, note);
    if (!wake) return;
    ctx.pendingWakes.add(deviceId);
    void sendWake(wake).catch(() => ctx.log("push: wake failed")).finally(() => ctx.pendingWakes.delete(deviceId));
  };

  const streamEmit = (roomId: string, msg: Record<string, unknown>, device?: string): void => {
    const s = streamOf(roomId);
    s.seq += 1;
    const stamped = { ...msg, seq: s.seq };
    const text = encode(stamped);
    const bytes = Buffer.byteLength(text);
    const at = Date.now();
    const evict = (): void => {
      const old = s.buf.shift();
      if (!old) return;
      s.bytes -= old.bytes;
      if (old.seq > s.evictedUpTo) s.evictedUpTo = old.seq;
    };
    while (s.buf.length && s.buf[0].at < at - STREAM_KEEP_MS) evict();
    if (bytes > STREAM_MAX_BYTES) {
      // Too big to ever keep: a hole for anyone not connected right now.
      if (s.seq > s.evictedUpTo) s.evictedUpTo = s.seq;
    } else {
      while (s.bytes + bytes > STREAM_MAX_BYTES) evict();
      s.buf.push({ seq: s.seq, msg: stamped, bytes, at, device });
      s.bytes += bytes;
    }
    for (const c of ctx.deviceConns) {
      if (c.device?.roomId !== roomId || (device !== undefined && c.device.id !== device)) continue;
      ctx.sendText(c.ws, text);
    }
  };
  return { streamOf, wakeFor, sendWake, wakeDevice, streamEmit };
}
