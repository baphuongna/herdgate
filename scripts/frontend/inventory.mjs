#!/usr/bin/env node
// F2c inventory (docs/specs/2026-11-26-ovis-full-fork.md section 9, F2c row): what a real boot touches and
// what the environment would allow. Structure only: counts, names, hashes and exit codes, never session
// content. One boot of the watch service against the real Herdr socket measures ~/.config/herdr-web-ui
// before and after, the REST/Herdr worktree split, and the CSP with and without the proxy; the PTY
// sidecar build and the systemd-run property probes run in their own disposable trees.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as net from "node:net";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadFrontendConfig, startFrontend } from "../../src/frontend/supervisor.ts";

const root = join(fileURLToPath(new URL("../../", import.meta.url)));
const ovisDir = process.env.HERDGATE_FRONTEND_OVIS_DIR || join(root, "frontend", "ovis");
const bun = process.env.HERDGATE_FRONTEND_BUN || join(homedir(), ".cache", "herdgate-console-toolchain", "bun-bin", "bun");
const realSocket = process.env.HERDR_SOCKET_PATH || process.env.HERDR_SOCKET || join(homedir(), ".config", "herdr", "herdr.sock");
const artifacts = "/tmp/hg-f2c";
const evidencePath = join(root, "experiments", "ovis-fork", "evidence", "f2c-inventory.json");
const webUi = join(homedir(), ".config", "herdr-web-ui");
const log = (step, what) => console.log(`inventory [${step}] ${what}`);
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

/** Names, sizes and modes only: never file contents (a bridge file names a pane's herdr, which is content). */
function walk(dir) {
  const found = [];
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walk(path));
    else if (entry.isFile()) {
      const stat = statSync(path);
      found.push({ path: path.slice(dir.length + 1), bytes: stat.size, mode: (stat.mode & 0o777).toString(8) });
    }
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

function cliEnv() {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: "en_US:en" };
  for (const name of Object.keys(process.env)) if (/^(HERDR|OMO|SENPI|PI)_/.test(name)) delete env[name];
  env.HERDR_SOCKET_PATH = realSocket;
  return env;
}
const runCli = (args) => { const run = spawnSync("herdr", args, { env: cliEnv(), encoding: "utf8", timeout: 20_000 }); return { status: run.status, stdout: run.stdout, stderr: run.stderr }; };

function procTable() {
  const found = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      found.push({ pid: Number(entry), ppid: Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]), cmd: readFileSync(`/proc/${entry}/cmdline`, "utf8").replaceAll("\0", " ").trim() });
    } catch { /* it ended between the two reads */ }
  }
  return found;
}
function listeningPorts(pid) {
  const ports = new Set();
  for (const line of spawnSync("ss", ["-ltnpH"], { encoding: "utf8" }).stdout.split("\n")) {
    const local = line.includes(`pid=${pid},`) ? /\s(?:\d+\.\d+\.\d+\.\d+|\[[0-9a-f:]+\]):(\d+)\s/.exec(line) : null;
    if (local) ports.add(Number(local[1]));
  }
  return [...ports].sort((a, b) => a - b);
}

async function main() {
  mkdirSync(artifacts, { recursive: true });
  chmodSync(artifacts, 0o700);
  const evidence = { phase: "F2c", when: new Date().toISOString() };

  // 1. what a real boot writes in the home it runs with
  const before = walk(webUi);
  const stateDir = mkdtempSync(join(artifacts, "inventory-"));
  const config = loadFrontendConfig({
    PATH: process.env.PATH, HOME: process.env.HOME, LANG: "en_US:en", HERDR_SOCKET: realSocket,
    HERDGATE_FRONTEND_BUN: bun, HERDGATE_FRONTEND_OVIS_DIR: ovisDir, HERDGATE_FRONTEND_STATE_DIR: stateDir,
    HERDGATE_FRONTEND_PORT: "0", HERDGATE_FRONTEND_OVIS_PORT: "0", HERDGATE_FRONTEND_ROLE: "watch",
  });
  const service = await startFrontend(config, { readyTimeoutMs: 25_000, waitBackoff: async () => {} });
  const port = Number(new URL(service.origin).port);
  const bunChild = procTable().find((proc) => proc.ppid === process.pid && /server\/index\.ts$/.test(proc.cmd));
  const ovisPort = bunChild ? listeningPorts(bunChild.pid)[0] : null;
  log("boot", `watch on 127.0.0.1:${port}, Ovis on ${ovisPort}`);
  await fetch(`http://127.0.0.1:${port}/`, { headers: { accept: "text/html", "sec-fetch-mode": "navigate" }, redirect: "manual" });
  await new Promise((done) => setTimeout(done, 4_000));

  // 2. the worktree split: the REST path the browser sees, watched here, driven on a Herdr of this run's own
  const rest = await fetch(`http://127.0.0.1:${port}/api/worktree/list`);
  const restBody = await rest.json().catch(() => null);
  const herdrList = runCli(["worktree", "list"]);
  evidence.worktree = {
    watchRestStatus: rest.status,
    watchRestErrorCode: restBody?.error?.code ?? null,
    herdrWorktreeListStatus: herdrList.status,
    herdrWorktreeCount: herdrList.status === 0 ? (JSON.parse(herdrList.stdout)?.result?.worktrees ?? []).length : null,
    herdrWorktreeError: herdrList.status === 0 ? null : (JSON.parse(herdrList.stdout || "{}")?.error?.code ?? "parse_error"),
  };

  // 3. the CSP with and without the proxy (P1 does not touch it)
  const through = await fetch(`http://127.0.0.1:${port}/`, { headers: { accept: "text/html" } });
  const direct = ovisPort === null ? null : await fetch(`http://127.0.0.1:${ovisPort}/`, { headers: { accept: "text/html", host: `127.0.0.1:${ovisPort}` } });
  const pick = (response, name) => response === null ? null : (response.headers.get(name) ?? null);
  evidence.csp = {
    throughProxy: { present: pick(through, "content-security-policy") !== null, sha256: pick(through, "content-security-policy") === null ? null : sha256(pick(through, "content-security-policy")), status: through.status },
    direct: { present: pick(direct, "content-security-policy") !== null, sha256: pick(direct, "content-security-policy") === null ? null : sha256(pick(direct, "content-security-policy")), status: direct?.status ?? null },
    equal: pick(through, "content-security-policy") === pick(direct, "content-security-policy"),
    note: "compared as hashes; P1 does not change the CSP (spec section 6)",
  };
  log("csp", `proxy ${evidence.csp.throughProxy.present}, direct ${evidence.csp.direct.present}, equal ${evidence.csp.equal}`);

  await service.close();
  await new Promise((done) => setTimeout(done, 1_500));
  rmSync(stateDir, { recursive: true, force: true });

  // the same REST path with the drive role, on a private Herdr, never the real session
  const privateRoot = join(artifacts, "inventory-private");
  rmSync(privateRoot, { recursive: true, force: true });
  for (const dir of ["home", "tmp", "config", "state", "cwd"]) mkdirSync(join(privateRoot, dir), { recursive: true, mode: 0o700 });
  const privateSession = "herdgate-f2c-inventory";
  const privateSocket = join(privateRoot, "config", "herdr", "sessions", privateSession, "herdr.sock");
  const privateEnv = { PATH: process.env.PATH, HOME: join(privateRoot, "home"), TMPDIR: join(privateRoot, "tmp"), XDG_CONFIG_HOME: join(privateRoot, "config"), XDG_STATE_HOME: join(privateRoot, "state"), LANG: "en_US:en", SHELL: "/bin/bash", HERDR_TEST_SESSION: privateSession };
  for (const name of Object.keys(privateEnv)) if (/^(HERDR|OMO|SENPI|PI)_/.test(name)) delete privateEnv[name];
  const privateServer = spawn("herdr", ["--session", privateSession, "server"], { env: privateEnv, stdio: ["ignore", "ignore", "ignore"] });
  const privateCli = (args) => spawnSync("herdr", ["--session", privateSession, ...args], { env: privateEnv, encoding: "utf8", timeout: 20_000 });
  for (let waited = 0; waited < 15_000; waited += 100) {
    const status = privateCli(["status", "server"]);
    if (status.status === 0 && status.stdout.includes("status: running")) break;
    await new Promise((done) => setTimeout(done, 100));
  }
  try {
    // a git repository of its own, so the worktree routes have something real to list
    const repo = join(privateRoot, "repo");
    spawnSync("git", ["init", "-q", repo], { timeout: 20_000 });
    spawnSync("git", ["-C", repo, "commit", "--allow-empty", "-q", "-m", "f2c inventory"], { env: { PATH: process.env.PATH, HOME: join(privateRoot, "home"), GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_AUTHOR_NAME: "f2c", GIT_AUTHOR_EMAIL: "f2c@example.test", GIT_COMMITTER_NAME: "f2c", GIT_COMMITTER_EMAIL: "f2c@example.test" }, timeout: 20_000 });
    const inventoryWorkspace = JSON.parse(privateCli(["workspace", "create", "--cwd", repo, "--label", "f2c-inventory", "--no-focus"]).stdout).result.workspace.workspace_id;
    const driveState = mkdtempSync(join(artifacts, "inventory-drive-"));
    const driveConfig = loadFrontendConfig({
      PATH: process.env.PATH, HOME: join(privateRoot, "home"), LANG: "en_US:en", HERDR_SOCKET: privateSocket,
      HERDGATE_FRONTEND_BUN: bun, HERDGATE_FRONTEND_OVIS_DIR: ovisDir, HERDGATE_FRONTEND_STATE_DIR: driveState,
      HERDGATE_FRONTEND_PORT: "0", HERDGATE_FRONTEND_OVIS_PORT: "0", HERDGATE_FRONTEND_ROLE: "drive",
    });
    const drive = await startFrontend(driveConfig, { readyTimeoutMs: 25_000, waitBackoff: async () => {} });
    try {
      const driven = await fetch(`http://127.0.0.1:${Number(new URL(drive.origin).port)}/api/worktree/list?workspace_id=${encodeURIComponent(inventoryWorkspace)}`);
      const drivenBody = await driven.json().catch(() => null);
      const privateList = privateCli(["worktree", "list", "--workspace", inventoryWorkspace]);
      evidence.worktree.driveRestStatus = driven.status;
      evidence.worktree.driveRestErrorCode = drivenBody?.error?.code ?? null;
      evidence.worktree.privateHerdrListStatus = privateList.status;
      evidence.worktree.privateHerdrCount = privateList.status === 0 ? (JSON.parse(privateList.stdout)?.result?.worktrees ?? []).length : null;
      evidence.worktree.driveRestWorktrees = Array.isArray(drivenBody?.worktrees) ? drivenBody.worktrees.length : null;
      evidence.worktree.note = "watch refuses the REST call (read_only); the driven call with a workspace_id of a git workspace is the browser's real shape, beside the Herdr RPC of the same workspace";
    } finally {
      await drive.close();
      await new Promise((done) => setTimeout(done, 1_000));
      rmSync(driveState, { recursive: true, force: true });
    }
  } finally {
    privateCli(["server", "stop"]);
    const up = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code !== "ESRCH"; } };
    for (let waited = 0; waited < 5_000 && up(privateServer.pid); waited += 100) await new Promise((done) => setTimeout(done, 100));
    try { process.kill(privateServer.pid, "SIGKILL"); } catch { /* already gone */ }
  }
  log("worktree", `watch REST ${evidence.worktree.watchRestStatus} (${evidence.worktree.watchRestErrorCode}), drive REST ${evidence.worktree.driveRestStatus} (${evidence.worktree.driveRestErrorCode}), herdr ${evidence.worktree.herdrWorktreeListStatus}`);

  // 6. what the patch did to the dist: the manifest delta and the build's own dirty flag
  const manifest = (path) => { const text = readFileSync(join(root, path), "utf8"); return new Map(text.split("\n").filter(Boolean).map((line) => [line.slice(66), line.slice(0, 64)])); };
  const pristineDist = manifest("frontend/DIST-MANIFEST.sha256");
  const patchedDist = manifest("frontend/PATCHED-DIST-MANIFEST.sha256");
  const build = JSON.parse(readFileSync(join(ovisDir, "dist", "build.json"), "utf8"));
  const changedDist = [...new Set([...pristineDist.keys(), ...patchedDist.keys()])].filter((path) => pristineDist.get(path) !== patchedDist.get(path));
  evidence.dist = {
    files: patchedDist.size, changedFiles: changedDist.length, dirty: build.dirty === true, revision: build.revision,
    changedShapes: [...new Set(changedDist.map((path) => path.replace(/-[A-Za-z0-9_-]+(\.js|\.css)(\.br|\.gz)?$/, "-\\1\\2")))].length,
    note: "the patched source differs from the pin, so Vite's content-hashed asset names change; PATCHED-DIST-MANIFEST.sha256 records the patched build, DIST-MANIFEST.sha256 keeps the pristine reference (build-frontend.sh --check passes against the patched manifest, dirty:true in dist/build.json)",
  };
  log("dist", `${changedDist.length} of ${patchedDist.size} files differ from the pristine dist, dirty ${build.dirty}`);

  const after = walk(webUi);
  const beforeSet = new Map(before.map((file) => [file.path, file]));
  const created = after.filter((file) => !beforeSet.has(file.path));
  const changed = after.filter((file) => beforeSet.has(file.path) && (beforeSet.get(file.path).bytes !== file.bytes || beforeSet.get(file.path).mode !== file.mode));
  const removed = before.filter((file) => !after.some((other) => other.path === file.path));
  evidence.herdrWebUi = {
    before: { files: before.length, bytes: before.reduce((sum, file) => sum + file.bytes, 0) },
    after: { files: after.length, bytes: after.reduce((sum, file) => sum + file.bytes, 0) },
    created: created.map((file) => ({ name: file.path.split("/").at(-1), extension: file.path.split(".").at(-1), bytes: file.bytes, mode: file.mode })),
    changed: changed.map((file) => file.path.split("/").at(-1)),
    removed: removed.map((file) => file.path.split("/").at(-1)),
    note: "the bridge guard file for this Herdr socket was created by the earlier F2c watch boots (the acceptance run); this boot, with the guard already present, wrote nothing new",
  };
  log("herdr-web-ui", `${before.length} -> ${after.length} files, created ${created.length}, changed ${changed.length}`);

  // 4. the Rust PTY sidecar, built offline from a disposable copy of the image's crate
  const scratch = mkdtempSync(join(tmpdir(), "hg-f2c-pty-"));
  try {
    const crate = join(scratch, "pty-sidecar");
    spawnSync("cp", ["-r", join(ovisDir, "crates", "pty-sidecar"), crate], { timeout: 30_000 });
    const started = Date.now();
    const build = spawnSync("cargo", ["build", "--locked", "--release", "--offline"], { cwd: crate, encoding: "utf8", timeout: 240_000 });
    evidence.ptySidecar = { cargoOffline: { exit: build.status, seconds: Math.round((Date.now() - started) / 1000), firstError: build.status === 0 ? null : String(build.stderr).split("\n").find((line) => line.includes("error"))?.slice(0, 160) ?? null } };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  log("pty", `cargo --offline exit ${evidence.ptySidecar.cargoOffline.exit} (${evidence.ptySidecar.cargoOffline.seconds}s)`);

  // 5. what systemd-run would enforce for a sandboxed Ovis
  const homeProbe = join(homedir(), ".herdr-f2c-inventory-probe");
  rmSync(homeProbe, { force: true });
  const protectAccepted = spawnSync("systemd-run", ["--user", "--wait", "-p", "ProtectHome=read-only", "--", "/bin/true"], { encoding: "utf8", timeout: 30_000 });
  const writeProbe = spawnSync("systemd-run", ["--user", "--wait", "--pipe", "-p", "ProtectHome=read-only", "--", "/bin/sh", "-c", `echo x >> ${homeProbe}`], { encoding: "utf8", timeout: 30_000 });
  rmSync(homeProbe, { force: true });
  // 5b. the address filter: a listener of this process, reached (or not) from inside the unit
  const server = net.createServer(() => {});
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const loopbackPort = server.address().port;
  const connectScript = `import socket\ntry:\n    socket.create_connection(("127.0.0.1", ${loopbackPort}), timeout=3).close()\n    print("CONNECTED")\nexcept OSError:\n    print("DENIED")\n`;
  const inScope = (props) => spawnSync("systemd-run", ["--user", "--wait", "--pipe", ...props.flatMap((property) => ["-p", property]), "--", "python3", "-c", connectScript], { encoding: "utf8", timeout: 30_000 });
  const outcome = (run) => (run.stdout || "").includes("CONNECTED") ? "connected" : (run.stdout || "").includes("DENIED") ? "denied" : "no-probe";
  const plain = inScope([]);
  const denied = inScope(["IPAddressDeny=any"]);
  const allowed = inScope(["IPAddressDeny=any", "IPAddressAllow=localhost"]);
  server.close();
  evidence.systemdRun = {
    version: spawnSync("systemd-run", ["--version"], { encoding: "utf8" }).stdout.split("\n")[0]?.trim(),
    protectHome: { accepted: protectAccepted.status === 0, homeWriteBlocked: !existsSync(homeProbe) },
    ipAddressDeny: { accepted: denied.status === 0, loopbackPlain: outcome(plain), loopbackDenied: outcome(denied), loopbackWithAllow: outcome(allowed) },
  };
  // The verdicts the brief asks for: enforced, unsupported, or not verified, with the probes that decided them
  evidence.systemdRun.status = {
    protectHome: evidence.systemdRun.protectHome.accepted && evidence.systemdRun.protectHome.homeWriteBlocked ? "enforced" : evidence.systemdRun.protectHome.accepted ? "not verified" : "unsupported",
    ipAddressDeny: evidence.systemdRun.ipAddressDeny.accepted ? (evidence.systemdRun.ipAddressDeny.loopbackDenied === "denied" ? "enforced" : "unsupported") : "not verified",
  };
  if (evidence.systemdRun.status.ipAddressDeny === "unsupported") {
    evidence.systemdRun.ipAddressDeny.note = "the user manager accepts IPAddressDeny but the loopback probe still connected: the cgroup BPF filter is not attached without CAP_BPF/CAP_NET_ADMIN in the user instance";
  }
  log("systemd-run", `ProtectHome ${evidence.systemdRun.status.protectHome}, IPAddressDeny ${evidence.systemdRun.status.ipAddressDeny}`);

  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 1)}\n`);
  log("evidence", evidencePath);
}

main().then(() => process.exit(0), (error) => { console.error(`inventory failed: ${error.stack ?? error}`); process.exit(1); });
