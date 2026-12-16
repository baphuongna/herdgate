// The team board (herdgate-teams 03 §5): `herdgate agents team [<name>] [--json]`, built from the
// registry only. One board per team the caller may read: members by role with their state, last turn
// label, current task, open questions both ways, gate state, locks, pending approvals and budget,
// plus what an orphaned team holds. `--json` is the stable shape herdview reads (team-board.d.mts,
// `version` 1); a new field may be added, none is renamed or removed without a new version.
// `boardLine` is the compact line prepended to a batched Bus delivery.
import { teamUsage } from "./budget.mjs";
import { charterOfTeam, getApproval, getMember, membersOf, tasksOf } from "./tables.mjs";
import { branchesOf, commitOf, git, repoOf } from "./team-git.mjs";
import { pendingMainOf } from "./team-watch.mjs";
import { OWNER, SYSTEM } from "./teams-config.mjs";
import { digest as supervisorDigest } from "./supervisor.mjs";

export const BOARD_VERSION = 1;
const MINUTE = 60_000;
const OPEN_QUESTION = ["queued", "sent", "proven", "expired"];
const nameOf = member => member?.name ?? member?.member?.slice(0, 8) ?? "?";

/** The teams `actor` may see: the owner every team; a member its own; a Supervisor those of its Leads. */
export function visibleTeams(db, actor) {
  const all = [...new Set([...db.prepare("SELECT DISTINCT team FROM team_members WHERE role <> 'supervisor'").all().map(row => row.team),
    ...db.prepare("SELECT DISTINCT team FROM charters WHERE state <> 'closed'").all().map(row => row.team)])].sort();
  if (actor.kind === "owner") return all;
  if (actor.kind === "lead" || actor.kind === "peer") return all.filter(team => team === actor.team);
  if (actor.kind === "supervisor") return all.filter(team => (actor.teams ?? []).includes(team));
  return [];
}

function lastTurn(db, member) {
  const row = db.prepare("SELECT id, label, state, ended_at, started_at FROM turns WHERE member = ? AND state <> 'open' ORDER BY seq DESC LIMIT 1").get(member);
  return row ? { id: row.id, label: row.label ?? null, state: row.state, at: row.ended_at ?? row.started_at ?? null } : null;
}
const openTurn = (db, member) => db.prepare("SELECT started_at FROM turns WHERE member = ? AND state = 'open' ORDER BY seq DESC LIMIT 1").get(member)?.started_at ?? null;
/** A member's kind: its live worker's, else the one its worker record keeps — a closed Claude Lead is still a Claude Lead. */
function kindOf(db, member, worker) {
  if (worker?.kind) return worker.kind;
  return db.prepare("SELECT json_extract(body, '$.kind') AS kind FROM workers WHERE id = ?").get(member.member)?.kind ?? "pi";
}

function memberEntry(db, member, { workers, now }) {
  const worker = workers.get(member.member) ?? null;
  const task = db.prepare("SELECT task, state, branch, gate FROM team_tasks WHERE member = ?").get(member.member);
  const gate = task?.gate ? JSON.parse(task.gate) : null;
  const waiting = db.prepare(`SELECT msg_id, to_member, deadline, state FROM messages WHERE from_member = ? AND kind = 'question' AND state IN (${OPEN_QUESTION.map(() => "?").join(",")})`)
    .all(member.member, ...OPEN_QUESTION).map(q => ({ msgId: q.msg_id, on: q.to_member === OWNER ? OWNER : nameOf(getMember(db, q.to_member)) ?? q.to_member, state: q.state,
      minutesLeft: q.deadline ? Math.round((q.deadline - now) / MINUTE) : null }));
  const working = openTurn(db, member.member);
  return {
    member: member.member, name: nameOf(member), role: member.role, kind: kindOf(db, member, worker), state: member.state,
    status: worker?.status ?? null, since: working, paused: member.paused, scope: member.scope ?? [],
    task: task ? { task: task.task, state: task.state, branch: task.branch ?? null, gate: gate ? { ok: Boolean(gate.ok), at: gate.at ?? null, reasons: gate.reasons ?? [] } : null } : null,
    lastTurn: lastTurn(db, member.member), waiting,
  };
}

/**
 * The board of each team `actor` may read (or only `team`), without git: sync, so the Bus can prepend
 * its line to a delivery. `workers`: member id → `{ status, kind }` from the controller (absent: null).
 */
export function boardOf(db, { actor, team = null, workers = new Map(), config = null, now = Date.now() }) {
  const teams = visibleTeams(db, actor).filter(name => !team || name === team);
  // Step 5: the Supervisors the caller may see (the owner: all; a Supervisor: itself), with the owner's digest.
  const sups = membersOf(db, { role: "supervisor" }).filter(s => actor.kind === "owner" || s.member === actor.id).filter(s => !team || s.state !== "retired");
  return { version: BOARD_VERSION, at: now, teams: teams.map(name => teamEntry(db, name, { workers, config, now })),
    supervisors: team ? [] : sups.map(s => supervisorEntry(db, s, { workers, config, now })) };
}

function supervisorEntry(db, sup, { workers, config, now }) {
  const leads = membersOf(db, { owner: sup.member, role: "lead" }).filter(l => l.state !== "retired");
  let digest = null;
  try { digest = sup.state === "active" ? supervisorDigest(db, sup.member, { config, now }).text : null; } catch { /* the board goes without it */ }
  return { ...memberEntry(db, sup, { workers, now }), quota: sup.quota ?? config?.quotas?.supervisor_leads ?? null,
    leads: leads.map(l => ({ name: nameOf(l), team: l.team, state: l.state })), goal: sup.goal ?? null, digest };
}

function teamEntry(db, team, { workers, config, now }) {
  const rows = membersOf(db, { team });
  const leads = rows.filter(m => m.role === "lead");
  const leadRow = leads.filter(m => m.state !== "retired").at(-1) ?? leads.at(-1) ?? null;
  const ids = new Set(rows.map(m => m.member));
  const peers = rows.filter(m => m.role === "peer" && m.state !== "retired");
  const charter = charterOfTeam(db, team);
  const tasks = leadRow ? tasksOf(db, leadRow.member) : [];
  const leadLive = leadRow?.state === "active";
  // Open questions with a party in this team, both ways.
  const questions = db.prepare(`SELECT msg_id, from_member, to_member, state, deadline, created_at FROM messages WHERE kind = 'question' AND state IN (${OPEN_QUESTION.map(() => "?").join(",")}) ORDER BY created_at`)
    .all(...OPEN_QUESTION).filter(q => ids.has(q.from_member) || ids.has(q.to_member))
    .map(q => ({ msgId: q.msg_id, from: partyName(db, q.from_member), to: partyName(db, q.to_member), state: q.state,
      minutesLeft: q.deadline ? Math.round((q.deadline - now) / MINUTE) : null, ageMinutes: Math.floor((now - q.created_at) / MINUTE) }));
  const lockNames = [...(leadRow?.repo ? [`merge:%`] : []), ...rows.map(m => `handoff:${m.member}`), "shared:%"];
  const locks = db.prepare("SELECT name, holder, expires FROM locks WHERE expires > ?").all(now)
    .filter(lock => lockNames.some(pattern => pattern.endsWith("%") ? lock.name.startsWith(pattern.slice(0, -1)) : lock.name === pattern))
    .map(lock => ({ name: lock.name, holder: lock.holder, expires: lock.expires }));
  const approvals = db.prepare("SELECT id, requested_by FROM approvals WHERE state = 'pending' AND expires_at > ? ORDER BY created_at").all(now)
    .filter(row => ids.has(row.requested_by)).map(row => { const a = getApproval(db, row.id); return { id: a.id, requestedBy: partyName(db, a.requestedBy), action: a.action }; });
  const placeholders = rows.map(() => "?").join(",") || "''";
  const turns = rows.length ? db.prepare(`SELECT COUNT(*) AS n FROM turns WHERE member IN (${placeholders})`).get(...rows.map(m => m.member)).n : 0;
  const sent = rows.length ? db.prepare(`SELECT COUNT(*) AS n FROM messages WHERE from_member IN (${placeholders}) AND state <> 'rejected'`).get(...rows.map(m => m.member)).n : 0;
  const held = leadRow && !leadLive ? db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = ? AND state = 'queued'").get(leadRow.member).n : 0;
  return {
    team,
    charter: charter ? { id: charter.id, state: charter.state, goal: charter.charter.goal, test: charter.charter.test, after: charter.charter.after ?? [], budget: charter.charter.budget ?? null } : null,
    lead: leadRow ? memberEntry(db, leadRow, { workers, now }) : null,
    members: peers.map(m => memberEntry(db, m, { workers, now })),
    questions,
    gate: { workstream: charter?.state ?? null, tasks: tasks.map(t => ({ task: t.task, state: t.state, member: t.member ? nameOf(getMember(db, t.member)) : null, branch: t.branch ?? null, after: t.after,
      held: t.state === "waiting" && !leadLive, gate: t.gate ? { ok: Boolean(t.gate.ok), at: t.gate.at ?? null, reasons: t.gate.reasons ?? [] } : null })) },
    locks, approvals,
    supervisor: leadRow?.owner ? nameOf(getMember(db, leadRow.owner)) : null,
    budget: { charter: charter?.charter.budget ?? null, peers: { live: peers.filter(p => p.state === "active").length, max: config?.quotas?.peers_per_lead ?? null }, turns, messages: sent,
      tokens: teamUsage(db, team, charter), paused: rows.some(m => m.state !== "retired" && m.paused) },
    held: { messages: held, tasks: tasks.filter(t => t.state === "waiting" && !leadLive).map(t => t.task), orphans: peers.filter(p => p.state === "orphaned").map(nameOf) },
    branches: null, pendingMain: null,
  };
}

const partyName = (db, id) => id === OWNER || id === SYSTEM ? id : nameOf(getMember(db, id)) ?? id;

/** The git half of a board: each team's branches against main, and its pending-main ref. */
export async function withGit(db, board, { now = Date.now() } = {}) {
  for (const entry of board.teams) {
    const lead = entry.lead ? getMember(db, entry.lead.member) : null;
    if (!lead?.repo || !(await repoOf(lead.repo))) continue;
    const b = branchesOf(entry.team);
    const [work, int, main] = await Promise.all([commitOf(lead.repo, `refs/heads/${b.work}`), commitOf(lead.repo, `refs/heads/${b.int}`), commitOf(lead.repo, "refs/heads/main")]);
    const count = async (from, to) => from && to ? Number((await git(lead.repo, ["rev-list", "--count", `${from}..${to}`])).stdout.trim() || 0) : null;
    entry.branches = { work: b.work, int: b.int, intAhead: await count(main, int), mainAhead: await count(int, main), workAhead: await count(int, work) };
    entry.pendingMain = entry.charter?.state === "merged" ? null : await pendingMainOf(lead.repo, entry.team, { now });
  }
  return board;
}

const ago = (at, now) => at ? `${Math.max(0, Math.round((now - at) / MINUTE))}m` : "";
const status = m => m.state !== "active" ? m.state : m.paused ? "paused" : m.status ?? "?";

/** The compact board line of one team (the batched-delivery header). */
export function boardLine(entry, now = Date.now()) {
  if (!entry) return "";
  const counts = {};
  for (const m of entry.members) counts[status(m)] = (counts[status(m)] ?? 0) + 1;
  const gate = entry.gate.tasks.filter(t => ["running", "passed", "waiting"].includes(t.state))
    .map(t => `${t.task} ${t.state === "running" && t.gate && !t.gate.ok ? "failed" : t.held ? "held" : t.state}`);
  return [`team ${entry.team}`, `lead ${entry.lead ? `${entry.lead.name} ${status(entry.lead)}` : "none"}`,
    `peers ${entry.members.length}${entry.members.length ? ` (${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(", ")})` : ""}`,
    `q ${entry.questions.length} open`, ...(gate.length ? [`gate ${gate.join(", ")}`] : []),
    ...(entry.held.messages || entry.held.orphans.length ? [`held ${entry.held.messages} msg, ${entry.held.orphans.length} orphan(s)`] : []),
    ...(entry.approvals.length ? [`approvals ${entry.approvals.length}`] : []),
    ...(entry.pendingMain && !entry.pendingMain.taken ? [`pending-main ${entry.pendingMain.commit.slice(0, 12)}${entry.pendingMain.stale ? " stale" : ` ${ago(entry.pendingMain.at, now)}`}`] : [])].join(" · ");
}

/** The board as text, one block per team (03 §5), the Supervisors first. */
export function boardText(board) {
  if (!board.teams.length && !board.supervisors?.length) return "No team you may read";
  const now = board.at;
  const sups = (board.supervisors ?? []).map(s => [`supervisor ${s.name} (${s.kind}) ${status(s)} · quota ${s.leads.length}/${s.quota ?? "?"} · leads ${s.leads.map(l => `${l.name} ${l.state}`).join(", ") || "none"}`,
    ...(s.digest ? s.digest.split("\n").slice(1).map(l => ` ${l}`) : [])].join("\n"));
  return [...sups, ...board.teams.map(entry => {
    const b = entry.branches;
    const head = [`team ${entry.team}`, entry.lead ? `lead ${entry.lead.name} (${entry.lead.kind}) ${status(entry.lead)}` : "no lead",
      entry.charter ? `charter ${entry.charter.id} ${entry.charter.state}` : "no charter",
      ...(b ? [`${b.int} +${b.intAhead ?? "?"} · main −${b.mainAhead ?? "?"}`] : [])].join(" · ");
    const row = m => [m.name.padEnd(12), m.role.padEnd(5), m.kind.padEnd(6), `${status(m)}${m.since ? ` ${ago(m.since, now)}` : ""}`.padEnd(14),
      (m.task ? `${m.task.task} ${m.task.state}` : "—").padEnd(16), (m.scope.join(",") || "—").slice(0, 24).padEnd(24),
      (m.lastTurn ? `${m.lastTurn.label ?? m.lastTurn.state} ${ago(m.lastTurn.at, now)}` : "—").padEnd(16),
      m.waiting.length ? m.waiting.map(w => `${w.on} (q ${w.msgId.slice(0, 4)}${w.minutesLeft !== null ? `, ${w.minutesLeft}m left` : ""})`).join(", ") : "—"].join(" ");
    const lines = [head, ` ${["member".padEnd(12), "role ", "kind  ", "state".padEnd(14), "task".padEnd(16), "scope".padEnd(24), "last report".padEnd(16), "waiting"].join(" ")}`,
      ...[entry.lead, ...entry.members].filter(Boolean).map(m => ` ${row(m)}`)];
    if (entry.questions.length) lines.push(`questions: ${entry.questions.map(q => `${q.msgId} ${q.from}→${q.to} ${q.state}${q.minutesLeft !== null ? ` ${q.minutesLeft}m left` : ""}`).join(" · ")}`);
    const gates = entry.gate.tasks.map(t => `${t.task} ${t.held ? "held" : t.state}${t.gate && !t.gate.ok ? ` (gate: ${t.gate.reasons[0]?.split("\n")[0]?.slice(0, 60) ?? "failed"})` : ""}`);
    if (gates.length) lines.push(`gate: ${gates.join(" · ")} · workstream ${entry.gate.workstream ?? "—"}`);
    if (entry.locks.length) lines.push(`locks: ${entry.locks.map(l => `${l.name} (${l.holder})`).join(" · ")}`);
    if (entry.approvals.length) lines.push(`approvals: ${entry.approvals.map(a => `${a.id.slice(0, 8)} ${a.requestedBy}`).join(" · ")}`);
    const tk = entry.budget.tokens;
    lines.push(`budget: peers ${entry.budget.peers.live}/${entry.budget.peers.max ?? "?"} · turns ${entry.budget.turns} · messages ${entry.budget.messages} · tokens ${tk.used}${tk.estimated ? "~" : ""}${tk.limit ? `/${tk.limit}${tk.over ? " OVER" : ""}` : ""}${entry.budget.charter ? ` · charter ${JSON.stringify(entry.budget.charter)}` : ""}`);
    if (entry.held.messages || entry.held.orphans.length || entry.held.tasks.length) lines.push(`held for the Lead: ${entry.held.messages} message(s)${entry.held.orphans.length ? ` · orphans ${entry.held.orphans.join(", ")}` : ""}${entry.held.tasks.length ? ` · tasks ${entry.held.tasks.join(", ")}` : ""}`);
    if (entry.pendingMain) lines.push(`pending-main: ${entry.pendingMain.commit.slice(0, 12)} ${entry.pendingMain.taken ? "taken; record it with merge-main" : entry.pendingMain.stale ? "stale (main moved on); re-run merge-main" : `waiting ${entry.pendingMain.ageMinutes}m for the owner`}`);
    if (entry.supervisor) lines.splice(1, 0, `supervisor: ${entry.supervisor}`);
    return lines.join("\n");
  })].join("\n\n");
}
