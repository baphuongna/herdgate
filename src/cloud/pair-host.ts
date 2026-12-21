/**
 * Pairing that needs the host's answer: `pair.request` up, `pair.response` down, at most `pairAnswerMs`.
 * The owner's `pair.begin` and a phone-approved offer both stand on this leg.
 */
import { WebSocket } from "ws";
import { type DeviceConn, type CloudContext } from "./context.ts";
import { type RoomRecord } from "./stores.ts";
import { randomId } from "./util.ts";

/** What `makePairHost` hands to the context. */
export interface PairHost {
  cancelPairs: (ws: WebSocket, side: "host" | "owner", reason?: string) => void;
  askHostThen: (waiter: WebSocket, room: RoomRecord, name: string, scope: "read" | "act", onOk: () => void, onDenied: (reason: string) => void) => void;
  grantPair: (conn: DeviceConn, room: RoomRecord, name: string, scope: "read" | "act") => void;
}

export function makePairHost(ctx: CloudContext): PairHost {
  const cancelPairs = (ws: WebSocket, side: "host" | "owner", reason?: string): void => {
    for (const pair of ctx.pendingPairs.values()) if (pair[side] === ws) pair.finish(false, reason);
  };

  /** `act` needs the host's answer: `pair.request` up, `pair.response` down, `PAIR_ANSWER_MS` at
   *  most, and nothing done if `waiter` has gone by then. The owner's `pair.begin` and a phone-approved
   *  pairing offer (G2-3) both stand on this leg; `onDenied` carries the host's reason. */
  const askHostThen = (waiter: WebSocket, room: RoomRecord, name: string, scope: "read" | "act", onOk: () => void, onDenied: (reason: string) => void): void => {
    const agent = ctx.agentByRoom.get(room.id);
    if (agent?.ws.readyState !== WebSocket.OPEN) return onDenied("host offline");
    const requestId = randomId("pr");
    const complete = (ok: boolean, reason = "denied on the host"): void => {
      clearTimeout(timer);
      ctx.pendingPairs.delete(requestId);
      if (waiter.readyState !== WebSocket.OPEN) return;
      if (ok) onOk();
      else onDenied(reason);
    };
    const timer = setTimeout(() => complete(false, "host did not answer"), ctx.tunables.pairAnswerMs);
    ctx.pendingPairs.set(requestId, { host: agent.ws, owner: waiter, finish: complete });
    ctx.send(agent.ws, { t: "pair.request", requestId, device: { name }, scope });
  };

  /** `read` pairs at once; `act` needs the host's answer while this socket waits. */
  const grantPair = (conn: DeviceConn, room: RoomRecord, name: string, scope: "read" | "act"): void => {
    const finish = (): void => {
      const { device: rec, secret } = ctx.state.addDevice(room, name, scope);
      conn.device = rec;
      ctx.deviceConns.add(conn);
      ctx.markSeen(rec.id, "web");
      ctx.send(conn.ws, {
        t: "pair.granted",
        device: { id: rec.id, name: rec.name, scope: rec.scope, roomId: rec.roomId },
        // One-time: the device stores it (PWA keeps it locally) and re-attaches with it.
        deviceSecret: secret,
      });
      ctx.pushRoomUpdate(room.id);
      ctx.log(`device ${rec.id} paired to ${room.id} (${scope})`);
    };
    if (scope === "read") return finish();
    askHostThen(conn.ws, room, name, scope, finish, (reason) => ctx.send(conn.ws, { t: "pair.denied", reason }));
  };
  return { cancelPairs, askHostThen, grantPair };
}
