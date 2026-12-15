// Token budgets (herdgate-teams 02 §5 "ngân sách token", step 5): what each member spent, read from its
// own conversation by its driver (Pi's or Claude's `usage` rows; an estimate where none is written), and
// a workstream over its charter's `budget` paused by code — every member of the team stops taking new
// work at its next turn boundary, its Supervisor is woken at once and the owner alerted, once per charter.
// Everything here is a function of the registry and the transcript files; the controller records usage
// at each pump, and the watcher re-checks the budgets even when no member is active.
import { alert } from "./bus.mjs";
import { forEachLine } from "./recall.mjs";
import { chartersIn, membersOf, raiseEvent, setPaused } from "./tables.mjs";
import { levelAbove } from "./team.mjs";
import { alertOwner, OWNER } from "./teams-config.mjs";

const n = value => Number.isFinite(value) && value >= 0 ? value : 0;

/**
 * Tokens a Pi conversation spent: per assistant row, its `usage.totalTokens`, else input + output +
 * cacheRead + cacheWrite (what each request processed). `null` when the file has no usage at all.
 */
export function piTokensSpent(path) {
  if (!path) return null;
  let total = 0, seen = false;
  try {
    forEachLine(path, buffer => {
      if (!buffer.includes('"usage"')) return;
      let row;
      try { row = JSON.parse(buffer.toString("utf8")); } catch { return; }
      const msg = row?.type === "message" ? row.message : null;
      if (msg?.role !== "assistant" || !msg.usage || typeof msg.usage !== "object") return;
      const u = msg.usage;
      total += Number.isFinite(u.totalTokens) && u.totalTokens >= 0 ? u.totalTokens : n(u.input) + n(u.output) + n(u.cacheRead) + n(u.cacheWrite);
      seen = true;
    });
  } catch { return null; }
  return seen ? total : null;
}

/**
 * Tokens a Claude conversation spent: per assistant message (rows of one message id counted once), input +
 * output + cache creation + cache read. `null` without usage.
 */
export function claudeTokensSpent(path) {
  if (!path) return null;
  const byMessage = new Map();
  try {
    forEachLine(path, buffer => {
      if (!buffer.includes('"usage"')) return;
      let row;
      try { row = JSON.parse(buffer.toString("utf8")); } catch { return; }
      const msg = row?.type === "assistant" ? row.message : null;
      if (!msg?.usage || typeof msg.usage !== "object" || msg.model === "<synthetic>") return;
      const u = msg.usage;
      byMessage.set(msg.id ?? `${byMessage.size}`, n(u.input_tokens) + n(u.output_tokens) + n(u.cache_creation_input_tokens) + n(u.cache_read_input_tokens));
    });
  } catch { return null; }
  return byMessage.size ? [...byMessage.values()].reduce((a, b) => a + b, 0) : null;
}

/**
 * Record what `member` spent in its conversation `source` (a transcript path): a new source (a session
 * handoff, a relaunch) carries the previous one's total forward, so a member's total only grows.
 */
export function recordUsage(db, member, { tokens, estimated = false, source = null, now = Date.now() }) {
  if (!Number.isFinite(tokens) || tokens < 0) return null;
  const row = db.prepare("SELECT tokens, carried, source FROM member_usage WHERE member = ?").get(member);
  const carried = row ? (row.source !== source && row.source ? row.carried + row.tokens : row.carried) : 0;
  const kept = row && row.source === source ? Math.max(row.tokens, Math.floor(tokens)) : Math.floor(tokens);
  db.prepare(`INSERT INTO member_usage (member, tokens, carried, estimated, source, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(member) DO UPDATE SET tokens = excluded.tokens, carried = excluded.carried, estimated = excluded.estimated, source = excluded.source, updated_at = excluded.updated_at`)
    .run(member, kept, carried, estimated ? 1 : 0, source, now);
  return carried + kept;
}

/** A member's recorded total: `{ tokens, estimated }` (0 when nothing was recorded). */
export function usageOf(db, member) {
  const row = db.prepare("SELECT tokens, carried, estimated FROM member_usage WHERE member = ?").get(member);
  return row ? { tokens: row.tokens + row.carried, estimated: row.estimated === 1 } : { tokens: 0, estimated: false };
}

/**
 * The tokens a charter's `budget` allows: a number, `"200000"`, `"200k"`, `"1.5m"` (optionally followed by
 * `tokens`), or `{ tokens: … }` in a JSON charter. `null` when the budget names no token count.
 */
export function budgetTokens(budget) {
  if (budget === null || budget === undefined) return null;
  if (typeof budget === "number") return budget > 0 ? Math.floor(budget) : null;
  if (typeof budget === "object") return budgetTokens(budget.tokens ?? null);
  const match = /^\s*(\d+(?:\.\d+)?)\s*([km]?)\s*(?:tokens?)?\s*$/i.exec(String(budget));
  if (!match) return null;
  const value = Math.round(Number(match[1]) * ({ k: 1_000, m: 1_000_000 }[match[2].toLowerCase()] ?? 1));
  return value > 0 ? value : null;
}

/** What a team spent, every member of every generation counted: `{ used, estimated, limit, over }`. */
export function teamUsage(db, team, charter = null) {
  let used = 0, estimated = false;
  for (const member of membersOf(db, { team })) {
    const u = usageOf(db, member.member);
    used += u.tokens;
    estimated ||= u.estimated;
  }
  const limit = budgetTokens(charter?.charter?.budget ?? null);
  return { used, estimated, limit, over: limit !== null && used > limit };
}

/**
 * Teams over their charter's budget (02 §5): once per charter, every member not retired is paused (it
 * finishes its turn, then takes no new work; the owner resumes with control <member> resume), the level
 * above the Lead — its Supervisor, woken at once by the alert — and the owner are told. Returns the teams paused now.
 */
export function checkBudgets(db, { now = Date.now() } = {}) {
  const paused = [];
  for (const charter of chartersIn(db, ["active", "accepted"])) {
    const usage = teamUsage(db, charter.team, charter);
    if (!usage.over) continue;
    if (!raiseEvent(db, { kind: "budget", subject: charter.team, epoch: charter.id, payload: usage, now })) continue;
    const members = membersOf(db, { team: charter.team }).filter(m => m.state !== "retired");
    for (const member of members) setPaused(db, member.member, true);
    paused.push(charter.team);
    const text = `Workstream ${charter.team} spent ${usage.used} tokens${usage.estimated ? " (partly estimated)" : ""}, over its charter's budget of ${usage.limit}: its ${members.length} member(s) are paused (each finishes its turn, then takes no new work). Resume with herdgate agents control <member> resume, or close the workstream.`;
    const lead = members.find(m => m.role === "lead");
    const above = lead ? levelAbove(db, lead.member) : OWNER;
    if (above && above !== OWNER) alert(db, { to: above, about: `budget:${charter.team}`, epoch: charter.id, body: text, now });
    alertOwner(db, { subject: `budget:${charter.team}`, epoch: charter.id, reason: `Workstream ${charter.team} is over its token budget`, detail: text, now });
  }
  return paused;
}
