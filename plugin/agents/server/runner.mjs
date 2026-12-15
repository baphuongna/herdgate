#!/usr/bin/env node
// The system runner (herdgate-teams 02 §5, §11): heavy work done under the "system" identity, in a
// detached process whose environment is scrubbed of every member's and Herdr's variables. Scanners
// only detect and raise an `events` row; the runner takes rows by lease, runs the job for their
// kind, and records the outcome. A runner that dies mid-job leaves a lease that lapses, and the
// next runner takes the row again. One runner per registry at a time (lock `runner`).
//
// Step 1 ships the mechanism and one trivial job, `probe`, which reports what the runner process
// can see of its environment. The gate and merge jobs come in step 2.
import { spawn as spawnProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { finishEvent, leaseEvent, releaseEvent, releaseLock, takeLock } from "./tables.mjs";

/** Variables a job must never inherit: a member's token or identity, Herdr's socket and pane, Pi's session. */
const SCRUBBED = /^(HERDGATE_|HERDR_|HG_AGENTS_|PI_SESSION|PI_CODING_AGENT$)/;
export function scrubbedEnv(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key, value]) => value !== undefined && !SCRUBBED.test(key)));
}

export const RUNNER_LOCK = "runner";
export const MAX_ATTEMPTS = 3;

/** The jobs, by event kind. Each takes the event and returns its JSON result. */
export const JOBS = {
  probe: event => ({ pid: process.pid, subject: event.subject,
    inherited: Object.keys(process.env).filter(key => SCRUBBED.test(key)).sort() }),
};

/**
 * Take and run open events until none is left (or `limit` ran). A job that throws gives its lease
 * back for a later attempt; after `MAX_ATTEMPTS` it is recorded as handled with its error.
 */
export async function drain(db, { holder = `runner:${process.pid}:${randomUUID()}`, jobs = JOBS, leaseMs = 10 * 60_000, limit = Infinity, now = () => Date.now() } = {}) {
  const kinds = Object.keys(jobs);
  const done = [];
  while (done.length < limit) {
    const event = leaseEvent(db, { holder, kinds, leaseMs, now: now() });
    if (!event) break;
    try {
      const result = await jobs[event.kind](event);
      finishEvent(db, event.id, holder, { result, now: now() });
      done.push({ id: event.id, kind: event.kind, ok: true });
    } catch (error) {
      const message = String(error?.message ?? error).slice(0, 500);
      if (event.attempts >= MAX_ATTEMPTS) finishEvent(db, event.id, holder, { error: message, now: now() });
      else releaseEvent(db, event.id, holder, { error: message, now: now() });
      done.push({ id: event.id, kind: event.kind, ok: false, error: message });
    }
  }
  return done;
}

/** One runner pass over a registry: the lock keeps a second runner out, the lease keeps each job single. */
export async function runOnce(db, options = {}) {
  const holder = options.holder ?? `runner:${process.pid}:${randomUUID()}`;
  if (!takeLock(db, RUNNER_LOCK, holder, { ttlMs: options.lockMs ?? 15 * 60_000 })) return { ran: false, done: [] };
  try { return { ran: true, done: await drain(db, { ...options, holder }) }; }
  finally { releaseLock(db, RUNNER_LOCK, holder); }
}

const SELF = fileURLToPath(import.meta.url);

/** Start a detached runner for the registry `file`, with a scrubbed environment and no terminal. */
export function spawnRunner(file, { spawn = spawnProcess, env = process.env, execPath = process.execPath } = {}) {
  const child = spawn(execPath, [SELF, file], { detached: true, stdio: "ignore", env: scrubbedEnv(env), windowsHide: true });
  child.unref?.();
  return child;
}

if (process.argv[1] === SELF) {
  const file = process.argv[2];
  const { Store } = await import("./state.mjs");
  const store = new Store(file);
  try { await runOnce(store.db); }
  catch (error) { console.error(`herdgate runner: ${String(error?.message ?? error).slice(0, 200)}`); process.exitCode = 1; }
  finally { store.close(); }
}
