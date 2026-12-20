/*
 * The adapter core: one Herdview host, any number of devices, the backends behind it.
 *
 * The gate calls `handle` with a device's opaque payload and the device's scope; the core checks
 * the `hv` version, the allow-list and the scope, routes to a backend, and paces everything it
 * starts towards the gate's limits (events, attach data). An attach is pumped at the device's
 * pace: chunks leave in order, at most `windowBytes` unacknowledged, and the core's credit with
 * herdr-core follows the device's acks. `hello` says what is behind and at what scope.
 *
 * The core serves the local bridge (server/main.ts) and the operator window. Until 2026-12-20 it also
 * served herdgate's host agent (`src/host/herdview.ts`, gone with Herdview v1). It has no socket of its own and no dependency but its
 * backends, so the tests run it over fakes.
 */

import { Buffer } from "node:buffer";
import { createPresence, type PresenceTable } from "./presence.ts";
import type { AttentionWatch } from "./attention-watch.ts";
import type { AdapterPayload, AttachOpen, Backend, DevicePayload, Hello, Rpc } from "../src/lib/protocol/hv.ts";
import { HV, LIMITS, classify, decodeBase64, frame, isDevicePayload } from "../src/lib/protocol/hv.ts";
import { encode, type Scope } from "../src/lib/protocol/envelope.ts";
import { SampleRing } from "../src/lib/protocol/health.ts";
import { Outbox, Pacer, type AdapterPayloadLike } from "./pacer.ts";
import { devicePrefix, healthPayload, recordProbe, rpcKey, samplesFor, statusKey } from "./health.ts";
import { AdapterError, type BackendHandler, type FrameGrid } from "./types.ts";

/** Attaches one device may hold open: the TUI backend's own cap, enforced here first. */
export const MAX_ATTACHES_PER_DEVICE = 24;
/** rpcs one device may have waiting on backends; the next is answered `busy` at once. */
export const MAX_RPC_IN_FLIGHT = 32;
/** Scrollback lines an attach may ask a backend for; a device cannot ask for more. */
export const MAX_HISTORY_LINES = 10_000;
/** What a device is told of a failure it cannot act on; the detail stays in the local log. */
const BACKEND_ERROR_MESSAGE = "the backend failed; the detail is in the herdview log";

export interface CoreOptions {
  backends: readonly BackendHandler[];
  /** learn-orca-paseo-3 ticket 03: the presence table and the watcher behind `presence.heartbeat` / `attention.notify`. */
  attention?: { readonly presence: PresenceTable; readonly watch: AttentionWatch };
  log?: (line: string) => void;
  /** The gate closes a socket past LIMITS; the core keeps under it. */
  msgPerS?: number;
  burst?: number;
  /** Unacknowledged attach bytes a device may have in flight, and the largest chunk it receives. */
  windowBytes?: number;
  chunkBytes?: number;
  /** How long output waits to be coalesced into one chunk. */
  tickMs?: number;
  /** How long `hello` waits for each backend to say whether it is online. */
  statusMs?: number;
}

import { SEARCH_METHOD } from "../src/lib/protocol/transcript-search.ts";

export interface DeviceChannel {
  device: string;
  scope: Scope;
  send: (payload: AdapterPayload) => void;
  /**
   * Internal, set by the transport only: true when the caller is a local loopback bridge or a validated
   * operator lease (server/bridge.ts). Never read from a payload. `transcript.search` refuses without it —
   * a snippet never travels through the Gate, at any scope.
   */
  localSearch?: boolean;
}

interface DeviceState extends DeviceChannel {
  outbox: Outbox;
  pumps: Map<string, Pump>;
  attachOps: Map<string, Promise<void>>;
  rpcInFlight: number;
}

type AttachTarget = Pick<AttachOpen, "terminal" | "streamId">;

class Pump {
  backendStarted = false;
  backend: BackendHandler | undefined;
  readonly target: AttachTarget;
  private seq = 0;
  private readonly outbox: Outbox;
  private readonly windowBytes: number;
  private readonly chunkBytes: number;
  private readonly tickMs: number;
  /** the device wrote `bytes` of this attach: the backend may let the core have that much more */
  private readonly acknowledged: (bytes: number) => void;
  private acked = -1;
  private sizes = new Map<number, number>();
  /** output waiting for a chunk, each with the grid it was drawn for (frames without one share `undefined`) */
  private parts: { bytes: Uint8Array; grid?: FrameGrid }[] = [];
  private buffered = 0;
  private inFlight = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** when the last chunk left (performance.now), so the tick throttles a burst from its leading edge */
  private lastFlush = -Infinity;
  private ended = false;

  constructor(device: string, target: AttachTarget, outbox: Outbox, windowBytes: number, chunkBytes: number, tickMs: number, acknowledged: (bytes: number) => void) {
    this.target = target;
    this.outbox = outbox;
    this.windowBytes = windowBytes;
    // Count the actual JSON/UTF-8 overhead (including escaped terminal IDs), reserving
    // enough digits for any safe sequence number and rounding down to whole base64 groups.
    const seq = Number.MAX_SAFE_INTEGER;
    const payload = { hv: HV, kind: "attach.data", ...target, seq, chunk: "" } as const;
    const overhead = Math.max(
      Buffer.byteLength(frame(payload)),
      Buffer.byteLength(encode({ t: "frame", device, payload })), // host → Gate
      Buffer.byteLength(encode({ t: "frame", payload, seq })), // Gate → browser (room sequence)
    );
    this.chunkBytes = Math.min(chunkBytes, 3 * Math.floor((LIMITS.frameBytes - overhead) / 4));
    this.tickMs = tickMs;
    this.acknowledged = acknowledged;
  }

  get canSend(): boolean {
    return this.chunkBytes > 0;
  }

  push(bytes: Uint8Array, grid?: FrameGrid): void {
    if (this.ended || bytes.length === 0) return;
    this.parts.push({ bytes, grid });
    this.buffered += bytes.length;
    // An idle pump (nothing in flight) flushes at once: an interactive echo must not wait for the coalescing
    // tick. While a chunk is in flight the tick batches a burst, counted from the last chunk that left: the
    // client gathers its acks for up to 100 ms (ACK_COALESCE_MS), so a keystroke's echo after a pause nearly
    // always finds a chunk unacknowledged, and a full tick then made every key wait (measured: 49 ms a key,
    // against 14 ms with per-chunk acks). At most one chunk per tick still leaves while the device lags.
    if (this.timer === undefined && this.inFlight < this.windowBytes) {
      const wait = this.inFlight > 0 ? Math.max(0, this.lastFlush + this.tickMs - performance.now()) : 0;
      this.timer = setTimeout(this.flush, wait);
    }
  }

  /** The device wrote everything up to `seq`. */
  ack(seq: number): void {
    if (this.ended || !Number.isSafeInteger(seq) || seq <= this.acked || seq >= this.seq) return;
    let bytes = 0;
    for (let n = this.acked + 1; n <= seq; n++) {
      const size = this.sizes.get(n);
      if (size === undefined) break;
      bytes += size;
      this.sizes.delete(n);
      this.acked = n;
    }
    this.inFlight -= bytes;
    if (bytes > 0) this.acknowledged(bytes);
    if (!this.ended && this.buffered > 0 && this.timer === undefined) this.timer = setTimeout(this.flush, 0);
  }

  end(reason: string): void {
    if (this.ended) return;
    this.ended = true;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.parts.length = 0;
    this.sizes.clear();
    this.buffered = this.inFlight = 0;
    this.outbox.push({ hv: HV, kind: "attach.end", ...this.target, reason });
  }

  private flush = (): void => {
    this.timer = undefined;
    const length = Math.min(this.buffered, this.chunkBytes, this.windowBytes - this.inFlight);
    if (this.ended || length <= 0) return; // waits for the device's ack when the window is full
    const bytes = Buffer.allocUnsafe(length);
    // A chunk carries one grid: bytes drawn for another one wait for the next chunk, so the device can tell.
    const gridKey = (grid?: FrameGrid): string => (grid ? `${grid.cols}x${grid.rows}` : "");
    const grid = this.parts[0]!.grid;
    const key = gridKey(grid);
    const same = (): boolean => this.parts[0] !== undefined && gridKey(this.parts[0]!.grid) === key;
    let sent = 0;
    for (; sent < length && same();) {
      const head = this.parts[0]!;
      const count = Math.min(head.bytes.length, length - sent);
      bytes.set(head.bytes.subarray(0, count), sent);
      sent += count;
      if (count === head.bytes.length) this.parts.shift();
      else this.parts[0] = { bytes: head.bytes.subarray(count), grid: head.grid };
    }
    this.buffered -= sent;
    this.inFlight += sent;
    this.lastFlush = performance.now();
    const seq = this.seq++;
    this.sizes.set(seq, sent);
    this.outbox.push({ hv: HV, kind: "attach.data", ...this.target, seq, chunk: bytes.toString("base64", 0, sent), ...(grid ? { grid: [grid.cols, grid.rows] as [number, number] } : {}) });
    if (!this.ended && this.buffered > 0 && this.inFlight < this.windowBytes && this.timer === undefined) this.timer = setTimeout(this.flush, 0);
  };
}

async function withTimeout<T>(run: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([run, new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), ms); })]);
  } finally {
    clearTimeout(timer);
  }
}

const positiveBytes = (value: number | undefined, fallback: number): number =>
  value !== undefined && Number.isSafeInteger(value) && value > 0 ? value : fallback;

/** The hc methods whose answers carry each terminal's `argv`, which may hold secrets such as `--token=`. */
const ARGV_METHODS: ReadonlySet<string> = new Set(["terminal.list", "terminal.get"]);

/** A read device sees each terminal's program (argv[0]), never the arguments that may carry a secret. */
function redactArgv(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactArgv);
  if (typeof value !== "object" || value === null) return value;
  const out: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(value)) {
    out[key] = key === "argv" && Array.isArray(inner) ? inner.slice(0, 1) : redactArgv(inner);
  }
  return out;
}

/** Ticket 03: the device's heartbeat, answered by the core itself; and the server's own event to one device. */
export const PRESENCE_METHOD = "presence.heartbeat";
export const ATTENTION_NOTIFY_TYPE = "attention.notify";

/** An `on` naming another machine is a remote target: only an act device may point the core there. */
const isRemoteTarget = (params: Record<string, unknown> | undefined): boolean => params?.["on"] !== undefined && params["on"] !== null;

/** A usable history request, at most MAX_HISTORY_LINES; NaN, negatives and fractions mean "the backend's default". */
const clampHistory = (history: number | undefined): number | undefined =>
  typeof history === "number" && Number.isSafeInteger(history) && history >= 0 ? Math.min(history, MAX_HISTORY_LINES) : undefined;

export class HerdviewCore {
  readonly #backends = new Map<Backend, BackendHandler>();
  readonly #devices = new Map<string, DeviceState>();
  /** What this adapter measured of its own probes, by device key (O8 §1); `dropDevice` forgets a device's keys. */
  readonly #health = new SampleRing();
  readonly #log: (line: string) => void;
  readonly #msgPerS: number;
  readonly #burst: number;
  readonly #windowBytes: number;
  readonly #chunkBytes: number;
  readonly #tickMs: number;
  readonly #statusMs: number;
  readonly #attention: { readonly presence: PresenceTable; readonly watch: AttentionWatch } | null;

  constructor(options: CoreOptions) {
    for (const backend of options.backends) this.#backends.set(backend.backend, backend);
    this.#attention = options.attention ?? null;
    this.#attention?.watch.start();
    this.#log = options.log ?? (() => {});
    this.#msgPerS = options.msgPerS ?? Math.max(1, LIMITS.msgPerS - 10);
    this.#burst = options.burst ?? Math.max(1, LIMITS.burst - 20);
    this.#windowBytes = positiveBytes(options.windowBytes, 1024 * 1024);
    this.#chunkBytes = positiveBytes(options.chunkBytes, 192 * 1024);
    this.#tickMs = options.tickMs ?? 40;
    this.#statusMs = options.statusMs ?? 1500;
  }

  /**
   * What is behind this host, asked when a device says hello. For a device (`device`), the status
   * round trips are filed as `backend.status` probes and the hello carries its samples (O8 §3, the
   * connection-time fragment); the bridge's own status call passes none and gets the same hello as before.
   */
  async hello(scope: Scope, device?: string): Promise<Hello> {
    const backends = await Promise.all(
      [...this.#backends.values()].map(async (backend) => {
        const t0 = performance.now();
        try {
          const status = await withTimeout(backend.status(), this.#statusMs, { online: false, detail: "no answer" });
          if (device) recordProbe(this.#health, statusKey(device, backend.backend), t0, performance.now(), Date.now(), status.online === false);
          return { backend: backend.backend, ...status };
        } catch {
          if (device) recordProbe(this.#health, statusKey(device, backend.backend), t0, performance.now(), Date.now(), true);
          return { backend: backend.backend, online: false, detail: "status unavailable" };
        }
      }),
    );
    const hello: Hello = { hv: HV, kind: "hello", scope, backends, limits: LIMITS, attachStreamIds: true, attachReady: true, ...(this.#attention ? { attention: true as const } : {}) };
    return device ? { ...hello, health: this.#healthSamples(device) } : hello;
  }

  #healthSamples(device: string): NonNullable<Hello["health"]> {
    return samplesFor(this.#health, device, { now: Date.now(), queueDepth: this.#devices.get(device)?.outbox.pending ?? 0 });
  }

  /** One payload from a device. Invalid payloads are answered with `error`, never thrown. */
  handle(channel: DeviceChannel, payload: unknown): void {
    const state = this.#state(channel);
    if (!isDevicePayload(payload)) {
      state.send({ hv: HV, kind: "error", message: "not a herdview payload", ...(typeof payload === "object" && payload !== null && typeof (payload as { id?: unknown }).id === "string" ? { id: (payload as { id: string }).id } : {}) });
      return;
    }
    this.#log(`${channel.device} ${payload.kind}${payload.kind === "rpc" ? ` ${payload.backend} ${payload.method}` : ""}`);
    switch (payload.kind) {
      case "hello.ask":
        void this.hello(state.scope, state.device).then((hello) => {
          if (this.#devices.get(state.device) === state) state.send(hello);
        });
        return;
      case "health.ask":
        // O8 §3: a purposeful read, at any scope — no backend is touched, only what was already measured.
        state.send(healthPayload(this.#healthSamples(state.device)));
        return;
      case "rpc":
        // ticket 03: the heartbeat is answered here, bound to this socket; no backend is touched
        if ((payload.method as string) === PRESENCE_METHOD && this.#attention) {
          const reply = this.#attention.presence.heartbeat(state.device, payload.params);
          if (reply.ok) this.#attention.watch.seen(this.#attention.presence.get(state.device)?.seen ?? []);
          state.send(reply.ok
            ? { hv: HV, kind: "rpc.result", id: payload.id, ok: true, result: { ok: true, seen: reply.seen } }
            : { hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code: "invalid_params", message: reply.error, backend: payload.backend } });
          return;
        }
        if (state.rpcInFlight >= MAX_RPC_IN_FLIGHT) {
          state.send({ hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code: "busy", message: "too many requests in flight; retry", backend: payload.backend } });
          return;
        }
        state.rpcInFlight += 1;
        void this.#rpc(state, payload).finally(() => { state.rpcInFlight -= 1; });
        return;
      case "subscribe":
        void this.#subscribe(state, payload.backend, payload.events ?? []);
        return;
      case "unsubscribe":
        this.#backends.get(payload.backend)?.unsubscribe(state.device);
        return;
      case "attach.open":
        this.#attachOpen(state, payload);
        return;
      default:
        this.#attachControl(state, payload);
        return;
    }
  }

  /** The device left the room: its subscriptions and attaches go with it. */
  /** Ticket 03: one client's `attention.notify` (the plan's verdict is already in `data.shouldNotify`). */
  notifyDevice(device: string, data: unknown): boolean {
    const state = this.#devices.get(device);
    if (!state) return false;
    state.outbox.push({ hv: HV, kind: "event", backend: "tui", type: ATTENTION_NOTIFY_TYPE, data } as AdapterPayloadLike);
    return true;
  }

  /** The presence and the watcher (ticket 03), for the process that wires them; null when the core runs without. */
  attention(): { readonly presence: PresenceTable; readonly watch: AttentionWatch } | null {
    return this.#attention;
  }

  dropDevice(device: string): void {
    const state = this.#devices.get(device);
    this.#devices.delete(device);
    this.#attention?.presence.forget(device);
    this.#health.forget(devicePrefix(device));
    if (!state) return;
    for (const pump of state.pumps.values()) pump.end("device_left");
    state.pumps.clear();
    state.attachOps.clear();
    state.outbox.clear();
    for (const backend of this.#backends.values()) backend.dropDevice(device);
  }

  close(): void {
    this.#attention?.watch.stop();
    for (const device of [...this.#devices.keys()]) this.dropDevice(device);
    for (const backend of this.#backends.values()) {
      backend.dropDevice("*");
      backend.close?.();
    }
  }

  #state(channel: DeviceChannel): DeviceState {
    let state = this.#devices.get(channel.device);
    if (!state) {
      state = { ...channel, outbox: new Outbox(channel.send as (payload: AdapterPayloadLike) => void, new Pacer(this.#msgPerS, this.#burst)), pumps: new Map(), attachOps: new Map(), rpcInFlight: 0 };
      this.#devices.set(channel.device, state);
    } else {
      state.scope = channel.scope;
      state.send = channel.send;
      state.localSearch = channel.localSearch === true;
      state.outbox.reattach(channel.send as (payload: AdapterPayloadLike) => void);
    }
    return state;
  }

  #attachControl(state: DeviceState, payload: Exclude<DevicePayload, { kind: "hello.ask" | "health.ask" | "rpc" | "subscribe" | "unsubscribe" | "attach.open" }>): void {
    const { terminal, streamId } = payload;
    const pump = state.pumps.get(terminal);
    if (pump?.target.streamId !== streamId) return;
    if (state.scope === "read" && (payload.kind === "attach.input" || payload.kind === "attach.focus" || payload.kind === "attach.scroll")) {
      // Keep the legacy error reply for untagged writes with no current stream.
      if (!this.#attachClose(state, terminal, "act_required")) state.send({ hv: HV, kind: "attach.end", terminal, reason: "act_required" });
      return;
    }
    if (!pump) return;
    if (payload.kind === "attach.close") {
      this.#attachClose(state, terminal, "closed_by_device");
      return;
    }
    if (payload.kind === "attach.ack") {
      pump.ack(payload.seq);
      return;
    }
    // Before the act gate: the screen is asked for, not changed, so a device that only watches may ask.
    if (payload.kind === "attach.repaint") {
      pump.backend?.repaintAttach?.(state.device, terminal);
      return;
    }
    // The new pump can be visible before the backend releases the old terminal handle.
    if (state.scope !== "act" || !pump.backendStarted) return;
    const backend = pump.backend;
    switch (payload.kind) {
      case "attach.resize": backend?.resizeAttach?.(state.device, terminal, payload.cols, payload.rows); return;
      case "attach.scroll": backend?.scrollAttach?.(state.device, terminal, payload); return;
      case "attach.focus": backend?.focusAttach?.(state.device, terminal, payload.focused); return;
      case "attach.input": {
        let bytes: Uint8Array;
        try {
          if (typeof payload.data !== "string") throw new TypeError("expected base64");
          bytes = decodeBase64(payload.data);
        } catch {
          state.send({ hv: HV, kind: "error", message: "invalid attach input" });
          return;
        }
        backend?.inputAttach?.(state.device, terminal, bytes);
      }
    }
  }

  async #rpc(state: DeviceState, payload: Rpc): Promise<void> {
    const reply = (result: Extract<AdapterPayload, { kind: "rpc.result" }>): void => {
      if (this.#devices.get(state.device) === state) state.send(result);
    };
    const backend = this.#backends.get(payload.backend);
    if (!backend) return void reply({ hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code: "backend_unavailable", backend: payload.backend } });
    const sort = classify(payload.backend, payload.method);
    if (sort === "unknown") return void reply({ hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code: "unknown_method", message: payload.method, backend: payload.backend } });
    if (sort === "write" && state.scope !== "act") return void reply({ hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code: "act_required", message: `${payload.method} needs scope act`, backend: payload.backend } });
    if (state.scope === "read" && isRemoteTarget(payload.params)) return void reply({ hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code: "act_required", message: `${payload.method} with a remote machine needs scope act`, backend: payload.backend } });
    // No snippet leaves this machine through the Gate: search runs only on a local loopback bridge or a
    // validated operator lease (`localSearch`, set by the transport, never by the device). Default deny.
    if (payload.method === SEARCH_METHOD && state.localSearch !== true) {
      return void reply({ hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code: "search_local_only", message: "Search runs here, not through the gate.", backend: payload.backend } });
    }
    const t0 = performance.now();
    let answered = false;
    try {
      const raw = await backend.rpc(payload.method, payload.params, state.scope);
      const t1 = performance.now();
      answered = true;
      const result = state.scope === "read" && payload.backend === "hc" && ARGV_METHODS.has(payload.method) ? redactArgv(raw) : raw;
      const ok: Extract<AdapterPayload, { kind: "rpc.result" }> = { hv: HV, kind: "rpc.result", id: payload.id, ok: true, result };
      // Rule 8: measure the reply as the frame it travels in, on every leg, before any transport
      // sees it — the gate closes a socket on an oversized frame and the local bridge would pass
      // one oversized. The three wrappers are bridge→browser, host→Gate (`device`) and Gate→browser
      // (`seq`, as many digits as a safe sequence number ever needs).
      const bytes = Math.max(
        Buffer.byteLength(frame(ok)),
        Buffer.byteLength(encode({ t: "frame", device: state.device, payload: ok })),
        Buffer.byteLength(encode({ t: "frame", payload: ok, seq: Number.MAX_SAFE_INTEGER })),
      );
      if (bytes > LIMITS.frameBytes) {
        this.#log(`${state.device} rpc ${payload.backend} ${payload.method} refused: frame_too_large (${bytes} bytes)`);
        return void reply({ hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code: "frame_too_large", message: `the ${payload.method} reply would be ${bytes} bytes, over the ${LIMITS.frameBytes}-byte frame limit; ask for less`, backend: payload.backend } });
      }
      // O8 §1: only a round trip the backend answered counts; the adapter's own refusals above never reach it.
      recordProbe(this.#health, rpcKey(state.device, payload.backend, payload.method), t0, t1, Date.now(), false);
      reply(ok);
    } catch (error) {
      // Only a backend that threw counts as failed (answered stays false); a reply this adapter itself failed to build does not.
      if (!answered) recordProbe(this.#health, rpcKey(state.device, payload.backend, payload.method), t0, performance.now(), Date.now(), true);
      const { code, message } = this.#publicError(state.device, `${payload.backend} ${payload.method}`, error);
      reply({ hv: HV, kind: "rpc.result", id: payload.id, ok: false, error: { code, message, backend: payload.backend } });
    }
  }

  async #subscribe(state: DeviceState, backend: Backend, events: string[]): Promise<void> {
    const handler = this.#backends.get(backend);
    if (!handler) {
      state.outbox.push({ hv: HV, kind: "event", backend, type: "subscribe_failed", data: { message: "backend unavailable" } });
      return;
    }
    try {
      if (!Array.isArray(events) || !events.every((event) => typeof event === "string")) throw new TypeError("invalid event list");
      await handler.subscribe(state.device, events, (fields) => {
        if (this.#devices.get(state.device) !== state) return;
        const shown = state.scope === "read" && backend === "hc" ? (redactArgv(fields) as typeof fields) : fields;
        state.outbox.push({ hv: HV, kind: "event", backend, ...shown } as AdapterPayloadLike);
      });
    } catch (error) {
      const { message } = this.#publicError(state.device, `${backend} subscribe`, error);
      if (this.#devices.get(state.device) === state) state.outbox.push({ hv: HV, kind: "event", backend, type: "subscribe_failed", data: { message } });
    }
  }

  /**
   * What a device may read of a failure: an adapter's own code and message, or a generic
   * `backend_error`. The raw error (host paths, env names) goes to the local log only.
   */
  #publicError(device: string, context: string, error: unknown): { code: string; message: string } {
    if (error instanceof AdapterError) return { code: error.code, message: error.message };
    this.#log(`${device} ${context} failed: ${error instanceof Error ? error.message : String(error)}`);
    return { code: "backend_error", message: BACKEND_ERROR_MESSAGE };
  }

  #attachClose(state: DeviceState, terminal: string, reason: string): boolean {
    const pump = state.pumps.get(terminal);
    if (!pump) return false;
    state.pumps.delete(terminal);
    pump.end(reason);
    this.#queueAttach(state, terminal, async () => {
      await pump.backend?.closeAttach?.(state.device, terminal);
    });
    return true;
  }

  // Backend handles are keyed by (device, terminal). Never let an older open/close
  // finish against the same key after a replacement starts, or open after a drop.
  #queueAttach(state: DeviceState, terminal: string, work: () => Promise<void>): void {
    const run = async (): Promise<void> => {
      if (this.#devices.get(state.device) === state) await work();
    };
    const prior = state.attachOps.get(terminal);
    const next = (prior ? prior.then(run) : run()).catch(() => this.#log(`${state.device} attach cleanup failed`));
    state.attachOps.set(terminal, next);
    void next.then(() => {
      if (state.attachOps.get(terminal) === next) state.attachOps.delete(terminal);
    });
  }

  #attachOpen(state: DeviceState, payload: AttachOpen): void {
    const { terminal, streamId } = payload;
    const target: AttachTarget = streamId === undefined ? { terminal } : { terminal, streamId };
    if (payload.backend === "tui" && (state.scope !== "act" || !streamId || !/^tui:w[0-9A-Za-z]+:p[0-9A-Za-z]+$/.test(terminal))) {
      state.send({ hv: HV, kind: "attach.end", ...target, reason: "native_pane_unavailable" });
      return;
    }
    const backend = this.#backends.get(payload.backend);
    if (!backend?.openAttach) {
      state.send({ hv: HV, kind: "attach.end", ...target, reason: "backend_unavailable" });
      return;
    }
    const previous = state.pumps.get(terminal);
    if (streamId !== undefined && previous?.target.streamId === streamId) return; // duplicate open, not a replacement
    // A replacement keeps the count; a new terminal past the cap is refused before any backend work.
    if (!previous && state.pumps.size >= MAX_ATTACHES_PER_DEVICE) {
      state.send({ hv: HV, kind: "attach.end", ...target, reason: "too_many_attaches" });
      return;
    }
    const pump = new Pump(state.device, target, state.outbox, this.#windowBytes, this.#chunkBytes, this.#tickMs, (bytes) => backend.creditAttach?.(state.device, terminal, bytes));
    pump.backend = backend;
    // An ID this large leaves no room for even one group of base64 bytes.
    if (!pump.canSend) {
      state.send({ hv: HV, kind: "error", message: "attach terminal identifier is too large" });
      return;
    }
    const owns = (): boolean => this.#devices.get(state.device) === state && state.pumps.get(terminal) === pump;
    const end = (reason: string): void => {
      if (!owns()) return;
      state.pumps.delete(terminal);
      pump.end(reason);
    };
    state.pumps.set(terminal, pump);
    previous?.end("reopened");
    this.#queueAttach(state, terminal, async () => {
      try {
        if (previous) await previous.backend?.closeAttach?.(state.device, terminal);
        if (!owns()) return; // close, drop or another open won while waiting
        // a `read` device watches: it never takes the terminal's size or focus
        await backend.openAttach?.(state.device, { terminal, cols: payload.cols, rows: payload.rows, history: clampHistory(payload.history), observe: state.scope !== "act" || payload.observe === true }, {
          push: (bytes, grid) => pump.push(bytes, grid), end, acknowledge: () => {} /* the pump's own accounting drives the credit */,
          // A Herdr TUI pane reports who owns its size; the device shows it and tells the user why a lease was refused.
          lease: (mode, reason) => { if (owns()) state.outbox.push({ hv: HV, kind: "attach.lease", ...target, state: mode, ...(reason ? { reason } : {}) }); },
        });
        if (!owns()) return;
        pump.backendStarted = true;
        if (payload.notifyReady === true) state.outbox.push({ hv: HV, kind: "attach.ready", ...target });
      } catch (error) {
        const { code, message } = this.#publicError(state.device, `attach ${terminal}`, error);
        end(error instanceof AdapterError ? `${code}: ${message}` : code);
      }
    });
  }
}
