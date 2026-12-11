/* The local bridge WebSocket (also understands a gate envelope followed by hv hello). */
import { encode, decode, HELLO_TIMEOUT_MS, isAdapterPayload, isScope } from "../protocol/index.ts";
import type { AdapterPayload, DevicePayload, Hello } from "../protocol/index.ts";

export type TransportStatus = "idle" | "connecting" | "online" | "reconnecting" | "offline";

export interface TransportHandlers {
  onStatus(status: TransportStatus, detail?: string): void;
  onHello(hello: Hello): void;
  onPayload(payload: AdapterPayload): void;
}

export interface Transport {
  readonly status: TransportStatus;
  send(payload: DevicePayload): boolean;
  close(): void;
}

export function openTransport(url: string, token: string | null, handlers: TransportHandlers): Transport {
  let socket: WebSocket | null = null;
  let status: TransportStatus = "idle";
  let attempts = 0;
  let stopped = false;
  let ready = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let handshake: ReturnType<typeof setTimeout> | undefined;

  const set = (next: TransportStatus, detail?: string): void => {
    status = next;
    handlers.onStatus(next, detail);
  };
  const send = (ws: WebSocket, message: string): boolean => {
    if (socket !== ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(message);
      return true;
    } catch {
      ws.close();
      return false;
    }
  };

  const connect = (): void => {
    if (stopped) return;
    set(attempts === 0 ? "connecting" : "reconnecting");
    if (stopped) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      set("offline", "Invalid WebSocket endpoint");
      return;
    }
    socket = ws;
    let admitted = false;
    let refused = false;
    let opened = false;
    handshake = setTimeout(() => {
      if (socket !== ws || ready) return;
      if (!opened) {
        // The socket never opened (Firefox can hold a refused connection pending): nothing answered, nothing refused.
        // Drop it and take the same backoff path as a closed socket; each attempt already waits the hello deadline.
        socket = null;
        ws.close();
        retryLater("hello timeout (never opened)");
        return;
      }
      refused = true;
      set("offline", "Timed out waiting for adapter hello");
      ws.close(4001, "hello timeout");
    }, HELLO_TIMEOUT_MS);

    const hello = (value: unknown): void => {
      if (socket !== ws || ready || refused || !isAdapterPayload(value) || value.kind !== "hello" || !isScope(value.scope) || !Array.isArray(value.backends)) return;
      clearTimeout(handshake);
      attempts = 0;
      ready = true;
      // Keep the transport status notification before the adapter hello.
      if (status !== "online") set("online", url);
      if (socket === ws) handlers.onHello(value);
    };
    ws.onopen = () => {
      if (socket === ws) opened = true;
      send(ws, encode({ t: "hello", ...(token ? { token } : {}) }));
    };
    ws.onmessage = (event) => {
      if (socket !== ws || refused) return;
      const envelope = decode(String(event.data));
      if (envelope === null) return;
      if (envelope["t"] === "hello" && !admitted) {
        admitted = true;
        if (Array.isArray(envelope["backends"])) hello(envelope);
        else {
          set("online", url); // the gate is online; the host adapter hasn't answered yet
          send(ws, encode({ t: "frame", payload: { hv: 1, kind: "hello.ask" } }));
        }
      } else if (envelope["t"] === "frame" && admitted) {
        const payload = envelope["payload"];
        if (!isAdapterPayload(payload)) return;
        if (payload.kind === "hello") hello(payload);
        else if (ready) handlers.onPayload(payload);
      } else if (envelope["t"] === "error") {
        if (ready) return; // non-fatal envelope error on an admitted connection
        refused = true;
        clearTimeout(handshake);
        set("offline", String(envelope["message"] ?? envelope["code"] ?? "error"));
        ws.close();
      }
    };
    ws.onclose = (event) => {
      if (socket !== ws) return;
      clearTimeout(handshake);
      socket = null;
      ready = false;
      if (refused || stopped) return;
      if (event.code === 4003 || event.code === 4001 || event.code === 1002) {
        set("offline", `${event.code}: ${event.reason || "refused"}`);
        return;
      }
      retryLater(`${event.code}`);
    };
  };
  const retryLater = (detail: string): void => {
    attempts += 1;
    retry = setTimeout(connect, Math.min(30_000, 500 * 2 ** Math.min(attempts, 6)));
    set("reconnecting", detail);
  };

  connect();

  return {
    get status() {
      return status;
    },
    send(payload) {
      return ready && socket !== null && send(socket, encode({ t: "frame", payload }));
    },
    close() {
      if (stopped) return;
      stopped = true;
      clearTimeout(retry);
      clearTimeout(handshake);
      const ws = socket;
      socket = null;
      ready = false;
      ws?.close(1000, "bye");
      set("idle");
    },
  };
}
