#!/usr/bin/env node
// One command for the browser gates: build what the selected suites need, run each suite
// on an isolated build with its own timeout, rerun once on a known quirk, refuse to run a
// real fixture suite beside leftover tabs, and write report.json + report.md with a hash
// the parent (or `herdgate agents verify`) can pin as evidence.
//
//   npm run verify -- --out <dir> [--changed <base>] [--at <sha>] [--only a,b] [--builds web,operator]
//                            [--real] [--concurrency n] [--include-known-fail] [--dry-run]
//
// `--at <sha>` checks out that commit detached under <dir>/checkout with node_modules linked,
// so a report always names the tree it measured. Nothing here touches an active dist or bridge.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

export const MANIFEST = fileURLToPath(new URL("../test/ui/manifest.json", import.meta.url));
export const SUITE_FILE = name => `herdview/test/ui/${name}-firefox.mjs`;
const HELPER = "herdview/test/ui/firefox.mjs";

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
    if (suite.serves && !manifest.builds[suite.serves] && suite.serves !== "preview") throw new Error(`${path}: ${suite.name} serves unknown ${suite.serves}`);
  }
  return manifest;
}

/** The input globs of a suite: named sets (with `@default` as a shorthand), explicit globs, its own file and the helper. */
export function inputsOf(manifest, suite) {
  const out = new Set([SUITE_FILE(suite.name), HELPER]);
  const walk = list => { for (const item of list ?? []) { const set = item === "@default" ? manifest.inputs.default : manifest.inputs[item]; if (set) walk(set); else out.add(item); } };
  walk(suite.inputs ?? ["@default"]);
  return [...out].map(globToRegExp);
}

/** `run` jobs for the suite on each requested lane, or why it is skipped. */
export function select(manifest, { changed = null, only = null, builds = null, real = false, includeKnownFail = false, now = Date.now() } = {}) {
  const chosen = only ? new Set(only) : null;
  const lanes = builds ? new Set(builds) : null;
  const jobs = [];
  for (const suite of manifest.suites) {
    const skip = why => jobs.push({ suite: suite.name, build: null, status: "skipped", reason: why });
    if (chosen && !chosen.has(suite.name)) { skip("not selected (--only)"); continue; }
    if (suite.knownFail && !includeKnownFail) { skip(`known fail: ${suite.knownFail.reason}${suite.knownFail.until ? ` (until ${suite.knownFail.until})` : ""}`); continue; }
    if (changed && !inputsOf(manifest, suite).some(re => changed.some(file => re.test(file)))) { skip("no input changed"); continue; }
    if (suite.fixture === "real" && !real) { skip("real fixture: give --real"); continue; }
    const wanted = suite.serves ? [suite.serves] : suite.builds;
    const laneList = lanes ? wanted.filter(build => lanes.has(build)) : [wanted[0]];
    if (!laneList.length) { skip(`builds ${wanted.join(",")} not in --builds`); continue; }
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

export function reportHash(bytes) {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

export function renderReport(report) {
  const s = report.summary;
  const head = [`# Herdview verify — ${report.exit === 0 ? "PASS" : "FAIL"}`, "",
    `- head \`${(report.head ?? "unknown").slice(0, 12)}\`${report.dirty ? " (dirty working tree)" : ""}${report.at ? ` at \`${report.at.slice(0, 12)}\` (detached checkout)` : ""}`,
    `- ${report.changed === null ? "every suite" : `${report.changed.length} changed file(s)`}; ${s.pass} pass, ${s.fail} fail, ${s.timeout} timeout, ${s.refused} refused, ${s.skipped} skipped; ${Math.round((report.finishedAt - report.startedAt) / 1000)} s`,
    `- report ${report.hash}`, "",
    "| suite | build | status | exit | time | note |", "|---|---|---|---|---|---|"];
  const rows = report.jobs.map(job => `| ${job.suite} | ${job.build ?? "—"} | ${job.status} | ${job.exit ?? ""} | ${job.durationMs ? `${Math.round(job.durationMs / 1000)} s` : ""} | ${[job.rerun ? "rerun on quirk" : "", job.reason ?? "", job.log ? `\`${job.log.split("/").slice(-2).join("/")}\`` : ""].filter(Boolean).join("; ")} |`);
  return [...head, ...rows, ""].join("\n");
}

const run = (command, args, { cwd, env = process.env, timeout = 60_000, check = false } = {}) => {
  const r = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  if (check && r.status !== 0) throw new Error(`${command} ${args.join(" ")}: ${(r.stderr || r.stdout || "").trim()}`);
  return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
};
// A build tool as the app sees it: the app's own node_modules, the repository's, then PATH.
export function toolFor(root, name) {
  for (const dir of ["herdview/node_modules/.bin", "node_modules/.bin"]) {
    const path = join(root, dir, name);
    if (existsSync(path)) return path;
  }
  return name;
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

async function waitFor(fn, { timeoutMs = 30_000, every = 100 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await fn().catch(() => null);
    if (value) return value;
    await delay(every);
  }
  throw new Error("not ready in time");
}

// A disposable Herdr session + hc server under /tmp/hv-real.XXXXXX: the real suites refuse any
// other scratch path, and the session is used once and removed with the directory.
async function fixtureUp({ herdr = "herdr", hc = "herdr-core", env = process.env } = {}) {
  const scratch = mkdtempSync(join(tmpdir(), "hv-real."));
  mkdirSync(join(scratch, "config"), { recursive: true });
  const fixtureEnv = {
    PATH: env.PATH, HOME: env.HOME, SHELL: "/bin/bash", TERM: "xterm-256color", LANG: env.LANG ?? "C.UTF-8",
    XDG_CONFIG_HOME: join(scratch, "config"), XDG_DATA_HOME: join(scratch, "data"),
  };
  const children = [];
  const start = (command, args, extra = {}) => {
    const child = spawn(command, args, { cwd: scratch, env: { ...fixtureEnv, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
    let log = "";
    child.stdout.on("data", d => { log += d; });
    child.stderr.on("data", d => { log += d; });
    children.push({ child, log: () => log });
    return child;
  };
  const hcSocket = join(scratch, "hc.sock");
  start(hc, ["server", "start"], { HC_SOCKET: hcSocket, HC_SESSION: "herdview-fixture" });
  const sessionDir = join(scratch, "config", "herdr", "sessions", "hv-e2e");
  mkdirSync(sessionDir, { recursive: true });
  start(herdr, ["--session", "hv-e2e", "server"], { HERDR_SESSION: "hv-e2e", HERDR_SOCKET_PATH: join(sessionDir, "herdr.sock") });
  await waitFor(() => existsSync(hcSocket) && existsSync(join(sessionDir, "herdr.sock")));
  // The first tab of a fresh session is the fixture's own; anything beyond it is a leftover.
  const tabs = await snapshotTabs(join(sessionDir, "herdr.sock"));
  return { scratch, herdrSocket: join(sessionDir, "herdr.sock"), baseline: tabs.length, stop: () => fixtureDown(children, scratch), log: () => children.map(c => c.log()).join("\n") };
}


// Pids this runner started and nothing else: a leftover `hc hold` from an older fixture
// is not ours to stop, which is why the fixture is a fresh directory every run.

async function snapshotTabs(socket) {
  const { NdjsonClient } = await import(new URL("../adapter/index.ts", import.meta.url).href);
  const tui = new NdjsonClient(socket, 2000);
  try {
    const snapshot = await tui.request("session.snapshot", {}).then(v => v.snapshot ?? v);
    return snapshot.tabs ?? [];
  } finally { tui.close?.(); }
}

async function fixtureDown(children, scratch) {
  for (const { child } of children.reverse()) {
    try { child.kill("SIGTERM"); } catch {}
  }
  const deadline = Date.now() + 5000;
  while (children.some(({ child }) => child.exitCode === null && child.signalCode === null) && Date.now() < deadline) await delay(100);
  for (const { child } of children) if (child.exitCode === null && child.signalCode === null) { try { child.kill("SIGKILL"); } catch {} }
  rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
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
  const report = { v: 1, startedAt: Date.now(), at, head: null, dirty: false, changed, builds: [], jobs: [], exit: 1 };
  let checkout = null, preview = null, fixture = null;
  try {
    let cwd = repo;
    if (at) {
      const sha = git(["rev-parse", "--verify", `${at}^{commit}`], repo);
      checkout = join(out, "checkout");
      rmSync(checkout, { recursive: true, force: true });
      git(["worktree", "add", "--detach", checkout, sha], repo);
      // A detached checkout resolves dependencies through the repository that ran the command.
      for (const link of ["node_modules", "herdview/node_modules"]) {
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
    for (const job of queued) Object.assign(job, { exclusive: Boolean(byName(job.suite).exclusive), timeoutSec: byName(job.suite).timeoutSec ?? manifest.defaults?.timeoutSec ?? 900 });
    report.order = plan(queued, concurrency).order;
    if (dryRun) { report.exit = queued.length ? 0 : 1; report.dryRun = true; return finish(report, out); }

    const app = join(cwd, "herdview");
    const needed = [...new Set(queued.map(job => job.build === "preview" ? manifest.preview.build : job.build))];
    for (const build of needed) {
      const spec = manifest.builds[build];
      const dir = join(out, "build", build);
      rmSync(dir, { recursive: true, force: true });
      const command = spec.command.map(arg => arg.replace("{out}", dir));
      log(`build ${build}: ${command.join(" ")}`);
      const started = Date.now();
      const result = run(toolFor(cwd, command[0]), command.slice(1), { cwd: join(cwd, spec.cwd), env: { ...env, ...(spec.env ?? {}) }, timeout: 600_000 });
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
      preview = spawn(toolFor(cwd, command[0]), command.slice(1), { cwd: app, env, stdio: ["ignore", "pipe", "pipe"] });
      await waitFor(async () => { try { return (await fetch(`http://127.0.0.1:${port}/`)).ok; } catch { return false; } }, { timeoutMs: 30_000 });
      report.preview = { url: `http://127.0.0.1:${port}` };
    }
    const realJobs = queued.filter(job => byName(job.suite).fixture === "real");
    if (realJobs.length) {
      fixture = await fixtureUp({ herdr: env.HV_HERDR_BIN ?? "herdr", hc: env.HV_HC_BIN ?? "herdr-core", env });
      report.fixture = { scratch: fixture.scratch, baselineTabs: fixture.baseline };
    }
    const argsFor = job => {
      const suite = byName(job.suite);
      const fill = arg => arg.replace("{build}", join(out, "build", job.build)).replace("{url}", report.preview?.url ?? "")
        .replace("{scratch}", fixture?.scratch ?? "").replace("{herdr}", env.HV_HERDR_BIN ?? "herdr").replace("{piTui}", env.HV_PI_TUI_DIST ?? "");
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
      let result = await spawnSuite(join(cwd, SUITE_FILE(job.suite)), args, { cwd: app, env: { ...env, HV_SUITE_TIMEOUT_MS: String(job.timeoutSec * 1000) }, logFile: join(out, job.log) });
      job.exit = result.exit; job.durationMs = result.durationMs; job.timedOut = result.timedOut;
      if (result.exit !== 0 && rerunOn(byName(job.suite), result.output)) {
        job.rerun = true;
        result = await spawnSuite(join(cwd, SUITE_FILE(job.suite)), args, { cwd: app, env: { ...env, HV_SUITE_TIMEOUT_MS: String(job.timeoutSec * 1000) }, logFile: join(out, job.log.replace(/\.log$/, ".rerun.log")) });
        job.exit = result.exit; job.durationMs += result.durationMs; job.timedOut = result.timedOut;
      }
      job.status = result.timedOut ? "timeout" : result.exit === 0 ? "pass" : "fail";
      if (result.timedOut) job.reason = `over ${job.timeoutSec} s`;
    };
    const parallel = queued.filter(job => !job.exclusive), exclusive = queued.filter(job => job.exclusive);
    let cursor = 0;
    const worker = async () => { while (cursor < parallel.length) await execute(parallel[cursor++]); };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, parallel.length || 1)) }, worker));
    for (const job of exclusive) await execute(job);
    return finish(report, out);
  } catch (error) {
    report.error = String(error?.message ?? error);
    return finish(report, out);
  } finally {
    if (preview) { try { preview.kill("SIGTERM"); } catch {} }
    if (fixture) { try { await fixture.stop(); } catch {} }
    if (checkout) { try { git(["worktree", "remove", "--force", checkout], repo); } catch {} }
  }
}

export function finish(report, out) {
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
    else if (arg === "--help" || arg === "-h") { console.log("npm run verify -- --out <dir> [--changed <base>] [--at <sha>] [--only a,b] [--builds web,operator] [--real] [--concurrency n] [--include-known-fail] [--dry-run]"); process.exit(0); }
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
