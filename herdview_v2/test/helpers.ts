/*
 * Shared fakes for the adapter's tests: a BackendHandler that records every call and answers only
 * what the test arranges, and a device channel that collects what the core sends it, in order.
 * No socket anywhere — the core's tests run it over these.
 */

import { once } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { DeviceChannel } from "../adapter/core.ts";
import type { AttachParams, AttachStream, BackendHandler, EventFields, Notify } from "../adapter/types.ts";
import type { AdapterPayload } from "../src/lib/protocol/hv.ts";
import { decodeBase64 } from "../src/lib/protocol/hv.ts";
import type { Scope } from "../src/lib/protocol/envelope.ts";

/** A fixed window, for *negative* assertions ("nothing may arrive within N ms"); never to wait for a state. */
export const wait = (ms: number): Promise<void> => sleep(ms);

/**
 * Polls `check` until it holds, failing the test after `ms`. The default is 6 s because most callers
 * wait on a round-trip (click → bridge → fake backend → client → DOM) that can exceed half a second
 * under load (`workbench-firefox.mjs` flaked 1/5 at 500 ms); a passing check still returns at once.
 */
export async function until(check: () => boolean, ms = 6000): Promise<void> {
  const end = Date.now() + ms;
  for (;;) {
    if (check()) return;
    if (Date.now() >= end) throw new Error(`condition not met within ${ms} ms`);
    await wait(2);
  }
}

export type RpcResultPayload = Extract<AdapterPayload, { kind: "rpc.result" }>;

/** The one `rpc.result` a device got for `id`, or a thrown error when it is not exactly one. */
export function rpcResultOf(sent: AdapterPayload[], id: string): RpcResultPayload {
  const found = sent.filter((p): p is RpcResultPayload => p.kind === "rpc.result" && p.id === id);
  if (found.length !== 1) throw new Error(`expected exactly one rpc.result for id "${id}", got ${found.length}`);
  return found[0]!;
}

export type AttachDataPayload = Extract<AdapterPayload, { kind: "attach.data" }>;

/** The chunks a device got for `terminal`, in order, decoded from base64. */
export function dataOf(sent: AdapterPayload[], terminal: string): Array<{ seq: number; bytes: Uint8Array }> {
  return sent
    .filter((p): p is AttachDataPayload => p.kind === "attach.data" && p.terminal === terminal)
    .map((p) => ({ seq: p.seq, bytes: decodeBase64(p.chunk) }));
}

export const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

export interface RpcCall {
  method: string;
  params: Record<string, unknown> | undefined;
  scope: Scope;
}

/** A backend behind the core that records everything and answers nothing on its own. */
export class FakeBackend implements BackendHandler {
  readonly backend: "hc" | "tui";
  online = true;
  /** A Herdr TUI that can stream its panes natively (`status().nativeTerminal`, ticket 07 fixtures). */
  nativeTerminal = false;
  /** The TUI backend's reason for having no native terminal (`status().nativeTerminalOff`, observed pane 02). */
  nativeTerminalOff: "no_herdr_bin" | undefined;
  detail: string | undefined;
  /** status() that never settles: hello's own timeout must answer for it. */
  hangStatus = false;
  rpcResult: unknown = null;
  rpcError: Error | null = null;
  /** Answers per method when set (a stateful fake hc); `rpcResult` stays the answer for every other call. */
  rpcHandler: ((method: string, params: Record<string, unknown> | undefined) => unknown) | null = null;
  openAttachError: Error | null = null;
  subscribeError: Error | null = null;

  readonly rpcCalls: RpcCall[] = [];
  readonly subscribeCalls: Array<{ device: string; events: string[] }> = [];
  readonly unsubscribeCalls: string[] = [];
  readonly attachOpens: Array<{ device: string; params: AttachParams }> = [];
  readonly attachCloses: Array<{ device: string; terminal: string }> = [];
  readonly resizes: Array<{ device: string; terminal: string; cols: number; rows: number }> = [];
  readonly repaints: Array<{ device: string; terminal: string }> = [];
  readonly inputs: Array<{ device: string; terminal: string; bytes: Uint8Array }> = [];
  readonly focuses: Array<{ device: string; terminal: string; focused: boolean }> = [];
  readonly credits: Array<{ device: string; terminal: string; bytes: number }> = [];
  readonly dropDeviceCalls: string[] = [];
  closeCount = 0;

  readonly #streams = new Map<string, AttachStream>();
  readonly #listeners = new Map<string, Notify>();

  constructor(backend: "hc" | "tui", detail?: string) {
    this.backend = backend;
    this.detail = detail;
  }

  async status(): Promise<{ online: boolean; detail?: string; nativeTerminal?: true; nativeTerminalOff?: "no_herdr_bin" }> {
    if (this.hangStatus) await new Promise<never>(() => {});
    return { online: this.online, ...(this.detail !== undefined ? { detail: this.detail } : {}), ...(this.nativeTerminal ? { nativeTerminal: true as const } : {}), ...(this.nativeTerminalOff !== undefined ? { nativeTerminalOff: this.nativeTerminalOff } : {}) };
  }

  async rpc(method: string, params: Record<string, unknown> | undefined, scope: Scope): Promise<unknown> {
    this.rpcCalls.push({ method, params, scope });
    if (this.rpcError) throw this.rpcError;
    if (this.rpcHandler) return this.rpcHandler(method, params);
    return this.rpcResult;
  }

  async subscribe(device: string, events: string[], notify: Notify): Promise<void> {
    this.subscribeCalls.push({ device, events });
    if (this.subscribeError) throw this.subscribeError;
    this.#listeners.set(device, notify);
  }

  unsubscribe(device: string): void {
    this.unsubscribeCalls.push(device);
    this.#listeners.delete(device);
  }

  async openAttach(device: string, params: AttachParams, stream: AttachStream): Promise<void> {
    this.attachOpens.push({ device, params });
    if (this.openAttachError) throw this.openAttachError;
    this.#streams.set(`${device}\u0000${params.terminal}`, stream);
  }

  async closeAttach(device: string, terminal: string): Promise<void> {
    this.attachCloses.push({ device, terminal });
  }

  resizeAttach(device: string, terminal: string, cols: number, rows: number): void {
    this.resizes.push({ device, terminal, cols, rows });
  }

  repaintAttach(device: string, terminal: string): void {
    this.repaints.push({ device, terminal });
  }

  inputAttach(device: string, terminal: string, bytes: Uint8Array): void {
    this.inputs.push({ device, terminal, bytes });
  }

  focusAttach(device: string, terminal: string, focused: boolean): void {
    this.focuses.push({ device, terminal, focused });
  }

  creditAttach(device: string, terminal: string, bytes: number): void {
    this.credits.push({ device, terminal, bytes });
  }

  dropDevice(device: string): void {
    this.dropDeviceCalls.push(device);
  }

  close(): void {
    this.closeCount += 1;
  }

  /** The core's stream for one attach, once `openAttach` has been called for it. */
  streamOf(device: string, terminal: string): AttachStream | undefined {
    return this.#streams.get(`${device}\u0000${terminal}`);
  }

  /** What a backend would push a subscribed device. */
  notify(device: string, fields: EventFields): void {
    this.#listeners.get(device)?.(fields);
  }
}

/** One device, as the core sees it: its channel, and everything the core sent it, in order. */
export class FakeDevice {
  readonly sent: AdapterPayload[] = [];
  readonly channel: DeviceChannel;
  readonly id: string;
  readonly scope: Scope;

  constructor(id: string, scope: Scope) {
    this.id = id;
    this.scope = scope;
    this.channel = { device: id, scope, send: (payload) => { this.sent.push(payload); } };
  }

  ofKind(kind: string): AdapterPayload[] {
    return this.sent.filter((p) => p.kind === kind);
  }
}

/** Pacing that never throttles in a test: one token per microsecond, a million in the burst. */
export const FAST_PACE = { msgPerS: 1_000_000, burst: 1_000_000 };

/**
 * A stand-in for Next's request handler (D9): answers 200 and sets its own long `cache-control`
 * (twice: `setHeader` and `writeHead`), so a test sees whether the bridge's `cacheOverride` wins.
 */
export function stubHandler(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader("cache-control", "public, max-age=31536000, immutable");
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.writeHead(200, { "Cache-Control": "public, max-age=999" });
  res.end(req.method === "HEAD" ? undefined : `stub ${req.url ?? ""}`);
}

/**
 * Next, loaded in this process by `createApp`, installs `uncaughtException` and `unhandledRejection` listeners that log
 * the error and keep the process alive. A suite's failed top-level `assert` is exactly such an error: without this the
 * suite printed the failure, closed its browser and app in `finally`, and exited 0, so `scripts/verify.mjs` reported
 * it as a pass. Installed once, after Next: whatever Next swallows still fails the process.
 */
let failOnSwallowedInstalled = false;
function failOnSwallowedErrors(): void {
  if (failOnSwallowedInstalled) return;
  failOnSwallowedInstalled = true;
  const fail = (): void => { process.exitCode = 1; };
  process.on("uncaughtException", fail);
  process.on("unhandledRejection", fail);
}

/** What `startApp` hands back: where the app is, and how to stop it. */
export interface StartedApp {
  readonly url: string;
  readonly port: number;
  /** The fake backends behind the app, so a suite can push stream bytes and read what arrived (ticket 07). */
  readonly hc: FakeBackend;
  readonly tui: FakeBackend | null;
  /** Cut every socket and keep serving: the client reconnects (ticket 07). */
  dropConnections(): void;
  /** learn-3 ticket 03: the presence table and the watcher, when the suite asked for them (`attention` option). */
  readonly attention: {
    readonly presence: import("../adapter/presence.ts").PresenceTable;
    readonly watch: import("../adapter/attention-watch.ts").AttentionWatch;
    /** Every push the watcher decided, as it was handed to the pipe. */
    readonly pushed: Array<{ subscription: import("../src/lib/protocol/push.ts").PushSubscriptionRecord; payload: Record<string, unknown> }>;
  } | null;
  close(): Promise<void>;
}

/**
 * D28 / D9. The one way a suite or test serves herdview_v2: Next (production mode, over the last
 * `next build`) is prepared, its request handler goes to `createBridge` as `handler`, and the bridge
 * listens on a free loopback port — the same wiring as `server/main.ts`, so `/ws` is the real
 * upgrade path. `fixture` picks the backend: "fake" is a `FakeBackend` (no process, no socket).
 *
 * `createBridge`'s `handler` option and `server/` + `adapter/` arrive with ticket 02; the imports are
 * dynamic so the fakes above load without them.
 */
/** learn-3 ticket 03: what a suite may seed into the watcher (the pane's title, the agent's words, the push subscriptions the pipe would find). */
export interface AttentionSeed {
  paneTitle?: import("../adapter/attention-watch.ts").AttentionWatchOptions["paneTitle"];
  preview?: import("../adapter/attention-watch.ts").AttentionWatchOptions["preview"];
  subscriptions?: readonly import("../src/lib/protocol/push.ts").PushSubscriptionRecord[];
}

export async function startApp({ fixture = "fake", dir, seed, seedTui, scope = "act", credentials, attention: attentionSeed, port: listenPort = 0 }: {
  fixture?: "fake";
  dir?: string;
  credentials?: import("../server/device-store.ts").DeviceStore;
  scope?: "act" | "read";
  seed?: (backend: FakeBackend) => void;
  seedTui?: (backend: FakeBackend) => void;
  /** learn-3 ticket 03: the server-side watcher over the fake backends; its presence table and pushes come back. */
  attention?: AttentionSeed;
  /** A fixed port (a screenshot run); 0 picks a free one. */
  port?: number;
} = {}): Promise<StartedApp> {
  if (fixture !== "fake") throw new Error(`startApp: fixture "${fixture}" is not wired yet (real fixtures come with ticket 07)`);
  const root = dir ?? fileURLToPath(new URL("../", import.meta.url));
  const [{ createApp }, { HerdviewCore }, { createBridge }] = await Promise.all([
    import("../server/app-handler.ts"),
    import("../adapter/core.ts"),
    import("../server/bridge.ts"),
  ]);
  const app = await createApp({ dir: root, dev: false });
  failOnSwallowedErrors();
  const hc = new FakeBackend("hc");
  seed?.(hc);
  // A Herdr TUI backend joins only when a suite seeds one: the Machines screen reads its own SSH machines from it.
  const backends: FakeBackend[] = [hc];
  let tui: FakeBackend | null = null;
  if (seedTui) { tui = new FakeBackend("tui"); seedTui(tui); backends.push(tui); }
  let attention: StartedApp["attention"] = null;
  const coreOptions: ConstructorParameters<typeof HerdviewCore>[0] = { backends };
  if (attentionSeed) {
    const [{ createPresence }, { createAttentionWatch }] = await Promise.all([import("../adapter/presence.ts"), import("../adapter/attention-watch.ts")]);
    const presence = createPresence();
    const pushed: NonNullable<StartedApp["attention"]>["pushed"] = [];
    const watch = createAttentionWatch({
      backends,
      presence,
      paneTitle: attentionSeed.paneTitle ?? (async () => null),
      preview: attentionSeed.preview ?? (async () => null),
      push: {
        subscriptions: async () => attentionSeed.subscriptions ?? [],
        deliver: async (subscription, payload) => { pushed.push({ subscription, payload: payload as Record<string, unknown> }); return "sent" as never; },
      },
      notify: (device, data) => { core.notifyDevice(device, data); },
      log: () => {},
    });
    coreOptions.attention = { presence, watch };
    attention = { presence, watch, pushed };
  }
  const core = new HerdviewCore(coreOptions);
  const bridge = createBridge({
    core,
    handler: app.handler,
    scope,
    token: null,
    loopback: true,
    ...(credentials ? { credentials } : {}),
  });
  bridge.server.listen(listenPort, "127.0.0.1");
  await once(bridge.server, "listening");
  const { port } = bridge.server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    hc,
    tui,
    dropConnections: () => bridge.dropConnections(),
    attention,
    async close() {
      const closed = once(bridge.server, "close");
      bridge.close();
      await closed;
      await app.close();
    },
  };
}

/** What `startRealApp` hands back: the app over the real adapter, and how to stop it. */
export interface StartedRealApp {
  readonly url: string;
  readonly port: number;
  close(): Promise<void>;
}

/**
 * Matrix rows `terminal-real`, `terminal-native`, `terminal-pi` (ticket 12): the same wiring as `startApp`, but the
 * core is `buildCore` over the REAL sockets of a disposable `/tmp/hv-real.*` fixture (`scripts/verify.mjs --real`
 * brings it up). Nothing is discovered: every socket and the Herdr executable are given, so a live session is never
 * touched. `tuiTerminalBin` turns native Herdr panes on (v2 draws a Herdr pane only natively).
 */
export async function startRealApp({ hcSocketPath, tuiSocketPath, tuiTerminalBin, backends, dir, log }: {
  hcSocketPath?: string | null; tuiSocketPath?: string | null; tuiTerminalBin?: string; backends?: ("hc" | "tui")[]; dir?: string; log?: (line: string) => void;
}): Promise<StartedRealApp> {
  const root = dir ?? fileURLToPath(new URL("../", import.meta.url));
  const [{ createApp }, { buildCore }, { createBridge }] = await Promise.all([
    import("../server/app-handler.ts"),
    import("../adapter/index.ts"),
    import("../server/bridge.ts"),
  ]);
  const app = await createApp({ dir: root, dev: false });
  failOnSwallowedErrors();
  const core = buildCore({
    ...(backends ? { backends } : {}),
    hcSocketPath: hcSocketPath ?? null,
    tuiSocketPath: tuiSocketPath ?? null,
    ...(tuiTerminalBin ? { tuiTerminalBin } : {}),
    ...(log ? { log } : {}),
  });
  const bridge = createBridge({ core, handler: app.handler, scope: "act", token: null, loopback: true });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const { port } = bridge.server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    async close() {
      const closed = once(bridge.server, "close");
      bridge.close();
      await closed;
      await app.close();
    },
  };
}
