/* The local bridge WebSocket (also understands a gate envelope followed by hv hello). */
import { encode, decode, HELLO_TIMEOUT_MS, isAdapterPayload, isScope } from "../protocol/index.ts";
import type { AdapterPayload, DevicePayload, Hello } from "../protocol/index.ts";

export type TransportStatus = "idle" | "connecting" | "online" | "reconnecting" | "offline";

/** Retry delays after a close: 150 ms, 500 ms, 1, 2, 4, 8, 16 s; 30 s stays after the table. */
export const RETRY_DELAYS_MS = [150, 500, 1000, 2000, 4000, 8000, 16_000] as const;
const RETRY_MAX_MS = 30_000;

export interface TransportHandlers {
  onStatus(status: TransportStatus, detail?: string): void;
  onHello(hello: Hello): void;
  onPayload(payload: AdapterPayload): void;
}

export interface Transport {
  readonly status: TransportStatus;
  /** The WebSocket extensions negotiated by the socket, when the opener can report them. */
  readonly extensions?: string;
  send(payload: DevicePayload): boolean;
  /** Closes the socket as if the server closed it and reconnects on the retry schedule at once. */
  drop?(reason: string): void;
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
    retry = setTimeout(connect, RETRY_DELAYS_MS[attempts - 1] ?? RETRY_MAX_MS);
    set("reconnecting", detail);
  };
  const drop = (reason: string): void => {
    if (stopped) return;
    clearTimeout(handshake);
    clearTimeout(retry);
    const ws = socket;
    socket = null;
    ready = false;
    try {
      ws?.close();
    } catch {
      /* already gone */
    }
    retryLater(reason);
  };

  connect();

  return {
    get status() {
      return status;
    },
    get extensions() {
      return socket?.extensions ?? "";
    },
    send(payload) {
      return ready && socket !== null && send(socket, encode({ t: "frame", payload }));
    },
    drop,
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
