import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { loadFrontendConfig, startFrontend } from "../src/frontend/supervisor.ts";

const cli = new URL("../bin/herdgate.mjs", import.meta.url).pathname;
const revision = "a".repeat(40);

function image(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "hg-f2b-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bun = join(root, "bun");
  const ovis = join(root, "ovis");
  const state = join(root, "state");
  const control = join(state, "control.sock");
  const runs = join(state, "runs");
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
  writeFileSync(bun, `#!/bin/sh\n[ "$#" = 2 ] && [ "$1" = --no-env-file ] && [ "$2" = server/index.ts ] || exit 97\nexec ${JSON.stringify(process.execPath)} "$2"\n`, { mode: 0o700 });
  writeFileSync(join(ovis, "server/index.ts"), `
import { createServer } from "node:http";
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const env = process.env;
appendFileSync(join(env.OVIS_STATE_DIR, "runs"), JSON.stringify({ pid: process.pid,
  keys: Object.keys(env).filter(k => k !== "PWD").sort(), cwd: process.cwd(),
  state: env.OVIS_STATE_DIR, revision: env.OVIS_REVISION, host: env.HOST, telemetry: env.OVIS_TELEMETRY,
  dnt: env.DO_NOT_TRACK, secretShape: /^[a-f0-9]{64}$/.test(env["x-herdgate"] ?? ""), herdr: env.HERDR_SOCKET,
}) + "\\n");
if (existsSync(join(env.OVIS_STATE_DIR, "crash"))) process.exit(3);
const server = createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(req.url === "/api/health" ? {ok: true} : {match: req.headers["x-herdgate-proxy"] === env["x-herdgate"]}));
});
server.listen(Number(env.PORT), env.HOST, () => console.log("Ovis listening on http://127.0.0.1:" + server.address().port));
`);
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "frontend", ...args], { env, encoding: "utf8", timeout: 5_000 });
  return { env, run, control, runs, state, bun, ovis };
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
  const service = await startFrontend(loadFrontendConfig({ ...f.env, HERDGATE_FRONTEND_LOCAL_LOGIN: "0" }), {
    waitBackoff: async (ms) => { backoffs.push(ms); },
  });
  t.after(() => service.close());
  const origin = new URL(service.origin);
  assert.equal(origin.hostname, "127.0.0.1");
  assert.equal(service.status().status, "ready");
  const runs = () => readFileSync(f.runs, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const [child] = runs();
  assert.deepEqual(child.keys, ["DO_NOT_TRACK", "HERDR_SOCKET", "HOME", "HOST", "LANG", "OVIS_REVISION", "OVIS_STATE_DIR", "OVIS_TELEMETRY",
    "PATH", "PORT", "TMPDIR", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_RUNTIME_DIR", "XDG_STATE_HOME", "x-herdgate"].sort());
  assert.equal(child.cwd, f.ovis);
  assert.equal(child.state, f.state);
  assert.equal(child.revision, revision);
  assert.equal(child.host, "127.0.0.1");
  assert.equal(child.telemetry, "off");
  assert.equal(child.dnt, "1");
  assert.equal(child.herdr, f.env.HERDR_SOCKET);
  assert.equal(child.secretShape, true);
  const match = await fetch(`${origin}api/echo`, { signal: AbortSignal.timeout(5_000) });
  assert.deepEqual(await match.json(), { match: true });
  writeFileSync(join(f.state, "crash"), "");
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
  assert.equal((await fetch(`${origin}api/echo`)).status, 502);
  assert.equal(/\b[a-f0-9]{64}\b/.test(JSON.stringify(status)), false);
  await service.close();
  for (const { pid } of runs()) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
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
    chmodSync(f.control, 0o400);
    const denied = f.run("login");
    assert.equal(denied.status, 1);
    assert.match(denied.stderr, /control socket.*0600/i);
    assert.equal(f.run("status").status, 1);
    chmodSync(f.control, 0o600);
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
