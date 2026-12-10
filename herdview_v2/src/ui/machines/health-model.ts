/*
 * FleetHealth's model (O8-2; design Operate §3.3, §5; contract O8-health-core §1.1): the layers of
 * one host built from what the page already knows — the Gate's roster mark, the adapter's status, the
 * backends' hello — each with its own mark and none read off another; and the rows the section draws
 * from the host's HealthSamples. Pure: `now` comes in, nothing here reads a clock, the same input
 * gives the same output. A sample of another host never gets in; a missing percentile stays missing;
 * a stale sample keeps its own time; a queue reading is a line of its own, never "running".
 */
import type { HealthQueueKind, HealthSample, ProbeKind } from "@/lib/protocol/hv";
// A relative import with its extension: node:test loads this module directly (the `@/` alias is the bundler's).
import { WINDOW_MS } from "../../lib/protocol/health.ts";

export type LayerSource = "gate" | "adapter" | "backend";
export type LayerState = "current" | "error" | "unknown";
/** One layer of `host · Gate → adapter → hc/TUI`: what the page knows of it, and when it knew. */
export interface LayerObservation {
  source: LayerSource;
  /** The Gate's endpoint, `"adapter"`, or the backend's name. */
  id: string;
  state: LayerState;
  /** ISO, when this layer last confirmed something; null when it never did. */
  at: string | null;
  detail?: string;
}

/** What the page already holds about a host, without the session object (so this runs in node too). */
export interface LayerFacts {
  /** `SessionState.status` as the host draws it. */
  status: string;
  detail: string | null;
  hello: { backends: readonly { backend: string; online: boolean; detail?: string }[] } | null;
  /** `SessionState.inventory[backend]`: "current" is a confirmed snapshot. */
  inventory: Readonly<Record<string, string>>;
  snapshotAt: number | null;
  /** `host.identity?.gate`; null for the local host, which has no Gate layer. */
  gate: string | null;
  gateProbes: readonly { gate: string; ok: boolean; at: number; error?: string }[];
  /** This browser's `gate.hello` samples (they carry `subject.gate`, never a host). */
  gateSamples: readonly HealthSample[];
  /** When this browser last measured a round trip to the adapter (`device.rpc`), as ISO; null when never. */
  lastRpcAt: string | null;
  now: number;
}

const iso = (at: number | null): string | null => (at === null ? null : new Date(at).toISOString());
const latest = (samples: readonly HealthSample[]): HealthSample | null =>
  samples.reduce<HealthSample | null>((newest, sample) => (!newest || sample.observedAt > newest.observedAt ? sample : newest), null);

/**
 * The layers of one host, in the order a request travels: Gate (a paired host only), adapter, then
 * every backend the hello names. Each layer speaks for itself — a Gate that did not answer does not
 * make the backends offline, and a backend's hello says nothing about the Gate.
 */
export function layersOf(facts: LayerFacts): LayerObservation[] {
  const out: LayerObservation[] = [];
  if (facts.gate !== null) {
    const gate = facts.gate;
    const probe = facts.gateProbes.find((item) => item.gate === gate) ?? null;
    const sample = latest(facts.gateSamples.filter((item) => item.probeKind === "gate.hello" && item.subject.gate === gate));
    if (probe) {
      out.push(probe.ok
        ? { source: "gate", id: gate, state: "current", at: iso(probe.at) }
        : { source: "gate", id: gate, state: "error", at: iso(probe.at), detail: probe.error });
    } else if (sample) {
      out.push({ source: "gate", id: gate, state: sample.failed === sample.n ? "error" : "current", at: sample.observedAt });
    } else out.push({ source: "gate", id: gate, state: "unknown", at: null });
  }
  // The adapter: its status as the host draws it; its mark is the last round trip this browser measured to it.
  const adapter: LayerObservation = {
    source: "adapter",
    id: "adapter",
    state: facts.status === "online" ? "current" : facts.status === "connecting" || facts.status === "reconnecting" ? "unknown" : "error",
    at: facts.lastRpcAt,
    ...(facts.detail ? { detail: facts.detail } : {}),
  };
  out.push(adapter);
  const backends = facts.hello?.backends ?? [];
  if (backends.length === 0) out.push({ source: "backend", id: "backend", state: "unknown", at: null });
  for (const backend of backends) {
    // The state is the hello's own word about this backend; the mark is the inventory this page
    // confirmed for it ("current", or "revalidating" — a confirmed snapshot being checked again).
    const confirmed = backend.online && ["current", "revalidating"].includes(facts.inventory[backend.backend] ?? "");
    out.push({
      source: "backend",
      id: backend.backend,
      state: backend.online ? "current" : "error",
      at: confirmed ? iso(facts.snapshotAt) : null,
      ...(backend.detail ? { detail: backend.detail } : {}),
    });
  }
  return out;
}

export type RowState = "current" | "stale" | "few" | "none";
export interface ProbeRow {
  kind: "probe";
  key: string;
  source: HealthSample["source"];
  probeKind: ProbeKind;
  backend: "hc" | "tui" | null;
  family: string | null;
  gate: string | null;
  state: RowState;
  n: number;
  failed: number;
  p50Ms: number | null;
  p95Ms: number | null;
  observedAt: string;
  windowMs: number;
}
export interface QueueRow {
  kind: "queue";
  key: string;
  source: HealthSample["source"];
  queueKind: HealthQueueKind;
  depth: number;
  max: number | null;
  state: "current" | "stale";
  observedAt: string;
}
/** The source has no sample for this host at all — not "0", not a latency. */
export interface NoneRow { kind: "none"; key: string; source: HealthSample["source"] }
/** Every family was asked in the window and counted nothing. */
export interface EmptyWindowRow { kind: "emptyWindow"; key: string }
/** `quota: null` on every sample: there is no quota source yet — never "unlimited". */
export interface QuotaNoneRow { kind: "quotaNone"; key: string }
export type HealthRow = ProbeRow | QueueRow | NoneRow | EmptyWindowRow | QuotaNoneRow;

export interface RowsInput {
  target: string;
  samples: readonly HealthSample[] | null;
  layers: readonly LayerObservation[];
  gateSamples: readonly HealthSample[];
  now: number;
  /** Kept in the signature: the rows do not depend on a read in flight (the old ones stay as they are). */
  reading?: boolean;
  readError?: string | null;
}

const PROBE_ORDER: readonly ProbeKind[] = ["rpc", "backend.status", "gate.hello", "device.rpc"];
const KIND_ORDER = { probe: 0, queue: 1, none: 2, emptyWindow: 3, quotaNone: 4 } as const;
const text = (a: string | null, b: string | null): number => (a ?? "") < (b ?? "") ? -1 : (a ?? "") > (b ?? "") ? 1 : 0;

/**
 * The rows of one host at `now`, sorted stably: probes (adapter first, then this browser's; by
 * probe, backend, family), the queue readings, then one line per source without any sample, the
 * "nothing in the window" line when every family counted 0, and the quota line. Only samples whose
 * `subject.host` is the target get in (a Gate's samples by the Gate the target's identity names);
 * a percentile is drawn only when it is there; a sample older than its window keeps its own
 * `observedAt` and reads "stale". A probe that counted 0 is not a row.
 */
export function rowsOf({ target, samples, layers, gateSamples, now }: RowsInput): HealthRow[] {
  if (samples === null) return [];
  const gate = layers.find((layer) => layer.source === "gate")?.id ?? null;
  const mine = samples.filter((sample) => sample.subject.host === target);
  const probes: ProbeRow[] = [];
  const queues: QueueRow[] = [];
  let inWindow = 0;
  let inWindowZero = 0;
  const file = (sample: HealthSample, gateRow: boolean): void => {
    const age = now - Date.parse(sample.observedAt);
    const stale = age > sample.windowMs;
    if (sample.probeKind === null) {
      if (sample.queue) queues.push({ kind: "queue", key: `queue:${sample.queue.kind}:${sample.source}`, source: sample.source, queueKind: sample.queue.kind, depth: sample.queue.depth, max: sample.queue.max, state: stale ? "stale" : "current", observedAt: sample.observedAt });
      return;
    }
    // Only the host's own samples say whether its window was empty; the Gate's rows are not its families.
    if (!stale && !gateRow) inWindow += 1;
    if (sample.n === 0) {
      if (!stale && !gateRow) inWindowZero += 1;
      return;
    }
    probes.push({
      kind: "probe",
      key: `probe:${sample.probeKind}:${sample.source}:${sample.subject.backend ?? "-"}:${sample.subject.family ?? "-"}:${gateRow ? sample.subject.gate ?? "-" : "-"}`,
      source: sample.source,
      probeKind: sample.probeKind,
      backend: sample.subject.backend ?? null,
      family: sample.subject.family ?? null,
      gate: gateRow ? sample.subject.gate ?? null : null,
      state: stale ? "stale" : sample.n < 5 ? "few" : "current",
      n: sample.n,
      failed: sample.failed,
      p50Ms: sample.p50Ms,
      p95Ms: sample.p95Ms,
      observedAt: sample.observedAt,
      windowMs: sample.windowMs,
    });
  };
  for (const sample of mine) file(sample, false);
  if (gate !== null) for (const sample of gateSamples) if (sample.probeKind === "gate.hello" && sample.subject.gate === gate) file(sample, true);
  probes.sort((a, b) => text(a.source, b.source) || PROBE_ORDER.indexOf(a.probeKind) - PROBE_ORDER.indexOf(b.probeKind) || text(a.backend, b.backend) || text(a.family, b.family) || text(a.gate, b.gate));
  queues.sort((a, b) => text(a.queueKind, b.queueKind) || text(a.source, b.source));
  const rows: HealthRow[] = [...probes, ...queues];
  for (const source of ["adapter", "browser"] as const) {
    const has = mine.some((sample) => sample.probeKind !== null && sample.source === source);
    if (!has) rows.push({ kind: "none", key: `none:${source}`, source });
  }
  if (inWindow > 0 && inWindow === inWindowZero) rows.push({ kind: "emptyWindow", key: "emptyWindow" });
  rows.push({ kind: "quotaNone", key: "quotaNone" });
  return rows.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

export type HealthState = "checking" | "current" | "partial" | "noSource" | "stale";

/**
 * The one word for the whole section: a read in flight, a read that failed, nothing to read, marks
 * older than their window, or current. The word is about the host: the Gate's own rows (shared by
 * every host behind it) never make an away host look current.
 */
export function stateOf({ samples, rows, reading, readError }: { samples: readonly HealthSample[] | null; rows: readonly HealthRow[]; reading: boolean; readError: string | null }): HealthState {
  if (reading) return "checking";
  if (readError !== null) return "partial";
  if (samples === null || samples.length === 0) return "noSource";
  const own = rows.filter((row): row is ProbeRow | QueueRow => row.kind === "queue" || (row.kind === "probe" && row.gate === null));
  return own.length > 0 && own.every((row) => row.state === "stale") ? "stale" : "current";
}

export const WINDOW_LABEL = `${WINDOW_MS / 1000} s`;
