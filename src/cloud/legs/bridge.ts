/**
 * The bridge leg (`/v1/bridge/ws`): owner-token hello, then `bridge.open/data/close` frames carrying one phone's
 * raw SSH bytes each, landed in the sshd through a virtual socket. Auth, scopes and the allowlist stay in SSH.
 */
import { WebSocket } from "ws";
import { decodeBridgeBinary, decode, checkFrame, encodeBridgeBinary } from "../../protocol/index.ts";
import { type BridgeConn, type CloudContext } from "../context.ts";
import { sameSecret } from "../util.ts";
import { VirtualSshSocket } from "./virtual-socket.ts";

/** What `makeBridgeLeg` hands to the context. */
export interface BridgeLeg {
  attachBridge: (ws: WebSocket, ip: string) => void;
}

export function makeBridgeLeg(ctx: CloudContext): BridgeLeg {
  /**
   * The bridge leg (`/v1/bridge/ws`): owner-token hello, then `bridge.open/data/close`
   * frames carrying one phone's raw SSH bytes each. Bytes land in the sshd through a
   * virtual socket — auth, scopes and the allowlist are unchanged, inside SSH.
   */
  const attachBridge = (ws: WebSocket, ip: string): void => {
    let conn: BridgeConn | null = null;
    let done = false;
    let openedAt = 0;
    const sessions = new Map<string, VirtualSshSocket>();
    /** Set by the hello: both sides said `binary: true` (gate-data-plane #05). */
    let binary = false;
    const take = ctx.bucket(600, 1200); // SSH chunks: higher ceiling than interactive legs
    const helloTimer = setTimeout(() => {
      if (!done) {
        ctx.refuse("bridge", ip, "hello timeout", "timeout");
        ws.close(4001, "hello timeout");
      }
    }, ctx.tunables.helloTimeoutMs);
    ws.once("close", () => ctx.helloDone(ws));
    ctx.keepAlive(ws);

    ws.on("message", (data, isBinary) => {
      // A closing socket still drains what the peer already sent; the rest of a burst that got
      // it closed is not a second offence (one flood, one verdict, one line).
      if (ws.readyState !== WebSocket.OPEN) return;
      // gate-data-plane #05: on a socket whose two hellos said `binary: true`, `bridge.data` rides a
      // binary frame ([n][sid][payload]); anything else on the socket is still a text envelope.
      if (isBinary) {
        if (!binary) return ws.close(1003, "text only");
        const frame = decodeBridgeBinary(data as Buffer);
        if (!frame) return ws.close(1002, "bad-frame");
        if (!take()) {
          ctx.refuse("bridge", ip, "rate", "rate");
          return ws.close(1008, "rate");
        }
        sessions.get(frame.sid)?.push(frame.payload);
        return;
      }
      const m = decode(String(data));
      if (!m) return ctx.fail(ws, "bad-message", "not a v1 envelope");
      if (conn) {
        const badShape = checkFrame(m, "bridge");
        if (badShape) return ctx.fail(ws, "bad-message", badShape);
      }
      if (conn && !take()) {
        ctx.refuse("bridge", ip, "rate", "rate");
        return ws.close(1008, "rate");
      }

      if (!conn) {
        if (m.t !== "hello" || checkFrame(m, "bridge")) {
          ctx.strike(ip);
          ctx.refuse("bridge", ip, "bad hello", "hello");
          return ws.close(4001, "bad hello");
        }
        const bridgeToken = m.bridgeToken;
        const account = typeof bridgeToken === "string" ? (ctx.cfg.accounts.find((a) => sameSecret(a.token, bridgeToken)) ?? null) : null;
        if (!account) {
          ctx.strike(ip);
          ctx.refuse("bridge", ip, "unknown bridge token", "hello");
          return ws.close(4001, "unknown bridge token");
        }
        if (!ctx.sshd) {
          return ws.close(4001, "ssh leg disabled on this cloud");
        }
        const ad = m.advertise;
        const advertise =
          ad && typeof ad === "object" && typeof (ad as { host?: unknown }).host === "string" && typeof (ad as { port?: unknown }).port === "number" && Number.isSafeInteger((ad as { port: number }).port) && (ad as { port: number }).port > 0 && (ad as { port: number }).port < 65536
            ? { host: String((ad as { host: string }).host).slice(0, 255), port: (ad as { port: number }).port }
            : null;
        done = true;
        clearTimeout(helloTimer);
        conn = { ws, account, advertise };
        openedAt = Date.now();
        ctx.bridges.add(conn);
        binary = m.binary === true;
        ctx.log(`bridge (${account.name}) connected${advertise ? ` — phones dial ${advertise.host}:${advertise.port}` : ""}${binary ? " — binary frames" : ""}`);
        ctx.send(ws, { t: "hello", ok: true, ...(binary ? { binary: true } : {}) });
        return;
      }

      switch (m.t) {
        case "bridge.open": {
          const sid = m.sid as string;
          if (sessions.has(sid)) return ctx.fail(ws, "bad-message", "bridge.open.sid");
          if (!ctx.sshd) return ctx.fail(ws, "no-ssh", "ssh leg disabled");
          const sock = new VirtualSshSocket("bridge");
          sessions.set(sid, sock);
          sock.on("tobytes", (chunk: Buffer) => {
            const frame = binary ? encodeBridgeBinary(sid, chunk) : null;
            if (frame) ctx.sendText(ws, frame);
            else ctx.send(ws, { t: "bridge.data", sid, b64: chunk.toString("base64") });
          });
          sock.on("close", () => {
            sessions.delete(sid);
            ctx.send(ws, { t: "bridge.close", sid });
          });
          ctx.sshd.inject(sock as unknown as import("node:net").Socket);
          return;
        }
        case "bridge.data": {
          const sid = m.sid as string;
          const sock = sessions.get(sid);
          if (!sock) return ctx.fail(ws, "bad-message", "bridge.data");
          sock.push(Buffer.from(m.b64 as string, "base64"));
          return;
        }
        case "bridge.close": {
          const sid = m.sid as string;
          const sock = sessions.get(sid);
          if (sock) {
            sock.push(null); // EOF into the sshd
            sock.destroy();
          }
          return;
        }
        case "ping":
          return ctx.send(ws, { t: "pong", n: m.n ?? 0 });
        default:
          return ctx.fail(ws, "unknown", `bridge leg has no ${m.t}`);
      }
    });

    ws.on("close", (code: number, reason: Buffer) => {
      clearTimeout(helloTimer);
      for (const sock of sessions.values()) sock.destroy();
      sessions.clear();
      if (conn && ctx.bridges.has(conn)) {
        ctx.bridges.delete(conn);
        ctx.log(`bridge (${conn.account.name}) disconnected${ctx.closeDetail(code, reason, openedAt)}`);
      }
    });
  };
  return { attachBridge };
}
