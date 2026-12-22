#!/usr/bin/env node
// The system runner (herdgate-teams 02 §5, §11): heavy work done under the "system" identity, in a
// detached process whose environment is scrubbed of every member's and Herdr's variables. Scanners
// only detect and raise an `events` row; the runner takes rows by lease, runs the job for their
// kind, and records the outcome. A runner that dies mid-job leaves a lease that lapses, and the
// next runner takes the row again. One runner per registry at a time (lock `runner`).
//
// Jobs: `probe` (what the runner process can see of its environment), `gate` (a Peer's CANDIDATE
// checked, herdgate-teams 03 §4.3) and `merge` (a code merge: an accepted task, `integrate`, or
// `merge-main`, 02 §7.4). A job gets the event and `{ db, state }`. A job can queue a message (a
// gate's inform to the Lead, its steer back to the Peer); the controller delivers only on a pass,
// which a pane event or the watcher wakes, and a recipient whose turn is over makes no event. So a
// runner that ran jobs ends by asking Herdr for one `inbox-scan`, as the watcher does (watcher.mjs).
import { spawn as spawnProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeEventRow, finishEvent, getEvent, leaseEvent, raiseEvent, releaseEvent, releaseLock, takeLock } from "./tables.mjs";
import { integrateWork, mergeMain, mergeTask, runGate } from "./team-flow.mjs";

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
  gate: (event, ctx) => runGate(ctx.db, ctx.state, event.payload),
  merge: (event, ctx) => {
    const { op, ...args } = event.payload ?? {};
    const holder = ctx.holder ?? `runner:${process.pid}`;
    if (op === "task") return mergeTask(ctx.db, { ...args, holder }, { state: ctx.state });
    if (op === "integrate") return integrateWork(ctx.db, { ...args, holder });
    if (op === "main") return mergeMain(ctx.db, ctx.state, { ...args, holder });
    throw new Error(`unknown merge ${op}`);
  },
};

/**
 * Take and run open events until none is left (or `limit` ran). A job that throws gives its lease
 * back for a later attempt; after `MAX_ATTEMPTS` it is recorded as handled with its error.
 */
export async function drain(db, { holder = `runner:${process.pid}:${randomUUID()}`, jobs = JOBS, leaseMs = 10 * 60_000, limit = Infinity, now = () => Date.now(), state = null } = {}) {
  const kinds = Object.keys(jobs);
  const done = [];
  while (done.length < limit) {
    const event = leaseEvent(db, { holder, kinds, leaseMs, now: now() });
    if (!event) break;
    try {
      const result = await jobs[event.kind](event, { db, state, holder });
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

/**
 * Raise one job (idempotent on kind, subject, epoch) and run it here and now, for a caller that waits on
 * its outcome (a verdict's merge). Its lease keeps any runner off it meanwhile; a job already handled
 * returns its recorded result, one leased elsewhere is `busy`. A refusal it recorded is not that result:
 * what it asked (a gate) may have changed under the same key, so asking again runs the job.
 */
export async function runNow(db, { kind, subject, epoch = "", payload = null }, { jobs = JOBS, state = null, holder = `inline:${process.pid}:${randomUUID()}`, leaseMs = 10 * 60_000, now = () => Date.now() } = {}) {
  raiseEvent(db, { kind, subject, epoch, payload, now: now() });
  const row = db.prepare("SELECT id FROM events WHERE kind = ? AND subject = ? AND epoch = ?").get(kind, subject, String(epoch));
  const done = getEvent(db, row.id);
  const again = refused(done);
  if (done.handledAt && !again) return done.error ? { ok: false, reason: "error", detail: done.error } : done.result;
  // A refused row is opened again under this lease; its refusal was no failed attempt.
  const leased = db.prepare(`UPDATE events SET lease_holder = ?, lease_until = ?, attempts = ?${again ? ", handled_at = NULL, result = NULL, error = NULL" : ""}
    WHERE id = ? AND (handled_at IS NULL OR ?) AND (lease_until IS NULL OR lease_until <= ?) RETURNING *`)
    .get(holder, now() + leaseMs, again ? 1 : done.attempts + 1, row.id, again ? 1 : 0, now());
  if (!leased) return { ok: false, reason: "busy", detail: "this job is running elsewhere; try again shortly" };
  const event = decodeEventRow(leased);
  try {
    const result = await jobs[kind](event, { db, state, holder });
    // A lock held elsewhere is not an outcome: give the job back, so asking again runs it.
    if (result?.reason === "busy") releaseEvent(db, event.id, holder, { error: "busy", now: now() });
    else finishEvent(db, event.id, holder, { result, now: now() });
    return result;
  } catch (error) {
    const message = String(error?.message ?? error).slice(0, 500);
    finishEvent(db, event.id, holder, { error: message, now: now() });
    return { ok: false, reason: "error", detail: message };
  }
}

/**
 * A job's answer that is not its outcome: a precondition that does not hold *now* — a gate not passed
 * yet, an ordering not met yet, a Lead outside any repository. It can hold later under the same
 * (kind, subject, epoch): a Lead accepts while the gate runs on its branch, the gate passes at the same
 * head, and before this the recorded refusal answered every accept (found on real panes).
 */
const REFUSED = new Set(["gate", "after", "no_git", "moved"]);
const refused = event => Boolean(event.handledAt) && event.result?.ok === false && REFUSED.has(event.result.reason);

const SELF = fileURLToPath(import.meta.url);

/**
 * Start a detached runner for the registry `file`, with a scrubbed environment and no terminal. When
 * the caller's environment names Herdr's socket, the runner asks for one `inbox-scan` after its jobs.
 * The socket and the binary travel as arguments, never as variables: a job, and whatever it runs,
 * sees no `HERDR_*` (the test below reads what a probe inherited).
 */
export function spawnRunner(file, { spawn = spawnProcess, env = process.env, execPath = process.execPath } = {}) {
  const scan = env.HERDR_SOCKET_PATH ? ["--scan", env.HERDR_SOCKET_PATH, env.HERDR_BIN_PATH ?? "-"] : [];
  const child = spawn(execPath, [SELF, file, ...scan], { detached: true, stdio: "ignore", env: scrubbedEnv(env), windowsHide: true });
  child.unref?.();
  return child;
}

/** One `inbox-scan`: Herdr runs the plugin's action, and the controller delivers what is due now. */
export async function askScan(socket, bin, { env = process.env } = {}) {
  const { client, ID } = await import("./herdr.mjs");
  await client({ ...env, HERDR_SOCKET_PATH: socket, ...(bin && bin !== "-" ? { HERDR_BIN_PATH: bin } : {}) })
    .json(["plugin", "action", "invoke", `${ID}.inbox-scan`]);
}

if (process.argv[1] === SELF) {
  const [file, scan, socket, bin] = process.argv.slice(2);
  const { Store } = await import("./state.mjs");
  const store = new Store(file);
  try {
    const { ran, done } = await runOnce(store.db, { state: dirname(file) });
    // Herdr not reachable now is not the runner's to retry: the next pane event, or the watcher's round, asks again.
    if (ran && done.length && scan === "--scan") await askScan(socket, bin).catch(() => {});
  }
  catch (error) { console.error(`herdgate runner: ${String(error?.message ?? error).slice(0, 200)}`); process.exitCode = 1; }
  finally { store.close(); }
}
