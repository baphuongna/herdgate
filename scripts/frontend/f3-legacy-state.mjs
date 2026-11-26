#!/usr/bin/env node
// F3 legacy-state proof (docs/specs/2026-11-26-ovis-f3-f5-delivery.md F3 item 2, "Legacy-state proof"): the real fork
// server, booted alone under strace on a disposable state seeded with every legacy/cloud record upstream's boot would
// read, migrate or write. Hashes prove no writes; the trace proves no opens or reads: every read is attributed to its
// path through the openat stream's descriptor table, and the seeded paths sit under a unique canary directory so a match
// cannot be ambiguous. Also counted: connect() attempts by family (loopback only), execve (the server alone), listeners.
// Counts only are persisted.
//
//   node scripts/frontend/f3-legacy-state.mjs      # writes experiments/ovis-fork/evidence/f3-legacy-state.json
//
// The server is the vendor image's (HERDGATE_FRONTEND_TEST_OVIS_DIR, default frontend/ovis), started the way the
// supervisor starts it (`bun --no-env-file server/index.ts`, HERDGATE_FORK=ovis-local-only) on a private Herdr fixture.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fixtureHerdr, ownChild, scope, until } from "./fixture-runtime.mjs";

const image = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR ?? fileURLToPath(new URL("../../frontend/ovis/", import.meta.url));
const bun = process.env.HERDGATE_FRONTEND_TEST_BUN ?? process.env.HERDGATE_FRONTEND_BUN ?? join(process.env.HOME ?? "/", ".cache", "herdgate-console-toolchain", "bun-bin", "bun");
const strace = process.env.HERDGATE_FRONTEND_TEST_STRACE ?? "/usr/bin/strace";
const evidenceFile = new URL("../../experiments/ovis-fork/evidence/f3-legacy-state.json", import.meta.url);
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Every file under `root` with its hash and mode: what "unchanged" is measured against. */
function tree(root) {
  const files = {};
  (function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files[path.slice(root.length + 1)] = `${entry.mode & 0o777} ${sha256(path)}`;
      else files[path.slice(root.length + 1)] = `other:${entry.isSymbolicLink() ? "symlink" : "?"}`;
    }
  })(root);
  return files;
}

/** The legacy and cloud records upstream's boot reads, migrates or writes (server/ at the pin), under their own names. */
const LEGACY = {
  state: ["devices.json", "account-pc.json", "account-pending.json", "account-log.json", "account-tombstones.json", "account-tombstones.pending.json", "account-held.json",
    "account-introductions.json", "account-completion.json", "account-enrolling.json", "account-handed-lifts.json", "identity.json", "join-notices.json", "machines.json",
    "push-subscriptions.json", "push-keys.json", "push-delivery.json", "push-retired.json", "vapid.json", "telemetry.json", "updates.jsonl", "settings.json", "state.json",
    "supervisor.lock", "safety-log.jsonl", "journal.jsonl", "tailnet-nodes.json", "remote-pcs.json", "pending-push.json"],
  "state/machines": ["machines.json", "remote.json", "settings.json"],
  "state/pending": ["push.json", "join.json"],
  home: [".ovis/devices.json", ".ovis/identity.json", ".ovis/safety-log.jsonl", ".ovis/state-marker", ".ovis/journal.jsonl", ".ssh/config", ".ssh/known_hosts", ".config/ovis/devices.json"],
};
const CANARY = "f3-canary-legacy-record";

/** `execve` count, connect() attempts by address family and loopback-ness, and reads of the canary paths, from an strace log of the whole tree. */
function traceFacts(log, canaries) {
  const fds = new Map(); // pid -> fd -> path (the openat stream's descriptor table, closed on close/dup-ish events we do not need: a reuse overwrites)
  const canaryOpens = [];
  const canaryReads = [];
  const execs = new Set();
  const connects = { AF_INET: { loopback: 0, other: 0 }, AF_INET6: { loopback: 0, other: 0 }, unixOrOther: {} };
  const listeners = new Set();
  const isCanary = (path) => path !== undefined && canaries.has(path);
  for (const line of log.split("\n")) {
    const pid = /^\d+\s+/.exec(line)?.[0].trim();
    if (!pid) continue;
    const open = /openat\([^,]+, "([^"]*)", ([^)]*)\)\s+= (\d+)$/.exec(line);
    if (open && open[3] !== "-1") {
      const table = fds.get(pid) ?? new Map();
      table.set(open[3], open[1]);
      fds.set(pid, table);
      if (isCanary(open[1])) canaryOpens.push({ pid, path: open[1], flags: open[2].split("|")[0] });
      continue;
    }
    const close = /close\((\d+)\)\s+= 0$/.exec(line);
    if (close) { fds.get(pid)?.delete(close[1]); continue; }
    const read = /read\((\d+),/.exec(line);
    if (read && read[1] !== "4294967295") {
      const path = fds.get(pid)?.get(read[1]);
      if (isCanary(path)) canaryReads.push({ pid, path, fd: read[1] });
      continue;
    }
    const exec = /^(\d+)\s+execve\("([^"]*)",/.exec(line);
    if (exec) { execs.add(exec[2]); continue; }
    // connect<TWO>(fd, {sa_family=AF_INET, sa_port=htons(41280), inet_addr("127.0.0.1")}, 16) · AF_UNIX for the Herdr socket · anything else
    if (/\bconnect(?:<TWO>)?\(\d+, \{sa_family=/.test(line)) {
      const family = /sa_family=AF_INET6\b/.exec(line)?.[0] ?? /sa_family=AF_INET\b/.exec(line)?.[0] ?? /sa_family=(\w+)/.exec(line)?.[1];
      const address = /inet_addr\("([0-9.]+)"\)/.exec(line)?.[1] ?? /inet_pton\(AF_INET6, ([0-9a-f:]+),/.exec(line)?.[1] ?? null;
      if (family === "AF_INET" || family === "AF_INET6") connects[family][address === "127.0.0.1" || address === "::1" || address === null ? "loopback" : "other"]++;
      else connects.unixOrOther[family ?? "unknown"] = (connects.unixOrOther[family ?? "unknown"] ?? 0) + 1;
      continue;
    }
    const listen = /listen\(\d+, \d+\)\s+= 0$/.exec(line);
    if (listen) listeners.add(pid);
  }
  // what no fork boot may launch: the cloud, remote-PC and legacy helpers upstream had
  const LEGACY_HELPERS = /(^|\/)(tailscale|tailscaled|ssh|ssh-add|ssh-keygen|scp|ovis-update|ovis-remote|remote-entry|ovis-runtime-move|cloudflared)( |$)/;
  const legacyHelpers = [...execs].filter((exec) => LEGACY_HELPERS.test(exec));
  return { execs: [...execs].sort(), legacyHelpers, connects, listenerPids: listeners.size, canaryOpens, canaryReads };
}

async function prove() {
  const run = scope(200_000);
  // measured, not declared (procfs's network tables are the reader's namespace's): the interfaces and routes this
  // process has; an offline namespace of its own has loopback alone and no route
  const netns = (() => {
    const text = (file) => { try { return readFileSync(file, "utf8"); } catch { return null; } };
    const dev = text("/proc/net/dev");
    const interfaces = dev === null ? null : [...dev.matchAll(/^\s*(\S+):/gm)].map((m) => m[1]).sort();
    const routes = text("/proc/net/route")?.split("\n").filter((line) => line && !line.startsWith("Iface")).length ?? null;
    return { interfaces, routes, offline: interfaces !== null && routes === 0 && interfaces.every((name) => name === "lo") };
  })();
  const out = { phase: "F3 legacy-state proof", at: new Date().toISOString(), abortAt: null, cleanup: false, verdict: null, netns };
  let phase = "boot";
  let herdr;
  try {
    if (!existsSync(strace)) throw new Error(`strace not found at ${strace}`);
    herdr = await fixtureHerdr(run, { name: "f3legacy" });
    const seed = mkdtempSync(join(run.root, "canary-"));
    chmodSync(seed, 0o700);
    const state = join(seed, "state");
    const home = join(seed, "home");
    const tmp = join(seed, "tmp");
    for (const dir of [state, home, tmp, join(state, "machines"), join(state, "pending"), join(seed, "xdg-cache"), join(seed, "bun-install")]) mkdirSync(dir, { recursive: true, mode: 0o700 });
    // the canary content: unique, so a write of it anywhere else, or a read echoed anywhere, is attributable
    let seeded = 0;
    for (const [dir, names] of Object.entries(LEGACY)) {
      for (const name of names) {
        const file = join(dir.startsWith("home") ? home : state, dir.replace(/^home\/?/, ""), name);
        mkdirSync(join(file, ".."), { recursive: true, mode: 0o700 });
        writeFileSync(file, JSON.stringify({ canary: CANARY, record: name, server_id: "a".repeat(32), devices: [{ id: CANARY }], relay: "wss://relay.example.test", endpoint: "https://push.example.test/f3" }) + "\n", { mode: 0o600 });
        seeded++;
      }
    }
    const before = tree(seed);
    // the canaries are the seeded files alone (exact paths): the state dir also takes local product files, which may change
    const canaries = new Set(Object.keys(before).map((path) => join(seed, path)));
    const log = join(process.env.HERDGATE_FRONTEND_TEST_STRACE_LOG_DIR ?? run.root, "f3-legacy-strace.log");
    phase = "trace";
    // the server alone, as the supervisor starts it, under strace -f for the whole tree; -s 0: paths and counts, never data
    const output = [];
    let child;
    child = ownChild(run, strace, ["-f", "-qq", "-s", "0", "-e", "trace=%file,read,execve,connect,listen", "-o", log, "--", bun, "--no-env-file", "server/index.ts"], { cwd: image, stdio: ["ignore", "pipe", "pipe"],
      env: { PATH: "/usr/bin:/bin", HOME: home, TMPDIR: tmp, XDG_CACHE_HOME: join(seed, "xdg-cache"), BUN_INSTALL: join(seed, "bun-install"), OVIS_STATE_DIR: state, HOST: "127.0.0.1", PORT: "0",
        OVIS_TELEMETRY: "off", DO_NOT_TRACK: "1", HERDR_SOCKET: herdr.socket, HERDGATE_FORK: "ovis-local-only" } },
      async () => { try { process.kill(child.pid, "SIGKILL"); } catch {} });
    // what the server says is kept for the one ready line and counts: never persisted
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (chunk) => output.push(chunk));
    const ready = await until(run, async () => { const found = /Ovis listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(output.join("")); return found ? Number(found[1]) : false; }, 40_000).catch(() => null);
    if (!ready) throw new Error(`the fork server did not listen (${output.join("").split("\n").filter((line) => /refus|exited|error/i.test(line)).slice(-2).join(" | ").slice(0, 300)})`);
    const port = ready;
    out.boot = { seededFiles: seeded, port, underProfile: true };
    phase = "dwell";
    await sleep(60_000);
    const after60 = tree(seed);
    phase = "activity";
    const routes = ["/api/health", "/api/machines", "/api/preferences", "/api/seen", "/api/usage", "/api/alerts/webhook", "/api/memory", "/api/herdr-ui"];
    const statuses = {};
    for (const route of routes) statuses[route] = await fetch(`http://127.0.0.1:${port}${route}`, { headers: { "x-herdr-machine": "1" }, signal: AbortSignal.timeout(5000) }).then((r) => r.status, () => "error");
    const events = await fetch(`http://127.0.0.1:${port}/api/machines/events`, { signal: AbortSignal.timeout(1500) }).then((r) => r.status, () => "timeout");
    await sleep(3_000);
    // stop it the way the supervisor does: SIGTERM, then SIGKILL 6 s later. Under ptrace Bun's SIGTERM drain did not
    // complete in the probe (it does in 2.1 s without strace: both lanes measured), so the exit after SIGTERM is
    // recorded, not required; the kill is what every supervisor would do next.
    phase = "shutdown";
    const termAt = Date.now();
    child.kill("SIGTERM");
    const exited = await until(run, async () => child.exitCode !== null || child.signalCode !== null, 6_000).catch(() => null);
    const termExitMs = exited === null ? null : Date.now() - termAt;
    if (exited === null) { child.kill("SIGKILL"); await until(run, async () => child.exitCode !== null || child.signalCode !== null, 10_000).catch(() => null); }
    const closed = child.exitCode !== null || child.signalCode !== null;
    const after = tree(seed);
    // local product files the fork writes: the state dir's own records (preferences, seen, completions, http log, usage) and
    // Bun's caches under the dirs this proof gave them; nothing under the seeded HOME, nothing of the legacy set
    const LOCAL_PRODUCT = /^(state\/((completions|preferences|seen|usage|tab-labels|muted-panes|hidden-machines|http-requests)[a-z.-]*|alerts[a-z.-]*)|(xdg-cache|bun-install)\/)/;
    const added = Object.keys(after).filter((path) => !(path in before));
    const addedLegacy = added.filter((path) => !LOCAL_PRODUCT.test(path));
    const removed = Object.keys(before).filter((path) => !(path in after));
    const modified = Object.keys(before).filter((path) => path in after && before[path] !== after[path]);
    const changed60 = Object.keys(before).filter((path) => after60[path] !== before[path]);
    phase = "trace-parse";
    const trace = traceFacts(readFileSync(log, "utf8"), canaries);
    out.runtime = { closed, exitAfterSigtermMs: termExitMs, exit: child.exitCode ?? child.signalCode, dwellSeconds: 60, activityStatuses: statuses, eventsStatus: events };
    out.state = { seededFiles: seeded, changedAt60s: changed60.length, added: added.length, addedKinds: [...new Set(added.map((path) => path.split("/")[0] + "/" + (path.split("/")[1] ?? "").replace(/[0-9a-f]{8,}.*$/, "…")))].sort(), addedOutsideLocalProduct: addedLegacy, removed, modified };
    out.trace = { execs: trace.execs, legacyHelpers: trace.legacyHelpers, connects: trace.connects, listenerPids: trace.listenerPids, canaryOpens: trace.canaryOpens.length, canaryReads: trace.canaryReads.length,
      canaryOpenPaths: [...new Set(trace.canaryOpens.map((open) => open.path.slice(seed.length + 1)))].sort(), canaryReadPaths: [...new Set(trace.canaryReads.map((read) => read.path.slice(seed.length + 1)))].sort() };
    out.verdict = changed60.length === 0 && addedLegacy.length === 0 && removed.length === 0 && modified.length === 0 && trace.canaryOpens.length === 0 && trace.canaryReads.length === 0
      && trace.legacyHelpers.length === 0 && trace.connects.AF_INET.other === 0 && trace.connects.AF_INET6.other === 0 && Object.keys(trace.connects.unixOrOther).every((family) => family === "AF_UNIX") && closed ? "passed" : "failed";
  } catch (error) {
    out.abortAt = phase;
    out.error = String(error.message ?? error).slice(0, 300);
    out.verdict = "aborted";
  }
  out.cleanup = await run.close();
  if (!out.cleanup) out.verdict = "failed";
  mkdirSync(new URL(".", evidenceFile), { recursive: true });
  writeFileSync(evidenceFile, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify({ verdict: out.verdict, abortAt: out.abortAt, error: out.error, netns: out.netns, boot: out.boot, state: out.state && { changedAt60s: out.state.changedAt60s.length, added: out.state.added.length, removed: out.state.removed.length, modified: out.state.modified.length },
    trace: out.trace, cleanup: out.cleanup }));
  if (out.verdict !== "passed") process.exitCode = 1;
}

if (process.env.HERDR_TEST_LIVE === "1") throw new Error("never run the proof against the operator's session");
await prove();
