import { createConnection } from "node:net";
import { Readable } from "node:stream";
import type { HcTransport } from "./hc/connection.ts";

/** A core's socket as the `HcTransport` the vendored framed client takes (Unix socket, or a named pipe's path). */
export function socketTransport(path: string): HcTransport {
  const socket = createConnection(path);
  return {
    readable: Readable.toWeb(socket) as ReadableStream<Uint8Array>,
    write: (bytes) => {
      socket.write(bytes);
    },
    exited: new Promise((resolve) => socket.once("close", resolve)),
    kill: () => socket.destroy(),
  };
}

// ---- E15: how many RPCs went to herdr, by backend and method ----

/**
 * The cheap measurement tool the slice list asks for before any P0 work: an in-memory tally of the
 * RPCs sent to herdr (herdr-core `hc`, a Herdr TUI server `tui`) per backend and method, printed as
 * one line to stderr every 60 s and once more when the process ends, only while
 * `HERDVIEW_RPC_COUNT=1` (`HERDR_RPC_COUNT=1` is accepted as the same switch — both names appear).
 *
 * It adds no RPC, no socket and no file: counts live for the process only. The reporting timer is
 * unref'd, so the switch never keeps a host alive on its own.
 */

export type RpcBackend = "hc" | "tui";
export interface RpcTotal {
  backend: string;
  method: string;
  calls: number;
  failed: number;
}

const RPC_COUNT_ENV = ["HERDVIEW_RPC_COUNT", "HERDR_RPC_COUNT"] as const;

export function rpcCountEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return RPC_COUNT_ENV.some((name) => env[name] === "1");
}

export class RpcCounter {
  readonly #totals = new Map<string, RpcTotal>();

  /** One RPC left the adapter for `backend`; `failed` when the backend answered with an error. */
  count(backend: string, method: string, failed = false): void {
    const key = `${backend}\u0000${method}`;
    const seen = this.#totals.get(key);
    if (seen) {
      seen.calls += 1;
      if (failed) seen.failed += 1;
      return;
    }
    this.#totals.set(key, { backend, method, calls: 1, failed: failed ? 1 : 0 });
  }

  /** Totals sorted by backend, then method, so one line reads the same in every run. */
  totals(): RpcTotal[] {
    return [...this.#totals.values()].sort((a, b) =>
      a.backend !== b.backend ? (a.backend < b.backend ? -1 : 1) : a.method < b.method ? -1 : a.method > b.method ? 1 : 0);
  }

  get empty(): boolean {
    return this.#totals.size === 0;
  }

  reset(): void {
    this.#totals.clear();
  }

  /** The one stderr line: `herdview rpc-count total=7 hc terminal.list=4 tui pane.read=3/failed=1`. */
  line(): string {
    const totals = this.totals();
    const calls = totals.reduce((sum, item) => sum + item.calls, 0);
    const parts = totals.map((item) => `${item.backend} ${item.method}=${item.calls}${item.failed ? `/failed=${item.failed}` : ""}`);
    return ["herdview rpc-count", `total=${calls}`, ...parts].join(" ");
  }
}

/** The counter this process tallies into and prints. */
export const rpcCounter = new RpcCounter();

export interface RpcSummaryOptions {
  env?: Record<string, string | undefined>;
  write?: (line: string) => void;
  /** Defaults to 60 s, the interval the feature list names. */
  intervalMs?: number;
  setInterval?: (run: () => void, ms: number) => unknown;
  clearInterval?: (timer: unknown) => void;
  /** Process hooks; the real `process.once` when omitted. */
  on?: (event: "exit" | "beforeExit", run: () => void) => void;
}

const summaries = new WeakMap<RpcCounter, () => void>();

/**
 * Start the periodic summary when the switch is on; `stop()` prints the last line and detaches the
 * timer and the hooks. Calling it again for the same counter returns the running `stop`.
 */
export function startRpcSummary(counter: RpcCounter = rpcCounter, options: RpcSummaryOptions = {}): () => void {
  if (!rpcCountEnabled(options.env ?? process.env)) return () => {};
  const running = summaries.get(counter);
  if (running) return running;
  const write = options.write ?? ((line: string) => { process.stderr.write(`${line}\n`); });
  const setIntervalFn = options.setInterval ?? ((run: () => void, ms: number) => globalThis.setInterval(run, ms));
  const clearIntervalFn = options.clearInterval ?? ((timer: unknown) => globalThis.clearInterval(timer as ReturnType<typeof globalThis.setInterval>));
  const on = options.on ?? ((event: "exit" | "beforeExit", run: () => void) => { process.once(event, run); });
  let stopped = false;
  const report = (): void => {
    if (stopped || counter.empty) return;
    try { write(counter.line()); } catch { /* a closed stderr must not break the adapter */ }
  };
  const timer = setIntervalFn(report, options.intervalMs ?? 60_000);
  (timer as { unref?: () => void } | undefined)?.unref?.();
  on("exit", report);
  on("beforeExit", report);
  const stop = (): void => {
    if (stopped) return;
    // The last line is written first: `report` is a no-op once stopped is set.
    clearIntervalFn(timer);
    report();
    stopped = true;
    summaries.delete(counter);
  };
  summaries.set(counter, stop);
  return stop;
}

/** What a backend hands its counter: one RPC leaving the adapter, and whether herdr refused it. */
export interface RpcObserver {
  (method: string, failed?: boolean): void;
}

/** An observer for `backend` that counts into `counter` and starts the summary on the first RPC. */
export function rpcObserver(backend: RpcBackend, counter: RpcCounter = rpcCounter): RpcObserver {
  let armed = false;
  return (method, failed = false) => {
    counter.count(backend, method, failed);
    if (armed) return;
    armed = true;
    startRpcSummary(counter);
  };
}
