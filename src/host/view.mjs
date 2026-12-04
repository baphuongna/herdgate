// The local host is the same Herdview core as the cloud host, with the loopback bridge
// instead of a Gate link. Starting src/host/main.ts would require pairing, even locally.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const host = "127.0.0.1";
// The local view drives the user's own herdgate, so it has full access: there is no read mode to opt out of
// (operator's decision, 2026-12-04). `read` remains a scope of the cloud bridge, not of this command.
const usage = `usage: herdgate view [--no-open] [--port <0..65535>] [--foreground|--background]
       herdgate view status | stop | log
  Default: foreground, port 7474, full access; --port 0 selects a temporary port.`;

function parse(args) {
  const options = { open: true, port: 7474, background: false };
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
async function localHost() {
  const source = join(root, "herdview");
  const checkout = !root.toLowerCase().split(sep).includes("node_modules") && isFile(join(source, "server", "bridge.ts"));
  const update = "this Herdgate release predates the web app or is incomplete; update or reinstall Herdgate";
  const dist = resolve(process.env.HERDGATE_VIEW_DIST || join(source, "dist"));
  for (const file of ["index.html", "manifest.webmanifest", "shell.json", "sw.js", "offline.html"]) {
    if (!isFile(join(dist, file))) throw new Error(`missing Herdview web build (${join(dist, file)}); ${checkout ? "in a checkout run npm --prefix herdview run build" : update}`);
  }

  const compiled = join(root, "dist", "view-runtime", "herdview");
  const useCompiled = isFile(join(compiled, "server", "bridge.js"));
  if (!useCompiled && !checkout) throw new Error(`missing compiled Herdview runtime; ${update}`);
  const runtime = useCompiled ? compiled : source;
  const ext = useCompiled ? "js" : "ts";
  const [{ buildCore }, { createBridge }] = await Promise.all(["adapter/index", "server/bridge"].map((name) =>
    import(pathToFileURL(join(runtime, `${name}.${ext}`)).href)));
  const backends = (process.env.HERDGATE_HERDVIEW_BACKENDS ?? process.env.HERDVIEW_BACKENDS ?? "hc,tui").split(",").filter(Boolean);
  if (backends.some((name) => name !== "hc" && name !== "tui")) throw new Error("HERDGATE_HERDVIEW_BACKENDS must be a comma list of hc,tui (or empty)");
  const core = buildCore({ backends });
  return createBridge({ core, dist, vendor: join(source, "vendor"), scope: "act", token: null, loopback: true });
}

function statePaths() {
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
const stale = (run) => new Error(`cannot confirm a running view (starting, stopping or stale state at ${run}); after confirming it has exited, remove that run directory`);
const signals = ["SIGINT", "SIGTERM", "SIGHUP"];

async function serve(options, ready) {
  const paths = statePaths();
  const bridge = await localHost();
  const { server } = bridge;
  const id = randomUUID();
  let closing = false;
  let owned = false, timer;
  const stop = () => {
    if (closing) return;
    closing = true;
    bridge.close();
    server.closeAllConnections();
  };
  const log = (text) => appendFileSync(paths.log, `${new Date().toISOString()} ${text}\n`, { mode: 0o600 });
  server.prependListener("request", (req, res) => {
    res.setHeader("X-Frame-Options", "DENY");
    if (req.method === "HEAD" && req.url === "/") res.setHeader("X-Herdgate-View-Instance", id);
  });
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
    const listening = once(server, "listening");
    server.listen(options.port, host);
    await listening;
    const info = { id, port: server.address().port, scope: "act", pid: process.pid };
    const pending = join(paths.run, "starting.json");
    writeFileSync(pending, JSON.stringify(info), { mode: 0o600 });
    renameSync(pending, paths.info);
    log(`Herdview: ${summary(info)}`);
    for (const signal of signals) process.once(signal, stop);
    // A local file is the stop channel, not a browser-accessible API or a PID to signal.
    // The per-run ID prevents a delayed stop from taking down a replacement instance.
    const request = join(paths.run, `stop-${id}`);
    timer = setInterval(() => { if (existsSync(request)) stop(); }, 200).unref();
    const closed = once(server, "close");
    ready(info);
    await closed;
    log("Herdview stopped");
  } catch (error) {
    if (owned) log(`Herdview failed: ${error.message}`);
    if (error.code === "EADDRINUSE") throw new Error(`port ${options.port} is in use; choose a different --port`);
    throw error;
  } finally {
    clearInterval(timer);
    for (const signal of signals) process.off(signal, stop);
    stop();
    if (owned) rmSync(paths.run, { recursive: true, force: true });
  }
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
    const res = await fetch(address(info), { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(1500) });
    // Presence of the instance, not health of the app's static files (an update can move them).
    if (res.headers.get("x-herdgate-view-instance") !== info.id) throw stale(paths.run);
  } catch { throw stale(paths.run); }
  if (command === "status") { console.log(`Herdview running: ${summary(info)}`); return; }
  writeFileSync(join(paths.run, `stop-${info.id}`), "", { mode: 0o600 });
  for (let i = 0; i < 50; i++) {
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
      finish(new Error("Herdview did not start in time; see herdgate view log"));
    }, 8000);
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
