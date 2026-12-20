/*
 * Herdview ↔ host-adapter application protocol (`hv`), carried inside herdgate's envelope.
 *
 * On the gate, every WebSocket text frame is herdgate's `{v, t, ...}` envelope and the cloud routes
 * `frame.payload` unread (src/protocol/envelope.ts: ≤ MAX_FRAME_BYTES a frame, ≤ RATE_MSG_PER_S a
 * socket, with RATE_BURST). On a local bridge the same `frame` envelopes ride a plain WebSocket, so
 * the device's code is one for both transports. A peer that sees another `hv` closes the socket.
 *
 * One adapter may expose two backends behind one herdgate host, addressed by `backend`:
 *   - "hc":  herdr-core, the runtime the Herdr desktop app runs terminals on (frontend/ovis's
 *            `server/herdr-core/hc-api.generated.ts` names its methods; the framed client is
 *            vendored at herdview/adapter/hc/). A terminal's output is a real stream: `attach`.
 *   - "tui": a Herdr TUI session server's JSON socket API (herdr 0.9.5, "Socket API"): a live
 *            session read through `session.snapshot` and `pane.read`, driven through
 *            `pane.send_*` and `agent.prompt`. Its public API has no live attach, so there is none.
 * The device never reaches either socket. The adapter enforces the device's scope (`read` | `act`)
 * before a write method, an attach that resizes, or an input frame reaches a backend.
 */

import { decode, encode, MAX_FRAME_BYTES, RATE_BURST, RATE_MSG_PER_S } from "./envelope.ts";
import { LOOP_STATUS_METHOD } from "./loop.ts";
import { RELEASE_READ_METHODS } from "./release.ts";
import { MILESTONE_READ_METHODS } from "./milestones.ts";
import { SERIES_READ_METHODS } from "./series.ts";
import { GIT_READ_METHODS, GIT_WRITE_METHODS } from "./git.ts";
import { FS_METHODS } from "./fs.ts";
import { TRANSCRIPT_METHODS } from "./transcript.ts";
import { SUBAGENT_READ_METHODS, SUBAGENT_WRITE_METHODS } from "./subagents.ts";
import { TEAM_READ_METHODS, TEAM_WRITE_METHODS } from "./teams.ts";
import { HERDR_MACHINE_METHOD } from "./herdr-machines.ts";
import { QUOTA_METHOD } from "./quota.ts";
import { PUSH_METHODS } from "./push.ts";
import { PORTS_LIST_METHOD, PORTS_PROBE_METHOD } from "./ports.ts";
import { AGENT_CLI_METHOD, AGENT_CLI_LATEST_METHOD } from "./agent-cli.ts";
import { SEARCH_METHODS } from "./transcript-search.ts";

export const HV = 1;

export type Backend = "hc" | "tui";
export const BACKENDS: readonly Backend[] = ["hc", "tui"];

/** The envelope's limits, as the adapter reports them in `hello`: the device paces to the same. */
export const LIMITS = { frameBytes: MAX_FRAME_BYTES, msgPerS: RATE_MSG_PER_S, burst: RATE_BURST } as const;

// ---- herdr-core methods (names are herdr-core's own) ----

export const HC_READ_METHODS = [
  "hello",
  "server.status",
  "doc.get",
  "terminal.list",
  "terminal.get",
  "terminal.read",
  "machine.list",
  // F16: herdr-core's own role/command templates (`{templates: TemplateInfo[]}`, `TemplateInfo{
  // name, description, command, error?}`). Its text file read is not here: see `file.read` below.
  "templates.list",
] as const;
export const HC_WRITE_METHODS = [
  "doc.set",
  "terminal.run",
  "terminal.kill",
  "terminal.label",
  "terminal.rm",
  "terminal.send",
  "terminal.keys",
  "machine.exec",
  // S6c: managing the hc core's own machines over SSH. These are writes on every bridge and
  // require `act`, including when the local app is opened through an authenticated share.
  "machine.add",
  "machine.connect",
  "machine.rename",
  "machine.rm",
  // F16: a text file read (`FileReadResult{text, first, last, lines}`). It changes nothing, but it is
  // not a read in the scope sense: herdr-core opens any path the host user can read (herdgate.env with
  // the room token, ~/.ssh, ...), and a `read` device pairs without the host's approval. So it sits
  // with the writes and needs scope `act`, like the SSH leg, whose READ_METHODS (plugin/server/ssh.mjs)
  // never listed it. A `read` device sees what terminals show; it does not browse the disk.
  "file.read",
  // F17: a file beside a live terminal (`terminal.put {terminal, name, data: base64}`, at most 8 MB
  // raw, answers `PutResult{path, bytes}`), and F16's write side used only behind a confirming
  // dialog: `file.write {path, data, cwd?, on?}` and `file.edit {path, edits: [{old, new}]}`. All three
  // change something on the host, so all three are `write` and need scope `act` plus a current
  // inventory. `terminal.put` is one frame per call: the caller splits anything over
  // `session.ts` PUT_CHUNK_BYTES, and no append/offset exists to make it grow.
  "terminal.put",
  "file.write",
  "file.edit",
] as const;
export type HcMethod = (typeof HC_READ_METHODS)[number] | (typeof HC_WRITE_METHODS)[number];

// ---- Herdr TUI socket-API methods (herdr 0.9.5 "Socket API"); `events.subscribe` is `subscribe` here ----

export const TUI_READ_METHODS = [
  "ping",
  "session.snapshot",
  "workspace.list",
  "workspace.get",
  "tab.list",
  "tab.get",
  "pane.list",
  "pane.current",
  "pane.get",
  "pane.layout",
  "pane.read",
  "pane.process_info",
  "pane.wait_for_output",
  "layout.export",
  "worktree.list",
  "agent.list",
  "agent.get",
  "agent.read",
  "agent.explain",
  // F27: which agent definitions this Herdr knows, their versions and warnings. Read-only: Herdr
  // probes its own agent catalog, never whether a command is installed on the machine.
  "server.agent_manifests",
  // Máy SSH của Herdr TUI (`herdr machine list`): adapter chạy lệnh CLI read-only của Herdr, không qua
  // socket (protocol 22 chưa mở máy). Khác fleet `machine.list` của herdr-core. Xem protocol/herdr-machines.ts.
  HERDR_MACHINE_METHOD,
  // Đợt 5: subagent của Herdgate Agents — adapter tự trả lời bằng code plugin, không qua socket Herdr.
  ...SUBAGENT_READ_METHODS,
  // Ticket 07 (herdgate teams): the team board — the plugin's own `team --json`, answered by the adapter.
  ...TEAM_READ_METHODS,
  // Đợt 6: git trong repo Herdr liệt kê — adapter tự chạy git trên host (adapter/git.ts).
  ...GIT_READ_METHODS,
  // D13: trạng thái vòng lặp của plugin dev.herdgate.loop — adapter tự đọc `state.json` trên host
  // (adapter/loop-status.ts), không qua socket Herdr, không lấy logTail (protocol/loop.ts).
  LOOP_STATUS_METHOD,
  // usage-quota (ticket 04): quota của provider trên máy này — họ `usage`, adapter tự đọc (`herdgate usage`), không qua socket Herdr.
  QUOTA_METHOD,
  // learn-3 ticket 02: push của server v2 này — đọc lẫn ghi kho đăng ký trên MÁY NÀY, không động vào Herdr
  // (protocol/push.ts); nằm cùng danh sách để client gọi với kiểu đúng.
  ...PUSH_METHODS,
  /** learn-orca-paseo-3 ticket 03: answered by the core itself, bound to the calling socket. */
  "presence.heartbeat",
  // learn-3 ticket 04: the listeners of THIS machine from /proc and ss — the adapter's own read, no Herdr call
  // for the list (the pane facts are). Read at any scope: a listener's name and owner are not a secret.
  PORTS_LIST_METHOD,
  // O9-4: bằng chứng phát hành — adapter tự đọc kho `records/*.json` trên host
  // (adapter/release-records.ts), không qua socket Herdr: trả lời được cả khi Herdr chết, và chỉ đọc
  // (không có lệnh chạy/duyệt/deploy/rollback nào trong danh sách này). Xem protocol/release.ts.
  ...RELEASE_READ_METHODS,
  // O9-5: chỉ mục mốc — gộp registry Agents với kho phát hành của MÁY NÀY (adapter/milestones.ts),
  // không qua socket Herdr, chỉ đọc. Xem protocol/milestones.ts.
  ...MILESTONE_READ_METHODS,
  // O9-6a: chuỗi số liệu theo ngày — đếm CHÍNH các dòng mốc trên, cùng hai nguồn, cùng hostId, cùng một
  // lần gom. Không cursor (cửa sổ tường minh), không qua socket Herdr, chỉ đọc. Xem protocol/series.ts.
  ...SERIES_READ_METHODS,
  // learn-orca-paseo-4 ticket 06: the agent CLIs on THIS machine (`--version`) and the latest version the npm
  // registry publishes (`npm view`, at most once per agent per 24 h). Answered by the adapter, never Herdr, never
  // a remote machine; nothing here runs an updater. Read at any scope: a version is not a secret.
  AGENT_CLI_METHOD,
  AGENT_CLI_LATEST_METHOD,
] as const;
export const TUI_WRITE_METHODS = [
  "workspace.create",
  "workspace.focus",
  "workspace.rename",
  "workspace.move",
  "workspace.close",
  "tab.create",
  "tab.focus",
  "tab.rename",
  "tab.move",
  "tab.close",
  "pane.split",
  "pane.close",
  "pane.focus_direction",
  "pane.resize",
  "pane.swap",
  "pane.move",
  "pane.zoom",
  "pane.rename",
  "pane.send_text",
  "pane.send_keys",
  "pane.send_input",
  "worktree.create",
  "worktree.open",
  "agent.prompt",
  "pane.clear_agent_authority",
  "pane.release_agent",
  "layout.apply",
  "layout.set_split_ratio",
  "agent.send_keys",
  "agent.rename",
  "agent.focus",
  "agent.start",
  ...SUBAGENT_WRITE_METHODS,
  // Ticket 07: the owner's inbox and a thread carry member text (scope `act`, like a transcript); `team.act` decides.
  ...TEAM_WRITE_METHODS,
  ...GIT_WRITE_METHODS,
  // Đợt 7: tab Files — đọc cũng cần `act` (worktree có thể chứa .env/khoá; xem protocol/fs.ts).
  ...FS_METHODS,
  // Ticket 18: transcript của agent — đọc cũng cần `act` (một phiên có thể chứa secret; xem protocol/transcript.ts).
  ...TRANSCRIPT_METHODS,
  // learn-3 ticket 05: search across session files — a snippet may hold a secret, so `act`; and the core
  // refuses it through the Gate at any scope (localSearch), so a snippet never leaves the machine.
  ...SEARCH_METHODS,
  // learn-3 ticket 04: the page probe opens a socket (to loopback) — on demand, so it needs scope `act`.
  PORTS_PROBE_METHOD,
] as const;
export type TuiMethod = (typeof TUI_READ_METHODS)[number] | (typeof TUI_WRITE_METHODS)[number];

export type Method = HcMethod | TuiMethod;

const HC_READ: ReadonlySet<string> = new Set(HC_READ_METHODS);
const HC_WRITE: ReadonlySet<string> = new Set(HC_WRITE_METHODS);
const TUI_READ: ReadonlySet<string> = new Set(TUI_READ_METHODS);
const TUI_WRITE: ReadonlySet<string> = new Set(TUI_WRITE_METHODS);

/** Whether `method` exists on `backend`, and whether it changes anything there. */
export function classify(backend: Backend, method: string): "read" | "write" | "unknown" {
  if (backend === "hc") return HC_WRITE.has(method) ? "write" : HC_READ.has(method) ? "read" : "unknown";
  return TUI_WRITE.has(method) ? "write" : TUI_READ.has(method) ? "read" : "unknown";
}

// ---- device → adapter ----

/** Ask the adapter what backends and scope sit behind it (used when riding a cloud gate whose envelope hello is the gate's own). */
export interface HelloAsk {
  hv: typeof HV;
  kind: "hello.ask";
}
export interface Rpc {
  hv: typeof HV;
  kind: "rpc";
  backend: Backend;
  id: string;
  method: Method;
  params?: Record<string, unknown>;
}
/** Subscribe to a backend's events. `events` names what to hear; an empty list means everything the adapter forwards. */
export interface Subscribe {
  hv: typeof HV;
  kind: "subscribe";
  backend: Backend;
  events?: string[];
}
export interface Unsubscribe {
  hv: typeof HV;
  kind: "unsubscribe";
  backend: Backend;
}
interface AttachTarget {
  terminal: string;
  /** Unique per open. Absent only on legacy hv:1 clients/streams. */
  streamId?: string;
}

/** Stream a terminal. TUI targets use the `tui:` namespace and require `act`. */
export interface AttachOpen extends AttachTarget {
  hv: typeof HV;
  kind: "attach.open";
  backend: Backend;
  cols: number;
  rows: number;
  history?: number;
  /** Opt into an explicit signal that the backend can accept input. */
  notifyReady?: true;
  /** A Herdr TUI pane: open it observed (live frames, no PTY size, no Herdr resize lock) until the device's real
   *  focus leases control with `attach.focus`. */
  observe?: true;
}
export interface AttachResize extends AttachTarget {
  hv: typeof HV;
  kind: "attach.resize";
  cols: number;
  rows: number;
}
export interface TerminalScroll {
  direction: "up" | "down";
  lines: number;
  source: "wheel" | "page_key";
  column?: number;
  row?: number;
  modifiers?: number;
}
export interface AttachScroll extends AttachTarget, TerminalScroll {
  hv: typeof HV;
  kind: "attach.scroll";
}
/** Raw bytes the user typed, base64. Needs scope `act`. */
export interface AttachInput extends AttachTarget {
  hv: typeof HV;
  kind: "attach.input";
  data: string;
}
export interface AttachFocus extends AttachTarget {
  hv: typeof HV;
  kind: "attach.focus";
  focused: boolean;
}
/**
 * The device lost a frame it could not draw: asks for the whole screen again at the grid asked last (a controller's
 * resize request, an observer reopened — both draw a full frame). No scope needed: neither the grid nor the focus moves.
 */
export interface AttachRepaint extends AttachTarget {
  hv: typeof HV;
  kind: "attach.repaint";
}
/** The device wrote everything up to `seq` to the screen. The adapter keeps its credit with the core in step. */
export interface AttachAck extends AttachTarget {
  hv: typeof HV;
  kind: "attach.ack";
  seq: number;
}
export interface AttachClose extends AttachTarget {
  hv: typeof HV;
  kind: "attach.close";
}

// ---- adapter → device ----

/** Why Herdr's native terminal is off on a backend that is otherwise online: this bridge was given no runnable Herdr
 *  terminal binary (`HERDVIEW_HERDR_BIN`), so none of its Herdr panes can be attached. */
export type NativeTerminalOff = "no_herdr_bin";
export interface BackendStatus {
  backend: Backend;
  online: boolean;
  /** what the backend says of itself: herdr-core's `version`, a Herdr server's `version`/`protocol`, or why it is offline */
  detail?: string;
  /** Herdr's native control stream, including server-side scroll and PTY resize. */
  nativeTerminal?: true;
  /** An online backend without `nativeTerminal`, and why — so the page can say what is missing where the user looks. */
  nativeTerminalOff?: NativeTerminalOff;
}
export interface Hello {
  hv: typeof HV;
  kind: "hello";
  scope: "read" | "act";
  backends: BackendStatus[];
  limits: typeof LIMITS;
  /** Adapter accepts and echoes a unique `streamId` on all attach messages. */
  attachStreamIds?: true;
  attachReady?: true;
  /** Connection-time fragment of what the adapter measured of this device's probes (O8 §3); never a browser sample. */
  health?: HealthSample[];
  /** learn-orca-paseo-3 ticket 03: the server watches attention edges itself and sends `attention.notify`. */
  attention?: true;
}

// ---- health (O8): what each side measured of its own round trips ----

/** The probe a HealthSample counts. A closed set (contract §6.2): nothing else is invented, and `input.echo` waits for a production source. */
export type ProbeKind = "rpc" | "backend.status" | "gate.hello" | "device.rpc";
/** The queues a HealthSample can speak for — a closed set (contract §1.1 rule 6): `transport.events` is the adapter's outbox, `input.items` the device's own input queue (not emitted in O8-1: it is device-wide, not a host's). */
export type HealthQueueKind = "transport.events" | "input.items";
/** What a sample is about: exactly one of `host` | `gate`, plus the backend and method family when it is a backend probe. */
export interface HealthSubject {
  /** The browser's id of the host. Never sent by the adapter (it does not know that id): the browser stamps it at its border (`readHealthSamples`). */
  host?: string;
  /** The Gate a `gate.hello` probe went to. */
  gate?: string;
  backend?: Backend;
  /** The method family before the first dot (`familyOf`), never the full method. Absent for probes without a method. */
  family?: string;
}
export interface HealthQueue {
  /** One of the closed set `QUEUE_KINDS` (protocol/health.ts). */
  kind: HealthQueueKind;
  depth: number;
  /** The cap the source knows (`MAX_QUEUED_EVENTS` for the adapter's outbox); null when it knows none — never "unlimited". */
  max: number | null;
}
/** One probe's latency over the last `windowMs`, counted at `observedAt`. Errors and timeouts count in `n` and in `failed`; percentiles are never substituted. */
export interface HealthSample {
  v: 1;
  source: "adapter" | "browser";
  subject: HealthSubject;
  /** null only on the sample that carries `queue`: a queue reading is not a probe. */
  probeKind: ProbeKind | null;
  observedAt: string;
  windowMs: number;
  n: number;
  /** nearest-rank p50 in whole ms once n ≥ 5, else null */
  p50Ms: number | null;
  /** nearest-rank p95 in whole ms once n ≥ 20, else null */
  p95Ms: number | null;
  failed: number;
  quota: null;
  queue: HealthQueue | null;
}
export type RpcResult =
  | { hv: typeof HV; kind: "rpc.result"; id: string; ok: true; result: unknown }
  | { hv: typeof HV; kind: "rpc.result"; id: string; ok: false; error: { code: string; message?: string; backend?: Backend } };
/** Raw output bytes of one attach, base64, numbered from 0. */
export interface AttachData extends AttachTarget {
  hv: typeof HV;
  kind: "attach.data";
  seq: number;
  chunk: string;
  /** The grid (`[cols, rows]`) a Herdr TUI chunk was drawn for: the device drops a chunk that arrives after its terminal moved to another one. */
  grid?: [number, number];
}
export interface AttachReady extends AttachTarget {
  hv: typeof HV;
  kind: "attach.ready";
}
export interface AttachEnd extends AttachTarget {
  hv: typeof HV;
  kind: "attach.end";
  reason: string;
}
/** Who owns a Herdr TUI pane's PTY size: `observe` (the Herdr TUI), `control` (this device, while it is focused), or
 *  `denied` when the lease was refused or taken away, with the reason. */
export interface AttachLease extends AttachTarget {
  hv: typeof HV;
  kind: "attach.lease";
  state: "observe" | "control" | "denied";
  reason?: string;
}
/** One backend notification. A Herdr TUI server that fell behind answers `events_lost`: the device refreshes. */
export interface Event {
  hv: typeof HV;
  kind: "event";
  backend: Backend;
  type: string;
  terminal?: string;
  pane?: string;
  machine?: string;
  seq?: number;
  data?: unknown;
}

/** The adapter could not make sense of a device payload, or something of the device's own failed outside any rpc. */
export interface HvError {
  hv: typeof HV;
  kind: "error";
  message: string;
  /** the `rpc` it is about, when it is about one */
  id?: string;
}

/** Ask what the adapter measured of this device's probes (O8 §3): answered `health`, touches no backend, allowed at every scope. */
export interface HealthAsk {
  hv: typeof HV;
  kind: "health.ask";
}
/** Samples of the asking device only; the subject carries no `host` (the browser stamps it). */
export interface Health {
  hv: typeof HV;
  kind: "health";
  samples: HealthSample[];
}
export type DevicePayload = HelloAsk | HealthAsk | Rpc | Subscribe | Unsubscribe | AttachOpen | AttachResize | AttachScroll | AttachInput | AttachFocus | AttachAck | AttachRepaint | AttachClose;
export type AdapterPayload = Hello | RpcResult | AttachData | AttachReady | AttachEnd | AttachLease | Event | HvError | Health;
export type HvPayload = DevicePayload | AdapterPayload;

const DEVICE_KINDS: ReadonlySet<string> = new Set([
  "hello.ask",
  "health.ask",
  "rpc",
  "subscribe",
  "unsubscribe",
  "attach.open",
  "attach.resize",
  "attach.scroll",
  "attach.input",
  "attach.focus",
  "attach.ack",
  "attach.repaint",
  "attach.close",
]);
const ADAPTER_KINDS: ReadonlySet<string> = new Set(["hello", "health", "rpc.result", "attach.data", "attach.ready", "attach.lease", "attach.end", "event", "error"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
export function isBackend(value: unknown): value is Backend {
  return value === "hc" || value === "tui";
}

function validAttachTarget(value: Record<string, unknown>): boolean {
  const id = value["streamId"];
  return typeof value["terminal"] === "string" && (id === undefined || (typeof id === "string" && /^[0-9a-f]{32}$/.test(id)));
}

/** A syntactically valid payload of this `hv` from a device. */
export function isDevicePayload(value: unknown): value is DevicePayload {
  if (!isRecord(value) || value["hv"] !== HV || typeof value["kind"] !== "string") return false;
  if (!DEVICE_KINDS.has(value["kind"])) return false;
  if (value["kind"] === "hello.ask" || value["kind"] === "health.ask") return true;
  if (value["kind"] === "rpc") return isBackend(value["backend"]) && typeof value["method"] === "string" && typeof value["id"] === "string";
  if (value["kind"] === "subscribe" || value["kind"] === "unsubscribe") return isBackend(value["backend"]);
  if (!validAttachTarget(value)) return false;
  if (value["kind"] === "attach.open") return isBackend(value["backend"]);
  if (value["kind"] === "attach.scroll") {
    const bounded = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
    return (value["direction"] === "up" || value["direction"] === "down") && bounded(value["lines"], 1, 128)
      && (value["source"] === "wheel" || value["source"] === "page_key")
      && [value["column"], value["row"]].every((v) => v === undefined || bounded(v, 0, 1023))
      && (value["modifiers"] === undefined || bounded(value["modifiers"], 0, 7));
  }
  return true;
}
/** A syntactically valid payload of this `hv` from an adapter. */
export function isAdapterPayload(value: unknown): value is AdapterPayload {
  if (!isRecord(value) || value["hv"] !== HV || typeof value["kind"] !== "string") return false;
  return ADAPTER_KINDS.has(value["kind"]) && (!value["kind"].startsWith("attach.") || validAttachTarget(value));
}

/** Wraps a payload in a `frame` envelope, ready for the socket. */
export function frame(payload: HvPayload): string {
  return encode({ t: "frame", payload });
}
/** The payload of a `frame` envelope of this `hv`, or `null` for anything else. */
export function unframe(text: string): HvPayload | null {
  const envelope = decode(text);
  if (envelope === null || envelope["t"] !== "frame") return null;
  const payload = envelope["payload"];
  return isDevicePayload(payload) || isAdapterPayload(payload) ? payload : null;
}

export function encodeBase64(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
export function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
