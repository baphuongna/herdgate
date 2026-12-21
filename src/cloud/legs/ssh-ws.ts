/**
 * The ssh-ws leg (`/v1/ssh/ws`): one WebSocket = one raw SSH connection, piped into the sshd - for clients whose
 * network cannot reach the TCP leg.
 */
import { WebSocket } from "ws";
import { type CloudContext } from "../context.ts";
import { VirtualSshSocket } from "./virtual-socket.ts";

/** What `makeSshWsLeg` hands to the context. */
export interface SshWsLeg {
  attachSshTunnel: (ws: WebSocket, key: string) => void;
}

export function makeSshWsLeg(ctx: CloudContext): SshWsLeg {
  const attachSshTunnel = (ws: WebSocket, key: string): void => {
    const n = ctx.sshTunnels.get(key) ?? 0;
    const total = [...ctx.sshTunnels.values()].reduce((a, b) => a + b, 0);
    if (!ctx.sshd || n >= ctx.SSH_TUNNELS_PER_KEY || total >= ctx.SSH_TUNNELS_TOTAL) {
      ws.close(1013, !ctx.sshd ? "ssh leg disabled" : "busy");
      return;
    }
    ctx.sshTunnels.set(key, n + 1);
    ctx.keepAlive(ws);
    const sock = new VirtualSshSocket(key);
    ctx.sshTunnelSockets.set(ws, sock);
    let closed = false;
    const bye = (): void => {
      if (closed) return;
      closed = true;
      ctx.sshTunnelSockets.delete(ws);
      const left = (ctx.sshTunnels.get(key) ?? 1) - 1;
      if (left > 0) ctx.sshTunnels.set(key, left);
      else ctx.sshTunnels.delete(key);
    };
    // The device's bytes in: when the sshd has more than it has read (its window, its parse), the
    // WebSocket is paused until the sshd asks for more — not terminated, as before #04.
    ws.on("message", (data, isBinary) => {
      if (!isBinary) return ws.close(1003, "binary only");
      if (!sock.push(Buffer.from(data as Buffer))) ws.pause();
    });
    sock.on("want", () => { if (ws.readyState === WebSocket.OPEN) ws.resume(); });
    ws.on("close", () => {
      bye();
      sock.push(null); // EOF: the sshd hangs up cleanly
      sock.destroy();
    });
    sock.on("tobytes", (chunk: Buffer) => ctx.sendText(ws, chunk));
    sock.on("close", () => {
      bye();
      // Do not let a peer hold the transport open after the SSH deadline or
      // revocation by declining to complete a WebSocket close handshake.
      ws.terminate();
    });
    ctx.sshd.inject(sock);
  };
  return { attachSshTunnel };
}
