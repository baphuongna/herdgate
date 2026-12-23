/**
 * The agent leg (`/v1/agent/ws`): the host's socket - hello-first with its room token, then the frames it routes
 * to its devices, presence, the host's answer to a pairing, and the wake it asks for.
 */
import { WebSocket } from "ws";
import { type Envelope, decodeAgentBinary, streamCharge, decode, checkFrame, isSshFrame, agentBinaryEnabled, encode } from "../../protocol/index.ts";
import { type AgentConn, type CloudContext } from "../context.ts";
import { type WakeNote } from "../gateway.ts";
import { type HostInfo, isFingerprint, type RoomRecord } from "../stores.ts";
import { sha256Hex } from "../util.ts";

/** What `makeAgentLeg` hands to the context. */
export interface AgentLeg {
  attachAgent: (ws: WebSocket, ip: string) => void;
}

export function makeAgentLeg(ctx: CloudContext): AgentLeg {
  /** Host hello `info`: strings only, few keys, sane lengths — anything else is
   *  dropped whole (never partially trusted), keeping the roster honest. */
  const asHostInfo = (v: unknown): Omit<HostInfo, "at"> | undefined => {
    if (typeof v !== "object" || v === null) return undefined;
    const keys = Object.keys(v);
    if (keys.length > 6) return undefined;
    const o = v as Record<string, unknown>;
    for (const k of ["name", "version"]) {
      if (k in o && !(typeof o[k] === "string" && (o[k] as string).length > 0 && (o[k] as string).length <= 64)) return undefined;
    }
    // `capabilities`: a few short words. The gate keeps two of them — `e2e` (the host speaks Noise_XX to
    // devices) and `e2e-required` (it answers nothing in the clear, gate-identity 01) — as booleans for the
    // roster, so a device can tell a host without E2E from a relay that silenced one. A host that names no
    // capabilities says nothing: both stay undefined.
    let e2e: boolean | undefined;
    let e2eRequired: boolean | undefined;
    if (o.capabilities !== undefined) {
      const caps = o.capabilities;
      if (!Array.isArray(caps) || caps.length > 12 || !caps.every((c) => typeof c === "string" && c.length > 0 && c.length <= 32)) return undefined;
      e2e = caps.includes("e2e");
      e2eRequired = caps.includes("e2e-required");
    }
    // `e2eFp`: the fingerprint of the host's E2E key (gate-identity 02). Kept only in the one shape; any other
    // value is treated like a bad name — the whole info is dropped, never partly trusted.
    if (o.e2eFp !== undefined && !isFingerprint(o.e2eFp)) return undefined;
    return {
      name: typeof o.name === "string" ? o.name : undefined,
      version: typeof o.version === "string" ? o.version : undefined,
      ...(e2e === undefined ? {} : { e2e }),
      ...(e2eRequired === undefined ? {} : { e2eRequired }),
      ...(o.e2eFp === undefined ? {} : { e2eFp: o.e2eFp }),
    };
  };

  const pushPresence = (room: RoomRecord, online: boolean): void => {
    ctx.streamEmit(room.id, { t: "presence", roomId: room.id, online });
    ctx.pushRoster(room.accountId);
  };

  const attachAgent = (ws: WebSocket, ip: string): void => {
    let conn: AgentConn | null = null;
    let done = false;
    let openedAt = 0;
    const take = ctx.bucket();
    // Bridged stream frames (`ssh.*`) are budgeted by bytes and by a generous message count
    // (SSH_STREAM_LIMITS), not one message each out of the small control budget above.
    const takeStream = ctx.bucket(ctx.streamLimits.msgPerS, ctx.streamLimits.msgBurst);
    const takeStreamBytes = ctx.bucket(ctx.streamLimits.bytesPerS, ctx.streamLimits.burstBytes);
    const helloTimer = setTimeout(() => {
      if (!done) {
        ctx.refuse("agent", ip, "hello timeout", "timeout");
        ws.close(4001, "hello timeout");
      }
    }, ctx.tunables.helloTimeoutMs);
    // The pre-hello slot (G6) is held until this socket is somebody: a slow hello is not the same
    // as a silent one, but it must not hold a slot for its whole life either.
    ws.once("close", () => ctx.helloDone(ws));
    ctx.keepAlive(ws);
    ws.on("message", (data, isBinary) => {
      // A closing socket still drains what the peer already sent; the rest of a burst that got
      // it closed is not a second offence (one flood, one verdict, one line).
      if (ws.readyState !== WebSocket.OPEN) return;
      // Size is enforced by `maxPayload` on the server; decode still guards shape. The budget is
      // chosen per message (a stream frame is not a reply), so the envelope is read first: a bad
      // one closes the socket on the spot, and an over-budget one costs one parse.
      let m: Envelope;
      let charge: number;
      if (isBinary) {
        // gate-data-plane #06: a binary frame is a negotiated `ssh.data` and nothing else — before
        // the negotiation it is a protocol error (1003), a malformed one closes 1002.
        if (!conn?.binary) return ws.close(1003, "binary not negotiated");
        const bin = decodeAgentBinary(data as Buffer);
        if (!bin || bin.header.payload.op !== "ssh.data") return ws.close(1002, "bad binary frame");
        m = { ...bin.header, payload: { ...bin.header.payload, bytes: bin.bytes } };
        charge = streamCharge(0, bin.bytes.length);
      } else {
        const text = String(data);
        const parsed = decode(text);
        if (!parsed) return ctx.fail(ws, "bad-message", "not a v1 envelope");
        m = parsed;
        charge = Buffer.byteLength(text);
      }
      // Authenticated sockets: the shape of every frame is the table's call (gate-data-plane #07). A hello
      // that is not shaped as one is the refusal the hello branch has always given (a strike, 4001).
      if (conn) {
        const badShape = checkFrame(m, "agent");
        if (badShape) return ctx.fail(ws, "bad-message", badShape);
        const over = isSshFrame(m) ? !(takeStream() && takeStreamBytes(charge)) : !take();
        if (over) {
          ctx.refuse("agent", ip, "rate", "rate");
          return ws.close(1008, "rate");
        }
      }

      if (!conn) {
        if (m.t !== "hello" || checkFrame(m, "agent")) {
          ctx.strike(ip);
          ctx.refuse("agent", ip, "bad hello", "hello");
          return ws.close(4001, "bad hello");
        }
        const room = ctx.state.roomByTokenHash(sha256Hex(m.roomToken as string));
        if (!room) {
          ctx.strike(ip);
          ctx.refuse("agent", ip, "unknown room token", "hello");
          return ws.close(4001, "unknown room token");
        }
        done = true;
        clearTimeout(helloTimer);
        const old = ctx.agentByRoom.get(room.id);
        if (old) {
          ctx.cancelPairs(old.ws, "host", "host reconnected; try Pair again");
          ctx.send(old.ws, { t: "error", code: "superseded", message: "another connection took this room" });
          old.ws.close(4000, "superseded");
        }
        // The binary path is taken only when the host asked and neither side was forced off (#06).
        conn = { ws, room, binary: (m as { binary?: unknown }).binary === true && agentBinaryEnabled() };
        openedAt = Date.now();
        ctx.agentByRoom.set(room.id, conn);
        // Host info: absent key → honest absence (clear stale); present but
        // invalid → ignored whole (the last valid hello stands).
        const rawInfo = (m as { info?: unknown }).info;
        if (rawInfo === undefined) ctx.state.setRoomHostInfo(room.id, undefined);
        else {
          const parsed = asHostInfo(rawInfo);
          if (parsed) ctx.state.setRoomHostInfo(room.id, parsed);
        }
        ctx.log(`agent ${room.id} (${room.name}) connected`);
        // The gate names its own SSH host key in every hello it answers (gate-identity 02): a host prints it
        // in `herdgate status`, a device's `herdgate connect` records it beside its Host block.
        ctx.send(ws, { t: "hello", roomId: room.id, roomName: room.name, devices: ctx.deviceViews(room.id), resumed: false, limits: { ssh: ctx.streamLimits }, sshHostKeyFp: ctx.sshd?.hostKeyFingerprint ?? null, ...(conn.binary ? { binary: true } : {}) });
        pushPresence(room, true);
        return;
      }

      const room = conn.room;
      if (ctx.agentByRoom.get(room.id)?.ws !== ws) return;
      switch (m.t) {
        case "frame": {
          // The table (checkFrame above) has typed `device` and `payload`; what is left here is dispatch.
          const device = m.device as string;
          const payload = m.payload as { op?: unknown };
          const isSsh = typeof payload.op === "string" && payload.op.startsWith("ssh.");
          // Host→device ssh.* frames also feed the sshd, which writes them into the
          // phone's SSH channel; the payload stays opaque to this layer either way.
          if (isSsh) {
            if (ctx.state.deviceById(device)?.roomId !== room.id) return;
            if (ctx.sshd?.onHostFrame(device, payload as Record<string, unknown>)) return;
            // Ephemeral: raw, unstamped, never buffered (see room streams above).
            const text = encode({ t: "frame", payload });
            for (const c of ctx.deviceConns) {
              if (c.device?.id === device) ctx.sendText(c.ws, text);
            }
            return;
          }
          if (ctx.state.deviceById(device)?.roomId !== room.id) return;
          ctx.streamEmit(room.id, { t: "frame", payload }, device);
          return;
        }
        case "presence": {
          pushPresence(room, m.online === true);
          return;
        }
        case "pair.response": {
          const requestId = m.requestId as string;
          const pair = ctx.pendingPairs.get(requestId);
          if (!pair || pair.host !== ws) return ctx.fail(ws, "bad-message", "unknown requestId");
          pair.finish(m.ok === true);
          return;
        }
        case "wake": {
          // The host asks for a phone to be woken: deliver a silent push only if the
          // device is not connected right now (a connected one is already live). A
          // `note` upgrades the ping to an encrypted payload (settle / died / needs-you)
          // when the subscription carries its RFC 8291 keys.
          if (!ctx.cfg.push) return ctx.fail(ws, "no-push", "push is not configured");
          const deviceId = m.device as string;
          const rec = ctx.state.deviceById(deviceId);
          if (!rec || rec.roomId !== room.id) return ctx.fail(ws, "no-such-device", "not one of this room's devices");
          const rawNote = m.note;
          let note: WakeNote | undefined;
          if (rawNote && typeof rawNote === "object") {
            const kind = (rawNote as { kind?: unknown }).kind;
            const agent = (rawNote as { agent?: unknown }).agent;
            if (kind !== "settle" && kind !== "died" && kind !== "needs-you" && kind !== "activity") {
              return ctx.fail(ws, "bad-message", "wake.note.kind");
            }
            note = { kind, ...(typeof agent === "string" && agent.length <= 64 ? { agent: agent.slice(0, 64) } : {}) };
          }
          if ([...ctx.deviceConns].some((c) => c.device?.id === deviceId)) return;
          ctx.wakeDevice(deviceId, note);
          return;
        }
        case "ping":
          return ctx.send(ws, { t: "pong", n: m.n ?? 0 });
        default:
          return ctx.fail(ws, "unknown", `agent leg has no ${m.t}`);
      }
    });
    ws.on("close", (code: number, reason: Buffer) => {
      clearTimeout(helloTimer);
      ctx.cancelPairs(ws, "host", "host disconnected; try Pair again once it is online");
      if (conn && ctx.agentByRoom.get(conn.room.id)?.ws === ws) {
        ctx.agentByRoom.delete(conn.room.id);
        ctx.log(`agent ${conn.room.id} disconnected${ctx.closeDetail(code, reason, openedAt)}`);
        pushPresence(conn.room, false);
        ctx.pushRoomUpdate(conn.room.id);
      }
    });
  };
  return { attachAgent };
}
