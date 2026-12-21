/**
 * Held sinks (gate-data-plane #04) and the two sends everything goes through: a socket whose buffer would pass
 * the mark gets no terminate - what it is owed waits here, in order, and its sources are paused meanwhile.
 */
import { WebSocket } from "ws";
import { encode } from "../protocol/index.ts";
import { type CloudContext } from "./context.ts";

/** What `makeHold` hands to the context. */
export interface Hold {
  sendText: (ws: WebSocket, text: string | Buffer) => void;
  send: (ws: WebSocket, msg: Record<string, unknown>) => void;
  fail: (ws: WebSocket, code: string, message: string) => void;
}

export function makeHold(ctx: CloudContext): Hold {
  const sizeOf = (text: string | Buffer): number => (typeof text === "string" ? Buffer.byteLength(text) : text.length);
  const sendNow = (ws: WebSocket, text: string | Buffer): void => {
    try { ws.send(text); } catch { ws.terminate(); }
  };
  /** The device and tunnel sockets of an agent socket's room — what feeds it. */
  const sourcesOfAgent = (ws: WebSocket): WebSocket[] => {
    let roomId: string | null = null;
    for (const c of ctx.agentByRoom.values()) if (c.ws === ws) roomId = c.room.id;
    if (!roomId) return [];
    const out: WebSocket[] = [];
    for (const c of ctx.deviceConns) if (c.device?.roomId === roomId && c.ws.readyState === WebSocket.OPEN) out.push(c.ws);
    for (const [tws, tsock] of ctx.sshTunnelSockets) {
      const deviceId = ctx.sshd?.deviceOf(tsock);
      if (deviceId && ctx.state.deviceById(deviceId)?.roomId === roomId && tws.readyState === WebSocket.OPEN) out.push(tws);
    }
    return out;
  };
  const releaseHeld = (ws: WebSocket, why: string): void => {
    const h = ctx.held.get(ws);
    if (!h) return;
    ctx.held.delete(ws);
    if (h.timer) clearTimeout(h.timer);
    for (const p of h.paused) if (p.readyState === WebSocket.OPEN) p.resume();
    if (h.items.length) ctx.log(`gate: a held socket released with ${h.items.length} send(s) undelivered (${why})`);
  };
  const closeStalled = (ws: WebSocket, why: string): void => {
    ctx.log(`gate: socket closed 1013 stalled — ${why}`);
    releaseHeld(ws, why);
    if (ws.readyState === WebSocket.OPEN) ws.close(1013, "stalled");
    else if (ws.readyState !== WebSocket.CLOSED) ws.terminate();
  };
  const flushHeld = (ws: WebSocket): void => {
    const h = ctx.held.get(ws);
    if (!h) return;
    h.timer = null;
    if (ws.readyState !== WebSocket.OPEN) return releaseHeld(ws, "socket closed");
    // One frame bigger than the mark goes out alone rather than never (the mark is a buffer
    // budget, not a frame cap — `maxPayload` is the cap).
    while (h.items.length && (ws.bufferedAmount === 0 || ws.bufferedAmount + sizeOf(h.items[0]) <= ctx.pauseBytes)) {
      const text = h.items.shift()!;
      h.bytes -= sizeOf(text);
      sendNow(ws, text);
    }
    if (ws.bufferedAmount <= ctx.resumeBytes) {
      for (const p of h.paused) if (p.readyState === WebSocket.OPEN) p.resume();
      h.paused = [];
      if (!h.items.length) return releaseHeld(ws, "drained");
    }
    const now = Date.now();
    if (ws.bufferedAmount < h.lastAmount - 1024) {
      h.lastAmount = ws.bufferedAmount;
      h.silentSince = now;
    } else if (now - h.silentSince >= ctx.stallMs) {
      return closeStalled(ws, `no progress for ${Math.round((now - h.silentSince) / 1000)} s (buffered ${(ws.bufferedAmount / 1048576).toFixed(1)} MiB, ${h.items.length} held)`);
    }
    h.timer = setTimeout(() => flushHeld(ws), 100);
    h.timer.unref?.();
  };
  const sendText = (ws: WebSocket, text: string | Buffer): void => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const size = sizeOf(text);
    if (!ctx.held.has(ws) && (ws.bufferedAmount === 0 || ws.bufferedAmount + size <= ctx.pauseBytes)) return sendNow(ws, text);
    let h = ctx.held.get(ws);
    if (!h) {
      h = { items: [], bytes: 0, lastAmount: ws.bufferedAmount, silentSince: Date.now(), timer: null, paused: sourcesOfAgent(ws) };
      for (const p of h.paused) p.pause();
      ctx.held.set(ws, h);
      ws.once("close", () => releaseHeld(ws, "socket closed"));
      ctx.log(`gate: a socket is held — buffer over ${ctx.pauseBytes} B; ${h.paused.length} source(s) paused`);
    }
    h.items.push(text);
    h.bytes += size;
    if (h.bytes > ctx.heldMaxBytes) return closeStalled(ws, `held sends passed ${(ctx.heldMaxBytes / 1048576).toFixed(0)} MiB`);
    if (!h.timer) flushHeld(ws);
  };
  const send = (ws: WebSocket, msg: Record<string, unknown>): void => sendText(ws, encode(msg));
  const fail = (ws: WebSocket, code: string, message: string): void => send(ws, { t: "error", code, message });
  return { sendText, send, fail };
}
