// Roles and permissions of a team (herdgate-teams 03 §2–§3.2, 02 §3). Who the caller is comes from
// process ancestry (`callerOf`), its role from `team_members`; nothing an agent writes in a message
// or the environment grants anything. Every entry point (CLI today; the Pi tools, MCP and `/herd`
// later) asks these same functions.
import { getMember, memberByName, membersOf } from "./tables.mjs";
import { OWNER, SYSTEM } from "./teams-config.mjs";

/** The three command classes of 02 §3. `lead` is a creation: the owner runs it at once (02 §9). */
export const COMMAND_CLASS = {
  config_get: "read", approvals: "read", messages: "read",
  ask: "mutate", answer: "mutate", inform: "mutate", alert: "mutate", steer: "mutate", control: "mutate", decision: "mutate", resolve: "mutate",
  verdict: "mutate", integrate: "mutate", merge_main: "mutate", tasks: "read",
  lead: "create", charter: "create", config_set: "privileged", approve: "confirm", reject: "confirm", approvals_code: "confirm", approver: "confirm",
  // part (c): the board, memory (04) and search.
  team: "read", search: "read", note: "mutate", handoff_fill: "mutate", lesson: "mutate", contradicts: "mutate",
  lessons_list: "read", lessons_show: "read", lessons_keep: "mutate", lessons_propose: "mutate", lessons_drop: "mutate", lessons_retire: "mutate", lessons_approve: "privileged",
  // step 5: the Supervisor — started by the owner only (privileged: an approval first); its ledger and the
  // owner's digest are reads; merging proposed lessons is the Supervisor's (or the owner's) own work.
  supervisor: "privileged", supervisor_ledger: "read", supervisor_digest: "read", lessons_merge: "mutate",
};

/**
 * The caller as the team sees it:
 * - `owner`   — ancestry reached init without an agent (the owner's shell);
 * - `lead` / `peer` — a member of a team (`team_members`);
 * - `legacy`  — the implicit parent Pi, or a worker started outside any team: an agent pane;
 * - `unknown` — an agent no record names, or an unreadable ancestry: an agent pane too;
 * - `refused` — the environment contradicts the ancestry.
 */
export function actorOf(db, caller) {
  if (caller.kind === "owner") return { kind: "owner", id: OWNER };
  if (caller.kind === "refused") return { kind: "refused", reason: caller.reason };
  if (caller.kind === "unknown") return { kind: "unknown", reason: caller.reason, ...(caller.delegate ? { delegate: caller.delegate } : {}) };
  const member = getMember(db, caller.member);
  // A process the owner lent approve/reject to keeps the lend whatever its role: identity.mjs binds it to that pid.
  const lent = caller.delegate ? { delegate: caller.delegate } : {};
  if (member?.role === "supervisor") return { kind: "supervisor", id: member.member, ...member, teams: supervisedTeams(db, member.member), ...lent };
  if (member?.role === "lead" && member.owner && !supervisorLive(db, member.owner)) {
    // Its Supervisor is gone (02 §6): the Lead goes on, and what it escalates goes to the owner.
    return { kind: "lead", id: member.member, ...member, owner: null, supervisorGone: member.owner, ...lent };
  }
  if (member) return { kind: member.role, id: member.member, ...member, ...lent };
  return { kind: "legacy", id: caller.member, legacyLead: Boolean(caller.legacyLead), ...lent };
}

/** An agent pane that is not a team member: what it asks of the owner needs the owner's confirmation. */
export const agentPane = actor => actor.kind === "unknown" || actor.kind === "legacy";

/**
 * May `actor` run a command of `command`'s class? `ok`, `confirm` (an `approvals` row the owner
 * confirms), or `refuse` with a reason. Message commands are further checked per recipient (`canSend`).
 */
export function authorize(actor, command) {
  const cls = COMMAND_CLASS[command];
  if (!cls) return { decision: "refuse", reason: `unknown command ${command}` };
  if (actor.kind === "refused") return { decision: "refuse", reason: `identity refused (${actor.reason})` };
  if (cls === "read") return { decision: "ok" };
  // A process the owner lent approve/reject to (approver grant, enforced in identity.mjs) confirms like the owner,
  // whatever its role: the grant is bound to that pid and start time, and is never passed on.
  if (cls === "confirm") return actor.kind === "owner" || actor.delegate ? { decision: "ok" }
    : { decision: "refuse", reason: "only the owner confirms, from a shell no agent runs in" };
  if (cls === "privileged") return actor.kind === "owner" || agentPane(actor) ? { decision: "confirm" }
    // Depth: no team member makes a Supervisor, a Supervisor least of all. Never queued for approval.
    : command === "supervisor" ? { decision: "refuse", reason: `depth: ${actor.kind === "supervisor" ? "a Supervisor does not make a Supervisor" : "only the owner makes a Supervisor"}` }
    : command === "lessons_approve" ? { decision: "refuse", reason: "only the owner approves a lesson into the project" }
    : { decision: "refuse", reason: "only the owner changes the team configuration" };
  if (cls === "create") {
    if (actor.kind === "owner") return { decision: "ok" };
    if (agentPane(actor)) return { decision: "confirm" };
    // A Supervisor creates Leads and submits charters; its quota and critical charters are checked by the caller (team-cli).
    if (actor.kind === "supervisor") return { decision: "ok" };
    // Depth (T7): a Lead never makes a Lead, a Peer never makes anyone. Never queued for approval.
    return { decision: "refuse", reason: `depth: a Lead or Peer cannot ${command === "charter" ? "charter a workstream" : "create a Lead"}` };
  }
  // mutate
  if (actor.kind === "owner" || actor.kind === "lead" || actor.kind === "peer" || actor.kind === "supervisor") return { decision: "ok" };
  return { decision: "confirm" };
}

/** May `actor` create a Peer (`start`, `handoff`, `advisor`, `committee`)? Depth is always refused. */
export function canCreatePeer(actor) {
  if (actor.kind === "supervisor") return { ok: false, reason: "depth: a Supervisor creates Leads only (herdgate agents lead), never a Peer or a worker" };
  if (actor.kind === "peer") return { ok: false, reason: "depth: a Peer does not create agents; answer in this session and let your Lead decide" };
  if (actor.kind === "lead" && actor.paused) return { ok: false, reason: "paused: your branch takes no new assign or start until it is resumed" };
  return { ok: true };
}

// The direction matrix of 03 §3.2. `up`: a member to its own owner (Peer→Lead, Lead→owner or
// Supervisor); `down`: an owner to its own member; `side`: Peer↔Peer of one team.
const DOWN = new Set(["assign", "steer", "control", "question", "answer", "inform", "decision", "alert"]);
const UP = new Set(["question", "answer", "inform", "alert"]);
const SIDE = new Set(["question", "answer", "inform", "alert"]);
const FROM_OWNER = new Set(["assign", "steer", "control", "question", "inform", "decision"]);

/**
 * The recipient `to` (a `team_members` row, or `OWNER`) of a message `kind` from `from`: `{ ok }` or `{ ok: false, reason }`.
 * `ownerOf(id)`: a member's owner, for a Supervisor's alert to a Peer of one of its Leads.
 */
export function canSend(from, to, kind, { ownerOf = null } = {}) {
  if (from.kind === SYSTEM || from.id === SYSTEM) return { ok: true };
  const toId = to === OWNER ? OWNER : to?.member;
  if (!toId) return { ok: false, reason: "no such recipient" };
  if (toId === from.id) return { ok: false, reason: "a member does not message itself" };
  if (from.kind === "owner") {
    if (to === OWNER) return { ok: false, reason: "the owner does not message itself" };
    return FROM_OWNER.has(kind) ? { ok: true } : { ok: false, reason: `the owner does not send ${kind}` };
  }
  if (from.kind === "supervisor") {
    // 03 §3.2: a Supervisor talks to the owner (up) and to its own Leads (down); a Peer of one of them it only alerts.
    if (to === OWNER) return UP.has(kind) ? { ok: true } : { ok: false, reason: `${kind} does not go up` };
    if (to.role === "lead" && to.owner === from.id) return DOWN.has(kind) ? { ok: true } : { ok: false, reason: `${kind} does not go down` };
    if (to.role === "peer" && to.owner && ownerOf?.(to.owner) === from.id) return kind === "alert" ? { ok: true } : { ok: false, reason: "a Supervisor only alerts a Peer; steer it through its Lead" };
    return { ok: false, reason: "not one of your Leads" };
  }
  if (from.kind !== "lead" && from.kind !== "peer") return { ok: false, reason: "only team members and the owner send messages" };
  const ownerOf_ = from.owner ?? OWNER;
  // Up: to one's own owner, one level only.
  if (toId === ownerOf_) return UP.has(kind) ? { ok: true } : { ok: false, reason: `${kind} does not go up` };
  if (to !== OWNER && to.role === "supervisor") return { ok: false, reason: from.kind === "peer" ? "a Peer never messages the Supervisor; go through your Lead" : "not your Supervisor" };
  if (to === OWNER) return { ok: false, reason: from.kind === "lead" ? "a Lead under a Supervisor reaches the owner through it" : "a Peer reaches the owner through its Lead" };
  // Down: a Lead to its own Peers.
  if (from.kind === "lead" && to.owner === from.id) return DOWN.has(kind) ? { ok: true } : { ok: false, reason: `${kind} does not go down` };
  if (from.kind === "lead") return { ok: false, reason: to.role === "lead" ? "a Lead reaches another Lead through the owner or the Supervisor" : "not one of your Peers" };
  // A Peer: sideways within its own team only (T8).
  if (to.role === "peer" && to.team === from.team) return SIDE.has(kind) ? { ok: true } : { ok: false, reason: `${kind} does not go between Peers` };
  if (to.role === "peer") return { ok: false, reason: "a Peer of another team (T8)" };
  return { ok: false, reason: "a Peer messages only its Lead and the Peers of its team" };
}

/** Resolve `<to>`: `owner`, `lead` (the caller's own owner), a member name, or a member id (4+ characters). */
export function resolveTarget(db, actor, ref) {
  if (ref === OWNER) return OWNER;
  if (ref === "lead") {
    if (!actor.owner) return actor.kind === "lead" ? OWNER : null;
    return getMember(db, actor.owner);
  }
  const named = memberByName(db, ref);
  if (named) return named;
  if (!/^[0-9a-f-]{4,36}$/.test(ref ?? "")) return null;
  const found = membersOf(db).filter(member => member.member.startsWith(ref));
  return found.length === 1 ? found[0] : null;
}

/**
 * Whether `actor` may read a member's record (recall, results, search; 04 §2): the owner any; a team
 * member those of its own team; an actor outside any team keeps the legacy rule (its own pane's workers).
 */
export function canRead(db, actor, memberId) {
  const target = getMember(db, memberId);
  if (!target || actor.kind === "owner") return true;
  if (actor.kind === "lead" || actor.kind === "peer") return target.team === actor.team;
  if (actor.kind === "supervisor") return target.member === actor.id || (actor.teams ?? []).includes(target.team);
  return true;
}

/**
 * The level above a member: its Lead for a Peer; for a Lead its Supervisor, or the owner. A Supervisor that
 * is gone or retired is above nobody (02 §6): its Leads go on, and what they escalate goes to the owner.
 */
export function levelAbove(db, memberId) {
  if (memberId === OWNER) return null;
  const owner = getMember(db, memberId)?.owner ?? null;
  if (!owner) return OWNER;
  const above = getMember(db, owner);
  if (above?.role === "supervisor" && above.state !== "active") return OWNER;
  return owner;
}

/** Whether `id` is a Supervisor still active. */
export function supervisorLive(db, id) {
  const row = getMember(db, id);
  return row?.role !== "supervisor" || row.state === "active";
}

/** The teams of a Supervisor's Leads (every generation, retired ones too: their history stays readable). */
export function supervisedTeams(db, supervisor) {
  return [...new Set(membersOf(db, { owner: supervisor, role: "lead" }).map(lead => lead.team))].sort();
}

// ---- declared scope: does one glob list touch another? (Peer→Peer asks, 03 §3.3) ----

const WILD = /[*?[{]/;
function globRegex(glob) {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") { if (glob[i + 1] === "*") { out += ".*"; i++; if (glob[i + 1] === "/") i++; } else out += "[^/]*"; }
    else if (c === "?") out += "[^/]";
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}
function pairTouches(a, b) {
  const wildA = WILD.test(a), wildB = WILD.test(b);
  if (!wildA && !wildB) return a === b || a.startsWith(`${b.replace(/\/$/, "")}/`) || b.startsWith(`${a.replace(/\/$/, "")}/`);
  if (!wildA) return globRegex(b).test(a);
  if (!wildB) return globRegex(a).test(b);
  // Two globs: they can match one path when the literal part of one starts the other's.
  const pa = a.slice(0, a.search(WILD)), pb = b.slice(0, b.search(WILD));
  return pa.startsWith(pb) || pb.startsWith(pa);
}

/** Whether one path (relative to the repository) lies in a declared glob: a literal names a file or a directory. */
export function pathMatches(glob, path) {
  if (typeof glob !== "string" || typeof path !== "string") return false;
  if (!WILD.test(glob)) { const dir = glob.replace(/\/$/, ""); return path === dir || path.startsWith(`${dir}/`); }
  return globRegex(glob).test(path);
}

/** Whether two declared scopes (lists of path globs) may share a path. An empty scope shares nothing. */
export function scopesIntersect(a = [], b = []) {
  return a.some(x => b.some(y => pairTouches(x, y)));
}
