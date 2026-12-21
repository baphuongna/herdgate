import { HELLO_TIMEOUT_MS } from "../protocol/envelope.ts";
import { HV, type DevicePayload, type Hello } from "../protocol/hv.ts";
import { RETRY_DELAYS_MS, type Transport, type TransportHandlers, type TransportStatus } from "./transport.ts";

/**
 * The wait before the n-th reconnect of a Gate socket (1-based): the bridge's table (150 ms, 500 ms, 1, 2, 4, 8,
 * 16 s), then 30 s. Ticket 05: one schedule for both paths, so a drop is followed by a retry at once.
 */
export const cloudRetryMs = (attempt: number): number => RETRY_DELAYS_MS[attempt - 1] ?? 30_000;
import type { CloudDevice } from "./cloudCredentials.ts";
import { adapterPayload, browserSocket, closeSocket, gateEndpoint, gateHello, gateRoster, receive, sendEnvelope, sequence, type Cursor, type GateHello, type SocketFactory } from "./cloudProtocol.ts";
import { recordGateHello, rosterOf, rosterStore, type GateHostEntry } from "./gateRoster.ts";

export function cloudOpener(device: CloudDevice, options: {
  socket?: SocketFactory;
  helloMs?: number;
  retryMs?: (attempt: number) => number;
  onInvalidated?: () => void;
  /**
   * Đợt 5: roster của Gate (mọi host của tài khoản, kèm online) đúng như hello của Gate báo, và mỗi
   * lần Gate gửi lại `{ t: "roster" }` khi một room của tài khoản thay đổi presence. Mặc định đăng vào
   * `rosterStore` — cùng dữ liệu mà `probeGate` phải mở socket riêng để đọc.
   */
  onRoster?: (hosts: GateHostEntry[]) => void;
} = {}): (url: string, token: string | null, handlers: TransportHandlers) => Transport {
  const onRoster = options.onRoster ?? ((hosts) => rosterStore.publish({ gate: device.gate, ok: true, at: Date.now(), hosts }));
  return (input, _token, handlers) => {
    const url = gateEndpoint(input);
    if (url !== device.gate) throw new Error("This device belongs to a different Gate.");
    let socket: WebSocket | null = null;
    let status: TransportStatus = "idle";
    let stopped = false;
    let attempts = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let cursor: Cursor | undefined;
    let ready = false;
    // A new adapter epoch never consumes attach data or results from a previous one.
    const attaches = new Map<string, string | undefined>();
    let rpcPrefix = "";

    const set = (next: TransportStatus, detail?: string) => {
      status = next;
      handlers.onStatus(next, detail);
    };
    const drop = () => {
      ready = false;
      clearTimeout(deadline);
      attaches.clear();
      rpcPrefix = "";
      const ws = socket;
      socket = null;
      if (ws) closeSocket(ws);
    };
    const fail = (detail: string, invalidated = false) => {
      drop();
      clearTimeout(retry);
      if (invalidated) {
        options.onInvalidated?.();
        device.discard();
      }
      if (!stopped) set("offline", detail);
    };
    const reconnect = (detail: string, resetCursor = false) => {
      drop();
      if (stopped) return;
      if (resetCursor) cursor = undefined;
      attempts++;
      clearTimeout(retry);
      retry = setTimeout(connect, options.retryMs?.(attempts) ?? cloudRetryMs(attempts));
      set("reconnecting", detail);
    };
    const request = (ws: WebSocket, payload: DevicePayload) => socket === ws && sendEnvelope(ws, { t: "frame", payload });

    function connect(): void {
      if (stopped) return;
      set(attempts ? "reconnecting" : "connecting", "Authenticating device with the Gate…");
      if (stopped) return;
      let ws: WebSocket;
      const t0 = performance.now();
      try { ws = (options.socket ?? browserSocket)(url); }
      catch { return fail("Could not open the Gate connection."); }
      socket = ws;
      const sentCursor = cursor;
      let admitted: GateHello | null = null;
      let asking = false;
      let onlineDetail = "Adapter ready. Refreshing host state.";
      const waitForHello = (then: () => void) => {
        clearTimeout(deadline);
        deadline = setTimeout(() => { if (socket === ws) then(); }, options.helloMs ?? HELLO_TIMEOUT_MS);
      };
      // O8 §1: this connection's own Gate hello is a `gate.hello` probe — a hello that never came counts as failed.
      waitForHello(() => {
        recordGateHello(device.gate, performance.now() - t0, true);
        reconnect("The Gate did not answer. Retrying…");
      });
      const ask = () => {
        if (socket !== ws || asking || ready) return;
        asking = true;
        if (!request(ws, { hv: HV, kind: "hello.ask" })) return reconnect("Could not reach the host. Retrying…");
        waitForHello(() => fail("The host did not answer with a Herdview adapter hello. Check the host adapter and reconnect."));
        set(attempts ? "reconnecting" : "connecting", "Gate authenticated; waiting for the Herdview adapter…");
      };
      const accept = (hello: Hello) => {
        if (!asking || ready) return;
        if (hello.scope === "act" && admitted?.device?.scope !== "act") {
          return fail("The Gate and adapter disagree on access. Reconnect before continuing.");
        }
        clearTimeout(deadline);
        // Separate both reconnect epochs and tabs using the same saved device. The host
        // echoes this ID unchanged; Session still sees its own original ID.
        rpcPrefix = [...crypto.getRandomValues(new Uint32Array(4))].map((part) => part.toString(16).padStart(8, "0")).join("") + ":";
        ready = true;
        attempts = 0;
        set("online", onlineDetail);
        if (socket === ws) handlers.onHello(hello);
      };
      ws.onopen = () => {
        if (socket !== ws) return;
        if (!device.authenticate(url, ws, sentCursor)) reconnect("Could not send the device hello. Retrying…");
      };
      ws.onclose = ({ code, reason }) => {
        if (socket !== ws) return;
        if (code === 4001 && (reason === "unknown device credentials" || reason === "revoked")) {
          return fail("The Gate rejected or revoked this device. Pair a new device.", true);
        }
        if (code === 4003 && reason === "scope changed") return reconnect("Access changed. Checking the device’s new scope…", true);
        if (code === 4001 && reason === "hello timeout") {
          recordGateHello(device.gate, performance.now() - t0, true);
          return reconnect("The Gate hello timed out. Retrying…");
        }
        if ([4001, 4003, 1002, 1003, 1008, 1009].includes(code)) return fail("The Gate refused or closed this session. Check the endpoint and reconnect.");
        reconnect("Gate connection lost. Retrying…");
      };
      ws.onmessage = (event) => {
        if (socket !== ws) return;
        const msg = receive(event);
        if (!msg) return;
        if (msg.t === "error") {
          if (msg.code === "host-offline") return reconnect("The host went offline. Waiting to reconnect…");
          if (msg.code === "not-paired" || msg.code === "unknown-device") return fail("This device is no longer paired. Pair a new device.", true);
          return fail("The Gate rejected a request. Reconnect to reload host state.");
        }
        if (!admitted) {
          if (msg.t !== "hello") return;
          admitted = gateHello(msg);
          if (admitted?.device?.id !== device.id || admitted.device.roomId !== device.roomId) {
            return fail("The Gate returned an unexpected device identity. Check the endpoint.");
          }
          recordGateHello(device.gate, performance.now() - t0);
          onRoster(rosterOf(device.gate, admitted.agents));
          const stream = admitted.stream;
          const resumed = Boolean(sentCursor && stream?.gen === sentCursor.gen && stream.seq >= sentCursor.seq && admitted.resumed);
          if (admitted.resumed && !resumed) return fail("The Gate sent an invalid resume cursor. Reconnect for a fresh host snapshot.");
          if (sentCursor) onlineDetail = !resumed ? "The previous stream could not resume. Reloading host state."
            : stream?.gap ? "The Gate reported a resume gap. Reloading host state."
              : "Gate stream resumed. Reloading host state; missed output is not replayed.";
          // The hello seq is a room-wide watermark, NOT the last replay item sent to us.
          // Discard the entire old tail through it (including old presence and old hv hello).
          // Targeted frames for other devices need not arrive, so don't infer a gap from jumps.
          cursor = stream ? { room: device.roomId, gen: stream.gen, seq: stream.seq } : undefined;
          clearTimeout(deadline);
          if (admitted.agents.some((room) => room.roomId === device.roomId && room.online)) ask();
          else set("reconnecting", "Gate authenticated; waiting for the host to come online…");
          return;
        }
        // Đợt 5: the Gate tells its devices when any room of the account comes or goes: the roster of a
        // Gate with a live host stays current without a second socket (which would replace this one).
        if (msg.t === "roster") {
          const rooms = gateRoster(msg);
          if (rooms) onRoster(rosterOf(device.gate, rooms));
          return;
        }
        if (msg.t !== "frame" && msg.t !== "presence") return;
        if (msg.t === "presence" && (msg.roomId !== device.roomId || typeof msg.online !== "boolean")) return;
        if (cursor) {
          if (!sequence(msg.seq) || msg.seq <= cursor.seq) return;
          cursor = { ...cursor, seq: msg.seq };
        }
        if (msg.t === "presence") {
          // A live online notice can also be a replacement host (supersession has no offline edge).
          if (asking) return reconnect("Host connection changed. Reconnecting to the adapter…");
          if (msg.online === true) ask();
          return;
        }
        const payload = adapterPayload(msg.payload);
        if (payload?.kind === "hello") return accept(payload);
        if (!ready || !payload) return;
        if (payload.kind === "rpc.result" || (payload.kind === "error" && payload.id)) {
          if (!payload.id?.startsWith(rpcPrefix)) return;
          return handlers.onPayload({ ...payload, id: payload.id.slice(rpcPrefix.length) });
        }
        if (payload.kind === "attach.data" || payload.kind === "attach.ready" || payload.kind === "attach.lease" || payload.kind === "attach.end") {
          if (!attaches.has(payload.terminal) || attaches.get(payload.terminal) !== payload.streamId) return;
          if (payload.kind === "attach.end") attaches.delete(payload.terminal);
        }
        handlers.onPayload(payload);
      };
    }

    connect();
    return {
      get status() { return status; },
      get extensions() { return socket?.extensions ?? ""; },
      send(payload) {
        if (!ready || !socket || payload.kind === "hello.ask") return false;
        const wire = payload.kind === "rpc" ? { ...payload, id: rpcPrefix + payload.id } : payload;
        if (!request(socket, wire)) {
          // Defer invalidation until Session has handled the synchronous send failure.
          const ws = socket;
          queueMicrotask(() => { if (socket === ws) reconnect("Gate send failed. Retrying…"); });
          return false;
        }
        if (payload.kind === "attach.open") attaches.set(payload.terminal, payload.streamId);
        if (payload.kind === "attach.close" && attaches.get(payload.terminal) === payload.streamId) attaches.delete(payload.terminal);
        return true;
      },
      /** The session's liveness watch calls this: the socket is closed as if the Gate had closed it, and the cursor is kept. */
      drop(reason: string) {
        if (stopped) return;
        reconnect(reason);
      },
      close() {
        if (stopped) return;
        stopped = true;
        clearTimeout(retry);
        drop();
        cursor = undefined;
        set("idle");
      },
    };
  };
}
