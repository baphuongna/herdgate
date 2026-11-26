import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { constants } from "node:fs";
import { accessSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { request, type IncomingMessage } from "node:http";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { PROXY_SECRET_ENV } from "../src/frontend/config.ts";
import { loadFrontendConfig, startFrontend } from "../src/frontend/supervisor.ts";

// P1 (docs/specs/2026-11-26-ovis-full-fork.md sections 3.3 and 6): the pinned Ovis server lets a request in on
// Herdgate's proxy alone, from loopback, when x-herdgate-proxy equals the per-boot secret the supervisor put in the
// environment, with the role x-herdgate-access names; every other credential Ovis knows gives way to it.
const image = join(fileURLToPath(new URL("../frontend/ovis/", import.meta.url)), "server", "access.ts");
const ovis = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR;
const bun = process.env.HERDGATE_FRONTEND_TEST_BUN || process.env.HERDGATE_FRONTEND_BUN || join(process.env.HOME ?? "", ".cache", "herdgate-console-toolchain", "bun-bin", "bun");
const SECRET_ENV = PROXY_SECRET_ENV; // the one name the supervisor's allowlist passes the secret under (src/frontend/config.ts)
const PROXY_HEADER = "x-herdgate-proxy"; // src/frontend/forward.ts overwrites both of these on every forwarded request
const ACCESS_HEADER = "x-herdgate-access";

type Json = Record<string, unknown>;

/** Upstream server/access.test.ts `base`: every field of AccessInput as the pin declares it. */
const BASE = { loopback: true, forwarded: false, funnel: false, tailscaleLogin: null, forwardedFor: "100.64.0.9", host: null, tokenMatched: false, device: null,
  owner: null, tagged: false, soleLogin: null, dnsName: null, tailnetIp: null, serveOnly: false, tokenConfigured: false, gated: false };

// The pinned server/access.ts is loaded by the pinned Bun, once per startup environment. Never `bun test`: the
// image's bunfig preloads scripts/test-herdr.ts, which would start a session `ovis-test`. HERDR_TEST_MODE=unit is
// set besides, as upstream's own unit runs set it.
const PROBE = `
import * as access from ${JSON.stringify(pathToFileURL(image).href)};
const ask = JSON.parse(await new Response(Bun.stdin.stream()).text());
console.log(JSON.stringify({
  secretLeftInEnv: process.env[${JSON.stringify(SECRET_ENV)}] !== undefined,
  proof: ask.proof.map((one) => access.herdgateProof({ loopback: one.loopback, headers: new Headers(one.headers) }) ?? null),
  decide: ask.decide.map((one) => access.decideAccess(one)),
  machine: access.decideMachineAccess(ask.machine),
}));
`;

function probe(t: TestContext, secret: string | undefined, ask: Json) {
  const dir = mkdtempSync(join(tmpdir(), "hg-f2c-unit-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = join(dir, "probe.ts");
  writeFileSync(script, PROBE, { mode: 0o600 });
  const home = join(dir, "home");
  mkdirSync(home, { mode: 0o700 });
  const env: Record<string, string> = { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, TMPDIR: dir, HERDR_TEST_MODE: "unit" };
  if (secret !== undefined) env[SECRET_ENV] = secret; // synthetic for this run; never printed
  const run = spawnSync(bun, ["--no-env-file", script], { cwd: dir, env, input: JSON.stringify(ask), encoding: "utf8", timeout: 30_000 });
  assert.equal(run.status, 0, run.stderr.slice(0, 2_000));
  return JSON.parse(run.stdout) as { secretLeftInEnv: boolean; proof: unknown[]; decide: unknown[]; machine: unknown };
}

const headers = (secret: string, role?: string) => ({ [PROXY_HEADER]: secret, ...(role === undefined ? {} : { [ACCESS_HEADER]: role }) });

test("frontend access (unit): decideAccess puts a proven Herdgate proxy before every Ovis credential", { skip: bunAvailable(), timeout: 60_000 }, async (t) => {
  const secret = `unit-${randomBytes(16).toString("hex")}`;
  const watch = { role: "watch" };
  const drive = { role: "drive" };
  const device = { id: "a".repeat(16), role: "drive", created_at: "1970-01-01T00:00:00.000Z" };
  const relayPeer = { ...device, role: "watch" };
  const portal = { proven: true, user: "someone@example.com", auth: "oidc", role: "drive" };
  const over = (...parts: Json[]): Json => ({ ...BASE, ...Object.assign({}, ...parts) as Json });
  const run = probe(t, secret, {
    proof: [
      { loopback: true, headers: headers(secret, "watch") },
      { loopback: true, headers: headers(secret, "drive") },
      { loopback: false, headers: headers(secret, "watch") },
      { loopback: true, headers: headers(`${secret}-wrong`, "watch") },
      { loopback: true, headers: headers(secret) },
      { loopback: true, headers: { [ACCESS_HEADER]: "watch" } },
      { loopback: true, headers: headers(secret, "owner") },
      { loopback: true, headers: headers(secret, "DRIVE") },
      { loopback: true, headers: headers(secret, "") },
      { loopback: true, headers: {} },
    ],
    decide: [
      over({ herdgate: watch }),
      over({ herdgate: drive }),
      over({ herdgate: watch, tokenMatched: true }),
      over({ herdgate: watch, device }),
      over({ herdgate: watch, relayPeer }),
      over({ herdgate: watch, portal }),
      over({ herdgate: watch, forwarded: true, host: "app.example.com" }),
      over({ herdgate: drive, loopback: false, forwarded: true, host: "app.example.com", funnel: true }),
      over({ tokenMatched: true }),
      over(),
      over({ forwarded: true, host: "app.example.com" }),
      over({ tokenConfigured: true }),
    ],
    machine: { ownerSocket: false, host: "localhost", forwarded: false },
  });
  // read once as the module loads, and gone from the environment every spawned helper would inherit
  assert.equal(run.secretLeftInEnv, false);
  assert.deepEqual(run.proof, [watch, drive, null, null, null, null, null, null, null, null]);
  assert.deepEqual(run.decide, [
    { level: "full", via: "herdgate", role: "watch" },
    { level: "full", via: "herdgate", role: "drive" },
    { level: "full", via: "herdgate", role: "watch" }, // the token would have driven: the proxy's word stands
    { level: "full", via: "herdgate", role: "watch" }, // so over a paired device's cookie
    { level: "full", via: "herdgate", role: "watch" }, // and first, before a relay peer
    { level: "full", via: "herdgate", role: "watch" }, // and Portal's proven identity, which adds no `portal`
    { level: "full", via: "herdgate", role: "watch" }, // whatever the forwarding headers and the Host say
    { level: "full", via: "herdgate", role: "drive" },
    { level: "full", via: "token", role: "drive" }, // without the grant, upstream decides as it always did
    { level: "full", via: "local", role: "drive" },
    { level: "none", reason: "pairing_required" },
    { level: "none", reason: "token_required" },
  ]);
  assert.deepEqual(run.machine, { level: "none", reason: "pairing_required" }); // decideMachineAccess is not asked
});

test("frontend access (unit): without a well-formed secret at startup the proxy headers prove nothing", { skip: bunAvailable(), timeout: 60_000 }, async (t) => {
  const presented = `unit-${randomBytes(16).toString("hex")}`;
  const proof = [{ loopback: true, headers: headers(presented, "drive") }, { loopback: true, headers: headers(presented, "watch") }];
  for (const [label, secret] of [["absent", undefined], ["empty", ""], ["blank", "   "], ["too short", "unit-short"], ["a space inside", `unit ${"x".repeat(20)}`]] as const) {
    const run = probe(t, secret, { proof, decide: [], machine: { ownerSocket: true, host: "localhost", forwarded: false } });
    assert.equal(run.secretLeftInEnv, false, label);
    assert.deepEqual(run.proof, [null, null], label);
    assert.deepEqual(run.machine, { level: "full", via: "local", role: "drive" }, label);
  }
});

function bunAvailable() {
  try { accessSync(bun, constants.X_OK); return false; } catch { return `pinned Bun is not executable at ${bun}; set HERDGATE_FRONTEND_TEST_BUN`; }
}

// ---------------------------------------------------------------------------------------------
// Integration (opt-in): the real supervisor, proxy and patched Ovis, on a Herdr of this test's own. The recipe is
// scripts/own-herdr.ts, scripts/check.ts `isolate()` and scripts/test-herdr.ts: config, state and HOME of its own
// (XDG_CONFIG_HOME, XDG_STATE_HOME, HOME), a session of its own, an environment stripped of the Herdr this test may
// run inside (HERDR_*, OMO_*, SENPI_*, PI_*), and `herdr --session <name> server stop` at the end. Those are Bun
// files; this is Node, so the recipe is written out here.
const SESSION = "herdgate-f2c-test";
const publicHost = "f2c.example.test"; // never resolved: the proxy is reached on 127.0.0.1 and told the authority by Host

interface Proc { pid: number; ppid: number; cmd: string }
function procTable(): Proc[] {
  const found: Proc[] = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      found.push({ pid: Number(entry), ppid: Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]), cmd: readFileSync(`/proc/${entry}/cmdline`, "utf8").replaceAll("\0", " ").trim() });
    } catch { /* it ended between the two reads */ }
  }
  return found;
}
/** The children, grandchildren and so on of one process, nearest first. */
function family(pid: number, table = procTable()): Proc[] {
  const found: Proc[] = [];
  let frontier = [pid];
  for (let depth = 0; frontier.length && depth < 8; depth++) {
    frontier = table.filter((proc) => frontier.includes(proc.ppid)).map((proc) => proc.pid);
    found.push(...table.filter((proc) => frontier.includes(proc.pid)));
  }
  return found;
}
function alive(pid: number) {
  try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code !== "ESRCH"; }
}
/** Whether a same-user process was started with the named variable: presence only, the value is never taken out. */
function carries(pid: number, name: string) {
  try { return readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").some((entry) => entry.startsWith(`${name}=`)); } catch { return null; }
}
/** One named variable of a process's environment; for the test's own paths, never for anything private. */
function carried(pid: number, name: string) {
  try {
    const entry = readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").find((one) => one.startsWith(`${name}=`));
    return entry === undefined ? null : entry.slice(name.length + 1);
  } catch { return null; }
}
function end(pid: number, signal: NodeJS.Signals) {
  try { process.kill(pid, signal); return true; } catch { return false; }
}
function listeningPorts(pid: number) {
  const ports = new Set<number>();
  for (const line of spawnSync("ss", ["-ltnpH"], { encoding: "utf8" }).stdout.split("\n")) {
    const local = line.includes(`pid=${pid},`) ? /\s(?:\d+\.\d+\.\d+\.\d+|\[[0-9a-f:]+\]):(\d+)\s/.exec(line) : null;
    if (local) ports.add(Number(local[1]));
  }
  return [...ports].sort((a, b) => a - b);
}
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** A bounded wait whose timer does not outlive the wait (a bare race would keep the runner alive for the whole timeout). */
async function within<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<undefined>((done) => { timer = setTimeout(() => done(undefined), ms); })]);
  } finally {
    clearTimeout(timer);
  }
}
function answers(socket: string) {
  return new Promise<boolean>((done) => {
    const client = connect(socket);
    client.once("connect", () => { client.destroy(); done(true); });
    client.once("error", () => done(false));
    client.setTimeout(1_000, () => { client.destroy(); done(false); });
  });
}
function connects(port: number) {
  return new Promise<boolean>((done) => {
    const client = connect(port, "127.0.0.1");
    client.once("connect", () => { client.destroy(); done(true); });
    client.once("error", () => done(false));
    client.setTimeout(2_000, () => { client.destroy(); done(false); });
  });
}

async function privateHerdr(t: TestContext) {
  assert.notEqual(process.env.HERDR_TEST_LIVE, "1", "HERDR_TEST_LIVE=1 would run this test in the herdr you work in");
  const root = mkdtempSync(join(tmpdir(), "hg-f2c-"));
  for (const subdir of ["home", "config", "state", "tmp"]) mkdirSync(join(root, subdir), { recursive: true, mode: 0o700 });
  // scripts/disposable-config.ts: what lets Ovis write to herdr's per-user plugin registry: this run's config folder, named and marked
  writeFileSync(join(root, "config", ".ovis-check-run"), "", { mode: 0o600 });
  // scripts/test-shell.ts testShellEnv(): a bash that reads none of the user's startup files
  writeFileSync(join(root, "test-bash"), '#!/bin/sh\nunset BASH_ENV ENV\nn=$#\nwhile [ "$n" -gt 0 ]; do a=$1; shift; n=$((n - 1)); case "$a" in -l|--login) ;; *) set -- "$@" "$a" ;; esac; done\nexec /bin/bash --noprofile --norc "$@"\n', { mode: 0o700 });
  // scripts/test-herdr.ts: an empty ZDOTDIR, and a stand-in for a CLI no test means to run for real
  const zdotdir = join(root, "config", "zdotdir");
  mkdirSync(zdotdir, { recursive: true, mode: 0o700 });
  writeFileSync(join(zdotdir, ".zshrc"), "");
  const standIns = join(root, "agent-stand-ins");
  mkdirSync(standIns, { mode: 0o700 });
  writeFileSync(join(standIns, "muse"), "#!/bin/sh\nexit 127\n", { mode: 0o755 });
  const socket = join(root, "config", "herdr", "sessions", SESSION, "herdr.sock");
  assert.ok(socket.length <= 100, "the session's socket path must fit a unix socket address");
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && !/^(HERDR|OMO|SENPI|PI)_/.test(name)) env[name] = value;
  }
  Object.assign(env, {
    HOME: join(root, "home"), TMPDIR: join(root, "tmp"), XDG_CONFIG_HOME: join(root, "config"), XDG_STATE_HOME: join(root, "state"),
    HERDR_TEST_DISPOSABLE_CONFIG: join(root, "config"), HERDR_TEST_SESSION: SESSION, HERDR_SOCKET: socket,
    SHELL: join(root, "test-bash"), ZDOTDIR: zdotdir, LANGUAGE: "en_US:en", PATH: `${standIns}:${env.PATH ?? ""}`,
  });
  const leftover = procTable().find((proc) => /herdr --session herdgate-f2c-test server$/.test(proc.cmd));
  assert.equal(leftover, undefined, `a herdr server of an earlier run is still running (pid ${leftover?.pid})`);
  const cli = (args: string[], json = true) => {
    const run = spawnSync("herdr", ["--session", SESSION, ...args], { env, encoding: "utf8", timeout: 15_000 });
    assert.equal(run.status, 0, `herdr ${args.join(" ")} failed: ${run.stderr.slice(0, 500)}`);
    return json ? JSON.parse(run.stdout) : run.stdout;
  };
  let server: ChildProcess | undefined;
  const stop = async () => {
    if (!server) return;
    const child = server;
    const pid = child.pid!;
    server = undefined;
    // the child stays a zombie until this loop takes its exit: waited for, never assumed from the CLI's exit code
    const exited = once(child, "exit").then(() => true, () => true);
    const run = spawnSync("herdr", ["--session", SESSION, "server", "stop"], { env, encoding: "utf8", timeout: 15_000 });
    await within(exited, 10_000);
    // what is left is this run's own (its socket and config are under this run's folder), so it is ended by pid:
    // the child that was started, and any process of that session started with this run's config
    const owned = [pid, ...procTable().filter((proc) => proc.cmd.endsWith(`herdr --session ${SESSION} server`) && carried(proc.pid, "XDG_CONFIG_HOME") === env.XDG_CONFIG_HOME).map((proc) => proc.pid)];
    if (owned.some(alive) || await answers(socket)) {
      for (const one of owned) end(one, "SIGTERM");
      await within(exited, 5_000);
      for (const one of owned) end(one, "SIGKILL");
      for (const deadline = Date.now() + 3_000; Date.now() < deadline && owned.some(alive);) await sleep(50);
    }
    assert.ok(!(await answers(socket)) && !owned.some(alive), `the owned herdr session ${SESSION} did not stop (server stop exit ${run.status}, pids ${owned.join(",")})`);
  };
  t.after(async () => { await stop(); rmSync(root, { recursive: true, force: true }); });
  assert.match(String(cli(["status", "server"], false)), /status: not running/);
  server = spawn("herdr", ["--session", SESSION, "server"], { env, stdio: ["ignore", "ignore", "ignore"] });
  t.after(() => server?.kill("SIGKILL"));
  for (const deadline = Date.now() + 15_000; !(await answers(socket));) {
    assert.ok(Date.now() < deadline && server.exitCode === null, `the owned herdr session ${SESSION} did not start`);
    await sleep(100);
  }
  // before anything is created: the CLI itself says which socket it answers from
  assert.ok(String(cli(["status", "server"], false)).includes(`socket: ${socket}`), "the CLI must answer from the owned session's socket");
  const snapshot = () => (cli(["api", "snapshot"]) as { result: { snapshot: Json } }).result.snapshot;
  return { socket, env, root, cli, snapshot, stop, pid: server.pid! };
}

function hit(port: number, path: string, headers: Record<string, string>, method = "GET", body?: string) {
  return new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method, agent: false,
      headers: body === undefined ? headers : { ...headers, "content-length": String(Buffer.byteLength(body)) } }, (res: IncomingMessage) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.once("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.setTimeout(8_000, () => req.destroy(new Error("request timed out")));
    req.once("error", reject);
    req.end(body);
  });
}
function cookieOf(response: Awaited<ReturnType<typeof hit>>) {
  const issued = response.headers["set-cookie"];
  const pairs = (Array.isArray(issued) ? issued : []).map((line: string) => line.split(";", 1)[0]);
  assert.ok(pairs.length && pairs.every(Boolean), "a session cookie was issued");
  return pairs.join("; ");
}
const authOf = (response: Awaited<ReturnType<typeof hit>>) => {
  assert.equal(response.status, 200, `health answered ${response.status}`);
  return (JSON.parse(response.body) as { auth: Json; security?: Json }).auth;
};

/** Frames in arrival order. `next` takes the first frame that passes, so a refusal is read before anything after it. */
function socket(t: TestContext, url: string, headers: Record<string, string>) {
  const ws = new WebSocket(url, { headers, handshakeTimeout: 5_000 });
  type Frame = { type: string } & Json;
  const queue: Frame[] = [];
  const waiting: { test: (frame: Frame) => boolean; resolve: (frame: Frame) => void; timer: NodeJS.Timeout }[] = [];
  let closed: (reason: Error) => void = () => {};
  const failure = new Promise<never>((_, reject) => { closed = reject; });
  ws.on("message", (data) => {
    const frame = JSON.parse(String(data)) as Frame;
    const at = waiting.findIndex((one) => one.test(frame));
    if (at < 0) queue.push(frame);
    else { const [one] = waiting.splice(at, 1); clearTimeout(one.timer); one.resolve(frame); }
  });
  ws.on("error", () => closed(new Error("Ovis's socket failed")));
  ws.on("close", (code) => closed(new Error(`Ovis closed the socket (${code})`)));
  const next = (test: (frame: Frame) => boolean, what: string): Promise<Frame> => {
    const at = queue.findIndex(test);
    if (at >= 0) return Promise.resolve(queue.splice(at, 1)[0]!);
    return Promise.race([failure, new Promise<Frame>((resolve) => {
      waiting.push({ test, resolve, timer: setTimeout(() => {
        const index = waiting.findIndex((one) => one.resolve === resolve);
        if (index >= 0) waiting.splice(index, 1);
        resolve({ type: `timeout: no ${what} frame arrived` });
      }, 15_000) });
    })]);
  };
  const send = (frame: Json) => new Promise<void>((resolve, reject) => ws.send(JSON.stringify(frame), (error) => error ? reject(error) : resolve()));
  t.after(() => ws.terminate());
  return { next, send, opened: once(ws, "open").then(() => undefined), close: () => ws.terminate() };
}

test("frontend access (integration): through the proxy the grant is Herdgate's, watch is enforced by Ovis, and no helper inherits the secret", {
  skip: ovis && bun ? false : "requires HERDGATE_FRONTEND_TEST_OVIS_DIR and HERDGATE_FRONTEND_TEST_BUN (patched, built Ovis image and pinned Bun)",
  timeout: 180_000,
}, async (t) => {
  const herdr = await privateHerdr(t);
  const cwd = join(herdr.root, "cwd");
  mkdirSync(cwd, { mode: 0o700 });
  const created = herdr.cli(["workspace", "create", "--cwd", cwd, "--label", "f2c-access", "--no-focus"]) as { result: { workspace: { workspace_id: string }; root_pane: { pane_id: string } } };
  const workspaceId = created.result.workspace.workspace_id;
  const paneId = created.result.root_pane.pane_id;
  const evidence: Json = { session: SESSION, herdrServerPid: herdr.pid, herdrProtocol: herdr.snapshot().protocol, launches: [] };

  async function launch(role: "watch" | "drive", withPublicHost: boolean) {
    const config = loadFrontendConfig({
      PATH: process.env.PATH, HOME: herdr.env.HOME, TMPDIR: herdr.env.TMPDIR, LANG: process.env.LANG,
      XDG_CONFIG_HOME: herdr.env.XDG_CONFIG_HOME, XDG_STATE_HOME: herdr.env.XDG_STATE_HOME, HERDR_SOCKET: herdr.socket,
      HERDGATE_FRONTEND_BUN: bun, HERDGATE_FRONTEND_OVIS_DIR: ovis, HERDGATE_FRONTEND_STATE_DIR: join(herdr.root, "frontend"),
      HERDGATE_FRONTEND_PORT: "0", HERDGATE_FRONTEND_OVIS_PORT: "0", HERDGATE_FRONTEND_ROLE: role,
      ...(withPublicHost ? { HERDGATE_FRONTEND_PUBLIC_HOST: publicHost } : {}),
    });
    const service = await startFrontend(config, { readyTimeoutMs: 20_000, waitBackoff: async () => {} });
    t.after(() => service.close());
    // the Bun that runs Ovis is this test's own child, recorded by its pid: never a shell's $!
    const child = procTable().find((proc) => proc.ppid === process.pid && /server\/index\.ts$/.test(proc.cmd));
    assert.ok(child, "the supervisor started Ovis as a child of this test");
    const ports = listeningPorts(child.pid);
    assert.equal(ports.length, 1, "Ovis listens on exactly one TCP port");
    return { service, bunPid: child.pid, ovisPort: ports[0]!, proxyPort: Number(new URL(service.origin).port) };
  }
  type Run = Awaited<ReturnType<typeof launch>>;
  async function closed(run: Run, helpers: number[]) {
    await run.service.close();
    for (const deadline = Date.now() + 8_000; Date.now() < deadline && [run.bunPid, ...helpers].some(alive);) await sleep(100);
    const measured: Json = {
      ovisPort: run.ovisPort, proxyPort: run.proxyPort, bunPid: run.bunPid, bunAlive: alive(run.bunPid), listeningAfterClose: listeningPorts(run.bunPid),
      helperPids: helpers, helpersAlive: helpers.filter(alive),
      // the Herdr of this test is meant to outlive one launch; everything else parented by the test is Ovis's
      childrenLeft: procTable().filter((proc) => proc.ppid === process.pid && proc.pid !== herdr.pid).map((proc) => proc.pid),
      ovisPortConnectable: await connects(run.ovisPort), proxyPortConnectable: await connects(run.proxyPort),
    };
    const listening = measured.listeningAfterClose as unknown[];
    assert.equal(listening.length ?? 0, 0, "Ovis's port is closed after close()");
    assert.deepEqual([measured.bunAlive, measured.helpersAlive, measured.childrenLeft], [false, [], []], "Ovis and every helper ended after close()");
    assert.equal(measured.ovisPortConnectable, false);
    assert.equal(measured.proxyPortConnectable, false);
    return measured;
  }
  /**
   * (e) what Ovis and everything it started for the attachment carry, by presence only. The PTY host is the helper
   * every terminal, agent and shell is started from (server/pty/session.ts copies process.env into it): it must
   * carry nothing. What else Ovis starts beside an attachment is recorded with it, kind by kind.
   */
  function inheritance(run: Run) {
    const kindOf = (cmd: string) => /pty-host\.mjs/.test(cmd) ? "node-pty-host" : /ovis-pty-sidecar/.test(cmd) ? "rust-pty-host"
      : /terminal attach/.test(cmd) ? "herdr-attach" : /(^|\/)(ps|lsof|ss|tailscale|git)( |$)/.exec(cmd)?.[2] ?? "other";
    const rows = family(run.bunPid).map((proc) => ({ pid: proc.pid, kind: kindOf(proc.cmd), carries: carries(proc.pid, SECRET_ENV) }));
    const pty = rows.filter((row) => row.kind.endsWith("pty-host") || row.kind === "herdr-attach");
    assert.ok(pty.some((row) => row.kind.endsWith("pty-host")), "an attachment started a PTY host");
    assert.equal(carries(run.bunPid, SECRET_ENV), true, "Ovis itself was started with the secret");
    assert.deepEqual(pty.map((row) => [row.kind, row.carries]), pty.map((row) => [row.kind, false]), "the PTY host and what it starts carry no secret");
    return { helpers: rows.map((row) => row.pid), kinds: rows.map((row) => row.kind), carries: rows.map((row) => row.carries),
      ptyHelpers: pty.length, otherHelpersCarryingSecret: rows.filter((row) => !pty.includes(row) && row.carries === true).map((row) => row.kind) };
  }

  try {
    // watch, with a public authority configured
    const watch = await launch("watch", true);
    assert.equal(authOf(await hit(watch.proxyPort, "/api/health", {})).via, "herdgate"); // (a)
    assert.equal(authOf(await hit(watch.proxyPort, "/api/health", {})).role, "watch");
    // (b) the public authority on loopback: Host and Origin as a browser sends them there. The proxy's own
    // x-forwarded-proto: https is a forwarding header to upstream, which by itself would only pair this request.
    const login = await hit(watch.proxyPort, "/herdgate/login", { host: publicHost, origin: `https://${publicHost}`, "content-type": "application/json" }, "POST",
      JSON.stringify({ code: watch.service.issueLoginCode() }));
    assert.equal(login.status, 200);
    const publicHealth = await hit(watch.proxyPort, "/api/health", { host: publicHost, cookie: cookieOf(login) });
    assert.equal(authOf(publicHealth).via, "herdgate");
    assert.equal(authOf(publicHealth).role, "watch");
    assert.equal((JSON.parse(publicHealth.body) as { security: Json }).security.observed_ingress, "proxy", "upstream saw a forwarded request");
    // (c) straight to Ovis, role header and all, with a secret that is not the one it started with: upstream's own verdict
    const direct = await hit(watch.ovisPort, "/api/health", headers(`wrong-${randomBytes(12).toString("hex")}`, "watch"));
    assert.equal(authOf(direct).via, "local");
    assert.equal(authOf(direct).role, "drive");
    const bare = await hit(watch.ovisPort, "/api/health", { [ACCESS_HEADER]: "watch" });
    assert.equal(authOf(bare).via, "local");
    // (d) the page's own WebSocket, through the proxy, asking to drive: Ovis keeps it an observer
    const page = await hit(watch.proxyPort, "/", { accept: "text/html,application/xhtml+xml", "sec-fetch-mode": "navigate" });
    assert.equal(page.status, 200);
    const ws = socket(t, `ws://127.0.0.1:${watch.proxyPort}/ws`, { origin: `http://127.0.0.1:${watch.proxyPort}`, cookie: cookieOf(page) });
    await ws.opened;
    await ws.send({ type: "role", mode: "interact" });
    assert.equal((await ws.next((frame) => frame.type === "role-ack", "role-ack")).mode, "observe");
    await ws.send({ type: "attach", pane_id: paneId, cols: 80, rows: 24 });
    const ready = await ws.next((frame) => frame.type === "input-ready" && frame.pane_id === paneId, "input-ready");
    assert.notEqual(ready.ready, false);
    const watched = inheritance(watch); // (e)
    const refused = (frame: { type: string } & Json, code: string) => frame.type === "error" && frame.code === code;
    await ws.send({ type: "keys", pane_id: paneId, keys: ["Enter"] });
    assert.ok(refused(await ws.next((frame) => ["error", "input-result"].includes(frame.type), "refusal of keys"), "read_only"), "keys");
    await ws.send({ type: "input", pane_id: paneId, text: "typed by the test", id: 41 });
    assert.ok(refused(await ws.next((frame) => ["error", "input-result"].includes(frame.type), "refusal of input"), "read_only"), "input");
    const receipt = await ws.next((frame) => ["error", "input-result"].includes(frame.type), "input-result");
    assert.deepEqual([receipt.type, receipt.id, receipt.pane_id, receipt.ok, receipt.code], ["input-result", 41, paneId, false, "read_only"]);
    ws.close();
    evidence.launches = [...(evidence.launches as Json[]), { role: "watch", publicHost, ...watched, afterClose: await closed(watch, watched.helpers) }];

    // drive on the loopback authority
    const drive = await launch("drive", false);
    const health = authOf(await hit(drive.proxyPort, "/api/health", {}));
    assert.deepEqual([health.via, health.role], ["herdgate", "drive"]); // (a)
    const shell = await hit(drive.proxyPort, "/", { accept: "text/html,application/xhtml+xml", "sec-fetch-mode": "navigate" });
    const driven = socket(t, `ws://127.0.0.1:${drive.proxyPort}/ws`, { origin: `http://127.0.0.1:${drive.proxyPort}`, cookie: cookieOf(shell) });
    await driven.opened;
    await driven.send({ type: "role", mode: "interact" });
    assert.equal((await driven.next((frame) => frame.type === "role-ack", "role-ack")).mode, "interact", "drive is asked to drive");
    await driven.send({ type: "attach", pane_id: paneId, cols: 80, rows: 24 });
    assert.notEqual((await driven.next((frame) => frame.type === "input-ready" && frame.pane_id === paneId, "input-ready")).ready, false);
    const drivenIn = inheritance(drive);
    driven.close();
    evidence.launches = [...(evidence.launches as Json[]), { role: "drive", ...drivenIn, afterClose: await closed(drive, drivenIn.helpers) }];
  } finally {
    herdr.cli(["workspace", "close", workspaceId]);
    assert.equal((herdr.snapshot() as { workspaces: { workspace_id: string }[] }).workspaces.some((one) => one.workspace_id === workspaceId), false, "the workspace is gone");
    t.diagnostic(`frontend-access evidence ${JSON.stringify(evidence)}`);
  }
});
