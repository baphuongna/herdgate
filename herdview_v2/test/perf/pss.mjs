// Server PSS of v2 against v1 on the same machine, the same way (ticket 12, heap/PSS gate, O2): both bridges started
// with no backend (`HERDVIEW_BACKENDS=""`, as `scripts/budget.mjs` does), each on its own port, each served one request
// so the program is past its first paint, then `Pss:` of `/proc/<pid>/smaps_rollup` after 60 s idle, read twice.
//
// Why PSS and not RSS: v1's 80.0 MB baseline (tickets/01-budget.md) is a Windows working set, which is not comparable
// to anything Linux reports. PSS is the one number that is honest for "what this process costs": it counts shared
// pages by their share, so two Next workers and the parent do not each get billed the whole shared library. This lane
// measures v1 the same way, in the same minute, so the ratio means something; the Windows number stays in the table as
// what it is.
//
// What makes it evidence, each a gate (`checks`, exit 3 when any fails):
//   * the pid whose Pss is printed is identified by ITS cmdline (`server/main.ts`), read in the same call as the
//     number — a harness printing its own Pss under the server's name is the oldest lie in this file's family;
//   * each server answered `GET /` with 200 before the clock starts (a server that never served is not "idle");
//   * the server is still alive after the reading (a dead pid's Pss is 0 and looks like a win);
//   * the reading is taken twice, 5 s apart, and the two differ by under 1 MiB (a number still climbing is not idle).
//
// The O2 verdict (v2 under 2× v1) is a line in the report, not a gate: a run that measures honestly and misses is still
// a measurement (v1's heap.mjs does the same, `pssBudget` beside `finish`). `--next-only` adds a third server — the same
// Next build behind a bare `http.createServer`, no bridge — so the v2 number splits into "the framework" and "what
// herdgate adds". Next alone runs in its OWN window, after v1 and v2 have exited: PSS splits a shared page among its
// sharers, so a second process mapping Next's files would take a share of v2's pages and lower the number under test.
//
//   node test/perf/pss.mjs [--idle 60] [--next-only] [--out <dir>]
//   node test/perf/pss.mjs --idle 10     # smoke
//
// Both servers run from the checkout (`server/main.ts` under node's type stripping), v1 from `herdview/`, v2 from
// `herdview_v2/`; v2 needs `npm run build` first (it serves `.next`). Nothing here touches the operator, 7847, or any
// systemd unit: two private ports on 127.0.0.1, two child processes this lane starts and stops.

import { spawn } from "node:child_process";
import { readFileSync, readlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { finish } from "./gates.mjs";

// test/perf/ → herdview_v2/ → the repo root, where `herdview/` (v1) and `herdview_v2/` sit side by side.
const ROOT = resolve(import.meta.dirname, "../../..");
const round1 = (x) => Math.round(x * 10) / 10;

/** `Pss:` of one pid in MiB and its cmdline, read from the SAME pid in one call. */
export function pssOf(pid) {
  let pssMiB = null;
  try {
    const text = readFileSync(`/proc/${pid}/smaps_rollup`, "utf8");
    const kb = Number(/^Pss:\s+(\d+) kB/m.exec(text)?.[1] ?? NaN);
    if (Number.isFinite(kb)) pssMiB = round1(kb / 1024);
  } catch { /* not on Linux, or the pid is gone */ }
  let cmdline = null;
  try { cmdline = readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean).join(" "); } catch { /* gone */ }
  // The cwd of the same pid: v1 and v2 share one cmdline (`node server/main.ts`), so only the directory tells them apart.
  let cwd = null;
  try { cwd = readlinkSync(`/proc/${pid}/cwd`); } catch { /* gone */ }
  let alive = true;
  try { process.kill(pid, 0); } catch { alive = false; }
  return { pid, pssMiB, cmdline, cwd, alive };
}

/** Start one bridge with no backend on a loopback port; resolve once `GET /` answers 200. */
async function startServer({ cwd, port, env }) {
  const child = spawn(process.execPath, ["server/main.ts"], {
    cwd, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...env, HERDVIEW_BACKENDS: "", HERDR_SOCKET_PATH: "", HERDR_SESSION: "" },
  });
  return await waitUp(child, cwd, port);
}

/** The same Next, alone: `next({ dir, turbopack: true })` behind a bare `http.createServer`, no bridge, no adapter, no
 *  CSP, no shell files. The difference between this and v2 is what herdgate adds on top of the framework. */
const NEXT_ONLY = `
const next = require("next");
const http = require("node:http");
(async () => {
  const app = next({ dev: false, dir: process.cwd(), hostname: "127.0.0.1", port: Number(process.env.PORT), turbopack: true });
  const handle = app.getRequestHandler();
  await app.prepare();
  http.createServer(handle).listen(Number(process.env.PORT), "127.0.0.1");
})();`;
async function startNextOnly({ cwd, port }) {
  const child = spawn(process.execPath, ["-e", NEXT_ONLY], {
    cwd, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port) },
  });
  return await waitUp(child, cwd, port);
}

async function waitUp(child, cwd, port) {
  let log = "";
  child.stdout.on("data", (d) => { log = (log + String(d)).slice(-4000); });
  child.stderr.on("data", (d) => { log = (log + String(d)).slice(-4000); });
  const exited = new Promise((r) => child.once("exit", (code, signal) => r({ code, signal })));
  const deadline = Date.now() + 90_000;
  let status = null;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`${cwd}/server/main.ts exited early (${child.exitCode ?? child.signalCode}): ${log.slice(-600)}`);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(3000) });
      status = res.status;
      await res.arrayBuffer();
      if (status === 200) break;
    } catch { /* not listening yet */ }
    await delay(500);
  }
  if (status !== 200) { child.kill("SIGKILL"); throw new Error(`${cwd}/server/main.ts never answered 200 on ${port} (${status}): ${log.slice(-600)}`); }
  return { child, pid: child.pid, port, exited, status, log: () => log };
}

/** Two readings `gapMs` apart; both alive, both readable, and the two within `toleranceMiB`. */
async function idleReading(server, { idleMs, gapMs = 5000, toleranceMiB = 1 }) {
  await delay(idleMs);
  const first = pssOf(server.pid);
  await delay(gapMs);
  const second = pssOf(server.pid);
  return {
    first, second,
    stable: first.pssMiB != null && second.pssMiB != null && Math.abs(second.pssMiB - first.pssMiB) <= toleranceMiB,
    served: server.status,
  };
}

/** TERM every server, wait for each to exit (5 s), KILL what is left. A server still holding its pages while the next
 *  window is measured would share them with it, and PSS would bill the next window less. */
async function stopAll(servers) {
  for (const server of servers) {
    try { server.child.kill("SIGTERM"); } catch { /* gone */ }
  }
  for (const server of servers) {
    const result = await Promise.race([server.exited, delay(5000, { code: "timeout" })]);
    if (result.code === "timeout") { try { server.child.kill("SIGKILL"); } catch { /* gone */ } }
  }
}

export async function runPss({ idleMs = 60_000, nextOnly = false, log = console.log } = {}) {
  const out = { started: new Date().toISOString(), idleMs, node: process.version, servers: {}, windows: [] };
  const open = [];
  const measure = async (label, servers) => {
    log(`  ${label}: ${servers.map((s) => `pid ${s.pid} on ${s.port}`).join(", ")}; idling ${Math.round(idleMs / 1000)} s`);
    const from = new Date().toISOString();
    const readings = await Promise.all(servers.map((server) => idleReading(server, { idleMs })));
    out.windows.push({ label, from, to: new Date().toISOString(), pids: servers.map((s) => s.pid) });
    return readings;
  };
  try {
    // Window 1: v1 and v2 together, the way every earlier run measured them (they share the node binary's pages with
    // each other the same way each time). v1 first, so v2's first request cannot land in v1's idle window.
    const v1 = await startServer({ cwd: join(ROOT, "herdview"), port: 7474, env: { HERDVIEW_PORT: "7474", HERDVIEW_V2_PORT: "" } });
    open.push(v1);
    const v2 = await startServer({ cwd: join(ROOT, "herdview_v2"), port: 7475, env: { HERDVIEW_V2_PORT: "7475", HERDVIEW_PORT: "" } });
    open.push(v2);
    let readings = await measure("v1 + v2", [v1, v2]);
    out.servers.v1 = { port: 7474, ...readings[0] };
    out.servers.v2 = { port: 7475, ...readings[1] };
    out.ratio = readings[0].first.pssMiB && readings[1].first.pssMiB ? round1(readings[1].second.pssMiB / readings[0].second.pssMiB) : null;
    // Window 2, only once v1 and v2 are gone: PSS splits a shared page among its sharers, so a second process mapping
    // Next's files would take a share of v2's pages and lower the very number under test. Measured: v2 read 98.9 MiB
    // with Next-alone present in the same window, 109.5 and 111.1 MiB without it (2026-12-11 17:59 / 18:03 / 18:10).
    await stopAll(open.splice(0));
    if (nextOnly) {
      const alone = await startNextOnly({ cwd: join(ROOT, "herdview_v2"), port: 7476 });
      open.push(alone);
      readings = await measure("Next alone", [alone]);
      out.servers.nextOnly = { port: 7476, ...readings[0] };
      const v2pss = out.servers.v2.second.pssMiB, alonePss = readings[0].second.pssMiB;
      if (v2pss > 0 && alonePss > 0) out.aboveNext = { mib: round1(v2pss - alonePss), ofV2: `${Math.round((v2pss - alonePss) / v2pss * 100)} %` };
    }
  } finally {
    await stopAll(open);
    out.stopped = new Date().toISOString();
  }
  return out;
}

/** Integrity gates only: a failed one means the numbers are not evidence. */
export function pssChecks(out) {
  const expected = [
    ["v1", out.servers.v1, join(ROOT, "herdview"), "server/main.ts"],
    ["v2", out.servers.v2, join(ROOT, "herdview_v2"), "server/main.ts"],
    ...(out.servers.nextOnly ? [["nextOnly", out.servers.nextOnly, join(ROOT, "herdview_v2"), "getRequestHandler"]] : []),
  ];
  const checks = [];
  for (const [name, server, dir, marker] of expected) {
    checks.push({ name: `${name}: served 200 before the idle window`, check: () => ({ ok: server?.served === 200, why: `status=${server?.served}` }) });
    // Identity is cmdline AND cwd read from the same pid, and the same pid twice.
    checks.push({ name: `${name}: pid identified by its own cmdline and cwd`, check: () => ({
      ok: (server?.first?.cmdline ?? "").includes(marker) && server?.first?.cwd === dir && server?.first?.cmdline === server?.second?.cmdline && server?.first?.pid === server?.second?.pid,
      why: `cmdline=${JSON.stringify((server?.first?.cmdline ?? "").slice(0, 40))} cwd=${server?.first?.cwd} (expected ${dir})`,
    }) });
    checks.push({ name: `${name}: Pss readable and pid alive after the reading`, check: () => ({
      ok: (server?.second?.pssMiB ?? 0) > 0 && server?.second?.alive === true,
      why: `pss=${server?.second?.pssMiB} alive=${server?.second?.alive}`,
    }) });
    checks.push({ name: `${name}: idle (two readings within 1 MiB)`, check: () => ({
      ok: server?.stable === true,
      why: `${server?.first?.pssMiB} → ${server?.second?.pssMiB} MiB`,
    }) });
  }
  return checks;
}

/** The O2 verdict for the server: PASS under 2× v1, else MISS with the excess. A string, never a gate. */
export function pssBudget(out) {
  const v1 = out.servers.v1?.second?.pssMiB, v2 = out.servers.v2?.second?.pssMiB;
  if (!(v1 > 0) || !(v2 > 0)) return "no verdict (a reading was unreadable)";
  const ratio = v2 / v1;
  // Two decimals: 2.02× printed as "2×" reads as exactly on the line, and it is over it.
  const r = Math.round(ratio * 100) / 100;
  return ratio < 2 ? `PASS — v2 ${v2} / v1 ${v1} = ${r}× (under 2×)` : `MISS — v2 ${v2} / v1 ${v1} = ${r}× (over the 2× stop line by ${round1(v2 - 2 * v1)} MiB)`;
}

function parseArgs(argv) {
  const out = { idleMs: 60_000, nextOnly: false, out: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--idle") out.idleMs = Math.max(1, Number(argv[++i]) || 60) * 1000;
    else if (arg === "--next-only") out.nextOnly = true;
    else if (arg === "--out") out.out = resolve(argv[++i]);
    else throw new Error(`unknown argument ${arg}`);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  const out = await runPss({ idleMs: args.idleMs, nextOnly: args.nextOnly });
  const dir = args.out ?? join("/tmp", `hv2-pss.${process.pid}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "pss.json"), JSON.stringify(out, null, 1) + "\n");
  const row = (label, server) => `| ${label} | ${server?.first?.pid ?? "—"} | ${server?.first?.pssMiB ?? "—"} | ${server?.second?.pssMiB ?? "—"} | ${server?.first?.cwd ?? "—"} |`;
  const n = out.servers.nextOnly;
  const text = [
    `# Server PSS, v1 against v2 — ${out.started} (node ${out.node}, ${Math.round(out.idleMs / 1000)} s idle, no backend)`,
    "",
    "| Server | pid | Pss at idle (MiB) | Pss 5 s later | cwd of the pid |",
    "|---|---|---|---|---|",
    row("v1 herdview", out.servers.v1),
    row("v2 herdview_v2 (Next inside)", out.servers.v2),
    ...(n ? [row("Next alone, same build, no bridge (own window, v1 and v2 stopped)", n)] : []),
    "",
    `- O2 server budget: ${pssBudget(out)}`,
    ...(n && out.aboveNext && out.servers.v1.second.pssMiB > 0 ? [`- herdgate's part on top of Next: ${out.aboveNext.mib} MiB (${out.aboveNext.ofV2} of v2); Next alone is ${round1(n.second.pssMiB / out.servers.v1.second.pssMiB)}× v1`] : []),
    `- v1 baseline in tickets/01-budget.md was 80.0 MB, a Windows working set: not this number, kept for what it is.`,
    `- raw: ${join(dir, "pss.json")}`,
  ].join("\n");
  writeFileSync(join(dir, "pss.md"), text + "\n");
  console.log(text);
  process.exitCode = finish("pss", () => {}, pssChecks(out));
}
