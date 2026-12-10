export { HerdviewCore, type CoreOptions, type DeviceChannel } from "./core.ts";
export { HcBackend, ATTACH_CREDIT_BYTES } from "./hc-backend.ts";
export { TuiBackend, TUI_EVENT_TYPES } from "./tui-backend.ts";
export { hcSocketPath, tuiSocketPath } from "./discovery.ts";
export { Pacer, Outbox } from "./pacer.ts";
export { NdjsonClient, RpcError } from "./ndjson.ts";
export { AdapterError, type BackendHandler, type AttachStream, type Notify } from "./types.ts";

import { HcBackend } from "./hc-backend.ts";
import { TuiBackend } from "./tui-backend.ts";
import { HerdviewCore, type CoreOptions } from "./core.ts";

export interface BuildOptions extends Omit<CoreOptions, "backends"> {
  /** which backends to stand up; default both, each offline until its socket is found */
  backends?: ("hc" | "tui")[];
  hcSocketPath?: string | null;
  tuiSocketPath?: string | null;
  /** Opt into native Herdr control with a host-selected executable. */
  tuiTerminalBin?: string;
}

/** The core over the real backends, each with the socket it finds on its own unless given one. */
export function buildCore(options: BuildOptions = {}): HerdviewCore {
  const wanted = options.backends ?? ["hc", "tui"];
  const backends = [
    ...(wanted.includes("hc") ? [new HcBackend({ socketPath: options.hcSocketPath, log: options.log })] : []),
    ...(wanted.includes("tui") ? [new TuiBackend({ socketPath: options.tuiSocketPath, terminalBin: options.tuiTerminalBin ?? process.env.HERDVIEW_HERDR_BIN, log: options.log })] : []),
  ];
  return new HerdviewCore({ ...options, backends });
}
