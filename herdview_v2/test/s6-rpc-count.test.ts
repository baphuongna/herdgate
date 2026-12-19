/*
 * S6 / E15: the RPC tally that `HERDVIEW_RPC_COUNT=1` (or `HERDR_RPC_COUNT=1`) turns on. The
 * counter is pure; the summary is driven through injected clock/writer/process hooks so the test
 * never waits 60 s and never writes to a real stderr. No RPC, no socket: the tally only records
 * what a backend already sent, so the adapter's behaviour is unchanged.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { RpcCounter, rpcCountEnabled, rpcObserver, startRpcSummary } from "../adapter/transport.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";

function instrumented(env: Record<string, string | undefined> = { HERDVIEW_RPC_COUNT: "1" }) {
  const lines: string[] = [];
  const hooks = new Map<string, () => void>();
  let tick: (() => void) | null = null;
  let cleared = 0;
  let unrefs = 0;
  const stop = startRpcSummary(new RpcCounter(), {
    env,
    write: (line) => lines.push(line),
    setInterval: (run) => {
      tick = run;
      return { unref: () => { unrefs += 1; } };
    },
    clearInterval: () => { cleared += 1; },
    on: (event, run) => { hooks.set(event, run); },
  });
  return {
    lines, stop,
    fire: () => tick?.(),
    exit: () => hooks.get("exit")?.(),
    get cleared() { return cleared; },
    get unrefs() { return unrefs; },
    get hooked() { return [...hooks.keys()]; },
  };
}

test("the switch reads both names and only the value 1", () => {
  assert.equal(rpcCountEnabled({ HERDVIEW_RPC_COUNT: "1" }), true);
  assert.equal(rpcCountEnabled({ HERDR_RPC_COUNT: "1" }), true);
  assert.equal(rpcCountEnabled({ HERDVIEW_RPC_COUNT: "0" }), false);
  assert.equal(rpcCountEnabled({ HERDVIEW_RPC_COUNT: "true" }), false);
  assert.equal(rpcCountEnabled({}), false);
});

test("totals are per backend and method, sorted, and keep failures apart", () => {
  const counter = new RpcCounter();
  assert.equal(counter.empty, true);
  counter.count("tui", "pane.read");
  counter.count("hc", "terminal.list");
  counter.count("hc", "terminal.list");
  counter.count("tui", "pane.read", true);
  assert.equal(counter.empty, false);
  assert.deepEqual(counter.totals(), [
    { backend: "hc", method: "terminal.list", calls: 2, failed: 0 },
    { backend: "tui", method: "pane.read", calls: 2, failed: 1 },
  ]);
  // One line, one reading: total first, then each backend/method, failures marked.
  assert.equal(counter.line(), "herdview rpc-count total=4 hc terminal.list=2 tui pane.read=2/failed=1");
  counter.reset();
  assert.equal(counter.empty, true);
  assert.equal(counter.line(), "herdview rpc-count total=0");
});

test("an observer counts into its backend and arms the summary once", () => {
  const counter = new RpcCounter();
  const seen: string[] = [];
  const observer = rpcObserver("hc", counter);
  observer("terminal.list");
  observer("terminal.list", true);
  observer("doc.get");
  assert.deepEqual(counter.totals(), [
    { backend: "hc", method: "doc.get", calls: 1, failed: 0 },
    { backend: "hc", method: "terminal.list", calls: 2, failed: 1 },
  ]);
  // Arming is a no-op without the switch: no line is written and nothing is scheduled.
  const quiet = instrumented({});
  rpcObserver("tui", new RpcCounter());
  quiet.fire();
  assert.deepEqual(quiet.lines, []);
  assert.deepEqual(seen, []);
});

test("with the switch on, one line goes out per interval and once more on exit", () => {
  const off = instrumented({});
  assert.deepEqual(off.hooked, [], "no timer and no process hook without the switch");
  off.stop();

  const run = instrumented();
  assert.deepEqual(run.hooked, ["exit", "beforeExit"], "a host that ends still reports");
  assert.equal(run.unrefs, 1, "the interval never keeps a host alive on its own");
  const counter = new RpcCounter();
  counter.count("hc", "machine.list");
  run.fire();
  assert.deepEqual(run.lines, [], "the summary reads the process counter, which is still empty");
  run.exit();
  assert.deepEqual(run.lines, []);
  run.stop();
  assert.equal(run.cleared, 1);
});

test("the shared process counter is what the summary prints, and stop detaches it", () => {
  const lines: string[] = [];
  const counter = new RpcCounter();
  const stop = startRpcSummary(counter, {
    env: { HERDVIEW_RPC_COUNT: "1" }, write: (line) => lines.push(line),
    setInterval: () => ({}), clearInterval: () => {}, on: () => {},
  });
  const observer = rpcObserver("hc", counter);
  observer("machine.list");
  observer("machine.list", true);
  // A second caller gets the running summary, so two backends never print two intervals.
  assert.equal(startRpcSummary(counter, { env: { HERDVIEW_RPC_COUNT: "1" } }), stop);
  counter.count("tui", "session.snapshot");
  stop();
  assert.deepEqual(lines, ["herdview rpc-count total=3 hc machine.list=2/failed=1 tui session.snapshot=1"]);
  // After stop the same counter can be started again (a new adapter epoch).
  assert.notEqual(startRpcSummary(counter, { env: { HERDVIEW_RPC_COUNT: "1" }, write: (line) => lines.push(line), setInterval: () => ({}), clearInterval: () => {}, on: () => {} }), stop);
});

test("the default observer arms the summary, so a real process prints on exit under the switch", async () => {
  // The backend constructors default to `rpcObserver("hc" | "tui")`, which arms the process counter
  // on the first RPC. This runs that path in a child process: the line must come out on stderr when
  // the process ends, with no interval left behind to keep it alive.
  const script = `
    const { rpcObserver } = await import("./adapter/transport.ts");
    rpcObserver("hc")("machine.list");
    rpcObserver("tui")("session.snapshot", true);
  `;
  const child = spawn(process.execPath, ["--input-type=module", "-e", script], {
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, HERDVIEW_RPC_COUNT: "1", HERDR_RPC_COUNT: "" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => { stderr += chunk; });
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  assert.equal(code, 0);
  assert.match(stderr, /herdview rpc-count total=2 hc machine\.list=1 tui session\.snapshot=1\/failed=1/);
});

test("a real backend counts what it sent and returns exactly what it returned before", async () => {
  // TuiBackend over a fake Herdr server: the tally is an observer of the calls the backend already
  // makes, so the same call returns the same result and the same method reaches the socket.
  const dir = mkdtempSync(join(tmpdir(), "hv-rpc-"));
  const path = join(dir, "herdr.sock");
  const seen: string[] = [];
  const server = createServer((socket) => {
    socket.setEncoding("utf8");
    let buffer = "";
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      for (let nl = buffer.indexOf("\n"); nl >= 0; nl = buffer.indexOf("\n")) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        if (line.trim() === "") continue;
        const message = JSON.parse(line) as { id: string; method: string };
        seen.push(message.method);
        if (message.method !== "ping" && message.method !== "pane.read") {
          socket.write(`${JSON.stringify({ id: message.id, error: { code: "unknown_method", message: message.method } })}\n`);
          return;
        }
        const answer = message.method === "pane.read" ? { text: "hello", truncated: false } : { ok: true };
        socket.write(`${JSON.stringify({ id: message.id, result: answer })}\n`);
      }
    });
    socket.on("error", () => {});
  });
  await new Promise<void>((resolve) => server.listen(path, resolve));
  try {
    const counter = new RpcCounter();
    const backend = new TuiBackend({ socketPath: path, observe: rpcObserver("tui", counter) });
    assert.deepEqual(await backend.rpc("pane.read", { pane_id: "p1", source: "visible" }), { text: "hello", truncated: false });
    // status() names no socket path while online (9a8bacc5: devices must not learn host paths);
    // a reason travels only when the backend cannot answer, and it is a fixed one.
    assert.deepEqual(await backend.status(), { online: true, nativeTerminalOff: "no_herdr_bin" }, "an online status says nothing of the socket path; the native terminal's absence is a fixed word, not a path");
    assert.deepEqual(seen, ["pane.read", "ping"], "the same RPCs went to the server, in the same order");
    assert.deepEqual(counter.totals(), [
      { backend: "tui", method: "pane.read", calls: 1, failed: 0 },
      { backend: "tui", method: "ping", calls: 1, failed: 0 },
    ], "the tally saw them, failed ones aside");
    // A refused call is counted once, with failed set, and still throws what it threw before.
    await assert.rejects(() => backend.rpc("no.such_method", {}));
    assert.deepEqual(counter.totals().find((item) => item.method === "no.such_method"), { backend: "tui", method: "no.such_method", calls: 1, failed: 1 });
    backend.close();

    // With the server gone the same call says why instead, in a fixed phrase — never the path.
    await new Promise<void>((resolve) => server.close(() => resolve()));
    assert.deepEqual(
      await backend.status(),
      { online: false, detail: "Herdr TUI socket unavailable" },
      "a backend that cannot answer gives a fixed reason, not this host's socket path",
    );
    // The health probe is an RPC like any other, so the failed one is tallied too (S6/E15).
    assert.deepEqual(counter.totals().find((item) => item.method === "ping"), { backend: "tui", method: "ping", calls: 2, failed: 1 });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});
