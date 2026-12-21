// Orphans and crashes (herdgate-teams 02 §6): what the scanner does when a member's pane is gone, when
// a Lead dies or is retired with Peers still alive, when a Lead is relaunched, and when a merged
// commit waits under `refs/herdgate/pending-main/<team>` and nobody takes it. Every effect is a
// registry change made once (compare-and-set on the member's state, alerts raised once per epoch);
// nothing here touches a pane, so the controller calls it from its pump and the tests call it directly.
import { alert, immediate } from "./bus.mjs";
import { chartersIn, closeCharterIfAbandoned, getMember, membersOf, moveMessage, setMemberState, taskOfMember, tasksOf } from "./tables.mjs";
import { alertOwner, OWNER, SYSTEM } from "./teams-config.mjs";
import { levelAbove } from "./team.mjs";
import { supervisorGone } from "./supervisor.mjs";
import { branchesOf, commitOf, git, isAncestor, repoOf } from "./team-git.mjs";

const MINUTE = 60_000;
const nameOf = member => member?.name ?? member?.member?.slice(0, 8) ?? "?";
const LIVE_STATES = ["active", "orphaned"];

/** Queued messages held for a member that is gone or retired (02 §6: held, never cancelled, for a Lead). */
export const heldFor = (db, member) => db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = ? AND state = 'queued'").get(member).n;

/**
 * Whether a member's session still runs, from its worker record as the controller last observed it.
 * Herdr 0.9.5 has no "stopped" agent status (`agent wait` knows idle, working, blocked, done, unknown):
 * a session that ended shows as its pane without an agent (`exited`), the pane gone (`gone`, `closed`),
 * or, for Claude, another occupant or another Claude session in the pane (`different_agent`: `claude`
 * started again there, or the user's own `claude --resume` of something else). A Pi's `different_agent`
 * stays live as before (a Pi conversation switched in place is the Pi worker's own concern). While a
 * session handoff is relaunching the member (`handoff` launching or proving) an empty pane is the
 * controller's own doing, never a death; a pane that is gone still is.
 */
export function memberLive(worker, { handoff = null } = {}) {
  if (!worker) return true;
  const status = worker.status;
  if (status === "gone" || status === "closed") return false;
  if (handoff && ["launching", "proving"].includes(handoff.state) && ["exited", "different_agent", "starting", "launch_failed", "launch_uncertain"].includes(status)) return true;
  if (status === "exited") return false;
  if (status === "different_agent" && worker.kind === "claude") return false;
  return true;
}

/**
 * One pass over the team's members. `live(id)`: whether the member's pane and agent still exist.
 * - A member whose pane is gone becomes `gone`. A Peer's queued messages and open questions to it are
 *   `cancelled` (02 §2.1), their senders told; its Lead hears it, its task stays for a verdict.
 * - The Peers of a Lead that is gone or retired (and not relaunched) become `orphaned`: each finishes
 *   the turn it is in, then is frozen (no delivery, no question). What was queued for the Lead is held.
 *   The owner is the custodian and is alerted once per Lead and state.
 */
/** Whether the owner ended the member's worker: closed by a command (`close`, `retire`, a verdict), not auto-retired, not crashed. */
function ended(db, member) {
  const row = db.prepare("SELECT body FROM workers WHERE id = ?").get(member);
  if (!row) return false;
  try { const worker = JSON.parse(row.body); return worker.status === "closed" && worker.request?.retirement?.by !== "auto" && (worker.log ?? []).some(entry => entry.kind === "close"); }
  catch { return false; }
}

export function sweepMembers(db, { live, now = Date.now() }) {
  const done = { gone: [], orphaned: [], cancelled: [], charters: [] };
  for (const member of membersOf(db)) {
    if (!LIVE_STATES.includes(member.state) || live(member.member)) continue;
    if (!setMemberState(db, member.member, "gone", { from: LIVE_STATES, now })) continue;
    done.gone.push(member.member);
    // A Lead gone under a live Supervisor: the Supervisor is woken at once (step 5); the owner holds its Peers below.
    if (member.role === "lead" && levelAbove(db, member.member) !== OWNER) {
      alert(db, { to: levelAbove(db, member.member), about: `gone:${member.member}`, epoch: String(now), now,
        body: `Lead ${nameOf(member)} (team ${member.team}) is gone: its pane closed or its agent exited. Its Peers are orphaned until it is relaunched (herdgate_lead --name ${member.team}).` });
    }
    if (member.role !== "peer") continue;
    // A dead Peer: nothing waits for it any more.
    const open = db.prepare("SELECT msg_id, from_member, kind, state FROM messages WHERE to_member = ? AND state IN ('queued', 'sent', 'proven')").all(member.member);
    for (const message of open) {
      if (!moveMessage(db, message.msg_id, message.state, "cancelled", now)) continue;
      done.cancelled.push(message.msg_id);
      if (message.kind === "question" && message.from_member !== SYSTEM) {
        alert(db, { to: message.from_member, about: `cancelled:${message.msg_id}`, epoch: message.msg_id, now,
          body: `Your question ${message.msg_id} to ${nameOf(member)} is cancelled: its pane is gone.` });
      }
    }
    const task = taskOfMember(db, member.member);
    const lead = member.owner ? getMember(db, member.owner) : null;
    const to = lead?.state === "active" ? lead.member : levelAbove(db, lead?.member ?? OWNER) ?? OWNER;
    alert(db, { to, about: `gone:${member.member}`, epoch: "", now,
      body: `${nameOf(member)} (team ${member.team}) is gone: its pane closed or its Pi exited.${task ? ` Task ${task.task} stays ${task.state}: give its verdict (herdgate agents verdict ${nameOf(member)} accept|reject --reason "…"); its branch ${task.branch ?? "(none)"} keeps its commits.` : ""}${open.length ? ` ${open.length} message(s) to it were cancelled.` : ""}` });
  }
  // Orphans: the Peers of a Lead that is gone or retired and has no successor.
  for (const lead of membersOf(db, { role: "lead" })) {
    if (!["gone", "retired"].includes(lead.state) || lead.successor) continue;
    const peers = membersOf(db, { owner: lead.member, role: "peer" }).filter(peer => peer.state === "active");
    const orphaned = peers.filter(peer => setMemberState(db, peer.member, "orphaned", { from: "active", now }));
    done.orphaned.push(...orphaned.map(peer => peer.member));
    const all = membersOf(db, { owner: lead.member, role: "peer" }).filter(peer => peer.state === "orphaned");
    const held = heldFor(db, lead.member);
    if (!all.length && !held) continue;
    const waiting = tasksOf(db, lead.member).filter(task => task.state === "waiting").map(task => task.task);
    alertOwner(db, { subject: `orphans:${lead.member}`, epoch: `${lead.state}:${lead.stateAt ?? lead.retiredAt ?? ""}`, now,
      reason: `Lead ${nameOf(lead)} (team ${lead.team}) is ${lead.state}; you hold its team until it is back`,
      detail: [...(all.length ? [`Orphaned Peers (each finishes its turn, then takes no new work and asks nothing): ${all.map(nameOf).join(", ")}.`] : []),
        `${held} message(s) to the Lead are held, not cancelled.`, ...(waiting.length ? [`Waiting tasks held: ${waiting.join(", ")}.`] : []),
        `Relaunch it with: herdgate agents lead --name ${lead.team} (its Peers come back to it, the held messages are delivered, its work branch is reused). You may also give any Peer's verdict yourself.`].join(" ") });
    // Its Supervisor, if live, hears it too, at once (step 5).
    const above = levelAbove(db, lead.member);
    if (above && above !== OWNER && orphaned.length) alert(db, { to: above, about: `orphans:${lead.member}`, epoch: `${lead.state}:${lead.stateAt ?? lead.retiredAt ?? ""}`, now,
      body: `Lead ${nameOf(lead)} (team ${lead.team}) is ${lead.state}: ${orphaned.length} Peer(s) orphaned (${orphaned.map(nameOf).join(", ")}). Relaunch it with herdgate_lead --name ${lead.team}.` });
  }
  // A Supervisor gone or retired (02 §6): its Leads go on; what was queued for it goes to the owner.
  for (const sup of membersOf(db, { role: "supervisor" }).filter(m => m.state !== "active" && !m.successor)) supervisorGone(db, sup.member, { now });
  // Charters of workstreams that ended (22/12/2026): a Lead the owner closed or retired — a crash or an
  // auto-retire is no verdict, it may be relaunched with its charter — with no Peer and no open task left.
  for (const lead of membersOf(db, { role: "lead" })) {
    if (!["gone", "retired"].includes(lead.state) || lead.successor || !ended(db, lead.member)) continue;
    if (closeCharterIfAbandoned(db, lead.team, now)) done.charters.push(lead.team);
  }
  return done;
}

/**
 * A relaunched Lead (02 §6): in one transaction its predecessor's Peers come back (orphaned → active),
 * its tasks, its held messages and its open questions move to the new Lead, the branch artifacts follow,
 * and the predecessor is retired naming its successor. Messages already sent are never sent again.
 */
export function reattachLead(db, { from, to, now = Date.now() }) {
  return immediate(db, () => {
    const old = getMember(db, from);
    if (!old || old.role !== "lead") throw new Error("Not a Lead to reattach");
    const peers = membersOf(db, { owner: from, role: "peer" }).filter(peer => peer.state !== "retired").map(peer => peer.member);
    db.prepare("UPDATE team_members SET owner = ?, state = CASE WHEN state = 'orphaned' THEN 'active' ELSE state END, state_at = ? WHERE owner = ? AND state <> 'retired'").run(to, now, from);
    const tasks = db.prepare("UPDATE team_tasks SET lead = ?, updated_at = ? WHERE lead = ?").run(to, now, from).changes;
    const held = db.prepare("UPDATE messages SET to_member = ?, updated_at = ? WHERE to_member = ? AND state = 'queued'").run(to, now, from).changes;
    const questions = db.prepare("UPDATE messages SET to_member = ?, updated_at = ? WHERE to_member = ? AND kind = 'question' AND state IN ('sent', 'proven', 'expired')").run(to, now, from).changes;
    db.prepare("UPDATE artifacts SET member = ? WHERE member = ? AND kind = 'branch'").run(to, from);
    db.prepare("UPDATE team_members SET repo = COALESCE(repo, ?), branch = COALESCE(branch, ?) WHERE member = ?").run(old.repo, old.branch, to);
    db.prepare("UPDATE team_members SET successor = ? WHERE member = ?").run(to, from);
    setMemberState(db, from, "retired", { now });
    return { peers, tasks, held, questions };
  });
}

// ---- a merged commit nobody took (02 §7.5) ----

export const pendingRef = team => `refs/herdgate/pending-main/${team}`;

/** The pending-main ref of a team, if any: its commit, its age, whether `main` already contains it, and whether `main` moved past it. */
export async function pendingMainOf(repo, team, { target = "main", now = Date.now() } = {}) {
  if (!repo || !(await repoOf(repo))) return null;
  const commit = await commitOf(repo, pendingRef(team));
  if (!commit) return null;
  const main = await commitOf(repo, `refs/heads/${target}`);
  const taken = Boolean(main) && await isAncestor(repo, commit, main);
  const stale = Boolean(main) && !taken && !(await isAncestor(repo, main, commit));
  const time = Number((await git(repo, ["log", "-1", "--format=%ct", commit])).stdout.trim()) * 1000 || now;
  return { ref: pendingRef(team), commit, taken, stale, at: time, ageMinutes: Math.max(0, Math.floor((now - time) / MINUTE)) };
}

/**
 * Pending-main refs left untaken for `guard.pending_main_minutes`: reported to the owner, once per
 * commit; one the owner took but never recorded, or one `main` moved past, is reported too.
 */
export async function sweepPendingMain(db, { config, now = Date.now() }) {
  const minutes = config?.guard?.pending_main_minutes ?? 60;
  const reported = [];
  for (const charter of chartersIn(db, ["active", "accepted"])) {
    const lead = membersOf(db, { team: charter.team, role: "lead" }).at(-1);
    if (!lead?.repo) continue;
    const pending = await pendingMainOf(lead.repo, charter.team, { now });
    if (!pending) continue;
    if (pending.taken) {
      if (alertOwner(db, { subject: `pending-main:${charter.team}`, epoch: `taken:${pending.commit}`, now, reason: `main already contains the pending merge of ${charter.team}`,
        detail: `Record it with: herdgate agents merge-main ${lead.team}` })) reported.push(charter.team);
    } else if (pending.stale) {
      if (alertOwner(db, { subject: `pending-main:${charter.team}`, epoch: `stale:${pending.commit}`, now, reason: `main moved past the pending merge of ${charter.team}`,
        detail: `Rebuild it onto main with: herdgate agents merge-main ${lead.team}` })) reported.push(charter.team);
    } else if (pending.ageMinutes >= minutes) {
      const path = (await git(lead.repo, ["worktree", "list", "--porcelain"])).stdout.split("\n\n").find(block => block.includes("branch refs/heads/main"))?.split("\n")[0]?.slice(9) ?? lead.repo;
      if (alertOwner(db, { subject: `pending-main:${charter.team}`, epoch: pending.commit, now, reason: `The merge of workstream ${charter.team} has waited ${pending.ageMinutes} min for you`,
        detail: `herdgate does not move a checked-out main. Take it with: git -C ${path} merge --ff-only ${pending.commit} — then herdgate agents merge-main ${lead.team}` })) reported.push(charter.team);
    }
  }
  return reported;
}

export { branchesOf };
