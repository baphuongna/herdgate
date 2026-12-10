/*
 * HealthSample's pure core (O8 §1): the ring (64 a key, two minutes, 32 keys a namespace), the
 * nearest-rank percentiles and their thresholds, the window, the junk the ring refuses, the
 * adapter's `health` answer (order, cap, frame budget) and the browser's border check. No clock,
 * no timer: every `at` and `now` is a number in this file.
 */

import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { HEALTH_FRAME_MAX_BYTES, MAX_HEALTH_SAMPLES, healthPayload, queueSample, samplesFor } from "../adapter/health.ts";
import { frame, type HealthSample } from "../src/lib/protocol/hv.ts";
import { KEEP_MS, MAX_KEYS, P50_MIN_N, P95_MIN_N, RING_CAP, WINDOW_MS, SampleRing, familyOf, nearestRank, readHealthSamples, sampleOf } from "../src/lib/protocol/health.ts";

const T0 = Date.UTC(2026, 11, 6, 16, 50, 0);
const key = "d1\0hc\0rpc\0terminal";
const probe = { source: "adapter", subject: { backend: "hc", family: "terminal" } as const, probeKind: "rpc" } as const;

/** Record `count` observations of `ms` each, `stepMs` apart, ending at `endAt`. */
function feed(ring: SampleRing, k: string, mss: readonly number[], endAt: number, failed: (index: number) => boolean = () => false): void {
  const start = endAt - (mss.length - 1) * 10;
  mss.forEach((ms, index) => ring.record(k, ms, start + index * 10, failed(index)));
}

test("a ring keeps the newest RING_CAP observations of a key", () => {
  const ring = new SampleRing();
  for (let i = 0; i < 100; i += 1) ring.record(key, i, T0 + i, false);
  assert.equal(ring.count(key), RING_CAP);
  assert.equal(ring.at(key), T0 + 99);
  const kept = ring.within(key, T0 + 99).map((o) => o.ms);
  assert.deepEqual(kept, Array.from({ length: RING_CAP }, (_, i) => 100 - RING_CAP + i));
});

test("a ring forgets observations older than KEEP_MS as it records", () => {
  const ring = new SampleRing();
  ring.record(key, 7, T0, false);
  ring.record(key, 8, T0 + KEEP_MS, false);
  assert.equal(ring.count(key), 2);
  ring.record(key, 9, T0 + KEEP_MS + 1, false);
  assert.equal(ring.count(key), 2, "the one from 120 s and 1 ms ago is gone, the other two stay");
  assert.deepEqual(ring.within(key, T0 + KEEP_MS + 1).map((o) => o.ms), [8, 9]);
  assert.equal(ring.at(key), T0 + KEEP_MS + 1);
});

test("a ring keeps at most MAX_KEYS keys a namespace and drops the one unwritten longest; another namespace is not touched", () => {
  const ring = new SampleRing();
  const keys = Array.from({ length: MAX_KEYS }, (_, i) => `d1\0hc\0rpc\0f${i}`);
  keys.forEach((k, i) => ring.record(k, 1, T0 + i, false));
  ring.record("d2\0tui\0rpc\0other", 1, T0, false);
  ring.record(keys[0], 1, T0 + 100, false); // d1's first key becomes its newest
  ring.record("d1\0hc\0rpc\0 newcomer", 1, T0 + 200, false);
  assert.equal(ring.at("d1\0hc\0rpc\0f1"), null, "d1's oldest key goes");
  assert.notEqual(ring.at(keys[0]), null, "the key written last stays");
  assert.notEqual(ring.at("d2\0tui\0rpc\0other"), null, "d2 keeps its key");
  assert.equal(ring.keys().filter((k) => k.startsWith("d1\0")).length, MAX_KEYS);
});

test("forget drops the key itself and every key under the prefix, nothing else", () => {
  const ring = new SampleRing();
  for (const k of ["d1\0hc\0rpc\0a", "d1\0tui\0backend.status\0-", "d2\0hc\0rpc\0a"]) ring.record(k, 1, T0, false);
  ring.forget("d1\0");
  assert.deepEqual(ring.keys(), ["d2\0hc\0rpc\0a"]);
  ring.forget("d2\0hc\0rpc\0a");
  assert.deepEqual(ring.keys(), []);
  assert.equal(ring.count("d1\0hc\0rpc\0a"), 0);
});

test("junk is never recorded: a non-finite or negative duration, a non-finite at", () => {
  const ring = new SampleRing();
  for (const ms of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, -0.5]) ring.record(key, ms, T0, false);
  ring.record(key, 5, Number.NaN, false);
  assert.deepEqual(ring.keys(), []);
  ring.record(key, 0, T0, false);
  assert.equal(ring.count(key), 1, "zero is a duration");
});

test("nearest-rank is ⌈q·n⌉ on the sorted series", () => {
  const series = Array.from({ length: 20 }, (_, i) => i + 1);
  assert.equal(nearestRank(series, 0.5), 10);
  assert.equal(nearestRank(series, 0.95), 19);
  assert.equal(nearestRank([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(nearestRank([42], 0.95), 42);
  assert.equal(nearestRank([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21], 0.95), 20);
});

test("sampleOf: p50 once n ≥ 5, p95 once n ≥ 20, whole milliseconds, never a substitute", () => {
  const ring = new SampleRing();
  feed(ring, key, [1, 2, 3, 4], T0 + 100);
  const four = sampleOf({ ...probe, ring, key, now: T0 + 100 });
  assert.equal(four?.n, 4);
  assert.equal(four?.p50Ms, null);
  assert.equal(four?.p95Ms, null);
  feed(ring, key, [5.4, 6.5], T0 + 200);
  const six = sampleOf({ ...probe, ring, key, now: T0 + 200 });
  assert.equal(six?.n, 6);
  assert.equal(six?.p50Ms, 3, "⌈0.5·6⌉ = 3rd of [1..4, 5.4, 6.5]");
  assert.equal(six?.p95Ms, null);
  feed(ring, key, Array.from({ length: 20 }, (_, i) => i + 7), T0 + 500);
  const twentySix = sampleOf({ ...probe, ring, key, now: T0 + 500 });
  assert.equal(twentySix?.n, 26);
  assert.equal(twentySix?.p95Ms, Math.round(25), "⌈0.95·26⌉ = 25th of 26");
  assert.ok(Number.isInteger(twentySix?.p50Ms) && Number.isInteger(twentySix?.p95Ms));
});

test("sampleOf counts only the window [now − 60 000, now] and says so", () => {
  const ring = new SampleRing();
  feed(ring, key, [500, 500, 500], T0 - 10);
  feed(ring, key, [1, 2, 3, 4, 5], T0 + WINDOW_MS);
  const sample = sampleOf({ ...probe, ring, key, now: T0 + WINDOW_MS });
  assert.equal(sample?.n, 5, "the three from 60 s ago, at the window's edge, are out");
  assert.equal(sample?.p50Ms, 3);
  assert.equal(sample?.windowMs, WINDOW_MS);
  assert.equal(sample?.observedAt, new Date(T0 + WINDOW_MS).toISOString());
  assert.equal(sample?.failed, 0);
  assert.equal(sample?.quota, null);
  assert.equal(sample?.queue, null);
  const idle = sampleOf({ ...probe, ring, key, now: T0 + WINDOW_MS + 60_010 });
  assert.equal(idle?.n, 0, "a key that was written but has nothing in the window is still a sample");
  assert.equal(idle?.p50Ms, null);
  // Two windows without a write (contract §4.2 "kept no longer"): the ring makes no claim at all, not even 0.
  assert.equal(sampleOf({ ...probe, ring, key, now: T0 + WINDOW_MS + KEEP_MS + 1 }), null, "a key unwritten for two windows is not reported");
  assert.equal(sampleOf({ ...probe, ring, key: "never\0written", now: T0 }), null, "a key never written has no sample");
});

test("failures count in n and in failed, never beyond n", () => {
  const ring = new SampleRing();
  feed(ring, key, [10, 10, 10, 10, 10, 10, 10], T0, (index) => index % 2 === 0);
  const sample = sampleOf({ ...probe, ring, key, now: T0 });
  assert.equal(sample?.n, 7);
  assert.equal(sample?.failed, 4);
  const onlyFailed = new SampleRing();
  feed(onlyFailed, key, [10, 10, 10], T0, () => true);
  const three = sampleOf({ ...probe, ring: onlyFailed, key, now: T0 });
  assert.equal(three?.failed, 3);
  assert.equal(three?.n, 3);
});

test("the same ring and the same now give the same sample, whatever the order they were written in", () => {
  const forward = new SampleRing();
  const backward = new SampleRing();
  const mss = Array.from({ length: 30 }, (_, i) => (i * 7) % 13 + 0.5);
  feed(forward, key, mss, T0, (i) => i % 5 === 0);
  feed(backward, key, [...mss].reverse(), T0, (i) => (29 - i) % 5 === 0);
  const a = sampleOf({ ...probe, ring: forward, key, now: T0 });
  const b = sampleOf({ ...probe, ring: backward, key, now: T0 });
  assert.deepEqual(a, b);
  assert.equal(a?.p50Ms, b?.p50Ms);
});

test("familyOf keeps the word before the first dot when it is a short [a-z_] word, else other; the method never survives", () => {
  assert.equal(familyOf("terminal.list"), "terminal");
  assert.equal(familyOf("session.snapshot"), "session");
  assert.equal(familyOf("a.b.c"), "a");
  assert.equal(familyOf("pane.send_keys"), "pane");
  assert.equal(familyOf("noDot"), "other");
  assert.equal(familyOf(""), "other");
  assert.equal(familyOf(".leading"), "other");
  assert.equal(familyOf("Upper.a"), "other");
  assert.equal(familyOf("has-dash.a"), "other");
  assert.equal(familyOf("123.a"), "other");
  assert.equal(familyOf(`${"a".repeat(16)}.x`), "a".repeat(16));
  assert.equal(familyOf(`${"a".repeat(17)}.x`), "other");
  assert.equal(familyOf("terminal.list?secret=1"), "terminal", "only the family word survives, never the rest");
});

// ---- the adapter's answer ----

function filled(device: string, families: number, n: number): SampleRing {
  const ring = new SampleRing();
  ring.record(`${device}\0hc\0backend.status\0-`, 3, T0, false);
  ring.record(`${device}\0tui\0backend.status\0-`, 4, T0, false);
  for (let i = 0; i < families; i += 1) feed(ring, `${device}\0hc\0rpc\0f${String(i).padStart(2, "0")}`, Array.from({ length: n + i }, (_, j) => j + 1), T0);
  return ring;
}

test("samplesFor answers one device only: status first, then rpc families by sample count, the queue reading last; no host on the wire", () => {
  const ring = filled("d1", 3, 5);
  feed(ring, "d2\0hc\0rpc\0terminal", [1, 1, 1], T0);
  const samples = samplesFor(ring, "d1", { now: T0, queueDepth: 7 });
  assert.deepEqual(samples.map((s) => [s.source, s.probeKind, s.subject.backend, s.subject.family ?? null, s.n]), [
    ["adapter", "backend.status", "hc", null, 1],
    ["adapter", "backend.status", "tui", null, 1],
    ["adapter", "rpc", "hc", "f02", 7],
    ["adapter", "rpc", "hc", "f01", 6],
    ["adapter", "rpc", "hc", "f00", 5],
    ["adapter", null, undefined, null, 1],
  ]);
  assert.deepEqual(samples.at(-1)?.subject, {});
  assert.deepEqual(samples.at(-1)?.queue, { kind: "transport.events", depth: 7, max: 4000 });
  assert.ok(samples.every((s) => !("host" in s.subject)), "the adapter does not know the browser's host id");
  assert.ok(samples.every((s) => s.windowMs === WINDOW_MS && s.observedAt === new Date(T0).toISOString() && s.quota === null));
  assert.equal(samples.at(-1)?.queue?.kind, "transport.events");
  assert.deepEqual(samplesFor(ring, "nobody", { now: T0, queueDepth: 0 }).map((s) => s.probeKind), [null]);
});

test("samplesFor keeps at most MAX_HEALTH_SAMPLES, dropping the rpc family with the fewest samples first; status and queue stay", () => {
  const samples = samplesFor(filled("d1", 30, 5), "d1", { now: T0, queueDepth: 0 });
  assert.equal(samples.length, MAX_HEALTH_SAMPLES);
  assert.deepEqual(samples.slice(0, 2).map((s) => s.probeKind), ["backend.status", "backend.status"]);
  assert.deepEqual(samples.slice(2, -1).map((s) => s.n), Array.from({ length: MAX_HEALTH_SAMPLES - 3 }, (_, i) => 34 - i), "the 26 most-sampled families, in order");
  assert.equal(samples.at(-1)?.queue?.kind, "transport.events");
});

test("samplesFor keeps the frame under budget by dropping the least-sampled rpc family, never a field of what stays", () => {
  const ring = filled("d1", 3, 20);
  const full = samplesFor(ring, "d1", { now: T0, queueDepth: 0 });
  const bytes = Buffer.byteLength(frame(healthPayload(full)));
  assert.ok(bytes <= HEALTH_FRAME_MAX_BYTES, `${bytes} bytes`);
  const tight = samplesFor(ring, "d1", { now: T0, queueDepth: 0, maxBytes: bytes - 1 });
  assert.equal(tight.length, full.length - 1, "one family goes");
  assert.deepEqual(tight.slice(0, 2).map((s) => s.probeKind), ["backend.status", "backend.status"]);
  assert.deepEqual(tight.slice(2, -1).map((s) => s.n), [22, 21], "the family with 20 went first");
  assert.equal(tight.at(-1)?.queue?.kind, "transport.events");
  assert.ok(tight.filter((s) => s.probeKind === "rpc").every((s) => s.p50Ms !== null && s.p95Ms !== null), "n and percentiles are never trimmed");
  assert.ok(Buffer.byteLength(frame(healthPayload(tight))) <= bytes - 1);
  const onlyFixed = samplesFor(ring, "d1", { now: T0, queueDepth: 0, maxBytes: 1 });
  assert.deepEqual(onlyFixed.map((s) => s.probeKind), ["backend.status", "backend.status", null], "nothing else is droppable");
});

test("queueSample is a reading, not a probe: no probeKind, one observation, a clamped depth", () => {
  const sample = queueSample(T0, 3.9);
  assert.equal(sample.probeKind, null);
  assert.equal(sample.n, 1);
  assert.equal(sample.queue?.depth, 3);
  assert.equal(sample.queue?.max, 4000);
  assert.equal(queueSample(T0, -5).queue?.depth, 0);
});

// ---- the browser's border ----

const wireSample = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  v: 1, source: "adapter", subject: { backend: "hc", family: "terminal" }, probeKind: "rpc", observedAt: new Date(T0).toISOString(),
  windowMs: WINDOW_MS, n: 6, p50Ms: 3, p95Ms: null, failed: 1, quota: null, queue: null, ...over,
});

test("readHealthSamples stamps the answering host on what the adapter sent and copies only known fields", () => {
  const raw = [wireSample({ extra: "dropped" }), wireSample({ probeKind: null, n: 1, p50Ms: null, failed: 0, subject: {}, queue: { kind: "transport.events", depth: 4, max: 4000 } })];
  const samples = readHealthSamples(raw, { host: "h1" });
  assert.equal(samples.length, 2);
  assert.deepEqual(samples[0]?.subject, { host: "h1", backend: "hc", family: "terminal" });
  assert.deepEqual(samples[1]?.subject, { host: "h1" });
  assert.ok(!("extra" in samples[0]!));
  assert.equal(samples[1]?.probeKind, null);
  assert.deepEqual(samples[1]?.queue, { kind: "transport.events", depth: 4, max: 4000 });
});

test("readHealthSamples never believes a host or a Gate the wire claims: the stamp is the border's alone", () => {
  // The adapter cannot know a host's id and never speaks for a Gate (contract §6, Cha chốt 5): a sample claiming either is dropped.
  const gate = wireSample({ subject: { gate: "wss://gate" }, probeKind: "gate.hello" });
  const own = wireSample({ subject: { host: "elsewhere" }, probeKind: "device.rpc" });
  const same = wireSample({ subject: { host: "h1", backend: "hc" } });
  const both = wireSample({ subject: { host: "a", gate: "b" }, probeKind: "gate.hello" });
  const samples = readHealthSamples([gate, own, same, both, wireSample()], { host: "h1" });
  assert.deepEqual(samples.map((s) => s.subject), [{ host: "h1", backend: "hc", family: "terminal" }]);
});

test("readHealthSamples drops what is not a whole HealthSample, one rule at a time", () => {
  const bad: Record<string, unknown>[] = [
    wireSample({ v: 2 }),
    wireSample({ source: "device" }),
    wireSample({ probeKind: "input.echo" }),
    wireSample({ probeKind: null }),
    wireSample({ probeKind: undefined }),
    wireSample({ observedAt: "yesterday" }),
    wireSample({ observedAt: 1765032600000 }),
    wireSample({ windowMs: 999 }),
    wireSample({ windowMs: 300_001 }),
    wireSample({ windowMs: 60_000.5 }),
    wireSample({ n: -1 }),
    wireSample({ n: 10_001 }),
    wireSample({ n: 2.5 }),
    wireSample({ p50Ms: -1 }),
    wireSample({ p50Ms: 3.5 }),
    wireSample({ p50Ms: "3" }),
    wireSample({ p50Ms: 3, n: 4 }),
    wireSample({ p95Ms: 9, n: 19 }),
    wireSample({ p50Ms: 9, p95Ms: 3, n: 30 }),
    wireSample({ failed: 7 }),
    wireSample({ failed: -1 }),
    wireSample({ quota: { resetAt: 1 } }),
    wireSample({ queue: { kind: "transport.events", depth: -1, max: 4000 } }),
    wireSample({ queue: { kind: "", depth: 1, max: 4000 } }),
    wireSample({ queue: { kind: "x", depth: 1 }, probeKind: null, n: 1, p50Ms: null, failed: 0 }),
    // A queue reading is no probe: no percentile, and only a queue kind this page knows.
    wireSample({ probeKind: null, n: 5, p50Ms: 3, failed: 0, subject: {}, queue: { kind: "transport.events", depth: 1, max: 4000 } }),
    wireSample({ probeKind: null, n: 1, p50Ms: null, failed: 0, subject: {}, queue: { kind: "later.kind", depth: 1, max: null } }),
    wireSample({ subject: null }),
    wireSample({ subject: { backend: "ssh" } }),
    wireSample({ subject: { family: "Terminal.List" } }),
    wireSample({ subject: { family: "a".repeat(17) } }),
    wireSample({ subject: { host: "" } }),
  ];
  const samples = readHealthSamples([...bad, wireSample(), "junk", null, 7], { host: "h1" });
  assert.equal(samples.length, 1, `${bad.length} invalid samples and 3 non-objects dropped`);
  assert.equal(samples[0]?.subject.host, "h1");
  // A known queue kind with no known cap: `max: null` is "the source knows none", never dropped and never "unlimited".
  const [uncapped] = readHealthSamples([wireSample({ probeKind: null, n: 1, p50Ms: null, failed: 0, subject: {}, queue: { kind: "input.items", depth: 3, max: null } })], { host: "h1" });
  assert.deepEqual(uncapped?.queue, { kind: "input.items", depth: 3, max: null });
  assert.deepEqual(readHealthSamples("not a list", { host: "h1" }), []);
  assert.deepEqual(readHealthSamples([wireSample({ n: P50_MIN_N })], { host: "h1" }).length, 1, "n = 5 keeps its p50");
  assert.deepEqual(readHealthSamples([wireSample({ n: P95_MIN_N, p95Ms: 9 })], { host: "h1" }).length, 1, "n = 20 keeps its p95");
});

test("a sample read at the border is a HealthSample the ring would have produced", () => {
  const ring = new SampleRing();
  feed(ring, "d1\0hc\0rpc\0terminal", Array.from({ length: 7 }, (_, i) => i + 1), T0);
  const [produced] = samplesFor(ring, "d1", { now: T0, queueDepth: 0 }).filter((s: HealthSample) => s.probeKind === "rpc");
  const [read] = readHealthSamples([JSON.parse(JSON.stringify(produced))], { host: "h1" });
  assert.deepEqual({ ...read, subject: { backend: "hc", family: "terminal" } }, produced);
});
