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
import { createTranscript } from "./transcript.ts";
import { createPush } from "./push.ts";
import { createPresence } from "./presence.ts";
import { createAttentionWatch, type AttentionWatchOptions } from "./attention-watch.ts";
import type { TranscriptResult } from "../src/lib/protocol/transcript-read.ts";
import type { BackendHandler } from "./types.ts";

export interface BuildOptions extends Omit<CoreOptions, "backends" | "attention"> {
  /** which backends to stand up; default both, each offline until its socket is found */
  backends?: ("hc" | "tui")[];
  hcSocketPath?: string | null;
  tuiSocketPath?: string | null;
  /** Opt into native Herdr control with a host-selected executable. */
  tuiTerminalBin?: string;
  /** Off: no presence, no watcher, no `attention.notify` (a read-only bridge, say). Default on when a tui backend exists. */
  attention?: boolean;
  /** The watcher's clock and push (tests). */
  attentionOptions?: Partial<Pick<AttentionWatchOptions, "now" | "log">>;
}

/** The pane's name as the tree shows it (`session.snapshot`, read fresh each time: an edge is rare). */
export async function snapshotPaneTitle(snapshot: BackendHandler["rpc"], paneId: string): Promise<string | null> {
  const raw = await snapshot("session.snapshot", {}, "act");
  const snap = typeof raw === "object" && raw !== null ? (raw as { snapshot?: { panes?: unknown } }).snapshot : null;
  const panes = Array.isArray(snap?.panes) ? snap.panes : [];
  for (const pane of panes) {
    const row = typeof pane === "object" && pane !== null ? (pane as Record<string, unknown>) : null;
    if (row?.["pane_id"] === paneId && typeof row["label"] === "string") return row["label"];
  }
  return null;
}

/** The agent's last words: the last assistant entry of the pane's tail (the transcript adapter's own reader). */
export async function tailWords(read: BackendHandler["rpc"], paneId: string): Promise<{ text: string; entry: string } | null> {
  const raw = await read("transcript.read", { pane: paneId, tail: 12 }, "act");
  const result = raw as Partial<TranscriptResult> | null;
  const entries = Array.isArray(result?.entries) ? result.entries : [];
  for (const entry of [...entries].reverse()) {
    if (entry.kind === "assistant" && entry.text.trim()) return { text: entry.text, entry: entry.id };
  }
  return null;
}

/** The core over the real backends, each with the socket it finds on its own unless given one. */
export function buildCore(options: BuildOptions = {}): HerdviewCore {
  const wanted = options.backends ?? ["hc", "tui"];
  const log = options.log ?? (() => {});
  const push = createPush({ env: process.env });
  const presence = createPresence();
  const hc = wanted.includes("hc") ? new HcBackend({ socketPath: options.hcSocketPath, log }) : null;
  const tui = wanted.includes("tui")
    ? new TuiBackend({ socketPath: options.tuiSocketPath, terminalBin: options.tuiTerminalBin ?? process.env.HERDVIEW_HERDR_BIN, log, push })
    : null;
  const backends = [...(hc ? [hc] : []), ...(tui ? [tui] : [])];
  let core: HerdviewCore | null = null;
  const watch = options.attention === false ? null : createAttentionWatch({
    backends,
    presence,
    paneTitle: (paneId) => (tui ? snapshotPaneTitle(tui.rpc.bind(tui), paneId) : Promise.resolve(null)),
    preview: (paneId) => (tui ? tailWords(tui.rpc.bind(tui), paneId) : Promise.resolve(null)),
    push,
    notify: (device, data) => { core?.notifyDevice(device, data); },
    log,
    ...options.attentionOptions,
  });
  core = new HerdviewCore({ ...options, backends, attention: watch ? { presence, watch } : undefined });
  return core;
}
