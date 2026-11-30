export { HerdviewCore, type CoreOptions, type DeviceChannel } from "./core.ts";
export { HcBackend, ATTACH_CREDIT_BYTES } from "./hc-backend.ts";
export { TuiBackend, TUI_EVENT_TYPES } from "./tui-backend.ts";
export { hcSocketPath, tuiSocketPath } from "./discovery.ts";
export { Pacer, Outbox } from "./pacer.ts";
export { RpcCounter, rpcCounter, rpcCountEnabled, startRpcSummary, rpcObserver, type RpcObserver, type RpcTotal } from "./transport.ts";
export { NdjsonClient, RpcError } from "./ndjson.ts";
export { AdapterError, type BackendHandler, type AttachStream, type Notify } from "./types.ts";

import { HcBackend } from "./hc-backend.ts";
import { TuiBackend } from "./tui-backend.ts";
import { HerdviewCore, type CoreOptions } from "./core.ts";
import { rpcCounter, rpcCountEnabled, rpcObserver, startRpcSummary } from "./transport.ts";

export interface BuildOptions extends Omit<CoreOptions, "backends"> {
  /** which backends to stand up; default both, each offline until its socket is found */
  backends?: ("hc" | "tui")[];
  hcSocketPath?: string | null;
  tuiSocketPath?: string | null;
  /** E15: `HERDVIEW_RPC_COUNT=1` tallies RPCs per backend and method and prints them to stderr. */
  rpcCount?: boolean;
}

/** The core over the real backends, each with the socket it finds on its own unless given one. */
export function buildCore(options: BuildOptions = {}): HerdviewCore {
  const wanted = options.backends ?? ["hc", "tui"];
  const counting = options.rpcCount ?? rpcCountEnabled();
  // One counter per process, printed on one interval, shared by both backends.
  if (counting) startRpcSummary(rpcCounter);
  const observe = (backend: "hc" | "tui") => counting ? rpcObserver(backend, rpcCounter) : () => {};
  const backends = [
    ...(wanted.includes("hc") ? [new HcBackend({ socketPath: options.hcSocketPath, log: options.log, observe: observe("hc") })] : []),
    ...(wanted.includes("tui") ? [new TuiBackend({ socketPath: options.tuiSocketPath, log: options.log, observe: observe("tui") })] : []),
  ];
  return new HerdviewCore({ ...options, backends });
}
