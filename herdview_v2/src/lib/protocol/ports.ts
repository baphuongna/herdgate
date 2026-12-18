/*
 * Ports (learn-orca-paseo-3 ticket 04): what listens on THIS machine, who owns it, and a page probe on demand.
 * Two RPCs the tui adapter answers itself from `/proc` and `ss` — never a Herdr call for the list (the pane
 * facts are), never from a remote machine. The model is validated on the way out AND on the way in
 * (`toPortsResult`): an unknown shape is `null`, never an empty list — the quota parser's rule. Law 8: the
 * list is cut at `PORTS_LIMIT` and says `truncated`.
 */
export const PORTS_LIST_METHOD = "ports.list";
export const PORTS_PROBE_METHOD = "ports.probe";
export const PORTS_METHODS = [PORTS_LIST_METHOD, PORTS_PROBE_METHOD] as const;
export type PortsMethod = (typeof PORTS_METHODS)[number];
export const isPortsMethod = (method: string): method is PortsMethod => (PORTS_METHODS as readonly string[]).includes(method);

export type PortKind = "workspace" | "container" | "external";
/** How the owner was matched: `pid` — the listener is one of the pane's foreground processes (`pane.process_info`,
 * measured 2026-12-17); `cwd` — its working directory is a pane's; `command` — its name matches the pane's
 * program; `none` — nobody. The spec's three, with the strongest added because Herdr names the pids. */
export type Confidence = "pid" | "cwd" | "command" | "none";
export const CONFIDENCE_RANK: Record<Confidence, number> = { pid: 0, cwd: 1, command: 2, none: 3 };

export interface PortOwner {
  readonly hostId: string;
  readonly paneKey: string;
  readonly title: string;
  readonly confidence: Confidence;
}
export interface Port {
  readonly port: number;
  readonly bindHost: string;
  /** Where a browser on this machine reaches it: a wildcard becomes `localhost`. */
  readonly connectHost: string;
  readonly protocol: "http" | "https" | "unknown";
  readonly pid?: number;
  readonly processName?: string;
  readonly kind: PortKind;
  readonly owner?: PortOwner;
  /** The latest URL a pane printed with this port, when one was found (optional; not built yet). */
  readonly advertisedUrl?: string;
  /** The page's `<title>` once probed. */
  readonly title?: string;
}
export interface PortsResult {
  readonly platform: string;
  readonly scannedAt: number;
  readonly ports: readonly Port[];
  /** Set when nothing could be read; the words to show. */
  readonly unavailableReason?: string;
  readonly truncated?: boolean;
}
export interface PortsProbeParams {
  readonly host: string;
  readonly port: number;
  readonly protocol: "http" | "https";
}
export type PortsProbeResult =
  | { readonly ok: true; readonly protocol: "http" | "https"; readonly title: string | null; readonly icon: string | null }
  | { readonly ok: false; readonly reason: "not-page" | "refused" | "timeout" | "bad-response" };

/** Law 8's cut for this list; a machine with more listeners than this is drawn with the cut said. */
export const PORTS_LIMIT = 256;
export const PORTS_TEXT_MAX = 200;
export const PORTS_URL_MAX = 2_000;
export const PROBE_TIMEOUT_MS = 3_000;

const KINDS: ReadonlySet<string> = new Set(["workspace", "container", "external"]);
const PROTOCOLS: ReadonlySet<string> = new Set(["http", "https", "unknown"]);
const CONFIDENCES: ReadonlySet<string> = new Set(["pid", "cwd", "command", "none"]);
const MAX_PORT = 65_535;

type Row = { readonly [key: string]: unknown };
function isRow(v: unknown): v is Row {
  return !Array.isArray(v) && v !== null && typeof v === "object";
}
/** A non-empty string within `max` characters, else null. */
const text = (raw: unknown, max: number): string | null => {
  const str = typeof raw === "string" ? raw : "";
  return str !== "" && str.length <= max ? str : null;
};
/** A TCP port as the model carries it: an integer 1–65535, else null. */
const portNumber = (raw: unknown): number | null => (Number.isInteger(raw) && typeof raw === "number" && raw >= 1 && raw <= MAX_PORT ? raw : null);

/** One row through the door: a field that is not what it says drops the row (the adapter's own shape; a wrong row
 * cannot be drawn, and the rest of the list still can). */
export function toPort(raw: unknown): Port | null {
  if (!isRow(raw)) return null;
  const port = portNumber(raw["port"]);
  const bindHost = text(raw["bindHost"], 64);
  const connectHost = text(raw["connectHost"], 253);
  const protocol = raw["protocol"];
  const kind = raw["kind"];
  if (port === null || bindHost === null || connectHost === null || typeof protocol !== "string" || !PROTOCOLS.has(protocol) || typeof kind !== "string" || !KINDS.has(kind)) return null;
  const pid = typeof raw["pid"] === "number" && Number.isInteger(raw["pid"]) && raw["pid"] > 0 ? raw["pid"] : undefined;
  const row: Record<string, unknown> = { port, bindHost, connectHost, protocol, kind };
  if (pid !== undefined) row["pid"] = pid;
  const processName = text(raw["processName"], 120);
  if (processName !== null) row["processName"] = processName;
  const owner = raw["owner"];
  if (isRow(owner)) {
    const hostId = text(owner["hostId"], 100);
    const paneKey = text(owner["paneKey"], 200);
    const title = text(owner["title"], PORTS_TEXT_MAX);
    const confidence = owner["confidence"];
    if (hostId !== null && paneKey !== null && title !== null && typeof confidence === "string" && CONFIDENCES.has(confidence)) {
      row["owner"] = { hostId, paneKey, title, confidence };
    }
  }
  const advertisedUrl = text(raw["advertisedUrl"], PORTS_URL_MAX);
  if (advertisedUrl !== null) row["advertisedUrl"] = advertisedUrl;
  const title = text(raw["title"], PORTS_TEXT_MAX);
  if (title !== null) row["title"] = title;
  return row as unknown as Port;
}

/** The whole answer through the door. The top level is strict (a wrong shape is `null`, never "no ports"); rows are
 * checked one by one; the list is cut at `PORTS_LIMIT` and says so. */
export function toPortsResult(raw: unknown): PortsResult | null {
  if (!isRow(raw)) return null;
  const platform = text(raw["platform"], 64);
  const scannedAt = raw["scannedAt"];
  if (platform === null || typeof scannedAt !== "number" || !Number.isFinite(scannedAt) || !Array.isArray(raw["ports"])) return null;
  const ports: Port[] = [];
  for (const entry of raw["ports"]) {
    const port = toPort(entry);
    if (port !== null && ports.length < PORTS_LIMIT) ports.push(port);
  }
  const result: Record<string, unknown> = { platform, scannedAt, ports };
  const unavailableReason = text(raw["unavailableReason"], PORTS_TEXT_MAX);
  if (unavailableReason !== null) result["unavailableReason"] = unavailableReason;
  if (raw["truncated"] === true || raw["ports"].length > PORTS_LIMIT) result["truncated"] = true;
  return result as unknown as PortsResult;
}

export function toPortsProbeResult(raw: unknown): PortsProbeResult | null {
  if (!isRow(raw)) return null;
  if (raw["ok"] === true) {
    const protocol = raw["protocol"];
    if (protocol !== "http" && protocol !== "https") return null;
    const title = raw["title"] === null || raw["title"] === undefined ? null : text(raw["title"], PORTS_TEXT_MAX);
    if (title === null && raw["title"] !== null && raw["title"] !== undefined) return null;
    const icon = raw["icon"] === null || raw["icon"] === undefined ? null : text(raw["icon"], PORTS_URL_MAX);
    if (icon === null && raw["icon"] !== null && raw["icon"] !== undefined) return null;
    return { ok: true, protocol, title, icon };
  }
  const reason = raw["reason"];
  if (reason === "not-page" || reason === "refused" || reason === "timeout" || reason === "bad-response") return { ok: false, reason };
  return null;
}

/** `0.0.0.0`, `::` and the empty bind reach this machine as `localhost`; a named address stays. */
export function connectHostOf(bindHost: string): string {
  const host = bindHost.trim();
  if (host === "" || host === "*" || host === "0.0.0.0" || host === "::" || host === "[::]") return "localhost";
  return host;
}

const isIpv6 = (host: string): boolean => host.includes(":") && !host.startsWith("[");
export const isLoopback = (host: string): boolean => {
  if (host.toLowerCase() === "localhost" || host === "::1" || host === "[::1]") return true;
  if (!host.startsWith("127.")) return false;
  const tail = host.slice(4).split(".");
  return tail.length === 3 && tail.every((part) => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
};

/** The URL a tap opens: the advertised one when the page printed one, else the scheme the row knows. */
export function portUrl(port: Pick<Port, "connectHost" | "port" | "protocol" | "advertisedUrl">): string {
  if (port.advertisedUrl && /^https?:\/\/\S+$/.test(port.advertisedUrl)) return port.advertisedUrl;
  const scheme = port.protocol === "https" ? "https" : "http";
  const host = isIpv6(port.connectHost) ? `[${port.connectHost}]` : port.connectHost;
  return `${scheme}://${host}:${port.port}/`;
}

/** Owned first (the stronger match first), then by port. Stable for equal keys. */
export function sortPorts(ports: readonly Port[]): Port[] {
  return [...ports].sort((a, b) => {
    const ra = a.owner ? CONFIDENCE_RANK[a.owner.confidence] : CONFIDENCE_RANK.none;
    const rb = b.owner ? CONFIDENCE_RANK[b.owner.confidence] : CONFIDENCE_RANK.none;
    if (ra !== rb) return ra - rb;
    if (a.port !== b.port) return a.port - b.port;
    return a.connectHost.localeCompare(b.connectHost);
  });
}

export type ParamVerdict<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: string; readonly error: string };

/** `ports.list {}`. A client that names a machine other than this one is refused in words — ports are read on
 * the machine, through its own herdgate (Q4). */
export function parsePortsListParams(params: unknown): ParamVerdict<Record<string, never>> {
  if (params === undefined) return { ok: true, value: {} };
  if (!isRow(params)) return { ok: false, code: "invalid_params", error: "ports.list takes an empty object" };
  const host = params["host"];
  if (host !== undefined && (typeof host !== "string" || (host !== "local" && host !== "localhost"))) {
    return { ok: false, code: "ports_remote", error: "Ports are read on the machine — through its own herdgate" };
  }
  return { ok: true, value: {} };
}

/** `ports.probe { host, port, protocol }`: loopback only, refused before any socket is opened. */
export function parsePortsProbeParams(params: unknown): ParamVerdict<PortsProbeParams> {
  if (!isRow(params)) return { ok: false, code: "invalid_params", error: "ports.probe takes { host, port, protocol }" };
  const host = params["host"];
  if (typeof host !== "string" || host.length === 0 || host.length > 253) return { ok: false, code: "invalid_params", error: "ports.probe: host must be a name" };
  if (!isLoopback(host)) return { ok: false, code: "ports_not_loopback", error: "Only a page on this machine is probed" };
  const port = portNumber(params["port"]);
  if (port === null) return { ok: false, code: "invalid_params", error: "ports.probe: port must be 1–65535" };
  const protocol = params["protocol"] === undefined ? "http" : params["protocol"] === "https" ? "https" : params["protocol"] === "http" ? "http" : null;
  if (protocol === null) return { ok: false, code: "invalid_params", error: "ports.probe: protocol must be http or https" };
  return { ok: true, value: { host, port, protocol } };
}
