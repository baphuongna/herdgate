import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { get, type OutgoingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { HerdviewCore, type DeviceChannel } from "../adapter/core.ts";
import { createBridge } from "../server/bridge.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";
import { decode, encode, MAX_FRAME_BYTES, RATE_BURST } from "../src/lib/protocol/envelope.ts";
import { LIMITS } from "../src/lib/protocol/hv.ts";
import { FakeBackend, stubHandler, until } from "./helpers.ts";

async function fixture(t: TestContext, overrides: Partial<Parameters<typeof createBridge>[0]> = {}) {
  const root = mkdtempSync(join(tmpdir(), "hv-bridge-"));
  const bridge = createBridge({ core: new HerdviewCore({ backends: [] }), handler: stubHandler, scope: "act", token: null, loopback: true, ...overrides });
  const clients: WebSocket[] = [];
  t.after(async () => {
    try {
      for (const ws of clients) ws.terminate();
      const closed = once(bridge.server, "close");
      bridge.close();
      await closed;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const { port } = bridge.server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;
  const connect = (headers?: OutgoingHttpHeaders, path = "/ws"): WebSocket => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    ws.on("error", () => {}); // assertions wait on open/message/close, or an upgrade response
    clients.push(ws);
    return ws;
  };
  return { origin, connect, bridge };
}

function message(ws: WebSocket, fields: Record<string, unknown>) {
  const reply = once(ws, "message");
  ws.send(encode(fields));
  return reply.then(([raw]) => decode(String(raw)));
}

function rejected(ws: WebSocket): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    ws.once("open", () => reject(new Error("expected an HTTP rejection")));
    ws.once("error", reject);
    ws.once("unexpected-response", (_request, response) => {
      response.resume();
      resolve(response.statusCode);
    });
  });
}

const hello = { v: 1, t: "hello", hv: 1, kind: "hello", scope: "act", backends: [], limits: LIMITS, attachStreamIds: true, attachReady: true };

test("direct same-origin, Vite's preserved Host/Origin, and native clients can say hv:1 hello", async (t) => {
  const { connect, origin } = await fixture(t);
  for (const headers of [undefined, { origin }, { host: "localhost:5174", origin: "http://localhost:5174" }]) {
    const ws = connect(headers);
    const [[upgrade]] = await Promise.all([once(ws, "upgrade"), once(ws, "open")]);
    const extensions = upgrade.headers["sec-websocket-extensions"] ?? "";
    assert.match(extensions, /permessage-deflate/);
    assert.match(extensions, /server_no_context_takeover/);
    assert.match(extensions, /client_no_context_takeover/);
    assert.deepEqual(await message(ws, { t: "hello" }), hello);
    assert.deepEqual(await message(ws, { t: "ping", n: 7 }), { v: 1, t: "pong", n: 7 });
  }
});

test("browser Origin policy rejects unrelated, opaque and mismatched origins before hello", async (t) => {
  const { connect, origin } = await fixture(t);
  for (const headers of [
    { origin: "null" },
    { origin: "https://unrelated.invalid" },
    { origin: "http://unrelated.invalid", host: "unrelated.invalid" },
    { origin: "http://localhost:5174" },
    { origin: "http://localhost:5174", "x-forwarded-host": "localhost:5174" },
    { origin: `${origin}/path` },
  ]) assert.equal(await rejected(connect(headers)), 403);
  assert.equal(await rejected(connect({ origin }, "/not-ws")), 400);
});

test("a trusted dev origin opts in exactly one origin; browser and native clients still need the token", async (t) => {
  const devOrigin = "http://localhost:5174";
  const { connect } = await fixture(t, { devOrigin, token: "fixture-token" });
  assert.equal(await rejected(connect({ origin: "http://localhost:5175" })), 403);
  for (const headers of [undefined, { origin: devOrigin }]) {
    const refused = connect(headers);
    await once(refused, "open");
    const closed = once(refused, "close");
    assert.equal((await message(refused, { t: "hello" }))?.["code"], "unauthorized");
    assert.equal((await closed)[0], 4003);
    const ws = connect(headers);
    await once(ws, "open");
    assert.deepEqual(await message(ws, { t: "hello", token: "fixture-token" }), hello);
  }
});

test("one hello is required, with a deadline; non-text and oversized messages are rejected", async (t) => {
  const { connect } = await fixture(t, { helloTimeoutMs: 250 });
  for (const [send, code] of [
    [undefined, 4001], [encode({ t: "ping" }), 1002], [Buffer.from(encode({ t: "hello" })), 1002], ["x".repeat(MAX_FRAME_BYTES + 1), 1009],
  ] as const) {
    const ws = connect();
    await once(ws, "open");
    const closed = once(ws, "close");
    if (send !== undefined) ws.send(send);
    assert.equal((await closed)[0], code);
  }
  const ws = connect();
  await once(ws, "open");
  assert.deepEqual(await message(ws, { t: "hello" }), hello);
  const closed = once(ws, "close");
  ws.send(encode({ t: "hello" }));
  assert.equal((await closed)[0], 1002);
});

test("a hello sent on time may wait for bounded status; health shares that in-flight check", async (t) => {
  const backend = new FakeBackend("hc");
  let settle!: (value: { online: boolean }) => void;
  const pending = new Promise<{ online: boolean }>((resolve) => { settle = resolve; });
  let checks = 0;
  backend.status = () => { checks += 1; return pending; };
  const { origin, connect } = await fixture(t, { core: new HerdviewCore({ backends: [backend], statusMs: 1000 }), helloTimeoutMs: 100 });
  const ws = connect();
  await once(ws, "open");
  const reply = message(ws, { t: "hello" });
  await until(() => checks === 1);
  const health = fetch(`${origin}/herdview/health?fixture=1`);
  // An independent silent peer times out while the first waits for its backend status.
  const silent = connect();
  const closed = once(silent, "close");
  assert.equal((await closed)[0], 4001);
  assert.equal(ws.readyState, WebSocket.OPEN);
  settle({ online: true });
  assert.deepEqual(await reply, { ...hello, backends: [{ backend: "hc", online: true }] });
  const res = await health;
  assert.equal(res.headers.get("cache-control"), "no-store");
  // The probe is unauthenticated: names and online flags only, no detail or limits (bridge.ts healthOf).
  assert.deepEqual(await res.json(), { ok: true, backends: [{ name: "hc", online: true }] });
  assert.equal(checks, 1);
});

test("a disconnected device is cleaned up once and a late status never logs it as ready", async (t) => {
  const backend = new FakeBackend("hc");
  let resolveStatus!: (value: { online: boolean }) => void;
  backend.status = () => new Promise((resolve) => { resolveStatus = resolve; });
  const core = new HerdviewCore({ backends: [backend] });
  const drops = t.mock.method(core, "dropDevice");
  const log = t.mock.fn();
  const { connect, bridge } = await fixture(t, { core, log });
  const ws = connect();
  await once(ws, "open");
  ws.send(encode({ t: "hello" }));
  await until(() => resolveStatus !== undefined);
  ws.close();
  await until(() => drops.mock.callCount() === 1);
  const status = bridge.status();
  resolveStatus({ online: true });
  await status;
  assert.equal(log.mock.callCount(), 0);
  assert.equal(drops.mock.callCount(), 1);
});

test("the inbound bucket admits a normal burst then closes with the envelope rate code", async (t) => {
  const core = new HerdviewCore({ backends: [] });
  const routed = t.mock.method(core, "handle", (_channel: DeviceChannel, _payload: unknown) => {});
  const { connect } = await fixture(t, { core });
  const ws = connect();
  await once(ws, "open");
  assert.deepEqual(await message(ws, { t: "hello" }), hello);
  const frame = encode({ t: "frame", payload: { hv: 1, kind: "hello.ask" } });
  const closed = once(ws, "close");
  for (let i = 0; i < RATE_BURST * 2; i++) ws.send(frame);
  const [code, reason] = await closed;
  assert.equal(code, 1008);
  assert.equal(String(reason), "rate");
  assert.ok(routed.mock.callCount() >= RATE_BURST - 1 && routed.mock.callCount() < RATE_BURST * 2);
});

test("the local bridge forwards server.agent_manifests as a read and refuses a method it does not know", async (t) => {
  const tui = new FakeBackend("tui");
  tui.rpcResult = { type: "agent_manifest_status", manifests: [{ agent: "fixture", source: "remote:/tmp/fixture.toml", source_kind: "remote", active_version: "1", local_override_shadowing_remote: false }] };
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [tui] }) });
  const ws = connect();
  await once(ws, "open");
  await message(ws, { t: "hello" });
  const call = (id: string, method: string) => message(ws, { t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id, method, params: {} } });
  assert.deepEqual(await call("m1", "server.agent_manifests"), { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "m1", ok: true, result: tui.rpcResult } });
  assert.deepEqual(tui.rpcCalls.at(-1), { method: "server.agent_manifests", scope: "act", params: {} });
  // A method the allow-list does not carry never reaches the backend.
  const seen = tui.rpcCalls.length;
  assert.deepEqual(await call("m2", "server.reload_agent_manifests"), { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "m2", ok: false, error: { backend: "tui", code: "unknown_method", message: "server.reload_agent_manifests" } } });
  assert.equal(tui.rpcCalls.length, seen, "the refused method never reached Herdr");
});

test("the Node entry point supports HERDVIEW_BACKENDS='' on a private ephemeral listener", { timeout: 30_000, skip: process.platform === "win32" || !existsSync(fileURLToPath(new URL("../.next/BUILD_ID", import.meta.url))) && "no production build" }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), "hv-entry-"));
  const child = spawn(process.execPath, [fileURLToPath(new URL("../server/main.ts", import.meta.url))], {
    env: { ...process.env, HOME: root, TMPDIR: root, HERDVIEW_V2_PORT: "0", HERDVIEW_BACKENDS: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = once(child, "close");
  t.after(async () => {
    try {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      await exited;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  let stdout = "";
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += String(chunk); });
  const port = await Promise.race([
    new Promise<string>((resolve) => child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
      const match = /listening on http:\/\/127\.0\.0\.1:(\d+)[\s]/.exec(stdout);
      if (match) resolve(match[1]);
    })),
    exited.then(([code, signal]) => { throw new Error(`bridge exited before listening (${code ?? signal}): ${stderr}`); }),
  ]);
  const health = await new Promise<string>((resolve, reject) => {
    get(`http://127.0.0.1:${port}/herdview/health`, (res) => {
      res.setEncoding("utf8");
      let body = "";
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve(body));
      res.on("error", reject);
    }).on("error", reject);
  });
  assert.deepEqual(JSON.parse(health), { ok: true, backends: [] });
  child.kill("SIGTERM");
  assert.deepEqual(await exited, [0, null]);
});

// S6c: the machine-management methods are hc writes at the local bridge — an act device's calls
// reach the backend with their params intact, a read device's are refused before it, and the
// operator-style method gate has no say here (the local bridge is the host's own `act` surface).
test("the local bridge routes machine management to herdr-core on an act connection", async (t) => {
  const hc = new FakeBackend("hc");
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [hc] }), scope: "act" });
  const ws = connect();
  await once(ws, "open");
  assert.deepEqual(await message(ws, { t: "hello" }), { ...hello, backends: [{ backend: "hc", online: true }] });
  const call = (id: string, method: string, params: Record<string, unknown>) =>
    message(ws, { t: "frame", payload: { hv: 1, kind: "rpc", backend: "hc", id, method, params } });
  assert.deepEqual(await call("m1", "machine.add", { target: "can@10.0.0.7:2222", temporary: true }),
    { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "m1", ok: true, result: null } });
  assert.deepEqual(hc.rpcCalls.at(-1), { method: "machine.add", scope: "act", params: { target: "can@10.0.0.7:2222", temporary: true } });
  assert.deepEqual(await call("m2", "machine.rm", { machine: "10.0.0.7" }),
    { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "m2", ok: true, result: null } });
  assert.deepEqual(hc.rpcCalls.at(-1), { method: "machine.rm", scope: "act", params: { machine: "10.0.0.7" } });
  assert.equal(hc.rpcCalls.some(({ method }) => method === "machine.exec"), false, "nothing here implies machine.exec");
});

test("on a read connection the bridge refuses machine writes before the core and still lists", async (t) => {
  const hc = new FakeBackend("hc");
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [hc] }), scope: "read" });
  const ws = connect();
  await once(ws, "open");
  const readHello = { ...hello, scope: "read", backends: [{ backend: "hc", online: true }] } as typeof hello;
  assert.deepEqual(await message(ws, { t: "hello" }), readHello);
  const call = (id: string, method: string, params: Record<string, unknown>) =>
    message(ws, { t: "frame", payload: { hv: 1, kind: "rpc", backend: "hc", id, method, params } });
  const seen = hc.rpcCalls.length;
  assert.deepEqual(await call("m1", "machine.add", { target: "vps" }),
    { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "m1", ok: false, error: { backend: "hc", code: "act_required", message: "machine.add needs scope act" } } });
  assert.deepEqual(await call("m2", "machine.rm", { machine: "vps" }),
    { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "m2", ok: false, error: { backend: "hc", code: "act_required", message: "machine.rm needs scope act" } } });
  assert.equal(hc.rpcCalls.length, seen, "a read device's machine writes never reach the core");
  assert.deepEqual(await call("m3", "machine.list", {}),
    { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "m3", ok: true, result: null } }, "the read still answers");
  assert.deepEqual(hc.rpcCalls.at(-1), { method: "machine.list", scope: "read", params: {} });
});

// O9-4 (O9-release-core.md §6, D12: "bridge đọc kho, trả theo releaseId/cursor; **không có RPC chạy**"):
// `release.list` / `release.read` are reads on the tui backend, answered by the adapter's own store — the
// real TuiBackend is used here with NO Herdr socket at all, so passing proves the answer never needs herdr.
test("a read device's release.list is answered by the host's own store with no Herdr socket behind it", async (t) => {
  const calls: Array<{ method: string; params: unknown }> = [];
  const releases = {
    async call(method: string, params: unknown) {
      calls.push({ method, params });
      const row = {
        releaseId: "rel_7d98c58_0.16.11", version: "0.16.11", commit: "7d98c58af547c84929e839db6a84f94d259520b8", tag: "v0.16.11",
        firstRecordedAt: "2026-12-07T16:53:37.208Z", updatedAt: "2026-12-08T02:30:41.585Z", status: "failed",
        failed: ["package/root-unit", "package/herdview-unit"], deploys: 1,
      };
      return method === "release.list"
        ? { ok: true, records: [row], nextCursor: null, skipped: 0, source: "store" }
        : { ok: true, record: { ...row, schema: "herdgate.release-proof.v1", repo: { origin: null, commit: row.commit, tag: "v0.16.11", package: "@bom0792/herdgate", version: "0.16.11" }, steps: [], deploys: [] } };
    },
  };
  // `socketPath: null`: this host has no Herdr session at all — the release reads still answer.
  const tui = new TuiBackend({ socketPath: null, releases });
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [tui] }), scope: "read" });
  const ws = connect();
  await once(ws, "open");
  const readHello = { ...hello, scope: "read", backends: [{ backend: "tui", online: false, detail: "Herdr TUI socket unavailable" }] } as typeof hello;
  assert.deepEqual(await message(ws, { t: "hello" }), readHello, "the tui backend is offline — herdr is not running — and the hello says so");
  assert.equal(calls.length, 0, "the store is read on demand, not at hello");
  const call = (id: string, method: string, params: Record<string, unknown>) =>
    message(ws, { t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id, method, params } });
  assert.deepEqual(await call("r1", "release.list", { limit: 20 }), { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "r1", ok: true,
    result: { ok: true, records: [{ releaseId: "rel_7d98c58_0.16.11", version: "0.16.11", commit: "7d98c58af547c84929e839db6a84f94d259520b8", tag: "v0.16.11", firstRecordedAt: "2026-12-07T16:53:37.208Z", updatedAt: "2026-12-08T02:30:41.585Z", status: "failed", failed: ["package/root-unit", "package/herdview-unit"], deploys: 1 }], nextCursor: null, skipped: 0, source: "store" } } });
  assert.deepEqual(calls, [{ method: "release.list", params: { limit: 20 } }], "the device's own params reach the store");
  // A family that would run, approve or deploy does not exist: the bridge refuses it before the backend.
  for (const method of ["release.run", "release.approve", "release.deploy", "release.rollback"]) {
    assert.deepEqual(await call(`x-${method}`, method, {}),
      { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: `x-${method}`, ok: false, error: { backend: "tui", code: "unknown_method", message: method } } });
  }
  assert.deepEqual(calls.map((entry) => entry.method), ["release.list"], "no release.* but the two reads ever reached the store");
});

test("before hello a release.list frame is never answered — the phase closes the socket instead", async (t) => {
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [new FakeBackend("tui")] }), scope: "read" });
  const ws = connect();
  await once(ws, "open");
  const closed = once(ws, "close");
  const answered = once(ws, "message").then(() => "answered");
  ws.send(encode({ t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id: "r1", method: "release.list", params: {} } }));
  assert.equal(await Promise.race([answered, closed.then(() => "closed")]), "closed", "a frame before hello closes the socket, code 1002");
});

// O9-5 (D13 `04-decisions.md:572–588`): `milestone.list` is a read on the tui backend, answered by the
// adapter's own two sources. The real TuiBackend is used with NO Herdr socket, so passing proves the
// answer never needs herdr — the same law `release.*` follows, and the reason this RPC exists at all.
test("a read device's milestone.list is answered with no Herdr socket behind it; a milestone write is unknown", async (t) => {
  const W1 = "e89bf7e3-f6f4-49b3-a3e4-d8a37c222710";
  const R1 = "3711595e-c865-431a-94aa-e63acde63758";
  const WF = "7d1a0a52-0000-4000-8000-000000000001";
  const seen: string[] = [];
  const subagents = {
    async call(method: string) { seen.push(method); return { ok: true }; },
    async milestoneIndex() {
      seen.push("milestoneIndex");
      return { rows: [{ at: Date.parse("2026-12-06T01:00:00.000Z"), kind: "request", id: `request:${R1}`, workflowId: WF, workerId: W1, requestId: R1,
        sourceRef: null, status: "reply", label: null, cwd: "/home/someone/repo", brief: "SECRET BRIEF" }], source: { workers: 1, reports: 270, skipped: 0 } };
    },
  };
  const tui = new TuiBackend({ socketPath: null, subagents, releaseEnv: { HERDGATE_HOST_ID: "bridge-test-host", HERDGATE_RELEASE_RECORDS_DIR: "/nonexistent/herdgate" } });
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [tui] }), scope: "read" });
  const ws = connect();
  await once(ws, "open");
  await message(ws, { t: "hello" });
  const call = (id: string, method: string, params: Record<string, unknown>) =>
    message(ws, { t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id, method, params } });
  const answer = await call("ml1", "milestone.list", { requestId: R1 }) as unknown as { payload: { ok: boolean; result: { ok: boolean; rows: { hostId: string; at: string; kind: string; id: string; requestId: string }[]; asOf: string; nextCursor: string | null } } };
  assert.equal(answer.payload.ok, true);
  const result = answer.payload.result;
  assert.equal(result.rows.length, 1, "the device's own filter reached the adapter");
  assert.deepEqual([result.rows[0]!.kind, result.rows[0]!.at, result.rows[0]!.requestId, result.nextCursor], ["request", "2026-12-06T01:00:00.000Z", R1, null]);
  assert.match(result.rows[0]!.hostId, /^[0-9a-f]{16}$/);
  assert.doesNotMatch(JSON.stringify(answer), /SECRET|someone|\/home\//, "the brief and the cwd never cross the bridge");
  assert.deepEqual(seen, ["milestoneIndex"], "one source, no Herdr call");
  // No write side exists: the bridge refuses these before the backend sees them.
  for (const method of ["milestone.write", "milestone.run", "milestone.mark"]) {
    assert.deepEqual(await call(`x-${method}`, method, {}),
      { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: `x-${method}`, ok: false, error: { backend: "tui", code: "unknown_method", message: method } } });
  }
  assert.deepEqual(seen, ["milestoneIndex"], "no refused method reached the source");
});

test("before hello a milestone.list frame is never answered — the phase closes the socket instead", async (t) => {
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [new FakeBackend("tui")] }), scope: "read" });
  const ws = connect();
  await once(ws, "open");
  const closed = once(ws, "close");
  const answered = once(ws, "message").then(() => "answered");
  ws.send(encode({ t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id: "m1", method: "milestone.list", params: {} } }));
  assert.equal(await Promise.race([answered, closed.then(() => "closed")]), "closed", "a frame before hello closes the socket, code 1002");
});

// O9-6a: `metric.series` counts the very rows `milestone.list` returns, so it is a read on the tui backend
// with no Herdr socket behind it — answered before any `#connect()`, with a scope-`read` device.
test("a read device's metric.series is answered with no Herdr socket behind it; a metric write is unknown", async (t) => {
  const R1 = "3711595e-c865-431a-94aa-e63acde63758";
  const R2 = "3711595e-c865-431a-94aa-e63acde63759";
  const W1 = "e89bf7e3-f6f4-49b3-a3e4-d8a37c222710";
  const WF = "7d1a0a52-0000-4000-8000-000000000001";
  const seen: string[] = [];
  const subagents = {
    async call(method: string) { seen.push(method); return { ok: true }; },
    async milestoneIndex() {
      seen.push("milestoneIndex");
      return { rows: [
        { at: Date.parse("2026-12-05T01:00:00.000Z"), kind: "verify", id: `verify:${R1}`, workflowId: WF, workerId: W1, requestId: R1,
          sourceRef: null, status: "partial", label: null, note: "SECRET NOTE" },
        { at: Date.parse("2026-12-05T02:00:00.000Z"), kind: "verdict", id: `verdict:${R1}`, workflowId: WF, workerId: W1, requestId: R1,
          sourceRef: null, status: "need evidence", label: null, brief: "SECRET BRIEF" },
        { at: Date.parse("2026-12-06T02:00:00.000Z"), kind: "verdict", id: `verdict:${R2}`, workflowId: WF, workerId: W1, requestId: R2,
          sourceRef: null, status: "accept", label: null },
      ], source: { workers: 1, reports: 270, skipped: 12 } };
    },
  };
  const tui = new TuiBackend({ socketPath: null, subagents, releaseEnv: { HERDGATE_HOST_ID: "bridge-series-host", HERDGATE_RELEASE_RECORDS_DIR: "/nonexistent/herdgate" } });
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [tui] }), scope: "read" });
  const ws = connect();
  await once(ws, "open");
  await message(ws, { t: "hello" });
  const call = (id: string, method: string, params: Record<string, unknown>) =>
    message(ws, { t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id, method, params } });
  const answer = await call("ms1", "metric.series", { from: "2026-12-05", to: "2026-12-06", zone: 0 }) as unknown as {
    payload: { ok: boolean; result: { ok: boolean; days: { day: string; values: Record<string, number | null>; complete: { agents: boolean; release: boolean } }[]; metrics: string[]; hostId: string; source: { agents: { rows: number; skipped: number } } } };
  };
  assert.equal(answer.payload.ok, true);
  const result = answer.payload.result;
  assert.deepEqual(result.days.map((entry) => entry.day), ["2026-12-05", "2026-12-06"], "mọi ngày của cửa sổ");
  assert.deepEqual(result.days.map((entry) => entry.values), [
    { "verify.verified": 0, "verify.failed": 0, "verify.partial": 1, "verdict.accept": 0, "verdict.reject": 0, "verdict.open": 1,
      "release.recorded": null, "release.probed": null },
    { "verify.verified": 0, "verify.failed": 0, "verify.partial": 0, "verdict.accept": 1, "verdict.reject": 0, "verdict.open": 0,
      "release.recorded": null, "release.probed": null },
  ], "counted by day; the release source never covered this window, so its two metrics are null, not 0");
  assert.deepEqual(result.days.map((entry) => entry.complete.agents), [false, false], "12 skipped rows: every agent day is a lower bound");
  assert.equal(result.metrics.length, 8);
  assert.match(result.hostId, /^[0-9a-f]{16}$/);
  assert.deepEqual([result.source.agents.rows, result.source.agents.skipped], [3, 12]);
  assert.doesNotMatch(JSON.stringify(answer), /SECRET|someone|\/home\/|bridge-series-host/, "no note, brief, path or host name crosses the bridge");
  assert.deepEqual(seen, ["milestoneIndex"], "one gather, no Herdr call");
  // No write side exists: the bridge refuses these before the backend sees them.
  for (const method of ["metric.write", "metric.reset", "metric.mark"]) {
    assert.deepEqual(await call(`x-${method}`, method, {}),
      { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: `x-${method}`, ok: false, error: { backend: "tui", code: "unknown_method", message: method } } });
  }
  assert.deepEqual(seen, ["milestoneIndex"], "no refused method reached the source");
});

test("before hello a metric.series frame is never answered — the phase closes the socket instead", async (t) => {
  const { connect } = await fixture(t, { core: new HerdviewCore({ backends: [new FakeBackend("tui")] }), scope: "read" });
  const ws = connect();
  await once(ws, "open");
  const closed = once(ws, "close");
  const answered = once(ws, "message").then(() => "answered");
  ws.send(encode({ t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id: "s1", method: "metric.series", params: { from: "2026-12-05", to: "2026-12-06", zone: 0 } } }));
  assert.equal(await Promise.race([answered, closed.then(() => "closed")]), "closed", "a frame before hello closes the socket, code 1002");
});
