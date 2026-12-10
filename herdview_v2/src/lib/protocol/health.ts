/*
 * HealthSample's arithmetic (O8): the rings both sides keep of their own probes, the window and
 * the percentiles, and the border check of what the other side claims. Pure — nothing here reads a
 * clock or starts a timer. Every observation arrives with its `at`, every sample is asked with its
 * `now`, so the same inputs give the same numbers in a test and in production. The shapes are in
 * hv.ts; the contract is docs/specs/2026-12-05-herdview-ux-tavrix/O8-health-core.md §1.
 *
 * Both sides use this module: the adapter files its backend probes under it (adapter/health.ts),
 * the browser its own round trips to the adapter and to a Gate (client/session.ts, client/gateRoster.ts).
 */

import type { HealthQueue, HealthQueueKind, HealthSample, HealthSubject, ProbeKind } from "./hv.ts";

/** The window a sample counts over; fixed by the contract (§6.3). */
export const WINDOW_MS = 60_000;
/** How long an observation stays in a ring after it was recorded; the window is shorter, so a late `now` still sees what it should. */
export const KEEP_MS = 120_000;
/** Observations kept per key; the newest ones. */
export const RING_CAP = 64;
/** Keys kept per namespace (the key's first segment): a device's keys never crowd out another's. */
export const MAX_KEYS = 32;
/** Below these counts the percentile is null, never a substitute. */
export const P50_MIN_N = 5;
export const P95_MIN_N = 20;
export const PROBE_KINDS: ReadonlySet<string> = new Set<ProbeKind>(["rpc", "backend.status", "gate.hello", "device.rpc"]);
/** The queues a sample can speak for — a closed set too: a kind this page does not know is dropped at the border, never drawn as a raw id. */
export const QUEUE_KINDS: ReadonlySet<string> = new Set<HealthQueueKind>(["transport.events", "input.items"]);
/** rpc results the adapter answers itself, without a backend: neither side files them as probes (they measure no backend, and would bias a percentile low). */
export const ADAPTER_SELF_REPLIES: ReadonlySet<string> = new Set(["busy", "act_required", "unknown_method", "backend_unavailable", "frame_too_large"]);
const FAMILY = /^[a-z_]{1,16}$/;

export interface Observation {
  ms: number;
  at: number;
  failed: boolean;
}

/** The family a method is filed under: the word before the first dot when it is a short `[a-z_]` word, else "other". The full method is never kept. */
export function familyOf(method: string): string {
  const dot = method.indexOf(".");
  const head = dot > 0 ? method.slice(0, dot) : "";
  return FAMILY.test(head) ? head : "other";
}

/** Nearest-rank percentile ⌈q·n⌉ on an array sorted ascending; the caller checks the count. */
export function nearestRank(sorted: readonly number[], q: number): number {
  return sorted[Math.max(1, Math.ceil(q * sorted.length)) - 1];
}

const namespaceOf = (key: string): string => {
  const sep = key.indexOf("\0");
  return sep < 0 ? key : key.slice(0, sep);
};

/**
 * Observations of probes, by key, with the latest `RING_CAP` of the last `KEEP_MS` per key and at
 * most `MAX_KEYS` keys per namespace (the first segment of the key; when full, the key that went
 * unwritten longest goes). Junk — a non-finite or negative duration, a non-finite `at` — is not recorded.
 */
export class SampleRing {
  readonly #obs = new Map<string, Observation[]>();
  readonly #lastAt = new Map<string, number>();

  record(key: string, ms: number, at: number, failed: boolean): void {
    if (!Number.isFinite(ms) || ms < 0 || !Number.isFinite(at)) return;
    let list = this.#obs.get(key);
    if (!list) {
      this.#evict(key);
      list = [];
      this.#obs.set(key, list);
    }
    const since = at - KEEP_MS;
    if (list.some((observation) => observation.at < since)) list = list.filter((observation) => observation.at >= since);
    list.push({ ms, at, failed });
    if (list.length > RING_CAP) list.splice(0, list.length - RING_CAP);
    this.#obs.set(key, list);
    this.#lastAt.set(key, at);
  }

  #evict(key: string): void {
    const namespace = namespaceOf(key);
    const mine = [...this.#obs.keys()].filter((other) => namespaceOf(other) === namespace);
    if (mine.length < MAX_KEYS) return;
    let oldest = mine[0];
    for (const other of mine) if ((this.#lastAt.get(other) ?? 0) < (this.#lastAt.get(oldest) ?? 0)) oldest = other;
    this.#obs.delete(oldest);
    this.#lastAt.delete(oldest);
  }

  /** Forget the key itself and every key under it (`device\0` forgets a device). */
  forget(prefix: string): void {
    for (const key of [...this.#obs.keys()]) {
      if (key === prefix || key.startsWith(prefix)) {
        this.#obs.delete(key);
        this.#lastAt.delete(key);
      }
    }
  }

  /** When the key was last written; null when it never was. */
  at(key: string): number | null {
    return this.#lastAt.get(key) ?? null;
  }

  /** Keys with at least one observation, sorted. */
  keys(): string[] {
    return [...this.#obs.keys()].sort();
  }

  /** Observations of the key still in the ring, whatever their age. */
  count(key: string): number {
    return this.#obs.get(key)?.length ?? 0;
  }

  /** Observations of the key recorded inside `[now − WINDOW_MS, now]`, oldest first. */
  within(key: string, now: number): Observation[] {
    const since = now - WINDOW_MS;
    return (this.#obs.get(key) ?? []).filter((observation) => observation.at >= since && observation.at <= now)
      .sort((a, b) => a.at - b.at || a.ms - b.ms);
  }
}

export interface SampleInput {
  source: HealthSample["source"];
  subject: HealthSubject;
  probeKind: ProbeKind;
  ring: SampleRing;
  key: string;
  /** The instant the sample is computed at; `observedAt` and the window come from it. */
  now: number;
}

/**
 * The sample of one key at `now`: everything the ring holds of it inside the window, counted
 * whether it failed or not, percentiles only once there are enough observations. null when the key
 * was never written (nothing to say). Deterministic: the same ring and `now` give the same sample.
 */
export function sampleOf({ source, subject, probeKind, ring, key, now }: SampleInput): HealthSample | null {
  if (!Number.isFinite(now) || ring.count(key) === 0) return null;
  // Two windows without a write: the ring kept it no longer (contract §4.2), so it makes no claim about this key — not even "0".
  const last = ring.at(key);
  if (last === null || now - last > KEEP_MS) return null;
  const within = ring.within(key, now);
  const sorted = within.map((observation) => observation.ms).sort((a, b) => a - b);
  const n = sorted.length;
  return {
    v: 1,
    source,
    subject,
    probeKind,
    observedAt: new Date(now).toISOString(),
    windowMs: WINDOW_MS,
    n,
    p50Ms: n >= P50_MIN_N ? Math.round(nearestRank(sorted, 0.5)) : null,
    p95Ms: n >= P95_MIN_N ? Math.round(nearestRank(sorted, 0.95)) : null,
    failed: within.filter((observation) => observation.failed).length,
    quota: null,
    queue: null,
  };
}

const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

function isQueue(value: unknown): value is HealthQueue {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.kind === "string" && QUEUE_KINDS.has(record.kind) && isInt(record.depth, 0, 1_000_000)
    && (record.max === null || isInt(record.max, 1, 1_000_000));
}

/**
 * The border (contract §1.1 rule 7): keep only the samples that are whole HealthSamples of this
 * `v`, copied field by field, and stamp the one thing the sender could not know — `subject.host`
 * of the host this Session answers for — unless the sample is about a Gate. A sample that is
 * already about a host or a Gate keeps its subject. Anything else is dropped, never repaired.
 */
export function readHealthSamples(raw: unknown, options: { host: string }): HealthSample[] {
  if (!Array.isArray(raw)) return [];
  const out: HealthSample[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const value = item as Record<string, unknown>;
    if (value.v !== 1 || (value.source !== "adapter" && value.source !== "browser")) continue;
    if (typeof value.observedAt !== "string" || !Number.isFinite(Date.parse(value.observedAt))) continue;
    if (!isInt(value.windowMs, 1_000, 300_000) || !isInt(value.n, 0, 10_000)) continue;
    const p50 = value.p50Ms, p95 = value.p95Ms;
    if (!(p50 === null || isInt(p50, 0, 86_400_000)) || !(p95 === null || isInt(p95, 0, 86_400_000))) continue;
    if (!isInt(value.failed, 0, value.n) || value.quota !== null) continue;
    if (value.queue !== null && !isQueue(value.queue)) continue;
    const queue = value.queue as HealthQueue | null;
    const kind = value.probeKind;
    if (kind === null ? queue === null : typeof kind !== "string" || !PROBE_KINDS.has(kind)) continue;
    // A queue reading is not a probe: it has no percentile, whatever n it claims.
    if (kind === null && (p50 !== null || p95 !== null)) continue;
    // A percentile below its count would be a substitute; the contract forbids them.
    if ((p50 !== null && value.n < P50_MIN_N) || (p95 !== null && value.n < P95_MIN_N)) continue;
    if (p50 !== null && p95 !== null && p95 < p50) continue;
    const subject = readSubject(value.subject, options.host);
    if (!subject) continue;
    out.push({
      v: 1,
      source: value.source,
      subject,
      probeKind: kind as ProbeKind | null,
      observedAt: value.observedAt,
      windowMs: value.windowMs,
      n: value.n,
      p50Ms: p50,
      p95Ms: p95,
      failed: value.failed,
      quota: null,
      queue,
    });
  }
  return out;
}

function readSubject(raw: unknown, host: string): HealthSubject | null {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if ((value.backend !== undefined && value.backend !== "hc" && value.backend !== "tui")) return null;
  if (value.family !== undefined && (typeof value.family !== "string" || !FAMILY.test(value.family))) return null;
  // The adapter cannot know a host's id and never speaks for a Gate: a sample claiming either is dropped, never believed.
  if (value.host !== undefined || value.gate !== undefined) return null;
  const subject: HealthSubject = { host };
  if (value.backend !== undefined) subject.backend = value.backend;
  if (value.family !== undefined) subject.family = value.family;
  return subject;
}
