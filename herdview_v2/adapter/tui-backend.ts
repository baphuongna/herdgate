/*
 * A Herdr TUI session server behind the adapter core: its socket API (herdr 0.9.5) over NDJSON
 * (./ndjson.ts). The separate, opt-in native terminal client owns resize and scroll. The JSON
 * API still reads `session.snapshot` and `pane.read`, and publishes lifecycle events. "Events invalidate cached state; they cannot be unconditionally replayed over a snapshot"
 * is the server's rule: on `events_lost` the device takes a fresh snapshot.
 */

import { accessSync, constants, statSync } from "node:fs";
import { Buffer } from "node:buffer";
import type { NativeTerminalOff, TerminalScroll } from "../src/lib/protocol/hv.ts";
import { TuiTerminalControl } from "./tui-terminal.ts";
import { clientSocketPath, herdrCliPath, socketListed, tuiSocketPath, type DiscoverOptions } from "./discovery.ts";
import { NdjsonClient, RpcError } from "./ndjson.ts";
import { isSubagentMethod } from "../src/lib/protocol/subagents.ts";
import { createSubagents } from "./subagents.ts";
import { isTeamMethod } from "../src/lib/protocol/teams.ts";
import { createTeams } from "./teams.ts";
import { createMilestones, type Milestones } from "./milestones.ts";
import { isMilestoneMethod } from "../src/lib/protocol/milestones.ts";
import { isSeriesMethod } from "../src/lib/protocol/series.ts";
import { isGitMethod } from "../src/lib/protocol/git.ts";
import { createGit } from "./git.ts";
import { HERDR_MACHINE_METHOD } from "../src/lib/protocol/herdr-machines.ts";
import { createHerdrMachines, type HerdrMachines } from "./herdr-machines.ts";
import { QUOTA_METHOD } from "../src/lib/protocol/quota.ts";
import { LOOP_STATUS_METHOD } from "../src/lib/protocol/loop.ts";
import { createLoopStatus, type LoopStatus } from "./loop-status.ts";
import { createQuota, type Quota } from "./quota.ts";
import { isPushMethod } from "../src/lib/protocol/push.ts";
import { isPortsMethod } from "../src/lib/protocol/ports.ts";
import { createPush, type Push } from "./push.ts";
import { createPorts, paneFacts, type Ports } from "./ports.ts";
import { isAgentCliMethod } from "../src/lib/protocol/agent-cli.ts";
import { createAgentCli, type AgentCli } from "./agent-cli.ts";
import { isReleaseMethod } from "../src/lib/protocol/release.ts";
import { createReleaseStore, type ReleaseStore } from "./release-records.ts";
import { isFsMethod } from "../src/lib/protocol/fs.ts";
import { isTranscriptMethod } from "../src/lib/protocol/transcript.ts";
import { isSearchMethod } from "../src/lib/protocol/transcript-search.ts";
import { createFs } from "./fs.ts";
import { createTranscript } from "./transcript.ts";
import { createTranscriptSearch, paneTitlesOf, type TranscriptSearch } from "./transcript-search.ts";
import { rpcObserver, type RpcObserver } from "./transport.ts";
import { AdapterError, type BackendHandler, type EventFields, type Notify, type AttachParams, type AttachStream } from "./types.ts";

/** Every lifecycle type the server lists (herdr 0.9.5, "Event subscriptions"). */
export const TUI_EVENT_TYPES = [
  "workspace.created",
  "workspace.updated",
  "workspace.metadata_updated",
  "workspace.renamed",
  "workspace.moved",
  "workspace.reordered",
  "workspace.closed",
  "workspace.focused",
  "tab.created",
  "tab.closed",
  "tab.focused",
  "tab.renamed",
  "tab.moved",
  "pane.created",
  "pane.updated",
  "pane.closed",
  "pane.focused",
  "pane.moved",
  "pane.exited",
  "pane.agent_detected",
  "pane.agent_status_changed",
  "pane.scroll_changed",
  "layout.updated",
  "worktree.created",
  "worktree.opened",
  "worktree.removed",
] as const;

export interface TuiBackendOptions {
  socketPath?: string | null;
  /** A trusted host binary supporting `terminal session control`; omitted means snapshot-only. */
  terminalBin?: string;
  timeoutMs?: number;
  log?: (line: string) => void;
  /** E15: hears every RPC this backend sends herdr, and whether it was refused. */
  observe?: RpcObserver;
  /** Đợt 5: trả lời `agents.*` (thay được trong test); `milestoneIndex` là nguồn Agents của O9-5. */
  subagents?: SubagentsSource;
  /** Ticket 07: answers `team.*` (replaceable in tests); by default the installed plugin's team commands. */
  teams?: { call(method: string, params: unknown): Promise<unknown> };
  /** Thay adapter git (test). Mặc định chạy git trên host, giới hạn trong `worktree.list` của Herdr này. */
  git?: { call(method: string, params: unknown): Promise<unknown> };
  /** Thay adapter file (test). Mặc định đọc/ghi trên host, giới hạn trong `worktree.list` của Herdr này. */
  fs?: { call(method: string, params: unknown): Promise<unknown> };
  /** Ticket 18: thay adapter transcript (test). Mặc định đọc file phiên của đúng pane `agent.list` đã tên, dưới một thư mục phiên. */
  transcript?: { call(method: string, params: unknown): Promise<unknown>; files?: () => Promise<Map<string, { agent: string | null; file: string }>> };
  /** learn-3 ticket 05: thay adapter search (test); mặc định đi cùng adapter transcript ở trên. */
  search?: TranscriptSearch;
  /** Thay phần đọc máy SSH của Herdr TUI (test). Mặc định chạy `herdr machine list/status --json`. */
  herdrMachines?: HerdrMachines;
  /** D13: trả lời `loop.status` (thay được trong test); `loopEnv` là env để tìm state.json của plugin vòng lặp. */
  loopStatus?: LoopStatus;
  loopEnv?: NodeJS.ProcessEnv;
  /** usage-quota (ticket 04): trả lời `quota` bằng đọc trên máy này (thay được trong test). */
  quota?: Quota;
  /** learn-3 ticket 02: the push store and sender (test injects a store with a temp dir). */
  push?: Push;
  /** learn-3 ticket 04: the ports adapter (tests inject readers). */
  ports?: Ports;
  /** learn-4 ticket 06: the agent CLIs on this machine and their registry versions (tests inject a runner and a temp state dir). */
  agentCli?: AgentCli;
  /** O9-4: trả lời `release.list` / `release.read` (thay được trong test) — đọc kho trên máy này. */
  releases?: ReleaseStore;
  releaseEnv?: NodeJS.ProcessEnv;
  /** O9-5: trả lời `milestone.list` (thay được trong test) — gộp registry Agents + kho phát hành của máy này. */
  milestones?: Milestones;
  /** Nền tảng để tìm socket client của Herdr (Windows: pipe theo tên); test truyền `win32` để chạy nhánh đó ở đâu cũng được. */
  platform?: NodeJS.Platform;
  /** Windows: tên dưới `\\.\pipe\` (test bơm vào; mặc định liệt kê trực tiếp). */
  pipes?: () => readonly string[];
}

/** What a backend asks of the Agents side: the `agents.*` RPCs, and (O9-5) the host's milestone index. */
export interface SubagentsSource {
  call(method: string, params: unknown): Promise<unknown>;
  milestoneIndex?(): Promise<unknown>;
}

/** The server's own split: these two take a `pane_id` per entry (an existing pane; there is no wildcard), the rest are session-wide. `pane.output_matched` is not forwarded: it is a wait-for-output watch that also needs `source` and `match`. */
export const PANE_SCOPED_EVENT_TYPES: ReadonlySet<string> = new Set(["pane.agent_status_changed", "pane.scroll_changed"]);

/** What a device hears when the TUI socket is down; the socket path and raw errors go to the local log only. */
const SOCKET_UNAVAILABLE = "Herdr TUI socket unavailable";
/** Reconnect delay after `events_lost`: the base, doubled per consecutive loss, capped. */
export const EVENTS_LOST_BASE_MS = 300;
export const EVENTS_LOST_MAX_MS = 5_000;

/** Delay before subscribing again after the `losses`-th consecutive `events_lost` (1-based). */
export function eventsLostDelayMs(losses: number): number {
  return Math.min(EVENTS_LOST_MAX_MS, EVENTS_LOST_BASE_MS * 2 ** Math.max(0, losses - 1));
}

/** What one device's subscription holds: the session-wide line, the per-pane lines, and a pending re-read of the panes. */
type DeviceSubscription = { stops: Array<() => void>; paneStops: Array<() => void>; paneTimer: ReturnType<typeof setTimeout> | undefined; live: boolean };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
/** Pane ids of a `session.snapshot` answer, wrapped or not. */
export function paneIds(snapshot: unknown): string[] {
  const root = isRecord(snapshot) && isRecord(snapshot["snapshot"]) ? (snapshot["snapshot"] as Record<string, unknown>) : snapshot;
  if (!isRecord(root) || !Array.isArray(root["panes"])) return [];
  const ids: string[] = [];
  for (const pane of root["panes"]) {
    if (!isRecord(pane)) continue;
    const id = str(pane["id"]) ?? str(pane["pane_id"]);
    if (id) ids.push(id);
  }
  return ids;
}
const str = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Herdr 0.9.5 names a session event with an underscore on the wire (`{"event":"pane_closed","data":{"type":"pane_closed",…}}`,
 * likewise `workspace_created`, `tab_focused`, `layout_updated`), though it is subscribed by its dotted name (`pane.closed`).
 * Everything downstream speaks the dotted name: the session's inventory rule (`STRUCTURAL.tui` in lib/client/session.ts) and
 * the pane-scoped re-read below. Left as sent, no change made outside the page (a pane an agent or the TUI opens or closes)
 * ever re-listed the inventory (found by `insights-real`, ticket 12). A dotted name passes unchanged.
 */
const SESSION_EVENT = /^(workspace|tab|pane|layout|worktree)_([a-z][a-z_]*)$/;
export const dottedEventType = (type: string): string => type.replace(SESSION_EVENT, "$1.$2");

/**
 * One pushed line as an event: the server's own shapes are read per field, never predicted. A
 * pushed line is `{event, data, seq?}` (herdr 0.9.5: `{"event":"pane.agent_status_changed","data":{"agent","agent_status","pane_id","workspace_id"}}`,
 * and session events as `{"event":"pane_closed",…}`, named here by the dotted form, `dottedEventType`);
 * the `result`/`params` shapes are kept for a server that answers in them.
 */
export function eventOfLine(line: Record<string, unknown>): EventFields {
  const result = isRecord(line["result"]) ? line["result"] : {};
  const params = isRecord(line["params"]) ? line["params"] : isRecord(result["params"]) ? result["params"] : {};
  const payload = isRecord(line["data"]) ? line["data"] : {};
  const type = dottedEventType(str(line["event"]) ?? str(result["type"]) ?? str(line["method"]) ?? str(params["type"]) ?? "event");
  const pane = str(payload["pane_id"]) ?? str(params["pane_id"]) ?? str(result["pane_id"]) ?? str(line["pane_id"]);
  const data = Object.keys(payload).length > 0 ? payload : Object.keys(params).length > 0 ? params : Object.keys(result).length > 0 ? result : line;
  return {
    type,
    ...(pane ? { pane } : {}),
    ...(typeof line["seq"] === "number" ? { seq: line["seq"] } : {}),
    data,
  };
}

export class TuiBackend implements BackendHandler {
  readonly backend = "tui" as const;
  #client: NdjsonClient | null = null;
  #subs = new Map<string, DeviceSubscription>();
  readonly #socketPath: string | null;
  readonly #timeoutMs: number;
  readonly #log: (line: string) => void;
  readonly #observe: RpcObserver;
  readonly #terminalBin?: string;
  readonly #socketOptions: Pick<DiscoverOptions, "platform" | "pipes">;
  readonly #controls = new Map<string, Map<string, TuiTerminalControl>>();
  readonly #children = new Set<TuiTerminalControl>();
  readonly #subagents: SubagentsSource;
  readonly #git: { call(method: string, params: unknown): Promise<unknown> };
  readonly #fs: { call(method: string, params: unknown): Promise<unknown> };
  readonly #teams: { call(method: string, params: unknown): Promise<unknown> };
  readonly #transcript: { call(method: string, params: unknown): Promise<unknown>; files?: () => Promise<Map<string, { agent: string | null; file: string }>> };
  readonly #search: TranscriptSearch;
  readonly #herdrMachines: HerdrMachines;
  readonly #loopStatus: LoopStatus;
  readonly #quota: Quota;
  readonly #push: Push;
  readonly #ports: Ports;
  readonly #agentCli: AgentCli;
  readonly #releases: ReleaseStore;
  readonly #milestones: Milestones;

  constructor(options: TuiBackendOptions = {}) {
    this.#socketPath = options.socketPath === undefined ? tuiSocketPath() : options.socketPath;
    this.#timeoutMs = options.timeoutMs ?? 10_000;
    this.#log = options.log ?? (() => {});
    this.#observe = options.observe ?? rpcObserver("tui");
    this.#terminalBin = options.terminalBin;
    // Said once, at the start, when Herdr's server is there and only the pane is dead: a bridge that was not told where
    // the Herdr terminal binary is (systemd's PATH has no ~/.local/bin; an agent's shell carries HERDGATE_HERDR_BIN and
    // HERDR_BIN_PATH, not this one) shows no pane, and the reason used to be found only by reading the adapter
    // (2026-12-19, 20 minutes of a session). With no Herdr server at all, that is the louder fact and is logged by status().
    if (!this.#terminalBin && this.#socketPath !== null) this.#log("tui: native terminals are off — this bridge was given no Herdr terminal binary (HERDVIEW_HERDR_BIN); every Herdr pane will say so");
    this.#socketOptions = { platform: options.platform ?? process.platform, pipes: options.pipes };
    // Read-only CLI lookups need Herdr even when native terminal control is not opted into.
    const cli = this.#terminalBin ?? herdrCliPath() ?? undefined;
    this.#subagents = options.subagents ?? createSubagents({ socketPath: this.#socketPath, herdrBin: cli, log: this.#log });
    this.#teams = options.teams ?? createTeams({ socketPath: this.#socketPath, herdrBin: cli, log: this.#log });
    this.#git = options.git ?? createGit({ listWorktrees: () => this.rpc("worktree.list", {}), log: this.#log });
    this.#fs = options.fs ?? createFs({
      listWorktrees: () => this.rpc("worktree.list", {}),
      listSession: () => this.rpc("session.snapshot", {}),
      log: this.#log,
    });
    // Ticket 18: the session file of the one pane asked for, as Herdr's agent.list names it.
    this.#transcript = options.transcript ?? createTranscript({ listAgents: () => this.rpc("agent.list", {}), log: this.#log });
    // learn-3 ticket 05: search reads the session files under the same roots, with the pane map of the transcript adapter.
    this.#search = options.search ?? createTranscriptSearch({
      files: () => (this.#transcript.files ? this.#transcript.files() : new Map()),
      titles: async () => paneTitlesOf(await this.rpc("session.snapshot", {})),
      log: this.#log,
    });
    this.#herdrMachines = options.herdrMachines ?? createHerdrMachines({ herdrBin: cli, log: this.#log });
    // D13: the dev-loop plugin's state.json on this machine — a read, never a Herdr call, never its log.
    this.#loopStatus = options.loopStatus ?? createLoopStatus({ env: options.loopEnv, log: this.#log });
    this.#quota = options.quota ?? createQuota();
    this.#push = options.push ?? createPush({ env: process.env });
    // learn-3 ticket 04: the listeners of this machine; the pane facts come from Herdr (snapshot + process_info).
    this.#ports = options.ports ?? createPorts({ panes: () => paneFacts((method, params) => this.rpc(method, params)), log: this.#log });
    // learn-4 ticket 06: the agent CLIs on this machine; no Herdr call, no remote, no updater.
    this.#agentCli = options.agentCli ?? createAgentCli({ log: this.#log });
    // O9-4: the release-proof store on this machine — the same law: a host-local read, no Herdr call.
    this.#releases = options.releases ?? createReleaseStore({ env: options.releaseEnv, log: this.#log });
    // O9-5: the milestone index. Both sources are host-local (`subagents.milestoneIndex()` and the release
    // store above); asking them the same release env keeps the two views of one store in step.
    this.#milestones = options.milestones ?? createMilestones({
      agents: typeof this.#subagents.milestoneIndex === "function" ? { milestoneIndex: () => this.#subagents.milestoneIndex!() } : null,
      release: { env: options.releaseEnv },
      env: options.releaseEnv,
      log: this.#log,
    });
  }

  get socketPath(): string | null {
    return this.#socketPath;
  }

  #connect(): NdjsonClient {
    if (this.#client) return this.#client;
    if (this.#socketPath === null) throw new AdapterError("no_socket", "no Herdr server socket found (HERDR_SOCKET_PATH, HERDR_SESSION, or ~/.config/herdr/herdr.sock)");
    this.#client = new NdjsonClient(this.#socketPath, this.#timeoutMs);
    return this.#client;
  }

  #runnable(file: string): boolean {
    try {
      accessSync(file, constants.X_OK);
      return statSync(file).isFile();
    } catch {
      return false;
    }
  }

  #hasNativeTerminal(): boolean {
    if (!this.#socketPath || !this.#terminalBin) return false;
    const client = clientSocketPath(this.#socketPath, this.#socketOptions.platform);
    try {
      // Windows has no socket file to stat: Herdr's client pipe is found by name there.
      return this.#runnable(this.#terminalBin) && socketListed(client, this.#socketOptions);
    } catch {
      return false;
    }
  }

  /** What the hello says of Herdr's native terminal: on; off because this bridge has no runnable Herdr terminal binary
   *  (the page names that); or off with the client socket missing — Herdr's server is down, which the pane's general words cover. */
  #nativeTerminalStatus(): { nativeTerminal: true } | { nativeTerminalOff: NativeTerminalOff } | Record<never, never> {
    if (!this.#terminalBin || !this.#runnable(this.#terminalBin)) return { nativeTerminalOff: "no_herdr_bin" };
    return this.#hasNativeTerminal() ? { nativeTerminal: true } : {};
  }

  async status(): Promise<{ online: boolean; detail?: string; nativeTerminal?: true; nativeTerminalOff?: NativeTerminalOff }> {
    if (this.#socketPath === null) {
      this.#log("tui: no Herdr server socket found");
      return { online: false, detail: SOCKET_UNAVAILABLE };
    }
    try {
      // The health probe is an RPC to the server like any other, so the tally counts it too.
      const pong = await this.#connect().request<Record<string, unknown>>("ping", {}, 1500);
      this.#observe("ping");
      const version = typeof pong?.version === "string" && pong.version.trim() ? pong.version.trim() : undefined;
      return { online: true, ...(version ? { detail: version } : {}), ...this.#nativeTerminalStatus() };
    } catch (error) {
      this.#observe("ping", true);
      this.#log(`tui status ${this.#socketPath}: ${errorText(error)}`);
      return { online: false, detail: SOCKET_UNAVAILABLE };
    }
  }

  async rpc(method: string, params: Record<string, unknown> | undefined): Promise<unknown> {
    // `agents.*` không phải method của Herdr: adapter trả lời bằng code plugin Herdgate Agents (cùng session).
    if (isSubagentMethod(method)) return this.#subagents.call(method, params ?? {});
    // `team.*` (ticket 07): the same plugin's team commands, as the identity the plugin resolves for this server.
    if (isTeamMethod(method)) return this.#teams.call(method, params ?? {});
    // `git.*` cũng không phải method của Herdr: adapter chạy git trong worktree Herdr liệt kê.
    if (isGitMethod(method)) return this.#git.call(method, params ?? {});
    // `fs.*` (tab Files): adapter đọc/ghi file trong worktree Herdr liệt kê.
    if (isFsMethod(method)) return this.#fs.call(method, params ?? {});
    // `transcript.*` (ticket 18): adapter đọc file phiên của đúng pane đó, trong thư mục phiên của agent.
    if (isTranscriptMethod(method)) return this.#transcript.call(method, params ?? {});
    // `transcript.search` (learn-3 ticket 05): the walk over this machine's session files; act scope, local only.
    if (isSearchMethod(method)) return this.#search.call(method, params ?? {});
    // Máy SSH của Herdr TUI: Herdr chưa mở qua socket, adapter chạy lệnh CLI read-only của nó.
    if (method === HERDR_MACHINE_METHOD) return this.#herdrMachines.call();
    if (method === LOOP_STATUS_METHOD) return this.#loopStatus.call();
    // `usage.quota` (usage-quota ticket 04): không phải method của Herdr — adapter đọc quota của provider trên máy này.
    if (method === QUOTA_METHOD) return this.#quota.call(params ?? {});
    // `push.*` (learn-3 ticket 02): kho đăng ký và khóa VAPID của server này — không qua socket Herdr.
    if (isPushMethod(method)) return this.#push.call(method, params ?? {});
    // `ports.*` (learn-3 ticket 04): /proc and ss on this machine — not a Herdr method; answered here.
    if (isPortsMethod(method)) return this.#ports.call(method, params ?? {});
    // `agent.cli` / `agent.cliLatest` (learn-4 ticket 06): this machine's binaries and the registry's versions.
    if (isAgentCliMethod(method)) return this.#agentCli.call(method, params ?? {});
    // `release.*` (O9-4) cũng không phải method của Herdr: adapter đọc kho bằng chứng trên máy này.
    if (isReleaseMethod(method)) return this.#releases.call(method, params ?? {});
    // `milestone.list` (O9-5) cũng không phải method của Herdr: hai nguồn trên máy này, đọc thẳng — nên
    // câu trả lời có cả khi socket Herdr chết (route này đứng trước mọi `#connect()` ở dưới). Cùng lý do
    // với `metric.series` (O9-6a): nó đếm CHÍNH các dòng ấy theo ngày, cũng không cần Herdr.
    if (isMilestoneMethod(method) || isSeriesMethod(method)) return this.#milestones.call(method, params ?? {});
    try {
      const result = await this.#connect().request(method, params ?? {});
      this.#observe(method);
      return result;
    } catch (error) {
      this.#observe(method, true);
      // The server's own answer is its contract; a connect error names this machine's paths, so it stays local.
      if (error instanceof RpcError) throw new AdapterError(error.code, error.message);
      this.#log(`tui ${method}: ${errorText(error)}`);
      throw new AdapterError("socket", SOCKET_UNAVAILABLE);
    }
  }

  async subscribe(device: string, events: string[], notify: Notify): Promise<void> {
    this.unsubscribe(device);
    const wanted = events.length > 0 ? events : [...TUI_EVENT_TYPES];
    const sessionTypes = wanted.filter((type) => !PANE_SCOPED_EVENT_TYPES.has(type));
    const paneTypes = wanted.filter((type) => PANE_SCOPED_EVENT_TYPES.has(type));
    const sub: DeviceSubscription = { stops: [], paneStops: [], paneTimer: undefined, live: true };
    this.#subs.set(device, sub);
    await new Promise<void>((resolve, reject) => {
      let attempt = 0;
      let losses = 0; // consecutive `events_lost`; the reconnect delay grows with it
      let settled = false;
      const open = (): void => {
        if (!sub.live) return;
        if (sessionTypes.length === 0) {
          settled = true;
          resolve();
          return;
        }
        const stop = this.#connect().subscribe(
          sessionTypes.map((type) => ({ type })),
          (line) => {
            const event = eventOfLine(line);
            notify(event);
            // the pane-scoped entries name panes one by one: when panes come or go they are read again
            if (paneTypes.length > 0 && (event.type === "pane.created" || event.type === "pane.closed")) this.#paneScopedLater(device, paneTypes, notify, sub);
          },
          (error) => {
            if (!sub.live) return;
            if (error.code === "events_lost") {
              // the server's rule: the device's cache is stale; it takes a fresh snapshot. The
              // subscribe again waits out a capped backoff: a server that keeps losing must not be hammered.
              notify({ type: "events_lost", data: { message: error.message } });
              losses += 1;
              this.#log(`tui events_lost, subscribing again in ${eventsLostDelayMs(losses)} ms`);
              attempt = 0;
              setTimeout(open, eventsLostDelayMs(losses));
              return;
            }
            if (attempt >= 5) {
              // before the first ack the core turns the rejection into `subscribe_failed`; after it, the device is told here
              if (!settled) {
                settled = true;
                reject(new AdapterError(error.code, error.message));
              } else {
                notify({ type: "subscribe_failed", data: { message: error.message } });
              }
              return;
            }
            attempt += 1;
            setTimeout(open, 300 * attempt);
          },
          () => {
            attempt = 0;
            losses = 0;
            if (!settled) {
              settled = true;
              resolve();
            }
          },
        );
        // the previous line is dead by now; keep only the current one, so reconnects do not pile up
        for (const previous of sub.stops.splice(0)) previous();
        sub.stops.push(stop);
      };
      open();
      if (paneTypes.length > 0) this.#paneScopedLater(device, paneTypes, notify, sub);
    });
  }

  #paneScopedLater(device: string, paneTypes: string[], notify: Notify, sub: DeviceSubscription): void {
    if (!sub.live) return;
    if (sub.paneTimer !== undefined) clearTimeout(sub.paneTimer);
    sub.paneTimer = setTimeout(() => void this.#paneScoped(device, paneTypes, notify, sub), 300);
  }

  /** One line for every pane that exists now, an entry per (type, pane); opened again when panes change. */
  async #paneScoped(device: string, paneTypes: string[], notify: Notify, sub: DeviceSubscription): Promise<void> {
    sub.paneTimer = undefined;
    if (!sub.live) return;
    for (const stop of sub.paneStops.splice(0)) stop();
    let panes: string[] = [];
    try {
      panes = paneIds(await this.rpc("session.snapshot", {}));
    } catch (error) {
      this.#log(`tui pane-scoped: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    if (!sub.live || panes.length === 0) return;
    const entries = paneTypes.flatMap((type) => panes.map((pane_id) => ({ type, pane_id })));
    const stop = this.#connect().subscribe(
      entries,
      (line) => notify(eventOfLine(line)),
      (error) => {
        if (!sub.live) return;
        if (error.code === "events_lost") {
          notify({ type: "events_lost", data: { message: error.message } });
          this.#paneScopedLater(device, paneTypes, notify, sub);
          return;
        }
        this.#log(`tui pane-scoped: ${error.code}: ${error.message}`);
      },
      () => {},
    );
    sub.paneStops.push(stop);
  }

  unsubscribe(device: string): void {
    const sub = this.#subs.get(device);
    if (!sub) return;
    sub.live = false;
    if (sub.paneTimer !== undefined) clearTimeout(sub.paneTimer);
    for (const stop of [...sub.stops, ...sub.paneStops]) stop();
    this.#subs.delete(device);
  }

  async openAttach(device: string, params: AttachParams, stream: AttachStream): Promise<void> {
    const pane = /^tui:(w[0-9A-Za-z]+:p[0-9A-Za-z]+)$/.exec(params.terminal)?.[1];
    const bin = this.#terminalBin;
    if (!pane || !bin || !this.#socketPath || !this.#hasNativeTerminal()) {
      throw new AdapterError("native_pane_unavailable", bin ? "Herdr native terminal control is not available" : "Herdr native terminal control is off on this bridge: no terminal binary was given (HERDVIEW_HERDR_BIN)");
    }
    const active = this.#controls.get(device);
    if ((active?.size ?? 0) >= 24 || this.#children.size >= 48) throw new AdapterError("stream_limit", "Too many open Herdr panes");
    const controls = active ?? new Map();
    const control = new TuiTerminalControl(bin, this.#socketPath, pane, params, stream, () => {
      this.#children.delete(control);
      if (controls.get(params.terminal) === control) controls.delete(params.terminal);
      if (controls.size === 0 && this.#controls.get(device) === controls) this.#controls.delete(device);
    });
    this.#children.add(control);
    this.#controls.set(device, controls);
    controls.set(params.terminal, control);
    await control.ready;
  }

  async closeAttach(device: string, terminal: string): Promise<void> {
    await this.#controls.get(device)?.get(terminal)?.close();
  }

  resizeAttach(device: string, terminal: string, cols: number, rows: number): void {
    this.#controls.get(device)?.get(terminal)?.resize(cols, rows);
  }

  repaintAttach(device: string, terminal: string): void {
    this.#controls.get(device)?.get(terminal)?.repaint();
  }

  /** The device's real focus takes the pane's size; blur gives it back to the Herdr TUI. */
  focusAttach(device: string, terminal: string, focused: boolean): void {
    const control = this.#controls.get(device)?.get(terminal);
    if (!control || control.mode() === (focused ? "control" : "observe")) return;
    void control.lease(focused).catch((error: Error) => this.#log(`tui lease ${focused ? "denied" : "released"}: ${error.message}`));
  }

  inputAttach(device: string, terminal: string, bytes: Uint8Array): void {
    this.#controls.get(device)?.get(terminal)?.send({ type: "terminal.input", bytes: Buffer.from(bytes).toString("base64") });
  }

  scrollAttach(device: string, terminal: string, { direction, lines, source, column, row, modifiers }: TerminalScroll): void {
    this.#controls.get(device)?.get(terminal)?.send({ type: "terminal.scroll", direction, lines, source, column, row, modifiers });
  }

  creditAttach(device: string, terminal: string, bytes: number): void {
    this.#controls.get(device)?.get(terminal)?.credit(bytes);
  }

  dropDevice(device: string): void {
    this.unsubscribe(device);
    const controls = this.#controls.get(device);
    this.#controls.delete(device);
    for (const control of controls?.values() ?? []) void control.close();
  }

  close(): void {
    for (const device of this.#controls.keys()) this.dropDevice(device);
    for (const device of [...this.#subs.keys()]) this.unsubscribe(device);
    this.#client = null;
  }
}
