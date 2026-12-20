/*
 * `herdgate view` serves Herdview v2: it finds herdview_v2/, starts that server, watches it, and stops it
 * (src/host/view.mjs). The contract is v1's command — one instance per state directory, background or
 * foreground, `status | stop | log`, `--port 0` — so the tests are v1's, around a herdview_v2/ that is
 * enough for the command: a server that listens, says so the way the real one does, answers
 * /herdview/health, stops on SIGTERM, and — like the real one under Next — keeps running after a taken port is
 * only said. The last test runs the real herdview_v2/ when it is built here.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as netServer, type AddressInfo } from "node:net";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { findHerdr, locateV2, requireV2, runsTypeScript, statePaths } from "../src/host/view.mjs";

const cli = join(import.meta.dirname, "../bin/herdgate.mjs");
const repo = join(import.meta.dirname, "..");

const STUB = `import http from "node:http";
const port = Number(process.env.HERDVIEW_V2_PORT ?? 7475);
const server = http.createServer((req, res) => {
  if (req.url === "/herdview/health") { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, backends: [{ name: "tui", online: process.env.FAKE_TUI !== "offline" }] })); return; }
  if (req.url === "/__exit") { res.end("bye"); process.exit(3); return; }
  if (req.url === "/__env") { res.end(process.env.HERDVIEW_V2_STATIC ?? "-"); return; }
  res.writeHead(200).end(\`bin \${process.env.HERDVIEW_HERDR_BIN ?? "none"}\`);
});
server.listen(port, "127.0.0.1", () => { console.log(\`herdview_v2-server: listening on http://127.0.0.1:\${server.address().port}\`); });
// Next keeps a process alive after an uncaught error (it has more handles than this one): a taken port is only
// said there, so it is only said here too, and something keeps the loop turning afterwards.
process.on("uncaughtException", (error) => console.error(error));
const keepAlive = setInterval(() => {}, 1000);
process.on("SIGTERM", () => server.close(() => { clearInterval(keepAlive); process.exit(0); }));
`;

/** A herdview_v2/ with everything the command looks for; `build` and `deps` leave one of them out. */
function fakeV2(home: string, { build = true, deps = true } = {}) {
  const dir = join(home, "herdview_v2");
  mkdirSync(join(dir, "server"), { recursive: true });
  if (build) { mkdirSync(join(dir, ".next")); writeFileSync(join(dir, ".next", "BUILD_ID"), "fake"); }
  if (deps) { mkdirSync(join(dir, "node_modules", "next"), { recursive: true }); writeFileSync(join(dir, "node_modules", "next", "package.json"), '{"name":"next"}'); }
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  writeFileSync(join(dir, "server", "main.ts"), STUB);
  return dir;
}

/** A failed assertion must not leave a server behind: an instance still recorded in the test's state directory is made to stop. */
function stopWhatStillRuns(state: string, owns: (dir: string) => boolean) {
  try {
    const info = JSON.parse(readFileSync(join(state, "run", "instance.json"), "utf8")) as { pid?: number; server?: number; dir?: string };
    if (typeof info.dir === "string" && owns(info.dir)) for (const pid of [info.pid, info.server]) { try { process.kill(pid!, "SIGKILL"); } catch { /* gone */ } }
  } catch { /* nothing ran, or nothing is left */ }
}

/** A herdview_v2/ stub, a fake `herdr` on PATH (so the command finds it the way it finds the real one) and a private state directory. */
function fixture(t: { after: (fn: () => void) => void }, { build = true, deps = true, herdrOnPath = true, env: extra = {} } = {}) {
  const home = mkdtempSync(join(tmpdir(), "hg-view-"));
  const v2 = fakeV2(home, { build, deps });
  const state = join(home, "state");
  const bin = join(home, "bin");
  mkdirSync(bin);
  // Even a no-open regression must not start the user's browser on this machine: PATH holds this fake first.
  writeFileSync(join(bin, "xdg-open"), '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  const herdr = join(bin, "herdr");
  if (herdrOnPath) { writeFileSync(herdr, "#!/bin/sh\n", { mode: 0o755 }); chmodSync(herdr, 0o755); }
  const env = {
    ...process.env, HERDVIEW_DEVICE_STORE: "0", ...extra,
    HERDVIEW_V2_DIR: v2, HERDGATE_VIEW_STATE: state,
    HERDVIEW_HERDR_BIN: undefined, HERDGATE_HERDR_BIN: undefined, HERDVIEW_V2_PORT: undefined, HERDVIEW_V2_HOST: undefined,
    // Without the Herdr the PATH is only this fake directory (the machine's own PATH may hold a real herdr).
    PATH: herdrOnPath ? `${bin}${delimiter}${process.env.PATH ?? ""}` : bin,
  };
  t.after(() => { stopWhatStillRuns(state, (dir) => dir.startsWith(home)); rmSync(home, { recursive: true, force: true }); });
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "view", ...args], { env, cwd: home, encoding: "utf8", timeout: 20_000 });
  return { home, v2, herdr, state, env, run };
}

const health = async (url: string) => {
  const res = await fetch(new URL("herdview/health", url), { signal: AbortSignal.timeout(3000) });
  return { status: res.status, body: (await res.json()) as { ok: boolean; backends: { name: string; online: boolean }[] } };
};
const portOf = (out: string) => /^Herdview: http:\/\/127\.0\.0\.1:(\d+)\/ \(scope act\)$/m.exec(out)?.[1];

test("view serves a herdview_v2 build in the background, outlives its launcher, and is inspected and stopped", { timeout: 40_000 }, async (t) => {
  const f = fixture(t);
  const started = f.run("--background", "--no-open", "--port", "0");
  assert.equal(started.status, 0, started.stderr);
  const port = portOf(started.stdout);
  assert.ok(port, started.stdout);
  const url = `http://127.0.0.1:${port}/`;
  assert.match(started.stdout, new RegExp(`^Herdview v2: ${f.v2}$`, "m"));
  assert.match(started.stdout, new RegExp(`^Herdr: ${f.herdr} \\(live terminals\\)$`, "m"), "the Herdr it found on PATH is named");

  // The launcher is gone; the view is not.
  assert.deepEqual(await health(url), { status: 200, body: { ok: true, backends: [{ name: "tui", online: true }] } });
  assert.equal(await (await fetch(url)).text(), `bin ${f.herdr}`, "the server was told the Herdr executable through HERDVIEW_HERDR_BIN");

  const status = f.run("status");
  assert.equal(status.status, 0, status.stderr);
  assert.equal(status.stdout, [`Herdview running: ${url} (scope act)`, `Herdview v2: ${f.v2}`, "Backends: tui online", `Herdr: ${f.herdr} (live terminals)`, "Pairings stay in each browser (no device store)"].join("\n") + "\n");

  const stopped = f.run("stop");
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.equal(stopped.stdout, "Herdview stopped\n");
  assert.equal(f.run("status").stdout, "Herdview stopped\n");
  assert.equal(existsSync(join(f.state, "run")), false, "the run directory left with the instance");
  await assert.rejects(fetch(url, { signal: AbortSignal.timeout(1500) }), "the server left with the instance");
  const log = f.run("log").stdout;
  assert.match(log, / Herdr: .*\/bin\/herdr \(live terminals\)\n/);
  assert.match(log.trimEnd(), /\n\d{4}-\S+ Herdview stopped$/, "the log ends with the stop");
});

test("HERDVIEW_V2_STATIC is the command's to set: one found in the environment does not turn a checkout's server away from Next", { timeout: 40_000 }, async (t) => {
  const f = fixture(t, { env: { HERDVIEW_V2_STATIC: join(tmpdir(), "not-a-build") } });
  const started = f.run("--background", "--no-open", "--port", "0");
  assert.equal(started.status, 0, started.stderr);
  const url = `http://127.0.0.1:${portOf(started.stdout)}`;
  const seen = await (await fetch(new URL("__env", url), { signal: AbortSignal.timeout(3000) })).text();
  assert.equal(seen, "-", "the server of a checkout did not receive it");
  assert.equal(f.run("stop").status, 0);
});

test("status repeats a backend that is offline, and the Herdr line of a Herdr that was not found", { timeout: 40_000 }, async (t) => {
  const f = fixture(t, { herdrOnPath: false, env: { FAKE_TUI: "offline" } });
  const started = f.run("--background", "--no-open", "--port", "0");
  assert.equal(started.status, 0, started.stderr);
  const notFound = started.stdout.trimEnd().split("\n").at(-2)!; // the pairings line is last
  assert.match(notFound, /^Herdr: not found — /);
  assert.match(notFound, /HERDVIEW_HERDR_BIN/);
  assert.equal(f.run("status").stdout.split("\n").slice(2, 5).join("\n"), `Backends: tui offline\n${notFound}\nPairings stay in each browser (no device store)`);
  assert.equal(f.run("stop").stdout, "Herdview stopped\n");
});

test("with the device store on, the view names the file the pairings are remembered in", { timeout: 40_000 }, async (t) => {
  const f = fixture(t, { env: { HERDVIEW_DEVICE_STORE: undefined } });
  const started = f.run("--background", "--no-open", "--port", "0");
  assert.equal(started.status, 0, started.stderr);
  const line = `Pairings remembered in ${join(f.state, "devices.json")}`;
  assert.equal(started.stdout.trimEnd().split("\n").at(-1), line);
  assert.equal(f.run("status").stdout.trimEnd().split("\n").at(-1), line);
  assert.equal(f.run("stop").stdout, "Herdview stopped\n");
  const logLines = f.run("log").stdout.trimEnd().split("\n");
  assert.equal(logLines.at(-2)!.slice(logLines.at(-2)!.indexOf("Pairings")), line, "said in the log before the stop");
});

test("a server that dies on its own ends the view, and says so in the log", { timeout: 40_000 }, async (t) => {
  const f = fixture(t);
  const started = f.run("--background", "--no-open", "--port", "0");
  const port = portOf(started.stdout);
  assert.ok(port, started.stdout);
  const url = `http://127.0.0.1:${port}/`;
  await (await fetch(new URL("__exit", url))).text();
  for (let i = 0; i < 40 && existsSync(join(f.state, "run")); i++) await delay(100);
  assert.equal(f.run("status").stdout, "Herdview stopped\n", "no instance is left behind a server that exited");
  assert.match(f.run("log").stdout, / Herdview failed: Herdview v2 exited on its own \(3\); see herdgate view log\n/);
});

test("view refuses conflicting flags, a bad port, --scope, an unknown option and words after a command", (t) => {
  const f = fixture(t);
  const refused = (args: string[], message: RegExp) => {
    const out = f.run(...args);
    assert.equal(out.status, 1, args.join(" "));
    assert.match(out.stderr, message);
  };
  refused(["--port", "70000"], /--port must be an integer from 0 to 65535/);
  refused(["--port"], /--port must be an integer from 0 to 65535/);
  refused(["--scope", "read"], /--scope is not a view option: the local view always has full access/);
  refused(["--no-such-flag"], /unknown view option: --no-such-flag/);
  refused(["--background", "--foreground"], /duplicate or conflicting --foreground/);
  refused(["status", "extra"], /usage: herdgate view/);
  refused(["stop", "--port", "1"], /usage: herdgate view/);
  assert.equal(existsSync(join(f.state, "run")), false, "nothing was started");
});

test("view names the one thing missing: no herdview_v2, no build, no dependencies", (t) => {
  const f = fixture(t);
  const none = spawnSync(process.execPath, [cli, "view", "--no-open"], { env: { ...f.env, HERDVIEW_V2_DIR: join(f.home, "nowhere") }, encoding: "utf8", cwd: f.home });
  assert.equal(none.status, 1);
  assert.match(none.stderr, /Herdview v2 is not at .*nowhere.*and this package carries no built Herdview v2 \(no dist\/view-v2\/herdview_v2\/server\/main\.js\): run the command from a herdgate checkout, or point HERDVIEW_V2_DIR at a herdview_v2\/./);

  const { v2: unbuilt } = fixture(t, { build: false });
  const build = spawnSync(process.execPath, [cli, "view", "--no-open"], { env: { ...f.env, HERDVIEW_V2_DIR: unbuilt }, encoding: "utf8", cwd: f.home });
  assert.equal(build.status, 1);
  assert.match(build.stderr, /Herdview v2 is not built in .*herdview_v2: run `npm --prefix herdview_v2 ci && npm --prefix herdview_v2 run build` there first, or pass --dev/);

  const { v2: nodeps } = fixture(t, { deps: false });
  const deps = spawnSync(process.execPath, [cli, "view", "--no-open", "--dev"], { env: { ...f.env, HERDVIEW_V2_DIR: nodeps }, encoding: "utf8", cwd: f.home });
  assert.equal(deps.status, 1);
  assert.match(deps.stderr, /Herdview v2's dependencies are not installed in .*: run `npm --prefix herdview_v2 ci`/);

  assert.equal(requireV2(locateV2({ HERDVIEW_V2_DIR: f.v2 }), false), undefined, "and nothing is missing in the fixture");
});

test("a Node that cannot run TypeScript is told so before anything starts", (t) => {
  assert.deepEqual(["22.6.0", "22.17.9", "20.19.0"].filter((version) => runsTypeScript(version)), []);
  assert.deepEqual(["22.18.0", "22.23.5", "24.0.0"].filter((version) => !runsTypeScript(version)), []);
  const f = fixture(t);
  const v2 = locateV2({ HERDVIEW_V2_DIR: f.v2 });
  const words = /^Herdview v2's server is TypeScript and Node\.js 22\.14\.0 here cannot run it: Node\.js 22\.18 or newer does \(this package asks for 22\.20\)\.$/;
  assert.throws(() => requireV2(v2, false, "22.14.0"), { message: words }, "the Node the laptop had on 2026-12-20");
  assert.throws(() => requireV2(v2, true, "22.14.0"), { message: words }, "--dev changes nothing here");
  assert.equal(requireV2(v2, false, "22.18.0"), undefined, "the first Node that runs it");
  assert.equal(requireV2(v2, false), undefined, "and the Node running the test");
});

test("view refuses an occupied port, without waiting for the server's own timeout", { timeout: 30_000 }, async (t) => {
  const f = fixture(t);
  const busy = netServer();
  busy.listen(0, "127.0.0.1");
  await new Promise<void>((done) => busy.once("listening", done));
  t.after(() => busy.close());
  const port = (busy.address() as AddressInfo).port;
  const startedAt = Date.now();
  const out = f.run("--no-open", "--port", String(port));
  assert.equal(out.status, 1, out.stdout);
  assert.match(out.stderr, new RegExp(`port ${port} is in use; choose a different --port`));
  assert.ok(Date.now() - startedAt < 15_000, "said when the server said it, not when the start timed out");
  assert.equal(existsSync(join(f.state, "run")), false);
});

test("statePaths: HERDGATE_VIEW_STATE moves the whole directory, where every bridge keeps the remembered pairings", (t) => {
  const home = mkdtempSync(join(tmpdir(), "hg-view-state-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const previous = { HERDGATE_VIEW_STATE: process.env.HERDGATE_VIEW_STATE, XDG_STATE_HOME: process.env.XDG_STATE_HOME };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  });
  const dir = join(home, "elsewhere");
  process.env.HERDGATE_VIEW_STATE = dir;
  assert.deepEqual(statePaths(), { dir, run: join(dir, "run"), info: join(dir, "run", "instance.json"), log: join(dir, "view.log") });
  delete process.env.HERDGATE_VIEW_STATE;
  process.env.XDG_STATE_HOME = join(home, "xdg");
  const expected = process.platform === "win32" ? join(process.env.LOCALAPPDATA ?? join(home, "AppData", "Local"), "herdgate", "view")
    : process.platform === "darwin" ? join(homedir(), "Library", "Application Support", "herdgate", "view")
    : join(home, "xdg", "herdgate", "view");
  assert.equal(statePaths().dir, expected);
});

test("findHerdr: an explicit path decides, then the Windows pilot install (newest first), then PATH", (t) => {
  const home = mkdtempSync(join(tmpdir(), "hg-view-bin-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const sep = process.platform === "win32" ? "\\" : "/";
  const at = (...parts: string[]) => parts.join(sep);
  const exe = (rel: string, mode = 0o755) => { const file = at(home, rel); mkdirSync(join(file, ".."), { recursive: true }); writeFileSync(file, "#!/bin/sh\n"); chmodSync(file, mode); return file; };
  const asked = (answer: (file: string) => boolean) => { const seen: string[] = []; const runnable = (file: string) => { seen.push(file); return answer(file); }; return { seen, runnable }; };

  // On this host the real check runs: a non-executable file is skipped, a runnable one is found.
  const a = exe("a/herdr"), b = exe("b/herdr", 0o644), c = exe("c/herdr");
  assert.equal(findHerdr({ PATH: [at(home, "x"), join(home, "b"), join(home, "c")].join(delimiter) }), c);
  assert.equal(findHerdr({ PATH: [at(home, "a"), at(home, "b"), join(home, "c")].join(delimiter) }), a);
  assert.equal(findHerdr({ PATH: at(home, "b") }), null, "present but not runnable is not found");
  assert.equal(findHerdr({ PATH: "" }), null);
  assert.equal(findHerdr({ HERDVIEW_HERDR_BIN: c, HERDGATE_HERDR_BIN: a, PATH: at(home, "a") }), c, "Herdview's own variable first");
  assert.equal(findHerdr({ HERDGATE_HERDR_BIN: a, PATH: at(home, "c") }), a);
  assert.equal(findHerdr({ HERDVIEW_HERDR_BIN: join(home, "missing"), PATH: at(home, "a") }), null, "an explicit path is never second-guessed");

  // Windows: the order only (the check is injected, the host may not be Windows; the pilot folder is read
  // with this host's rules, which on Windows are the same).
  const local = join(home, "Local");
  for (const v of ["v0.9.5", "v0.9.10", "v0.9.9", "notes"]) mkdirSync(join(local, "HerdrPilot", v), { recursive: true });
  const pilot = (v: string) => join(local, "HerdrPilot", v, "herdr.exe");
  const order = asked(() => false);
  assert.equal(findHerdr({ LOCALAPPDATA: local, PATH: "D:\\tools;D:\\bin" }, "win32", order.runnable), null);
  assert.deepEqual(order.seen, [pilot("v0.9.10"), pilot("v0.9.9"), pilot("v0.9.5"), "D:\\tools\\herdr.exe", "D:\\bin\\herdr.exe"]);
  assert.equal(findHerdr({ LOCALAPPDATA: local, PATH: "D:\\bin" }, "win32", (file) => file === pilot("v0.9.5")), pilot("v0.9.5"));
  assert.equal(findHerdr({ PATH: "D:\\bin" }, "win32", (file) => file === "D:\\bin\\herdr.exe"), "D:\\bin\\herdr.exe", "no LOCALAPPDATA: PATH");
  assert.equal(findHerdr({ LOCALAPPDATA: join(home, "no-pilot"), PATH: "" }, "win32", () => true), null, "a missing pilot folder is not an error");
});

// ---- From an npm install: what the package carries (no herdview_v2/ source, no Next) ----

/** The server as an install carries it — plain JS. It answers with the two things the command must have passed on: the pages directory and its own working directory. */
const PACKED_STUB = `import http from "node:http";
const port = Number(process.env.HERDVIEW_V2_PORT ?? 7475);
const server = http.createServer((req, res) => {
  if (req.url === "/herdview/health") { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, backends: [] })); return; }
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ static: process.env.HERDVIEW_V2_STATIC ?? null, cwd: process.cwd() }));
});
server.listen(port, "127.0.0.1", () => { console.log(\`herdview_v2-server: listening on http://127.0.0.1:\${server.address().port}\`); });
process.on("SIGTERM", () => server.close(() => process.exit(0)));
`;

/** A package as an install has it: this package's own `src/host/view.mjs`, the compiled server, the pages, and `ws`; `pages` and `ws` leave one of them out. */
function packedPackage(t: { after: (fn: () => void) => void }, { pages = true, ws = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), "hg-view-pkg-"));
  const server = join(home, "dist", "view-v2", "herdview_v2", "server");
  mkdirSync(server, { recursive: true });
  writeFileSync(join(server, "main.js"), PACKED_STUB);
  const pagesDir = join(home, "herdview_v2", "out-pkg");
  if (pages) {
    mkdirSync(pagesDir, { recursive: true });
    writeFileSync(join(pagesDir, "index.html"), "<html></html>");
    writeFileSync(join(pagesDir, "csp-hashes.json"), "{}");
  }
  if (ws) { mkdirSync(join(home, "node_modules", "ws"), { recursive: true }); writeFileSync(join(home, "node_modules", "ws", "package.json"), '{"name":"ws"}'); }
  mkdirSync(join(home, "src", "host"), { recursive: true });
  const view = join(home, "src", "host", "view.mjs");
  writeFileSync(view, readFileSync(join(repo, "src", "host", "view.mjs")));
  const state = join(home, "state");
  const bin = join(home, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "xdg-open"), '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  const env = {
    ...process.env, HERDVIEW_DEVICE_STORE: "0", HERDGATE_VIEW_STATE: state,
    HERDVIEW_V2_DIR: undefined, HERDVIEW_HERDR_BIN: undefined, HERDGATE_HERDR_BIN: undefined, HERDVIEW_V2_PORT: undefined, HERDVIEW_V2_HOST: undefined,
    PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
  };
  t.after(() => { stopWhatStillRuns(state, (dir) => dir.startsWith(home)); rmSync(home, { recursive: true, force: true }); });
  // The package's own command, the way `herdgate view` loads it: its root is this package's.
  const run = (...args: string[]) => spawnSync(process.execPath, ["--input-type=module", "-e", "const m = await import(process.argv[1]); await m.runView(process.argv.slice(2));", view, ...args], { env, cwd: home, encoding: "utf8", timeout: 20_000 });
  return { home, view, pagesDir, server, state, env, run };
}

test("from an npm install, the view serves what the package carries: the compiled server with the pages directory, and --dev is refused", { timeout: 40_000 }, async (t) => {
  const f = packedPackage(t);
  const { locateV2: locate, requireV2: needs } = await import(pathToFileURL(f.view).href);
  const v2 = locate({});
  assert.deepEqual({ entry: v2.entry, static: v2.static, built: v2.built }, { entry: join(f.server, "main.js"), static: f.pagesDir, built: false });
  assert.equal(needs(v2, false, "22.14.0"), undefined, "plain JS: the Node that cannot run TypeScript is not asked");
  assert.throws(() => needs(v2, true, "22.14.0"), { message: /--dev needs a checkout with herdview_v2\/: the Herdview v2 this package carries is a static build/ });
  assert.equal(locate({ HERDVIEW_V2_DIR: join(f.home, "nowhere") }).entry, null, "a directory named by HERDVIEW_V2_DIR is not second-guessed by the package's build");

  const start = f.run("--no-open", "--background", "--port", "0");
  assert.equal(start.status, 0, start.stderr);
  assert.match(start.stdout, /^Herdview v2: .*herdview_v2\/out-pkg$/m);
  const port = portOf(start.stdout);
  assert.ok(port, start.stdout);
  const served = await (await fetch(`http://127.0.0.1:${port}/`)).json() as { static: string | null; cwd: string };
  assert.deepEqual(served, { static: f.pagesDir, cwd: f.server }, "the pages directory in HERDVIEW_V2_STATIC, the server's own directory as its working directory");
  const status = f.run("status");
  assert.equal(status.status, 0, status.stderr);
  assert.match(status.stdout, /^Herdview v2: .*herdview_v2\/out-pkg$/m, "status names the pages, as the start did");
  const stop = f.run("stop");
  assert.equal(stop.status, 0, stop.stderr);
});

test("a package that carries half of Herdview v2, or no ws beside it, is named before anything starts", async (t) => {
  const noPages = packedPackage(t, { pages: false });
  const noPagesView = await import(pathToFileURL(noPages.view).href);
  assert.equal(noPagesView.locateV2({}).entry, null, "a server without its pages is not a Herdview v2");
  assert.throws(() => noPagesView.requireV2(noPagesView.locateV2({}), false), { message: /carries no built Herdview v2 \(no dist\/view-v2\/herdview_v2\/server\/main\.js\)/ });
  const run = noPages.run("--no-open");
  assert.equal(run.status, 1);
  assert.match(run.stderr, /carries no built Herdview v2/);

  const noWs = packedPackage(t, { ws: false });
  const noWsView = await import(pathToFileURL(noWs.view).href);
  assert.throws(() => noWsView.requireV2(noWsView.locateV2({}), false), { message: /Herdview v2's dependency ws is not installed beside dist\/view-v2\/herdview_v2\/server\/main\.js: install this package again/ });

  const whole = packedPackage(t);
  const dev = whole.run("--dev", "--no-open");
  assert.equal(dev.status, 1);
  assert.match(dev.stderr, /--dev needs a checkout with herdview_v2\//);
});

const real = join(repo, "herdview_v2");
const realBuilt = existsSync(join(real, ".next", "BUILD_ID")) && existsSync(join(real, "node_modules", "next", "package.json"));

test("view serves the real herdview_v2/ when it is built in this checkout", { timeout: 60_000, skip: !realBuilt && "run npm --prefix herdview_v2 ci && npm --prefix herdview_v2 run build first" }, async (t) => {
  const home = mkdtempSync(join(tmpdir(), "hg-view-real-"));
  const state = join(home, "state");
  t.after(() => { stopWhatStillRuns(state, (dir) => dir === real); rmSync(home, { recursive: true, force: true }); });
  const env = { ...process.env, HERDVIEW_V2_DIR: real, HERDGATE_VIEW_STATE: state, HERDVIEW_DEVICE_STORE: "0", HERDVIEW_V2_PORT: undefined };
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "view", ...args], { env, encoding: "utf8", timeout: 50_000 });
  const startedAt = Date.now();
  const started = run("--background", "--no-open", "--port", "0");
  assert.equal(started.status, 0, started.stderr);
  const port = portOf(started.stdout);
  assert.ok(port, started.stdout);
  const url = `http://127.0.0.1:${port}/`;
  try {
    for (const path of ["/", "/shell.json", "/sw.js"]) {
      const res = await fetch(new URL(path, url), { signal: AbortSignal.timeout(10_000) });
      assert.equal(res.status, 200, path);
      await res.arrayBuffer();
    }
    const { body } = await health(url);
    assert.equal(body.ok, true);
    assert.deepEqual(body.backends.map((b) => b.name).sort(), ["hc", "tui"]);
    const status = run("status");
    assert.equal(status.status, 0, status.stderr);
    assert.match(status.stdout, new RegExp(`^Herdview running: ${url.replace(/[.]/g, "\\.")} \\(scope act\\)$`, "m"));
    assert.match(status.stdout, /^Backends: (hc|tui) (online|offline), (hc|tui) (online|offline)$/m);
    assert.match(status.stdout, new RegExp(`^Herdview v2: ${real}$`, "m"));
  } finally {
    const stopped = run("stop");
    assert.equal(stopped.stdout, "Herdview stopped\n", stopped.stderr);
  }
  assert.ok(Date.now() - startedAt < 30_000, `the real server came up in ${Date.now() - startedAt} ms`);
  assert.equal(existsSync(join(state, "run")), false);
});
