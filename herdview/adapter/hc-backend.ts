/*
 * herdr-core behind the adapter core: the vendored framed client (./hc/connection.ts) over the
 * core's socket, its methods as `rpc`, one shared `events.subscribe` stream, and one attach per
 * (device, terminal) whose credit with the core follows the device's acks.
 */

import { hcSocketPath } from "./discovery.ts";
import { socketTransport } from "./transport.ts";
import { rpcObserver, type RpcObserver } from "./transport.ts";
import { HcConnection, HcError, type HelloInfo } from "./hc/connection.ts";
import type { HcMethod, HcMethods } from "./hc/hc-api.generated.ts";
import { AdapterError, type AttachParams, type AttachStream, type BackendHandler, type EventFields, type Notify } from "./types.ts";

/** Credit kept with the core per attach: hc sends no more than this before the device acks. */
export const ATTACH_CREDIT_BYTES = 256 * 1024;
/** History lines hc replays first on an attach. */
const HISTORY_LINES = 2000;
/** Pause before the shared events stream is opened again after herdr-core ended it. */
const REOPEN_DELAY_MS = 500;

export interface HcBackendOptions {
  socketPath?: string | null;
  log?: (line: string) => void;
  /** E15: hears every RPC this backend sends herdr-core, and whether it was refused. */
  observe?: RpcObserver;
}

interface AttachChannel {
  credit: (bytes: number) => void;
  resize: (cols: number, rows: number) => void;
  write: (payload: Uint8Array | string) => void;
  focus: (focused: boolean) => void;
  close: () => Promise<void>;
}

interface AttachRecord {
  device: string;
  terminal: string;
  stream: AttachStream;
  /** null until hc answered the attach (its first frames may come before that) */
  channel: AttachChannel | null;
  ended: boolean;
}

const keyOf = (device: string, terminal: string): string => `${device}\u0000${terminal}`;

/** hc's JSON reason for a closed stream, as one word for the device. */
function exitOf(reason: Record<string, unknown> | null): string {
  if (!reason) return "closed";
  if (typeof reason["exit_code"] === "number") return `exit ${reason["exit_code"]}`;
  if (typeof reason["reason"] === "string") return reason["reason"];
  return "closed";
}

export class HcBackend implements BackendHandler {
  readonly backend = "hc" as const;
  #connection: HcConnection | null = null;
  #attaches = new Map<string, AttachRecord>();
  #listeners = new Map<string, { notify: Notify; events: string[] }>();
  #subscription: { close: () => Promise<void> } | null = null;
  /** The open in flight, set synchronously so concurrent subscribers share it instead of opening a second stream. */
  #opening: Promise<void> | null = null;
  readonly #socketPath: string | null;
  readonly #log: (line: string) => void;
  readonly #observe: RpcObserver;

  constructor(options: HcBackendOptions = {}) {
    this.#socketPath = options.socketPath === undefined ? hcSocketPath() : options.socketPath;
    this.#log = options.log ?? (() => {});
    this.#observe = options.observe ?? rpcObserver("hc");
  }

  get socketPath(): string | null {
    return this.#socketPath;
  }

  #connect(): HcConnection {
    if (this.#connection) return this.#connection;
    if (this.#socketPath === null) throw new AdapterError("no_socket", "no herdr-core socket found (HC_SOCKET, the runtime dir, or its config.toml)");
    const path = this.#socketPath;
    const backend = this;
    this.#connection = new HcConnection(() => socketTransport(path), {
      onEnd(kind, message) {
        backend.#log(`hc line ended: ${kind} ${message}`);
        backend.#subscription = null;
        for (const [key, record] of backend.#attaches) {
          backend.#attaches.delete(key);
          if (!record.ended) {
            record.ended = true;
            record.stream.end(`connection_lost:${kind}`);
          }
        }
      },
    });
    return this.#connection;
  }

  async status(): Promise<{ online: boolean; detail?: string }> {
    if (this.#socketPath === null) return { online: false, detail: "no socket found" };
    try {
      const hello: HelloInfo = await this.#connect().hello();
      return { online: true, detail: hello.version };
    } catch (error) {
      return { online: false, detail: error instanceof Error ? error.message : String(error) };
    }
  }

  async rpc(method: string, params: Record<string, unknown> | undefined): Promise<unknown> {
    try {
      const result = await this.#connect().call(method as HcMethod, (params ?? {}) as HcMethods[HcMethod]["params"]);
      this.#observe(method);
      return result;
    } catch (error) {
      this.#observe(method, true);
      throw error instanceof HcError ? new AdapterError(error.kind, error.message) : error;
    }
  }

  async subscribe(device: string, events: string[], notify: Notify): Promise<void> {
    this.#listeners.set(device, { notify, events });
    if (this.#subscription) return;
    try {
      await this.#ensureSubscription();
    } catch (error) {
      throw error instanceof HcError ? new AdapterError(error.kind, error.message) : error;
    }
  }

  /** One events stream at a time: every caller while an open is in flight waits on that same open. */
  #ensureSubscription(): Promise<void> {
    this.#opening ??= this.#openSubscription().finally(() => {
      this.#opening = null;
    });
    return this.#opening;
  }

  /** The stream ended on its own: open it again; when that finally fails, every listener is told. */
  #reopenSubscription(): void {
    this.#ensureSubscription().catch((error: unknown) => this.#failListeners(error));
  }

  #failListeners(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.#log(`hc events stream could not be reopened: ${message}`);
    // the next subscribe() opens the stream again; until then the devices know their events stopped
    // devices get a fixed message: the raw error can name host paths (`connect ENOENT <path>`)
    for (const [device, { notify }] of this.#listeners) {
      this.#notify(device, notify, { type: "subscribe_failed", data: { message: "herdr-core events stream unavailable" } });
    }
  }

  async #openSubscription(): Promise<void> {
    const backend = this;
    for (let attempt = 0; ; attempt++) {
      try {
        const decoder = new TextDecoder("utf-8");
        let lineBuffer = "";
        // a close only touches the shared subscription while this stream is still the one it names
        const subscription: { close: () => Promise<void> } = { close: () => Promise.resolve() };
        let ended = false;
        const { channel } = await this.#connect().open(
          "events.subscribe",
          {},
          {
            credit: "auto",
            onData(bytes) {
              lineBuffer += decoder.decode(bytes, { stream: true });
              const nl = lineBuffer.lastIndexOf("\n");
              if (nl < 0) return;
              const complete = lineBuffer.slice(0, nl);
              lineBuffer = lineBuffer.slice(nl + 1);
              backend.#onEventText(complete);
            },
            onClose() {
              ended = true;
              const tail = lineBuffer + decoder.decode();
              lineBuffer = "";
              if (tail.trim() !== "") backend.#onEventText(tail);
              if (backend.#subscription !== subscription) return;
              backend.#subscription = null;
              if (backend.#listeners.size > 0) setTimeout(() => backend.#reopenSubscription(), REOPEN_DELAY_MS);
            },
          },
        );
        // the stream may have ended while its open reply was on the way: retry instead of keeping it
        if (ended) throw new HcError("closed", "the events stream ended while opening");
        subscription.close = () => channel.close();
        this.#subscription = subscription;
        return;
      } catch (error) {
        if (attempt >= 5) throw error;
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
  }

  /** One listener's failure stays with that listener: the others and the shared stream go on. */
  #notify(device: string, notify: Notify, fields: EventFields): void {
    try {
      notify(fields);
    } catch (error) {
      this.#log(`hc event for ${device} not delivered: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** The events stream's bytes: one JSON-RPC notification a line, its params the event. */
  #onEventText(text: string): void {
    for (const line of text.split("\n")) {
      if (line.trim() === "") continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(line) as Record<string, unknown>;
      } catch {
        continue;
      }
      const params = (typeof parsed["params"] === "object" && parsed["params"] !== null ? parsed["params"] : parsed) as Record<string, unknown>;
      const type = typeof params["type"] === "string" ? params["type"] : typeof parsed["method"] === "string" ? parsed["method"] : "event";
      for (const [device, { notify, events }] of this.#listeners) {
        if (events.length === 0 || events.includes(type)) {
          this.#notify(device, notify, {
            type,
            ...(typeof params["terminal"] === "string" ? { terminal: params["terminal"] } : {}),
            ...(typeof params["machine"] === "string" ? { machine: params["machine"] } : {}),
            data: params["data"] ?? params,
          });
        }
      }
    }
  }

  unsubscribe(device: string): void {
    this.#listeners.delete(device);
    if (this.#listeners.size === 0 && this.#subscription) {
      const subscription = this.#subscription;
      this.#subscription = null;
      void subscription.close();
    }
  }

  async openAttach(device: string, params: AttachParams, stream: AttachStream): Promise<void> {
    const key = keyOf(device, params.terminal);
    if (this.#attaches.has(key)) await this.closeAttach(device, params.terminal);
    const backend = this;
    // hc may send a stream's first frames before its reply: the record exists, with no channel yet
    const record: AttachRecord = { device, terminal: params.terminal, stream, channel: null, ended: false };
    this.#attaches.set(key, record);
    try {
      const { channel } = await this.#connect().open(
        "terminal.attach",
        {
          terminal: params.terminal,
          cols: params.cols,
          rows: params.rows,
          history: params.history ?? HISTORY_LINES,
          observe: params.observe,
          resize_notifications: true,
          caller: "herdview",
        },
        {
          credit: "manual",
          onData: (bytes) => {
            if (!record.ended) record.stream.push(bytes);
          },
          onClose: (reason) => {
            if (record.ended) return;
            record.ended = true;
            backend.#attaches.delete(key);
            record.stream.end(exitOf(reason));
          },
        },
      );
      record.channel = channel;
      if (record.ended) {
        // the stream closed while the reply was on its way
        await channel.close();
        return;
      }
      channel.credit(ATTACH_CREDIT_BYTES);
    } catch (error) {
      // a stale failure must not unregister a newer attach that took this key meanwhile
      if (this.#attaches.get(key) === record) this.#attaches.delete(key);
      record.ended = true;
      throw error instanceof HcError ? new AdapterError(error.kind, error.message) : error;
    }
  }

  #live(device: string, terminal: string): AttachRecord | undefined {
    const record = this.#attaches.get(keyOf(device, terminal));
    return record && !record.ended ? record : undefined;
  }

  async closeAttach(device: string, terminal: string): Promise<void> {
    const key = keyOf(device, terminal);
    const record = this.#attaches.get(key);
    if (!record) return;
    this.#attaches.delete(key);
    record.ended = true;
    await (record.channel?.close() ?? Promise.resolve());
  }

  resizeAttach(device: string, terminal: string, cols: number, rows: number): void {
    this.#live(device, terminal)?.channel?.resize(cols, rows);
  }

  inputAttach(device: string, terminal: string, bytes: Uint8Array): void {
    this.#live(device, terminal)?.channel?.write(bytes);
  }

  focusAttach(device: string, terminal: string, focused: boolean): void {
    this.#live(device, terminal)?.channel?.focus(focused);
  }

  /** Credit the core again for `bytes` the device wrote on this attach. */
  creditAttach(device: string, terminal: string, bytes: number): void {
    this.#live(device, terminal)?.channel?.credit(bytes);
  }

  dropDevice(device: string): void {
    this.unsubscribe(device);
    for (const [key, record] of this.#attaches) {
      if (record.device === device) {
        this.#attaches.delete(key);
        record.ended = true;
        void (record.channel?.close() ?? Promise.resolve());
      }
    }
  }

  close(): void {
    this.#connection?.close();
    this.#connection = null;
  }
}
