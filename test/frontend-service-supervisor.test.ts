import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createControlServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test, { type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { launchFrontend, loadFrontendConfig, startFrontend } from "../src/frontend/supervisor.ts";
import { FORK_MARKER } from "../src/frontend/config.ts";

const cli = new URL("../bin/herdgate.mjs", import.meta.url).pathname;
const revision = "a".repeat(40);

function image(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "hg-f2b-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bun = join(root, "bun");
  const ovis = join(root, "ovis");
  const state = join(root, "state");
  const ovisState = join(state, "ovis");
  const control = join(state, "control.sock");
  const runs = join(ovisState, "runs");
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH, HOME: root, LANG: "C", TMPDIR: root,
    XDG_CONFIG_HOME: join(root, "config"), XDG_DATA_HOME: join(root, "data"),
    XDG_STATE_HOME: join(root, "xdg-state"), XDG_RUNTIME_DIR: join(root, "run"), XDG_NOT_A_SETTING: "exclude",
    HERDR_SOCKET: join(root, "fixture.sock"), HERDGATE_FRONTEND_BUN: bun,
    HERDGATE_FRONTEND_STATE_DIR: state, HERDGATE_FRONTEND_OVIS_DIR: ovis,
    HERDGATE_FRONTEND_PORT: "0", HERDGATE_FRONTEND_OVIS_PORT: "0", HERDGATE_FRONTEND_LOCAL_LOGIN: "1",
    HERDGATE_FRONTEND_REVISION: revision, OVIS_TOKEN: "exclude", OVIS_ACCOUNT_SERVICE_URL: "exclude",
    OVIS_TAILSCALE_OWNER: "exclude", OVIS_CSP: "exclude", OVIS_AUTO_UPDATE: "exclude", NODE_OPTIONS: "",
  };
  mkdirSync(join(ovis, "server"), { recursive: true });
  mkdirSync(join(ovis, "dist"));
  writeFileSync(join(ovis, "package.json"), '{"type":"module"}');
  writeFileSync(join(ovis, "dist/index.html"), "<html></html>");
  // Use a Node shebang: shells drop non-identifier env keys such as x-herdgate.
  writeFileSync(bun, `#!${process.execPath}\nconst [, , flag, entry, ...extra] = process.argv;\nif (flag !== "--no-env-file" || entry !== "server/index.ts" || extra.length) process.exit(97);\nimport(require("node:url").pathToFileURL(require("node:path").resolve(entry)).href).catch(() => process.exit(98));\n`, { mode: 0o700 });
  writeFileSync(join(ovis, "server/index.ts"), `
import { createServer } from "node:http";
import { appendFileSync, existsSync, readFileSync, statSync, unlinkSync, writeSync } from "node:fs";
import { join } from "node:path";
const env = process.env;
const handoff = env.HERDGATE_PROXY_SECRET_FILE;
let proof, mode;
if (handoff) {
  mode = statSync(handoff).mode & 0o777;
  proof = readFileSync(handoff, "utf8");
  if (!existsSync(join(env.OVIS_STATE_DIR, "ignore-proof"))) unlinkSync(handoff);
}
appendFileSync(join(env.OVIS_STATE_DIR, "runs"), JSON.stringify({ pid: process.pid,
  keys: Object.keys(env).filter(k => k !== "PWD").sort(), cwd: process.cwd(),
  state: env.OVIS_STATE_DIR, revision: env.OVIS_REVISION, host: env.HOST, telemetry: env.OVIS_TELEMETRY,
  dnt: env.DO_NOT_TRACK, secretShape: /^[a-f0-9]{64}$/.test(proof ?? ""), herdr: env.HERDR_SOCKET, fork: env.HERDGATE_FORK,
  handoff, mode, secretInEnv: proof !== undefined && Object.values(env).some(value => value.includes(proof)),
  secretInArgv: proof !== undefined && process.argv.some(value => value.includes(proof)),
}) + "\\n");
if (existsSync(join(env.OVIS_STATE_DIR, "crash"))) {
  if (existsSync(join(env.OVIS_STATE_DIR, "stderr-fixture"))) {
    writeSync(1, "stdout-only fixture\\n");
    writeSync(2, "old stderr fixture\\n" + ("filler " + "s".repeat(110) + "\\n").repeat(24));
    writeSync(2, "redact-key X-Herdgate worker\\nredact-value " + "a".repeat(32));
    writeSync(2, "A".repeat(32) + "\\nskip-oversize " + "q".repeat(2200) + "\\n");
    writeSync(2, "failed reading " + handoff + "\\nHERDGATE_PROXY_SECRET_FILE was set\\n");
    writeSync(2, "last useful diagnostic É");
  }
  process.exit(3);
}
const server = createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  if (req.url === "/api/health") {
    const blocked = existsSync(join(env.OVIS_STATE_DIR, "hold-health"));
    if (blocked) appendFileSync(join(env.OVIS_STATE_DIR, "health-probed"), "");
    const proven = proof !== undefined && req.headers["x-herdgate-proxy"] === proof && !existsSync(join(env.OVIS_STATE_DIR, "ignore-proof"));
    const wrongRole = existsSync(join(env.OVIS_STATE_DIR, "wrong-role"));
    if (!blocked && wrongRole) appendFileSync(join(env.OVIS_STATE_DIR, "wrong-role-probed"), "");
    res.end(JSON.stringify({ok: !blocked, auth: { via: proven ? "herdgate" : "local", role: proven && !wrongRole ? req.headers["x-herdgate-access"] : "drive" }}));
  } else res.end(JSON.stringify({match: proof !== undefined && req.headers["x-herdgate-proxy"] === proof}));
});
server.listen(Number(env.PORT), env.HOST, () => console.log("Ovis listening on http://127.0.0.1:" + server.address().port));
`);
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "frontend", ...args], { env, encoding: "utf8", timeout: 5_000 });
  return { env, run, control, runs, state, ovisState, bun, ovis };
}

async function waitFor<T>(predicate: () => T | undefined, message: string) {
  const deadline = Date.now() + 7_000;
  do {
    const value = predicate();
    if (value !== undefined) return value;
    await delay(20);
  } while (Date.now() < deadline);
  throw new Error(message);
}

function waitExit(child: ReturnType<typeof spawn>) {
  return once(child, "exit", { signal: AbortSignal.timeout(9_000) });
}

test("supervisor allowlists Ovis env and restarts five times, leaving a live degraded proxy", { timeout: 20_000 }, async (t) => {
  const f = image(t);
  const backoffs: number[] = [];
  // the supervisor's own environment carries a wrong marker: the child's must still be the one the supervisor names
  const service = await startFrontend(loadFrontendConfig({ ...f.env, HERDGATE_FORK: "not-this-build", OVIS_FORK_TESTS_PRISTINE: "1", HERDGATE_FRONTEND_LOCAL_LOGIN: "0" }), {
    waitBackoff: async (ms) => { backoffs.push(ms); },
  });
  t.after(() => service.close());
  const origin = new URL(service.origin);
  assert.equal(origin.hostname, "127.0.0.1");
  assert.equal(service.status().status, "ready");
  const runs = () => readFileSync(f.runs, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const [child] = runs();
  assert.deepEqual(child.keys, ["DO_NOT_TRACK", "HERDR_SOCKET", "HOME", "HOST", "LANG", "OVIS_REVISION", "OVIS_STATE_DIR", "OVIS_TELEMETRY",
    "PATH", "PORT", "TMPDIR", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_RUNTIME_DIR", "XDG_STATE_HOME", "HERDGATE_PROXY_SECRET_FILE", "HERDGATE_FORK"].sort());
  // F3 item 2: the supervisor alone names the fork's profile in the child's environment, whatever its own says
  assert.equal(child.fork, FORK_MARKER);
  assert.notEqual("not-this-build", FORK_MARKER, "the supervisor's environment named another profile, and was not believed");
  assert.equal(child.cwd, f.ovis);
  assert.equal(child.state, f.ovisState);
  assert.equal(statSync(f.ovisState).mode & 0o777, 0o700);
  assert.equal(child.revision, revision);
  assert.equal(child.host, "127.0.0.1");
  assert.equal(child.telemetry, "off");
  assert.equal(child.dnt, "1");
  assert.equal(child.herdr, f.env.HERDR_SOCKET);
  assert.equal(child.secretShape, true);
  assert.equal(child.secretInEnv, false);
  assert.equal(child.secretInArgv, false);
  assert.equal(dirname(child.handoff), f.state);
  assert.equal(child.mode, 0o600);
  assert.equal(existsSync(child.handoff), false);
  const match = await fetch(`${origin}api/echo`, { signal: AbortSignal.timeout(5_000) });
  assert.deepEqual(await match.json(), { match: true });
  writeFileSync(join(f.ovisState, "crash"), "");
  process.kill(child.pid, "SIGTERM");
  await waitFor(() => service.status().status === "degraded" && service.status().restarts === 5 ? true : undefined, "restart budget did not run");
  const health = await fetch(`${origin}herdgate/health`);
  assert.equal(health.status, 503);
  const status = await health.json() as { status: string; reason: string; restarts: number };
  assert.equal(status.status, "degraded");
  assert.match(status.reason, /restart budget exhausted/i);
  assert.equal(status.restarts, 5);
  assert.deepEqual(backoffs, [1000, 2000, 4000, 8000, 16000]);
  assert.equal(runs().length, 6);
  assert.equal(new Set(runs().map((run) => run.handoff)).size, 6);
  assert.ok(runs().every((run) => run.mode === 0o600 && !existsSync(run.handoff)));
  assert.equal((await fetch(`${origin}api/echo`)).status, 502);
  assert.equal(/\b[a-f0-9]{64}\b/.test(JSON.stringify(status)), false);
  await service.close();
  for (const { pid } of runs()) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
});

test("initial proxy waits for ok:true and matching Herdgate role, and a restart keeps its address", { timeout: 15_000 }, async (t) => {
  const f = image(t);
  mkdirSync(f.state, { mode: 0o700 });
  mkdirSync(f.ovisState, { mode: 0o700 });
  const hold = join(f.ovisState, "hold-health");
  const wrongRole = join(f.ovisState, "wrong-role");
  writeFileSync(hold, "");
  writeFileSync(wrongRole, "");
  const service = launchFrontend(loadFrontendConfig({ ...f.env, HERDGATE_FRONTEND_LOCAL_LOGIN: "0", HERDGATE_FRONTEND_ROLE: "watch" }), {
    waitBackoff: async () => {},
  });
  t.after(() => service.close());
  const ready = service.ready;
  void ready.catch(() => {});
  await waitFor(() => existsSync(join(f.ovisState, "health-probed")) ? true : undefined, "health was not probed");
  assert.equal(service.status().status, "starting");
  assert.equal(service.status().address, undefined);
  rmSync(hold);
  await waitFor(() => existsSync(join(f.ovisState, "wrong-role-probed")) ? true : undefined, "wrong-role health was not probed");
  await delay(100);
  assert.equal(service.status().status, "starting");
  assert.equal(service.status().address, undefined);
  rmSync(wrongRole);
  await ready;
  const original = service.status().address;
  assert.ok(original);
  const { pid } = JSON.parse(readFileSync(f.runs, "utf8"));
  process.kill(pid, "SIGTERM");
  await waitFor(() => service.status().restarts === 1 && service.status().status === "ready" ? true : undefined, "Ovis did not recover");
  assert.equal(service.status().address, original);
  const response = await fetch(`${original}/api/echo`, { signal: AbortSignal.timeout(3_000) });
  assert.deepEqual(await response.json(), { match: true });
});

test("degraded supervisor logs one bounded, redacted stderr tail without exposing it in health", { timeout: 15_000 }, async (t) => {
  const f = image(t);
  mkdirSync(f.state, { mode: 0o700 });
  mkdirSync(f.ovisState, { mode: 0o700 });
  writeFileSync(join(f.ovisState, "crash"), "");
  writeFileSync(join(f.ovisState, "stderr-fixture"), "");
  const lines: string[] = [];
  const service = await startFrontend(loadFrontendConfig(f.env), { waitBackoff: async () => {}, logDegraded: (message: string) => lines.push(message) });
  t.after(() => service.close());
  assert.equal(service.status().status, "degraded");
  assert.equal(lines.length, 1);
  assert.ok(lines[0].endsWith("last useful diagnostic É"), "keeps the trailing line even without a newline");
  assert.ok(!/redact-|[a-f0-9]{64}|old stderr|stdout-only|skip-oversize/i.test(lines[0]), "retains only recent, safe stderr lines");
  assert.ok(!/\.proxy-handoff-|HERDGATE_PROXY_SECRET_FILE/i.test(lines[0]), "does not log the handoff path or environment key");
  const tail = lines[0].split("Ovis stderr tail:\n", 2)[1];
  assert.ok(Buffer.byteLength(tail) <= 2048);
  assert.ok(Buffer.byteLength(tail) > 1000, "earlier recent diagnostics survive");
  const health = await fetch(`${service.origin}/herdgate/health`, { signal: AbortSignal.timeout(2_000) });
  assert.equal(health.status, 503);
  assert.match((await health.json() as { reason: string }).reason, /^Ovis restart budget exhausted: Ovis exited \(code 3\)$/);
  assert.match(service.status().reason ?? "", /^Ovis restart budget exhausted: Ovis exited \(code 3\)$/);
  assert.equal(lines.length, 1);
});

test("retry budget resets after one continuously ready minute, including when status was not polled", { timeout: 15_000 }, async (t) => {
  const f = image(t);
  let now = 1000;
  const backoffs: number[] = [];
  const service = await startFrontend(loadFrontendConfig(f.env), { now: () => now, waitBackoff: async (ms) => { backoffs.push(ms); } });
  t.after(() => service.close());
  const cycle = async (expectedLaunches: number) => {
    const pids = () => readFileSync(f.runs, "utf8").trim().split("\n").map((line) => (JSON.parse(line) as { pid: number }).pid);
    process.kill(pids().at(-1)!, "SIGTERM");
    await waitFor(() => pids().length === expectedLaunches && service.status().status === "ready" ? true : undefined, "Ovis did not restart");
  };
  await cycle(2);
  assert.equal(service.status().restarts, 1);
  now += 59_999;
  assert.equal(service.status().restarts, 1);
  await cycle(3);
  assert.equal(service.status().restarts, 2);
  now += 60_000;
  await cycle(4); // The supervisor, not a status read, resets the spent budget.
  assert.equal(service.status().restarts, 1);
  now += 60_000;
  assert.equal(service.status().restarts, 0);
  assert.deepEqual(backoffs, [1000, 2000, 1000]);
});

test("ordinary Ovis health cannot publish an upstream; unconsumed handoffs are removed on failure and close", { timeout: 12_000 }, async (t) => {
  const f = image(t);
  mkdirSync(f.state, { mode: 0o700 });
  mkdirSync(f.ovisState, { mode: 0o700 });
  writeFileSync(join(f.ovisState, "ignore-proof"), "");
  const service = launchFrontend(loadFrontendConfig({ ...f.env, HERDGATE_FRONTEND_LOCAL_LOGIN: "0" }), { readyTimeoutMs: 300, waitBackoff: async () => {} });
  t.after(() => service.close());
  await service.ready;
  assert.equal(service.status().status, "degraded");
  assert.equal((await fetch(`${service.status().address}/api/echo`)).status, 502);
  await service.close();
  assert.deepEqual(readdirSync(f.state).filter(name => name.startsWith(".proxy-handoff-")), []);

  // Cancel a second boot while it still has an unconsumed handoff.
  const cancelled = launchFrontend(loadFrontendConfig(f.env));
  t.after(() => cancelled.close());
  const rejected = assert.rejects(cancelled.ready, /stopped before startup/);
  assert.equal(readdirSync(f.state).filter(name => name.startsWith(".proxy-handoff-")).length, 1);
  await cancelled.close();
  await rejected;
  assert.deepEqual(readdirSync(f.state).filter(name => name.startsWith(".proxy-handoff-")), []);
});

test("supervisor does not use a pre-existing process answering health on the configured port", { timeout: 12_000 }, async (t) => {
  const f = image(t);
  let calls = 0;
  const unrelated = createServer((_req, res) => { calls++; res.end('{"ok":true}'); });
  unrelated.listen(0, "127.0.0.1");
  await once(unrelated, "listening");
  t.after(() => unrelated.close());
  const service = await startFrontend(loadFrontendConfig({ ...f.env, HERDGATE_FRONTEND_OVIS_PORT: String((unrelated.address() as AddressInfo).port) }), {
    waitBackoff: async () => {},
  });
  t.after(() => service.close());
  assert.equal(service.status().status, "degraded");
  assert.equal(service.status().restarts, 5);
  assert.equal(calls, 0);
});

test("CLI preflight rejects missing Ovis source, build and Bun with actionable errors", (t) => {
  const f = image(t);
  const entry = join(f.ovis, "server/index.ts");
  const contents = readFileSync(entry);
  rmSync(entry);
  for (const [pattern, prepare] of [
    [/server\/index\.ts.*HERDGATE_FRONTEND_OVIS_DIR/i, () => {}],
    [/dist\/index\.html.*build/i, () => { writeFileSync(entry, contents); rmSync(join(f.ovis, "dist/index.html")); }],
    [/Bun.*HERDGATE_FRONTEND_BUN/i, () => { writeFileSync(join(f.ovis, "dist/index.html"), "<html></html>"); rmSync(f.bun); }],
  ] as const) {
    prepare();
    const result = f.run();
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.match(result.stderr, pattern);
    assert.equal(existsSync(f.state), false);
  }
});

test("CLI rejects control sockets with non-0600 mode or symbolic links", async (t) => {
  const f = image(t);
  mkdirSync(f.state, { mode: 0o700 });
  const actual = join(f.state, "actual.sock");
  let contacts = 0;
  const server = createControlServer((conn) => { contacts++; conn.destroy(); });
  server.listen(actual);
  await once(server, "listening");
  try {
    chmodSync(actual, 0o600);
    symlinkSync(actual, f.control);
    for (const verb of ["login", "status"]) {
      const result = f.run(verb);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /control socket.*0600/i);
    }
  } finally {
    rmSync(f.control);
    await new Promise<void>((resolve) => { server.close(() => resolve()); });
  }
  const wrongMode = createControlServer((conn) => { contacts++; conn.destroy(); });
  wrongMode.listen(f.control);
  await once(wrongMode, "listening");
  try {
    for (const mode of [0o400, 0o660]) {
      chmodSync(f.control, mode);
      for (const verb of ["login", "status"]) {
        const result = f.run(verb);
        assert.equal(result.status, 1);
        assert.match(result.stderr, /control socket.*0600/i);
      }
    }
    assert.equal(contacts, 0);
  } finally { await new Promise<void>((resolve) => { wrongMode.close(() => resolve()); }); }
});

for (const stop of ["SIGTERM", "SIGINT", "watchdog"] as const) {
  test(`foreground CLI and private control socket clean up on ${stop}`, { timeout: 20_000 }, async (t) => {
    const f = image(t);
    assert.deepEqual(JSON.parse(f.run("status").stdout), { status: "stopped" });
    const daemon = spawn(process.execPath, [cli, "frontend"], { env: f.env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    daemon.stdout.setEncoding("utf8").on("data", (chunk: string) => { out += chunk; });
    daemon.stderr.resume();
    t.after(async () => {
      if (daemon.exitCode === null && daemon.signalCode === null) {
        const exit = waitExit(daemon);
        daemon.kill("SIGTERM");
        await exit;
      }
    });
    const origin = await waitFor(() => /http:\/\/127\.0\.0\.1:\d+/.exec(out)?.[0], "foreground proxy did not announce its port");
    assert.equal(statSync(f.state).mode & 0o777, 0o700);
    assert.equal(statSync(f.control).mode & 0o777, 0o600);
    const status = f.run("status");
    assert.equal(status.status, 0);
    assert.equal(JSON.parse(status.stdout).status, "ready");
    assert.equal(JSON.parse(status.stdout).address, origin);
    assert.equal(JSON.parse(status.stdout).sessions, 0);
    const login = f.run("login");
    assert.equal(login.status, 0);
    const code = /[0-9a-f]{64}/.exec(login.stdout)?.[0];
    assert.ok(code, "CLI returned a one-time code");
    assert.equal(login.stderr.length, 0);
    const response = await fetch(`${origin}/herdgate/login`, {
      method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ code }),
    });
    assert.equal(response.status, 200);
    await response.arrayBuffer();
    assert.equal(JSON.parse(f.run("status").stdout).sessions, 1);
    const exit = waitExit(daemon);
    if (stop === "watchdog") rmSync(f.control);
    else daemon.kill(stop);
    assert.deepEqual(await exit, [stop === "watchdog" ? 1 : 0, null]);
    assert.equal(existsSync(f.control), false);
    const childPid = JSON.parse(readFileSync(f.runs, "utf8").trim()).pid;
    assert.throws(() => process.kill(childPid, 0), { code: "ESRCH" });
    await assert.rejects(fetch(`${origin}/herdgate/health`, { signal: AbortSignal.timeout(2_000) }));
  });
}
