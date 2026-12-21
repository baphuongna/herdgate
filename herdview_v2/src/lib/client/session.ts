/*
 * One transport, one authoritative inventory per backend, and the active hc attach controllers.
 * A reconnect invalidates the whole RPC generation; writes are never retried.
 */

import type { AdapterPayload, Backend, DevicePayload, HealthSample, Hello, Method } from "../protocol/index.ts";
import { classify, decodeBase64, encodeBase64 } from "../protocol/index.ts";
import { ADAPTER_SELF_REPLIES, SampleRing, familyOf, readHealthSamples, sampleOf } from "../protocol/health.ts";
import {
  agentManifestsOf,
  displayTitle,
  fromHcDoc,
  fromHcList,
  fromHcListDetails,
  fromTuiSnapshot,
  fromTuiSnapshotDetails,
  spaceActivityOf,
  type AgentManifestInfo,
  type SpaceActivity,
  type MachineSummary,
  type TabLayoutView,
  type TabSummary,
  type Terminal,
  type TerminalMeta,
  type TreeNode,
  type WorkspaceSummary,
} from "../model.ts";
import { openTransport, type Transport, type TransportHandlers, type TransportStatus } from "./transport.ts";
import { addMachineParams, machineParams, renameMachineParams } from "./s6-machines-rpc.ts";
import { PUT_CHUNK_BYTES } from "./s7-attach.ts";
import { paneReadsFor } from "./workbench-reads.ts";
// R1: the notices this store raises are UI copy (badge, title, one fallback sentence), so they go through
// the dictionary at push time — the `notify.ts` precedent for a store that lives outside React.
import { currentLang, translate } from "../i18n.ts";

export interface AttachHandlers {
  onReady?(): void;
  onChunk(seq: number, bytes: Uint8Array, grid?: [number, number]): void;
  onEnd(reason: string): void;
  /** A Herdr TUI pane: who owns its PTY size now, and why a lease was refused. */
  onLease?(state: "observe" | "control" | "denied", reason?: string): void;
  /** O8-3b rule 4: characters typed into this stream, held back to coalesce, that could not be sent when their task ended. */
  onInputDropped?(chars: number): void;
}
export interface AttachController {
  ack(seq: number): void;
  resize(cols: number, rows: number): void;
  /** Asks for the whole screen again at the grid asked last: after a frame the terminal could not draw. */
  repaint(): void;
  scroll?(scroll: import("../protocol/hv.ts").TerminalScroll): void;
  input(text: string): boolean;
  focus(focused: boolean): void;
  close(): void;
}

export interface SessionEventRecord {
  id: number;
  at: number;
  backend: Backend;
  type: string;
  target?: string;
  summary?: string;
}

export interface SessionNotice {
  id: string;
  badge: string;
  title: string;
  text: string;
  terminalKey?: string;
  at: number;
}

/**
 * `revalidating`: a structural event arrived after a current snapshot; the rows shown are the last
 * confirmed ones until the queued read settles (then `current`, or `stale` if it fails).
 */
export type InventoryStatus = "pending" | "current" | "revalidating" | "stale" | "offline" | "unavailable";

export interface SessionState {
  status: TransportStatus;
  syncStatus: "idle" | "syncing" | "ready" | "stale";
  inventory: Readonly<Record<Backend, InventoryStatus>>;
  detail: string | null;
  url: string | null;
  /** The WebSocket extensions the transport reported: "" for none, undefined when the opener reports none. */
  extensions: string | undefined;
  hello: Hello | null;
  terminals: Terminal[];
  tree: TreeNode[];
  hcDocTree: TreeNode[];
  metaByKey: Record<string, TerminalMeta>;
  machines: MachineSummary[];
  workspaces: WorkspaceSummary[];
  spaceActivity: ReadonlyMap<string, SpaceActivity>;
  tabs: TabSummary[];
  layouts: TabLayoutView[];
  selected: string | null;
  /** Optional second terminal key shown side-by-side in the workbench. */
  splitKey: string | null;
  snapshotAt: number | null;
  lastEvent: { backend: Backend; type: string; at: number } | null;
  events: SessionEventRecord[];
  notices: SessionNotice[];
  log: string[];
  /** The pane Herdr focused last, as the inventory reports it (`focused_pane_id` / hc's `focused`). */
  focusedKey: string | null;
  /** Pane id → the reason Herdr gave for not restoring it after a restart (`PaneInfo.restore_error`). */
  restoreErrors: Record<string, string>;
  /** F27: Herdr's agent manifests — the rows, when they were read, why a read failed, and for which snapshot. */
  agentManifests: { rows: AgentManifestInfo[]; at: number | null; error: string | null; forSnapshot: number | null };
}

const BACKENDS = ["hc", "tui"] as const;
/** The ended bar's words on a device allowed to act, when the bridge's hello says it has no Herdr terminal binary. */
// Short enough for the bar it is read in: at 1440 with the Agent panel open the bar has room for about 110 characters,
// and the first run's 157 were cut one letter into the variable's name (tickets/02-shots, 2026-12-20).
export const HERDR_BIN_MISSING = "Herdr was not found on this machine's bridge. Live panes need HERDVIEW_HERDR_BIN on the bridge.";
// Event types that change what the inventory lists. hc 0.1.21 sends bare names on its events stream
// (`{"type":"labels","terminal":t5,"data":{…}}`, likewise `status`, `finished`, `removed`, `turn`,
// `doc`, `ready`); `size`, `column`, `tab` and `new_tab` only move the layout and `machine.*` is kept for
// forward compatibility. Herdr 0.9.5 sends dotted names (adapter/tui-backend.ts `TUI_EVENT_TYPES`).
const STRUCTURAL = {
  hc: /^(?:terminal\.|status|machine\.|removed$|labels$|finished$|turn$|doc$|ready$)/,
  tui: /^(?:pane\.(?!scroll_changed$)|workspace\.|tab\.|layout\.|worktree\.)/,
};
const noInventory = { hc: "unavailable", tui: "unavailable" } as const;
const afterDisconnect = (state: InventoryStatus): InventoryStatus =>
  state === "unavailable" || state === "pending" ? "unavailable" : "stale";
const disconnectedInventory = (inventory: SessionState["inventory"]): SessionState["inventory"] => ({
  hc: afterDisconnect(inventory.hc), tui: afterDisconnect(inventory.tui),
});
const inventoryObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
function inventoryRows(rows: unknown, field: "address" | "pane_id"): boolean {
  if (!Array.isArray(rows)) return false;
  const ids = new Set<string>();
  for (const row of rows) {
    const id = inventoryObject(row)?.[field];
    if (typeof id !== "string" || !id || ids.has(id)) return false;
    ids.add(id);
  }
  return true;
}
const hcInventory = (value: unknown) => inventoryRows(inventoryObject(value)?.terminals, "address") ? value : null;
const tuiInventory = (value: unknown) => {
  const root = inventoryObject(value);
  const snapshot = root && ("snapshot" in root ? inventoryObject(root.snapshot) : root);
  return inventoryRows(snapshot?.panes, "pane_id") ? value : null;
};
const RPC_DEADLINE_MS = 15_000; // both adapters normally answer/timeout within 10s
/** Liveness: no inbound payload for this long while online with a hello sends one probe RPC. */
export const LIVENESS_IDLE_MS = 10_000;
/** Liveness: how long the probe waits for its answer before counting a miss. */
export const LIVENESS_DEADLINE_MS = 5_000;
/** Liveness: the cheapest read each backend's protocol allow-list knows (tui ping, hc server.status). */
export const LIVENESS_METHOD: Readonly<Record<Backend, Method>> = { tui: "ping", hc: "server.status" };

/** `session.snapshot` panes Herdr did not restore, with its own reason (`PaneInfo.restore_error`, protocol 22). */
function restoreErrorsOf(raw: unknown): Record<string, string> {
  const root = inventoryObject(raw);
  const snapshot = root && ("snapshot" in root ? inventoryObject(root.snapshot) : root);
  const panes = snapshot?.["panes"];
  const out: Record<string, string> = {};
  if (!Array.isArray(panes)) return out;
  for (const pane of panes) {
    const row = inventoryObject(pane);
    const id = row?.["pane_id"];
    const reason = row?.["restore_error"];
    if (typeof id === "string" && typeof reason === "string" && reason) out[id] = reason;
  }
  return out;
}
const encoder = new TextEncoder();
export const COMPOSER_LIMIT_BYTES = 32 * 1024;
/** O8-3b rule 3: raw bytes one `attach.input` frame may carry. One larger `input()` is refused; a larger batch is split into frames of this size. */
const INPUT_FRAME_BYTES = 64 * 1024;
/** Code points, not UTF-16 units: what a person counts as characters. */
const codePoints = (text: string): number => {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    count++;
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) i++;
  }
  return count;
};
const concatBytes = (parts: Uint8Array[], total: number): Uint8Array => {
  if (parts.length === 1) return parts[0]!;
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

const resultId = (result: unknown, field: string, key: string): string | undefined => {
  const item = (result as Record<string, unknown> | null)?.[field];
  const record = item as Record<string, unknown> | null;
  const id = record?.[key] ?? record?.["id"];
  return typeof id === "string" ? id : undefined;
};

/** Herdr's own answer to `pane.move` (`PaneMoveResult`): the two fields the folder reads, nothing else. */
export type PaneMoveOutcome = { changed: boolean; reason: string | null };

/**
 * Fail-closed: `changed` is true only when Herdr said `true`. An answer that carries no `changed`
 * (an older adapter, a trimmed reply) is read as "did not move", never as "moved".
 */
export function paneMoveOutcome(result: unknown): PaneMoveOutcome {
  const record = typeof result === "object" && result !== null ? (result as Record<string, unknown>) : null;
  const reason = record?.["reason"];
  return {
    changed: record?.["changed"] === true,
    reason: typeof reason === "string" && reason !== "" ? reason : null,
  };
}

function interrupted(reason: string, write: boolean): Error {
  return new Error(write ? `${reason}. The action may already have run; check before retrying.` : reason);
}

type Pending = {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
  write: boolean;
  /** O8: the `device.rpc` probe this rpc is, when the device's own round trip is measured. */
  probe?: { key: string; t0: number };
};
type HealthWaiter = { resolve(samples: HealthSample[]): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> };
type Stream = {
  handlers: AttachHandlers; nextSeq: number; streamId: string; ready: boolean; timer?: ReturnType<typeof setTimeout>;
  /** The highest seq drawn but not yet acknowledged, and the timer that will send it (ACK_COALESCE_MS). */
  ackSeq?: number; ackTimer?: ReturnType<typeof setTimeout>;
};
/**
 * herdview_v2 ticket 12 (owner-approved change to a Q6-frozen file, 2026-12-11): `attach.ack` is cumulative (adapter/core.ts
 * `ack(seq)` releases every chunk up to seq), so acks are gathered and the highest seq leaves at most once per this window.
 * One ack per drawn chunk made a held key two frames per repeat (input + the echo's ack), which crossed the bridge's
 * 60 msg/s gate at ~30 Hz and dropped the socket (measured: 39 of 320 keys lost at 40 Hz). The flow-control window is
 * 1 MiB, so a 100 ms delay costs throughput nothing a terminal can notice.
 */
export const ACK_COALESCE_MS = 100;
/** O8-3b rule 1: what one task typed into one live stream while it waited for the task to end. Pieces keep their call order and are never split. */
type PendingInput = { id: string; parts: { bytes: Uint8Array; chars: number }[] };

// Device credentials can be reused by several tabs; IDs must be unique across tabs and reconnects.
const newStreamId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

export class Session {
  #state: SessionState = {
    status: "idle",
    syncStatus: "idle",
    inventory: noInventory,
    detail: null,
    url: null,
    extensions: undefined,
    hello: null,
    terminals: [],
    tree: [],
    hcDocTree: [],
    metaByKey: {},
    machines: [],
    workspaces: [],
    spaceActivity: new Map(),
    tabs: [],
    layouts: [],
    selected: null,
    splitKey: null,
    snapshotAt: null,
    lastEvent: null,
    events: [],
    notices: [],
    log: [],
    focusedKey: null,
    restoreErrors: {},
    agentManifests: { rows: [], at: null, error: null, forSnapshot: null },
  };
  #listeners = new Set<() => void>();
  #transport: Transport | null = null;
  #connection = 0;
  #generation = 0;
  #pending = new Map<string, Pending>();
  /** O8 §1: what this browser measured of its own round trips to the adapter (`device.rpc`), by `${backend}\0${family}`. Never sent anywhere. */
  #health = new SampleRing();
  #healthWaiters = new Set<HealthWaiter>();
  /** The browser's id of the host this Session answers for; stamped on every adapter sample at the border (HostSession sets it). */
  healthHost: string | null = null;
  #controllers = new Map<string, Stream>();
  /** O8-3b rule 1: typed bytes held back until the end of their task, by live stream. Flushed once per task by microtask, never by a timer. */
  #input = new Map<Stream, PendingInput>();
  #inputFlushQueued = false;
  #flushingInput = false;
  #nextId = 1;
  #nextEventId = 1;
  #nextNoticeId = 1;
  #refreshTimer: ReturnType<typeof setTimeout> | undefined;
  #refreshing = false;
  #queuedRefresh: { promise: Promise<void>; resolve(): void; reject(error: unknown): void } | null = null;
  #dirtyBackends = new Set<Backend>();
  #staleBackends = new Set<Backend>();
  #subscriptionFailed = new Set<Backend>();
  #livenessIdle: ReturnType<typeof setTimeout> | undefined;
  #livenessDeadline: ReturnType<typeof setTimeout> | undefined;
  #livenessMisses = 0;

  get state(): SessionState {
    return this.#state;
  }

  get canAct(): boolean {
    return this.#state.status === "online" && this.#state.syncStatus === "ready" && this.#state.hello?.scope === "act";
  }

  listen = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #attentionListeners = new Set<(data: unknown) => void>();
  /** learn-orca-paseo-3 ticket 03: the server's `attention.notify` (an edge the watcher saw), as it arrives. */
  onAttentionNotify = (listener: (data: unknown) => void): (() => void) => {
    this.#attentionListeners.add(listener);
    return () => this.#attentionListeners.delete(listener);
  };

  #set(patch: Partial<SessionState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }

  connect(url: string, token: string | null, opener: (url: string, token: string | null, handlers: TransportHandlers) => Transport = openTransport): void {
    this.disconnect();
    const connection = this.#connection;
    this.#set({ url, status: "connecting", syncStatus: "syncing", detail: null, extensions: undefined, log: [], events: [], notices: [], lastEvent: null });
    // An injected opener can deliver status/hello synchronously. Drain in order after installing it.
    let queued: (() => void)[] | null = [];
    let earlyHello: Hello | null = null;
    const dispatch = (run: () => void): void => {
      if (connection !== this.#connection) return;
      if (queued) queued.push(run);
      else run();
    };
    try {
      const transport = opener(url, token, {
        onStatus: (status, detail) => dispatch(() => {
          if (status !== "online") {
            earlyHello = null;
            const endStreams = this.#invalidateConnection();
            this.#set({ status, detail: detail ?? null, hello: null, extensions: undefined, syncStatus: status === "connecting" ? "syncing" : "stale",
              inventory: disconnectedInventory(this.#state.inventory) });
            endStreams();
          } else {
            this.#set({ status, detail: detail ?? null, extensions: this.#transport?.extensions, syncStatus: this.#state.hello ? this.#state.syncStatus : "syncing" });
            if (earlyHello && connection === this.#connection) this.#acceptHello(earlyHello);
            earlyHello = null;
          }
        }),
        onHello: (hello) => dispatch(() => {
          if (this.#state.status === "online") this.#acceptHello(hello);
          else if (this.#state.status === "connecting" || this.#state.status === "reconnecting") earlyHello = hello;
        }),
        onPayload: (payload) => dispatch(() => {
          if (this.#state.status === "online" && this.#state.hello) {
            this.#noteLiveness();
            this.#receive(payload);
          }
        }),
      });
      if (connection !== this.#connection) {
        transport.close();
        return;
      }
      this.#transport = transport;
      const callbacks = queued;
      queued = null;
      for (const callback of callbacks) {
        if (connection !== this.#connection) break;
        callback();
      }
    } catch (error) {
      queued = null;
      if (connection !== this.#connection) return;
      this.#connection++;
      const transport = this.#transport;
      this.#transport = null;
      const endStreams = this.#invalidateConnection();
      transport?.close();
      this.#set({ status: "offline", hello: null, extensions: undefined, syncStatus: "stale", detail: error instanceof Error ? error.message : "Could not connect" });
      endStreams();
    }
  }

  #acceptHello(hello: Hello): void {
    if (this.#state.hello) return;
    const generation = this.#generation;
    this.#staleBackends = new Set(BACKENDS.filter((backend) => hello.backends.some((b) => b.backend === backend && b.online)));
    const inventoryAtHello = (backend: Backend): InventoryStatus => {
      const reported = hello.backends.find((b) => b.backend === backend);
      if (!reported) return "unavailable";
      if (!reported.online) return "offline";
      return this.#state.inventory[backend] === "stale" ? "stale" : "pending";
    };
    // Use a new readiness identity even if an opener reuses its Hello object on reconnect.
    this.#set({ hello: { ...hello }, extensions: this.#transport?.extensions, syncStatus: "syncing", inventory: { hc: inventoryAtHello("hc"), tui: inventoryAtHello("tui") } });
    if (generation !== this.#generation) return;
    this.#livenessMisses = 0;
    this.#armLivenessIdle();
    for (const backend of this.#staleBackends) void this.subscribeEvents(backend);
    void this.refresh();
  }

  /** Any inbound payload proves the path and resets the idle clock and the consecutive-miss count. */
  #noteLiveness(): void {
    this.#livenessMisses = 0;
    this.#armLivenessIdle();
  }

  #armLivenessIdle(): void {
    clearTimeout(this.#livenessIdle);
    clearTimeout(this.#livenessDeadline);
    this.#livenessDeadline = undefined;
    this.#livenessIdle = setTimeout(() => {
      this.#livenessIdle = undefined;
      this.#livenessTick();
    }, LIVENESS_IDLE_MS);
  }

  #livenessBackend(): Backend | null {
    const hello = this.#state.hello;
    if (!hello) return null;
    for (const backend of ["tui", "hc"] as const) {
      if (hello.backends.some((node) => node.backend === backend && node.online)) return backend;
    }
    return null;
  }

  #livenessTick(): void {
    if (this.#state.status !== "online" || !this.#state.hello) return;
    const backend = this.#livenessBackend();
    if (backend === null) {
      // No online backend to ask: a host whose backends are offline is not a dead path; look again next tick.
      this.#armLivenessIdle();
      return;
    }
    const id = `l${this.#nextId++}`;
    this.#livenessDeadline = setTimeout(() => {
      this.#livenessDeadline = undefined;
      this.#livenessMiss();
    }, LIVENESS_DEADLINE_MS);
    // Raw send: the probe is not a device.rpc health observation and has no 15 s RPC deadline.
    this.#sendRaw({ hv: 1, kind: "rpc", backend, id, method: LIVENESS_METHOD[backend], params: {} });
  }

  #livenessMiss(): void {
    if (this.#state.status !== "online" || !this.#state.hello) return;
    this.#livenessMisses += 1;
    if (this.#livenessMisses < 2) {
      this.#armLivenessIdle();
      return;
    }
    this.#livenessMisses = 0;
    clearTimeout(this.#livenessIdle);
    this.#livenessIdle = undefined;
    const reason = "liveness: 2 pings unanswered";
    const transport = this.#transport;
    if (transport?.drop) {
      transport.drop(reason);
      return;
    }
    // An injected opener without drop: nothing to tear down; keep watching without throwing.
    this.#armLivenessIdle();
  }

  #invalidateConnection(): () => void {
    this.#generation++;
    clearTimeout(this.#livenessIdle);
    clearTimeout(this.#livenessDeadline);
    this.#livenessIdle = undefined;
    this.#livenessDeadline = undefined;
    this.#livenessMisses = 0;
    paneReadsFor(this).setReady(false);
    clearTimeout(this.#refreshTimer);
    this.#refreshTimer = undefined;
    this.#refreshing = false;
    this.#queuedRefresh?.resolve();
    this.#queuedRefresh = null;
    this.#dirtyBackends.clear();
    this.#staleBackends.clear();
    this.#subscriptionFailed.clear();
    for (const { timer, reject, write } of this.#pending.values()) {
      clearTimeout(timer);
      reject(interrupted("Disconnected", write));
    }
    this.#pending.clear();
    for (const waiter of this.#healthWaiters) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error("Disconnected"));
    }
    this.#healthWaiters.clear();
    const controllers = this.#controllers;
    for (const stream of controllers.values()) clearTimeout(stream.timer);
    this.#controllers = new Map();
    return () => { for (const { handlers } of controllers.values()) handlers.onEnd("disconnected"); };
  }

  disconnect(): void {
    this.#connection++;
    const transport = this.#transport;
    this.#transport = null;
    const endStreams = this.#invalidateConnection();
    transport?.close();
    this.#set({
      status: "idle",
      syncStatus: "idle",
      inventory: noInventory,
      detail: null,
      hello: null,
      extensions: undefined,
      terminals: [],
      tree: [],
      hcDocTree: [],
      metaByKey: {},
      machines: [],
      workspaces: [],
      tabs: [],
      layouts: [],
      selected: null,
      splitKey: null,
      focusedKey: null,
      restoreErrors: {},
      agentManifests: { rows: [], at: null, error: null, forSnapshot: null },
      snapshotAt: null,
    });
    endStreams();
  }

  #send(payload: DevicePayload): boolean {
    // O8-3b rule 2: whatever else goes out first carries what was typed before it, in order.
    if (!this.#flushingInput) this.#flushInput();
    return this.#sendRaw(payload);
  }

  #sendRaw(payload: DevicePayload): boolean {
    try {
      return this.#transport?.send(payload) ?? false;
    } catch {
      return false;
    }
  }

  /** O8-3b rule 1: one flush at the end of the task the bytes were typed in. Per-key typing is one task per key, so still one frame per key. */
  #queueInputFlush(): void {
    if (this.#inputFlushQueued) return;
    this.#inputFlushQueued = true;
    queueMicrotask(() => {
      this.#inputFlushQueued = false;
      this.#flushInput();
    });
  }

  #flushInput(): void {
    if (this.#flushingInput || this.#input.size === 0) return;
    this.#flushingInput = true;
    try {
      for (const [stream, pending] of this.#input) {
        this.#input.delete(stream);
        const target = { hv: 1, terminal: pending.id, streamId: stream.streamId } as const;
        // Rule 4: held back, and the stream stopped being live before the flush — never sent on a dead stream, never silent.
        if (!this.canAct || this.#controllers.get(pending.id) !== stream || !stream.ready) {
          const chars = pending.parts.reduce((sum, part) => sum + part.chars, 0);
          if (chars) stream.handlers.onInputDropped?.(chars);
          continue;
        }
        // Rule 3: frames of at most INPUT_FRAME_BYTES, in call order; a typed piece is never split.
        const parts = pending.parts;
        for (let at = 0; at < parts.length;) {
          let size = 0;
          let end = at;
          while (end < parts.length && (size === 0 || size + parts[end].bytes.length <= INPUT_FRAME_BYTES)) {
            size += parts[end].bytes.length;
            end++;
          }
          const sent = this.#sendRaw({ ...target, kind: "attach.input", data: encodeBase64(concatBytes(parts.slice(at, end).map((part) => part.bytes), size)) });
          if (!sent) {
            // Rule 4 again: the transport refused this frame — the rest is reported, not retried on a guess.
            const rest = parts.slice(at).reduce((sum, part) => sum + part.chars, 0);
            if (rest) stream.handlers.onInputDropped?.(rest);
            break;
          }
          at = end;
        }
      }
    } finally {
      this.#flushingInput = false;
    }
  }

  #receive(payload: AdapterPayload): void {
    switch (payload.kind) {
      case "attach.data": {
        const stream = this.#controllers.get(payload.terminal);
        if (!stream || payload.streamId !== stream.streamId || payload.seq !== stream.nextSeq) return;
        let bytes: Uint8Array;
        try { bytes = decodeBase64(payload.chunk); } catch { return; }
        stream.nextSeq++;
        stream.handlers.onChunk(payload.seq, bytes, payload.grid);
        return;
      }
      case "attach.ready": {
        const stream = this.#controllers.get(payload.terminal);
        if (!stream || payload.streamId !== stream.streamId || stream.ready) return;
        clearTimeout(stream.timer);
        stream.ready = true;
        stream.handlers.onReady?.();
        return;
      }
      case "attach.lease": {
        const stream = this.#controllers.get(payload.terminal);
        if (!stream || payload.streamId !== stream.streamId) return;
        stream.handlers.onLease?.(payload.state, payload.reason);
        return;
      }
      case "attach.end": {
        const stream = this.#controllers.get(payload.terminal);
        if (!stream || payload.streamId !== stream.streamId) return;
        clearTimeout(stream.timer);
        this.#controllers.delete(payload.terminal);
        stream.handlers.onEnd(payload.reason);
        return;
      }
      case "event": {
        const generation = this.#generation;
        const lost = payload.type === "events_lost";
        const at = Date.now();
        const target = payload.pane ?? payload.terminal ?? payload.machine;
        const dataRec = typeof payload.data === "object" && payload.data !== null ? (payload.data as Record<string, unknown>) : null;
        const summary = typeof dataRec?.["message"] === "string"
          ? dataRec["message"]
          : typeof dataRec?.["agent_status"] === "string"
            ? `${typeof dataRec["agent"] === "string" ? dataRec["agent"] + " → " : ""}${dataRec["agent_status"]}`
            : undefined;
        if (payload.type === "attention.notify") for (const listener of this.#attentionListeners) listener(payload.data);
        const entry: SessionEventRecord = {
          id: this.#nextEventId++,
          at,
          backend: payload.backend,
          type: payload.type,
          ...(target ? { target } : {}),
          ...(summary ? { summary } : {}),
        };
        if (lost) this.#staleBackends.add(payload.backend);
        const subscriptionFailed = payload.type === "subscribe_failed";
        if (subscriptionFailed) this.#subscriptionFailed.add(payload.backend);
        const inventoryChanged = lost || STRUCTURAL[payload.backend]?.test(payload.type);
        if (inventoryChanged) this.#dirtyBackends.add(payload.backend);
        const oldInventory = this.#state.inventory[payload.backend];
        // An invalidation of a current snapshot is a re-check of rows that were confirmed a moment ago;
        // a lost stream or a refused subscription is uncertainty and is stale at once.
        const uncertain = subscriptionFailed || lost;
        const flip: InventoryStatus | null = !uncertain && oldInventory === "current" ? "revalidating"
          : uncertain && (oldInventory === "current" || oldInventory === "pending" || oldInventory === "revalidating") ? "stale" : null;
        this.#set({
          ...((inventoryChanged || subscriptionFailed) && flip && flip !== oldInventory
            ? { inventory: { ...this.#state.inventory, [payload.backend]: flip } } : {}),
          ...(lost && this.#state.syncStatus === "ready" ? { syncStatus: "stale" as const } : {}),
          lastEvent: { backend: payload.backend, type: payload.type, at },
          events: [...this.#state.events.slice(-99), entry],
        });
        if (generation !== this.#generation) return;
        if (payload.type === "subscribe_failed" || payload.type === "events_lost") {
          const lang = currentLang();
          this.#pushNotice({
            id: `${payload.backend}:${payload.type}:${at}`,
            badge: payload.backend.toUpperCase(),
            title: translate(lang, payload.type === "events_lost" ? "notice.resyncing" : "notice.subscribeFailed"),
            text: summary ?? translate(lang, "notice.reported", { backend: payload.backend, type: payload.type }),
            at,
          });
        }
        if (generation !== this.#generation) return;
        if (payload.backend === "tui") {
          if (lost) paneReadsFor(this).invalidate();
          else if (payload.pane && payload.type.startsWith("pane.")) paneReadsFor(this).invalidate(payload.pane);
        }
        if (generation === this.#generation && inventoryChanged) this.#scheduleRefresh(payload.backend, lost ? 0 : 150);
        return;
      }
      case "rpc.result": {
        const pending = this.#pending.get(payload.id);
        if (!pending) return;
        this.#pending.delete(payload.id);
        clearTimeout(pending.timer);
        // O8 §1: the device's own round trip; what the adapter answered itself (busy, act_required…) measures no backend and is not filed.
        if (pending.probe && (payload.ok || !ADAPTER_SELF_REPLIES.has(payload.error.code))) {
          this.#health.record(pending.probe.key, performance.now() - pending.probe.t0, Date.now(), !payload.ok);
        }
        if (payload.ok) pending.resolve(payload.result);
        else {
          const message = payload.error.message ?? payload.error.code;
          const error = interrupted(message, pending.write && payload.error.code === "timeout");
          pending.reject(Object.assign(error, { code: payload.error.code }));
        }
        return;
      }
      case "health": {
        // O8 §3: the answer to `health.ask`; checked at this border and stamped with this host.
        const samples = this.healthHost === null ? [] : readHealthSamples(payload.samples, { host: this.healthHost });
        for (const waiter of this.#healthWaiters) {
          clearTimeout(waiter.timer);
          waiter.resolve(samples);
        }
        this.#healthWaiters.clear();
        return;
      }
      case "hello":
        return;
      case "error": {
        const pending = payload.id ? this.#pending.get(payload.id) : undefined;
        if (payload.id && pending) {
          this.#pending.delete(payload.id);
          clearTimeout(pending.timer);
          pending.reject(new Error(payload.message));
        } else if (!payload.id) this.#log(payload.message);
        return;
      }
    }
  }

  #pushNotice(notice: SessionNotice): void {
    const existing = this.#state.notices.filter((item) => item.id !== notice.id).slice(-5);
    this.#set({ notices: [notice, ...existing] });
  }

  dismissNotice(id: string): void {
    this.#set({ notices: this.#state.notices.filter((item) => item.id !== id) });
  }

  /** A notice raised by the UI itself (an action that was refused at click time, for example). */
  notify(notice: Omit<SessionNotice, "id" | "at">): void {
    this.#pushNotice({ ...notice, id: `ui:${this.#nextNoticeId++}:${Date.now()}`, at: Date.now() });
  }

  clearLog(): void {
    this.#set({ log: [], events: [] });
  }

  #log(line: string): void {
    this.#set({ log: [...this.#state.log.slice(-99), `${new Date().toISOString().slice(11, 19)} ${line}`] });
  }

  async rpc(backend: Backend, method: Method, params?: Record<string, unknown>): Promise<unknown> {
    if (this.#state.status !== "online" || !this.#state.hello) throw new Error("Adapter not connected");
    const write = classify(backend, method) === "write";
    if (write && !this.canAct) {
      if (this.#state.hello.scope !== "act") throw Object.assign(new Error(`${method} needs scope act`), { code: "act_required" });
      throw new Error("Terminal inventory is not synchronized");
    }
    const generation = this.#generation;
    const id = `r${this.#nextId++}`;
    const probe = { key: `${backend}\0${familyOf(method)}`, t0: performance.now() };
    const result = await new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        this.#health.record(probe.key, performance.now() - probe.t0, Date.now(), true);
        reject(interrupted(`Timed out waiting for ${method}`, write));
      }, RPC_DEADLINE_MS);
      this.#pending.set(id, { resolve, reject, timer, write, probe });
      if (!this.#send({ hv: 1, kind: "rpc", backend, id, method, params })) {
        clearTimeout(timer);
        this.#pending.delete(id);
        reject(new Error("Adapter not connected"));
      }
    });
    if (generation !== this.#generation) throw interrupted("Disconnected", write);
    return result;
  }

  subscribeEvents(backend: Backend, events: string[] = []): Promise<void> {
    if (this.#state.status === "online" && this.#state.hello) this.#send({ hv: 1, kind: "subscribe", backend, events });
    return Promise.resolve();
  }

  /**
   * O8 §3: what is known of this host's health — this browser's own `device.rpc` samples, plus one
   * purposeful `health.ask` to the adapter (its backend probes and queue reading, checked and stamped
   * at the border). Not polled: the caller asks when it is about to draw. Without an adapter the
   * browser's own samples are still returned.
   */
  health(): Promise<HealthSample[]> {
    const now = Date.now();
    const mine: HealthSample[] = [];
    for (const key of this.#health.keys()) {
      const [backend, family] = key.split("\0");
      const sample = sampleOf({
        source: "browser",
        subject: { ...(this.healthHost === null ? {} : { host: this.healthHost }), backend: backend as Backend, family },
        probeKind: "device.rpc",
        ring: this.#health,
        key,
        now,
      });
      if (sample) mine.push(sample);
    }
    if (this.#state.status !== "online" || !this.#state.hello) return Promise.resolve(mine);
    return new Promise<HealthSample[]>((resolve, reject) => {
      const waiter: HealthWaiter = {
        resolve: (samples) => resolve([...samples, ...mine]),
        reject,
        timer: setTimeout(() => {
          this.#healthWaiters.delete(waiter);
          reject(new Error("Timed out waiting for health.ask"));
        }, RPC_DEADLINE_MS),
      };
      this.#healthWaiters.add(waiter);
      if (!this.#send({ hv: 1, kind: "health.ask" })) {
        clearTimeout(waiter.timer);
        this.#healthWaiters.delete(waiter);
        reject(new Error("Adapter not connected"));
      }
    });
  }

  /** F27: Herdr's agent manifests. A failed read keeps the rows and records why; it never makes the inventory stale. */
  async refreshAgentManifests(): Promise<void> {
    if (this.#state.status !== "online" || !this.#state.hello?.backends.some((node) => node.backend === "tui" && node.online)) return;
    const generation = this.#generation;
    const forSnapshot = this.#state.snapshotAt;
    const keep = (patch: { rows?: AgentManifestInfo[]; error: string | null }) =>
      ({ ...this.#state.agentManifests, ...patch, at: patch.rows ? Date.now() : this.#state.agentManifests.at, forSnapshot });
    try {
      const rows = agentManifestsOf(await this.rpc("tui", "server.agent_manifests"));
      if (generation === this.#generation) this.#set({ agentManifests: keep({ rows, error: null }) });
    } catch (error) {
      if (generation === this.#generation) this.#set({ agentManifests: keep({ error: error instanceof Error ? error.message : String(error) }) });
    }
  }

  /** Explicit refresh queues both backends. Events queue only the backend that changed. */
  refresh(): Promise<void> {
    if (!this.#state.hello || this.#state.status !== "online") return Promise.resolve();
    for (const backend of BACKENDS) this.#dirtyBackends.add(backend);
    return this.#flushRefresh();
  }

  #flushRefresh(): Promise<void> {
    clearTimeout(this.#refreshTimer);
    this.#refreshTimer = undefined;
    const hello = this.#state.hello;
    if (!hello || !this.#dirtyBackends.size) return Promise.resolve();
    if (this.#refreshing) {
      // Callers wait for their queued batch, not for the event stream to go quiet.
      if (!this.#queuedRefresh) {
        const { promise, resolve, reject } = Promise.withResolvers<void>();
        this.#queuedRefresh = { promise, resolve, reject };
      }
      return this.#queuedRefresh.promise;
    }
    const waiting = this.#queuedRefresh;
    this.#queuedRefresh = null;
    this.#refreshing = true;
    const generation = this.#generation;
    const backends = new Set(this.#dirtyBackends);
    this.#dirtyBackends.clear();
    return this.#refreshBackends(hello, generation, backends).then(
      () => waiting?.resolve(),
      (error) => {
        if (waiting) waiting.reject(error);
        else throw error;
      },
    ).finally(() => {
      if (generation !== this.#generation) return;
      this.#refreshing = false;
      if (this.#dirtyBackends.size) void this.#flushRefresh();
    });
  }

  async #refreshBackends(hello: Hello, generation: number, backends: Set<Backend>): Promise<void> {
    const online = (backend: Backend): boolean => hello.backends.some((b) => b.backend === backend && b.online);
    const read = async (backend: Backend, method: Method, params?: Record<string, unknown>): Promise<unknown> => {
      if (!backends.has(backend) || !online(backend)) return null;
      try {
        return await this.rpc(backend, method, params);
      } catch (error) {
        if (generation === this.#generation && method !== "doc.get") this.#log(`${backend} ${method}: ${(error as Error).message}`);
        return null;
      }
    };
    const [hcResponse, tuiResponse, hcDocRaw] = await Promise.all([
      read("hc", "terminal.list"),
      read("tui", "session.snapshot"),
      read("hc", "doc.get", { name: "ovis-layout" }),
    ]);
    if (generation !== this.#generation) return;
    const hcRaw = hcInventory(hcResponse);
    const tuiRaw = tuiInventory(tuiResponse);
    const nextInventory = { ...this.#state.inventory };
    for (const [backend, raw] of [["hc", hcRaw], ["tui", tuiRaw]] as const) {
      // A read that succeeded while a newer invalidation was queued is still a confirmed snapshot (a moment
      // old), so its rows stay as "re-checking"; only a failed or refused read is uncertainty (`stale`).
      if (backends.has(backend) && online(backend)) nextInventory[backend] =
        raw == null || this.#subscriptionFailed.has(backend) ? "stale"
          : this.#dirtyBackends.has(backend) ? "revalidating" : "current";
      if (!backends.has(backend)) continue;
      if (this.#dirtyBackends.has(backend) && this.#staleBackends.has(backend)) continue;
      if (!online(backend) || raw != null) this.#staleBackends.delete(backend);
      else this.#staleBackends.add(backend);
    }
    const hcGone = !online("hc");
    const tuiGone = !online("tui");

    const previous = this.#state.terminals;
    const prevBlocked = new Set(previous.filter((t) => t.status?.state === "blocked").map((t) => t.key));

    const hcRows = hcRaw != null ? fromHcList(hcRaw) : hcGone ? [] : previous.filter((t) => t.backend === "hc");
    const hcExtra = hcRaw != null ? fromHcListDetails(hcRaw) : null;

    const tuiParsed = tuiRaw != null ? fromTuiSnapshot(tuiRaw) : null;
    const tuiExtra = tuiRaw != null ? fromTuiSnapshotDetails(tuiRaw) : null;
    const tuiRows = tuiParsed ? tuiParsed.terminals : tuiGone ? [] : previous.filter((t) => t.backend === "tui");

    const nextTerminals = [...tuiRows, ...hcRows];
    const nextMeta: Record<string, TerminalMeta> = {};
    for (const term of nextTerminals) {
      const details = term.backend === "hc" ? hcExtra : tuiExtra;
      const meta = details ? details.meta[term.key] : this.#state.metaByKey[term.key];
      if (meta) nextMeta[term.key] = meta;
    }

    const tree: TreeNode[] = [
      ...(tuiParsed ? tuiParsed.tree : tuiGone ? [] : this.#state.tree.filter((node) => node.id !== "hc")),
      ...(hcRaw != null
        ? [
            {
              id: "hc",
              label: "herdr-core",
              meta: hcRows.length ? `${hcRows.length} terminal${hcRows.length === 1 ? "" : "s"}` : "empty",
              ...(hcRows.length
                ? { children: hcRows.map((t) => ({ id: t.key, label: t.label, meta: t.status?.state ?? "unknown" })) }
                : {}),
            },
          ]
        : hcGone ? [] : this.#state.tree.filter((node) => node.id === "hc")),
    ];

    const hcDocTree = hcDocRaw != null ? fromHcDoc(hcDocRaw) : hcGone ? [] : this.#state.hcDocTree;
    const now = Date.now();
    const freshNotices: SessionNotice[] = [];
    for (const term of nextTerminals) {
      if (nextInventory[term.backend] === "current" && term.status?.state === "blocked" && !prevBlocked.has(term.key)) {
        const lang = currentLang();
        freshNotices.push({
          id: `blocked:${term.key}`,
          badge: translate(lang, "nav.needsYouLabel"),
          title: translate(lang, "notice.waiting", { pane: displayTitle(term, nextMeta[term.key]) }),
          text: term.status.msg ?? translate(lang, "notice.waitingText", { pane: `${term.backend}:${term.id}` }),
          terminalKey: term.key,
          at: now,
        });
      }
    }

    const validKeys = new Set(nextTerminals.map((t) => t.key));
    // What the backend itself reports as focused, for "follow its focus" and for a restored window.
    const focusedKey = tuiExtra?.focusedPaneId ? `tui:${tuiExtra.focusedPaneId}`
      : nextTerminals.find((t) => t.backend === "hc" && t.focused)?.key ?? null;
    const selected = this.#state.selected && validKeys.has(this.#state.selected)
      ? this.#state.selected
      : (nextTerminals.find((t) => t.focused)?.key ?? nextTerminals[0]?.key ?? null);
    const splitKey = this.#state.splitKey && validKeys.has(this.#state.splitKey) && this.#state.splitKey !== selected
      ? this.#state.splitKey
      : null;

    this.#set({
      syncStatus: this.#staleBackends.size ? "stale" : "ready",
      inventory: nextInventory,
      terminals: nextTerminals,
      tree,
      hcDocTree,
      metaByKey: nextMeta,
      machines: hcExtra?.machines ?? (hcGone ? [] : this.#state.machines),
      workspaces: tuiExtra?.workspaces ?? (tuiGone ? [] : this.#state.workspaces),
      spaceActivity: tuiRaw != null ? spaceActivityOf(tuiRaw) : tuiGone ? new Map() : this.#state.spaceActivity,
      restoreErrors: tuiRaw != null ? restoreErrorsOf(tuiRaw) : tuiGone ? {} : this.#state.restoreErrors,
      tabs: tuiExtra?.tabs ?? (tuiGone ? [] : this.#state.tabs),
      layouts: tuiExtra?.layouts ?? (tuiGone ? [] : this.#state.layouts),
      selected,
      splitKey,
      focusedKey,
      snapshotAt: hcRaw != null || tuiRaw != null || !this.#staleBackends.size ? now : this.#state.snapshotAt,
      notices: freshNotices.length > 0 ? [...freshNotices, ...this.#state.notices].slice(0, 6) : this.#state.notices,
    });
    // Snapshot viewing is read-only, so it can still work against a known pane if the
    // inventory call failed. Never start it before the first inventory attempt settles.
    if (generation === this.#generation && backends.has("tui")) paneReadsFor(this).setReady(!tuiGone);
  }

  #scheduleRefresh(backend: Backend, delayMs: number): void {
    this.#dirtyBackends.add(backend);
    if (this.#refreshing) return;
    if (this.#refreshTimer !== undefined && delayMs !== 0) return;
    clearTimeout(this.#refreshTimer);
    this.#refreshTimer = setTimeout(() => void this.#flushRefresh(), delayMs);
  }

  #refreshBackend(backend: Backend): Promise<void> {
    if (!this.#state.hello || this.#state.status !== "online") return Promise.resolve();
    this.#dirtyBackends.add(backend);
    return this.#flushRefresh();
  }

  attach(terminal: Terminal, handlers: AttachHandlers, initialSize: { cols: number; rows: number } = { cols: 80, rows: 24 }, options: { observe?: true } = {}): AttachController {
    const backend = terminal.backend;
    const id = backend === "tui" ? terminal.key : terminal.id;
    const explicitReady = this.#state.hello?.attachReady === true;
    const stream: Stream = { handlers, nextSeq: 0, streamId: newStreamId(), ready: !explicitReady };
    const target = { hv: 1, terminal: id, streamId: stream.streamId } as const;
    const current = () => this.#controllers.get(id) === stream;
    // Before anything is sent: can this device attach this kind of terminal at all? A bridge that was given no Herdr
    // terminal binary says so in its hello (`nativeTerminalOff`), and the ended bar names what is missing instead of
    // "not available" (observed pane ticket 02: 7475, and every bridge an agent starts without HERDVIEW_HERDR_BIN).
    const tui = this.#state.hello?.backends.find((b) => b.backend === "tui");
    if (backend === "hc" ? !terminal.attachable : this.#state.hello?.scope !== "act" || !tui?.nativeTerminal) {
      handlers.onEnd(this.#state.hello?.scope === "act" && tui?.nativeTerminalOff === "no_herdr_bin" ? HERDR_BIN_MISSING : "Live attach is not available for this terminal");
    } else if (this.#state.status !== "online" || this.#state.syncStatus !== "ready" || !this.#state.hello?.backends.some((b) => b.backend === backend && b.online)) {
      handlers.onEnd("Adapter not ready");
    } else if (this.#state.hello.attachStreamIds !== true) {
      handlers.onEnd("Update the Herdview adapter to enable live streams");
    } else {
      const previous = this.#controllers.get(id);
      this.#controllers.set(id, stream);
      clearTimeout(previous?.timer);
      previous?.handlers.onEnd("reopened");
      if (explicitReady && current()) stream.timer = setTimeout(() => {
        if (!current()) return;
        this.#controllers.delete(id);
        this.#send({ ...target, kind: "attach.close" });
        handlers.onEnd("Timed out opening the live stream");
      }, RPC_DEADLINE_MS);
      const cols = Math.max(20, Math.floor(initialSize.cols || 80));
      const rows = Math.max(5, Math.floor(initialSize.rows || 24));
      const observe = backend === "tui" && options.observe === true ? { observe: true as const } : {};
      if (current() && !this.#send({ ...target, kind: "attach.open", backend, cols, rows, ...observe, ...(explicitReady ? { notifyReady: true as const } : {}) }) && current()) {
        clearTimeout(stream.timer);
        this.#controllers.delete(id);
        handlers.onEnd("Disconnected");
      } else if (current() && !explicitReady) handlers.onReady?.();
    }
    return {
      ack: (seq) => {
        if (!current()) return;
        stream.ackSeq = Math.max(stream.ackSeq ?? -1, seq);
        stream.ackTimer ??= setTimeout(() => {
          stream.ackTimer = undefined;
          const latest = stream.ackSeq;
          stream.ackSeq = undefined;
          if (latest !== undefined && current()) this.#send({ ...target, kind: "attach.ack", seq: latest });
        }, ACK_COALESCE_MS);
      },
      resize: (cols, rows) => {
        if (this.canAct && current() && stream.ready) this.#send({ ...target, kind: "attach.resize", cols, rows });
      },
      // No `canAct`: the screen is asked for, not changed — a device that only watches a pane may ask too.
      repaint: () => {
        if (current() && stream.ready) this.#send({ ...target, kind: "attach.repaint" });
      },
      scroll: (scroll) => {
        if (backend === "tui" && this.canAct && current() && stream.ready) this.#send({ ...scroll, ...target, kind: "attach.scroll" });
      },
      input: (text) => {
        // O8-3b rules 1 and 3: not live → false at once, nothing held back. Live → held until the task ends, so a burst typed in one task
        // (a paste, a key-repeat) leaves as one frame instead of one per call, which the bridge's pacer counted as a flood.
        if (!this.canAct || !current() || !stream.ready) return false;
        const bytes = encoder.encode(text);
        if (bytes.length > INPUT_FRAME_BYTES) return false;
        const pending = this.#input.get(stream);
        if (pending) pending.parts.push({ bytes, chars: codePoints(text) });
        else this.#input.set(stream, { id, parts: [{ bytes, chars: codePoints(text) }] });
        this.#queueInputFlush();
        return true;
      },
      focus: (focused) => {
        if (this.canAct && current() && stream.ready) this.#send({ ...target, kind: "attach.focus", focused });
      },
      close: () => {
        if (!current()) return;
        clearTimeout(stream.timer);
        this.#controllers.delete(id);
        clearTimeout(stream.ackTimer);
        stream.ackTimer = undefined;
        // O8-3b: closing is the caller's own decision — what was typed but not yet sent goes with the stream, unsent.
        this.#input.delete(stream);
        this.#send({ ...target, kind: "attach.close" });
      },
    };
  }

  select(key: string | null): void {
    const splitKey = key && this.#state.splitKey === key ? null : this.#state.splitKey;
    this.#set({ selected: key, splitKey });
  }

  setSplit(key: string | null): void {
    if (key !== null && key === this.#state.selected) return;
    this.#set({ splitKey: key });
  }

  terminal(key: string | null): Terminal | null {
    return key ? (this.#state.terminals.find((t) => t.key === key) ?? null) : null;
  }

  meta(key: string | null): TerminalMeta | undefined {
    return key ? this.#state.metaByKey[key] : undefined;
  }

  // ---- Interactive actions (require scope `act`, enforced by adapter core) ----

  /** Send a prompt to an agent or text line to a shell on either backend. */
  async sendPromptOrText(terminal: Terminal, text: string, options: { asAgentPrompt?: boolean; submit?: boolean } = {}): Promise<void> {
    const generation = this.#generation;
    const submit = options.submit ?? true;
    if (encoder.encode(text).byteLength > COMPOSER_LIMIT_BYTES) throw new Error("Input is too large; use at most 32 KiB at a time.");
    if (terminal.backend === "tui") {
      const status = (this.terminal(terminal.key) ?? terminal).status?.state;
      if (options.asAgentPrompt && status === "blocked") throw new Error("The agent is waiting. Use pane text or keys to reply.");
      if (options.asAgentPrompt) {
        await this.rpc("tui", "agent.prompt", { target: terminal.id, text: text.replace(/\n+$/, "") });
      } else {
        // Herdr brackets the paste when the program requests it, then emits a distinct Enter.
        await this.rpc("tui", "pane.send_input", { pane_id: terminal.id, text, keys: submit ? ["Enter"] : [] });
      }
      if (generation === this.#generation) paneReadsFor(this).invalidate(terminal.id);
      return;
    }
    if (!submit) throw new Error("Paste without Enter is available in the live terminal.");
    await this.rpc("hc", "terminal.send", { terminal: terminal.id, text });
    if (generation === this.#generation) this.#scheduleRefresh("hc", 120);
  }

  /** Raw keystrokes, byte for byte what a terminal would deliver (Herdr `pane.send_text`). */
  async sendText(terminal: Terminal, text: string): Promise<void> {
    if (terminal.backend !== "tui" || !text) throw new Error("Raw input is available on Herdr panes.");
    const generation = this.#generation;
    await this.rpc("tui", "pane.send_text", { pane_id: terminal.id, text });
    if (generation === this.#generation) paneReadsFor(this).invalidate(terminal.id);
  }

  /** A paste into the pane: Herdr brackets it when the program asked for bracketed paste. */
  async sendPaste(terminal: Terminal, text: string): Promise<void> {
    if (terminal.backend !== "tui" || !text) throw new Error("Pasting is available on Herdr panes.");
    const generation = this.#generation;
    if (encoder.encode(text).byteLength > COMPOSER_LIMIT_BYTES) throw new Error("Input is too large; use at most 32 KiB at a time.");
    await this.rpc("tui", "pane.send_input", { pane_id: terminal.id, text, keys: [] });
    if (generation === this.#generation) paneReadsFor(this).invalidate(terminal.id);
  }

  async sendKeys(terminal: Terminal, keys: string[]): Promise<void> {
    const generation = this.#generation;
    if (terminal.backend === "tui") {
      await this.rpc("tui", "pane.send_keys", { pane_id: terminal.id, keys });
      if (generation === this.#generation) paneReadsFor(this).invalidate(terminal.id);
    } else {
      await this.rpc("hc", "terminal.keys", { terminal: terminal.id, keys });
      if (generation === this.#generation) this.#scheduleRefresh("hc", 120);
    }
  }

  async renameTerminal(terminal: Terminal, label: string): Promise<void> {
    const generation = this.#generation;
    const clean = label.trim();
    if (!clean) return;
    if (terminal.backend === "tui") {
      await this.rpc("tui", "pane.rename", { pane_id: terminal.id, label: clean });
    } else {
      await this.rpc("hc", "terminal.label", { terminal: terminal.id, labels: { name: clean } });
    }
    if (generation === this.#generation) await this.#refreshBackend(terminal.backend);
  }

  async splitTuiPane(terminal: Terminal, direction: "right" | "down"): Promise<void> {
    if (terminal.backend !== "tui") return;
    const generation = this.#generation;
    const result = await this.rpc("tui", "pane.split", {
      target_pane_id: terminal.id,
      direction,
      focus: false,
      ...(terminal.cwd ? { cwd: terminal.cwd } : {}),
    });
    await this.#showTuiResult(generation, resultId(result, "pane", "pane_id"));
  }

  async #showTuiResult(generation: number, paneId?: string): Promise<void> {
    if (generation !== this.#generation) return;
    await this.#refreshBackend("tui");
    const key = `tui:${paneId}`;
    if (generation === this.#generation && paneId && this.terminal(key)) this.select(key);
  }

  async createHcTerminal(options: { name?: string; cwd?: string; line?: string; on?: string } = {}): Promise<string | null> {
    const generation = this.#generation;
    const name = options.name?.trim();
    const cwd = options.cwd?.trim();
    const line = options.line?.trim();
    const on = options.on?.trim();
    const result = await this.rpc("hc", "terminal.run", {
      keep: true,
      ...(name ? { name, labels: { name } } : {}),
      ...(cwd ? { cwd } : {}),
      ...(line ? { line } : {}),
      ...(on ? { on } : {}),
    });
    if (generation !== this.#generation) return null;
    await this.#refreshBackend("hc");
    if (generation !== this.#generation) return null;
    if (typeof result === "object" && result !== null && typeof (result as Record<string, unknown>)["address"] === "string") {
      const key = `hc:${(result as Record<string, string>)["address"]}`;
      this.select(key);
      return key;
    }
    return null;
  }

  /** Creates a tab and answers the NEW pane's key (`tui:<root_pane.pane_id>`) when the tab's own answer named it, the
   * session generation did not move and the refreshed inventory holds that terminal; otherwise null. Never the pane
   * that was selected before: a caller that must type into the new pane refuses to type when this is null. */
  async createTuiTab(workspaceId: string, label: string, cwd?: string): Promise<string | null> {
    const generation = this.#generation;
    const initialKeys = new Set(this.#state.terminals.map((item) => item.key));
    const initialSelected = this.#state.selected;
    const result = await this.rpc("tui", "tab.create", {
      workspace_id: workspaceId,
      label: label.trim() || "shell",
      ...(cwd?.trim() ? { cwd: cwd.trim() } : {}),
    });
    if (generation !== this.#generation) return null;
    await this.#refreshBackend("tui");
    if (generation !== this.#generation) return null;
    // Only the exact `root_pane.pane_id` (never the generic `id` fallback) can be a new pane's key,
    // and only when it is nonblank, was not in the inventory before the call, and the refreshed
    // inventory lists it in the requested workspace. A bad answer selects nothing.
    const box = typeof result === "object" && result !== null ? result as Record<string, unknown> : null;
    const root = box && typeof box["root_pane"] === "object" && box["root_pane"] !== null ? box["root_pane"] as Record<string, unknown> : null;
    const raw = root?.["pane_id"];
    if (typeof raw !== "string" || raw.trim() === "") return null;
    const key = `tui:${raw}`;
    if (initialKeys.has(key) || key === initialSelected) return null;
    const terminal = this.terminal(key);
    if (!terminal || terminal.backend !== "tui" || terminal.id !== raw || terminal.workspaceId !== workspaceId) return null;
    this.select(key);
    return key;
  }

  async createTuiWorkspace(options: { label?: string; cwd?: string } = {}): Promise<void> {
    const generation = this.#generation;
    const label = options.label?.trim();
    const cwd = options.cwd?.trim();
    const result = await this.rpc("tui", "workspace.create", { ...(label ? { label } : {}), ...(cwd ? { cwd } : {}) });
    await this.#showTuiResult(generation, resultId(result, "root_pane", "pane_id"));
  }

  async closeTerminal(terminal: Terminal): Promise<void> {
    const generation = this.#generation;
    if (terminal.backend === "tui") {
      await this.rpc("tui", "pane.close", { pane_id: terminal.id });
    } else {
      await this.rpc("hc", "terminal.kill", { terminal: terminal.id });
    }
    if (generation === this.#generation) await this.#refreshBackend(terminal.backend);
  }

  // ---- S6c: herdr-core machine management (E06). Each call is a write: it needs scope `act` (the
  // rpc also re-checks it), never retries, and ends in a refresh so the fleet the view draws is
  // what hc itself answered — never a local guess. ----

  async addMachine(options: { name?: string; session?: string; target?: string; temporary?: boolean; via?: string } = {}): Promise<unknown> {
    if (!this.canAct) throw new Error("Adding a machine needs an interactive host connection (act scope).");
    const generation = this.#generation;
    const result = await this.rpc("hc", "machine.add", addMachineParams(options));
    if (generation === this.#generation) await this.refresh();
    return result;
  }

  /** Dial a machine now instead of at its next retry; the answer carries its line and identity. */
  async connectMachine(machine: string): Promise<unknown> {
    if (!this.canAct) throw new Error("Connecting a machine needs an interactive host connection (act scope).");
    const generation = this.#generation;
    const result = await this.rpc("hc", "machine.connect", machineParams(machine));
    if (generation === this.#generation) await this.refresh();
    return result;
  }

  async renameMachine(machine: string, newName: string): Promise<unknown> {
    if (!this.canAct) throw new Error("Renaming a machine needs an interactive host connection (act scope).");
    const generation = this.#generation;
    const result = await this.rpc("hc", "machine.rename", renameMachineParams(machine, newName));
    if (generation === this.#generation) await this.refresh();
    return result;
  }

  /** Forget a machine after the UI asked again; its terminals keep running there. */
  async removeMachine(machine: string): Promise<unknown> {
    if (!this.canAct) throw new Error("Removing a machine needs an interactive host connection (act scope).");
    const generation = this.#generation;
    const result = await this.rpc("hc", "machine.rm", machineParams(machine));
    if (generation === this.#generation) await this.refresh();
    return result;
  }

  // ---- S5: workspace, tab and pane arrangement (Herdr TUI only; herdr-core has no such layout) ----

  #tuiGeneration(): number {
    if (!this.canAct) throw new Error("A current snapshot and an interactive host connection are required.");
    if (this.#state.inventory.tui === "unavailable" || this.#state.inventory.tui === "offline") throw new Error("The Herdr TUI session is not connected.");
    return this.#generation;
  }

  /** Rename a workspace, tab or pane at its own level; herdr-core panes keep their label path. */
  async renameLevel(target: { kind: "workspace" | "tab"; id: string }, label: string): Promise<void>;
  async renameLevel(target: { kind: "pane"; terminal: Terminal }, label: string): Promise<void>;
  async renameLevel(target: { kind: "workspace" | "tab"; id: string } | { kind: "pane"; terminal: Terminal }, label: string): Promise<void> {
    const clean = label.trim();
    if (!clean) return;
    if (target.kind === "pane") return this.renameTerminal(target.terminal, clean);
    const generation = this.#tuiGeneration();
    if (target.kind === "workspace") await this.rpc("tui", "workspace.rename", { workspace_id: target.id, label: clean });
    else await this.rpc("tui", "tab.rename", { tab_id: target.id, label: clean });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  async closeTuiTab(tabId: string): Promise<void> {
    const generation = this.#tuiGeneration();
    await this.rpc("tui", "tab.close", { tab_id: tabId });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  /** Without `closeGroup` Herdr keeps a workspace that still holds tabs and answers with an error. */
  async closeTuiWorkspace(workspaceId: string, closeGroup = false): Promise<void> {
    const generation = this.#tuiGeneration();
    await this.rpc("tui", "workspace.close", { workspace_id: workspaceId, close_group: closeGroup });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  /** Herdr's own tab order (`tab.move insert_index`), not a device-local preference. */
  async moveTuiTab(tabId: string, insertIndex: number): Promise<void> {
    const generation = this.#tuiGeneration();
    await this.rpc("tui", "tab.move", { tab_id: tabId, insert_index: Math.max(0, Math.floor(insertIndex)) });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  async moveTuiWorkspace(workspaceId: string, insertIndex: number): Promise<void> {
    const generation = this.#tuiGeneration();
    await this.rpc("tui", "workspace.move", { workspace_id: workspaceId, insert_index: Math.max(0, Math.floor(insertIndex)) });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  /** Move a pane beside another of its tab (C13); `focus: false` leaves the reader where it was. */
  async moveTuiPane(paneId: string, targetPaneId: string, split: "right" | "down"): Promise<void> {
    const generation = this.#tuiGeneration();
    await this.rpc("tui", "pane.move", {
      pane_id: paneId,
      focus: false,
      destination: { type: "tab", tab_id: this.#state.terminals.find((item) => item.key === `tui:${targetPaneId}`)?.tabId ?? "", target_pane_id: targetPaneId, split },
    });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  /**
   * E4: move a pane into another tab of its space (`tabId`) or into a new tab of it (`newTab`).
   * The destination is an id, never a position, and a tab destination carries no `target_pane_id`
   * (Herdr appends at the tab's own split). One `pane.move`, then one refresh; a tab that refuses
   * the move answers `changed: false` with a reason, which the caller reads as a sentence.
   */
  async moveTuiPaneToTab(
    paneId: string,
    target: { tabId: string } | { newTab: true },
    workspaceId?: string | null,
  ): Promise<PaneMoveOutcome> {
    const generation = this.#tuiGeneration();
    const result = await this.rpc("tui", "pane.move", {
      pane_id: paneId,
      focus: false,
      destination: "tabId" in target
        ? { type: "tab", tab_id: target.tabId, split: "right" }
        : { type: "new_tab", ...(workspaceId ? { workspace_id: workspaceId } : {}) },
    });
    if (generation === this.#generation) await this.#refreshBackend("tui");
    return paneMoveOutcome(result);
  }

  async swapTuiPanes(paneId: string, otherPaneId: string): Promise<void> {
    const generation = this.#tuiGeneration();
    await this.rpc("tui", "pane.swap", { source_pane_id: paneId, target_pane_id: otherPaneId });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  async zoomTuiPane(paneId: string, mode: "toggle" | "on" | "off" = "toggle"): Promise<void> {
    const generation = this.#tuiGeneration();
    await this.rpc("tui", "pane.zoom", { pane_id: paneId, mode });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  /** The ratio a divider drag asks for; `path` is the split's address inside the tab's layout. */
  async setSplitRatio(tabId: string, path: readonly boolean[], ratio: number): Promise<void> {
    const generation = this.#tuiGeneration();
    await this.rpc("tui", "layout.set_split_ratio", { tab_id: tabId, path: [...path], ratio: Math.max(0.1, Math.min(0.9, ratio)) });
    if (generation === this.#generation) await this.#refreshBackend("tui");
  }

  /** `worktree.list` is read-only; the branch/group rows of the tree come from it. */
  async listWorktrees(): Promise<unknown> {
    if (this.#state.status !== "online" || !this.#state.hello) throw new Error("Adapter not connected");
    return this.rpc("tui", "worktree.list", {});
  }

  async createTuiWorktree(options: { label?: string; branch?: string; base?: string; cwd?: string; path?: string; workspaceId?: string; select?: boolean }): Promise<void> {
    const generation = this.#tuiGeneration();
    const label = options.label?.trim();
    const branch = options.branch?.trim();
    const base = options.base?.trim();
    const cwd = options.cwd?.trim();
    const path = options.path?.trim();
    const result = await this.rpc("tui", "worktree.create", {
      focus: false,
      ...(label ? { label } : {}),
      ...(branch ? { branch } : {}),
      ...(base ? { base } : {}),
      ...(cwd ? { cwd } : {}),
      ...(path ? { path } : {}),
      ...(options.workspaceId ? { workspace_id: options.workspaceId } : {}),
    });
    const record = typeof result === "object" && result !== null ? result as Record<string, unknown> : null;
    const workspaceId = typeof record?.["workspace_id"] === "string" ? record["workspace_id"] as string : undefined;
    if (generation !== this.#generation) return;
    await this.#refreshBackend("tui");
    const root = record && typeof record["root_pane"] === "object" ? record["root_pane"] as Record<string, unknown> : null;
    const paneId = typeof root?.["pane_id"] === "string" ? root["pane_id"] as string : undefined;
    if (options.select !== false && generation === this.#generation && paneId && this.terminal(`tui:${paneId}`)) this.select(`tui:${paneId}`);
    else if (generation === this.#generation && workspaceId) this.#log(`worktree created (${workspaceId})`);
  }

  // ---- S7b: the five methods the operator decision of 01/12 allows (F16/F17/F26 and the write dialogs) ----

  /**
   * F16: one `file.read`. It needs scope `act` (it reaches any path on the host; see hv.ts), and the
   * operator endpoint's own list and the caller's path rule still decide what is asked; `cwd` is the pane's directory so a relative path means what it
   * means in that pane. `limit` is normally 1 (a lookup) or the caller's head-of-file read.
   */
  async readFile(path: string, options: { cwd?: string | null; offset?: number; limit?: number } = {}): Promise<unknown> {
    const cwd = options.cwd?.trim();
    return this.rpc("hc", "file.read", {
      path,
      ...(cwd ? { cwd } : {}),
      ...(options.offset !== undefined ? { offset: Math.max(1, Math.floor(options.offset)) } : {}),
      ...(options.limit !== undefined ? { limit: Math.max(0, Math.floor(options.limit)) } : {}),
    });
  }

  /** F16's write side: only reachable from a dialog that showed the contents and was confirmed. */
  async writeFile(path: string, text: string, options: { cwd?: string | null } = {}): Promise<unknown> {
    if (!this.canAct) throw new Error("Writing a file needs an interactive host connection with a current inventory.");
    const generation = this.#generation;
    const result = await this.rpc("hc", "file.write", {
      path,
      data: encodeBase64(new TextEncoder().encode(text)),
      ...(options.cwd?.trim() ? { cwd: options.cwd.trim() } : {}),
    });
    if (generation === this.#generation) this.#log(`file.write ${path}`);
    return result;
  }

  /** F16's edit side: `edits` are `{old, new}` pairs, all made or none (hc `file.edit`). */
  async editFile(path: string, edits: ReadonlyArray<{ old: string; new: string }>, options: { cwd?: string | null } = {}): Promise<unknown> {
    if (!this.canAct) throw new Error("Editing a file needs an interactive host connection with a current inventory.");
    const generation = this.#generation;
    const result = await this.rpc("hc", "file.edit", {
      path,
      edits: edits.map((edit) => ({ old: edit.old, new: edit.new })),
      ...(options.cwd?.trim() ? { cwd: options.cwd.trim() } : {}),
    });
    if (generation === this.#generation) this.#log(`file.edit ${path}`);
    return result;
  }

  /** F16: herdr-core's own role/command templates (`{templates: TemplateInfo[]}`). */
  async listTemplates(): Promise<unknown> {
    return this.rpc("hc", "templates.list");
  }

  /**
   * F17: put one file beside a live terminal. `data` is base64 of the whole file and one frame carries
   * `PUT_CHUNK_BYTES` raw bytes at most; `s7-attach.ts` plans the frames and refuses a file that does not
   * fit in one, because `terminal.put` has no append and no offset. Nothing is typed: the answer's
   * `path` is what a caller inserts into a draft.
   */
  async putTerminal(terminal: Terminal, file: { name: string; bytes: Uint8Array }): Promise<unknown> {
    if (terminal.backend !== "hc") throw new Error("terminal.put is herdr-core's; a Herdr TUI pane has no such method.");
    if (!this.canAct) throw new Error("Attaching needs an interactive host connection with a current inventory.");
    if (file.bytes.byteLength === 0) throw new Error("The file is empty; there is nothing to put beside the terminal.");
    if (file.bytes.byteLength > PUT_CHUNK_BYTES) {
      throw new Error(`One terminal.put frame carries ${PUT_CHUNK_BYTES} raw bytes; ${file.name} is ${file.bytes.byteLength}. The method has no append, so one file cannot be sent in parts.`);
    }
    const generation = this.#generation;
    const result = await this.rpc("hc", "terminal.put", { terminal: terminal.id, name: file.name, data: encodeBase64(file.bytes) });
    if (generation === this.#generation) this.#log(`terminal.put ${file.name} (${file.bytes.byteLength} bytes)`);
    return result;
  }
}
