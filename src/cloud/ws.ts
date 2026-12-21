/**
 * The WebSocket plumbing the legs stand on: one server behind the HTTP one, the keep-alive, the token bucket,
 * and the upgrade that lets a socket through the abuse limits and hands it to its leg.
 */
import { type IncomingMessage } from "node:http";
import { Duplex } from "node:stream";
import { WebSocketServer, WebSocket } from "ws";
import { MAX_FRAME_BYTES, RATE_MSG_PER_S, RATE_BURST } from "../protocol/index.ts";
import { type CloudContext } from "./context.ts";

/** What `makeWs` hands to the context. */
export interface Ws {
  wss: WebSocketServer;
  keepAlive: (ws: WebSocket) => void;
  bucket: (perSec?: number, burst?: number) => (cost?: number) => boolean;
  upgrade: (req: IncomingMessage, socket: import("node:stream").Duplex, head: Buffer, leg: "agent" | "device" | "bridge" | "ssh-ws") => void;
}

export function makeWs(ctx: CloudContext): Ws {
  // ---- WebSocket plumbing ----
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES });

  const keepAlive = (ws: WebSocket): void => {
    let alive = true;
    ws.on("pong", () => { alive = true; });
    const iv = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      if (ws.readyState === WebSocket.OPEN) ws.ping();
    }, ctx.tunables.heartbeatMs);
    iv.unref?.();
    ws.once("close", () => clearInterval(iv));
  };

  /** Token bucket: returns false when over the rate (the caller closes 1008). `cost` is 1 for a
   * message or the frame's bytes for a stream budget. */
  const bucket = (perSec = RATE_MSG_PER_S, burst = RATE_BURST) => {
    let tokens = burst;
    let last = Date.now();
    return (cost = 1): boolean => {
      const now = Date.now();
      tokens = Math.min(burst, tokens + ((now - last) / 1000) * perSec);
      last = now;
      if (tokens < cost) return false;
      tokens -= cost;
      return true;
    };
  };

  const upgrade = (req: IncomingMessage, socket: import("node:stream").Duplex, head: Buffer, leg: "agent" | "device" | "bridge" | "ssh-ws"): void => {
    const key = ctx.clientKeyOf(req);
    if (ctx.blocked(key)) {
      ctx.refuse(leg, key, "blocked", "blocked");
      socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      // ws emits receiver errors on the connection, including before its app hello.
      ws.on("error", () => ws.terminate());
      if (leg === "agent") ctx.attachAgent(ws, key);
      else if (leg === "bridge") ctx.attachBridge(ws, key);
      else if (leg === "ssh-ws") ctx.attachSshTunnel(ws, key);
      else ctx.attachDevice(ws, key);
    });
  };
  return { wss, keepAlive, bucket, upgrade };
}
