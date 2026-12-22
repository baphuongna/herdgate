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
  /** A leg whose hello landed: its socket stops counting against the pre-hello caps (G6). */
  helloDone: (ws: WebSocket) => void;
  /** How many sockets are upgraded but have not said hello, for the health snapshot. */
  preHelloSockets: () => number;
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

  // ---- sockets that have been upgraded but have not said hello (G6) ----
  // The sshd has had this since it was written (`sshd.ts` `inject`: 128 peers, 32 pending, 12 per
  // address); the websocket legs had nothing, so one address could hold 200 silent sockets open for
  // `helloTimeoutMs` each (measured 2026-12-22). Behind Cloudflare that costs Cloudflare; a gate
  // dialled directly — by a publisher, by an edge — pays for it itself.
  const preHello = new Map<WebSocket, string>(); // ws → its key
  const preHelloByKey = new Map<string, number>();
  const leavePreHello = (ws: WebSocket): void => {
    const key = preHello.get(ws);
    if (key === undefined) return;
    preHello.delete(ws);
    const left = (preHelloByKey.get(key) ?? 1) - 1;
    if (left > 0) preHelloByKey.set(key, left);
    else preHelloByKey.delete(key);
  };
  const helloDone = (ws: WebSocket): void => { leavePreHello(ws); };
  const preHelloSockets = (): number => preHello.size;

  const upgrade = (req: IncomingMessage, socket: import("node:stream").Duplex, head: Buffer, leg: "agent" | "device" | "bridge" | "ssh-ws"): void => {
    const key = ctx.clientKeyOf(req);
    if (ctx.blocked(key)) {
      ctx.refuse(leg, key, "blocked", "blocked");
      socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
      socket.destroy();
      return;
    }
    // `/v1/ssh/ws` has its own tunnel caps and no app hello (`legs/ssh-ws.ts`): it is not counted here.
    const counted = leg !== "ssh-ws";
    const held = preHelloByKey.get(key) ?? 0;
    if (counted && (held >= ctx.tunables.preHelloPerKey || preHello.size >= ctx.tunables.preHelloTotal)) {
      ctx.refuse(leg, key, "too many hellos pending", "rate");
      socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      // ws emits receiver errors on the connection, including before its app hello.
      ws.on("error", () => ws.terminate());
      if (counted) {
        preHello.set(ws, key);
        preHelloByKey.set(key, held + 1);
        ws.once("close", () => leavePreHello(ws));
      }
      if (leg === "agent") ctx.attachAgent(ws, key);
      else if (leg === "bridge") ctx.attachBridge(ws, key);
      else if (leg === "ssh-ws") ctx.attachSshTunnel(ws, key);
      else ctx.attachDevice(ws, key);
    });
  };
  return { wss, keepAlive, bucket, upgrade, helloDone, preHelloSockets };
}
