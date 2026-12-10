import { randomUUID } from "node:crypto";
import { createConnection } from "node:net";

/** An error answer from a Herdr server: its `error.code` and `message`, verbatim. */
export class RpcError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "RpcError";
    this.code = code;
  }
}

/**
 * A Herdr TUI server's socket API: newline-delimited JSON over a local socket (herdr 0.9.5).
 *
 * One request per connection: the server closes the socket after each answer, and only an
 * `events.subscribe` connection stays open (a second subscribe on it is ignored), so every call
 * opens its own line and a subscription holds one of its own. Each pushed line is handed to
 * `onEvent` as parsed; `onLost` hears when the server said `events_lost` and closed, after which
 * the caller subscribes again and treats its cache as stale.
 */
export class NdjsonClient {
  readonly path: string;
  private readonly timeoutMs: number;

  constructor(path: string, timeoutMs = 10_000) {
    this.path = path;
    this.timeoutMs = timeoutMs;
  }

  request<T = unknown>(method: string, params: Record<string, unknown> | undefined, timeoutMs = this.timeoutMs): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const id = randomUUID();
      const socket = createConnection(this.path);
      socket.setEncoding("utf8");
      let buffer = "";
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new RpcError("timeout", `${method}: no answer in ${timeoutMs} ms`));
      }, timeoutMs);
      const settle = (run: () => void) => {
        clearTimeout(timer);
        socket.end();
        run();
      };
      socket.once("connect", () => socket.write(`${JSON.stringify({ id, method, params: params ?? {} })}\n`));
      socket.on("data", (chunk: string) => {
        buffer += chunk;
        for (let nl = buffer.indexOf("\n"); nl >= 0; nl = buffer.indexOf("\n")) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (line.trim() === "") continue;
          let message: Record<string, unknown>;
          try {
            message = JSON.parse(line) as Record<string, unknown>;
          } catch {
            continue;
          }
          if (message["id"] !== id) continue;
          const error = message["error"];
          if (typeof error === "object" && error !== null) {
            const { code, message: text } = error as { code?: string; message?: string };
            settle(() => reject(new RpcError(code ?? "error", text ?? method)));
          } else {
            settle(() => resolve(message["result"] as T));
          }
          return;
        }
      });
      socket.once("error", (error) => settle(() => reject(error)));
    });
  }

  /**
   * Holds a subscription open. Resolves once the server acknowledged it. The returned function
   * ends it; the server closes the connection when the device goes.
   */
  subscribe(
    entries: Array<Record<string, unknown>>,
    onEvent: (event: Record<string, unknown>) => void,
    onLost: (error: RpcError) => void,
    onSubscribed: () => void = () => {},
    timeoutMs = this.timeoutMs,
  ): () => void {
    const id = randomUUID();
    const socket = createConnection(this.path);
    socket.setEncoding("utf8");
    let buffer = "";
    let acknowledged = false;
    // A socket can end with an error and then a close, and a stop the caller asked for is no loss:
    // whatever happens, the caller hears at most one loss, and none after its own stop.
    let reported = false;
    let stopped = false;
    const lose = (error: RpcError): void => {
      if (reported || stopped) return;
      reported = true;
      clearTimeout(timer);
      onLost(error);
    };
    const timer = setTimeout(() => {
      if (!acknowledged) {
        socket.destroy();
        lose(new RpcError("timeout", `events.subscribe: no answer in ${timeoutMs} ms`));
      }
    }, timeoutMs);
    socket.once("connect", () => socket.write(`${JSON.stringify({ id, method: "events.subscribe", params: { subscriptions: entries } })}\n`));
    const handle = (line: string): void => {
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(line) as Record<string, unknown>;
      } catch {
        return;
      }
      const error = message["error"];
      if (message["id"] === id && !acknowledged) {
        acknowledged = true;
        clearTimeout(timer);
        if (typeof error === "object" && error !== null) {
          const { code, message: text } = error as { code?: string; message?: string };
          socket.end();
          lose(new RpcError(code ?? "error", text ?? "events.subscribe"));
        } else {
          onSubscribed();
        }
        return;
      }
      if (typeof error === "object" && error !== null && (error as { code?: string }).code === "events_lost") {
        socket.end();
        lose(new RpcError("events_lost", (error as { message?: string }).message ?? "events_lost"));
        return;
      }
      if (acknowledged) onEvent(message);
    };
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      for (let nl = buffer.indexOf("\n"); nl >= 0; nl = buffer.indexOf("\n")) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        if (line.trim() !== "") handle(line);
      }
    });
    // Before the ack and after it alike: a Herdr restart ends the line, and the caller must
    // subscribe again rather than keep a dead subscription.
    socket.on("error", (error) => lose(new RpcError("socket", error.message)));
    socket.on("end", () => lose(new RpcError("closed", "events.subscribe: the server closed the line")));
    socket.on("close", () => lose(new RpcError("closed", "events.subscribe: the server closed the line")));
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket.end();
    };
  }
}
