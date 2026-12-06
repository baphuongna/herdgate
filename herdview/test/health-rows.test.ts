/*
 * FleetHealth's model (O8-2): layersOf (one mark a layer, none read off another) and rowsOf/stateOf
 * (only the target host's samples; a missing percentile stays missing; stale keeps its own time;
 * nothing counted is not a row; a queue is a line of its own; quota null is one line). Pure: every
 * `now` is a number in this file.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { HealthSample } from "../src/lib/protocol/hv.ts";
import { KEEP_MS, WINDOW_MS } from "../src/lib/protocol/health.ts";
import { layersOf, rowsOf, stateOf, type HealthRow, type LayerObservation } from "../src/components/machines/health-model.ts";

const T0 = Date.UTC(2026, 11, 6, 17, 30, 0);
const NOW = T0 + 10_000;
const iso = (ms: number) => new Date(ms).toISOString();

function sample(over: Partial<HealthSample> & { subject?: HealthSample["subject"] } = {}): HealthSample {
  const { subject, ...rest } = over;
  return {
    v: 1, source: "adapter", subject: { host: "A", backend: "hc", family: "session" }, probeKind: "rpc", observedAt: iso(NOW),
    windowMs: WINDOW_MS, n: 24, p50Ms: 12, p95Ms: 30, failed: 0, quota: null, queue: null, ...rest, ...(subject ? { subject } : {}),
  };
}
const noLayers: readonly LayerObservation[] = [{ source: "adapter", id: "adapter", state: "current", at: null }];
const rows = (samples: readonly HealthSample[] | null, extra: Partial<Parameters<typeof rowsOf>[0]> = {}) =>
  rowsOf({ target: "A", samples, layers: noLayers, gateSamples: [], now: NOW, ...extra });
const probes = (out: readonly HealthRow[]) => out.filter((row) => row.kind === "probe");

test("only the target host's samples get in; another host's never, whatever it measured", () => {
  const out = probes(rows([
    sample({ n: 24, p50Ms: 12, p95Ms: 30 }),
    sample({ subject: { host: "B", backend: "hc", family: "session" }, n: 99, p50Ms: 1, p95Ms: 2 }),
    sample({ subject: { host: "B", backend: "tui", family: "pane" }, n: 40 }),
  ]));
  assert.equal(out.length, 1, "B's two samples are not rows of A");
  assert.deepEqual(out[0]?.kind === "probe" && [out[0].backend, out[0].family, out[0].n, out[0].p95Ms], ["hc", "session", 24, 30]);
});

test("a missing percentile stays missing: p95 null with p50 present, both null under five — never a substitute", () => {
  const [p50Only, few] = probes(rows([
    sample({ subject: { host: "A", backend: "hc", family: "terminal" }, n: 9, p50Ms: 7, p95Ms: null }),
    sample({ subject: { host: "A", backend: "tui", family: "pane" }, n: 3, p50Ms: null, p95Ms: null, failed: 1 }),
  ]));
  assert.deepEqual([p50Only?.kind === "probe" && [p50Only.state, p50Only.p50Ms, p50Only.p95Ms]], [["current", 7, null]]);
  assert.deepEqual([few?.kind === "probe" && [few.state, few.n, few.failed, few.p50Ms, few.p95Ms]], [["few", 3, 1, null, null]]);
});

test("a sample older than its window is stale and keeps its own observedAt; it is not moved into the current window", () => {
  const old = iso(NOW - WINDOW_MS - 1);
  const [stale] = probes(rows([sample({ observedAt: old, n: 6, p50Ms: 40 })]));
  assert.equal(stale?.kind === "probe" && stale.state, "stale");
  assert.equal(stale?.kind === "probe" && stale.observedAt, old);
  assert.equal(stale?.kind === "probe" && stale.n, 6, "the count it had, not 0");
  const [edge] = probes(rows([sample({ observedAt: iso(NOW - WINDOW_MS), n: 6, p50Ms: 40 })]));
  assert.equal(edge?.kind === "probe" && edge.state, "current", "the window's edge is inside");
});

test("a source without any sample is one `none` line for that source — not a 0, not a latency", () => {
  const out = rows([sample({ source: "browser", probeKind: "device.rpc", n: 5, p50Ms: 9, p95Ms: null })]);
  const none = out.filter((row) => row.kind === "none");
  assert.deepEqual(none.map((row) => row.kind === "none" && row.source), ["adapter"]);
  assert.deepEqual(rows(null), []);
  assert.deepEqual(rows([]).map((row) => row.kind), ["none", "none", "quotaNone"]);
});

test("queue readings are lines of their own: the kind, the depth, the ceiling — null ceiling stays null", () => {
  const out = rows([
    sample({ probeKind: null, n: 1, p50Ms: null, p95Ms: null, subject: { host: "A" }, queue: { kind: "transport.events", depth: 4, max: 4000 } }),
    sample({ source: "browser", probeKind: null, n: 1, p50Ms: null, p95Ms: null, subject: { host: "A" }, observedAt: iso(NOW - WINDOW_MS - 5), queue: { kind: "input.items", depth: 0, max: null } }),
  ]);
  const queues = out.filter((row) => row.kind === "queue");
  assert.deepEqual(queues.map((row) => row.kind === "queue" && [row.queueKind, row.depth, row.max, row.state, row.source]), [
    ["input.items", 0, null, "stale", "browser"],
    ["transport.events", 4, 4000, "current", "adapter"],
  ], "sorted by kind; a depth of 0 is a measured 0, a null ceiling is not 'unlimited'");
  assert.equal(probes(out).length, 0, "a queue reading is not a probe");
});

test("quota null is exactly one line saying there is no source", () => {
  const out = rows([sample(), sample({ subject: { host: "A", backend: "tui" }, probeKind: "backend.status", n: 1, p50Ms: null, p95Ms: null })]);
  assert.deepEqual(out.filter((row) => row.kind === "quotaNone").length, 1);
  assert.equal(out.at(-1)?.kind, "quotaNone", "the quota line closes the table");
});

test("a probe that counted 0 is not a row; when every family in the window counted 0 there is exactly one line saying so", () => {
  const all = rows([
    sample({ n: 0, p50Ms: null, p95Ms: null }),
    sample({ subject: { host: "A", backend: "tui", family: "pane" }, n: 0, p50Ms: null, p95Ms: null }),
    sample({ probeKind: null, n: 1, p50Ms: null, p95Ms: null, subject: { host: "A" }, queue: { kind: "transport.events", depth: 0, max: 4000 } }),
  ]);
  assert.equal(probes(all).length, 0);
  assert.deepEqual(all.filter((row) => row.kind === "emptyWindow").map((row) => row.kind), ["emptyWindow"]);
  const some = rows([sample({ n: 0, p50Ms: null, p95Ms: null }), sample({ subject: { host: "A", backend: "tui", family: "pane" }, n: 5, p50Ms: 3, p95Ms: null })]);
  assert.equal(some.some((row) => row.kind === "emptyWindow"), false, "one family counted: no 'nothing in the window' claim");
  const onlyOldZeros = rows([sample({ observedAt: iso(NOW - WINDOW_MS - 1), n: 0, p50Ms: null, p95Ms: null })]);
  assert.equal(onlyOldZeros.some((row) => row.kind === "emptyWindow"), false, "an old 0 says nothing about this window");
  assert.equal(onlyOldZeros.filter((row) => row.kind === "none").length, 1, "…and the source still has no row for now");
  // The Gate's hello (counted, shared by every host behind it) is not one of the host's families.
  const withGate = rows([sample({ n: 0, p50Ms: null, p95Ms: null })], {
    layers: [{ source: "gate", id: "wss://gate-a", state: "current", at: null }, ...noLayers],
    gateSamples: [sample({ source: "browser", probeKind: "gate.hello", subject: { gate: "wss://gate-a" }, n: 3, p50Ms: 20, p95Ms: null })],
  });
  assert.equal(probes(withGate).length, 1, "the Gate's own row is drawn");
  assert.equal(withGate.filter((row) => row.kind === "emptyWindow").length, 1, "and does not hide that the host's window was empty");
});

test("stateOf: a read in flight reads checking, a failed read partial, no samples noSource, only old marks stale, else current", () => {
  const live = rows([sample()]);
  const stale = rows([sample({ observedAt: iso(NOW - WINDOW_MS - 1) })]);
  const base = { rows: live, samples: [sample()] };
  assert.equal(stateOf({ ...base, reading: true, readError: "x" }), "checking", "a read in flight wins");
  assert.equal(stateOf({ ...base, reading: false, readError: "Disconnected" }), "partial");
  assert.equal(stateOf({ ...base, reading: false, readError: null }), "current");
  assert.equal(stateOf({ rows: [], samples: null, reading: false, readError: null }), "noSource");
  assert.equal(stateOf({ rows: stale, samples: [sample()], reading: false, readError: null }), "stale");
  const mixed = rows([sample(), sample({ subject: { host: "A", backend: "tui" }, observedAt: iso(NOW - WINDOW_MS - 1) })]);
  assert.equal(stateOf({ rows: mixed, samples: [sample()], reading: false, readError: null }), "current", "one current mark is enough to not be 'stale'");
  assert.equal(stateOf({ rows: rows([]), samples: [], reading: false, readError: null }), "noSource", "no sample at all is no source, not 'stale'");
  const gateLayers: readonly LayerObservation[] = [{ source: "gate", id: "wss://gate-a", state: "current", at: null }, ...noLayers];
  const gateFresh = rowsOf({ target: "A", samples: [sample({ observedAt: iso(NOW - WINDOW_MS - 1) })], layers: gateLayers, gateSamples: [sample({ source: "browser", probeKind: "gate.hello", subject: { gate: "wss://gate-a" }, n: 2, p50Ms: null, p95Ms: null })], now: NOW });
  assert.equal(gateFresh.filter((row) => row.kind === "probe").length, 2);
  assert.equal(stateOf({ rows: gateFresh, samples: [sample()], reading: false, readError: null }), "stale", "the Gate's fresh hello is not the host's: an away host reads stale");
});

test("the same input in another order gives the same rows", () => {
  const inputs = [
    sample({ source: "browser", probeKind: "device.rpc", n: 5, p50Ms: 9, p95Ms: null }),
    sample(),
    sample({ subject: { host: "A", backend: "tui", family: "pane" }, n: 3, p50Ms: null, p95Ms: null, failed: 1 }),
    sample({ probeKind: null, n: 1, p50Ms: null, p95Ms: null, subject: { host: "A" }, queue: { kind: "transport.events", depth: 2, max: 4000 } }),
    sample({ subject: { host: "A", backend: "hc" }, probeKind: "backend.status", n: 1, p50Ms: null, p95Ms: null }),
  ];
  assert.deepEqual(rows(inputs), rows([...inputs].reverse()));
  assert.deepEqual(rows(inputs).map((row) => row.kind), ["probe", "probe", "probe", "probe", "queue", "quotaNone"]);
  assert.deepEqual(probes(rows(inputs)).map((row) => row.kind === "probe" && `${row.source}:${row.probeKind}:${row.backend}:${row.family}`), [
    "adapter:rpc:hc:session", "adapter:rpc:tui:pane", "adapter:backend.status:hc:null", "browser:device.rpc:hc:session",
  ], "adapter before browser, then probe, backend, family — a stable order");
});

test("a paired host's Gate samples are rows of that host by the Gate its identity names; another Gate's are not", () => {
  const layers: readonly LayerObservation[] = [{ source: "gate", id: "wss://gate-a", state: "current", at: null }, ...noLayers];
  const gateSamples: HealthSample[] = [
    sample({ source: "browser", probeKind: "gate.hello", subject: { gate: "wss://gate-a" }, n: 2, p50Ms: null, p95Ms: null }),
    sample({ source: "browser", probeKind: "gate.hello", subject: { gate: "wss://gate-b" }, n: 50 }),
  ];
  const out = probes(rowsOf({ target: "A", samples: [], layers, gateSamples, now: NOW }));
  assert.deepEqual(out.map((row) => row.kind === "probe" && [row.probeKind, row.gate, row.n]), [["gate.hello", "wss://gate-a", 2]]);
  const local = probes(rowsOf({ target: "local", samples: [], layers: noLayers, gateSamples, now: NOW }));
  assert.deepEqual(local, [], "a local host has no Gate layer and no Gate rows");
});

// ---- layersOf ----

const facts = (over: Partial<Parameters<typeof layersOf>[0]> = {}) => layersOf({
  status: "online", detail: null, hello: { backends: [{ backend: "hc", online: true }, { backend: "tui", online: false, detail: "socket gone" }] },
  inventory: { hc: "current", tui: "unavailable" }, snapshotAt: NOW - 500, gate: "wss://gate-a", gateProbes: [], gateSamples: [], lastRpcAt: null, now: NOW, ...over,
});

test("layersOf: Gate → adapter → every backend the hello names, each with its own mark and state", () => {
  const out = facts({ gateProbes: [{ gate: "wss://gate-a", ok: true, at: NOW - 1000 }], lastRpcAt: iso(NOW - 300) });
  assert.deepEqual(out, [
    { source: "gate", id: "wss://gate-a", state: "current", at: iso(NOW - 1000) },
    { source: "adapter", id: "adapter", state: "current", at: iso(NOW - 300) },
    { source: "backend", id: "hc", state: "current", at: iso(NOW - 500) },
    { source: "backend", id: "tui", state: "error", at: null, detail: "socket gone" },
  ], "an offline backend has no confirmed-inventory mark");
});

test("layersOf: one layer is never read off another — a failed Gate probe leaves the adapter and backends as they are", () => {
  const out = facts({ gateProbes: [{ gate: "wss://gate-a", ok: false, at: NOW - 2000, error: "The Gate did not answer in time." }] });
  assert.deepEqual(out[0], { source: "gate", id: "wss://gate-a", state: "error", at: iso(NOW - 2000), detail: "The Gate did not answer in time." });
  assert.deepEqual(out.slice(1).map((layer) => layer.state), ["current", "current", "error"]);
  // And the other way: an offline adapter does not make the Gate's roster mark or a backend's hello say "error".
  const away = facts({ status: "offline", detail: "The host went offline. Waiting to reconnect…", inventory: { hc: "stale", tui: "unavailable" }, hello: { backends: [{ backend: "hc", online: true }] } });
  assert.deepEqual(away.map((layer) => [layer.source, layer.state]), [["gate", "unknown"], ["adapter", "error"], ["backend", "current"]]);
  assert.equal(away[1]?.detail, "The host went offline. Waiting to reconnect…");
});

test("layersOf: a Gate known only by this browser's hello samples, or not at all; a local host has no Gate layer", () => {
  const bySample = facts({ gateSamples: [sample({ source: "browser", probeKind: "gate.hello", subject: { gate: "wss://gate-a" }, n: 1, p50Ms: null, p95Ms: null, observedAt: iso(NOW - 5) }), sample({ source: "browser", probeKind: "gate.hello", subject: { gate: "wss://gate-a" }, n: 3, p50Ms: null, p95Ms: null, failed: 3, observedAt: iso(NOW - 60_000) })] });
  assert.deepEqual(bySample[0], { source: "gate", id: "wss://gate-a", state: "current", at: iso(NOW - 5) }, "the newest sample speaks");
  const failed = facts({ gateSamples: [sample({ source: "browser", probeKind: "gate.hello", subject: { gate: "wss://gate-a" }, n: 1, p50Ms: null, p95Ms: null, failed: 1 })] });
  assert.equal(failed[0]?.state, "error", "a hello that failed every time is an error");
  assert.deepEqual(facts()[0], { source: "gate", id: "wss://gate-a", state: "unknown", at: null });
  assert.deepEqual(facts({ gate: null }).map((layer) => layer.source), ["adapter", "backend", "backend"]);
});

test("layersOf: adapter states follow the drawn status; without a hello there is one unknown backend layer", () => {
  assert.equal(facts({ status: "connecting", detail: "Authenticating device with the Gate…" })[1]?.state, "unknown");
  assert.equal(facts({ status: "reconnecting" })[1]?.state, "unknown");
  assert.equal(facts({ status: "idle" })[1]?.state, "error");
  assert.equal(facts({ detail: "x" })[1]?.detail, "x");
  assert.deepEqual(facts({ hello: null }).at(-1), { source: "backend", id: "backend", state: "unknown", at: null });
  assert.equal(facts({ inventory: { hc: "revalidating", tui: "x" } })[2]?.at, iso(NOW - 500), "a confirmed snapshot being checked again is still a confirmed mark");
  assert.equal(facts({ inventory: { hc: "pending", tui: "x" } })[2]?.at, null, "only a confirmed inventory is a mark");
  assert.equal(facts({ inventory: { hc: "pending", tui: "x" } })[2]?.state, "current", "the state is the hello's word; the mark is the page's");
  assert.ok(KEEP_MS > WINDOW_MS, "the ring keeps a mark longer than the window, so 'stale' can be told from 'gone'");
});
