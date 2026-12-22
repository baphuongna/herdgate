import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** What a `serve` hook starts under one state directory — the supervisor and the publisher(s) it keeps — found
 *  by the environment they were given, never by the pid files. The files name a publisher only once the
 *  supervisor has written them (`plugin/server/index.mjs` supervisorLoop: `spawn`, then `writeFileSync(pidPath)`),
 *  so a respawn in flight is in no file; a publisher does not read the stop marker itself. A teardown that
 *  kills by the files leaves that publisher alive, re-parented to the user's systemd
 *  (docs/specs/2026-12-15-herdgate-teams/tickets/11-tests-leak-serve.md). Linux `/proc` only, like the suites
 *  that run `serve`. */
export type LineageProcess = { pid: number; pgrp: number; role: "supervisor" | "publisher" | "serve" };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const RANK = { supervisor: 0, serve: 1, publisher: 2 } as const;

function environOf(pid: number): Record<string, string> | null {
  try {
    const env: Record<string, string> = {};
    for (const item of readFileSync(`/proc/${pid}/environ`, "utf8").split("\0")) {
      const at = item.indexOf("=");
      if (at > 0) env[item.slice(0, at)] = item.slice(at + 1);
    }
    return env;
  } catch {
    return null; // gone between readdir and read, another user's, or a zombie (an empty environ)
  }
}

/** The process group from `/proc/<pid>/stat`; 0 when it cannot be read (the process is leaving). */
function groupOf(pid: number): number {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    const afterComm = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    return Number(afterComm[2]); // state ppid pgrp …
  } catch {
    return 0;
  }
}

/** Every process outside this one that carries `HERDR_PLUGIN_STATE_DIR=<stateDir>`: the hook, its supervisor,
 *  and each publisher — the one the files name and the one they do not yet. */
export function serveLineage(stateDir: string): LineageProcess[] {
  const found: LineageProcess[] = [];
  for (const name of readdirSync("/proc")) {
    if (!/^[1-9]\d*$/.test(name) || Number(name) === process.pid) continue;
    const env = environOf(Number(name));
    if (!env || env.HERDR_PLUGIN_STATE_DIR !== stateDir) continue;
    const role = env.HERDGATE_PUBLISHER_SUPERVISOR === "1" ? "supervisor" : env.HERDGATE_PUBLISHER_CHILD === "1" ? "publisher" : "serve";
    found.push({ pid: Number(name), pgrp: groupOf(Number(name)), role });
  }
  return found.sort((a, b) => RANK[a.role] - RANK[b.role] || a.pid - b.pid);
}

function signal(p: LineageProcess, signal: NodeJS.Signals): void {
  try {
    // Each of the two is spawned detached, a group of its own; a group signal also reaches a child it keeps.
    if (p.pgrp === p.pid) process.kill(-p.pid, signal);
    else process.kill(p.pid, signal);
  } catch {
    /* left between the scan and the signal */
  }
}

/** Ends the lineage under `stateDir` whatever the pid files say, and returns what survived (nothing, when it
 *  ended). The stop file first: a supervisor alive at its next poll stops the publisher itself and exits. Then
 *  signals to what is left, supervisors before publishers so nothing respawns on the way out, found again by
 *  environment at every step — a publisher the supervisor spawned in its last instant is in no file. Waits for
 *  the exits; the marker goes last. */
export async function stopServeLineage(stateDir: string, { politeMs = 5_000, firmMs = 5_000 } = {}): Promise<LineageProcess[]> {
  mkdirSync(stateDir, { recursive: true });
  const marker = join(stateDir, "publisher.stop");
  writeFileSync(marker, "");
  const gone = async (ms: number) => {
    const end = Date.now() + ms;
    while (serveLineage(stateDir).length && Date.now() < end) await sleep(50);
    return serveLineage(stateDir);
  };
  await gone(politeMs);
  for (const signalName of ["SIGTERM", "SIGKILL"] as const) {
    const left = serveLineage(stateDir);
    if (!left.length) break;
    for (const p of left) signal(p, signalName);
    await gone(firmMs);
  }
  // One more look after a quiet moment: a publisher killed with its group may take an instant to leave /proc.
  await sleep(300);
  for (const p of serveLineage(stateDir)) signal(p, "SIGKILL");
  const survivors = await gone(firmMs);
  rmSync(marker, { force: true });
  return survivors;
}

export function leakError(stateDir: string, survivors: LineageProcess[]): Error {
  return new Error(`the serve lineage under ${stateDir} leaked: ${survivors.map((p) => `${p.role} pid ${p.pid}`).join(", ")} still alive after stopServeLineage`);
}

/** For a test's `finally`: ends the lineage, and fails the test when anything survived. node:test shows one error
 *  per test, and a throw from `finally` replaces the body's — so the body's error travels inside this one.
 *  The state directory is kept on a leak: its publisher.log is the evidence. */
export async function assertServeLineageEnded(stateDir: string, bodyFailure?: unknown): Promise<void> {
  const survivors = await stopServeLineage(stateDir);
  if (!survivors.length) return;
  const leak = leakError(stateDir, survivors);
  if (bodyFailure === undefined) throw leak;
  const body = bodyFailure instanceof Error ? bodyFailure : new Error(String(bodyFailure));
  throw new Error(`${body.message}\n—and then— ${leak.message}\n${body.stack ?? ""}`.trim(), { cause: body });
}
