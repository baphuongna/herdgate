#!/usr/bin/env node
// One command for the browser gates: build what the selected suites need, run each suite
// on an isolated build with its own timeout, rerun once on a known quirk, refuse to run a
// real fixture suite beside leftover tabs, stop its own fixture children, and write report.json + report.md with a hash
// the parent (or `herdgate agents verify`) can pin as evidence.
//
//   npm run verify -- --out <dir> [--changed <base>] [--at <sha>] [--only a,b] [--builds web,preview,kit]
//                            [--real] [--concurrency n] [--include-known-fail] [--dry-run]
//
// `--at <sha>` checks out that commit detached under <dir>/checkout with node_modules linked,
// so a report always names the tree it measured. Nothing here touches an active dist or bridge.
//
// The report is read back by `herdgate agents verify` (plugin/agents/server/verify-proof.mjs), which
// recomputes the hash from the bytes and binds the run to a request: `worktree` and `runner` say where
// and with what it ran, every skipped job carries a machine-readable `skipKind`, and a failed or timed-out
// job says why in `reason`. Only fields are ever added; `v` stays 1 and the hash is of the saved file.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { accessSync, constants, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

export const MANIFEST = fileURLToPath(new URL("../test/ui/manifest.json", import.meta.url));
/** A suite's file: `<name>-firefox.mjs`, or `<name>-<browser>.mjs` for a suite that names another driver (`browser` in the manifest). */
export const SUITE_FILE = (name, browser = "firefox") => `herdview_v2/test/ui/${name}-${browser}.mjs`;
const HELPER = "herdview_v2/test/ui/firefox.mjs";

/** A small glob: `**` crosses directories, `*` within one name, anything else is literal. */
export function globToRegExp(glob) {
  let source = "";
  for (let i = 0; i < glob.length; i++) {
    const char = glob[i];
    if (char === "*" && glob[i + 1] === "*") { source += ".+"; i++; }
    else if (char === "*") source += "[^/]*";
    else source += char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

export function loadManifest(path = MANIFEST) {
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  if (manifest.v !== 1 || !Array.isArray(manifest.suites) || !manifest.builds || !manifest.inputs) throw new Error(`${path}: not a v1 manifest`);
  const names = new Set();
  for (const suite of manifest.suites) {
    if (!/^[a-z0-9-]+$/.test(suite.name ?? "")) throw new Error(`${path}: bad suite name ${JSON.stringify(suite.name)}`);
    if (names.has(suite.name)) throw new Error(`${path}: suite ${suite.name} listed twice`);
    names.add(suite.name);
    if (!suite.serves && !suite.builds?.length) throw new Error(`${path}: ${suite.name} needs builds or serves`);
    for (const build of suite.builds ?? []) if (!manifest.builds[build]) throw new Error(`${path}: ${suite.name} needs unknown build ${build}`);
    for (const build of suite.extraBuilds ?? []) if (!manifest.builds[build]) throw new Error(`${path}: ${suite.name} needs unknown extraBuild ${build}`);
    if (suite.serves && !manifest.builds[suite.serves] && suite.serves !== "preview") throw new Error(`${path}: ${suite.name} serves unknown ${suite.serves}`);
  }
  return manifest;
}

/** The input globs of a suite: named sets (with `@default` as a shorthand), explicit globs, its own file and the helper. */
export function inputsOf(manifest, suite) {
  const out = new Set([SUITE_FILE(suite.name, suite.browser), HELPER]);
  const walk = list => { for (const item of list ?? []) { const set = item === "@default" ? manifest.inputs.default : manifest.inputs[item]; if (set) walk(set); else out.add(item); } };
  walk(suite.inputs ?? ["@default"]);
  return [...out].map(globToRegExp);
}

/** `run` jobs for the suite on each requested lane, or why it is skipped.
 *  A skipped job carries `skipKind` for a machine (the plugin decides `partial` from it) beside the
 *  human `reason`; the five kinds are `selected` (--only), `known_fail`, `changed` (no input changed),
 *  `real_fixture` (needs --real) and `builds` (lane not in --builds). */
export function select(manifest, { changed = null, only = null, builds = null, real = false, includeKnownFail = false, now = Date.now() } = {}) {
  const chosen = only ? new Set(only) : null;
  const lanes = builds ? new Set(builds) : null;
  const jobs = [];
  for (const suite of manifest.suites) {
    const skip = (skipKind, why) => jobs.push({ suite: suite.name, build: null, status: "skipped", skipKind, reason: why });
    if (chosen && !chosen.has(suite.name)) { skip("selected", "not selected (--only)"); continue; }
    if (suite.knownFail && !includeKnownFail) { skip("known_fail", `known fail: ${suite.knownFail.reason}${suite.knownFail.until ? ` (until ${suite.knownFail.until})` : ""}`); continue; }
    if (changed && !inputsOf(manifest, suite).some(re => changed.some(file => re.test(file)))) { skip("changed", "no input changed"); continue; }
    if (suite.fixture === "real" && !real) { skip("real_fixture", "real fixture: give --real"); continue; }
    const wanted = suite.serves ? [suite.serves] : suite.builds;
    const laneList = lanes ? wanted.filter(build => lanes.has(build)) : [wanted[0]];
    if (!laneList.length) { skip("builds", `builds ${wanted.join(",")} not in --builds`); continue; }
    for (const build of laneList) jobs.push({ suite: suite.name, build, status: "queued", proves: suite.proves ?? null, argv: suite.argv ?? null });
  }
  return jobs;
}

/** Queue order: exclusive suites run alone, so they are scheduled after the parallel work drains. */
export function plan(jobs, concurrency) {
  const queued = jobs.filter(job => job.status === "queued");
  const parallel = queued.filter(job => !job.exclusive), exclusive = queued.filter(job => job.exclusive);
  return { concurrency: Math.max(1, Math.min(concurrency, parallel.length || 1)), order: [...parallel.map(j => j.suite + ":" + j.build), ...exclusive.map(j => j.suite + ":" + j.build)] };
}

/** Tabs a real suite left in the fixture: the first `baseline` are the fixture's own. */
export function leftoverTabs(baseline, tabs) {
  return (tabs ?? []).slice(baseline);
}

/** A known quirk is rerun once; the rerun is the answer, and the report says so. */
export function rerunOn(suite, output) {
  return Boolean(suite?.quirk?.rerunOn) && new RegExp(suite.quirk.rerunOn).test(output ?? "");
}

/** Why a job failed, in one line for a machine: the log's first `not ok …` or `✖`/`×` line (cut at 240
 *  characters), else the exit code. The log itself stays in the report directory. */
export function failureReason(output, exit) {
  const line = String(output ?? "").split("\n").map(text => text.trimStart()).find(text => /^(?:not ok |✖|×)/.test(text));
  return line ? line.replace(/\s+$/, "").slice(0, 240) : `exit ${exit}`;
}

export function reportHash(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

export function renderReport(report) {
  const s = report.summary;
  const head = [`# Herdview verify — ${report.exit === 0 ? "PASS" : "FAIL"}`, "",
    `- head \`${(report.head ?? "unknown").slice(0, 12)}\`${report.dirty ? " (dirty working tree)" : ""}${report.at ? ` at \`${report.at.slice(0, 12)}\` (detached checkout)` : ""}`,
    `- ${report.changed === null ? "every suite" : `${report.changed.length} changed file(s)`}; ${s.pass} pass, ${s.fail} fail, ${s.timeout} timeout, ${s.refused} refused, ${s.skipped} skipped; ${Math.round((report.finishedAt - report.startedAt) / 1000)} s`,
    `- report ${report.hash}`,
    ...(report.error ? [`- error: ${report.error}`] : []),
    ...(report.fixture ? [`- fixture \`${report.fixture.scratch}\`: ${report.fixture.baselineTabs} baseline tab(s); pids ${(report.fixture.pids ?? []).join(", ")}; ${report.fixture.stopped === false ? "NOT stopped" : "stopped"}`] : []), "",
    "| suite | build | status | exit | time | note |", "|---|---|---|---|---|---|"];
  const rows = report.jobs.map(job => `| ${job.suite} | ${job.build ?? "—"} | ${job.status} | ${job.exit ?? ""} | ${job.durationMs ? `${Math.round(job.durationMs / 1000)} s` : ""} | ${[job.rerun ? "rerun on quirk" : "", job.reason ?? "", job.log ? `\`${job.log.split("/").slice(-2).join("/")}\`` : ""].filter(Boolean).join("; ")} |`);
  return [...head, ...rows, ""].join("\n");
}

const run = (command, args, { cwd, env = process.env, timeout = 60_000, check = false, tool = false } = {}) => {
  const target = tool ? shellFor(command) : { command, shell: false };
  const r = spawnSync(target.command, args, { cwd, env, encoding: "utf8", timeout, maxBuffer: 64 * 1024 * 1024, shell: target.shell });
  if (r.error) throw r.error;
  if (check && r.status !== 0) throw new Error(`${command} ${args.join(" ")}: ${(r.stderr || r.stdout || "").trim()}`);
  return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
};
// A build tool as the app sees it: the build package's own node_modules, herdview_v2's, the repository's, then PATH.
export function toolFor(root, name, pkgDir = "herdview_v2") {
  // Windows installs `<name>.cmd` shims, not the extensionless script, and a .cmd runs only through a shell.
  const candidates = process.platform === "win32" ? [`${name}.cmd`, name] : [name];
  const dirs = new Set([pkgDir ? `${pkgDir}/node_modules/.bin` : null, "herdview_v2/node_modules/.bin", "node_modules/.bin"].filter(Boolean));
  for (const dir of dirs) {
    for (const file of candidates) {
      const path = join(root, dir, file);
      if (existsSync(path)) return path;
    }
  }
  return name;
}
/** Spawn options for a tool resolved by `toolFor`: a Windows .cmd shim needs `shell: true` (and a quoted path). */
export function shellFor(command) {
  const isShim = /\.(cmd|bat)$/i.test(command) || !/[\\/]/.test(command); // a bare name on Windows resolves to a .cmd via PATH too
  const needsShell = process.platform === "win32" && isShim;
  return needsShell ? { command: `"${command}"`, shell: true } : { command, shell: false };
}
// Git facts the report rests on: a failure here is the run's error, not an empty field.
const git = (args, cwd) => run("git", args, { cwd, check: true }).stdout.trim();

async function freePort() {
  const server = createServer();
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address();
  await new Promise(ok => server.close(ok));
  return port;
}

/** Polls `fn` (sync or async; a throw or a rejection is "not yet") until it returns a truthy value. */
export async function waitFor(fn, { timeoutMs = 30_000, every = 100 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await Promise.resolve().then(fn).catch(() => null);
    if (value) return value;
    await delay(every);
  }
  throw new Error("not ready in time");
}

// The native backend checks X_OK on the supplied path; a PATH name is not a file there.
export function resolveFixtureBin(name, env = process.env, cwd = process.cwd()) {
  const result = run("/bin/sh", ["-c", 'command -v -- "$1"', "sh", name], { env, cwd });
  if (result.code === 0 && result.stdout.trim()) {
    const path = resolve(cwd, result.stdout.trimEnd());
    try { accessSync(path, constants.X_OK); if (statSync(path).isFile()) return path; } catch {}
  }
  throw new Error(`--real: executable ${JSON.stringify(name)} not found (check PATH, HV_HERDR_BIN or HV_HC_BIN)`);
}

export function resolvePiTui(env = process.env) {
  const releases = join(env.HOME ?? homedir(), ".pi/agent/install/releases");
  const dist = release => join(releases, release, "node_modules/@earendil-works/pi-tui/dist");
  const usable = dir => { try { return statSync(join(dir, "index.js")).isFile(); } catch { return false; } };
  if (env.HV_PI_TUI_DIST !== undefined) {
    const dir = resolve(env.HV_PI_TUI_DIST);
    if (usable(dir)) return dir;
    throw new Error(`--real: HV_PI_TUI_DIST has no index.js: ${dir}`);
  }
  const latest = (existsSync(releases) ? readdirSync(releases) : [])
    .filter(name => /^\d+\.\d+\.\d+(?:[-+].+)?$/.test(name))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map(dist).find(usable);
  if (!latest) throw new Error(`--real: pi-tui/dist/index.js not found below ${releases}; set HV_PI_TUI_DIST`);
  return latest;
}

// A session name alone is shared by all runs. Match complete env entries containing this scratch.
function fixtureProcesses(scratch, herdrSocket, hcSocket) {
  const markers = new Set([`XDG_CONFIG_HOME=${join(scratch, "config")}`, `HERDR_SOCKET_PATH=${herdrSocket}`, `HC_SOCKET=${hcSocket}`]);
  const owns = pid => {
    try { return readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").some(entry => markers.has(entry)); }
    catch (error) { if (!["ENOENT", "ESRCH", "EACCES", "EPERM"].includes(error.code)) throw error; return false; }
  };
  return { owns, list: () => readdirSync("/proc").filter(pid => /^\d+$/.test(pid) && owns(pid)).map(Number) };
}

export async function fixtureUp({ herdr = "herdr", hc = "herdr-core", env = process.env, readyTimeoutMs = 30_000 } = {}) {
  if (process.platform !== "linux") throw new Error("--real requires Linux /proc for isolated fixture teardown");
  const scratch = mkdtempSync(join(tmpdir(), "hv-real."));
  const fixtureEnv = {
    PATH: env.PATH, HOME: scratch, SHELL: "/bin/bash", TERM: "xterm-256color", LANG: env.LANG ?? "C.UTF-8",
    XDG_CONFIG_HOME: join(scratch, "config"), XDG_DATA_HOME: join(scratch, "data"), XDG_STATE_HOME: join(scratch, "state"),
  };
  const hcSocket = join(scratch, "hc.sock");
  const pids = [];
  const herdrSocket = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
  const children = [];
  let failure, handedOff = false;
  const start = (command, args, extra) => {
    const child = spawn(command, args, { cwd: scratch, env: { ...fixtureEnv, ...extra }, stdio: "ignore" });
    const exited = new Promise(resolve => {
      child.once("error", error => { failure ??= error; resolve(); });
      child.once("exit", (code, signal) => { failure ??= new Error(`${command} exited (${code ?? signal})`); resolve(); });
    });
    children.push({ child, exited });
    if (child.pid) pids.push(child.pid);
  };
  const stop = async () => {
    const processes = fixtureProcesses(scratch, herdrSocket, hcSocket);
    const signalOwned = (pid, signal) => {
      if (!processes.owns(pid)) return;
      try { process.kill(pid, signal); if (!pids.includes(pid)) pids.push(pid); }
      catch (error) { if (error.code !== "ESRCH") throw error; }
    };
    // Stop both direct children and detached/reparented processes (including tmux and hc holders).
    // Rescan after the creators have stopped, before removing the ownership markers on disk.
    for (const { child } of children) child.kill("SIGTERM");
    for (const pid of processes.list()) signalOwned(pid, "SIGTERM");
    const exited = Promise.all(children.map(c => c.exited));
    await Promise.race([exited, delay(2000, undefined, { ref: false })]);
    for (const { child } of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await exited;
    const deadline = Date.now() + 5000;
    for (let remaining; (remaining = processes.list()).length;) {
      if (Date.now() >= deadline) throw new Error(`fixture ${scratch} still has live PIDs: ${remaining.join(", ")}`);
      for (const pid of remaining) signalOwned(pid, "SIGKILL");
      await delay(100);
    }
    rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
  };
  try {
    mkdirSync(dirname(herdrSocket), { recursive: true });
    start(hc, ["serve"], { HC_SOCKET: hcSocket, HC_SESSION: "herdview-fixture" });
    start(herdr, ["--session", "hv-e2e", "server"], { HERDR_SOCKET_PATH: herdrSocket });
    await waitFor(() => failure || (existsSync(hcSocket) && existsSync(herdrSocket)), { timeoutMs: readyTimeoutMs });
    if (failure) throw failure;
    // A bare 0.9.5 session has zero tabs; suites seed and remove their own workspace.
    const baseline = (await snapshotTabs(herdrSocket)).length;
    handedOff = true;
    return { scratch, herdrSocket, baseline, pids, stop };
  } finally {
    if (!handedOff) await stop();
  }
}

async function snapshotTabs(socket) {
  const { NdjsonClient } = await import(new URL("../adapter/index.ts", import.meta.url).href);
  const tui = new NdjsonClient(socket, 2000);
  try {
    const snapshot = await tui.request("session.snapshot", {}).then(v => v.snapshot ?? v);
    return snapshot.tabs ?? [];
  } finally { tui.close?.(); }
}

function spawnSuite(file, args, { cwd, env, logFile }) {
  return new Promise(ok => {
    const started = Date.now();
    const child = spawn(process.execPath, [file, ...args], { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", d => { output += d; });
    child.stderr.on("data", d => { output += d; });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, suiteTimeout(env));
    child.once("exit", (code, signal) => {
      clearTimeout(timer);
      mkdirSync(dirname(logFile), { recursive: true });
      writeFileSync(logFile, output);
      ok({ exit: code ?? (signal ? 128 : 1), signal, timedOut, output, durationMs: Date.now() - started });
    });
  });
}
const suiteTimeout = env => Number(env.HV_SUITE_TIMEOUT_MS ?? 0) || undefined;

/** The one pass: everything above, in order, with the report written at the end whatever happened. */
export async function verify({ manifest = loadManifest(), root, out, changed = null, at = null, only = null, builds = null, real = false,
  concurrency = manifest.defaults?.concurrency ?? 3, includeKnownFail = false, dryRun = false, env = process.env, log = line => console.error(line) }) {
  out = resolve(out);
  mkdirSync(out, { recursive: true });
  const repo = git(["rev-parse", "--show-toplevel"], root ?? fileURLToPath(new URL("../", import.meta.url)));
  // `runner` and `worktree` say what produced the report; the plugin shows them beside the hash.
  const report = { v: 1, startedAt: Date.now(), at, head: null, dirty: false, changed, builds: [], jobs: [], exit: 1,
    runner: { node: process.version, platform: process.platform }, worktree: null };
  let checkout = null, preview = null, fixture = null;
  try {
    let cwd = repo;
    // The root the run measured: the checkout under --at, else the repository itself. Unknown stays null.
    try { report.worktree = git(["rev-parse", "--show-toplevel"], cwd) || null; } catch { report.worktree = null; }
    if (at) {
      const sha = git(["rev-parse", "--verify", `${at}^{commit}`], repo);
      checkout = join(out, "checkout");
      rmSync(checkout, { recursive: true, force: true });
      git(["worktree", "add", "--detach", checkout, sha], repo);
      // A detached checkout resolves dependencies through the repository that ran the command.
      for (const link of ["node_modules", "herdview_v2/node_modules", "herdview/node_modules"]) {
        const target = join(repo, link);
        if (existsSync(target) && !existsSync(join(checkout, link))) symlinkSync(target, join(checkout, link), "dir");
      }
      cwd = checkout;
      report.at = sha;
    }
    report.head = git(["rev-parse", "HEAD"], cwd);
    // No trim: the leading space of ` M path` is part of porcelain's format.
    const porcelain = () => run("git", ["status", "--porcelain"], { cwd, check: true }).stdout.split("\n").filter(Boolean);
    report.dirty = at ? false : porcelain().length > 0;
    if (changed) {
      let base;
      try { base = git(["rev-parse", "--verify", `${changed}^{commit}`], cwd); }
      catch (error) { throw new Error(`--changed ${changed}: not a commit (${error.message})`); }
      const files = new Set(git(["diff", "--name-only", `${base}...HEAD`], cwd).split("\n").filter(Boolean));
      if (!at) for (const line of porcelain()) files.add(line.slice(3).trim());
      report.changed = [...files].sort();
    }
    report.jobs = select(manifest, { changed: report.changed, only, builds, real, includeKnownFail });
    const queued = report.jobs.filter(job => job.status === "queued");
    const byName = name => manifest.suites.find(suite => suite.name === name);
    for (const job of queued) {
      const suite = byName(job.suite);
      // There is only one real Herdr fixture. Parallel jobs could both see an empty snapshot and
      // then change its focus and PTY sizes under each other, despite the leftover-tabs check.
      Object.assign(job, { exclusive: suite.fixture === "real" || Boolean(suite.exclusive), timeoutSec: suite.timeoutSec ?? manifest.defaults?.timeoutSec ?? 900 });
    }
    report.order = plan(queued, concurrency).order;
    if (dryRun) { report.exit = queued.length ? 0 : 1; report.dryRun = true; return finish(report, out); }

/** This run's Vite cache, under --out: Vite 8 keeps a per-project command lock at `<cacheDir>/lock`
 *  and refuses a second `build`/`preview` of the same root ("Found another Vite build process for this
 *  project") — measured 08/12, two verify runs in one checkout: 2 of 3 exit 1 on `build-web.log`). The two
 *  vite configs read HV_VITE_CACHE_DIR; a run that builds and serves from its own directory caches there too. */
function viteCache(out, build) {
  return { HV_VITE_CACHE_DIR: join(out, "vite-cache", build) };
}

    const app = join(cwd, "herdview_v2");
    // Builds run in the manifest's own order, not the queue's: `next build` for the static export clears `.next`
    // (it leaves its export markers there even with distDir out-next), so the `export` lane is declared first and
    // the server build (`web`, whose postbuild writes .next/csp-hashes.json) runs after it.
    const wanted = new Set(queued.map(job => job.build === "preview" ? manifest.preview.build : job.build));
    for (const job of queued) for (const extra of byName(job.suite)?.extraBuilds ?? []) wanted.add(extra);
    const needed = Object.keys(manifest.builds).filter(build => wanted.has(build));
    for (const build of needed) {
      const spec = manifest.builds[build];
      const pkgRoot = join(cwd, spec.cwd);
      if (!existsSync(join(pkgRoot, "node_modules"))) {
        throw new Error(`build ${build} needs ${spec.cwd}/node_modules: run \`npm ci\` in ${spec.cwd}/`);
      }
      const dir = join(out, "build", build);
      rmSync(dir, { recursive: true, force: true });
      const command = spec.command.map(arg => arg.replace("{out}", dir));
      log(`build ${build}: ${command.join(" ")}`);
      const started = Date.now();
      // `pre`: generated inputs a fresh checkout lacks (.tavrix is gitignored); what `npm run build`'s prebuild does.
      for (const pre of spec.pre ?? []) {
        const step = run(process.execPath, pre, { cwd: pkgRoot, env, timeout: 120_000 });
        if (step.code !== 0) throw new Error(`build ${build}: ${pre.join(" ")} failed: ${(step.stderr || step.stdout).trim()}`);
      }
      const result = run(toolFor(cwd, command[0], spec.cwd), command.slice(1), { cwd: pkgRoot, env: { ...env, ...(spec.env ?? {}), ...viteCache(out, build) }, timeout: 600_000, tool: true });
      // `post`: what `npm run build`'s postbuild does (writes .next/csp-hashes.json the server refuses to start without).
      if (result.code === 0) {
        for (const post of spec.post ?? []) {
          const step = run(process.execPath, post, { cwd: pkgRoot, env, timeout: 120_000 });
          result.stdout += `\n$ node ${post.join(" ")}\n${step.stdout}`; result.stderr += step.stderr;
          if (step.code !== 0) result.code = step.code;
        }
      }
      mkdirSync(join(out, "logs"), { recursive: true });
      writeFileSync(join(out, "logs", `build-${build}.log`), result.stdout + result.stderr);
      report.builds.push({ build, exit: result.code, durationMs: Date.now() - started, dir });
    }
    if (report.builds.some(b => b.exit !== 0)) throw new Error("a build failed; see logs/build-*.log");
    if (queued.some(job => job.build === "preview")) {
      const spec = manifest.preview;
      const port = await freePort();
      const dir = join(out, "build", spec.build);
      const command = spec.command.map(arg => arg.replace("{port}", String(port)).replace("{build}", dir));
      const target = shellFor(toolFor(cwd, command[0]));
      preview = spawn(target.command, command.slice(1), { cwd: app, env: { ...env, ...viteCache(out, spec.build) }, stdio: ["ignore", "pipe", "pipe"], shell: target.shell });
      await waitFor(async () => { try { return (await fetch(`http://127.0.0.1:${port}/`)).ok; } catch { return false; } }, { timeoutMs: 30_000 });
      report.preview = { url: `http://127.0.0.1:${port}` };
    }
    const realJobs = queued.filter(job => byName(job.suite).fixture === "real");
    let herdr, hc, piTui;
    if (realJobs.length) {
      herdr = resolveFixtureBin(env.HV_HERDR_BIN ?? "herdr", env);
      hc = resolveFixtureBin(env.HV_HC_BIN ?? "herdr-core", env);
      if (realJobs.some(job => job.argv?.some(arg => arg.includes("{piTui}")))) piTui = resolvePiTui(env);
      fixture = await fixtureUp({ herdr, hc, env });
      report.fixture = { scratch: fixture.scratch, baselineTabs: fixture.baseline, pids: fixture.pids };
    }
    const argsFor = job => {
      const suite = byName(job.suite);
      const fill = arg => arg
        .replace(/\{build:([a-z0-9-]+)\}/g, (_, name) => join(out, "build", name))
        .replace("{build}", join(out, "build", job.build))
        .replace("{url}", report.preview?.url ?? "")
        .replace("{scratch}", fixture?.scratch ?? "").replace("{herdr}", herdr ?? "").replace("{hc}", hc ?? "").replace("{piTui}", piTui ?? "");
      return (suite.argv ?? [suite.serves === "preview" ? "{url}" : "{build}"]).map(fill);
    };
    const execute = async job => {
      job.log = `logs/${job.suite}-${job.build}.log`;
      // A real suite must find the fixture as the suite before left it: leftover tabs are that suite's missing teardown.
      if (byName(job.suite).fixture === "real") {
        const leftovers = leftoverTabs(fixture.baseline, await snapshotTabs(fixture.herdrSocket));
        if (leftovers.length) {
          job.status = "refused"; job.reason = `${leftovers.length} leftover tab(s) in the fixture: the suite before did not close its tabs; close them (herdr tab close) or rerun on a fresh fixture`;
          job.leftovers = leftovers.map(tab => tab.tab_id ?? tab);
          return;
        }
      }
      const args = argsFor(job);
      log(`run ${job.suite} [${job.build}] ${args.join(" ")}`);
      let result = await spawnSuite(join(cwd, SUITE_FILE(job.suite, byName(job.suite).browser)), args, { cwd: app, env: { ...env, HV_SUITE_TIMEOUT_MS: String(job.timeoutSec * 1000) }, logFile: join(out, job.log) });
      job.exit = result.exit; job.durationMs = result.durationMs; job.timedOut = result.timedOut;
      if (result.exit !== 0 && rerunOn(byName(job.suite), result.output)) {
        job.rerun = true;
        result = await spawnSuite(join(cwd, SUITE_FILE(job.suite, byName(job.suite).browser)), args, { cwd: app, env: { ...env, HV_SUITE_TIMEOUT_MS: String(job.timeoutSec * 1000) }, logFile: join(out, job.log.replace(/\.log$/, ".rerun.log")) });
        job.exit = result.exit; job.durationMs += result.durationMs; job.timedOut = result.timedOut;
      }
      job.status = result.timedOut ? "timeout" : result.exit === 0 ? "pass" : "fail";
      if (result.timedOut) job.reason = `timeout after ${job.timeoutSec} s`;
      else if (job.status === "fail") job.reason = failureReason(result.output, job.exit);
    };
    const parallel = queued.filter(job => !job.exclusive), exclusive = queued.filter(job => job.exclusive);
    let cursor = 0;
    const worker = async () => { while (cursor < parallel.length) await execute(parallel[cursor++]); };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, parallel.length || 1)) }, worker));
    for (const job of exclusive) await execute(job);
  } catch (error) {
    report.error = String(error?.message ?? error);
  } finally {
    if (preview) { try { preview.kill("SIGTERM"); } catch {} }
    // The report is written after the teardown, so it can say whether the fixture is gone: a run that
    // leaves its fixture behind is not a clean pass, whatever its suites said.
    if (fixture) {
      if (report.fixture) report.fixture.stopped = false;
      try { await fixture.stop(); if (report.fixture) report.fixture.stopped = true; }
      catch (error) { report.error ??= String(error?.message ?? error); }
    }
    if (checkout) { try { git(["worktree", "remove", "--force", checkout], repo); } catch {} }
  }
  return finish(report, out);
}

export function finish(report, out) {
  // Epoch milliseconds like `startedAt`, so report.md can give the run's length (verify.d.mts `Report`).
  report.finishedAt = Date.now();
  report.summary = { pass: 0, fail: 0, timeout: 0, refused: 0, skipped: 0 };
  for (const job of report.jobs) report.summary[job.status] = (report.summary[job.status] ?? 0) + 1;
  if (report.dryRun) report.exit = report.jobs.some(job => job.status === "queued") ? 0 : 1;
  else report.exit = report.error || report.summary.fail || report.summary.timeout || report.summary.refused ? 1 : 0;
  const { hash: _h, ...body } = report;
  // The hash is of the file as saved, newline included, so anyone can recompute it from report.json.
  const text = `${JSON.stringify(body, null, 1)}\n`;
  report.hash = reportHash(text);
  mkdirSync(out, { recursive: true });
  const staged = join(out, `.report.json.${process.pid}`);
  writeFileSync(staged, text);
  renameSync(staged, join(out, "report.json"));
  writeFileSync(join(out, "report.md"), renderReport(report));
  writeFileSync(join(out, "report.hash"), report.hash + "\n");
  return report;
}

const ARGS = { "--out": "out", "--changed": "changed", "--at": "at", "--only": "only", "--builds": "builds", "--concurrency": "concurrency" };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const options = { only: null, builds: null, real: false, includeKnownFail: false, dryRun: false, concurrency: undefined };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--real") options.real = true;
    else if (arg === "--include-known-fail") options.includeKnownFail = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--help" || arg === "-h") { console.log("npm run verify -- --out <dir> [--changed <base>] [--at <sha>] [--only a,b] [--builds web,preview,kit] [--real] [--concurrency n] [--include-known-fail] [--dry-run]"); process.exit(0); }
    else if (ARGS[arg]) {
      const value = argv[++i];
      if (value === undefined) { console.error(`${arg} needs a value`); process.exit(2); }
      if (ARGS[arg] === "out") options.out = value;
      else if (ARGS[arg] === "changed") options.changed = value;
      else if (ARGS[arg] === "at") options.at = value;
      else if (ARGS[arg] === "only") options.only = value.split(",").filter(Boolean);
      else if (ARGS[arg] === "builds") options.builds = value.split(",").filter(Boolean);
      else if (ARGS[arg] === "concurrency") options.concurrency = Number(value);
    } else { console.error(`unknown option ${arg}`); process.exit(2); }
  }
  if (!options.out) { console.error("--out <dir> is required (reports, builds and logs go there)"); process.exit(2); }
  const report = await verify({ ...options, out: options.out });
  console.log(renderReport(report));
  process.exit(report.exit);
}
