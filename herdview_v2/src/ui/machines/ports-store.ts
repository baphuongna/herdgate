/*
 * The ports of one host as the page keeps them (learn-orca-paseo-3 ticket 04). A module store: the machine page's
 * section polls while visible (30 s), the pane menu asks the same store whether a pane owns a port (one scan per
 * 30 s whatever asks), and the rows survive one failed scan and clear on two — Orca's rule, so a list does not
 * blink out on one bad read and does not lie forever. Pure `nextState` for the rule; the RPC goes through the
 * host's own session (`ports.list`, `ports.probe`) and the answers are validated at the door (`toPortsResult`).
 */
import type { HostSession } from "@/lib/client/hosts";
import {
  PORTS_LIST_METHOD, PORTS_PROBE_METHOD, toPortsProbeResult, toPortsResult,
  type Port, type PortsProbeParams, type PortsProbeResult, type PortsResult,
} from "@/lib/protocol/ports";

export const PORTS_SCAN_MS = 30_000;
/** How often "read {ago}" is redrawn between scans. */
export const PORTS_TICK_MS = 10_000;
/** Two failed scans in a row clear the rows. */
export const MAX_FAILED_SCANS = 2;

export type PortsStatus = "idle" | "reading" | "ok" | "failed";
export interface PortsState {
  readonly status: PortsStatus;
  readonly result: PortsResult | null;
  /** Consecutive scans that failed; one keeps the rows, two clear them. */
  readonly failures: number;
  readonly error: string | null;
  /** The last scan that answered (server time), for "read {ago}". */
  readonly scannedAt: number | null;
  /** Probe results by `${port}` of this host; a row draws its title from here. */
  readonly probed: Readonly<Record<number, PortsProbeResult>>;
  /** Probes in flight, by port. */
  readonly probing: readonly number[];
}

export const IDLE_PORTS: PortsState = { status: "idle", result: null, failures: 0, error: null, scannedAt: null, probed: {}, probing: [] };

export type ScanOutcome = { readonly ok: true; readonly result: PortsResult } | { readonly ok: false; readonly error: string };

/** The keep-through-one rule. A failed scan keeps the previous rows when it is the first failure and clears them
 * (saying why) when it is the second; a good scan resets the count. */
export function nextState(prev: PortsState, outcome: ScanOutcome): PortsState {
  if (outcome.ok) return { ...prev, status: "ok", result: outcome.result, failures: 0, error: outcome.result.unavailableReason ?? null, scannedAt: outcome.result.scannedAt };
  const failures = prev.failures + 1;
  if (failures >= MAX_FAILED_SCANS || prev.result === null) {
    return { ...prev, status: "failed", result: prev.result === null ? null : { ...prev.result, ports: [] }, failures, error: outcome.error };
  }
  return { ...prev, status: "failed", failures, error: outcome.error };
}

/** The rows as drawn: the list in the server's order with each probed row's title and protocol merged in. */
export function drawnPorts(state: PortsState): readonly Port[] {
  const ports = state.result?.ports ?? [];
  return ports.map((port) => {
    const probe = state.probed[port.port];
    if (!probe?.ok) return port;
    return { ...port, protocol: probe.protocol, ...(probe.title ? { title: probe.title } : {}) };
  });
}

/** The lowest port a pane owns, if any (the pane menu's one item). */
export function ownedPort(state: PortsState, paneKey: string): Port | null {
  let best: Port | null = null;
  for (const port of drawnPorts(state)) {
    if (port.owner?.paneKey !== paneKey) continue;
    if (best === null || port.port < best.port) best = port;
  }
  return best;
}

export type PortsMethodNames = typeof PORTS_LIST_METHOD | typeof PORTS_PROBE_METHOD;
/** The two calls, through the host's own session (tests inject one). */
export type PortsRpc = (host: HostSession, method: PortsMethodNames, params?: Readonly<Record<string, unknown>> | undefined) => Promise<unknown>;
type Listener = () => void;

export interface PortsStore {
  get(hostId: string): PortsState;
  subscribe(hostId: string, listener: () => void): () => void;
  /** One scan now; callers that share it get the same promise. */
  scan(host: HostSession): Promise<PortsState>;
  /** A scan only when the last answer is older than `scanMs` (or none yet). */
  scanIfStale(host: HostSession): Promise<PortsState>;
  probe(host: HostSession, params: PortsProbeParams): Promise<PortsProbeResult>;
  /** Drops a host's state (a host that left, a test). */
  forget(hostId: string): void;
}

export interface PortsStoreOptions {
  scanMs?: number;
  rpc?: PortsRpc;
  now?: () => number;
}

const defaultRpc: PortsRpc = (host, method, params) => host.rpc("tui", method, params);

/** The words of a failure: an Error says its message; anything else is shown as it serialises. */
function wordsOf(failure: unknown): string {
  const said = failure instanceof Error ? failure.message : null;
  if (said !== null) return said;
  let shown = "unknown failure";
  try {
    shown = JSON.stringify(failure) ?? shown;
  } catch {
    // not serialisable: the fallback words stay
  }
  return shown;
}

export function createPortsStore(options: PortsStoreOptions = {}): PortsStore {
  const scanMs = options.scanMs ?? PORTS_SCAN_MS;
  const rpc = options.rpc ?? defaultRpc;
  const now = options.now ?? (() => Date.now());
  const states = new Map<string, PortsState>();
  const inflight = new Map<string, Promise<PortsState>>();
  const lastAsked = new Map<string, number>();
  const watchers = new Map<string, Set<Listener>>();

  const get = (hostId: string): PortsState => states.get(hostId) ?? IDLE_PORTS;
  const set = (hostId: string, next: PortsState): void => {
    states.set(hostId, next);
    const subs = watchers.get(hostId);
    if (!subs) return;
    for (const fn of subs) fn();
  };
  const scan = (host: HostSession): Promise<PortsState> => {
    if (host.kind !== "local") return Promise.resolve(IDLE_PORTS);
    const id = host.id;
    const running = inflight.get(id);
    if (running) return running;
    set(id, { ...get(id), status: "reading" });
    const pending = (async (): Promise<PortsState> => {
      let outcome: ScanOutcome;
      try {
        const raw = await rpc(host, PORTS_LIST_METHOD, {});
        const result = toPortsResult(raw);
        outcome = result === null ? { ok: false, error: "The adapter's answer was not a ports list" } : { ok: true, result };
      } catch (error) {
        outcome = { ok: false, error: wordsOf(error) };
      }
      const next = nextState(get(id), outcome);
      inflight.delete(id);
      lastAsked.set(id, now());
      set(id, next);
      return next;
    })();
    inflight.set(id, pending);
    return pending;
  };
  const scanIfStale = (host: HostSession): Promise<PortsState> => {
    const last = lastAsked.get(host.id);
    if (last !== undefined && now() - last < scanMs && !inflight.has(host.id)) return Promise.resolve(get(host.id));
    return scan(host);
  };
  const probe = async (host: HostSession, params: PortsProbeParams): Promise<PortsProbeResult> => {
    if (host.kind !== "local") return { ok: false, reason: "refused" };
    const id = host.id;
    set(id, { ...get(id), probing: [...get(id).probing, params.port] });
    let answer: PortsProbeResult = { ok: false, reason: "bad-response" };
    try {
      const raw = await rpc(host, PORTS_PROBE_METHOD, { ...params });
      const parsed = toPortsProbeResult(raw);
      if (parsed) answer = parsed;
    } catch {
      // the words stay the adapter's "bad-response"
    }
    const state = get(id);
    set(id, { ...state, probing: state.probing.filter((port) => port !== params.port), probed: { ...state.probed, [params.port]: answer } });
    return answer;
  };
  const forget = (hostId: string): void => {
    states.delete(hostId);
    lastAsked.delete(hostId);
    watchers.delete(hostId);
  };
  return {
    get,
    subscribe(hostId, listener) {
      const subs = watchers.get(hostId) ?? new Set<Listener>();
      subs.add(listener);
      watchers.set(hostId, subs);
      return () => {
        subs.delete(listener);
      };
    },
    scan,
    scanIfStale,
    probe,
    forget,
  };
}

/** The one store the app uses. */
export const portsStore: PortsStore = createPortsStore();
