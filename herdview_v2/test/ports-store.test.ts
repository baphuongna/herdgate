/*
 * learn-orca-paseo-3 ticket 04 — the ports store: the keep-through-one rule (rows stay after one failed scan, clear
 * with the reason after two, reset on a good one), a shared in-flight scan, `scanIfStale`'s cadence, probe results
 * merged into the rows, the pane's lowest owned port, and an answer that is not a ports list refused at the door.
 */
import { drawnPorts, createPortsStore, nextState, ownedPort, IDLE_PORTS, type ScanOutcome } from "../src/ui/machines/ports-store.ts";
import type { Port, PortsResult } from "../src/lib/protocol/ports.ts";
import { test } from "node:test";
import assert from "node:assert/strict";

const ROW: Port = { port: 3000, bindHost: "127.0.0.1", connectHost: "127.0.0.1", protocol: "unknown", pid: 7, processName: "node", kind: "workspace", owner: { hostId: "local", paneKey: "w1:p1", title: "api", confidence: "pid" } };
const LIST: PortsResult = { platform: "linux", scannedAt: 1_000, ports: [ROW, { ...ROW, port: 4000, owner: undefined, kind: "external" }] };

test("nextState: one failed scan keeps the rows, two clear them with the reason, a good one resets", () => {
  const ok: ScanOutcome = { ok: true, result: LIST };
  const bad: ScanOutcome = { ok: false, error: "socket" };
  const good = nextState(IDLE_PORTS, ok);
  assert.equal(good.status, "ok");
  assert.equal(good.result?.ports.length, 2);
  assert.equal(good.scannedAt, 1_000);
  const one = nextState(good, bad);
  assert.equal(one.status, "failed");
  assert.equal(one.failures, 1);
  assert.equal(one.result?.ports.length, 2, "kept through one failure");
  assert.equal(one.error, "socket");
  const two = nextState(one, bad);
  assert.equal(two.failures, 2);
  assert.deepEqual(two.result?.ports, [], "cleared on the second");
  assert.equal(two.error, "socket");
  const back = nextState(two, ok);
  assert.equal(back.failures, 0);
  assert.equal(back.status, "ok");
  assert.equal(back.result?.ports.length, 2);
  assert.equal(nextState(IDLE_PORTS, bad).result, null, "nothing to keep on the very first failure");
  assert.equal(nextState(IDLE_PORTS, { ok: true, result: { ...LIST, ports: [], unavailableReason: "/proc/net/tcp is not readable on this machine" } }).error, "/proc/net/tcp is not readable on this machine");
});

test("the store scans through the host's session, shares one in-flight scan, and keeps a 30 s cadence for scanIfStale", async () => {
  const asked: string[] = [];
  let clock = 0;
  const rpc = async (h: { id: string }, method: string, params?: unknown) => { asked.push(`${h.id} ${method} ${JSON.stringify(params)}`); return LIST; };
  const store = createPortsStore({ rpc: rpc as never, now: () => clock });
  const h = { id: "local", kind: "local" } as never;
  assert.equal(store.get("local"), IDLE_PORTS);
  const [a, b] = await Promise.all([store.scan(h), store.scan(h)]);
  assert.equal(a, b, "one scan shared");
  assert.equal(asked.length, 1);
  assert.equal(asked[0], 'local ports.list {}');
  await store.scanIfStale(h);
  assert.equal(asked.length, 1, "a fresh answer is not asked again");
  clock = 29_000;
  await store.scanIfStale(h);
  assert.equal(asked.length, 1);
  clock = 30_001;
  await store.scanIfStale(h);
  assert.equal(asked.length, 2, "after 30 s it is");
  assert.equal(store.get("local").status, "ok");
  store.forget("local");
  assert.equal(store.get("local"), IDLE_PORTS);
});

test("a probe merges its title and protocol into the row; a failed probe keeps its words; the pane's lowest port is found", async () => {
  const rpc = async (_h: unknown, method: string, params?: { port?: number }) => {
    if (method === "ports.list") return LIST;
    if (params?.["port"] === 3000) return { ok: true, protocol: "http", title: "Vite", icon: null };
    return { ok: false, reason: "refused" };
  };
  const store = createPortsStore({ rpc: rpc as never });
  const h = { id: "local", kind: "local" } as never;
  await store.scan(h);
  assert.equal(drawnPorts(store.get("local"))[0]!.protocol, "unknown");
  assert.deepEqual(await store.probe(h, { host: "127.0.0.1", port: 3000, protocol: "http" }), { ok: true, protocol: "http", title: "Vite", icon: null });
  const rows = drawnPorts(store.get("local"));
  assert.equal(rows[0]!.protocol, "http");
  assert.equal(rows[0]!.title, "Vite");
  assert.deepEqual(await store.probe(h, { host: "127.0.0.1", port: 4000, protocol: "http" }), { ok: false, reason: "refused" });
  assert.equal(drawnPorts(store.get("local"))[1]!.protocol, "unknown");
  assert.deepEqual(store.get("local").probing, []);
  assert.equal(ownedPort(store.get("local"), "w1:p1")?.port, 3000);
  assert.equal(ownedPort(store.get("local"), "w1:p1")?.protocol, "http", "menu and page use the same probed scheme");
  assert.equal(ownedPort(store.get("local"), "w1:p2"), null);
  assert.equal(ownedPort(IDLE_PORTS, "w1:p1"), null);
});

test("a remote workbench does not ask for ports, even once", async () => {
  let requests = 0;
  const store = createPortsStore({ rpc: async () => { requests++; return LIST; } });
  const host = { id: "cloud:g:d", kind: "cloud" } as never;
  await store.scanIfStale(host);
  await store.scan(host);
  await store.probe(host, { host: "localhost", port: 3000, protocol: "http" });
  assert.equal(requests, 0);
  assert.equal(store.get("cloud:g:d"), IDLE_PORTS);
});

test("an answer that is not a ports list is refused at the door, in words", async () => {
  const store = createPortsStore({ rpc: (async () => ({ nope: true })) as never });
  const state = await store.scan({ id: "local", kind: "local" } as never);
  assert.equal(state.status, "failed");
  assert.match(state.error ?? "", /not a ports list/);
});
