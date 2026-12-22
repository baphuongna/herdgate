import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Spawned as from a clean shell: a Herdr pane may carry the publisher's variables (HERDGATE_PUBLISHER_CHILD), which turn `serve` into a loop.
import { herdrChildEnv } from "../plugin/server/common.mjs";
import test from "node:test";
import { WebSocketServer } from "ws";
import { assertServeLineageEnded, leakError, serveLineage, stopServeLineage } from "./serve-lineage.helper.ts";

/** herdgate-teams ticket 11 — the `serve` tests leaked publisher processes (four found alive on 2026-12-17, a day
 *  old, `HERDGATE_PUBLISHER_CHILD=1`, their state under a test's temp directory). The race, named before the fix:
 *  the supervisor spawns a publisher and writes its pid only afterwards (`plugin/server/index.mjs` supervisorLoop,
 *  `spawn`, then `writeFileSync(pidPath)`). A teardown that kills the pids the files name, running in that instant,
 *  kills the dead pid and the supervisor, and leaves the new publisher — which no file names, and which never
 *  reads the stop marker — alive. These tests build that instant and pin the teardown that ends it. */
const INDEX = new URL("../plugin/server/index.mjs", import.meta.url);
const NODE = process.execPath;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A local stand-in gate on the loopback port that counts hellos. */
async function fakeGate() {
  const http = createServer();
  const ws = new WebSocketServer({ noServer: true });
  const hellos = { count: 0 };
  http.on("upgrade", (req, socket, head) => {
    if (req.url !== "/v1/agent/ws") return socket.destroy();
    ws.handleUpgrade(req, socket, head, (conn) => ws.emit("connection", conn, req));
  });
  ws.on("connection", (conn) => conn.on("message", (data) => {
    try { if (JSON.parse(String(data)).t === "hello") hellos.count += 1; } catch { /* not our concern */ }
  }));
  http.listen(0, "127.0.0.1");
  await new Promise<void>((r) => http.once("listening", r));
  const address = http.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return {
    port: address.port,
    hellos,
    async close(): Promise<void> {
      for (const c of ws.clients) c.terminate();
      await new Promise<void>((r) => http.close(() => r()));
      ws.close();
    },
  };
}

function scratchConfig(port: number): string {
  const dir = mkdtempSync(join(tmpdir(), "hg-lineage-"));
  writeFileSync(join(dir, "herdgate.env"), [
    "HERDGATE_URL=https://herdgate.invalid",
    `HERDGATE_AGENT_LOOPBACK_PORT=${port}`,
    "HERDGATE_ROOM_TOKEN=lineage-fixture-token",
  ].join("\n"));
  return dir;
}

async function waitFor<T>(what: string, deadlineMs: number, fn: () => T | null | undefined | false): Promise<T> {
  const end = Date.now() + deadlineMs;
  for (;;) {
    const v = fn();
    if (v !== undefined && v !== null && v !== false) return v;
    if (Date.now() > end) throw new Error(`timeout waiting for ${what}`);
    await sleep(100);
  }
}

const envOf = (dir: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv =>
  ({ ...herdrChildEnv(process.env), HERDR_PLUGIN_CONFIG_DIR: dir, HERDR_PLUGIN_STATE_DIR: dir, ...extra });

/** A lineage as the [[startup]] hook makes one: the hook exits at once, the supervisor it spawned keeps a publisher. */
async function startLineage(dir: string, gate: { hellos: { count: number } }, knobs: Record<string, string> = {}): Promise<number> {
  const hook = spawn(NODE, [INDEX.pathname, "serve"], { env: envOf(dir, knobs), stdio: "ignore" });
  await new Promise((r) => hook.once("exit", r));
  const pidPath = join(dir, "publisher.pid");
  return waitFor("publisher.pid + first hello", 15_000, () => {
    if (!existsSync(pidPath)) return null;
    const pid = Number(readFileSync(pidPath, "utf8").trim());
    return serveLineage(dir).some((p) => p.pid === pid && p.role === "publisher") && gate.hellos.count >= 1 ? pid : null;
  });
}

/** What publisher-watchdog.test.ts and self-path.test.ts did until 2026-12-22: the stop file, then SIGKILL to the
 *  pids the files name, 200 ms, the file gone. Kept here as the thing the fix is measured against. */
async function killByTheFiles(dir: string) {
  const marker = join(dir, "publisher.stop");
  writeFileSync(marker, "");
  for (const f of ["publisher.pid", "publisher.supervisor.pid"]) {
    const p = join(dir, f);
    if (!existsSync(p)) continue;
    try { process.kill(Number(readFileSync(p, "utf8").trim()), "SIGKILL"); } catch { /* dead */ }
    rmSync(p, { force: true });
  }
  await sleep(200);
  rmSync(marker, { force: true });
}

/** Each test: the body, then the gate, then the guard — a process that survives fails the test, with the body's
 *  error inside when the body failed too. The directory is kept on a leak: publisher.log is the evidence. */
async function withGate(body: (gate: Awaited<ReturnType<typeof fakeGate>>, dir: string) => Promise<void>) {
  const gate = await fakeGate();
  const dir = scratchConfig(gate.port);
  let failure: unknown;
  try {
    await body(gate, dir);
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    await gate.close();
    await assertServeLineageEnded(dir, failure);
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a publisher no pid file names yet outlives the teardown that kills by the files; the lineage stop ends it", () => withGate(async (gate, dir) => {
  // The instant between the supervisor's `spawn` and its `writeFileSync(pidPath)`: a publisher of this state
  // directory — started the way the supervisor starts one — that no file names.
  const publisher = spawn(NODE, [INDEX.pathname, "serve"], { env: envOf(dir, { HERDGATE_PUBLISHER_CHILD: "1" }), detached: true, stdio: "ignore" });
  publisher.unref();
  await waitFor("the publisher's first hello", 15_000, () => gate.hellos.count >= 1 ? true : null);
  assert.deepEqual(serveLineage(dir), [{ pid: publisher.pid, pgrp: publisher.pid, role: "publisher" }], "found by its environment");
  assert.equal(existsSync(join(dir, "publisher.pid")), false, "no file names it yet");

  await killByTheFiles(dir);
  assert.deepEqual(serveLineage(dir).map((p) => p.pid), [publisher.pid], "the teardown that kills by the files left it alive");

  assert.deepEqual(await stopServeLineage(dir, { politeMs: 300 }), [], "the lineage stop ends it");
  assert.deepEqual(serveLineage(dir), []);
  assert.equal(existsSync(join(dir, "publisher.stop")), false, "the marker went last");
}));

test("the lineage stop ends a supervisor, its publisher, and a respawn the supervisor was making", () => withGate(async (gate, dir) => {
  const first = await startLineage(dir, gate, { HERDGATE_WATCHDOG_POLL_MS: "100", HERDGATE_WATCHDOG_BACKOFF_BASE_MS: "50" });
  assert.deepEqual(serveLineage(dir).map((p) => p.role).sort(), ["publisher", "supervisor"], "both are found by environment");

  // The publisher dies; the supervisor respawns it within about 150 ms. The stop begins at once, so it lands
  // on a respawn in flight — the publisher the files do not name yet.
  process.kill(first, "SIGKILL");
  assert.deepEqual(await stopServeLineage(dir), [], "nothing survived");
  await sleep(600); // several polls later: nobody came back
  assert.deepEqual(serveLineage(dir), []);
  assert.equal(existsSync(join(dir, "publisher.stop")), false, "the marker went last");
}));

test("a lineage at rest stops by the stop file: the supervisor ends the publisher and leaves on its own", () => withGate(async (gate, dir) => {
  await startLineage(dir, gate, { HERDGATE_WATCHDOG_POLL_MS: "100" });
  const before = serveLineage(dir);
  assert.deepEqual(await stopServeLineage(dir), []);
  assert.deepEqual(serveLineage(dir), []);
  // The supervisor's own exit (its cleanFiles), not a signal: the pid files went with it.
  assert.equal(existsSync(join(dir, "publisher.pid")), false, "publisher.pid removed by the supervisor");
  assert.equal(existsSync(join(dir, "publisher.supervisor.pid")), false, "publisher.supervisor.pid removed by the supervisor");
  assert.ok(before.every((p) => !isAlive(p.pid)), "both left");
}));

test("a lineage that does not see the stop file in time is ended by signals: the supervisor first, then the publisher", () => withGate(async (gate, dir) => {
  await startLineage(dir, gate, { HERDGATE_WATCHDOG_POLL_MS: "2000" }); // it would poll the marker long after the wait
  assert.deepEqual(await stopServeLineage(dir, { politeMs: 300, firmMs: 5_000 }), [], "nothing survived");
  await sleep(400);
  assert.deepEqual(serveLineage(dir), []);
  assert.equal(existsSync(join(dir, "publisher.stop")), false, "the marker went last");
}));

test("a publisher that keeps a child in its process group: the group signal reaches the child", () => withGate(async (_gate, dir) => {
  // Not something the shipped publisher does today; `serveLineage` would count the child too, so the stop must
  // take the group, not the one pid — each of the two processes `serve` spawns is detached, a group of its own.
  const script = [
    `require(${JSON.stringify("node:child_process")}).spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });`,
    "setInterval(() => {}, 1000);",
  ].join("\n");
  const keeper = spawn(NODE, ["-e", script], { env: envOf(dir, { HERDGATE_PUBLISHER_CHILD: "1" }), detached: true, stdio: "ignore" });
  keeper.unref();
  await waitFor("keeper + child both counted", 10_000, () => serveLineage(dir).length === 2 ? true : null);
  assert.deepEqual(await stopServeLineage(dir, { politeMs: 300 }), [], "nothing survived");
  assert.deepEqual(serveLineage(dir), [], "the child went with the group");
}));

test("the guard's error names what survived; with nothing alive it resolves, body error or not", async () => {
  const leak = leakError("/tmp/hg-lineage-x", [{ pid: 43, pgrp: 43, role: "supervisor" }, { pid: 42, pgrp: 42, role: "publisher" }]);
  assert.equal(leak.message, "the serve lineage under /tmp/hg-lineage-x leaked: supervisor pid 43, publisher pid 42 still alive after stopServeLineage");
  const dir = mkdtempSync(join(tmpdir(), "hg-lineage-"));
  try {
    await assertServeLineageEnded(dir, new Error("the body failed"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function isAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}
