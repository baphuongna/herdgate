import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer as createHttpServer, request as httpRequest } from "node:http";
import { accessSync, constants, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test, { type TestContext } from "node:test";
import { USAGE_VENDORS_ENV, loadFrontendConfig } from "../src/frontend/config.ts";
import { FORK_MARKER, ForkRefusal, USAGE_VENDORS_LOCKED_CODE, herdgateForkAnswer, lockedUsagePath, lockedUsageReport, lockedUsageRoute, usageVendorsProfile } from "../frontend/ovis/server/fork.ts";

// F4b (docs/specs/2026-11-27-ovis-usage-vendors-lock.md): the Usage feature's vendor access is locked unless the operator
// turns it on. The setting is the operator's alone (E9), the fork server latches it once and refuses every vendor route
// before auth (E1–E3, E5), the unlocked lane keeps upstream behavior (E6), and the pristine lane never sees it (E7).
const image = fileURLToPath(new URL("../frontend/ovis/", import.meta.url));
const ovis = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR;
const bun = process.env.HERDGATE_FRONTEND_TEST_BUN || process.env.HERDGATE_FRONTEND_BUN || join(process.env.HOME ?? "", ".cache", "herdgate-console-toolchain", "bun-bin", "bun");
const fixtureModule = "../scripts/frontend/fixture-runtime.mjs";
const J: Record<string, string> = { "content-type": "application/json" };
const machine = { "x-herdr-machine": "1" };
type Json = Record<string, unknown>;

const LOCKED_PATHS = ["/api/usage/login", "/api/usage/login/prompt", "/api/usage/login/code", "/api/usage/login/cancel", "/api/usage/accounts", "/api/cliproxy", "/api/cliproxy/login", "/api/cliproxy/callback"] as const;
const RETIRED = ["/api/account", "/api/relay", "/api/devices", "/api/push", "/api/telemetry"] as const;
const PROVIDERS = ["claude", "codex", "cursor", "copilot", "grok", "antigravity", "opencode"] as const;
const METHODS = ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"] as const;

/** server/http.ts `jsonResponse`, as the pin spells it (the module itself loads under Bun alone). */
const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
const rules = { jsonResponse };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const secretOf = () => Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

function bunAvailable() {
  try { accessSync(bun, constants.X_OK); return false; } catch { return `pinned Bun is not executable at ${bun}; set HERDGATE_FRONTEND_TEST_BUN`; }
}

test("usage vendor profile: the marker is latched by the same rule as the fork marker, herdgate lane only", () => {
  assert.equal(usageVendorsProfile({ HERDGATE_FORK: FORK_MARKER }, "herdgate"), "locked");
  assert.equal(usageVendorsProfile({ HERDGATE_FORK: FORK_MARKER, HERDGATE_FORK_USAGE_VENDORS: "1" }, "herdgate"), "unlocked");
  // any other value, empty included, is a refused start — the same class as the fork marker itself
  for (const value of ["", "0", "on", "true", "1 ", " 1", "yes"]) {
    assert.throws(() => usageVendorsProfile({ HERDGATE_FORK: FORK_MARKER, HERDGATE_FORK_USAGE_VENDORS: value }, "herdgate"), (error: unknown) => {
      assert.ok(error instanceof ForkRefusal, "a ForkRefusal, the class the entry prints and exits on");
      assert.match(error.message, /HERDGATE_FORK_USAGE_VENDORS/);
      return true;
    }, value);
  }
  // the pristine test lane ignores the marker (E7): upstream behavior, whatever the environment carries
  for (const value of [undefined, "1", "junk"]) {
    const env: Record<string, string | undefined> = value === undefined ? {} : { HERDGATE_FORK_USAGE_VENDORS: value };
    assert.equal(usageVendorsProfile({ OVIS_FORK_TESTS_PRISTINE: "1", ...env }, "pristine"), "unlocked");
  }
});

test("usage vendor guard: the eight locked paths, every method, 403 usage_vendors_locked no-store; non-canonical 404 first", async () => {
  const ask = (method: string, path: string) => lockedUsageRoute(new Request(`http://127.0.0.1${path}`, { method }), path, "herdgate", true, rules)!;
  for (const path of LOCKED_PATHS) {
    assert.equal(lockedUsagePath(path), true, path);
    for (const method of METHODS) {
      const response = ask(method, path);
      assert.equal(response.status, 403, `${method} ${path}`);
      assert.equal(response.headers.get("cache-control"), "no-store", `${method} ${path}`);
      assert.equal(((JSON.parse(await response.text()) as Json).error as Json).code, USAGE_VENDORS_LOCKED_CODE, `${method} ${path}`);
    }
  }
  // what the lock does not hold: the usage report, the status line, unknown paths and neighbours
  for (const path of ["/api/usage", "/api/usage/statusline", "/api/cliproxyx", "/api/usage/logins", "/api/usage/loginx", "/api/usage/accounts/x", "/api/herdgate/fork", "/api/health", "/"]) {
    assert.equal(lockedUsagePath(path), false, path);
    assert.equal(lockedUsageRoute(new Request(`http://127.0.0.1${path}`), path, "herdgate", true, rules), null, path);
  }
  // a spelling that is no route is 404 not_found first, never a 403 (as under /api/ for the retired routes)
  for (const path of ["/api/usage/login/", "/api/usage/login//", "/api/usage/login%2F", "/api/cliproxy/", "/api/usage/accounts/"]) {
    const response = ask("GET", path);
    assert.equal(response.status, 404, path);
    assert.equal(((JSON.parse(await response.text()) as Json).error as Json).code, "not_found", path);
  }
  // unlocked, pristine or undecided: the guard stands aside (upstream behavior)
  for (const [lane, locked] of [["herdgate", false], ["pristine", true], ["pristine", false], [undefined, undefined], [undefined, true]] as const) {
    assert.equal(lockedUsageRoute(new Request("http://127.0.0.1/api/usage/login"), "/api/usage/login", lane, locked, rules), null, `${lane} ${locked}`);
  }
  // the locked report: the method rule upstream's, then { server_time, providers: [], vendors: "locked" }, no-store
  const report = lockedUsageReport(new Request("http://127.0.0.1/api/usage"), jsonResponse);
  assert.equal(report.status, 200);
  assert.equal(report.headers.get("cache-control"), "no-store");
  assert.deepEqual(Object.keys(JSON.parse(await report.text()) as Json).sort(), ["providers", "server_time", "vendors"]);
  const refused = lockedUsageReport(new Request("http://127.0.0.1/api/usage", { method: "POST" }), jsonResponse);
  assert.equal(refused.status, 405);
  assert.equal(refused.headers.get("allow"), "GET");
  // the fork-lane identity the app asks for: both values, no-store
  for (const [locked, expected] of [[true, "locked"], [false, "unlocked"]] as const) {
    const answer = herdgateForkAnswer(jsonResponse, locked);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("cache-control"), "no-store");
    assert.deepEqual(JSON.parse(await answer.text()), { fork: "herdgate", usage_vendors: expected });
  }
});

/** A lane decided by the environment, in a Bun of its own (the module latches, so one process is one lane). */
function lane(t: TestContext, env: Record<string, string | undefined>, script: string): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "hg-f4b-lane-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "lane.ts");
  writeFileSync(file, script, { mode: 0o600 });
  const home = join(dir, "home");
  mkdirSync(home, { mode: 0o700 });
  const run = spawnSync(bun, ["--no-env-file", file], { cwd: dir, env: { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, TMPDIR: dir, HERDR_TEST_MODE: "unit", ...env }, encoding: "utf8", timeout: 60_000 });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

test("usage vendor profile: the latch holds, and an injected Usage vendor service is a refused start only when locked (E3)", { skip: bunAvailable(), timeout: 120_000 }, (t) => {
  const script = `import { ForkRefusal, decideForkLane, forkEntry, usageVendorsLocked } from ${JSON.stringify(pathToFileURL(join(image, "server/fork.ts")).href)};
const options = JSON.parse(process.env.OPTS!);
try { console.log(JSON.stringify({ lane: forkEntry(options), locked: usageVendorsLocked() })); }
catch (error) { console.log(JSON.stringify({ refused: error instanceof ForkRefusal ? error.message : String(error) })); process.exitCode = 3; }`;
  const run = (env: Record<string, string | undefined>, options: Record<string, unknown>) => {
    const result = lane(t, { ...env, OPTS: JSON.stringify(options) }, script);
    assert.ok(result.status === 0 || result.status === 3, result.stderr);
    return JSON.parse(result.stdout.trim()) as { lane?: string; locked?: boolean; refused?: string };
  };
  const herdgate = { HERDGATE_FORK: FORK_MARKER };
  const base = { stateDir: "/nonexistent/state", hostname: "127.0.0.1", token: "t" };
  // E3: locked (the default), each of the three injected services is refused before anything is constructed
  for (const key of ["usage", "usageLogin", "cliProxy"] as const) {
    const answer = run(herdgate, { ...base, [key]: {} });
    assert.equal(answer.lane, undefined, key);
    assert.match(answer.refused ?? "", new RegExp(`^createServer\\(${key}\\) asks for a Usage vendor service, which the locked usage vendor setting does not allow: no server was started\\.$`), key);
  }
  // the refusal is the option's, not the lane's: without it the lane is decided and the lock latched
  assert.deepEqual(run(herdgate, base), { lane: "herdgate", locked: true });
  // unlocked: upstream injection stays allowed, exactly as upstream's own tests need it
  for (const key of ["usage", "usageLogin", "cliProxy"] as const) {
    assert.deepEqual(run({ ...herdgate, HERDGATE_FORK_USAGE_VENDORS: "1" }, { ...base, [key]: {} }), { lane: "herdgate", locked: false }, key);
  }
  // the pristine lane keeps them too, whatever the environment carries
  assert.deepEqual(run({ OVIS_FORK_TESTS_PRISTINE: "1", HERDGATE_FORK_USAGE_VENDORS: "1" }, { ...base, usage: {}, usageLogin: {}, cliProxy: {} }), { lane: "pristine", locked: false });
  // the latch: the markers cleared or set mid-run change neither the lane nor the lock
  const latched = lane(t, herdgate, `
import { decideForkLane, forkEntry, usageVendorsLocked } from ${JSON.stringify(pathToFileURL(join(image, "server/fork.ts")).href)};
const first = forkEntry({ stateDir: "/nonexistent/state" });
delete process.env["HERDGATE_FORK_USAGE_VENDORS"];
process.env["HERDGATE_FORK"] = "";
console.log(JSON.stringify({ lane: first, again: decideForkLane(process.env), locked: usageVendorsLocked() }));
`);
  assert.equal(latched.status, 0, latched.stderr);
  assert.deepEqual(JSON.parse(latched.stdout), { lane: "herdgate", again: "herdgate", locked: true });
  // an invalid marker value is a refused start, in a process of its own (the same class as the fork marker)
  for (const value of ["", "on", "0"]) {
    const refused = lane(t, { HERDGATE_FORK: FORK_MARKER, HERDGATE_FORK_USAGE_VENDORS: value }, `import { decideForkLane } from ${JSON.stringify(pathToFileURL(join(image, "server/fork.ts")).href)}; decideForkLane(process.env);`);
    assert.notEqual(refused.status, 0, value);
    assert.match(refused.stderr, /HERDGATE_FORK_USAGE_VENDORS/);
  }
});

test("usage vendor setting (E9): off by default, on puts exactly the marker in the child env, a stray manager env changes nothing, invalid refuses", () => {
  const env = { PATH: "/usr/bin:/bin", HOME: "/home/op", HERDGATE_FRONTEND_STATE_DIR: "/tmp/hg-f4b-config" };
  const without = loadFrontendConfig(env);
  assert.equal(without.usageVendors, "off");
  assert.deepEqual(Object.keys(without.childEnv).filter((key) => key.startsWith("HERDGATE_FORK")).sort(), ["HERDGATE_FORK"]);
  assert.equal(without.childEnv["HERDGATE_FORK"], FORK_MARKER);
  // on: exactly HERDGATE_FORK_USAGE_VENDORS=1, and nothing else new
  const on = loadFrontendConfig({ ...env, [USAGE_VENDORS_ENV]: "on" });
  assert.equal(on.usageVendors, "on");
  assert.deepEqual(Object.keys(on.childEnv).filter((key) => key.startsWith("HERDGATE_FORK")).sort(), ["HERDGATE_FORK", "HERDGATE_FORK_USAGE_VENDORS"]);
  assert.equal(on.childEnv["HERDGATE_FORK_USAGE_VENDORS"], "1");
  // a stray value in the manager's own environment is never passed through: the passthrough list carries no HERDGATE_FORK_*
  const stray = loadFrontendConfig({ ...env, HERDGATE_FORK_USAGE_VENDORS: "1", HERDGATE_FORK: "not-this-build" });
  assert.equal(stray.usageVendors, "off");
  assert.equal(stray.childEnv["HERDGATE_FORK"], FORK_MARKER, "the supervisor names the profile itself");
  assert.deepEqual(Object.keys(stray.childEnv).filter((key) => key.startsWith("HERDGATE_FORK")).sort(), ["HERDGATE_FORK"], "a stray manager marker changes nothing");
  // anything but off/on, empty included, refuses to start (the other HERDGATE_FRONTEND_* validations' class)
  for (const value of ["", "1", "ON", "true", "yes ", "locked"]) {
    assert.throws(() => loadFrontendConfig({ ...env, [USAGE_VENDORS_ENV]: value }), (error: unknown) => {
      assert.ok(error instanceof Error, value);
      assert.match(error.message, new RegExp(`^${USAGE_VENDORS_ENV} must be off or on$`));
      return true;
    }, value);
  }
});

test("pristine bundle: the capability is unlocked by construction — no ask leaves, nothing is refused, the components see upstream", async () => {
  // Under Node the build-time constant is absent, so src/lib/fork.ts loads exactly as the pristine bundle builds it
  // (`__HERDGATE_FORK__` replaced with false): upstream's Usage surface must render untouched.
  const fork = await import("../frontend/ovis/src/lib/fork.ts");
  assert.equal(fork.HERDGATE_FORK, false);
  assert.equal(fork.usageVendors(), "unlocked", "unlocked before anything is asked");
  assert.equal(fork.usageVendorsAskable(), false, "no ask is ever allowed");
  for (const path of LOCKED_PATHS) assert.equal(fork.usageVendorsRefusal(path), null, path);
  assert.equal(fork.usageVendorsRefusal("http://localhost/api/cliproxy", { method: "PUT" }), null, "a URL form too");
  assert.deepEqual(fork.lockedUsageRequests(), [], "no invocation is recorded");
  const { refreshUsageVendors, useUsageVendors } = await import("../frontend/ovis/src/lib/usageVendors.ts");
  let fetches = 0;
  const original = globalThis.fetch;
  globalThis.fetch = (() => { fetches++; return Promise.resolve(new Response("{}", { headers: { "content-type": "application/json" } })); }) as unknown as typeof fetch;
  try {
    refreshUsageVendors();
    // non-literal specifiers: the vendor image's React has no declarations here, and the runtime shape is all this needs
    const reactModule = "../frontend/ovis/node_modules/react/index.js";
    const react = await import(reactModule);
    const React = ((react as Record<string, unknown>)["default"] ?? react) as { createElement: (type: unknown, props: unknown, ...children: unknown[]) => unknown };
    const serverModule = "../frontend/ovis/node_modules/react-dom/server.node.js";
    const server = await import(serverModule);
    const draw = ((server as Record<string, unknown>)["renderToString"] ?? (server as { default?: Record<string, unknown> }).default!["renderToString"]) as (element: unknown) => string;
    const Probe = (): unknown => { const capability = useUsageVendors(); return React.createElement("p", null, capability); };
    assert.equal(draw(React.createElement(Probe, null)), "<p>unlocked</p>", "a component asking the hook renders upstream's controls");
    await sleep(50);
  } finally { globalThis.fetch = original; }
  assert.equal(fetches, 0, "no request left the pristine page");
});

test("usage vendor ask while disconnected: no ask leaves, no answer settles, the re-ask follows the reconnection", { skip: bunAvailable(), timeout: 120_000 }, (t) => {
  const script = `
globalThis.__HERDGATE_FORK__ = true;
const fork = await import(${JSON.stringify(pathToFileURL(join(image, "src/lib/fork.ts")).href)});
const { refreshUsageVendors } = await import(${JSON.stringify(pathToFileURL(join(image, "src/lib/usageVendors.ts")).href)});
let fetches = 0;
const answer = () => new Response(JSON.stringify({ fork: "herdgate", usage_vendors: "unlocked" }), { headers: { "content-type": "application/json" } });
globalThis.fetch = () => { fetches++; return Promise.resolve(answer()); };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
refreshUsageVendors();
await wait(100);
const afterAsk = { fetches, capability: fork.usageVendors() };
fork.usageVendorsReachable(false);
const lost = fork.usageVendors();
const held = { capability: fork.usageVendors() };
refreshUsageVendors();
await wait(100);
const noAsk = { fetches, capability: fork.usageVendors() };
const attempt = fork.usageVendorsAttempt();
fork.usageVendorsSettled(attempt, { fork: "herdgate", usage_vendors: "unlocked" });
const discarded = fork.usageVendors();
fork.usageVendorsReachable(true);
refreshUsageVendors();
await wait(100);
const back = { fetches, capability: fork.usageVendors() };
console.log(JSON.stringify({ afterAsk, lost, held, noAsk, discarded, back }));`;
  const run = lane(t, {}, script);
  assert.equal(run.status, 0, run.stderr);
  const answer = JSON.parse(run.stdout.trim()) as Record<string, Json>;
  // connected: the ask leaves and settles unlocked
  assert.deepEqual(answer["afterAsk"], { fetches: 1, capability: "unlocked" });
  // the loss: unknown at once
  assert.equal(answer["lost"], "unknown");
  // while disconnected: no ask leaves, and even a well-formed answer to a fresh attempt is discarded
  assert.deepEqual(answer["noAsk"], { fetches: 1, capability: "unknown" });
  assert.equal(answer["discarded"], "unknown", "an answer that would reopen controls is discarded while disconnected");
  // reconnected: the ask leaves again and settles
  assert.deepEqual(answer["back"], { fetches: 2, capability: "unlocked" });
});

test("usage vendor hook: the health poll's first boot_id answers, the identity change re-asks, and the ask stays askable", { skip: bunAvailable(), timeout: 120_000 }, (t) => {
  const script = `
globalThis.__HERDGATE_FORK__ = true;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createElement, act } = await import(${JSON.stringify(pathToFileURL(join(image, "node_modules/react")).href)});
const TestRenderer = (await import(${JSON.stringify(pathToFileURL(join(image, "node_modules/react-test-renderer")).href)})).default;
const fork = await import(${JSON.stringify(pathToFileURL(join(image, "src/lib/fork.ts")).href)});
const { useUsageVendorsConnection } = await import(${JSON.stringify(pathToFileURL(join(image, "src/lib/usageVendors.ts")).href)});
let fetches = 0;
const body = { fork: "herdgate", usage_vendors: "locked" };
globalThis.fetch = () => { fetches++; return Promise.resolve(new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })); };
let connected = true, bootId = null;
function Probe() { useUsageVendorsConnection({ connected, bootId }); return null; }
let renderer;
await act(async () => { renderer = TestRenderer.create(createElement(Probe)); });
const mount = { fetches, capability: fork.usageVendors() };
bootId = "b1";
await act(async () => { renderer.update(createElement(Probe)); });
const healthArrived = { fetches, capability: fork.usageVendors(), askable: fork.usageVendorsAskable() };
connected = false;
await act(async () => { renderer.update(createElement(Probe)); });
const lost = { fetches, capability: fork.usageVendors() };
connected = true;
await act(async () => { renderer.update(createElement(Probe)); });
const back = { fetches, capability: fork.usageVendors() };
console.log(JSON.stringify({ mount, healthArrived, lost, back }));`;
  const run = lane(t, {}, script);
  assert.equal(run.status, 0, run.stderr);
  const answer = JSON.parse(run.stdout.trim()) as Record<string, Json>;
  // mount, connected before the first health answer: the ask leaves and settles
  assert.deepEqual(answer["mount"], { fetches: 1, capability: "locked" });
  // the health poll's first boot_id is an identity change, not a lost connection: the mount ask is voided, a fresh
  // ask leaves at once and settles — the store stays askable (an earlier build marked it offline here and never recovered)
  assert.deepEqual(answer["healthArrived"], { fetches: 2, capability: "locked", askable: true });
  // a real lost connection still loses the capability and holds the ask
  assert.deepEqual(answer["lost"], { fetches: 2, capability: "unknown" });
  assert.deepEqual(answer["back"], { fetches: 3, capability: "locked" });
});

// ---------------------------------------------------------------------------------------------
// The fork server itself: booted the way the supervisor starts it, asked directly with the signed proxy header
// ---------------------------------------------------------------------------------------------

interface Answer { status: number; code: string | null; cache: string; body: unknown }
interface ForkServer { origin: string; ask(method: string, path: string, options?: { role?: "drive" | "watch"; headers?: Record<string, string>; body?: unknown }): Promise<Answer>; stop(): void }

/** Boots the image's server with a one-shot proxy handoff this test holds, so every ask is a proven proxy caller. */
async function bootForkServer(t: TestContext, { vendors, pristine = false, home, stateDir, herdrSocket, extraEnv = {} }: { vendors?: "on" | "off"; pristine?: boolean; home: string; stateDir: string; herdrSocket: string; extraEnv?: Record<string, string> }): Promise<ForkServer> {
  const secret = secretOf();
  const handoff = join(stateDir, "handoff");
  writeFileSync(handoff, secret, { mode: 0o600 });
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, TMPDIR: stateDir, LANG: "C.UTF-8",
    XDG_CONFIG_HOME: join(home, ".config"), XDG_STATE_HOME: join(home, ".local", "state"), XDG_DATA_HOME: join(home, ".local", "share"),
    OVIS_STATE_DIR: stateDir, HOST: "127.0.0.1", PORT: "0", OVIS_TELEMETRY: "off", DO_NOT_TRACK: "1",
    HERDR_SOCKET: herdrSocket, HERDR_TEST_MODE: "unit", HERDGATE_PROXY_SECRET_FILE: handoff, ...extraEnv,
  };
  if (pristine) env["OVIS_FORK_TESTS_PRISTINE"] = "1";
  else {
    env["HERDGATE_FORK"] = FORK_MARKER;
    if (vendors === "on") env["HERDGATE_FORK_USAGE_VENDORS"] = "1";
  }
  const server = spawn(bun, ["--no-env-file", "server/index.ts"], { cwd: ovis!, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  server.stdout.setEncoding("utf8").on("data", (chunk: string) => (log += chunk));
  server.stderr.setEncoding("utf8").on("data", (chunk: string) => (log += chunk));
  t.after(() => { server.kill("SIGKILL"); });
  let origin: string | undefined;
  for (const deadline = Date.now() + 30_000; !origin && Date.now() < deadline;) {
    origin = /Ovis listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(log)?.[1];
    if (!origin) await sleep(100);
  }
  if (!origin) {
    server.kill("SIGKILL");
    throw new Error(`the fork server did not listen: ${log.slice(0, 400)}`);
  }
  const ask = async (method: string, path: string, { role = "drive", headers = {}, body }: { role?: "drive" | "watch"; headers?: Record<string, string>; body?: unknown } = {}): Promise<Answer> => {
    const response = await fetch(`${origin}${path}`, {
      method, redirect: "manual", signal: AbortSignal.timeout(15_000),
      headers: { "x-herdgate-proxy": secret, "x-herdgate-access": role, ...headers, ...(body !== undefined ? J : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    let code: string | null = null;
    try { code = ((JSON.parse(text) as Json).error as Json | undefined)?.code as string ?? null; } catch { code = null; }
    return { status: response.status, code, cache: response.headers.get("cache-control") ?? "", body: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text };
  };
  return { origin: origin!, ask, stop: () => server.kill("SIGKILL") };
}

function disposable(t: TestContext, name: string): { home: string; stateDir: string } {
  const root = mkdtempSync(join(tmpdir(), `hg-f4b-${name}-`));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "home");
  const stateDir = join(root, "state");
  mkdirSync(home, { mode: 0o700 });
  mkdirSync(stateDir, { mode: 0o700 });
  return { home, stateDir };
}

const serverTests = ovis && !bunAvailable() ? false : "requires HERDGATE_FRONTEND_TEST_OVIS_DIR (built, patched Ovis image) and the pinned Bun";

test("locked fork server (E1, E2, E5): the vendor surface is refused for every caller and method, the report names the lock, the status line stays upstream", {
  skip: serverTests,
  timeout: 180_000,
}, async (t) => {
  const { home, stateDir } = disposable(t, "locked");
  const server = await bootForkServer(t, { vendors: "off", home, stateDir, herdrSocket: join(stateDir, "none.sock") });
  // E1: the report names the lock, lists nothing, no missing_commands, no-store
  for (const path of ["/api/usage", "/api/usage?refresh=1"]) {
    const report = await server.ask("GET", path);
    assert.equal(report.status, 200, path);
    assert.equal(report.cache, "no-store", path);
    const body = report.body as Json;
    assert.equal(body["vendors"], "locked", path);
    assert.deepEqual(body["providers"], [], path);
    assert.equal(body["missing_commands"], undefined, path);
    assert.equal(typeof body["server_time"], "string", path);
  }
  assert.equal((await server.ask("POST", "/api/usage", { body: {} })).status, 405, "the method rule stays upstream's");
  // E1: the status line is upstream: read, install and remove on a fixture HOME (the installer's own
  // answer for a home with no Claude Code is upstream's, so install is exercised and refused by it)
  assert.deepEqual(await server.ask("GET", "/api/usage/statusline"), { status: 200, code: null, cache: "no-store", body: { installed: false, supported: true } });
  const install = await server.ask("POST", "/api/usage/statusline", { body: { enabled: true } });
  assert.deepEqual([install.status, install.code], [409, "statusline_failed"], "install: the installer's own refusal, upstream's");
  assert.equal((await server.ask("POST", "/api/usage/statusline", { body: { enabled: false } })).status, 200, "remove");
  assert.equal(((await server.ask("GET", "/api/usage/statusline")).body as Json)["installed"], false);
  assert.equal((await server.ask("POST", "/api/usage/statusline", { body: { enabled: true, extra: 1 } })).status, 400, "the body rule stays upstream's");
  // E2: the eight locked paths, every method incl. HEAD and OPTIONS, asked directly of the fork server
  for (const role of ["drive", "watch"] as const) {
    for (const path of LOCKED_PATHS) {
      for (const method of METHODS) {
        const answer = await server.ask(method, path, { role, ...(method === "POST" || method === "PUT" || method === "DELETE" || method === "PATCH" ? { headers: machine } : {}) });
        const expected = method === "HEAD" ? [403, null, "no-store"] : [403, USAGE_VENDORS_LOCKED_CODE, "no-store"];
        assert.deepEqual([answer.status, answer.code, answer.cache], expected, `${role} ${method} ${path}`);
        if (method === "HEAD") assert.equal(answer.body, "", `${method} ${path} carries no body`);
      }
    }
    // non-canonical spellings: 404 not_found, before any 403
    for (const path of ["/api/usage/login/", "/api/usage/login//", "/api/cliproxy/", "/api/usage/accounts/"]) {
      assert.equal((await server.ask("GET", path, { role })).status, 404, `${role} ${path}`);
    }
    // the fork-lane identity: 200 for both roles, no-store, changes nothing
    const answer = await server.ask("GET", "/api/herdgate/fork", { role });
    assert.deepEqual([answer.status, answer.code, answer.cache, answer.body], [200, null, "no-store", { fork: "herdgate", usage_vendors: "locked" }], role);
  }
  assert.equal((await server.ask("POST", "/api/herdgate/fork", { body: {} })).status, 405);
  // F3's retired routes answer 410 as before (the lock re-enables nothing)
  for (const path of RETIRED) {
    const answer = await server.ask("GET", path);
    assert.deepEqual([answer.status, answer.code], [410, "removed_in_herdgate"], path);
  }
  // E5: a preference flip drives usage.report() outside HTTP; the report stays locked and no vendor is asked
  const preferences = (await server.ask("GET", "/api/preferences")).body as Json;
  const settings = { ...(preferences["settings"] as Json), showUsage: true };
  assert.equal((await server.ask("PUT", "/api/preferences", { headers: machine, body: { settings } })).status, 200, "showUsage on");
  assert.equal(((await server.ask("GET", "/api/usage")).body as Json)["vendors"], "locked");
  const hidden = { ...settings, usageHidden: ["claude|default"] };
  assert.equal((await server.ask("PUT", "/api/preferences", { headers: machine, body: { settings: hidden } })).status, 200, "usageHidden");
  const after = await server.ask("GET", "/api/usage?refresh=1");
  assert.deepEqual([(after.body as Json)["vendors"], (after.body as Json)["providers"]], ["locked", []], "the report stays locked");
  // the state the lock keeps: the removed-accounts list's own file, nothing of the Hub's
  assert.deepEqual(readdirSync(stateDir).filter((name) => name.startsWith("cliproxy")), [], "no cliproxy.json is read or written");
});

test("pristine lane (E7): no vendors field, no /api/herdgate/fork, upstream behavior for the usage routes", {
  skip: serverTests,
  timeout: 120_000,
}, async (t) => {
  const { home, stateDir } = disposable(t, "pristine");
  // the pristine lane ignores the marker the environment may carry: upstream behavior either way
  const server = await bootForkServer(t, { pristine: true, home, stateDir, herdrSocket: join(stateDir, "none.sock"), extraEnv: { HERDGATE_FORK_USAGE_VENDORS: "junk" } });
  const report = await server.ask("GET", "/api/usage");
  assert.equal(report.status, 200);
  assert.equal(report.code, null);
  assert.equal((report.body as Json)["vendors"], undefined, "no vendors field in the pristine lane");
  assert.equal((await server.ask("GET", "/api/herdgate/fork")).status, 404, "the fork-lane route does not exist here");
  // the usage vendor routes keep their upstream answers (an empty fixture HOME: the providers list, the Hub unconfigured)
  const providers = await server.ask("GET", "/api/usage/login");
  assert.equal(providers.status, 200, "GET /api/usage/login is upstream's");
  assert.equal(((providers.body as Json)["providers"] as Json[]).length, PROVIDERS.length);
  const accounts = await server.ask("GET", "/api/usage/login?provider=claude");
  assert.equal(accounts.status, 200);
  assert.deepEqual((accounts.body as Json)["accounts"], []);
  const hub = await server.ask("GET", "/api/cliproxy");
  assert.equal(hub.status, 200, "GET /api/cliproxy is upstream's");
  const started = await server.ask("POST", "/api/usage/login", { headers: machine, body: { provider: "claude", name: "acct" } });
  assert.ok(started.status === 409 || started.status === 502, `a sign-in start keeps its upstream answer (CLI: ${started.status} ${started.code})`);
  assert.equal((await server.ask("GET", "/api/account")).status, 404, "the pristine lane has the pin's own answers");
});

// ---------------------------------------------------------------------------------------------
// E2 through Herdgate's proxy: the proxy's own refusals come first, an authenticated caller of either role gets the guard's 403
// ---------------------------------------------------------------------------------------------

test("locked through the Herdgate proxy (E2): drive and watch get 403 usage_vendors_locked; the full watch matrix through the public authority — unauthenticated, invalid-origin and session-authenticated, every path and method", {
  skip: serverTests,
  timeout: 240_000,
}, async (t) => {
  const { scope, fixtureHerdr, fixtureFrontend } = await import(fixtureModule);
  const scopeRun = scope();
  t.after(async () => assert.equal(await scopeRun.close(), true, "owned F4b fixtures closed"));
  const herdr = await fixtureHerdr(scopeRun, { name: "f4b" });
  const created = herdr.write(["workspace", "create", "--cwd", herdr.root, "--label", "f4b-guard", "--no-focus"]);
  const workspaceId: string = created.workspace.workspace_id;
  try {
    const ask = async (origin: string, method: string, path: string, headers: Record<string, string> = {}, body?: unknown) => {
      const response = await fetch(`${origin}${path}`, { method, headers: body === undefined ? headers : { ...J, ...headers }, redirect: "manual", signal: AbortSignal.timeout(8_000), ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
      const text = await response.text();
      let code: string | null = null;
      try {
        const parsed = JSON.parse(text) as Json;
        const error = (parsed["error"] as Json | undefined)?.["code"];
        code = typeof error === "string" ? error : parsed["ok"] === true ? "ok" : null;
      } catch { code = null; }
      return { status: response.status, code, cache: response.headers.get("cache-control") ?? "", body: text };
    };
    for (const role of ["watch", "drive"] as const) {
      const frontend = await fixtureFrontend(scopeRun, herdr, role, { bun, ovis: ovis! });
      const origin = frontend.origin;
      // the proxy vouches for this caller: the guard's 403, no-store, for every method of the locked surface
      for (const path of LOCKED_PATHS) {
        for (const method of ["GET", "POST", "DELETE", "HEAD", "OPTIONS"] as const) {
          const answer = await ask(origin, method, path, ["POST", "DELETE"].includes(method) ? machine : {});
          const expected = method === "HEAD" ? [403, null, true] : [403, USAGE_VENDORS_LOCKED_CODE, true];
          assert.deepEqual([answer.status, answer.code, answer.cache.includes("no-store")], expected, `${role} ${method} ${path}`);
        }
      }
      // an invalid origin is the proxy's own refusal, before anything is forwarded: never the guard's answer
      const crossSite = await ask(origin, "GET", "/api/usage/login", { origin: "http://evil.test", "sec-fetch-site": "cross-site" });
      assert.deepEqual([crossSite.status, crossSite.code], [403, "invalid_origin"], `${role} invalid origin`);
      // the report and the fork-lane identity come through as the locked lane answers them
      const report = await ask(origin, "GET", "/api/usage");
      assert.equal(report.status, 200);
      assert.equal((JSON.parse(report.body) as Json)["vendors"], "locked");
      const fork = await ask(origin, "GET", "/api/herdgate/fork");
      assert.deepEqual([fork.status, JSON.parse(fork.body)], [200, { fork: "herdgate", usage_vendors: "locked" }]);
      await frontend.stop();
    }
    // an unauthenticated public request never reaches the fork server: the login the proxy demands, and a wrong
    // origin is refused before that (asked with the Host and Origin a browser on that authority would send)
    const watch = await fixtureFrontend(scopeRun, herdr, "watch", { bun, ovis: ovis!, publicHost: "f4b-public.example" });
    const port = Number(new URL(watch.origin).port);
    const publicHeaders = { host: "f4b-public.example", origin: "https://f4b-public.example", "sec-fetch-site": "same-origin" };
    const hit = (path: string, headers: Record<string, string>, method = "GET", body?: string) =>
      new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }>((resolve, reject) => {
        const outgoing = httpRequest({ host: "127.0.0.1", port, path, method, headers: body === undefined ? headers : { ...J, ...headers, "content-length": String(body.length) }, agent: false }, (incoming) => {
          const chunks: Buffer[] = [];
          incoming.setEncoding("utf8");
          incoming.on("data", (chunk: string) => chunks.push(Buffer.from(chunk)));
          incoming.once("end", () => resolve({ status: incoming.statusCode ?? 0, headers: incoming.headers, body: Buffer.concat(chunks).toString() }));
        });
        outgoing.setTimeout(8_000, () => outgoing.destroy(new Error("request timed out")));
        outgoing.once("error", reject);
        outgoing.end(body);
      });
    // the full matrix through the public authority: every locked path and method, unauthenticated (the login the
    // proxy demands, never the guard's answer) and with a wrong origin (refused before the login is even asked)
    const codeOf = (body: string): string | null => {
      try { return ((JSON.parse(body) as Json)["error"] as Json | undefined)?.["code"] as string ?? null; } catch { return null; }
    };
    for (const path of LOCKED_PATHS) {
      for (const method of ["GET", "POST", "HEAD", "OPTIONS", "DELETE"] as const) {
        const unauthenticated = await hit(path, publicHeaders, method);
        assert.equal(unauthenticated.status, 401, `unauthenticated public ${method} ${path}`);
        if (method !== "HEAD") assert.equal(codeOf(unauthenticated.body), "login_required", `unauthenticated public ${method} ${path}`);
        const invalidOrigin = await hit(path, { ...publicHeaders, origin: "https://evil.test", "sec-fetch-site": "cross-site" }, method);
        assert.equal(invalidOrigin.status, 403, `invalid origin ${method} ${path}`);
        if (method !== "HEAD") assert.equal(codeOf(invalidOrigin.body), "invalid_origin", `invalid origin ${method} ${path}`);
      }
    }
    // a session on the public authority is forwarded as watch: the guard's 403 for every path and method
    const code = watch.issueLoginCode();
    const login = await hit("/herdgate/login", { ...publicHeaders, "sec-fetch-site": "same-origin" }, "POST", JSON.stringify({ code }));
    assert.equal(login.status, 200, "the login code redeems");
    const issued = login.headers["set-cookie"] ?? [];
    const cookie = (Array.isArray(issued) ? issued : [issued]).map((line) => line.split(";")[0])[0] ?? "";
    assert.ok(cookie, "a session cookie was issued");
    for (const path of LOCKED_PATHS) {
      for (const method of ["GET", "POST", "HEAD", "OPTIONS", "DELETE"] as const) {
        const forwarded = await hit(path, { ...publicHeaders, "sec-fetch-site": "same-origin", cookie, ...(["POST", "DELETE"].includes(method) ? machine : {}) }, method);
        assert.equal(forwarded.status, 403, `authenticated public watch ${method} ${path}`);
        assert.equal((forwarded.headers["cache-control"] ?? "").includes("no-store"), true, `no-store on the guard's answer ${method} ${path}`);
        if (method !== "HEAD") assert.equal(codeOf(forwarded.body), USAGE_VENDORS_LOCKED_CODE, `authenticated public watch ${method} ${path}`);
        else assert.equal(forwarded.body, "", `HEAD ${path} carries no body`);
      }
    }
    await watch.stop();
  } finally {
    herdr.write(["workspace", "close", workspaceId]);
  }
});

test("unlocked fork server (E6): upstream behavior — providers listed, vendors absent, the doubles called, a fixture Hub, and F3's routes still 410", {
  skip: serverTests,
  timeout: 180_000,
}, async (t) => {
  const { scope, fixtureHerdr } = await import(fixtureModule);
  const scopeRun = scope();
  t.after(async () => assert.equal(await scopeRun.close(), true, "owned F4b fixtures closed"));
  const herdr = await fixtureHerdr(scopeRun, { name: "f4bunlock" });
  const created = herdr.write(["workspace", "create", "--cwd", herdr.root, "--label", "f4b-unlocked", "--no-focus"]);
  const workspaceId: string = created.workspace.workspace_id;
  try {
    const root = mkdtempSync(join(tmpdir(), "hg-f4b-unlocked-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const home = join(root, "home");
    const stateDir = join(root, "state");
    const bin = join(root, "bin");
    for (const dir of [home, stateDir, bin]) mkdirSync(dir, { mode: 0o700 });
    // one fake CLI per provider the login service can start (upstream behavior: the official CLI in a herdr tab),
    // each logging its own argv and the credential-home variables the start points it at. Antigravity gets none:
    // upstream refuses its start with a direction before any CLI is looked for.
    const cliRuns = join(root, "cli-runs");
    const fakeCli = (name: string, help: string, env: string) =>
      writeFileSync(join(bin, name), `#!/bin/sh\nprintf '%s\\n' "${name} fake: $* ${env}" >> ${JSON.stringify(cliRuns)}\n${help}\nexit 0\n`, { mode: 0o700 });
    fakeCli("claude", 'if [ "$1" = "auth" ]; then printf "usage: claude auth login\\n"; fi', 'CLAUDE_CONFIG_DIR=${CLAUDE_CONFIG_DIR-}');
    fakeCli("codex", 'if [ "$1" = "login" ]; then printf "usage: codex login\\n"; fi', 'CODEX_HOME=${CODEX_HOME-}');
    fakeCli("agent", 'if [ "$1" = "login" ]; then printf "usage: agent login\\n"; fi', 'NO_OPEN_BROWSER=${NO_OPEN_BROWSER-}');
    fakeCli("gh", 'if [ "$1" = "auth" ]; then printf "usage: gh auth login\\n"; fi', '');
    fakeCli("grok", 'if [ "$1" = "login" ]; then printf "usage: grok login\\n"; fi', '');
    fakeCli("opencode", 'if [ "$1" = "auth" ]; then printf "usage: opencode auth login\\n"; fi', 'XDG_DATA_HOME=${XDG_DATA_HOME-}');
    const secret = secretOf();
    const handoff = join(stateDir, "handoff");
    writeFileSync(handoff, secret, { mode: 0o600 });
    // the fixture Hub: a loopback listener that answers /credentials the way the Hub does
    const hubRequests: string[] = [];
    const hub = createHttpServer((request, response) => {
      hubRequests.push(request.url ?? "");
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ files: [] }));
    });
    await new Promise<void>((resolve) => hub.listen(0, "127.0.0.1", resolve));
    t.after(() => { hub.close(); });
    const hubUrl = `http://127.0.0.1:${(hub.address() as { port: number }).port}`;
    // the unlocked server, with the injected doubles the fork lane allows: a UsageService over a fake context and
    // provider, a UsageLoginService of its own, and the real CLIProxyService on a state dir holding a fake Hub config
    const script = join(root, "server.ts");
    writeFileSync(script, `
import { createServer } from ${JSON.stringify(pathToFileURL(join(ovis!, "server/index.ts")).href)};
import { UsageService, type UsageContext, type UsageProvider } from ${JSON.stringify(pathToFileURL(join(ovis!, "server/usage.ts")).href)};
import { UsageLoginService } from ${JSON.stringify(pathToFileURL(join(ovis!, "server/usage-login.ts")).href)};
import { CLIProxyService } from ${JSON.stringify(pathToFileURL(join(ovis!, "server/cliproxy.ts")).href)};
import { writeFileSync } from "node:fs";

const counters = { fetch: [] as string[], run: [] as string[], keychain: 0, read: 0 };
const ctx: UsageContext = {
  home: ${JSON.stringify(home)}, env: process.env, platform: "linux",
  fetch: async (url) => { counters.fetch.push(String(url)); return Response.json({ object: "list", data: [] }); },
  keychain: async () => { counters.keychain++; return { status: "missing" }; },
  run: async (argv) => { counters.run.push(argv.join(" ")); return null; },
  has: (command) => command === "claude", now: () => Date.now(),
};
const provider: UsageProvider = {
  id: "claude",
  signIns: async () => [{ source: "default", token: "fake-token", expiresAt: null, plan: "Pro", account: { id: "acct", label: "Fake Account" } }],
  read: async () => { counters.read++; await ctx.fetch("https://api.anthropic.example/v1/usage"); return { plan: "Pro", windows: [{ kind: "week", scope: null, used_percent: 42, resets_at: null, starts_at: null }] }; },
};
writeFileSync(${JSON.stringify(join(stateDir, "cliproxy.json"))}, JSON.stringify({ url: process.env["HUB_URL"]!, management_key: "fake-management-key" }));
const usage = new UsageService(ctx, [provider], async () => []);
const usageLogin = new UsageLoginService(${JSON.stringify(home)}, { ...process.env, PATH: ${JSON.stringify(bin)} + ":" + (process.env["PATH"] ?? "") }, ctx);
const server = createServer({
  stateDir: ${JSON.stringify(stateDir)}, hostname: "127.0.0.1", port: 0, token: "",
  usage, usageLogin, cliProxy: new CLIProxyService(${JSON.stringify(stateDir)}),
});
console.log("READY " + server.port);
process.on("SIGTERM", () => { console.log("COUNTERS " + JSON.stringify({ fetch: counters.fetch, run: counters.run, keychain: counters.keychain, read: counters.read })); void server.stop(); process.exit(0); });
`);
    const server = spawn(bun, ["--no-env-file", script], {
      cwd: root,
      env: {
        PATH: `${bin}:${process.env.PATH ?? "/usr/bin:/bin"}`, HOME: home, TMPDIR: stateDir, LANG: "C.UTF-8",
        XDG_CONFIG_HOME: join(home, ".config"), XDG_STATE_HOME: join(home, ".local", "state"), XDG_DATA_HOME: join(home, ".local", "share"),
        OVIS_STATE_DIR: stateDir, HOST: "127.0.0.1", OVIS_TELEMETRY: "off", DO_NOT_TRACK: "1", HERDR_SOCKET: herdr.socket,
        HERDR_TEST_MODE: "unit", HERDGATE_FORK: FORK_MARKER, HERDGATE_FORK_USAGE_VENDORS: "1",
        HERDGATE_PROXY_SECRET_FILE: handoff, HUB_URL: hubUrl,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let log = "";
    server.stdout.setEncoding("utf8").on("data", (chunk: string) => (log += chunk));
    server.stderr.setEncoding("utf8").on("data", (chunk: string) => (log += chunk));
    t.after(() => { server.kill("SIGKILL"); });
    let port: number | undefined;
    for (const deadline = Date.now() + 30_000; !port && Date.now() < deadline;) {
      port = /READY (\d+)/.exec(log)?.[1] ? Number(/READY (\d+)/.exec(log)![1]) : undefined;
      if (!port) await sleep(100);
    }
    assert.ok(port, `the unlocked server did not start: ${log.slice(0, 600)}`);
    const origin = `http://127.0.0.1:${port}`;
    const ask = async (method: string, path: string, body?: unknown): Promise<Answer> => {
      const response = await fetch(`${origin}${path}`, { method, headers: { "x-herdgate-proxy": secret, "x-herdgate-access": "drive", ...(body !== undefined ? { ...J, ...machine } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
      const text = await response.text();
      let code: string | null = null;
      try { code = ((JSON.parse(text) as Json).error as Json | undefined)?.code as string ?? null; } catch { code = null; }
      return { status: response.status, code, cache: response.headers.get("cache-control") ?? "", body: text.startsWith("{") ? JSON.parse(text) : text };
    };
    try {
      // providers listed, vendors absent: the report carries the fake provider's numbers
      const report = await ask("GET", "/api/usage?refresh=1");
      assert.equal(report.status, 200);
      assert.equal((report.body as Json)["vendors"], undefined, "no vendors field when unlocked");
      const providers = (report.body as Json)["providers"] as Json[];
      assert.equal(providers.length, 1);
      assert.equal(providers[0]!["id"], "claude");
      assert.equal(providers[0]!["account"], "Fake Account");
      assert.equal((providers[0]!["windows"] as Json[]).length, 1);
      // the login routes answer as upstream does, for each supported provider (an empty fixture home)
      const list = await ask("GET", "/api/usage/login");
      assert.equal(list.status, 200);
      assert.equal(((list.body as Json)["providers"] as Json[]).length, PROVIDERS.length, "every supported provider");
      for (const id of PROVIDERS) {
        const accounts = await ask("GET", `/api/usage/login?provider=${id}`);
        assert.equal(accounts.status, 200, id);
        assert.ok(Array.isArray((accounts.body as Json)["accounts"]), id);
      }
      // a sign-in start through each supported provider's own implementation: the fake CLI of that provider runs in
      // a herdr tab of the fixture, pointed at the credential home the start chose for it. Antigravity's start is
      // upstream's direction only (no CLI exists to run), and nothing of it is invoked.
      const starts: Array<{ id: string; body: Json; line: string }> = [
        { id: "claude", body: { provider: "claude", name: "acct" }, line: `claude fake: auth login CLAUDE_CONFIG_DIR=${join(home, ".claude-acct")}` },
        { id: "codex", body: { provider: "codex", name: "acct" }, line: `codex fake: login CODEX_HOME=${join(home, ".codex-acct")}` },
        { id: "cursor", body: { provider: "cursor" }, line: "agent fake: login NO_OPEN_BROWSER=1" },
        { id: "copilot", body: { provider: "copilot" }, line: "gh fake: auth login --hostname github.com " },
        { id: "grok", body: { provider: "grok" }, line: "grok fake: login " },
        { id: "opencode", body: { provider: "opencode" }, line: `opencode fake: auth login XDG_DATA_HOME=${join(home, ".local", "share")}` },
      ];
      for (const { id, body, line } of starts) {
        const started = await ask("POST", "/api/usage/login", body);
        assert.equal(started.status, 200, `the ${id} sign-in starts`);
        assert.equal(typeof (started.body as Json)["pane_id"], "string", `the ${id} sign-in opened a tab`);
      }
      // the CLIs ran, each with its provider's own argv and credential home
      for (const deadline = Date.now() + 20_000; Date.now() < deadline;) {
        if (existsSync(cliRuns) && starts.every(({ line }) => readFileSync(cliRuns, "utf8").includes(line))) break;
        await sleep(200);
      }
      const runs = existsSync(cliRuns) ? readFileSync(cliRuns, "utf8") : "";
      for (const { id, line } of starts) assert.ok(runs.includes(line), `the ${id} CLI ran: ${line}`);
      // Antigravity: upstream's direction only — refused before any CLI is looked for, and nothing ran for it
      const directions = await ask("POST", "/api/usage/login", { provider: "antigravity" });
      assert.deepEqual([directions.status, directions.code], [409, "login_not_supported"], "Antigravity's start is a direction, upstream's own");
      assert.ok(!existsSync(join(bin, "agy")), "no Antigravity helper exists to invoke");
      assert.equal(runs.split("\n").filter((line) => line.includes("agy")).length, 0, "zero helper calls for the direction-only provider");
      // each provider's own implementation ran twice: its `--help` probe, then the CLI in its herdr tab
      assert.equal(runs.split("\n").filter((line) => line.includes("fake:")).length, starts.length * 2, "each supported provider's CLI ran its help probe and its tab");
      // the Hub: configured and checked against the fixture, its route upstream's
      const hubStatus = await ask("GET", "/api/cliproxy");
      assert.equal(hubStatus.status, 200);
      assert.equal((hubStatus.body as Json)["configured"], true);
      assert.equal((hubStatus.body as Json)["ok"], true, "the fixture Hub answered /credentials");
      // E2's last clause: /api/usage/accounts GET is upstream's 405 with Allow, unlocked only
      const accountsGet = await ask("GET", "/api/usage/accounts");
      assert.deepEqual([accountsGet.status, accountsGet.code], [405, "method_not_allowed"], "GET /api/usage/accounts is upstream's");
      // F3's retired routes stay 410: unlocked re-enables nothing F3 removed
      for (const path of RETIRED) assert.equal((await ask("GET", path)).status, 410, path);
      // and the guard's own route answers unlocked
      assert.deepEqual(await ask("GET", "/api/herdgate/fork"), { status: 200, code: null, cache: "no-store", body: { fork: "herdgate", usage_vendors: "unlocked" } });
    } finally {
      server.kill("SIGTERM");
      for (let i = 0; i < 50 && !/COUNTERS /.test(log); i++) await sleep(100);
    }
    // the doubles were called as upstream calls them: the provider's read and its fake fetch, the sign-in's CLI
    const counters = /COUNTERS (.*)/.exec(log)?.[1];
    assert.ok(counters, "the server reported its doubles' counters");
    const counted = JSON.parse(counters) as { fetch: string[]; run: string[]; keychain: number; read: number };
    assert.ok(counted.read >= 1, "the provider read ran");
    assert.ok(counted.fetch.some((url) => url.includes("api.anthropic.example")), "the fake fetch was called as upstream calls the provider");
    assert.ok(hubRequests.some((url) => url.includes("/credentials")), "the fixture Hub was asked for /credentials");
    assert.ok(readFileSync(cliRuns, "utf8").includes("auth"), "the fake CLI ran the sign-in start");
    t.diagnostic(`unlocked doubles: read=${counted.read} fetch=${counted.fetch.length} keychain=${counted.keychain} hubRequests=${hubRequests.length}`);
  } finally {
    herdr.write(["workspace", "close", workspaceId]);
  }
});

// ---------------------------------------------------------------------------------------------
// E6, per provider: a disposable fake credential under HOME/XDG, read when unlocked, not read at all when locked
// ---------------------------------------------------------------------------------------------

/** A fake JWT the readers' claim decoders accept: payload claims, any signature (none is ever checked). */
const fixtureJwt = (claims: Json): string => `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.fixture`;

test("usage vendor lock (E6): a fixture credential is not read at all while locked — a FIFO nobody opened, per provider", {
  skip: serverTests, timeout: 180_000,
}, async (t) => {
  const { home, stateDir } = disposable(t, "e6notread");
  // every provider's credential under this disposable HOME/XDG is a FIFO: opening one for reading blocks until a
  // writer appears, so any read of it would hang the request that caused it. The guard answers before the login
  // route runs (E2), and no vendor service is even constructed while locked (E3), so no request may touch them.
  const fifos: string[] = [];
  const fifo = (path: string) => {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    assert.equal(spawnSync("mkfifo", ["-m", "600", path]).status, 0, path);
    fifos.push(path);
  };
  fifo(join(home, ".claude", ".credentials.json")); // Claude Code's token
  fifo(join(home, ".claude.json")); // Claude Code's account
  fifo(join(home, ".codex", "auth.json")); // Codex
  fifo(join(home, ".config", "Cursor", "User", "globalStorage", "state.vscdb")); // Cursor's app database
  fifo(join(home, ".config", "github-copilot", "hosts.json")); // Copilot's editor sign-in
  fifo(join(home, ".config", "github-copilot", "apps.json"));
  fifo(join(home, ".grok", "auth.json")); // Grok
  fifo(join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token")); // Antigravity's CLI
  fifo(join(home, ".local", "share", "opencode", "auth.json")); // OpenCode 1's file
  fifo(join(home, ".local", "share", "opencode", "opencode.db")); // OpenCode 2's store
  const server = await bootForkServer(t, { vendors: "off", home, stateDir, herdrSocket: join(stateDir, "none.sock") });
  for (const id of PROVIDERS) {
    const answer = await server.ask("GET", `/api/usage/login?provider=${id}`);
    assert.deepEqual([answer.status, answer.code, answer.cache], [403, USAGE_VENDORS_LOCKED_CODE, "no-store"], id);
  }
  assert.equal((await server.ask("GET", "/api/usage/login")).status, 403, "the provider list as well");
  // and no FIFO was ever opened for reading: a write to one would complete at once if a reader were waiting on it
  for (const path of fifos) {
    const probe = spawnSync("timeout", ["2", "sh", "-c", `: > ${JSON.stringify(path)}`]);
    assert.equal(probe.status, 124, `nobody opened ${path} for reading`);
  }
});

test("usage vendor unlock (E6): a fixture credential is picked up per provider — every provider the login service supports", {
  skip: serverTests, timeout: 180_000,
}, async (t) => {
  const { home, stateDir } = disposable(t, "e6picked");
  const secret = secretOf();
  const handoff = join(stateDir, "handoff");
  writeFileSync(handoff, secret, { mode: 0o600 });
  const put = (path: string, body: unknown) => {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(path, JSON.stringify(body), { mode: 0o600 });
  };
  // the file credentials, each provider's own layout under the disposable HOME/XDG, with a fixed account label
  put(join(home, ".claude", ".credentials.json"), { claudeAiOauth: { accessToken: "fixture-claude-token", expiresAt: 4102444800000, subscriptionType: "Pro" } });
  put(join(home, ".claude.json"), { oauthAccount: { accountUuid: "fixture-claude-uuid", emailAddress: "claude@fixture.test" } });
  put(join(home, ".codex", "auth.json"), { tokens: { access_token: fixtureJwt({
    "https://api.openai.com/auth": { chatgpt_account_user_id: "fixture-codex-acct", chatgpt_plan_type: "team" },
    "https://api.openai.com/profile": { email: "codex@fixture.test" },
  }) } });
  put(join(home, ".config", "github-copilot", "hosts.json"), { "github.com": { oauth_token: "fixture-copilot-token", user: "fixture-copilot-login" } });
  put(join(home, ".grok", "auth.json"), { "fixture-grok-source": { key: "fixture-grok-key", user_id: "fixture-grok-user", email: "grok@fixture.test" } });
  put(join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token"), {
    token: { access_token: "fixture-antigravity-token", expiry: 4102444800000 },
    id_token: fixtureJwt({ email: "antigravity@fixture.test", sub: "fixture-antigravity-sub" }),
  });
  // Cursor's app database and OpenCode's store are SQLite: the server script writes them with the image's bun:sqlite
  const cursorToken = fixtureJwt({ sub: "fixture-cursor-sub" });
  const opencodeValue = JSON.stringify({
    type: "oauth", access: "fixture-opencode-token", expires: 4102444800000,
    metadata: { accountID: "fixture-opencode-acct", orgID: "fixture-opencode-org", email: "opencode@fixture.test", server: "https://opencode.ai/console" },
  });
  const script = join(stateDir, "server.ts");
  writeFileSync(script, [
    'import { createServer } from ' + JSON.stringify(pathToFileURL(join(ovis!, "server/index.ts")).href) + ';',
    'import { UsageService, type UsageContext } from ' + JSON.stringify(pathToFileURL(join(ovis!, "server/usage.ts")).href) + ';',
    'import { UsageLoginService } from ' + JSON.stringify(pathToFileURL(join(ovis!, "server/usage-login.ts")).href) + ';',
    'import { CLIProxyService } from ' + JSON.stringify(pathToFileURL(join(ovis!, "server/cliproxy.ts")).href) + ';',
    'import { mkdirSync } from "node:fs";',
    'import { join } from "node:path";',
    'import { Database } from "bun:sqlite";',
    `const home = ${JSON.stringify(home)};`,
    'const cursorDir = join(home, ".config", "Cursor", "User", "globalStorage");',
    'mkdirSync(cursorDir, { recursive: true });',
    'const cursorDb = new Database(join(cursorDir, "state.vscdb"));',
    'cursorDb.exec("CREATE TABLE ItemTable (key TEXT PRIMARY KEY, value BLOB)");',
    `cursorDb.query("INSERT INTO ItemTable (key, value) VALUES (?, ?)").run("cursorAuth/accessToken", ${JSON.stringify(cursorToken)});`,
    'cursorDb.query("INSERT INTO ItemTable (key, value) VALUES (?, ?)").run("cursorAuth/cachedEmail", "cursor@fixture.test");',
    'cursorDb.close();',
    'const opencodeDir = join(home, ".local", "share", "opencode");',
    'mkdirSync(opencodeDir, { recursive: true });',
    'const opencodeDb = new Database(join(opencodeDir, "opencode.db"));',
    'opencodeDb.exec("CREATE TABLE session_v2 (id TEXT)");',
    'opencodeDb.exec("CREATE TABLE credential (id TEXT, label TEXT, active INTEGER, time_created INTEGER, integration_id TEXT, value TEXT)");',
    'opencodeDb.query("INSERT INTO credential (id, label, active, time_created, integration_id, value) VALUES (?, ?, 1, 1, ?, ?)").run("fixture-row", "opencode@fixture.test", "opencode", ' + JSON.stringify(opencodeValue) + ');',
    'opencodeDb.close();',
    // no gh, no secret-tool, no keychain on this host: the sign-ins come from the files and stores alone
    'const ctx: UsageContext = { home, env: process.env, platform: "linux", fetch: async () => Response.json({}), keychain: async () => ({ status: "missing" }), run: async () => null, has: () => false, now: () => Date.now() };',
    'const server = createServer({',
    `  stateDir: ${JSON.stringify(stateDir)}, hostname: "127.0.0.1", port: 0, token: "",`,
    '  usage: new UsageService(ctx, [], async () => []),',
    '  usageLogin: new UsageLoginService(home, { ...process.env, PATH: process.env["PATH"] ?? "" }, ctx),',
    `  cliProxy: new CLIProxyService(${JSON.stringify(stateDir)}),`,
    '});',
    'console.log("READY " + server.port);',
    'process.on("SIGTERM", () => { void server.stop(); process.exit(0); });',
  ].join("\n"), { mode: 0o600 });
  const server = spawn(bun, ["--no-env-file", script], {
    cwd: stateDir,
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, TMPDIR: stateDir, LANG: "C.UTF-8",
      XDG_CONFIG_HOME: join(home, ".config"), XDG_STATE_HOME: join(home, ".local", "state"), XDG_DATA_HOME: join(home, ".local", "share"),
      OVIS_STATE_DIR: stateDir, HOST: "127.0.0.1", OVIS_TELEMETRY: "off", DO_NOT_TRACK: "1",
      HERDR_SOCKET: join(stateDir, "none.sock"), HERDR_TEST_MODE: "unit",
      HERDGATE_FORK: FORK_MARKER, HERDGATE_FORK_USAGE_VENDORS: "1", HERDGATE_PROXY_SECRET_FILE: handoff,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  server.stdout.setEncoding("utf8").on("data", (chunk: string) => (log += chunk));
  server.stderr.setEncoding("utf8").on("data", (chunk: string) => (log += chunk));
  t.after(() => { server.kill("SIGKILL"); });
  let port: number | undefined;
  for (const deadline = Date.now() + 30_000; !port && Date.now() < deadline;) {
    port = /READY (\d+)/.exec(log)?.[1] ? Number(/READY (\d+)/.exec(log)![1]) : undefined;
    if (!port) await sleep(100);
  }
  assert.ok(port, `the unlocked server did not start: ${log.slice(0, 600)}`);
  const origin = `http://127.0.0.1:${port}`;
  const ask = async (method: string, path: string, body?: unknown): Promise<Answer> => {
    const response = await fetch(`${origin}${path}`, { method, headers: { "x-herdgate-proxy": secret, "x-herdgate-access": "drive", ...(body !== undefined ? { ...J, ...machine } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    const text = await response.text();
    let code: string | null = null;
    try { code = ((JSON.parse(text) as Json).error as Json | undefined)?.code as string ?? null; } catch { code = null; }
    return { status: response.status, code, cache: response.headers.get("cache-control") ?? "", body: text.startsWith("{") ? JSON.parse(text) : text };
  };
  try {
    // the fixture credential of every supported provider is read: each is listed with its fixture account
    const expected: Record<string, string[]> = {
      claude: ["claude@fixture.test"],
      codex: ["codex@fixture.test"],
      cursor: ["cursor@fixture.test"],
      copilot: ["fixture-copilot-login"],
      grok: ["grok@fixture.test"],
      antigravity: ["antigravity@fixture.test"],
      opencode: ["opencode@fixture.test"],
    };
    assert.deepEqual(Object.keys(expected).sort(), [...PROVIDERS].sort(), "every provider the login service supports has a fixture");
    for (const [id, accounts] of Object.entries(expected)) {
      const answer = await ask("GET", `/api/usage/login?provider=${id}`);
      assert.equal(answer.status, 200, id);
      assert.deepEqual((answer.body as Json)["accounts"], accounts, `${id} picked up its fixture credential`);
    }
  } finally {
    server.kill("SIGTERM");
  }
});

// ---------------------------------------------------------------------------------------------
// E9: the running service's status JSON
// ---------------------------------------------------------------------------------------------

const cli = new URL("../bin/herdgate.mjs", import.meta.url).pathname;

/** A fake Ovis image the supervisor can start (as test/frontend-service-supervisor.test.ts builds one). */
function fakeImage(t: TestContext, { usageVendors }: { usageVendors?: string }) {
  const root = mkdtempSync(join(tmpdir(), "hg-f4b-cli-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bun = join(root, "bun");
  const ovis = join(root, "ovis");
  const state = join(root, "state");
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH, HOME: root, LANG: "C", TMPDIR: root,
    XDG_CONFIG_HOME: join(root, "config"), XDG_STATE_HOME: state, HERDR_SOCKET: join(root, "fixture.sock"),
    HERDGATE_FRONTEND_BUN: bun, HERDGATE_FRONTEND_STATE_DIR: state, HERDGATE_FRONTEND_OVIS_DIR: ovis,
    HERDGATE_FRONTEND_PORT: "0", HERDGATE_FRONTEND_OVIS_PORT: "0",
    ...(usageVendors === undefined ? {} : { [USAGE_VENDORS_ENV]: usageVendors }),
  };
  mkdirSync(join(ovis, "server"), { recursive: true });
  mkdirSync(join(ovis, "dist"));
  writeFileSync(join(ovis, "package.json"), '{"type":"module"}');
  writeFileSync(join(ovis, "dist/index.html"), "<html></html>");
  writeFileSync(bun, `#!${process.execPath}\nconst [, , flag, entry] = process.argv;\nif (flag !== "--no-env-file" || entry !== "server/index.ts") process.exit(97);\nimport(require("node:url").pathToFileURL(require("node:path").resolve(${JSON.stringify(ovis)}, entry)).href).catch(() => process.exit(98));\n`, { mode: 0o700 });
  const runs = join(state, "ovis", "runs");
  writeFileSync(join(ovis, "server/index.ts"), `
import { createServer } from "node:http";
import { appendFileSync, readFileSync, unlinkSync } from "node:fs";
const env = process.env;
const handoff = env.HERDGATE_PROXY_SECRET_FILE;
if (handoff) { readFileSync(handoff, "utf8"); unlinkSync(handoff); }
appendFileSync(${JSON.stringify(runs)}, JSON.stringify({ usageVendors: env.HERDGATE_FORK_USAGE_VENDORS, fork: env.HERDGATE_FORK }) + "\\n");
const server = createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ ok: true, auth: { via: "herdgate", role: req.headers["x-herdgate-access"] ?? "drive" } }));
});
server.listen(Number(env.PORT), env.HOST, () => console.log("Ovis listening on http://127.0.0.1:" + server.address().port));
`);
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "frontend", ...args], { env, encoding: "utf8", timeout: 15_000 });
  return { env, run, runs, state };
}

test("usage vendor status (E9): the running service reports its latched setting, a stopped reply carries no value, an invalid one refuses to start", { timeout: 60_000 }, async (t) => {
  // stopped: no value at all
  const stopped = fakeImage(t, {});
  assert.deepEqual(JSON.parse(stopped.run("status", "--json").stdout), { status: "stopped" });
  // default off, and on: the running service reports the latched setting and puts exactly the marker in the child env
  for (const [label, setting, expected] of [["default", undefined, "off"], ["on", "on", "on"]] as const) {
    const f = fakeImage(t, { usageVendors: setting });
    const daemon = spawn(process.execPath, [cli, "frontend"], { env: f.env, stdio: ["ignore", "pipe", "pipe"] });
    t.after(() => { daemon.kill("SIGTERM"); });
    let out = "";
    daemon.stdout.setEncoding("utf8").on("data", (chunk: string) => (out += chunk));
    daemon.stderr.resume();
    const deadline = Date.now() + 15_000;
    while (!/Herdgate frontend: http:\/\/127\.0\.0\.1:\d+ \(ready\)/.test(out) && Date.now() < deadline) await sleep(50);
    assert.match(out, /Herdgate frontend: http:\/\/127\.0\.0\.1:\d+ \(ready\)/, label);
    const status = f.run("status", "--json");
    assert.equal(status.status, 0, label);
    assert.equal(JSON.parse(status.stdout).status, "ready", label);
    assert.equal(JSON.parse(status.stdout).usage_vendors, expected, label);
    // the child's environment: exactly the marker when on, never set when off
    const line = readFileSync(f.runs, "utf8").trim().split("\n").map((row) => JSON.parse(row) as Json).at(-1)!;
    assert.equal(line["fork"], FORK_MARKER, label);
    assert.equal(line["usageVendors"], expected === "on" ? "1" : undefined, label);
    daemon.kill("SIGTERM");
    await sleep(200);
  }
  // an invalid value refuses to start the frontend, like the other HERDGATE_FRONTEND_* validations
  const invalid = fakeImage(t, { usageVendors: "maybe" });
  const refused = invalid.run();
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, new RegExp(`${USAGE_VENDORS_ENV} must be off or on`.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")));
});
