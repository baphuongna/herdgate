// FROZEN after 0.24.17: reference only, excluded from local releases. See docs/frozen/STATUS.md.
// `herdgate view` — Herdview v2 on this machine. The command v1 had (one instance per state directory,
// foreground or background, `status | stop | log`), now around herdview_v2's own server
// (herdview_v2/server/main.ts: the adapter core behind a WebSocket at /ws, and Next beside it). Nothing of
// the app lives here: this file finds that server, starts it, watches it, and stops it.
//
//   HERDVIEW_V2_DIR   the herdview_v2/ to serve (default: the one beside this package)
//
// Two places it serves from. A checkout: the herdview_v2/ beside this package (or HERDVIEW_V2_DIR), its server run
// as TypeScript and its `.next` build served through Next. An npm install, where there is no herdview_v2/ source:
// the build the package carries — the server as plain JS under dist/view-v2/ and the static pages under
// herdview_v2/out-pkg/ (root package.json's build:view) — which that server reads from disk, without Next.
//
// The local view drives the user's own herdgate, so it has full access: there is no read mode to opt out of
// (operator's decision, 2026-12-04). `read` remains a scope of the cloud bridge, not of this command.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { accessSync, appendFileSync, constants, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { delimiter, dirname, join, posix, relative, resolve, win32 } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const host = "127.0.0.1";
const usage = `usage: herdgate view [--no-open] [--port <0..65535>] [--foreground|--background] [--dev]
       herdgate view status | stop | log
  Serves Herdview v2: the herdview_v2/ beside this package (HERDVIEW_V2_DIR names another), or — from an npm
  install — the build this package carries.
  Default: foreground, port 7475, full access; --port 0 selects a temporary port.`;

function parse(args) {
  const options = { open: true, port: 7475, background: false, dev: false };
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    const key = ["--foreground", "--background"].includes(flag) ? "mode" : flag;
    if (seen.has(key)) throw new Error(`duplicate or conflicting ${flag}\n${usage}`);
    seen.add(key);
    switch (flag) {
      case "--no-open": options.open = false; break;
      case "--background": options.background = true; break;
      case "--foreground": break;
      case "--dev": options.dev = true; break;
      case "--port": {
        const value = args[++i];
        if (!/^\d{1,5}$/.test(value ?? "") || Number(value) > 65535) throw new Error("--port must be an integer from 0 to 65535");
        options.port = Number(value);
        break;
      }
      case "--scope": throw new Error(`--scope is not a view option: the local view always has full access\n${usage}`);
      default: throw new Error(`unknown view option: ${flag}\n${usage}`);
    }
  }
  return options;
}

function openBrowser(url) {
  const [cmd, ...args] = process.platform === "win32" ? ["rundll32.exe", "url.dll,FileProtocolHandler"]
    : process.platform === "darwin" ? ["open"] : ["xdg-open"];
  const child = spawn(cmd, [...args, url], { shell: false, stdio: "ignore", detached: true, windowsHide: true });
  const hint = () => console.error(`herdgate: could not open the browser; open ${url} manually`);
  child.once("error", hint);
  child.once("exit", (code) => { if (code !== 0) hint(); });
  child.unref();
}

const isFile = (file) => statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
/** A regular file this user may run. Windows has no execute bit: there the check is existence only. */
const executable = (file) => {
  try { return statSync(file).isFile() && (process.platform === "win32" || accessSync(file, constants.X_OK) === undefined); }
  catch { return false; }
};
const versionNumbers = (dir) => /^v(\d+)\.(\d+)\.(\d+)$/.exec(dir)?.slice(1).map(Number);
const byVersionDesc = (a, b) => {
  const left = versionNumbers(a), right = versionNumbers(b);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return right[i] - left[i];
  return 0;
};
const wantedVariable = (env) => env.HERDVIEW_HERDR_BIN ? "HERDVIEW_HERDR_BIN" : env.HERDGATE_HERDR_BIN ? "HERDGATE_HERDR_BIN" : null;

/**
 * The Herdr TUI executable, or null — what the server needs for the live terminal (Herdr's own frames, the
 * PTY size a focus leases, the pane's own cursor); without it every pane is a polled mirror: readable and
 * typable, never resized. Order: HERDVIEW_HERDR_BIN or HERDGATE_HERDR_BIN (an explicit path is the user's
 * decision: when it names nothing runnable the answer is "not found", not a guess), then the Windows pilot
 * install `%LOCALAPPDATA%\HerdrPilot\v*\herdr.exe` (newest first, where windows/cli.mjs looks), then PATH.
 * Found before the server starts, so the first hello can offer the live terminal.
 */
export function findHerdr(env = process.env, platform = process.platform, runnable = executable) {
  const explicit = env.HERDVIEW_HERDR_BIN || env.HERDGATE_HERDR_BIN;
  if (explicit) return runnable(explicit) ? explicit : null;
  const name = platform === "win32" ? "herdr.exe" : "herdr";
  const pathDelimiter = platform === "win32" ? win32.delimiter : posix.delimiter;
  const pilot = platform === "win32" && env.LOCALAPPDATA ? join(env.LOCALAPPDATA, "HerdrPilot") : null; // read with this host's rules
  let pilots = [];
  if (pilot) {
    try {
      pilots = readdirSync(pilot, { withFileTypes: true }).filter((entry) => entry.isDirectory() && versionNumbers(entry.name))
        .sort((a, b) => byVersionDesc(a.name, b.name)).map((entry) => join(pilot, entry.name, name));
    } catch { /* no pilot install: PATH is next */ }
  }
  const onPath = (env.PATH ?? "").split(pathDelimiter).filter(Boolean).map((dir) => (platform === "win32" ? win32.join(dir, name) : posix.join(dir, name)));
  return [...pilots, ...onPath].find(runnable) ?? null;
}
const MIRROR = "panes are mirrors (no live stream, no resize on focus)";
/** One line on what the panes will be, so a mirror is never mistaken for the live terminal. */
const herdrLine = (info) => info.herdr ? `Herdr: ${info.herdr} (live terminals)` : `Herdr: not found — ${MIRROR}; ${info.wanted ? `${info.wanted} names no executable` : "set HERDVIEW_HERDR_BIN to the Herdr TUI executable"}`;

/** What an npm install carries (root package.json's build:view): the server as plain JS, and the static pages it serves without Next. */
const packedServer = join(root, "dist", "view-v2", "herdview_v2", "server", "main.js");
const packedPages = join(root, "herdview_v2", "out-pkg");

/**
 * The Herdview v2 this command serves, and what it has. A checkout's herdview_v2/ comes first — the one beside this
 * package, or HERDVIEW_V2_DIR's — with its server entry (`server/main.ts`, or `server/main.js` where one is compiled)
 * and a build. Without one, what this package carries from an install: `entry` that compiled server, `static` the
 * pages it reads. `static` is null everywhere else.
 */
export function locateV2(env = process.env) {
  const dir = resolve(env.HERDVIEW_V2_DIR || join(root, "herdview_v2"));
  const entry = ["server/main.ts", "server/main.js"].map((name) => join(dir, name)).find(isFile) ?? null;
  const v2 = { dir, entry, static: null, built: isFile(join(dir, ".next", "BUILD_ID")) };
  if (!entry && !env.HERDVIEW_V2_DIR && isFile(packedServer) && isFile(join(packedPages, "csp-hashes.json"))) {
    return { ...v2, entry: packedServer, static: packedPages };
  }
  return v2;
}

/** Node runs a TypeScript file itself from 22.18 (type stripping on by default); before that the server's `.ts` entry is `ERR_UNKNOWN_FILE_EXTENSION`. */
export const runsTypeScript = (version = process.versions.node) => { const [major, minor] = version.split(".").map(Number); return major > 22 || (major === 22 && minor >= 18); };

export const tooOldForTypeScript = (version) => `Herdview v2's server is TypeScript and Node.js ${version} here cannot run it: Node.js 22.18 or newer does (this package asks for 22.20).`;

/** What `serve` needs before it starts anything, said in the words of the one thing missing (`version`: the Node that would run the server). */
export function requireV2(v2, dev, version = process.versions.node) {
  if (!v2.entry) {
    throw new Error(`Herdview v2 is not at ${v2.dir} (it has no server/main), and this package carries no built Herdview v2 (no ${relative(root, packedServer)}): run the command from a herdgate checkout, or point HERDVIEW_V2_DIR at a herdview_v2/.`);
  }
  if (v2.entry.endsWith(".ts") && !runsTypeScript(version)) throw new Error(tooOldForTypeScript(version));
  if (v2.static) {
    if (dev) throw new Error("--dev needs a checkout with herdview_v2/: the Herdview v2 this package carries is a static build");
    try { createRequire(v2.entry).resolve("ws/package.json"); }
    catch { throw new Error(`Herdview v2's dependency ws is not installed beside ${relative(root, packedServer)}: install this package again`); }
    return;
  }
  if (!v2.built && !dev) {
    throw new Error(`Herdview v2 is not built in ${v2.dir}: run \`npm --prefix herdview_v2 ci && npm --prefix herdview_v2 run build\` there first, or pass --dev`);
  }
  try { createRequire(join(v2.dir, "package.json")).resolve("next/package.json"); }
  catch { throw new Error(`Herdview v2's dependencies are not installed in ${v2.dir}: run \`npm --prefix herdview_v2 ci\``); }
}

export function statePaths() {
  const env = process.env;
  const base = process.platform === "win32" ? env.LOCALAPPDATA || join(homedir(), "AppData", "Local")
    : process.platform === "darwin" ? join(homedir(), "Library", "Application Support")
    : env.XDG_STATE_HOME || join(homedir(), ".local", "state");
  const dir = resolve(env.HERDGATE_VIEW_STATE || join(base, "herdgate", "view"));
  const run = join(dir, "run");
  return { dir, run, info: join(run, "instance.json"), log: join(dir, "view.log") };
}

function checkState(dir) {
  const stat = lstatSync(dir, { throwIfNoEntry: false });
  if (!stat) return;
  const uid = process.getuid?.();
  if (!stat.isDirectory() || (uid !== undefined && (stat.uid !== uid || (stat.mode & 0o077) !== 0))) {
    throw new Error(`view needs a private state directory owned by the current user: ${dir}`);
  }
}

const address = ({ port }) => `http://${host}:${port}/`;
const summary = (info) => `${address(info)} (scope ${info.scope})`;
/** Where the pairings are remembered, or the one line saying each browser holds its own (v2's server keeps the file under the same rules). */
const devicesLine = (info) => info.devices ? `Pairings remembered in ${info.devices}` : "Pairings stay in each browser (no device store)";
const backendsLine = (health) => `Backends: ${(health?.backends ?? []).map((b) => `${b.name} ${b.online ? "online" : "offline"}`).join(", ") || "none"}`;
/** How long the start waits for the server's own `listening on …` line (a cold Next start on a slow disk, or a first `--dev`). */
const READY_MS = 30_000;
const stale = (run) => new Error(`cannot confirm a running view (starting, stopping or stale state at ${run}); after confirming it has exited, remove that run directory`);
const signals = ["SIGINT", "SIGTERM", "SIGHUP"];

/** Starts the v2 server and settles when it says it listens (with its real port: `--port 0` becomes one), or when it fails. */
function startServer(v2, options, env, log, childRef) {
  return new Promise((resolve, reject) => {
    // HERDVIEW_V2_STATIC is this command's to set (the package's build), never the caller's: one found in the environment
    // must not turn a checkout's server away from Next.
    const { HERDVIEW_V2_STATIC: _ignored, ...inherited } = process.env;
    const child = spawn(process.execPath, [v2.entry, ...(options.dev ? ["--dev"] : [])], {
      cwd: v2.static ? dirname(v2.entry) : v2.dir,
      env: { ...inherited, HERDVIEW_V2_HOST: host, HERDVIEW_V2_PORT: String(options.port), ...(v2.static ? { HERDVIEW_V2_STATIC: v2.static } : {}), ...env },
      stdio: ["ignore", "pipe", "pipe"], windowsHide: true, shell: false,
    });
    childRef.child = child;
    let said = "";
    let settled = false;
    const finish = (error, port) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(port);
    };
    const timer = setTimeout(() => {
      void childRef.stop();
      finish(new Error(`Herdview v2 did not start in ${READY_MS / 1000} s; see herdgate view log`));
    }, READY_MS);
    for (const [stream, name] of [[child.stdout, "out"], [child.stderr, "err"]]) {
      createInterface({ input: stream }).on("line", (line) => {
        log(`${name}: ${line}`);
        said = `${said}\n${line}`.slice(-2000);
        const found = /listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(line);
        if (found && !settled) finish(null, Number(found[1]));
        // Next keeps a process alive after an uncaught error (v2's own server exits on this one since 2026-12-20);
        // an older herdview_v2/ only says it, so the words are enough.
        if (/EADDRINUSE/.test(line) && !settled) {
          void childRef.stop();
          finish(new Error(`port ${options.port} is in use; choose a different --port`));
        }
      });
    }
    // `once` would reject on a spawn `error`; what `stop` awaits must settle either way.
    childRef.exited = once(child, "exit").then(([code, signal]) => ({ code, signal })).catch(() => ({ code: child.exitCode, signal: child.signalCode }));
    child.once("error", (error) => finish(new Error(`Herdview v2 could not be started: ${error.message}`)));
    child.once("exit", (code, signal) => {
      if (settled) return;
      finish(new Error(/EADDRINUSE/.test(said) ? `port ${options.port} is in use; choose a different --port`
        : `Herdview v2 exited before it was ready (${signal ?? code}); see herdgate view log`));
    });
  });
}

async function serve(options, ready) {
  const paths = statePaths();
  const v2 = locateV2();
  requireV2(v2, options.dev);
  const id = randomUUID();
  let owned = false, timer;
  let closing = false;
  const childRef = {
    child: null, exited: null,
    /** The server is told to stop, then, if it has not within 5 s, made to. */
    stop: async () => {
      const { child, exited } = childRef;
      if (!child || child.exitCode !== null || child.signalCode !== null) return;
      child.kill("SIGTERM");
      const forced = setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); }, 5000).unref();
      await exited;
      clearTimeout(forced);
    },
  };
  const stop = () => { if (closing) return; closing = true; void childRef.stop(); };
  const log = (text) => appendFileSync(paths.log, `${new Date().toISOString()} ${text}\n`, { mode: 0o600 });
  try {
    mkdirSync(paths.dir, { recursive: true, mode: 0o700 });
    checkState(paths.dir);
    try { mkdirSync(paths.run, { mode: 0o700 }); }
    catch (error) {
      if (error.code === "EEXIST") throw new Error("another view owns this state directory; see herdgate view status or stop");
      throw error;
    }
    owned = true;
    writeFileSync(paths.log, "", { mode: 0o600 });
    // Found before the server exists so the first hello can offer the live terminal (v2 reads HERDVIEW_HERDR_BIN).
    const herdr = findHerdr();
    const port = await startServer(v2, options, herdr && !process.env.HERDVIEW_HERDR_BIN ? { HERDVIEW_HERDR_BIN: herdr } : {}, log, childRef);
    const info = { id, port, scope: "act", pid: process.pid, server: childRef.child.pid, dir: v2.static ?? v2.dir, dev: options.dev, herdr, wanted: wantedVariable(process.env), devices: process.env.HERDVIEW_DEVICE_STORE === "0" ? null : join(paths.dir, "devices.json") }; // what `status` repeats later
    const pending = join(paths.run, "starting.json");
    writeFileSync(pending, JSON.stringify(info), { mode: 0o600 });
    renameSync(pending, paths.info);
    log(`Herdview: ${summary(info)}`);
    log(`Herdview v2: ${v2.static ?? v2.dir}${options.dev ? " (dev)" : ""}`);
    log(herdrLine(info));
    log(devicesLine(info));
    for (const signal of signals) process.once(signal, stop);
    // A local file is the stop channel, not a browser-accessible API or a PID to signal.
    // The per-run ID prevents a delayed stop from taking down a replacement instance.
    const request = join(paths.run, `stop-${id}`);
    timer = setInterval(() => { if (existsSync(request)) stop(); }, 200).unref();
    ready(info);
    const { code, signal } = await childRef.exited;
    if (!closing) {
      // The server went on its own (a crash, an exit): that is a failure of the view, not a stop.
      throw new Error(`Herdview v2 exited on its own (${signal ?? code}); see herdgate view log`);
    }
    log("Herdview stopped");
  } catch (error) {
    if (owned) log(`Herdview failed: ${error.message}`);
    throw error;
  } finally {
    clearInterval(timer);
    for (const signal of signals) process.off(signal, stop);
    stop();
    if (owned) rmSync(paths.run, { recursive: true, force: true });
  }
}

/** The supervisor, then the server it started, then the app answering on the recorded port: all three, or the state is stale. */
async function running(info, run) {
  try {
    process.kill(info.pid, 0);
    process.kill(info.server, 0);
    const res = await fetch(`${address(info)}herdview/health`, { method: "GET", redirect: "error", signal: AbortSignal.timeout(1500) });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch { throw stale(run); }
}

async function manage(command) {
  const paths = statePaths();
  checkState(paths.dir);
  if (command === "log") {
    console.log(existsSync(paths.log) ? readFileSync(paths.log, "utf8").trimEnd() : "No Herdview log yet");
    return;
  }
  if (!existsSync(paths.run)) { console.log("Herdview stopped"); return; }
  let info;
  try {
    info = JSON.parse(readFileSync(paths.info, "utf8"));
    if (!/^[\da-f-]{36}$/.test(info.id) || !Number.isInteger(info.port) || info.port < 1 || info.port > 65535 || info.scope !== "act") throw stale(paths.run);
  } catch { throw stale(paths.run); }
  const health = await running(info, paths.run);
  if (command === "status") {
    console.log([`Herdview running: ${summary(info)}`, `Herdview v2: ${info.dir ?? "unknown directory"}${info.dev ? " (dev)" : ""}`, backendsLine(health), ...(info.herdr !== undefined ? [herdrLine(info)] : []), ...(info.devices !== undefined ? [devicesLine(info)] : [])].join("\n"));
    return;
  }
  writeFileSync(join(paths.run, `stop-${info.id}`), "", { mode: 0o600 });
  for (let i = 0; i < 100; i++) {
    let current;
    try { current = readFileSync(paths.info, "utf8"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    if (current === undefined || JSON.parse(current).id !== info.id) { console.log("Herdview stopped"); return; }
    await delay(50);
  }
  throw new Error("Herdview did not acknowledge stop; see herdgate view log");
}

function launch(options) {
  const worker = spawn(process.execPath, [fileURLToPath(import.meta.url), JSON.stringify(options)], {
    detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"], windowsHide: true, shell: false,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      worker.kill("SIGTERM"); // only the child just spawned by this launcher
      finish(new Error(`Herdview did not start in ${(READY_MS + 5000) / 1000} s; see herdgate view log`));
    }, READY_MS + 5000);
    const finish = (error, info) => {
      clearTimeout(timer);
      if (worker.connected) worker.disconnect();
      worker.unref();
      if (error) reject(error);
      else resolve(info);
    };
    worker.once("error", finish);
    worker.once("exit", () => finish(new Error("Herdview exited before it was ready; see herdgate view log")));
    worker.once("message", ({ error, info }) => finish(error ? new Error(error) : null, info));
  });
}

export async function runView(args) {
  if (args.length === 1 && ["--help", "help"].includes(args[0])) { console.log(usage); return; }
  if (Number(process.versions.node.split(".")[0]) < 22) throw new Error("herdgate view requires Node.js 22+");
  if (["status", "stop", "log"].includes(args[0])) {
    if (args.length !== 1) throw new Error(usage);
    return manage(args[0]);
  }
  const options = parse(args);
  const announce = (info) => {
    console.log(`Herdview: ${summary(info)}`);
    console.log(`Herdview v2: ${info.dir}${info.dev ? " (dev)" : ""}`);
    console.log(herdrLine(info));
    console.log(devicesLine(info));
    if (options.open) openBrowser(address(info));
  };
  if (options.background) announce(await launch(options));
  else await serve(options, announce);
}

// The detached entry only listens under the launcher's IPC handshake, never on an argv host.
if (process.send && process.argv[1] === fileURLToPath(import.meta.url)) {
  try { await serve(JSON.parse(process.argv[2]), (info) => process.send({ info })); }
  catch (error) {
    if (process.connected) process.send({ error: error.message });
    process.exitCode = 1;
  }
}
