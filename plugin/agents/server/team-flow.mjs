// The work of a team in git (herdgate-teams 03 §4.3–§4.4, 02 §7.4–§7.5, §8): the task gate, the code
// merges into a Lead's integration branch (`accept`, `integrate`) and into `main` (`merge-main`), the
// `--after` order, the escalation of urgent results, and the collection of team branches and snapshot
// refs. Every function here works on the registry and git only — no Herdr, no pane — so the system
// runner (02 §5) runs the gate and the merges, and the tests drive them on real temporary repositories.
// What a decision needs from a pane (retiring a Peer, starting a released task) is the controller's.
import { alert, send } from "./bus.mjs";
import { charterOfTeam, chartersIn, charterToEnd, closeCharterIfAbandoned, endedByOwner, getMember, getTask, getTurn, membersOf, putMessage, raiseEvent, recordArtifact, setCharterState, tasksOf, updateTask } from "./tables.mjs";
import { levelAbove, pathMatches } from "./team.mjs";
import { alertOwner, checkoutPolicy, loadTeams, newMessageId, OWNER, SYSTEM } from "./teams-config.mjs";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { branchesOf, casRef, changedFiles, checkoutsOf, cleanTree, codeMerge, commitOf, commitTree, deleteRef, fileIn, git, isAncestor, repoOf, testOnCommit, trialMerge } from "./team-git.mjs";
import { listSnapshots } from "./snapshot.mjs";
import { trimCache } from "./worktree.mjs";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const SYSTEM_ACTOR = Object.freeze({ kind: "system", id: SYSTEM });
const LIVE_TASK = ["waiting", "running", "passed"];
const nameOf = member => member?.name ?? member?.member?.slice(0, 8) ?? "?";

/** The Lead row, its team's branches and repository of a task (or a Lead). */
function teamOf(db, leadId) {
  const lead = getMember(db, leadId);
  if (!lead || lead.role !== "lead") throw new Error("Not a team Lead");
  return { lead, branches: branchesOf(lead.team), repo: lead.repo };
}

/** Whether every task in `after` of a Lead is merged into its integration branch (accepted). */
export function afterMet(db, leadId, after = []) {
  return after.every(task => getTask(db, leadId, task)?.state === "accepted");
}

/** The tasks of a Lead that wait only on tasks now accepted: ready to start. */
export function releasable(db, leadId) {
  // A Lead that is gone holds its waiting tasks until it is relaunched (02 §6).
  if (getMember(db, leadId)?.state !== "active") return [];
  return tasksOf(db, leadId).filter(task => task.state === "waiting" && afterMet(db, leadId, task.after));
}

// ---- the task gate (03 §4.3): run by the system runner, raised by a CANDIDATE result ----

/**
 * Check a Peer's CANDIDATE: proof, commits, scope (and never `.herdgate/**`), contracts, then a trial
 * merge into the integration branch and the charter's test on that merged tree, in a temporary
 * worktree with a scrubbed environment. A failure steers its reasons to the Peer, at most
 * `guard.gate_fails_max` times in a row, then the Lead is alerted; a pass tells the Lead.
 */
export async function runGate(db, state, { lead: leadId, task: name, turn: turnId }, { now = () => Date.now(), timeout } = {}) {
  const config = loadTeams(db, state).config;
  const task = getTask(db, leadId, name);
  if (!task || !["running", "passed"].includes(task.state)) return { skipped: task ? task.state : "no task" };
  const { lead, branches } = teamOf(db, leadId);
  const peer = getMember(db, task.member);
  const repo = peer?.repo ?? lead.repo;
  const reasons = [];
  const checks = {};
  // 1. Proof: the turn is the Peer's, settled, labelled CANDIDATE, its outcome read from the transcript.
  const turn = turnId ? getTurn(db, turnId) : null;
  if (!turn || turn.member !== task.member) reasons.push("proof: no turn of yours to check");
  else if (turn.state !== "settled" || turn.label !== "CANDIDATE") reasons.push(`proof: turn ${turnId} is not a settled CANDIDATE`);
  else if (!turn.proof) reasons.push("proof: the CANDIDATE turn has no transcript proof");
  else if (turn.gate?.frozen) reasons.push("proof: the turn is frozen by a REOPEN_REQUEST until the Lead resolves it");
  if (!repo || !task.branch) reasons.push("git: this task has no branch (the Lead's directory is not a git repository)");
  let head = null, int = null, files = [];
  if (repo && task.branch) {
    head = await commitOf(repo, `refs/heads/${task.branch}`);
    int = await commitOf(repo, `refs/heads/${branches.int}`);
    if (!head || !int) reasons.push(`git: ${head ? branches.int : task.branch} is missing`);
    else {
      // 2. Commits: the branch has its own commits beyond the integration branch.
      const count = Number((await git(repo, ["rev-list", "--count", `${int}..${head}`])).stdout.trim() || 0);
      checks.commits = count;
      if (!count) reasons.push(`commits: ${task.branch} has no commit beyond ${branches.int}; commit your work on your branch`);
      else {
        files = await changedFiles(repo, int, head);
        checks.files = files.length;
        // 3. Scope: every changed file in the task's scope; nothing under .herdgate/.
        const herdgate = files.filter(f => f === ".herdgate" || f.startsWith(".herdgate/"));
        const outside = files.filter(f => !herdgate.includes(f) && !task.scope.some(glob => pathMatches(glob, f)));
        if (herdgate.length) reasons.push(`scope: .herdgate/** is never yours to change: ${herdgate.slice(0, 10).join(", ")}`);
        if (outside.length) reasons.push(`scope: changed outside ${task.scope.join(", ") || "(no scope)"}: ${outside.slice(0, 10).join(", ")}${outside.length > 10 ? ` (+${outside.length - 10})` : ""}`);
        // 4. Contracts: read, never changed.
        const broken = files.filter(f => task.contracts.some(glob => pathMatches(glob, f)));
        if (broken.length) reasons.push(`contracts: changed ${broken.slice(0, 10).join(", ")}, which this task only reads`);
      }
    }
  }
  // 5. Trial merge and the test on its tree, only once the cheap checks hold.
  if (!reasons.length) {
    const trial = await trialMerge(repo, int, head);
    if (!trial.clean) reasons.push(`merge: conflicts with ${branches.int} in ${trial.conflicts.slice(0, 10).join(", ")}; merge ${branches.int} into your branch and resolve them`);
    else {
      const testName = task.test ?? charterOfTeam(db, lead.team)?.charter.test;
      const command = testName ? config.test_commands[testName] : undefined;
      if (!command) reasons.push(`test: "${testName ?? "(none)"}" is not a name in the owner's teams.json test_commands`);
      else {
        const commit = await commitTree(repo, trial.tree, [int, head], `herdgate gate: ${task.branch} into ${branches.int}`);
        const ran = await testOnCommit(repo, commit, command, timeout ? { timeout } : {});
        checks.test = { name: testName, exitCode: ran.exitCode, timedOut: ran.timedOut, durationMs: ran.durationMs };
        if (ran.exitCode !== 0) reasons.push(`test: ${testName} ${ran.timedOut ? "timed out" : `exited ${ran.exitCode}`} on the trial merge:\n${ran.failing?.length ? `failing:\n  ${ran.failing.join("\n  ")}\n…\n${ran.tail.slice(-500)}` : ran.tail.slice(-1200)}`);
      }
    }
  }
  const at = now();
  if (!reasons.length) {
    updateTask(db, leadId, name, { state: "passed", gate: { ok: true, at, turn: turnId, head, int, checks }, gateFails: 0 }, { now: at });
    send(db, { from: SYSTEM_ACTOR, to: lead, kind: "inform", config, now: at, causeMsgs: [],
      body: `Task ${name} (${nameOf(peer)}) passed the gate: ${checks.commits} commit(s), ${checks.files} file(s) in scope, ${checks.test?.name} green on a trial merge into ${branches.int}. Accept it with: herdgate agents verdict ${nameOf(peer)} accept`,
      meta: { gate: { task: name, ok: true } } });
    return { ok: true, task: name, head, int, checks };
  }
  const fails = task.gateFails + 1;
  updateTask(db, leadId, name, { state: "running", gate: { ok: false, at, turn: turnId, head, reasons, checks }, gateFails: fails }, { now: at });
  const max = config.guard.gate_fails_max;
  if (fails <= max && peer) {
    send(db, { from: SYSTEM_ACTOR, to: peer, kind: "steer", config, now: at, causeMsgs: [],
      body: `The gate refused your CANDIDATE for task ${name} (${fails}/${max} in a row):\n- ${reasons.join("\n- ")}\nFix it on your branch, then end with CANDIDATE again.`,
      meta: { gate: { task: name, ok: false, fails } } });
  }
  if (fails >= max) {
    alert(db, { to: lead.member, about: `gate:${name}`, epoch: `${fails}:${turnId ?? ""}`, now: at,
      body: `Task ${name} (${nameOf(peer)}) failed the gate ${fails} times in a row; herdgate stopped steering it. Last reasons:\n- ${reasons.join("\n- ").slice(0, 2_000)}` });
  }
  return { ok: false, task: name, fails, reasons };
}

// ---- the code merges (02 §7.4) ----

/** Accept: the task's branch merged into `team/<lead>/int` under the merge lock, the ref compared-and-set. */
/**
 * Accept: the task's branch into int. Refused with `gate` when it has not passed, with `moved` when the branch moved
 * after it passed (what passed the gate is what merges). A moved branch is sent back by code: the Peer ended its turn
 * with CANDIDATE and waits for this verdict, so it is steered to deliver again — found on a real pane, where the
 * task went back to `running` and nobody told the Peer, and the Lead read "has not passed the gate", with an
 * invitation to override a gate that had in fact passed.
 */
export async function mergeTask(db, { lead: leadId, task: name, holder, override = null }, { now = () => Date.now(), state = null } = {}) {
  const task = getTask(db, leadId, name);
  if (!task) throw new Error(`No task ${name}`);
  if (task.state === "accepted") return { ok: true, kind: "already", commit: task.merged };
  if (task.state !== "passed" && !override) return { ok: false, reason: "gate", detail: `task ${name} has not passed the gate${task.gate?.reasons ? `: ${task.gate.reasons[0]}` : ""}` };
  const { lead, branches } = teamOf(db, leadId);
  if (!lead.repo || !task.branch) {
    updateTask(db, leadId, name, { state: "accepted", note: override ? `override: ${override}` : null }, { now: now() });
    return { ok: true, kind: "no_git" };
  }
  const peer = getMember(db, task.member);
  // What passed the gate is what merges: a branch that moved since goes through the gate again.
  const head = await commitOf(lead.repo, `refs/heads/${task.branch}`);
  if (!override && task.gate?.head && head !== task.gate.head) {
    const at = now();
    updateTask(db, leadId, name, { state: "running" }, { from: "passed", now: at });
    const was = task.gate.head.slice(0, 12), is = head?.slice(0, 12) ?? "gone";
    const live = peer?.state === "active";
    if (live) {
      send(db, { from: SYSTEM_ACTOR, to: peer, kind: "steer", config: state ? loadTeams(db, state).config : undefined, now: at, causeMsgs: [],
        body: `Your branch ${task.branch} moved after your CANDIDATE for task ${name} passed the gate (${was} → ${is}). Nothing was merged. Review what changed on the branch, make sure it is what you deliver, then end with CANDIDATE again: the gate checks it there.`,
        meta: { gate: { task: name, moved: true, from: task.gate.head, to: head } } });
    }
    return { ok: false, reason: "moved",
      detail: `${task.branch} moved since it passed the gate (${was} → ${is}); ${live ? "the Peer was told to end with CANDIDATE again, which the gate checks" : `${nameOf(peer)} is not active: start a new Peer for the task, or accept with --override`}` };
  }
  if (override) raiseEvent(db, { kind: "override", subject: `${leadId}:${name}`, epoch: String(now()), payload: { reason: override, gate: task.gate?.reasons ?? null, state: task.state } });
  const merged = await codeMerge(db, lead.repo, { target: `refs/heads/${branches.int}`, source: override ? `refs/heads/${task.branch}` : task.gate?.head ?? `refs/heads/${task.branch}`, holder,
    message: `herdgate: merge task ${name} (${nameOf(peer)}) into ${branches.int}${override ? `\n\noverride: ${override}` : ""}` });
  if (merged.ok) updateTask(db, leadId, name, { state: "accepted", merged: merged.commit, ...(override ? { note: `override: ${override}` } : {}) }, { now: now() });
  return merged;
}

/** `integrate`: the Lead's own `work` branch into its `int`, by the same path. */
export async function integrateWork(db, { lead: leadId, holder }) {
  const { lead, branches } = teamOf(db, leadId);
  if (!lead.repo) return { ok: false, reason: "no_git", detail: "the Lead works outside any git repository" };
  return codeMerge(db, lead.repo, { target: `refs/heads/${branches.int}`, source: `refs/heads/${branches.work}`, holder,
    message: `herdgate: integrate ${branches.work} into ${branches.int}` });
}

// ---- the workstream gate (03 §4.4) and merge-main (02 §7.4–§7.5) ----

/** Workstreams in the charter's `after` that are not in main yet. */
export function waitingOn(db, team) {
  const charter = charterOfTeam(db, team);
  return (charter?.charter.after ?? []).filter(other => charterOfTeam(db, other)?.state !== "merged");
}

/**
 * The workstream gate: every Peer task accepted, rejected with its reason, or closed; the integration
 * branch merges into `main` without conflict and the charter's test is green on that merge; and the
 * Lead's `done_when` evidence (commits in `int`, or files in its tree) is found.
 */
export async function workstreamGate(db, state, { lead: leadId, evidence = [], target = "main", timeout }) {
  const config = loadTeams(db, state).config;
  const { lead, branches } = teamOf(db, leadId);
  const charter = charterOfTeam(db, lead.team);
  const reasons = [];
  if (!charter) reasons.push("charter: this workstream has none");
  const open = tasksOf(db, leadId).filter(task => LIVE_TASK.includes(task.state));
  if (open.length) reasons.push(`peers: ${open.map(task => `${task.task} (${task.state})`).join(", ")} not accepted, rejected or closed yet`);
  if (!lead.repo) { reasons.push("git: the Lead works outside any git repository"); return { ok: false, reasons }; }
  const int = await commitOf(lead.repo, `refs/heads/${branches.int}`);
  const main = await commitOf(lead.repo, `refs/heads/${target}`);
  if (!int || !main) { reasons.push(`git: ${int ? target : branches.int} is missing`); return { ok: false, reasons }; }
  if (!evidence.length) reasons.push("done_when: name the evidence (--evidence <commit|file>, once per item)");
  for (const item of evidence) {
    const commit = /^[0-9a-f]{7,64}$/.test(item) ? await commitOf(lead.repo, item) : null;
    const found = commit ? await isAncestor(lead.repo, commit, int) : await fileIn(lead.repo, int, item);
    if (!found) reasons.push(`done_when: ${item} is neither a commit in ${branches.int} nor a file in its tree`);
  }
  let merged = null;
  if (!reasons.length && !(await isAncestor(lead.repo, int, main))) {
    const trial = await trialMerge(lead.repo, main, int);
    if (!trial.clean) reasons.push(`merge: ${branches.int} conflicts with ${target} in ${trial.conflicts.slice(0, 10).join(", ")}`);
    else {
      const testName = charter.charter.test;
      const command = config.test_commands[testName];
      if (!command) reasons.push(`test: "${testName}" is not a name in teams.json test_commands`);
      else if (!gatePassed(db, lead.team, trial.tree, command)) {
        // A tree and command that passed already are not run again: verdict accept and the merge-main right after
        // it gate the very same merge (found on real panes, 15 minutes each). Another int, main or command is new.
        merged = await commitTree(lead.repo, trial.tree, [main, int], `herdgate workstream gate: ${branches.int} into ${target}`);
        const ran = await testOnCommit(lead.repo, merged, command, timeout ? { timeout } : {});
        if (ran.exitCode === 0) raiseEvent(db, { kind: "workstream_gate_pass", subject: lead.team, epoch: passKey(trial.tree, command), payload: { int, main, target } });
        if (ran.exitCode !== 0) reasons.push(`test: ${testName} ${ran.timedOut ? "timed out" : `exited ${ran.exitCode}`} on the merge into ${target}:\n${ran.failing?.length ? `failing:\n  ${ran.failing.join("\n  ")}\n…\n${ran.tail.slice(-500)}` : ran.tail.slice(-1200)}`);
      }
    }
  }
  return { ok: !reasons.length, reasons, int, main };
}

/** A merged tree and test command that passed the workstream gate: one record each (`events`, never leased). */
const passKey = (tree, command) => `${tree}:${createHash("sha256").update(command).digest("hex")}`;
const gatePassed = (db, team, tree, command) =>
  Boolean(db.prepare("SELECT 1 FROM events WHERE kind = 'workstream_gate_pass' AND subject = ? AND epoch = ?").get(team, passKey(tree, command)));

/**
 * `merge-main`: refused until the charter's `after` workstreams are in main; then the workstream gate,
 * a snapshot ref of the old `main`, and the merge by the CAS path. A working tree that has `main`
 * checked out is never moved under its files: with policy `ff-if-clean` and a clean tree, that tree
 * itself runs `git merge --ff-only` (ref and files together, as if the owner merged in place);
 * otherwise `main` stays, the merge waits under `refs/herdgate/pending-main/<team>`, and the owner is
 * told the one command that takes it.
 */
export async function mergeMain(db, state, { lead: leadId, evidence = [], holder, target = "main", timeout }, { now = () => Date.now() } = {}) {
  const config = loadTeams(db, state).config;
  const { lead, branches } = teamOf(db, leadId);
  const charter = charterOfTeam(db, lead.team);
  const waiting = waitingOn(db, lead.team);
  if (waiting.length) return { ok: false, reason: "after", detail: `the charter orders ${waiting.join(", ")} into ${target} first` };
  const gate = await workstreamGate(db, state, { lead: leadId, evidence, target, timeout });
  if (!gate.ok) return { ok: false, reason: "gate", reasons: gate.reasons };
  const repo = lead.repo;
  const at = now();
  const write = async made => {
    // The old main, kept (02 §7.2: a snapshot before a merge into main that code makes).
    const kept = `refs/herdgate/premerge/${lead.team}/${at}`;
    await casRef(repo, kept, made.old, null, "herdgate: main before merge-main");
    recordArtifact(db, { kind: "snap_ref", ref: `${repo}#${kept}`, member: lead.member, retainUntil: at + config.gc.snapshot_days * DAY, now: at });
    const trees = await checkoutsOf(repo, target);
    if (!trees.length) return await casRef(repo, `refs/heads/${target}`, made.commit, made.old, `herdgate: merge-main ${branches.int}`) ? { kept } : false;
    const path = trees[0];
    const policy = checkoutPolicy(config, path);
    const clean = await cleanTree(path);
    const headThere = await commitOf(path, "HEAD");
    if (policy === "ff-if-clean" && clean && headThere === made.old) {
      const ff = await git(path, ["merge", "--ff-only", made.commit]);
      if (ff.code === 0) return { kept, production: { path, policy, updated: true } };
      return { kept, pending: true, production: { path, policy, updated: false, why: ff.stderr.trim().split("\n").at(-1) ?? "merge --ff-only failed" } };
    }
    const held = `refs/herdgate/pending-main/${lead.team}`;
    await git(repo, ["-c", "core.hooksPath=/dev/null", "update-ref", "-m", "herdgate: merge-main waiting for the owner", held, made.commit]);
    return { kept, pending: true, held, production: { path, policy, updated: false, why: policy === "ff-if-clean" ? (clean ? "its HEAD is not main's" : "the tree is not clean") : "policy notify" } };
  };
  const merged = await codeMerge(db, repo, { target: `refs/heads/${target}`, source: `refs/heads/${branches.int}`, holder, write,
    message: `herdgate: merge-main ${branches.int} (workstream ${lead.team})` });
  if (!merged.ok) return merged;
  const toOwner = body => putMessage(db, { msgId: newMessageId(), from: SYSTEM, to: levelAbove(db, lead.member) ?? OWNER, kind: "inform", body, priority: 8, meta: { team: lead.team }, now: at });
  // P0 (04 §2, §6): a change to the project's own conventions is never silent.
  const p0 = merged.old && merged.commit && merged.commit !== merged.old ? (await changedFiles(repo, merged.old, merged.commit)).filter(isP0) : [];
  if (p0.length) {
    const stat = (await git(repo, ["diff", "--stat", merged.old, merged.commit, "--", ...p0])).stdout.trim();
    const body = `Workstream ${lead.team} changes the project's conventions (P0): ${p0.join(", ")}\n${stat.slice(0, 1_500)}\nRead the diff: git diff ${merged.old.slice(0, 12)} ${merged.commit.slice(0, 12)} -- ${p0.join(" ")}`;
    toOwner(body);
    // The owner always reads a P0 change, Supervisor or not (step 5): P0 is the owner's.
    if ((levelAbove(db, lead.member) ?? OWNER) !== OWNER) putMessage(db, { msgId: newMessageId(), from: SYSTEM, to: OWNER, kind: "inform", body, priority: 8, meta: { team: lead.team, p0: true }, now: at });
  }
  if (merged.pending) {
    toOwner(`Workstream ${lead.team} passed its gate and is ready for ${target}, but ${target} is checked out at ${merged.production.path} (${merged.production.why}); herdgate does not move a working tree. To take it there: git -C ${merged.production.path} merge --ff-only ${merged.commit} — then herdgate agents merge-main ${lead.team} records it.`);
    return { ...merged, ok: true, merged: false };
  }
  await git(repo, ["-c", "core.hooksPath=/dev/null", "update-ref", "-d", `refs/herdgate/pending-main/${lead.team}`]);
  if (charter) setCharterState(db, charter.id, "merged", { now: at });
  if (merged.production?.updated) toOwner(`Workstream ${lead.team} merged into ${target}; the production checkout ${merged.production.path} was fast-forwarded (clean, policy ff-if-clean): its files changed, build or reload it.`);
  else toOwner(`Workstream ${lead.team} merged into ${target} (${merged.kind}, ${String(merged.commit).slice(0, 12)}); the old ${target} is kept at ${merged.kept ?? "(unchanged)"}.`);
  // Leads whose charter waits on this workstream: their turn may have come.
  for (const other of chartersIn(db)) {
    if (!(other.charter.after ?? []).includes(lead.team)) continue;
    const otherLead = membersOf(db, { team: other.team, role: "lead" }).find(m => m.state !== "retired");
    if (otherLead && !waitingOn(db, other.team).length) {
      send(db, { from: SYSTEM_ACTOR, to: otherLead, kind: "inform", config, now: at, causeMsgs: [], body: `${lead.team} is in ${target}: your charter's order allows merge-main now.` });
    }
  }
  return { ...merged, ok: true, merged: true };
}

/** The files of P0 (04 §2): the project's conventions, read by every role. */
export const P0_PATHS = ["AGENTS.md", "CLAUDE.md", "GLOSSARY.md", "docs/adr/**"];
export const isP0 = path => P0_PATHS.some(glob => pathMatches(glob, path) || path.endsWith(`/${glob}`) && !glob.includes("*"));

// ---- urgent results that stay unanswered (02 §5 "BLOCKED quá lâu"): escalated one level up ----

const URGENT = ["BLOCKED", "DEPENDENCY_REQUEST", "REOPEN_REQUEST"];
/**
 * A Peer's BLOCKED, DEPENDENCY_REQUEST or REOPEN_REQUEST its Lead has not acted on within
 * `guard.blocked_minutes` (no message from the Lead to the Peer, no newer turn of the Peer, the turn
 * still frozen) is escalated to the Lead's owner, once per result.
 */
export function escalateUrgent(db, { config, now = Date.now() }) {
  const minutes = config?.guard?.blocked_minutes ?? 10;
  const rows = db.prepare(`SELECT * FROM messages WHERE kind = 'result' AND json_extract(meta, '$.label') IN (${URGENT.map(() => "?").join(",")})
    AND created_at <= ? AND state NOT IN ('rejected', 'cancelled')`).all(...URGENT, now - minutes * MINUTE);
  const raised = [];
  for (const row of rows) {
    const peer = getMember(db, row.from_member);
    if (!peer || peer.role !== "peer" || peer.state === "retired" || peer.owner !== row.to_member) continue;
    const acted = db.prepare(`SELECT 1 FROM messages WHERE from_member = ? AND to_member = ? AND created_at > ? AND kind IN ('steer', 'decision', 'answer', 'assign', 'control') LIMIT 1`)
      .get(row.to_member, row.from_member, row.created_at);
    const meta = JSON.parse(row.meta ?? "{}");
    const newer = db.prepare("SELECT 1 FROM turns WHERE member = ? AND started_at > ? LIMIT 1").get(peer.member, row.created_at);
    const frozen = meta.turn ? getTurn(db, meta.turn)?.gate?.frozen : null;
    if (acted || newer || frozen === false) continue;
    const above = levelAbove(db, row.to_member);
    if (!above) continue;
    const lead = getMember(db, row.to_member);
    const id = alert(db, { to: above, about: `escalate:${row.msg_id}`, epoch: row.msg_id, now,
      body: `${nameOf(peer)} (team ${peer.team}) reported ${meta.label} ${Math.round((now - row.created_at) / MINUTE)} min ago and its Lead ${nameOf(lead)} has not acted on it:\n${String(row.body ?? "").slice(0, 800)}` });
    if (id) raised.push(id);
  }
  return raised;
}

// ---- gc (02 §8): branches of retired members, and snapshot refs by age and count ----

const snapRefsOf = async (repo, member) => { try { return await listSnapshots(repo, member); } catch { return []; } };

/**
 * What collection may remove, and (unless `dryRun`) removes it:
 * - the branch of a retired member, recorded in `artifacts`, not kept, and wholly contained in a kept
 *   branch (`int`, `main`) or in one of the member's snapshots still in retention;
 * - snapshot refs of a member retired more than `gc.snapshot_days` ago; of a live member, those older
 *   than `gc.snapshot_days`, always keeping its newest `gc.snapshot_min`.
 */
export async function teamGc(db, state, { dryRun = true, now = Date.now() } = {}) {
  const config = loadTeams(db, state).config;
  const days = config.gc.snapshot_days * DAY;
  const keepMin = config.gc.snapshot_min;
  const items = [];
  for (const member of membersOf(db)) {
    if (!member.repo || !(await repoOf(member.repo))) continue;
    const repo = member.repo;
    const lead = member.role === "lead" ? member : getMember(db, member.owner);
    const branches = lead ? branchesOf(lead.team) : null;
    const snaps = await snapRefsOf(repo, member.member);
    const retired = member.state === "retired";
    const expired = retired && member.retiredAt !== null && now - member.retiredAt > days;
    // Branches: only the retired member's own, recorded as herdgate's, never one the owner kept.
    const own = member.role === "peer" ? [member.branch] : branches ? [branches.work, branches.int] : [];
    for (const branch of own.filter(Boolean)) {
      if (!retired) continue;
      const tip = await commitOf(repo, `refs/heads/${branch}`);
      if (!tip) continue;
      const record = db.prepare("SELECT keep FROM artifacts WHERE kind = 'branch' AND ref = ?").get(`${repo}#refs/heads/${branch}`);
      if (!record) { items.push({ member: member.member, branch, action: "keep", why: "not recorded as herdgate's" }); continue; }
      if (record.keep) { items.push({ member: member.member, branch, action: "keep", why: "kept by the owner" }); continue; }
      if ((await checkoutsOf(repo, branch)).length) { items.push({ member: member.member, branch, action: "keep", why: "checked out" }); continue; }
      const holders = [...(branches && branch !== branches.int ? [`refs/heads/${branches.int}`] : []), "refs/heads/main",
        ...(expired ? [] : snaps.map(s => s.commit))];
      let holder = null;
      for (const ref of holders) if (await commitOf(repo, ref) && await isAncestor(repo, tip, ref)) { holder = ref; break; }
      if (!holder) { items.push({ member: member.member, branch, action: "keep", why: "its commits are in no kept branch or live snapshot" }); continue; }
      if (!dryRun) await deleteRef(repo, `refs/heads/${branch}`, tip);
      items.push({ member: member.member, branch, action: dryRun ? "would delete" : "deleted", why: `contained in ${holder.startsWith("refs/") ? holder : `snapshot ${holder.slice(0, 12)}`}` });
    }
    // Snapshot refs: by age after retire; by age with a floor for a live member.
    const doomed = expired ? snaps : snaps.slice(0, Math.max(0, snaps.length - keepMin)).filter(s => now - s.at > days);
    for (const snap of doomed) {
      const kept = db.prepare("SELECT keep FROM artifacts WHERE kind = 'snap_ref' AND ref = ? AND keep = 1").get(`${repo}#${snap.ref}`);
      if (kept) continue;
      if (!dryRun) await deleteRef(repo, snap.ref, snap.commit);
      items.push({ member: member.member, ref: snap.ref, action: dryRun ? "would delete" : "deleted", why: expired ? `retired over ${config.gc.snapshot_days} days ago` : `older than ${config.gc.snapshot_days} days, ${keepMin} newest kept` });
    }
  }
  // Snapshots of main taken by merge-main: their own retention.
  for (const artifact of db.prepare("SELECT * FROM artifacts WHERE kind = 'snap_ref' AND keep = 0 AND retain_until IS NOT NULL AND retain_until <= ?").all(now)) {
    const [repo, ref] = artifact.ref.split("#");
    if (!ref?.startsWith("refs/herdgate/") || !(await repoOf(repo))) continue;
    const commit = await commitOf(repo, ref);
    if (!commit) continue;
    if (!dryRun) { await deleteRef(repo, ref, commit); db.prepare("DELETE FROM artifacts WHERE id = ?").run(artifact.id); }
    items.push({ ref, action: dryRun ? "would delete" : "deleted", why: "past its retention" });
  }
  // Files of the gone (22/12/2026, `gc.files_days` — never read before): reports, packs and transcripts of a
  // worker that closed or a member that retired, untouched for that long. A live id, or one on no record, stays.
  const fileDays = config.gc.files_days * DAY;
  if (fileDays > 0) {
    const gone = new Map();
    for (const row of db.prepare("SELECT id, body FROM workers").all()) {
      if (["closed", "gone", "exited"].includes(JSON.parse(row.body).status)) gone.set(row.id, null);
    }
    for (const member of membersOf(db)) if (member.state === "retired") gone.set(member.member, member.retiredAt);
    for (const part of ["reports", "packs", "pi"]) {
      let ids = []; try { ids = readdirSync(join(state, part)); } catch { /* none */ }
      for (const id of ids) {
        if (!gone.has(id)) continue;
        const dir = join(state, part, id);
        const last = gone.get(id) ?? (existsSync(dir) ? statSync(dir).mtimeMs : null);
        if (last === null || now - last <= fileDays) continue;
        if (!dryRun) rmSync(dir, { recursive: true, force: true });
        items.push({ path: dir, action: dryRun ? "would delete" : "deleted", why: `gone over ${config.gc.files_days} days ago` });
      }
    }
  }
  // The worktree cache: under `gc.cache_gb`, least recently written first.
  items.push(...trimCache(state, { maxBytes: config.gc.cache_gb * 1e9, dryRun }));
  // Charters of workstreams that ended (the pump's sweep does this too; here it needs no traffic, so a quiet
  // machine still closes them within the hour, and `gc --dry-run` shows which are waiting).
  for (const lead of membersOf(db, { role: "lead" })) {
    if (!["gone", "retired"].includes(lead.state) || lead.successor || !endedByOwner(db, lead.member)) continue;
    const charter = charterToEnd(db, lead);
    if (!charter) continue;
    const id = dryRun ? null : closeCharterIfAbandoned(db, lead, now);
    items.push({ team: lead.team, charter: charter.id, action: id ? "closed" : dryRun ? "would close" : "keep", why: "Lead ended by the owner; no Peer and no open task left" });
  }
  // Branches of a closed workstream: its Lead was closed with nothing left to resume, so they are no one's now.
  for (const charter of chartersIn(db, ["closed"])) {
    const lead = membersOf(db).find(m => m.role === "lead" && m.team === charter.team && m.repo);
    if (!lead || !(await repoOf(lead.repo))) continue;
    for (const branch of Object.values(branchesOf(charter.team))) {
      const tip = await commitOf(lead.repo, `refs/heads/${branch}`);
      if (!tip) continue;
      const record = db.prepare("SELECT keep FROM artifacts WHERE kind = 'branch' AND ref = ?").get(`${lead.repo}#refs/heads/${branch}`);
      if (record?.keep) { items.push({ team: charter.team, branch, action: "keep", why: "kept by the owner" }); continue; }
      if ((await checkoutsOf(lead.repo, branch)).length) { items.push({ team: charter.team, branch, action: "keep", why: "checked out" }); continue; }
      const inMain = await commitOf(lead.repo, "refs/heads/main") && await isAncestor(lead.repo, tip, "refs/heads/main");
      if (!inMain) {
        const ahead = Number((await git(lead.repo, ["rev-list", "--count", "--end-of-options", `refs/heads/main..refs/heads/${branch}`])).stdout.trim());
        items.push({ team: charter.team, branch, action: "keep", why: `closed workstream, ${ahead} commit(s) not in main — merge them, or delete ${branch} by hand` });
        continue;
      }
      if (!dryRun) await deleteRef(lead.repo, `refs/heads/${branch}`, tip);
      items.push({ team: charter.team, branch, action: dryRun ? "would delete" : "deleted", why: "workstream closed; wholly in main" });
    }
  }
  return { dryRun, items };
}


// ---- a Lead that moves main itself (02 §7.4, second path) ----

/** The file the Lead hook of `lead` appends to (one JSON line per change of the watched ref). */
export const leadLogPath = (state, lead) => join(state, "team-hooks", "lead", `${lead}.jsonl`);

/** Lines of the Lead logs, taken (renamed away) so a line is read once; a taken file left by a crash is read again. */
function takeLeadLog(path) {
  const taking = `${path}.taking`;
  if (!existsSync(taking)) {
    try { renameSync(path, taking); } catch { return []; }
  }
  let text = "";
  try { text = readFileSync(taking, "utf8"); } catch { return []; }
  const rows = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (/^[0-9a-f]{40,64}$/.test(row.old) && /^[0-9a-f]{40,64}$/.test(row.new) && typeof row.ref === "string") rows.push(row);
    } catch { /* a torn line: skipped */ }
  }
  return Object.assign(rows, { done: () => { try { unlinkSync(taking); } catch { /* gone */ } } });
}
const ZERO = /^0+$/;

/**
 * What the Lead hook saw: each change of `main` made from a Lead's worktree (the Lead merged by itself,
 * not through merge-main). Once per change (old..new): the old `main` is kept under
 * `refs/herdgate/premerge/<team>/<at>.<new>`; the live-checkout policy is applied now — `notify` tells the
 * owner the exact command, `ff-if-clean` moves a production tree that is clean against the old `main`
 * with `git read-tree -m -u <old> <new>` (its files only; never a branch switch, never a build); the
 * Lead's owner is told; and the owner is alerted when the charter's `after` was not in `main` yet.
 */
export async function sweepMainMoves(db, state, { config = loadTeams(db, state).config, now = Date.now() } = {}) {
  const done = [];
  for (const lead of membersOf(db, { role: "lead" })) {
    if (!lead.repo) continue;
    const rows = takeLeadLog(leadLogPath(state, lead.member));
    if (!rows.length) { rows.done?.(); continue; }
    for (const row of rows) {
      const target = row.ref.replace(/^refs\/heads\//, "");
      if (row.old === row.new) continue;
      if (!raiseEvent(db, { kind: "main_moved", subject: lead.member, epoch: `${row.old}..${row.new}`, payload: row, now })) continue;
      const at = (Number(row.at) || Math.floor(now / 1000)) * 1000;
      const result = { lead: lead.member, team: lead.team, old: row.old, new: row.new, ref: row.ref };
      // 1. The old main, kept (as merge-main keeps it).
      if (!ZERO.test(row.old)) {
        // Named by the move as well: two moves in one second keep both old refs.
        const kept = `refs/herdgate/premerge/${lead.team}/${at}.${row.new.slice(0, 8)}`;
        if (await casRef(lead.repo, kept, row.old, null, "herdgate: main before the Lead's own merge")) {
          recordArtifact(db, { kind: "snap_ref", ref: `${lead.repo}#${kept}`, member: lead.member, retainUntil: at + config.gc.snapshot_days * DAY, now });
          result.kept = kept;
        }
      }
      // 2. The production checkout of main, now behind its own branch.
      const trees = ZERO.test(row.new) ? [] : await checkoutsOf(lead.repo, target);
      if (trees.length) {
        const path = trees[0];
        const policy = checkoutPolicy(config, path);
        const command = `git -C ${path} read-tree -m -u ${row.old} ${row.new}`;
        let updated = false, why = "policy notify";
        if (policy === "ff-if-clean") {
          const clean = !ZERO.test(row.old) && await cleanAgainst(path, row.old);
          if (!clean) why = "the tree is not clean against the old main";
          else {
            const moved = await git(path, ["-c", "core.hooksPath=/dev/null", "read-tree", "-m", "-u", row.old, row.new]);
            updated = moved.code === 0;
            if (!updated) why = moved.stderr.trim().split("\n").at(-1) ?? "read-tree failed";
          }
        }
        result.production = { path, policy, updated, ...(updated ? {} : { why }) };
        const body = updated
          ? `Lead ${nameOf(lead)} moved ${target} itself (${row.old.slice(0, 12)} → ${row.new.slice(0, 12)}); the production checkout ${path} was brought along (clean, policy ff-if-clean): its files changed, build or reload it.`
          : `Lead ${nameOf(lead)} moved ${target} itself (${row.old.slice(0, 12)} → ${row.new.slice(0, 12)}), and ${target} is checked out at ${path}: its files are now behind its branch (${why}). herdgate does not touch them. To bring them along: ${command}`;
        putMessage(db, { msgId: newMessageId(), from: SYSTEM, to: OWNER, kind: "inform", body, priority: 8, meta: { team: lead.team, mainMoved: `${row.old}..${row.new}` }, now });
      }
      // 3. The Lead's owner (its Supervisor, else the owner).
      const above = levelAbove(db, lead.member) ?? OWNER;
      if (above !== OWNER || !trees.length) {
        putMessage(db, { msgId: newMessageId(), from: SYSTEM, to: above, kind: "inform", priority: 8, meta: { team: lead.team, mainMoved: `${row.old}..${row.new}` }, now,
          body: `Lead ${nameOf(lead)} moved ${target} with git itself, not merge-main: ${row.old.slice(0, 12)} → ${row.new.slice(0, 12)}.${result.kept ? ` The old ${target} is kept at ${result.kept}.` : ""}` });
      }
      // 4. P0 (04 §2, §6): conventions changed outside merge-main are not silent either; the owner reads them.
      if (!ZERO.test(row.old) && !ZERO.test(row.new)) {
        const p0 = (await changedFiles(lead.repo, row.old, row.new).catch(() => [])).filter(isP0);
        if (p0.length) {
          result.p0 = p0;
          putMessage(db, { msgId: newMessageId(), from: SYSTEM, to: OWNER, kind: "inform", priority: 8, meta: { team: lead.team, p0: true, mainMoved: `${row.old}..${row.new}` }, now,
            body: `Lead ${nameOf(lead)} changed the project's conventions (P0) in ${target}: ${p0.join(", ")}. Read the diff: git diff ${row.old.slice(0, 12)} ${row.new.slice(0, 12)} -- ${p0.join(" ")}` });
        }
      }
      // 5. The charter's order.
      const waiting = waitingOn(db, lead.team);
      if (waiting.length) {
        result.outOfOrder = waiting;
        alertOwner(db, { subject: `main-order:${lead.team}`, epoch: row.new, now,
          reason: `Lead ${nameOf(lead)} merged into ${target} out of order`,
          detail: `Its charter puts ${waiting.join(", ")} into ${target} first. ${target} is ${row.new.slice(0, 12)}; the old one is ${result.kept ?? row.old.slice(0, 12)}. To undo: git update-ref refs/heads/${target} ${row.old} ${row.new}` });
      }
      done.push(result);
    }
    rows.done();
  }
  return done;
}

/** Whether a working tree's tracked files and index are exactly `commit` (untracked files aside: read-tree refuses to overwrite them). */
async function cleanAgainst(path, commit) {
  const index = await git(path, ["diff-index", "--cached", "--quiet", commit, "--"]);
  const files = await git(path, ["diff-index", "--quiet", commit, "--"]);
  return index.code === 0 && files.code === 0;
}
