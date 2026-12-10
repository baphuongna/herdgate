/*
 * The adapter's side of HealthSample (O8): where the duration of a probe it made is filed, and how
 * a device is answered `health.ask`. Pure like the ring it builds on — the core passes `now` — and
 * without the core, so nothing here can reach a backend. The browser never sends its samples here.
 *
 * A key is `${device}\0${backend}\0${probeKind}\0${family}` ("-" where the probe has no family):
 * the device leads, so one `forget` clears a device, and the probe kind sits in the key, so
 * `backend.status` can never be mistaken for an rpc family named "status".
 *
 * Contract: docs/specs/2026-12-05-herdview-ux-tavrix/O8-health-core.md §1, §3.
 */

import { Buffer } from "node:buffer";
import { HV, frame, type AdapterPayload, type Backend, type HealthSample, type ProbeKind } from "../src/lib/protocol/hv.ts";
import { encode } from "../src/lib/protocol/envelope.ts";
import { WINDOW_MS, SampleRing, familyOf, sampleOf } from "../src/lib/protocol/health.ts";
import { MAX_QUEUED_EVENTS } from "./pacer.ts";

/** A `health` frame, measured as it travels on every leg, stays under this; the gate closes a socket on LIMITS.frameBytes, this keeps room for the rest of a frame's life. */
export const HEALTH_FRAME_MAX_BYTES = 8192;
/** Samples a `health` answer carries at most (contract §3: ≤ 29). */
export const MAX_HEALTH_SAMPLES = 29;
/** The queue the adapter can speak for: its own transport outbox. `input.items` is device-wide, so it is not attributed to a host (§6.4). */
export const TRANSPORT_QUEUE_KIND = "transport.events";

const SEP = "\0";
export const devicePrefix = (device: string): string => `${device}${SEP}`;
const healthKey = (device: string, backend: Backend, probeKind: ProbeKind, family: string): string =>
  `${device}${SEP}${backend}${SEP}${probeKind}${SEP}${family}`;

export const rpcKey = (device: string, backend: Backend, method: string): string => healthKey(device, backend, "rpc", familyOf(method));
export const statusKey = (device: string, backend: Backend): string => healthKey(device, backend, "backend.status", "-");

/** File one measured probe. A junk duration (non-finite or negative) never lands: the ring decides. */
export function recordProbe(ring: SampleRing, key: string, t0: number, t1: number, at: number, failed: boolean): void {
  ring.record(key, t1 - t0, at, failed);
}

const isRpc = (sample: HealthSample): boolean => sample.probeKind === "rpc";
const rank = (sample: HealthSample): number => (sample.probeKind === "backend.status" ? 0 : 1);
const subjectOrder = (sample: HealthSample): string => `${sample.subject.backend ?? ""}\0${sample.subject.family ?? ""}`;

const frameBytes = (samples: HealthSample[], device: string): number => {
  const payload: AdapterPayload = { hv: HV, kind: "health", samples };
  // Rule 8, as #rpc measures: the reply as the frame it travels in on every leg.
  return Math.max(
    Buffer.byteLength(frame(payload)),
    Buffer.byteLength(encode({ t: "frame", device, payload })),
    Buffer.byteLength(encode({ t: "frame", payload, seq: Number.MAX_SAFE_INTEGER })),
  );
};

/** The queue reading: what the adapter's transport outbox holds for events, not a probe, so no probeKind. */
export function queueSample(now: number, depth: number): HealthSample {
  return {
    v: 1,
    source: "adapter",
    subject: {},
    probeKind: null,
    observedAt: new Date(now).toISOString(),
    windowMs: WINDOW_MS,
    n: 1,
    p50Ms: null,
    p95Ms: null,
    failed: 0,
    quota: null,
    queue: { kind: TRANSPORT_QUEUE_KIND, depth: Math.max(0, Math.trunc(depth)), max: MAX_QUEUED_EVENTS },
  };
}

/**
 * The samples of one device at `now`: its backend probes (status first, then rpc families by
 * sample count), then the queue reading; at most MAX_HEALTH_SAMPLES. Should the frame they make
 * still be over budget, the rpc family with the fewest samples goes first, then the next; the
 * status samples and the queue reading stay, and no field of a sample is ever trimmed.
 */
export function samplesFor(ring: SampleRing, device: string, options: { now: number; queueDepth: number; maxBytes?: number }): HealthSample[] {
  const prefix = devicePrefix(device);
  const probes: HealthSample[] = [];
  for (const key of ring.keys()) {
    if (!key.startsWith(prefix)) continue;
    const [, backend, probeKind, family] = key.split(SEP);
    const kind = probeKind as ProbeKind;
    const subject = kind === "rpc" ? { backend: backend as Backend, family } : { backend: backend as Backend };
    const sample = sampleOf({ source: "adapter", subject, probeKind: kind, ring, key, now: options.now });
    if (sample) probes.push(sample);
  }
  probes.sort((a, b) => rank(a) - rank(b) || b.n - a.n || (subjectOrder(a) < subjectOrder(b) ? -1 : subjectOrder(a) > subjectOrder(b) ? 1 : 0));
  const queue = queueSample(options.now, options.queueDepth);
  const kept = probes.slice(0, MAX_HEALTH_SAMPLES - 1);
  const limit = options.maxBytes ?? HEALTH_FRAME_MAX_BYTES;
  while (frameBytes([...kept, queue], device) > limit) {
    let least = -1;
    kept.forEach((sample, index) => {
      if (isRpc(sample) && (least < 0 || sample.n < kept[least].n)) least = index;
    });
    if (least < 0) break;
    kept.splice(least, 1);
  }
  return [...kept, queue];
}

export function healthPayload(samples: HealthSample[]): AdapterPayload {
  return { hv: HV, kind: "health", samples };
}
