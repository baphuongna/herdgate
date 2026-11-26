#!/usr/bin/env node
// F2c inventory on owned fixtures only. Persist filtered measurements, never raw payloads.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { childrenOf, fixtureHerdr, fixtureFrontend, ownChild, scope, until } from "./fixture-runtime.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const ovis = process.env.HERDGATE_FRONTEND_OVIS_DIR || join(root, "frontend/ovis");
const bun = process.env.HERDGATE_FRONTEND_BUN;
const evidencePath = join(root, "experiments/ovis-fork/evidence/f2c-inventory.json");
const html = { accept: "text/html" };
function get(run, url, headers) {
  return fetch(url, { headers, redirect: "error", signal: AbortSignal.any([run.signal, AbortSignal.timeout(5000)]) });
}
function describeFiles(path) {
  const files = readdirSync(path, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
  return { files: files.length, bytes: files.reduce((size, entry) => size + statSync(join(entry.parentPath, entry.name)).size, 0),
    guardFiles: files.filter(entry => entry.name.endsWith(".guard")).length };
}
function filesOrEmpty(path) {
  try { return describeFiles(path); } catch (err) {
    if (err.code !== "ENOENT") throw err;
    return { files: 0, bytes: 0, guardFiles: 0 };
  }
}
function runGit(cwd, ...args) {
  const env = { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_AUTHOR_NAME: "f2c", GIT_AUTHOR_EMAIL: "f2c@example.test", GIT_COMMITTER_NAME: "f2c", GIT_COMMITTER_EMAIL: "f2c@example.test" };
  assert.equal(spawnSync("git", ["-C", cwd, ...args], { env, stdio: "ignore", timeout: 5000 }).status, 0, "private git fixture setup");
}
function distInventory() {
  const manifest = path => new Map(readFileSync(join(root, path), "utf8").trimEnd().split("\n").map(line => [line.slice(66), line.slice(0, 64)]));
  const pristine = manifest("frontend/DIST-MANIFEST.sha256");
  const patched = manifest("frontend/PATCHED-DIST-MANIFEST.sha256");
  const { revision, dirty } = JSON.parse(readFileSync(join(ovis, "dist/build.json"), "utf8"));
  return { files: patched.size, changedPaths: [...new Set([...pristine.keys(), ...patched.keys()])].filter(path => pristine.get(path) !== patched.get(path)).length, dirty, revision };
}

async function cargoOffline(run) {
  const crate = join(run.root, "pty-sidecar");
  cpSync(join(ovis, "crates/pty-sidecar"), crate, { recursive: true, filter: source => source.split("/").at(-1) !== "target" });
  const started = performance.now();
  const child = ownChild(run, "cargo", ["build", "--locked", "--release", "--offline"], { cwd: crate, stdio: "ignore" });
  const [exit] = await once(child, "exit", { signal: AbortSignal.any([run.signal, AbortSignal.timeout(240_000)]) });
  return { binary: join(crate, "target/release/ovis-pty-sidecar"), metrics: { exit, seconds: Math.round((performance.now() - started) / 1000) } };
}

async function measurePty(run, fixture, pane, backend, binary) {
  const ptyEnv = { OVIS_PTY_SIDECAR: backend, ...(backend === "rust" ? { OVIS_PTY_SIDECAR_BIN: binary } : {}) };
  const service = await fixtureFrontend(run, fixture, "drive", { ovis, bun, ptyEnv });
  const page = await get(run, service.origin, html);
  const cookie = page.headers.getSetCookie().map(line => line.split(";", 1)[0]).join("; ");
  await page.body?.cancel();
  assert.ok(page.ok && cookie, "private navigation");
  const ws = new WebSocket(service.origin.replace(/^http/, "ws") + "/ws", { headers: { origin: service.origin, cookie }, handshakeTimeout: 4000 });
  const frames = [];
  let firstPaint;
  const send = frame => ws.send(JSON.stringify(frame));
  const match = (type, test = () => true) => frames.find(frame => frame.type === type && test(frame));
  ws.on("error", () => {});
  ws.on("message", bytes => {
    const f = JSON.parse(String(bytes));
    if (f.type === "pty-data" && f.pane_id === pane) {
      firstPaint ??= performance.now();
    } else if (["role-ack", "input-ready", "input-result"].includes(f.type)) frames.push(f);
  });
  const cols = 253, rows = 78;
  try {
    await until(run, () => ws.readyState === WebSocket.OPEN);
    assert.ok(fixture.snapshot().panes.some(one => one.pane_id === pane), "inventory pane in owned snapshot");
    send({ type: "role", mode: "interact" });
    await until(run, () => match("role-ack", f => f.mode === "interact"));
    const attached = performance.now();
    send({ type: "attach", pane_id: pane, cols, rows });
    await until(run, () => match("input-ready", f => f.pane_id === pane && f.ready !== false) && firstPaint).catch(() => {
      throw new Error(`PTY ${backend} attach (ready=${!!match("input-ready")}, output=${firstPaint !== undefined})`);
    });
    service.observe();
    const host = childrenOf(service.pid).map(pid => {
      try { return [pid, readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0")]; } catch { return null; }
    }).filter(Boolean).find(([, argv]) => argv.some(arg => arg.endsWith("/pty-host.mjs") || arg === binary) && argv.includes("attach"));
    assert.ok(host, "PTY host process observed");
    const actualBackend = host[1][0] === binary ? "rust" : "node";
    assert.equal(actualBackend, backend, "backend did not fall back");
    const rss = Number(/^VmRSS:\s+(\d+)/m.exec(readFileSync(`/proc/${host[0]}/status`, "utf8"))?.[1]);
    assert.ok(rss > 0, "PTY host RSS sampled");
    let id = 0;
    const metrics = [];
    for (let i = 0; i < 5; i++) {
      const marker = `${backend}-${i}`;
      const check = `F2C_GEOM:${marker}:78 253`;
      const start = performance.now();
      // The prefix/geometry cannot occur in the input itself, only in stty's output.
      send({ type: "input", pane_id: pane, id: ++id, text: marker });
      await until(run, () => match("input-result", f => f.id === id && f.ok === true));
      send({ type: "input", pane_id: pane, id: ++id, text: "\r" });
      await until(run, () => match("input-result", f => f.id === id && f.ok === true));
      await until(run, async () => {
        const visible = await fixture.visible(pane);
        const dimensions = new RegExp(`F2C_GEOM:${marker}:(\\d+ \\d+)`).exec(visible)?.[1];
        if (dimensions && dimensions !== "78 253") throw new Error(`PTY ${backend} readback (reported dimensions: ${dimensions})`);
        return visible.includes(check);
      });
      metrics.push(Math.round(performance.now() - start));
    }
    return { backend: actualBackend, cols, rows, firstPaintMs: Math.round(firstPaint - attached), hostRssKiB: rss,
      inputToGeometryMs: metrics, verifiedGeometryProbes: metrics.length };
  } finally { ws.terminate(); await service.stop(); }
}

async function systemdInventory(run) {
  const home = mkdtempSync(join(homedir(), ".hg-f2c-probe-"));
  run.defer(() => rmSync(home, { recursive: true, force: true }));
  const outside = join(run.root, "fs-outside"), state = join(run.root, "fs-state");
  mkdirSync(outside, { mode: 0o700 });
  mkdirSync(state, { mode: 0o700 });
  for (const dir of [home, outside, state]) writeFileSync(join(dir, "test"), "control\n", { mode: 0o600 });
  const inUnit = (props, command, args) => {
    run.signal.throwIfAborted();
    const result = spawnSync("systemd-run", ["--user", "--wait", "--pipe", "--collect", "-p", "RuntimeMaxSec=8s", "-p", "TimeoutStopSec=2s",
      ...props.flatMap(p => ["-p", p]), "--", command, ...args], { encoding: "utf8", timeout: 14_000 });
    return { exit: result.status, lines: result.stdout?.trim().split("\n") ?? [] };
  };
  const fsProbe = (props, dir) => {
    const measure = inUnit(props, "/bin/sh", ["-c", 'if read -r line < "$1/test" && [ "$line" = control ]; then echo read; fi; if (printf x >> "$1/test") 2>/dev/null; then echo target; fi; if (printf x >> "$2/test") 2>/dev/null; then echo state; fi', "probe", dir, state]);
    const result = { exit: measure.exit, read: measure.lines.includes("read"), targetWrite: measure.lines.includes("target"), stateWrite: measure.lines.includes("state") };
    // Reset only owned files between the unconstrained and constrained controls.
    for (const path of [dir, state]) writeFileSync(join(path, "test"), "control\n", { mode: 0o600 });
    return result;
  };
  const homeControl = fsProbe([], home), homeProbe = fsProbe(["ProtectHome=read-only"], home);
  const systemControl = fsProbe([], outside), systemProbe = fsProbe(["ProtectSystem=strict", `ReadWritePaths=${state}`], outside);
  const verdict = (control, probe) => !control.read || !control.targetWrite || !control.stateWrite ? "not verified" :
    probe.exit !== 0 ? "unsupported" : probe.read && !probe.targetWrite && probe.stateWrite ? "enforced" :
      probe.read && probe.targetWrite && probe.stateWrite ? "unsupported" : "not verified";
  const listener = createServer(socket => socket.end());
  run.defer(() => { if (listener.listening) return new Promise((resolve, reject) => listener.close(err => err ? reject(err) : resolve())); });
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  const attempt = props => {
    const { exit, lines } = inUnit(props, "/usr/bin/python3", ["-c", 'import socket,sys\ntry:\n socket.create_connection(("127.0.0.1", int(sys.argv[1])),timeout=2).close()\n print("connected")\nexcept OSError:\n print("denied")', String(port)]);
    return { exit, outcome: lines.includes("connected") ? "connected" : lines.includes("denied") ? "denied" : "no-probe" };
  };
  const control = attempt([]), denied = attempt(["IPAddressDeny=any"]), allowed = attempt(["IPAddressDeny=any", "IPAddressAllow=localhost"]);
  return { protectHome: { control: homeControl, probe: homeProbe, status: verdict(homeControl, homeProbe) },
    protectSystem: { control: systemControl, probe: systemProbe, status: verdict(systemControl, systemProbe) },
    ipAddressDeny: { control, denied, allowed, status: control.outcome !== "connected" ? "not verified" :
      denied.outcome === "connected" || denied.exit !== 0 ? "unsupported" : denied.outcome === "denied" && allowed.outcome === "connected" ? "enforced" : "not verified" } };
}

async function inventory() {
  const run = scope(300_000);
  const evidence = { phase: "F2c round 2", mode: "private fixtures only" };
  let phase = "boot", complete = false;
  try {
    const fixture = await fixtureHerdr(run, { name: "inventory" });
    const repo = join(fixture.root, "repo");
    mkdirSync(repo, { mode: 0o700 });
    runGit(repo, "init", "-q");
    runGit(repo, "commit", "--allow-empty", "-qm", "fixture");
    const { workspace, root_pane } = fixture.write(["workspace", "create", "--cwd", repo, "--no-focus"]);
    const id = workspace.workspace_id, pane = root_pane.pane_id;
    const ui = join(fixture.env.HOME, ".config/herdr-web-ui");
    const before = filesOrEmpty(ui);
    const watch = await fixtureFrontend(run, fixture, "watch", { ovis, bun });
    const worktree = `/api/worktree/list?workspace_id=${encodeURIComponent(id)}`;
    const rest = await get(run, watch.origin + worktree);
    const code = (await rest.json()).error?.code;
    const through = await get(run, watch.origin, html);
    assert.ok(watch.ovisPort, "owned upstream port discovered");
    const direct = await get(run, `http://127.0.0.1:${watch.ovisPort}/`, html);
    const csp = response => {
      const policy = response.headers.get("content-security-policy");
      return { status: response.status, sha256: policy && createHash("sha256").update(policy).digest("hex") };
    };
    evidence.csp = { through: csp(through), direct: csp(direct) };
    evidence.csp.equal = !!evidence.csp.through.sha256 && evidence.csp.through.sha256 === evidence.csp.direct.sha256;
    await Promise.all([through.body?.cancel(), direct.body?.cancel()]);
    await watch.stop();
    evidence.herdrWebUi = { before, after: filesOrEmpty(ui), scope: "~/.config/herdr-web-ui in a fresh fixture home; no real home boot" };
    phase = "worktree";
    const drive = await fixtureFrontend(run, fixture, "drive", { ovis, bun });
    const driven = await get(run, drive.origin + worktree);
    const driveResult = await driven.json();
    const rpcCount = fixture.read(["worktree", "list", "--workspace", id]).worktrees?.length;
    evidence.worktree = { watchRest: rest.status, watchError: code === "read_only" ? code : "unexpected", driveRest: driven.status,
      driveCount: driveResult.worktrees?.length, rpcCount, spike404: "not reproduced with a private Git workspace and explicit workspace_id; cause unproven" };
    await drive.stop();
    assert.ok(rest.status === 403 && code === "read_only" && driven.ok && rpcCount > 0 && rpcCount === driveResult.worktrees?.length && evidence.csp.equal, "worktree and CSP assertions");
    evidence.dist = distInventory();
    phase = "pty";
    const { binary, metrics } = await cargoOffline(run);
    evidence.ptySidecar = { cargoOffline: metrics, scope: "sequential actual Node/Rust attaches to the same private pane at 253×78; timing includes WS, PTY and visible-text RPC polling, not an isolated throughput benchmark" };
    assert.equal(metrics.exit, 0, "offline sidecar build");
    fixture.write(["pane", "run", pane, "/bin/sh", "-c", "stty icanon -echo -echonl; echo F2C_BENCH_READY; while IFS= read -r marker; do printf 'F2C_GEOM:%s:' \"$marker\"; stty size; done"]);
    await until(run, async () => (await fixture.visible(pane)).split("\n").includes("F2C_BENCH_READY"));
    for (const host of ["node", "rust"]) evidence.ptySidecar[host] = await measurePty(run, fixture, pane, host, binary);
    phase = "systemd";
    evidence.systemdRun = await systemdInventory(run);
    complete = true;
  } catch (error) {
    const message = /^(fixture condition timed out|PTY (node|rust) (attach|readback) \([a-z0-9:= ,]+\))$/.test(error.message) ? error.message : "probe failed";
    console.error(`inventory stopped at ${phase}: ${message}`);
  } finally {
    evidence.cleanup = await run.close();
  }
  evidence.complete = complete && evidence.cleanup;
  if (!complete) evidence.abortAt = phase;
  writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify(evidence));
  if (!evidence.complete) process.exitCode = 1;
}

await inventory();
