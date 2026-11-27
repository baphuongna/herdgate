import { spawn, spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { loadFrontendConfig, launchFrontend } from "../../src/frontend/supervisor.ts";

export function scope(ms = 180_000) {
  const root = mkdtempSync("/tmp/hg2-"); // mkdtemp creates 0700 atomically, unique even during concurrent runs
  const cancel = new AbortController();
  const abort = () => cancel.abort();
  const timer = setTimeout(abort, ms).unref();
  process.once("SIGTERM", abort);
  process.once("SIGINT", abort);
  const cleanup = [];
  let closing;
  return {
    root, signal: cancel.signal,
    defer(fn) { cleanup.push(fn); },
    close() {
      return closing ??= (async () => {
        clearTimeout(timer);
        let ok = true;
        for (const fn of cleanup.reverse()) { try { await fn(); } catch { ok = false; } }
        try { rmSync(root, { recursive: true, force: true }); } catch { ok = false; }
        process.off("SIGTERM", abort);
        process.off("SIGINT", abort);
        return ok;
      })();
    },
  };
}

export function alive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (err) { return err.code !== "ESRCH"; }
}
export function ownChild(run, command, args, options, stop) {
  run.signal.throwIfAborted();
  // A unique process group allows fallback to clean descendants, not other instances of the binary.
  const child = spawn(command, args, { ...options, detached: true });
  child.on("error", () => {});
  run.defer(async () => {
    if (!child.pid) return;
    const group = -child.pid;
    try { await stop?.(child); } catch { /* fallback below */ }
    if (alive(group)) { try { process.kill(group, "SIGTERM"); } catch {} }
    for (let i = 0; i < 30 && alive(group); i++) await sleep(50);
    if (alive(group)) { try { process.kill(group, "SIGKILL"); } catch {} }
    for (let i = 0; i < 40 && alive(group); i++) await sleep(50);
    if (alive(group)) throw new Error("owned process group remains");
  });
  return child;
}
export async function until(run, fn, timeout = 8000) {
  const deadline = Date.now() + timeout;
  do {
    run.signal.throwIfAborted();
    const result = await fn();
    if (result) return result;
    await sleep(80, undefined, { signal: run.signal });
  } while (Date.now() < deadline);
  throw new Error("fixture condition timed out");
}
const socketOwners = (socket, pid) => {
  const inodes = new Set(readFileSync("/proc/net/unix", "utf8").split("\n").map(line => line.trim().split(/\s+/))
    .filter(fields => fields[7] === socket && fields[3] === "00010000").map(fields => `socket:[${fields[6]}]`));
  return inodes.size === 1 && readdirSync(`/proc/${pid}/fd`).some(fd => {
    try { return inodes.has(readlinkSync(`/proc/${pid}/fd/${fd}`)); } catch { return false; }
  });
};

export async function fixtureHerdr(run, { name, afterSpawn, bin = process.env.TEST_HERDR_BIN ?? "herdr" }) {
  if (!/^[a-z][a-z0-9-]{0,15}$/.test(name) || process.env.HERDR_TEST_LIVE === "1") throw new Error("unsafe fixture request");
  const root = join(run.root, name);
  mkdirSync(root, { mode: 0o700 });
  for (const key of ["home", "config", "state", "tmp", "bin"]) mkdirSync(join(root, key), { mode: 0o700 });
  // Only explicitly selected values; never inherit Herdr, agent, SSH or shell routing.
  const env = { PATH: `${join(root, "bin")}:${process.env.PATH}`, HOME: join(root, "home"), XDG_CONFIG_HOME: join(root, "config"),
    XDG_STATE_HOME: join(root, "state"), TMPDIR: join(root, "tmp"), LANG: "C.UTF-8", SHELL: join(root, "bin", "fixture-bash") };
  writeFileSync(join(root, "config", ".ovis-check-run"), "", { mode: 0o600 });
  writeFileSync(env.SHELL, '#!/bin/sh\nfor a do case "$a" in -c) exec /bin/bash "$@" ;; esac; done\nexec /bin/bash --noprofile --norc\n', { mode: 0o700 });
  writeFileSync(join(root, "bin", "tailscale"), '#!/bin/sh\nprintf "{}\\n"\n', { mode: 0o700 });
  const socket = join(env.XDG_CONFIG_HOME, "herdr", "sessions", name, "herdr.sock");
  const forbidden = [process.env.HERDR_SOCKET, process.env.HERDR_SOCKET_PATH, process.env.HERDR_CLIENT_SOCKET_PATH,
    join(process.env.HOME ?? "/", ".config/herdr/herdr.sock")].filter(Boolean);
  const cli = args => spawnSync(bin, ["--session", name, ...args], {
    env: { ...env, HERDR_SOCKET_PATH: socket, HERDR_SOCKET: socket }, encoding: "utf8", timeout: 5000, maxBuffer: 4 * 1024 * 1024,
  });
  let identity;
  const verifyOwner = () => {
    const fs = lstatSync(socket);
    if (!fs.isSocket() || fs.uid !== process.getuid() || !socketOwners(socket, child.pid)
      || forbidden.some(path => {
        if (resolve(path) === socket) return true;
        try { const other = statSync(path); return other.dev === fs.dev && other.ino === fs.ino; } catch { return false; }
      }) || (identity && (fs.dev !== identity.dev || fs.ino !== identity.ino))) throw new Error("fixture socket ownership not proven");
    const report = cli(["status", "--json"]); // status pings the server and reports the selected endpoint/protocol
    if (report.status !== 0) throw new Error("fixture status failed");
    const server = JSON.parse(report.stdout).server;
    if (server?.running !== true || server.socket !== socket || server.session !== name || !Number.isInteger(server.protocol)) {
      throw new Error("fixture session not answering at its socket");
    }
    identity = fs;
    return server.protocol;
  };
  // LIFO: check the endpoint after the process group has stopped, even after a failed startup.
  run.defer(async () => { if (await endpointOpen(socket)) throw new Error("fixture socket remains open"); });
  const child = ownChild(run, bin, ["--session", name, "server"], { env, stdio: "ignore" }, async () => {
    verifyOwner();
    cli(["server", "stop"]);
    for (let i = 0; i < 30 && alive(child.pid); i++) await sleep(50);
  });
  afterSpawn?.();
  await until(run, () => { try { verifyOwner(); return true; } catch { return false; } });
  function json(args) {
    const output = cli(args);
    if (output.status !== 0) throw new Error(`fixture CLI failed (${args[0]} ${args[1] ?? ""})`);
    if (!output.stdout.trim() && ["pane:run", "pane:report-agent", "pane:close"].includes(args.slice(0, 2).join(":"))) return {};
    const reply = JSON.parse(output.stdout);
    if (!reply.result || reply.error) throw new Error("fixture RPC rejected");
    return reply.result;
  }
  const snapshot = () => {
    const protocol = verifyOwner();
    const { snapshot } = json(["api", "snapshot"]);
    if (snapshot?.protocol !== protocol || !Array.isArray(snapshot.panes) || !Array.isArray(snapshot.tabs) || !Array.isArray(snapshot.workspaces)) throw new Error("fixture snapshot unavailable");
    return snapshot;
  };
  if (snapshot().workspaces.length !== 0) throw new Error("fixture must start empty");
  return Object.freeze({ root, socket, env, snapshot, pid: child.pid,
    visible(pane) {
      verifyOwner();
      return new Promise((resolve, reject) => {
        const client = connect(socket);
        let text = "";
        const fail = () => { client.destroy(); reject(new Error("pane.read failed")); };
        client.setTimeout(4000, fail).on("error", fail).on("end", fail);
        client.on("connect", () => client.write(JSON.stringify({ id: "view", method: "pane.read", params: { pane_id: pane, source: "visible", format: "text", strip_ansi: true } }) + "\n"));
        client.on("data", chunk => {
          text += chunk;
          if (text.length > 1024 * 1024) return fail();
          if (!text.includes("\n")) return;
          try {
            const reply = JSON.parse(text.split("\n")[0]);
            const read = reply.result?.read;
            if (reply.id !== "view" || read?.pane_id !== pane || read.truncated) return fail();
            client.destroy(); resolve(read.text);
          } catch { fail(); }
        });
      });
    },
    read(args) {
      if (!["pane:get", "worktree:list"].includes(args.slice(0, 2).join(":"))) throw new Error("not a fixture read");
      verifyOwner();
      return json(args);
    },
    write(args) {
      run.signal.throwIfAborted();
      const snap = snapshot();
      const action = args.slice(0, 2).join(":");
      if (!["workspace:create", "workspace:close", "pane:run", "pane:split", "pane:close", "pane:rename", "tab:create", "pane:report-agent"].includes(action)) throw new Error("not a fixture write");
      if (action === "workspace:close" && !snap.workspaces.some(w => w.workspace_id === args[2])) throw new Error("workspace not in fixture snapshot");
      // pane.run uses the rest of argv as the command, not CLI flags.
      const at = action === "pane:run" ? -1 : args.indexOf("--cwd");
      if (action === "workspace:create" && at < 0) throw new Error("cwd must be inside fixture");
      if (at >= 0) {
        const cwd = realpathSync(args[at + 1]);
        if (cwd !== root && !cwd.startsWith(root + "/")) throw new Error("cwd must be inside fixture");
      }
      if (action.startsWith("pane:") && !snap.panes.some(p => p.pane_id === args[2])) throw new Error("pane not in fixture snapshot");
      if (action === "tab:create" && !snap.workspaces.some(w => w.workspace_id === args[args.indexOf("--workspace") + 1])) throw new Error("workspace not in fixture snapshot");
      return json(args);
    },
  });
}

export function portOpen(port) { return endpointOpen({ port, host: "127.0.0.1" }); }
function endpointOpen(options) {
  return new Promise(resolve => {
    const c = connect(options);
    const finish = connected => { c.destroy(); resolve(connected); };
    c.once("connect", () => finish(true));
    c.once("error", () => finish(false));
    c.setTimeout(500, () => finish(false));
  });
}
export function childrenOf(pid) {
  const table = new Map();
  for (const id of readdirSync("/proc").filter(id => /^\d+$/.test(id))) {
    try {
      const stat = readFileSync(`/proc/${id}/stat`, "utf8");
      const [, parent] = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      table.set(+id, +parent);
    } catch {}
  }
  const ids = [];
  for (const id of table.keys()) {
    for (let parent = table.get(id); parent > 1; parent = table.get(parent)) {
      if (parent === pid) { ids.push(id); break; }
    }
  }
  return ids;
}
// `port` pins the proxy's loopback port (the upgrade audit needs one origin across two builds; the listener must be free).
export async function fixtureFrontend(run, fixture, role, { bun, ovis, ptyEnv, state = mkdtempSync(join(fixture.root, "web-")), publicHost, localLogin, port: fixedPort, usageVendors, remoteRead, remoteDrive } = {}) {
  fixture.snapshot();
  const config = loadFrontendConfig({ ...fixture.env, HERDR_SOCKET: fixture.socket, HERDGATE_FRONTEND_PUBLIC_HOST: publicHost,
    HERDGATE_FRONTEND_LOCAL_LOGIN: localLogin ? "1" : undefined, HERDGATE_FRONTEND_REMOTE_READ: remoteRead, HERDGATE_FRONTEND_REMOTE_DRIVE: remoteDrive,
    // the fixture's operator setting for the Usage vendor lock (src/frontend/config.ts): on puts the marker in the child env
    HERDGATE_FRONTEND_USAGE_VENDORS: usageVendors,
    HERDGATE_FRONTEND_ROLE: role, HERDGATE_FRONTEND_STATE_DIR: state, HERDGATE_FRONTEND_PORT: fixedPort ? String(fixedPort) : "0", HERDGATE_FRONTEND_OVIS_PORT: "0",
    HERDGATE_FRONTEND_BUN: bun ?? join(process.env.HOME ?? "/", ".cache/herdgate-console-toolchain/bun-bin/bun"), HERDGATE_FRONTEND_OVIS_DIR: ovis });
  // Inventory's enumerated backend choice only (not ambient Ovis config).
  if (ptyEnv) Object.assign(config.childEnv, ptyEnv);
  const service = launchFrontend(config, { readyTimeoutMs: 4500, waitBackoff: async () => {} });
  let port;
  let childPids = [];
  let ovisPorts = [];
  const observe = () => {
    // Only a direct child with this launch's configured Ovis state can own
    // its listener; helpers can inherit the same environment.
    const direct = readFileSync(`/proc/self/task/${process.pid}/children`, "utf8").trim().split(/\s+/).map(Number);
    const roots = direct.filter(pid => {
      if (!pid) return false;
      try { return readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").includes(`OVIS_STATE_DIR=${config.ovisStateDir}`); }
      catch { return false; }
    });
    childPids = [...new Set([...childPids, ...roots.flatMap(pid => [pid, ...childrenOf(pid)])])];
    const listeners = spawnSync("ss", ["-ltnpH"], { encoding: "utf8", timeout: 3000 });
    if (listeners.status !== 0) throw new Error("cannot check fixture listener ownership");
    const owned = [];
    for (const line of listeners.stdout.split("\n")) {
      const owners = roots.filter(pid => line.includes(`pid=${pid},`));
      if (!owners.length) continue;
      const match = /\s127\.0\.0\.1:(\d+)\s/.exec(line);
      if (!match) throw new Error("fixture Ovis listener is not loopback");
      const ovisPort = Number(match[1]);
      for (const pid of owners) owned.push({ pid, ovisPort });
    }
    ovisPorts = [...new Set([...ovisPorts, ...owned.map(listener => listener.ovisPort)])];
    return roots.length === 1 && owned.length === 1 ? owned[0] : undefined;
  };
  const close = async () => {
    const address = service.status().address;
    if (address) port = Number(new URL(address).port);
    try { observe(); }
    finally { await service.close(); }
    for (let i = 0; i < 30 && childPids.some(alive); i++) await sleep(50);
    if (childPids.some(alive) || (port && await portOpen(port)) || (await Promise.all(ovisPorts.map(portOpen))).some(Boolean)) throw new Error("fixture frontend did not close");
  };
  let closing;
  const stop = () => closing ??= close();
  run.defer(stop);
  const stopOnAbort = () => { void stop().catch(() => { /* run.close reports cleanup failure */ }); };
  run.signal.addEventListener("abort", stopOnAbort, { once: true });
  try { await service.ready; run.signal.throwIfAborted(); }
  finally { run.signal.removeEventListener("abort", stopOnAbort); }
  const { address: origin, status } = service.status();
  if (status !== "ready" || !origin) throw new Error("fixture frontend not ready");
  port = Number(new URL(origin).port);
  const listener = observe();
  if (!listener) throw new Error("fixture frontend ownership not proven");
  return { origin, ...listener, stateDir: config.stateDir, ovisStateDir: config.ovisStateDir, observe, stop,
    issueLoginCode: service.issueLoginCode, status: service.status };
}
