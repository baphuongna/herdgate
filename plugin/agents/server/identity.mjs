// Who is calling (herdgate-teams 02 §3): decided by process ancestry, never by the environment.
// The caller's parents are walked up `/proc/<pid>/stat` until a process recorded for a member is
// met. `HERDGATE_MEMBER` / `HERDGATE_TOKEN` only cross-check that answer: a claim the ancestry
// does not bear out is refused, and a missing variable never makes anyone the owner — an agent
// could run `env -u HERDGATE_MEMBER herdgate …`. The owner is the caller whose ancestry reaches
// init without meeting any agent process, recorded or not.
//
// Where pids come from (`member_processes`):
// - the Pi extension (`pi-inbox.mjs`) records its own `process.pid` when it binds a session: a
//   worker's Pi under the worker id (its session id is the worker id), any other Pi as the
//   implicit parent, the "legacy lead" (`legacy:<session id>`), which keeps its old semantics;
// - a launch records the pane's foreground process and shell as Herdr's `pane process-info`
//   reports them right after `agent start`, for a Pi without the extension. Herdr's snapshot
//   itself carries no pid.
// Each pid is stored with its start time (field 22 of stat), so a reused pid matches nothing.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { activeApprovers, memberProcesses, recordProcess } from "./tables.mjs";

/** Executables that are agents (Herdr's canonical agent executables): an ancestor running one that no record names is never the owner. */
export const AGENT_COMMANDS = new Set([
  "pi", "claude", "codex", "gemini", "cursor", "devin", "agy", "cline", "omp", "mastracode", "opencode", "copilot",
  "kimi", "kiro", "droid", "amp", "grok", "hermes", "kilo", "qodercli", "qwen", "letta", "maki", "muse",
]);
const MAX_DEPTH = 64;

/** `{ pid, ppid, start, comm }` from `/proc/<pid>/stat`, or `null` when it cannot be read. */
export function procStat(pid, root = "/proc") {
  try {
    const text = readFileSync(`${root}/${pid}/stat`, "utf8");
    // The command name sits in parentheses and may itself contain spaces or parentheses.
    const open = text.indexOf("(");
    const close = text.lastIndexOf(")");
    if (open < 0 || close < open) return null;
    const fields = text.slice(close + 2).trim().split(/\s+/);
    const ppid = Number(fields[1]);
    const start = fields[19];
    if (!Number.isInteger(ppid) || !start) return null;
    return { pid: Number(pid), ppid, start, comm: text.slice(open + 1, close) };
  } catch { return null; }
}

export const tokenHash = token => createHash("sha256").update(String(token)).digest("hex");
/** A fresh member token; only its hash is ever stored. */
export function issueToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: tokenHash(token) };
}

const matches = (stat, pid, start) => Number.isInteger(pid) && pid > 0 && stat.pid === pid && (!start || String(start) === stat.start);

/**
 * The identity of the process `pid`. Pure: every process read goes through `readStat`.
 * `members`: rows of `member_processes` (`{ member, role, pid, startTime, shellPid, shellStart, tokenHash }`).
 * Result `kind`:
 * - `member`  — an ancestor is a recorded member process (`via: "pid"`) or its pane shell (`via: "shell"`);
 * - `owner`   — the walk reached init and met no agent process and no member claim;
 * - `refused` — the environment claims a member the ancestry does not prove, or contradicts it;
 * - `unknown` — the walk broke off, or passed an agent process no record names. Never the owner.
 */
export function resolveCaller({ pid, readStat = procStat, members = [], env = {}, delegates = [] }) {
  const claim = env.HERDGATE_MEMBER || null;
  const token = env.HERDGATE_TOKEN || null;
  const chain = [];
  let unrecordedAgent = null;
  let complete = false;
  let found = null;
  // A process the owner lent approve/reject to (approver grant): matched by pid and start time, like a member.
  let delegate = null;
  for (let current = pid, depth = 0; depth < MAX_DEPTH; depth++) {
    if (!Number.isInteger(current) || current <= 0) { complete = true; break; }
    const stat = readStat(current);
    if (!stat) break;
    chain.push(stat.pid);
    // The nearest recorded ancestor wins: the agent process itself, else the shell of its pane
    // (a Pi restarted in the same pane runs under a pid no record has yet).
    const own = members.find(m => matches(stat, m.pid, m.startTime));
    const shell = own ? null : members.find(m => matches(stat, m.shellPid, m.shellStart));
    if (own || shell) {
      found = { row: own ?? shell, via: own ? "pid" : "shell" };
      // A recorded process may be the very one the owner lent approve/reject to (a parent Pi, the legacy
      // lead). The grant names that process alone, so nothing it starts inherits it: a grant met further
      // down the chain is dropped here.
      const grant = own ? delegates.find(g => matches(stat, g.pid, g.startTime)) : null;
      delegate = grant ? { grant: grant.id, pid: grant.pid, until: grant.until } : null;
      break;
    }
    if (!delegate) { const grant = delegates.find(g => matches(stat, g.pid, g.startTime)); if (grant) delegate = { grant: grant.id, pid: grant.pid, until: grant.until }; }
    if (!unrecordedAgent && AGENT_COMMANDS.has(stat.comm)) unrecordedAgent = stat;
    if (stat.pid === 1 || stat.ppid === 0) { complete = true; break; }
    if (stat.ppid === stat.pid) break;
    current = stat.ppid;
  }
  if (found) {
    const { row, via } = found;
    if (claim && claim !== row.member) return { kind: "refused", reason: "member_mismatch", claimed: claim, member: row.member, chain };
    if (token && row.tokenHash && tokenHash(token) !== row.tokenHash) return { kind: "refused", reason: "token_mismatch", member: row.member, chain };
    return { kind: "member", member: row.member, role: row.role, via, legacyLead: row.role === "legacy_lead", chain, ...(delegate ? { delegate } : {}) };
  }
  if (claim || token) return { kind: "refused", reason: "unproven_claim", claimed: claim, chain };
  if (unrecordedAgent) return { kind: "unknown", reason: "unrecorded_agent", agentPid: unrecordedAgent.pid, comm: unrecordedAgent.comm, chain, ...(delegate ? { delegate } : {}) };
  if (!complete) return { kind: "unknown", reason: "ancestry_unreadable", chain };
  return { kind: "owner", chain };
}

/** The legacy lead's member id: the implicit parent Pi, one per Pi conversation. */
export const legacyLeadId = sessionId => `legacy:${sessionId}`;

/** The caller of this process, resolved against the registry's recorded member processes. */
export function callerOf(db, { pid = process.pid, env = process.env, readStat = procStat } = {}) {
  return resolveCaller({ pid, readStat, members: memberProcesses(db), env, delegates: activeApprovers(db) });
}

/**
 * Record the process a member was just launched as, from Herdr's `pane process-info`: the agent
 * (the one foreground process that is not the pane's shell, preferring one named after the agent
 * kind) and the pane's shell. Best effort: any failure records nothing and never fails a launch.
 */
export async function recordLaunchProcess(herdr, db, member, paneId, kind, { readStat = procStat } = {}) {
  try {
    const { process_info: info } = await herdr.json(["pane", "process-info", "--pane", paneId]);
    if (info?.pane_id !== paneId) return null;
    const valid = pid => Number.isInteger(pid) && pid > 0;
    const shellPid = valid(info.shell_pid) ? info.shell_pid : null;
    const foreground = (Array.isArray(info.foreground_processes) ? info.foreground_processes : []).filter(p => valid(p?.pid) && p.pid !== shellPid);
    const agent = foreground.find(p => p.name === kind) ?? (foreground.length === 1 ? foreground[0] : null);
    if (!agent && !shellPid) return null;
    const row = { member: member.id, role: member.role ?? "member", pid: agent?.pid ?? null, startTime: agent ? readStat(agent.pid)?.start ?? null : null,
      shellPid, shellStart: shellPid ? readStat(shellPid)?.start ?? null : null, terminal: member.terminalId ?? null };
    recordProcess(db, row);
    return row;
  } catch { return null; }
}

/**
 * Record the Pi this extension runs in (`pi-inbox.mjs`, at session start), by its own pid. A Pi
 * whose conversation is a worker's (a worker is launched with `--session-id <worker id>`) is that
 * worker; any other Pi is the implicit parent, the legacy lead, which keeps today's semantics.
 */
export function recordPiSelf(db, session, terminal, { pid = process.pid, shellPid = process.ppid, readStat = procStat } = {}) {
  const worker = db.prepare("SELECT json_extract(body, '$.role') AS role FROM workers WHERE id = ?").get(session.id);
  const row = worker
    // A worker's pane is its own: its shell names it too.
    ? { member: session.id, role: worker.role ?? "member", shellPid, shellStart: shellPid ? readStat(shellPid)?.start ?? null : null }
    // The parent's shell may outlive its Pi as the owner's own shell: only the Pi process names the legacy lead.
    : { member: legacyLeadId(session.id), role: "legacy_lead" };
  recordProcess(db, { ...row, pid, startTime: readStat(pid)?.start ?? null, session: session.id, terminal });
  return row.member;
}
