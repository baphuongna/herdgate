#!/usr/bin/env node
// The watcher (herdgate-teams step 5, 05-risks §5 S5): a periodic sweep of the registry that runs even
// when no member is active, so that time alone still moves things: approvals expire (and a Supervisor
// whose request expired is woken), a question past its deadline is escalated, a merge waiting for the
// owner ages into an alert, a lock whose holder died is removed, and a team over its token budget is
// paused. It only writes the registry; when something is due for a live member it asks Herdr for one
// `inbox-scan` (the controller then delivers, with its pane and its proofs).
//
// Herdr has no service or timer type for plugins: no plugin process lives between hooks. So the trigger
// is the plugin's own hooks — `[[startup]]` and the pane `[[events]]` (index.mjs) — which call
// `ensureWatcher`: a detached process is spawned only if no watcher holds the `watcher` lock. That
// process reschedules itself (sleeps `guard.watch_minutes`, renews its lock, sweeps again) and exits
// when teams are turned off or the registry is gone; the next hook starts it again. Its environment is
// scrubbed like the runner's, but for HERDR_SOCKET_PATH and HERDR_BIN_PATH, which the scan needs.
import { spawn as spawnProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkBudgets } from "./budget.mjs";
import { nextDelivery, sweepTimers } from "./bus.mjs";
import { scrubbedEnv } from "./runner.mjs";
import { approvalsDecided } from "./supervisor.mjs";
import { expireApprovals, lockHolder, membersOf, releaseLock, takeLock } from "./tables.mjs";
import { loadTeams } from "./teams-config.mjs";
import { sweepPendingMain } from "./team-watch.mjs";

export const WATCHER_LOCK = "watcher";
const MINUTE = 60_000;
const SELF = fileURLToPath(import.meta.url);

/**
 * One sweep: what time alone changes. Returns what moved and `due`, the live members with a delivery
 * waiting (a Supervisor's only once its coalesced wake is due).
 */
export async function watchOnce(db, { config, now = Date.now(), gc = null } = {}) {
  const done = {};
  expireApprovals(db, now);
  done.approvals = approvalsDecided(db, { now });
  done.timers = sweepTimers(db, { now, config });
  try { done.pendingMain = await sweepPendingMain(db, { config, now }); } catch { done.pendingMain = null; }
  done.locks = db.prepare("DELETE FROM locks WHERE expires <= ? AND name <> ?").run(now, WATCHER_LOCK).changes;
  done.budgets = checkBudgets(db, { now });
  done.due = membersOf(db).filter(m => m.state === "active" && nextDelivery(db, m.member, { now, config })).map(m => m.member);
  // What nothing else collects (old snapshots, retired branches, files of the gone, the worktree cache): the
  // watcher does it itself unless `gc.auto` is off, so no state dir grows for want of a hand-run `gc`.
  if (gc && config.gc?.auto !== false) { try { done.gc = (await gc(db, { now })).items.filter(i => i.action === "deleted").length; } catch { done.gc = null; } }
  return done;
}

/** The environment a watcher keeps: the runner's scrubbed one, plus Herdr's socket and binary for the scan. */
export function watcherEnv(env = process.env) {
  return { ...scrubbedEnv(env), ...Object.fromEntries(["HERDR_SOCKET_PATH", "HERDR_BIN_PATH"].filter(key => env[key]).map(key => [key, env[key]])) };
}

/** Start a detached watcher for the registry `file` unless one holds the lock. Returns the child, or null. */
export function ensureWatcher(db, file, { spawn = spawnProcess, env = process.env, execPath = process.execPath, now = Date.now() } = {}) {
  if (lockHolder(db, WATCHER_LOCK, now)) return null;
  const child = spawn(execPath, [SELF, file], { detached: true, stdio: "ignore", env: watcherEnv(env), windowsHide: true });
  child.unref?.();
  return child;
}

const SELF_DIR = dirname(SELF);
/** Where Herdr runs the plugin from today (`plugin_root`), or null when Herdr cannot say (then nothing is assumed). */
async function registeredRoot() {
  try { const { client, installedAgents } = await import("./herdr.mjs"); return (await installedAgents(client(process.env))).plugin_root ?? null; }
  catch { return null; }
}
const real = path => { try { return realpathSync(path); } catch { return path; } };
const samePlace = (a, b) => resolve(real(a)) === resolve(real(b));

/**
 * The watcher's loop: hold the lock (renewed each round, lapsing if this process dies), sweep, kick a
 * scan when a delivery is due, sleep. Stops when teams are off, the registry is gone, another watcher
 * holds the lock, the bundle it runs from is no longer the one Herdr runs (`install` replaced it: found
 * live on 2026-12-21, the old watcher kept the lock and the new one never started), or `rounds` ran (tests).
 */
export async function watch(file, { state = dirname(file), holder = `watcher:${process.pid}:${randomUUID()}`, kick = null, sleep = ms => new Promise(r => setTimeout(r, ms)), rounds = Infinity, open = null, registered = null, gc = null } = {}) {
  const { Store } = await import("./state.mjs");
  let ran = 0, lastGc = -Infinity; // gc now, then at most once an hour: it walks files and refs
  const gcThisRound = () => gc && Date.now() - lastGc >= 60 * MINUTE;
  while (ran < rounds) {
    if (!existsSync(file)) return { ran, stopped: "registry gone" };
    const store = open ? open(file) : new Store(file);
    let config, wait;
    try {
      config = loadTeams(store.db, state).config;
      wait = Math.max(1, config.guard?.watch_minutes ?? 5) * MINUTE;
      if (!config.enabled) { releaseLock(store.db, WATCHER_LOCK, holder); return { ran, stopped: "teams off" }; }
      if (registered) {
        const root = await registered();
        if (root && !samePlace(join(root, "server"), SELF_DIR)) { releaseLock(store.db, WATCHER_LOCK, holder); return { ran, stopped: "bundle replaced", root }; }
      }
      if (!takeLock(store.db, WATCHER_LOCK, holder, { ttlMs: wait * 2 + MINUTE })) return { ran, stopped: "another watcher" };
      const done = await watchOnce(store.db, { config, gc: gcThisRound() ? (db, options) => gc(db, state, options) : null });
      if (gcThisRound()) lastGc = Date.now();
      if (done.due.length && kick) { try { await kick(); } catch { /* Herdr not reachable now; the next round asks again */ } }
    } finally { store.close(); }
    ran++;
    if (ran < rounds) await sleep(wait);
  }
  return { ran, stopped: "rounds" };
}

if (process.argv[1] === SELF) {
  const file = process.argv[2];
  const kick = async () => {
    const { client, ID } = await import("./herdr.mjs");
    await client(process.env).json(["plugin", "action", "invoke", `${ID}.inbox-scan`]);
  };
  // The watcher collects what nothing else does; a failure there must not end the round's other work.
  const gc = (db, state, options) => import("./team-flow.mjs").then(m => m.teamGc(db, state, { ...options, dryRun: false }));
  try { await watch(file, { kick, registered: registeredRoot, gc }); }
  catch (error) { console.error(`herdgate watcher: ${String(error?.message ?? error).slice(0, 200)}`); process.exitCode = 1; }
}
