/*
 * `ports.list` / `ports.probe` (protocol/ports.ts; learn-orca-paseo-3 ticket 04): the listeners of THIS machine from
 * `/proc/net/tcp{,6}` (st 0A), the process behind each from `ss -ltnpH` when it reads, the owner from the panes
 * Herdr names (`session.snapshot` for a pane's cwd and title, `pane.process_info` for its foreground pids), the
 * kind from the pid's cgroup and the owner. Pure parsers are exported for the tests; every read is injectable.
 * Nothing here talks to Herdr for the list itself (the pane facts do), nothing runs on a remote machine, and the
 * probe stays on loopback with one deadline of 3 s. Measured 2026-12-17 on this machine: `ss -ltnpH` prints
 * `LISTEN 0 5 0.0.0.0:5901 0.0.0.0:* users:(("Xtigervnc",pid=2122,fd=9))` and a line without a process has no
 * `users:` token; `/proc/net/tcp` columns are `sl local_address rem_address st …`.
 */
import { execFile } from "node:child_process";
import {
  PORTS_LIMIT, PROBE_TIMEOUT_MS, connectHostOf, isLoopback, parsePortsListParams, parsePortsProbeParams,
  sortPorts, toPortsProbeResult, toPortsResult,
  type Confidence, type Port, type PortKind, type PortsMethod, type PortsProbeParams, type PortsProbeResult, type PortsResult,
} from "../src/lib/protocol/ports.ts";
import os from "node:os";
import { readlink, readFile } from "node:fs/promises";
import { AdapterError } from "./types.ts";
import { promisify } from "node:util";

export interface Listener { readonly bindHost: string; readonly port: number }
export interface SsProcess { readonly pid: number; readonly processName: string }
/** What Herdr says of one pane: its id, title, cwd, the foreground cwd and the foreground processes with pids. */
export interface PaneFacts {
  readonly paneId: string;
  readonly title: string;
  readonly cwd: string | null;
  readonly foregroundCwd: string | null;
  readonly processes: ReadonlyArray<{ readonly pid: number; readonly name: string; readonly cwd: string | null }>;
}

export interface PortsOptions {
  platform?: string;
  now?: () => number;
  /** `null` when the file is not readable (no `/proc`, or a permission). */
  readProcNet?: (family: "tcp" | "tcp6") => Promise<string | null>;
  /** `null` when `ss` is missing or fails; the list goes on without pids. */
  readSs?: () => Promise<string | null>;
  procCwd?: (pid: number) => Promise<string | null>;
  procCgroup?: (pid: number) => Promise<string | null>;
  /** The panes of this machine; `[]` when Herdr is away (the list goes on, nobody owned). */
  panes?: () => Promise<readonly PaneFacts[]>;
  fetch?: typeof fetch;
  limit?: number;
  log?: (line: string) => void;
}

export interface Ports {
  call(method: PortsMethod, params?: unknown): Promise<unknown>;
  list(): Promise<PortsResult>;
  probe(params: PortsProbeParams): Promise<PortsProbeResult>;
}

// ---- pure parsers ----

const hexByte = (hex: string): string => String(parseInt(hex, 16));

/** `0100007F` → `127.0.0.1` (the kernel writes each 32-bit word little-endian). */
export function decodeProcAddress(hex: string): string | null {
  if (hex.length === 8) {
    const bytes = hex.match(/.{2}/g)?.map(hexByte) ?? [];
    return bytes.length === 4 ? bytes.reverse().join(".") : null;
  }
  if (hex.length === 32) {
    const words = hex.match(/.{8}/g) ?? [];
    if (words.length !== 4) return null;
    const bytes: string[] = [];
    for (const word of words) {
      const b = word.match(/.{2}/g) ?? [];
      if (b.length !== 4) return null;
      bytes.push(...b.reverse());
    }
    const groups = bytes.reduce<string[]>((acc, byte, index) => {
      if (index % 2 === 0) acc.push(`${byte}${bytes[index + 1]}`.toLowerCase().replace(/^0+(?=[0-9a-f])/, ""));
      return acc;
    }, []);
    return compressIpv6(groups);
  }
  return null;
}

/** The longest run of zero groups becomes `::` (once); an all-zero address is `::`. */
export function compressIpv6(groups: readonly string[]): string {
  let best = { start: -1, length: 0 };
  let run = { start: -1, length: 0 };
  groups.forEach((group, index) => {
    if (group === "0" || /^0+$/.test(group)) {
      if (run.start === -1) run = { start: index, length: 1 };
      else run.length += 1;
      if (run.length > best.length) best = { ...run };
    } else run = { start: -1, length: 0 };
  });
  if (best.length < 2) return groups.map((g) => g.replace(/^0+(?=[0-9a-f])/, "")).join(":");
  const head = groups.slice(0, best.start).map((g) => g.replace(/^0+(?=[0-9a-f])/, ""));
  const tail = groups.slice(best.start + best.length).map((g) => g.replace(/^0+(?=[0-9a-f])/, ""));
  return `${head.join(":")}::${tail.join(":")}`;
}

/** The `LISTEN` rows (st `0A`) of a `/proc/net/tcp{,6}` body; a malformed line is skipped, never guessed. */
export function parseProcNet(body: string): Listener[] {
  const out: Listener[] = [];
  const rows = body.split("\n");
  for (const line of rows.slice(1)) {
    const fields = line.trim().split(/\s+/);
    if (fields.length < 4 || fields[3] !== "0A") continue;
    const [hex, portHex] = fields[1]!.split(":");
    const port = Number.parseInt(portHex ?? "", 16);
    const bindHost = hex ? decodeProcAddress(hex) : null;
    if (bindHost === null || !Number.isInteger(port) || port < 1 || port > 65_535) continue;
    out.push({ bindHost, port });
  }
  return out;
}

/** `users:(("node",pid=123,fd=20),("node",pid=124,fd=21))` → the first process; `null` when the line has none. */
export function parseSsUsers(token: string | undefined): SsProcess | null {
  if (!token) return null;
  const match = token ? /^users:\(\("([^"]+)",pid=(\d+),fd=\d+\)/.exec(token) : null;
  const pid = match ? Number(match[2]) : Number.NaN;
  if (!match || pid <= 0 || !Number.isInteger(pid)) return null;
  return { pid, processName: match[1]! };
}

/** `0.0.0.0:5901`, `[::]:22`, `127.0.0.1:1455` → host and port; `*` is the wildcard host. */
export function parseAddrPort(token: string): Listener | null {
  const m = /^\[([^\]]+)\]:(\d+)$/.exec(token) ?? /^(.*):(\d+)$/.exec(token);
  if (!m) return null;
  const port = Number.parseInt(m[2]!, 10);
  if (port < 1 || port > 65_535) return null;
  return { bindHost: m[1] === "*" ? "::" : m[1]!, port };
}

/** The processes of every `ss -ltnpH` line keyed by port (the first wins — v4 and v6 of one socket). */
export function parseSs(body: string): Map<number, SsProcess> {
  const out = new Map<number, SsProcess>();
  const lines = body.split("\n");
  for (const line of lines) {
    const tokens = line.trim().split(/\s+/);
    const usersAt = tokens.findIndex((t) => t.startsWith("users:"));
    if (usersAt < 2) continue;
    const local = parseAddrPort(tokens[usersAt - 2]!);
    const process = parseSsUsers(tokens[usersAt]);
    if (!local || !process || out.has(local.port)) continue;
    out.set(local.port, process);
  }
  return out;
}

const CONTAINER_CGROUP = /docker|containerd|kubepods|lxc|podman|crio|systemd-nspawn/;

/** The kind: a container's cgroup names it; a pane's process is a workspace; everything else is outside. */
export function kindOf(input: { cgroup: string | null; owned: boolean }): PortKind {
  if (input.cgroup && CONTAINER_CGROUP.test(input.cgroup)) return "container";
  return input.owned ? "workspace" : "external";
}

export interface AttributionInput {
  readonly pid?: number;
  readonly processName?: string;
  readonly pidCwd: string | null;
  readonly panes: readonly PaneFacts[];
}

/** The owner of a listener: a foreground process of the pane (`pid`), else a working directory the pane has
 * (`cwd`), else a name the pane's program has (`command`); the first pane in Herdr's order wins each tier. */
export function attribute(input: AttributionInput): { owner: PaneFacts; confidence: Confidence } | null {
  const { pid, processName, pidCwd, panes } = input;
  if (pid !== undefined) {
    const byPid = panes.find((pane) => pane.processes.some((process) => process.pid === pid));
    if (byPid) return { owner: byPid, confidence: "pid" };
  }
  if (pidCwd !== null) {
    const byCwd = panes.find((pane) => (pane.foregroundCwd ?? pane.cwd) === pidCwd || pane.processes.some((process) => process.cwd === pidCwd));
    if (byCwd) return { owner: byCwd, confidence: "cwd" };
  }
  if (processName) {
    const name = processName.toLowerCase();
    const byCommand = panes.find((pane) => pane.processes.some((process) => process.name.toLowerCase() === name));
    if (byCommand) return { owner: byCommand, confidence: "command" };
  }
  return null;
}

/** `<title>` and the favicon link of the first bytes of a page; `null` when the body is not a page. */
export function parseHtmlHead(body: string): { title: string | null; icon: string | null } | null {
  if (!/<html[\s>]|<!doctype html|<head[\s>]/i.test(body) && !/<title[\s>]/i.test(body)) return null;
  const title = /<title[^>]*>([^<]{0,200})<\/title>/i.exec(body)?.[1]?.trim() || null;
  const icon = /<link[^>]+rel=["']?icon[^>]*>/i.exec(body)?.[0]?.match(/href=["']([^"']+)["']/i)?.[1] ?? null;
  return { title, icon: icon && icon.length <= 2_000 ? icon : null };
}

// ---- the pane facts (Herdr) ----

type Row = { readonly [key: string]: unknown };
function isRow(v: unknown): v is Row {
  return !Array.isArray(v) && v !== null && typeof v === "object";
}

/** The panes Herdr names, with their cwd, title and foreground processes (`session.snapshot` then
 * `pane.process_info { pane_id }` per pane; a pane whose process read fails keeps an empty list — the list goes on).
 * `rpc` is the backend's own call to Herdr, so a Herdr that is away leaves `[]` and nothing is owned. */
/** A call into Herdr over the backend's own socket (the list RPC must not recurse into itself). */
export type HerdrCall = (method: string, params: Record<string, unknown> | undefined) => Promise<unknown>;

export async function paneFacts(herdr: HerdrCall): Promise<PaneFacts[]> {
  const raw = await herdr("session.snapshot", {});
  const root = isRow(raw) && isRow(raw["snapshot"]) ? raw["snapshot"] : raw;
  const panes = isRow(root) && Array.isArray(root["panes"]) ? root["panes"] : [];
  const out: PaneFacts[] = [];
  for (const pane of panes) {
    if (!isRow(pane)) continue;
    const paneId = pane["pane_id"] ?? pane["id"];
    if (typeof paneId !== "string" || paneId === "") continue;
    // herdr 0.9.5 names a pane's title `terminal_title` (the fixture's `label` is the older shape); an untitled
    // pane is named by its id.
    const title = [pane["terminal_title_stripped"], pane["terminal_title"], pane["label"]].find((value) => typeof value === "string" && value.trim());
    out.push({
      paneId,
      title: typeof title === "string" ? title.trim() : paneId,
      cwd: typeof pane["cwd"] === "string" ? pane["cwd"] : null,
      foregroundCwd: typeof pane["foreground_cwd"] === "string" ? pane["foreground_cwd"] : null,
      processes: [],
    });
  }
  await Promise.all(out.map(async (facts, index) => {
    try {
      const info = await herdr("pane.process_info", { pane_id: facts.paneId });
      const body = isRow(info) && isRow(info["process_info"]) ? info["process_info"] : info;
      const list = isRow(body) && Array.isArray(body["foreground_processes"]) ? body["foreground_processes"] : [];
      const processes: PaneFacts["processes"][number][] = [];
      for (const entry of list) {
        if (!isRow(entry)) continue;
        const pid = entry["pid"];
        const name = entry["name"];
        const cwd = entry["cwd"];
        if (typeof pid === "number" && Number.isInteger(pid)) {
          processes.push({ pid, name: typeof name === "string" ? name : "", ...(typeof cwd === "string" ? { cwd } : { cwd: null }) });
        }
      }
      out[index] = { ...facts, processes };
    } catch {
      // the pane keeps an empty process list; cwd attribution still applies
    }
  }));
  return out;
}

/** Why a probe socket did not answer: a deadline is `timeout`, anything else is `refused`. */
const probeFailure = (error: unknown): "timeout" | "refused" => {
  if (!(error instanceof Error)) return "refused";
  return error.name === "TimeoutError" || error.name === "AbortError" ? "timeout" : "refused";
};

/** Read only the page prefix, even if a development server keeps its response open. */
async function pagePrefix(page: Response): Promise<string> {
  const reader = page.body?.getReader();
  if (!reader) return "";
  const bytes = new Uint8Array(8_192);
  let used = 0;
  try {
    while (used < bytes.length) {
      const part = await reader.read();
      if (part.done) break;
      const slice = part.value.subarray(0, bytes.length - used);
      bytes.set(slice, used);
      used += slice.length;
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return new TextDecoder().decode(bytes.subarray(0, used));
}

// ---- the adapter ----

const readProcNetDefault = async (family: "tcp" | "tcp6"): Promise<string | null> => {
  try { return await readFile(`/proc/net/${family}`, "utf8"); } catch { return null; }
};
const runSs = promisify(execFile);
const readSsDefault = (): Promise<string | null> =>
  runSs("ss", ["-ltnpH"], { timeout: 3_000, maxBuffer: 4 * 1024 * 1024 }).then((done) => done.stdout, () => null);
/** `/proc/<pid>/cwd` is a symlink: the path is its target. Unreadable (another user's process) → null. */
const procCwdDefault = (pid: number): Promise<string | null> => readlink(`/proc/${pid}/cwd`).catch(() => null);
/** The cgroup lines of a process; a container runtime's name in them is the `container` kind. */
const procCgroupDefault = (pid: number): Promise<string | null> => readFile(`/proc/${pid}/cgroup`, "utf8").catch(() => null);

export function createPorts(options: PortsOptions = {}): Ports {
  const platform = options.platform ?? os.platform();
  const now = options.now ?? Date.now;
  const limit = options.limit ?? PORTS_LIMIT;
  const log = options.log ?? (() => {});
  const readProcNet = options.readProcNet ?? readProcNetDefault;
  const readSs = options.readSs ?? readSsDefault;
  const procCwd = options.procCwd ?? procCwdDefault;
  const procCgroup = options.procCgroup ?? procCgroupDefault;
  const panes = options.panes ?? (async () => []);
  const fetchImpl = options.fetch ?? fetch;

  const list = async (): Promise<PortsResult> => {
    const [v4, v6] = await Promise.all([readProcNet("tcp"), readProcNet("tcp6")]);
    if (v4 === null && v6 === null) {
      return { platform, scannedAt: now(), ports: [], unavailableReason: "/proc/net/tcp is not readable on this machine" };
    }
    const listeners = [...parseProcNet(v4 ?? ""), ...parseProcNet(v6 ?? "")];
    const ssRaw = await readSs();
    const processes = ssRaw === null ? new Map<number, SsProcess>() : parseSs(ssRaw);
    let facts: readonly PaneFacts[] = [];
    try {
      facts = await panes();
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : "no message";
      log(`ports.list: pane facts unavailable: ${reason}`);
    }
    const cwdCache = new Map<number, Promise<string | null>>();
    const cwdOf = (pid: number): Promise<string | null> => {
      let pending = cwdCache.get(pid);
      if (!pending) { pending = procCwd(pid); cwdCache.set(pid, pending); }
      return pending;
    };
    const cgroupCache = new Map<number, Promise<string | null>>();
    const cgroupOf = (pid: number): Promise<string | null> => {
      let pending = cgroupCache.get(pid);
      if (!pending) { pending = procCgroup(pid); cgroupCache.set(pid, pending); }
      return pending;
    };
    const ports: Port[] = [];
    for (const listener of listeners) {
      const process = processes.get(listener.port);
      const pidCwd = process ? await cwdOf(process.pid) : null;
      const cgroup = process ? await cgroupOf(process.pid) : null;
      const match = attribute({ pid: process?.pid, processName: process?.processName, pidCwd, panes: facts });
      const row: Record<string, unknown> = {
        port: listener.port, bindHost: listener.bindHost, connectHost: connectHostOf(listener.bindHost), protocol: "unknown",
        kind: kindOf({ cgroup, owned: match !== null }),
      };
      if (process) { row["pid"] = process.pid; row["processName"] = process.processName; }
      if (match) row["owner"] = { hostId: "local", paneKey: match.owner.paneId, title: match.owner.title, confidence: match.confidence };
      ports.push(row as unknown as Port);
    }
    const sorted = sortPorts(ports);
    return toPortsResult({ platform, scannedAt: now(), ports: sorted.slice(0, limit), ...(sorted.length > limit ? { truncated: true } : {}) })!;
  };

  const probe = async (params: PortsProbeParams): Promise<PortsProbeResult> => {
    const host = params.host.replace(/^\[(.*)\]$/, "$1");
    const urlHost = host.includes(":") ? `[${host}]` : host;
    if (!isLoopback(params.host)) return { ok: false, reason: "refused" };
    const signal = AbortSignal.timeout(PROBE_TIMEOUT_MS);
    const request = (url: string) => fetchImpl(url, { signal, redirect: "manual", headers: { accept: "text/html,*/*;q=0.1" } });
    const initial = `${params.protocol}://${urlHost}:${params.port}/`;
    let protocol = params.protocol;
    let response: Response;
    try {
      response = await request(initial);
      if (response.status >= 300 && response.status < 400) {
        void response.body?.cancel().catch(() => {});
        const target = response.headers.get("location");
        if (!target) return { ok: false, reason: "not-page" };
        const next = new URL(target, initial);
        if (!isLoopback(next.hostname) || (next.protocol !== "http:" && next.protocol !== "https:")) return { ok: false, reason: "not-page" };
        protocol = next.protocol === "https:" ? "https" : "http";
        response = await request(next.href);
      }
    } catch (error) {
      return { ok: false, reason: probeFailure(error) };
    }
    const type = response.headers.get("content-type") ?? "";
    if ((response.status >= 300 && response.status < 400) || !/html|text\/plain/i.test(type)) {
      void response.body?.cancel().catch(() => {});
      return { ok: false, reason: "not-page" };
    }
    try {
      const head = parseHtmlHead(await pagePrefix(response));
      if (!head) return { ok: false, reason: "not-page" };
      return toPortsProbeResult({ ok: true, protocol, title: head.title, icon: head.icon }) ?? { ok: false, reason: "bad-response" };
    } catch (error) {
      return { ok: false, reason: signal.aborted || probeFailure(error) === "timeout" ? "timeout" : "bad-response" };
    }
  };

  return {
    async call(method, params) {
      if (method === "ports.list") {
        const verdict = parsePortsListParams(params);
        if (!verdict.ok) throw new AdapterError(verdict.code, verdict.error);
        return list();
      }
      const verdict = parsePortsProbeParams(params);
      if (!verdict.ok) throw new AdapterError(verdict.code, verdict.error);
      return probe(verdict.value);
    },
    list,
    probe,
  };
}
