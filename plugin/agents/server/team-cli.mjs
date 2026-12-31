// The team commands of `herdgate agents` (herdgate-teams 03 §3, 02 §3, §10): config, approvals,
// lead, and the Bus verbs. Every decision is taken here from the actor (`team.actorOf`, from process
// ancestry) and the registry; nothing in a message, a brief or the environment grants anything.
// The caller (delegate.mjs) supplies the actor and the controller, so every rule is testable in-process.
import { alert, answerQuestion, claim, messagesOf, prove, send, waitAnswer } from "./bus.mjs";
import { createCharter } from "./charter.mjs";
import { piDriver } from "./driver.mjs";
import { runNow } from "./runner.mjs";
import { approvalByCode, confirmLocked, consumeCode, issueCode, listApprovals, recordApprovalResult, recordConfirmFailure } from "./tables.mjs";
import { charterOfTeam, memberByName, decideApproval, findLesson, getApproval, getMember, getMessage, getTurn, lessons, markExecuted, membersOf, notesOf, requestApproval, setCharterState, taskOfMember, tasksOf, turnsOf, updateTask } from "./tables.mjs";
import { usageOf } from "./budget.mjs";
import { COMMAND_CLASS, agentPane, authorize, canCreatePeer, canRead, canSend, levelAbove, resolveTarget } from "./team.mjs";
import { addNote, clean, contradictLesson, dropLessonsOf, dropNote, lessonHash, mayRead, promoteLesson, proposeTurnLesson, search, teamDecision, triageLesson, triager } from "./memory.mjs";
import { boardOf, boardText, withGit } from "./team-board.mjs";
import { APPROVER_FOREVER, activeApprovers, grantApprover, moveLesson, pidAlive, revokeApprovers } from "./tables.mjs";
import { procStat } from "./identity.mjs";
import { sealStore } from "./memory.mjs";
import { fillNextSteps } from "./session-handoff.mjs";
import { workstreamGate } from "./team-flow.mjs";
import { branchesOf, commitOf } from "./team-git.mjs";
import { getKey, loadTeams, modelFitsKind, OWNER, saveTeams, setKey, THINKING } from "./teams-config.mjs";
import { MODEL } from "./config.mjs";
import { approvalsDecided, criticalText, digest as supervisorDigest, leadGate, ledger as supervisorLedger, mergeLessons, reportLead } from "./supervisor.mjs";

export const TEAM_COMMANDS = new Set(["supervisor", "team", "note", "lesson", "lessons", "contradicts", "search", "charter", "tasks", "integrate", "merge-main", "lead", "ask", "answer", "inform", "alert", "steer", "control", "decision", "resolve", "config", "approvals", "approve", "reject", "approver", "messages", "handoff-fill"]);
/** Commands that work with teams off: the switch itself, and the owner's confirmations. */
const ALWAYS = new Set(["config", "approvals", "approve", "reject", "approver"]);
const CONTROL_ACTIONS = new Set(["pause", "resume", "interrupt", "stop"]);
const MSG_ID = /^[0-9a-f]{12}$/;

export const TEAM_USAGE = `Teams (herdgate-teams; off unless teams.json enabled is true):
  charter --name <team> <text | @file | ->   Store a workstream's charter (owner only): frontmatter goal, scope, out_of_scope, done_when, test [, shared, after, critical, budget, base]
  lead --name <n> [--charter <id>] [--kind pi|claude|codex|agy] [brief | @file | -]   Start the team's Lead from its charter (owner only): a long-lived agent on team/<n>/work; without a brief it opens and waits for its first prompt
  handoff --task <t> --scope <glob> [--contracts <path>] [--inputs <path>] [--after <t>] [--test <name>] "<brief>"   (a Lead) a Peer's task, its branch from team/<lead>/int; --inputs: files on int its Peer reads first
  verdict <member> accept|reject [--reason "<why>"] [--override "<why>"]   (its owner) accept merges a Peer's task into int and retires it; a Lead's runs the workstream gate
  tasks [<lead>] [--usage]            A Lead's tasks: state, branch, gate; --usage adds each task's inputs and its Peer's turns and tokens (the owner's measurement)
  integrate [<lead>]                  Merge the Lead's work branch into its int (code merges; nothing checked out)
  merge-main [<lead>] --evidence <file|commit> …   After the charter's order and the workstream gate, int into main; a checked-out main is never moved but by policy ff-if-clean
  ask <to> "<question>" [--no-wait]   Ask owner|lead|<member>; waits briefly for the answer, else prints pending <msg-id>
  answer <msg-id> "<text>"            Answer a question addressed to you (the owner may answer any)
  inform|alert|steer|decision <to> "<text>"   Message a member of your team, in the direction 03 §3.2 allows
  control <to> pause|resume|interrupt|stop ["<steer>"]   Control your own Peer (owner: any member)
  resolve <turn-id> ["<text>"]        Unfreeze a REOPEN_REQUEST turn of your own Peer
  messages [-a]                       Messages to you (the owner's are marked read when shown)
  config get [key] | config set <key> <value>   <state>/teams.json; set needs approve from your own shell; approvals auto runs a privileged command from an agent pane at once, recorded
  approvals [--all] [--json] | approve <id> | reject <id>   Pending confirmations; only the owner decides, from a shell
  approver grant --pid <pid> [--hours 1-24 | --always] | approver revoke [--pid <pid>] | approver list   Lend approve/reject to one agent process, for a while or until revoked; owner only
  approvals code <id>                 (owner only) a one-time code for /herd confirm <code> in an agent pane; never shown to an agent
  team [<name>] [--json]              The team board: members, states, last reports, tasks, questions, gate, locks, approvals, budget
  note ["<text>"] [--drop <id>]       (a Lead) your own notes, at most 3k characters in all; over the cap is refused
  lesson W|B|O "<text>" --evidence <file:line|commit|turn:id> [--scope task|team|project] [--confidence 0-1]
                                      Propose a lesson with this turn's result (at most 3 a turn)
  lessons [list|show <id>|keep <id>|propose <id>|drop <id>|approve <id>|retire <id>]
                                      Lessons: the Lead triages its Peers'; approve into the project is the owner's, confirmed
  contradicts <lesson> --evidence <file:line|commit>   The repository disagrees with a lesson (3 a day): it is demoted
  search <words>                      Decisions, lessons, notes and messages you may read
  handoff-fill "<next steps>"         (a member being handed off to a new session) the one field you write: what your next session does first, at most 600 characters
  supervisor --name <n> [--kind pi|claude|codex|agy] [--quota N] ["<goal>" | @file]   (owner only, approved first) a read-only Supervisor above the Leads it creates
  supervisor ledger|digest [<name>]   The Supervisor's S ledger (itself, or the owner), or the owner's digest made from it
  lessons merge [<keep> <drop> …]     (the Supervisor, or the owner) merge proposed lessons into one; without ids, drop exact duplicates`;

const fail = (message, extra = {}) => ({ ok: false, error: message, output: message, ...extra });
/** Why a start failed, for the text: each worker that did not launch, with the stage and the reason its row
 *  carries (the record has them either way; the text had only "did not start", found on real Herdr, 22/12). */
const launchWhy = result => (result.workers ?? [])
  .filter(w => ["launch_failed", "launch_uncertain"].includes(w.status) || w.errorDetail || w.error)
  .map(w => `${w.name ?? String(w.id).slice(0, 8)} ${w.status}${w.errorStage ? ` at ${w.errorStage}` : ""}${w.errorDetail ? ` — ${w.errorDetail}` : w.error ? ` — ${w.error}` : ""}`)
  .join("; ") || result.error || "";
/** An approval by its full ID or a unique prefix of at least 8 characters. */
function resolveApproval(db, ref) {
  if (typeof ref !== "string" || !/^[0-9a-f-]{8,36}$/.test(ref)) return null;
  const rows = db.prepare("SELECT id FROM approvals WHERE id LIKE ? LIMIT 2").all(`${ref}%`);
  return rows.length === 1 ? getApproval(db, rows[0].id) : null;
}
const line = message => `${message.msgId} ${message.state} ${message.kind}${message.meta?.label ? ` ${message.meta.label}` : ""} from ${message.from} to ${message.to} hop ${message.hop}${message.meta?.reason ? ` (${message.meta.reason})` : ""}`;

/** The team options of a `start` (advisor/committee/handoff) by `actor`, or `null` for the unchanged legacy path. Throws on depth. */
export function teamStart(actor, config, { scope = [], contracts = [], inputs = [], task = undefined, after = undefined, test = undefined } = {}) {
  if (!config.enabled) return null;
  // A Supervisor starts no worker of any kind (depth): only Leads, through lead.
  if (actor.kind === "supervisor") throw new Error(canCreatePeer(actor).reason);
  if (actor.kind !== "lead" && actor.kind !== "peer") return null;
  const allowed = canCreatePeer(actor);
  if (!allowed.ok) throw new Error(allowed.reason);
  return { lead: actor, config, scope, contracts, inputs, ...(task ? { task } : {}), ...(after?.length ? { after } : {}), ...(test ? { test } : {}) };
}

/** Whether a `verdict` is a team verdict: teams on, `accept|reject` on a team member. Else the legacy verdict runs, unchanged. */
export function isTeamVerdict(db, actor, config, positionals) {
  if (!config.enabled || positionals.length !== 2 || !["accept", "reject"].includes(positionals[1])) return false;
  const to = resolveTarget(db, actor, positionals[0] ?? "");
  return Boolean(to && to !== OWNER);
}

/**
 * Run one team command. `ctx`: `{ db, state, actor, control, now?, waitMs?, sleep?, clock? }`;
 * `control` is the controller (`control.team.*`), absent in pure registry tests.
 */
export async function teamCommand(command, positionals, options, ctx) {
  const { db, state, actor } = ctx;
  const loaded = loadTeams(db, state);
  const config = loaded.config;
  if (!ALWAYS.has(command) && !config.enabled) return fail("Teams are off. Owner: request `herdgate agents config set enabled true` inside Herdr TUI, then review `herdgate agents approvals` in your own shell. See `herdgate agents help expert`.");
  const sub = command === "config" ? `config_${positionals[0]}` : command === "lessons" ? `lessons_${positionals[0] ?? "list"}`
    : command === "approvals" && positionals[0] === "code" ? "approvals_code"
    : command === "supervisor" && ["ledger", "digest"].includes(positionals[0]) ? `supervisor_${positionals[0]}` : command.replace("-", "_");
  // `/herd` (herd.mjs) is typed into an agent's pane: whoever typed it, only a read runs there; anything
  // else waits for the owner's confirmation (02 §3), and a confirmation itself is never taken from a pane.
  // A privileged or create command a member may not run itself is still queued from /herd: if confirmed,
  // the owner runs it, so neither the owner's authority nor depth is lent to the member.
  const herd = ctx.via === "herd";
  let allowed = authorize(actor, sub);
  // Never a Supervisor, though: no member makes one, by /herd or otherwise.
  if (herd && allowed.decision === "refuse" && sub !== "supervisor" && ["privileged", "create"].includes(COMMAND_CLASS[sub]) && (actor.kind === "lead" || actor.kind === "peer")) allowed = { decision: "confirm" };
  if (allowed.decision === "refuse") return fail(`Refused: ${allowed.reason}`);
  if (herd && COMMAND_CLASS[sub] === "confirm") return fail("Refused: a confirmation is the owner's, from herdview or the owner's shell (/herd confirm <code> takes the code it shows)");
  // A Supervisor's Lead past its quota, and its critical charter, wait for the owner (02 §5): forced here, by code.
  if (actor.kind === "supervisor" && allowed.decision === "ok" && !herd) {
    if (sub === "lead") {
      const gate = leadGate(db, actor, options.name, { config });
      if (gate.error) return fail(`Refused: ${gate.error}`);
      if (gate.pend) return pend(db, actor, command, positionals, { ...options, under: actor.id }, () => beforePend(sub, positionals, options, config), { why: `a Supervisor's Lead ${gate.why}`, placement: ctx.control?.placement ?? null });
    }
    if (sub === "charter") {
      const why = criticalText(positionals.join(" "), config);
      if (why) return pend(db, actor, command, positionals, options, null, { why: `a Supervisor's charter: ${why}` });
    }
  }
  if (allowed.decision === "confirm" || (herd && COMMAND_CLASS[sub] !== "read")) {
    // Approving a lesson pins its exact text (04 §6): a text changed after the request is not covered.
    if (sub === "lessons_approve") {
      const lesson = findLesson(db, positionals[1]);
      if (!lesson) return fail(`No lesson ${positionals[1] ?? ""}`);
      if (lesson.state !== "proposed") return fail(`Lesson ${lesson.id.slice(0, 8)} is ${lesson.state}, not proposed`);
      positionals = ["approve", lesson.id, lessonHash(lesson)];
    }
    const asked = pend(db, actor, command, positionals, options, () => beforePend(sub, positionals, options, config), { herd, placement: ctx.control?.placement ?? null });
    // `approvals: "auto"` (teams.json, the owner's policy): the request is pinned and recorded exactly as above, then
    // confirmed at once by policy — `decided_via: auto` on the row says who decided. Not for /herd, whose relaxed
    // depth relies on the owner running the action; not for a Supervisor's quota or critical charter, which are guards.
    if (!asked.pending || herd || config.approvals !== "auto") return asked;
    const done = await confirmApproval(asked.approval, { via: "auto" }, { ...ctx, config, loaded });
    return { ...done, output: `${done.ok === false ? "" : "(approvals: auto) "}${done.output ?? ""}` };
  }
  return execute(command, positionals, options, { ...ctx, config, loaded });
}

function validateSet(config, [, key, value]) {
  if (!key || value === undefined) throw new Error("Use config set <key> <value>");
  setKey(config, key, value);
}

/** The team commands that start a member with a model (a Lead or a Supervisor): checked before the owner is asked. */
const TAKES_MODEL = new Set(["lead", "supervisor"]);

/**
 * What a command must satisfy before the owner is asked to confirm it. The launch checks the shape of --model and
 * --thinking itself (control.mjs); found on a real pane, `lead --model haiku` was approved by the owner and then
 * refused there — the owner had confirmed a command that could never run. Same regex, same levels, one step earlier.
 */
function beforePend(sub, positionals, options, config) {
  if (sub === "config_set") validateSet(config, positionals);
  if (TAKES_MODEL.has(sub)) {
    if (options.model !== undefined) {
      const kind = options.kind ?? "pi";
      // Always provider/model-id, and for a non-Pi kind a provider that kind runs (the same rule as control.mjs validModelFor).
      const ok = typeof options.model === "string" && options.model.length <= 200 && !/\s/.test(options.model) && MODEL.test(options.model) && (kind === "pi" || modelFitsKind(options.model, kind));
      if (!ok) throw new Error("Specify a model as provider/model-id");
    }
    if (options.thinking !== undefined && !THINKING.includes(options.thinking)) throw new Error("Specify a thinking level: off, minimal, low, medium, high, xhigh or max");
  }
}

/** A command that needs the owner's confirmation: an `approvals` row, pinned to the exact action. */
function pend(db, actor, command, positionals, options, check, { herd = false, why: reason = null, placement = null } = {}) {
  try { check?.(); } catch (error) { return fail(error.message); }
  // A start waits with the requester's pane pinned (part of the hashed action, set by code, never typed): once
  // confirmed it opens there, whoever confirmed it and from wherever (herdview, a shell outside Herdr).
  const placed = PLACED.has(command) && placement ? { placement } : {};
  const action = { command, args: positionals, options: { ...pickOptions(options), ...placed } };
  const who = actor.id ?? `${actor.kind}:${actor.reason ?? "?"}`;
  const id = requestApproval(db, { action, requestedBy: herd ? `herd:${who}` : who });
  const why = reason ?? (herd ? "typed with /herd in an agent pane" : actor.kind === "owner" ? "a privileged change" : "typed from an agent pane");
  // The code is never printed here: this output may land in an agent's pane or transcript.
  return { ok: true, pending: true, approval: id, action,
    output: `Needs the owner's confirmation (${why}): approve ${id.slice(0, 8)} in herdview, or herdgate agents approve ${id} from your own shell${herd ? ", or /herd confirm <code> with the code herdview shows" : ""}. Nothing ran yet.` };
}

/**
 * The owner's confirmation of a pending approval, by any channel: `cli` (approve from a shell),
 * `herdview`, or `code` (/herd confirm). The pinned action — and only it — runs now, as the owner;
 * its result is kept on the row, and the row ends `executed` (or stays `approved` when the action failed).
 */
export async function confirmApproval(id, { via = "cli", approve = true }, ctx) {
  const { db } = ctx;
  const now = ctx.now ?? Date.now();
  const row = id && getApproval(db, id);
  if (!row) return fail("Unknown approval; list them with approvals");
  if (row.state !== "pending") return fail(`${id} is already ${row.state}`);
  // A Lead waits on its workstream's charter: confirmed while that charter's own request is still pending, it would
  // run, fail "No charter", and be used up. It is refused before any decision instead, and stays pending.
  if (approve && row.action?.command === "lead") {
    const name = row.action.options?.name;
    const charter = name ? charterOfTeam(db, name) : null;
    const waiting = name && (!charter || charter.state === "merged")
      ? listApprovals(db, { now }).find(other => other.id !== id && other.action?.command === "charter" && other.action.options?.name === name)
      : null;
    if (waiting) return fail(`The Lead of ${name} starts from its charter, still waiting: approve ${waiting.id.slice(0, 8)} (charter ${name}) first. ${id.slice(0, 8)} stays pending.`, { state: "pending", approval: id });
    // Nor while that workstream's Lead is still live (found on real panes: two such Leads were spent on
    // "already has a live Lead"). The same Lead asked again from its charter is idempotent and goes through.
    const taken = name ? memberByName(db, name) : null;
    const same = row.action.options?.charter && charter?.id === row.action.options.charter;
    if (taken?.role === "lead" && !same) {
      let status = null;
      try { status = JSON.parse(db.prepare("SELECT body FROM workers WHERE id = ?").get(taken.member)?.body ?? "null")?.status ?? null; } catch { /* unreadable: not live */ }
      if (status && !["gone", "exited", "closed"].includes(status))
        return fail(`The Lead of ${name} (${taken.member.slice(0, 8)}) is still live: close it first (its pane, or close ${taken.member.slice(0, 8)} from its parent), then approve ${id.slice(0, 8)} again. ${id.slice(0, 8)} stays pending.`, { state: "pending", approval: id });
    }
  }
  let decided;
  try { decided = decideApproval(db, id, { approve, action: row.action, by: OWNER, via, now }); } catch (error) { return fail(error.message); }
  if (!approve || decided !== "approved") {
    // A Supervisor whose request was rejected or expired hears it at once (step 5).
    approvalsDecided(db, { now });
    return { ok: decided === "rejected" || decided === "approved", state: decided, approval: id, output: `${id} ${decided}` };
  }
  const action = row.action;
  const config = ctx.config ?? loadTeams(db, ctx.state).config;
  const loaded = ctx.loaded ?? loadTeams(db, ctx.state);
  const { placement, ...options } = action.options ?? {};
  const control = placement && ctx.control?.at ? ctx.control.at(placement) : ctx.control;
  let result;
  try {
    result = await execute(action.command, action.args, options, { ...ctx, control, config, loaded, actor: { kind: "owner", id: OWNER } });
  } catch (error) {
    // A thrown action is a failed one: its reason is kept on the row, which stays `approved`.
    result = fail(error instanceof Error ? error.message : String(error));
  }
  recordApprovalResult(db, id, { ok: result.ok !== false, output: String(result.output ?? "").slice(0, 2000) });
  if (result.ok !== false) markExecuted(db, id, now);
  return { ...result, approval: id, state: result.ok !== false ? "executed" : "approved", output: `${id} approved: ${result.output}` };
}

/**
 * `/herd confirm <code>`: the code herdview showed the owner for one pending approval. A wrong code is
 * counted (5 an hour lock confirmation by code for the hour); a right one is used once, then the pinned
 * action runs as the owner's confirmation via `code`. Nothing about the code is ever printed back.
 */
export async function confirmByCode(code, ctx) {
  const { db, actor } = ctx;
  const now = ctx.now ?? Date.now();
  if (confirmLocked(db, now)) return fail("Refused: too many wrong codes in the last hour; confirm in herdview or from your own shell");
  const row = approvalByCode(db, code, now);
  if (!row) {
    recordConfirmFailure(db, actor?.id ?? actor?.kind ?? "?", now);
    return fail("No pending approval has that code (or it expired); ask herdview for a new one");
  }
  consumeCode(db, row.id);
  return confirmApproval(row.id, { via: "code" }, ctx);
}
const PLACED = new Set(["lead", "supervisor"]);
const pickOptions = options => Object.fromEntries(["no-wait", "all", "kind", "name", "model", "thinking", "charter", "reason", "override", "evidence", "scope", "confidence", "drop", "quota", "under"].filter(key => options?.[key] !== undefined).map(key => [key, options[key]]));

async function execute(command, positionals, options, ctx) {
  const { db, actor, config } = ctx;
  const now = ctx.now ?? Date.now();
  if (command === "config") {
    const [verb, key, value] = positionals;
    if (verb === "get") {
      const shown = getKey(config, key);
      if (key && shown === undefined) return fail(`No key ${key}`);
      return { ok: true, source: ctx.loaded.source, value: shown ?? null, output: `${JSON.stringify(shown ?? null, null, 2)}${ctx.loaded.source === "kept" ? "\n(teams.json was changed by hand; the last approved copy is in force)" : ""}` };
    }
    if (verb === "set") {
      const next = setKey(config, key, value);
      saveTeams(db, ctx.state, next, { by: actor.id ?? OWNER, now });
      return { ok: true, key, value: getKey(next, key), output: `teams.json ${key} = ${JSON.stringify(getKey(next, key))}` };
    }
    return fail("Use config get [key] or config set <key> <value>");
  }
  if (command === "approvals" && positionals[0] === "code") {
    // Owner only (authorize: confirm class). The code goes to the owner's channel and nowhere else.
    const row = resolveApproval(db, positionals[1]);
    if (!row) return fail("Unknown approval; list them with approvals");
    try {
      const issued = issueCode(db, row.id, { now });
      return { ok: true, approval: row.id, code: issued.code, expiresAt: issued.expiresAt, output: `${issued.code} (confirms ${row.id.slice(0, 8)} with /herd confirm ${issued.code}; one use, until ${new Date(issued.expiresAt).toISOString()})` };
    } catch (error) { return fail(error.message); }
  }
  if (command === "approvals") {
    if (positionals.length) return fail("Use approvals [--all] [--json] or approvals code <id>");
    const rows = listApprovals(db, { all: Boolean(options.all), now });
    // The stable shape herdview reads (team-cli.d.mts ApprovalsView); never a code.
    const view = { version: 1, approvals: rows };
    return { ok: true, approvals: rows, view, output: rows.length ? rows.map(row => `${row.id} ${row.state} ${row.requestedBy}: ${JSON.stringify(row.action)}`).join("\n") : options.all ? "No approval on record" : "No approval is waiting" };
  }
  if (command === "approve" || command === "reject") {
    const row = resolveApproval(db, positionals[0]);
    return confirmApproval(row?.id ?? positionals[0], { via: actor.kind === "owner" ? (ctx.via === "herdview" ? "herdview" : "cli") : "delegate", approve: command === "approve" }, { ...ctx, now });
  }
  if (command === "charter") {
    const team = options.name;
    if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(team ?? "")) return fail("Name the workstream with --name <team>: lowercase letters, digits and dashes");
    const text = positionals.join(" ").trim();
    if (!text) return fail("Give the charter: text, @file or - (frontmatter goal, scope, out_of_scope, done_when, test)");
    let made;
    try { made = createCharter(db, { team, text, config, by: actor.id ?? OWNER, now }); } catch (error) { return fail(error.message); }
    return { ok: true, ...made, output: `${made.created ? "charter" : "unchanged charter"} ${made.id} for ${team}: scope ${made.charter.scope.join(", ")}; test ${made.charter.test}${made.charter.after?.length ? `; after ${made.charter.after.join(", ")}` : ""}` };
  }
  if (command === "tasks") {
    const lead = leadOf(db, actor, positionals[0], { supervisor: true });
    if (lead.error) return fail(lead.error);
    const rows = tasksOf(db, lead.member);
    // --usage (the owner's measurement of 03 §4.2 inputs, ticket 03 follow-up): each task's inputs, and its Peer's turns and tokens so far.
    const usage = options.usage === true ? task => `${task.inputs.length ? ` inputs: ${task.inputs.join(", ")}` : ""}${task.member ? ` · turns ${turnsOf(db, task.member).length} · tokens ${usageOf(db, task.member).tokens}` : ""}` : () => "";
    return { ok: true, tasks: rows, output: rows.length ? rows.map(task => `${task.task} ${task.state}${task.member ? ` ${getMember(db, task.member)?.name ?? task.member.slice(0, 8)}` : ""}${task.branch ? ` ${task.branch}` : ""} scope ${task.scope.join(", ")}${task.after.length ? ` after ${task.after.join(", ")}` : ""}${usage(task)}${task.gate && !task.gate.ok ? `\n  gate: ${task.gate.reasons.join("; ")}` : ""}${task.note ? `\n  ${task.note}` : ""}`).join("\n") : `${lead.name} has no task` };
  }
  if (command === "verdict") return verdict(positionals, options, { ...ctx, now });
  if (["team", "note", "lesson", "lessons", "contradicts", "search"].includes(command)) return memoryCommand(command, positionals, options, { ...ctx, now });
  if (command === "approver") {
    // Lent by the owner alone, from a shell no agent runs in: a delegate does not pass it on.
    if (actor.kind !== "owner") return fail("Refused: only the owner lends approve/reject, from a shell no agent runs in");
    const verb = positionals[0] ?? "list";
    if (verb === "list") {
      const rows = activeApprovers(db, now);
      return { ok: true, approvers: rows, output: rows.length ? rows.map(g => `pid ${g.pid} (${g.comm ?? "?"}) ${g.forever ? "until revoked" : `until ${new Date(g.until).toISOString()}`}${pidAlive(g.pid) ? "" : " · process gone"}`).join("\n") : "No approver" };
    }
    if (verb === "revoke") {
      const n = revokeApprovers(db, { pid: options.pid ? Number(options.pid) : null, now });
      return { ok: true, revoked: n, output: `revoked ${n} approver grant(s)` };
    }
    if (verb !== "grant") return fail("Use approver grant --pid <pid> [--hours 1-24 | --always] | revoke [--pid <pid>] | list");
    const pid = Number(options.pid);
    const hours = options.hours === undefined ? 4 : Number(options.hours);
    if (!Number.isInteger(pid) || pid <= 1) return fail("Name the process: --pid <pid> (the agent's own process)");
    if (options.always === true && options.hours !== undefined) return fail("--always or --hours, not both");
    if (options.always !== true && !(hours > 0 && hours <= 24)) return fail("--hours is from 1 to 24");
    const stat = (ctx.readStat ?? procStat)(pid);
    if (!stat) return fail(`No process ${pid}`);
    // `--always` (the owner's word, 2026-12-21: "not only five hours"): no end time; still bound to the process's start time, and `revoke` ends it.
    const until = options.always === true ? APPROVER_FOREVER : now + hours * 3_600_000;
    const id = grantApprover(db, { pid, startTime: stat.start, comm: stat.comm, until, now });
    return { ok: true, grant: id, output: `pid ${pid} (${stat.comm}) approves and rejects as the owner ${options.always === true ? "until approver revoke ends it" : `until ${new Date(until).toISOString()}; approver revoke ends it`}` };
  }
  if (command === "integrate") {
    const lead = leadOf(db, actor, positionals[0]);
    if (lead.error) return fail(lead.error);
    if (!lead.repo) return fail(`${lead.name} works outside a Git repository: nothing to integrate`);
    const b = branchesOf(lead.team);
    const [work, int] = await Promise.all([commitOf(lead.repo, `refs/heads/${b.work}`), commitOf(lead.repo, `refs/heads/${b.int}`)]);
    if (!work || !int) return fail(`${b.work} or ${b.int} is missing`);
    const result = await runNow(db, { kind: "merge", subject: `${lead.member}:integrate`, epoch: `${work}:${int}`, payload: { op: "integrate", lead: lead.member } }, { state: ctx.state, holder: `cli:${process.pid}` });
    return result.ok ? { ...result, output: `integrate ${b.work} into ${b.int}: ${result.kind}${result.commit ? ` ${result.commit.slice(0, 12)}` : ""}` }
      : fail(`integrate refused: ${result.reason}${result.conflicts?.length ? ` in ${result.conflicts.join(", ")}` : ""}${result.detail ? ` (${result.detail})` : ""}`, { result });
  }
  if (command === "merge-main") {
    const lead = leadOf(db, actor, positionals[0]);
    if (lead.error) return fail(lead.error);
    if (!lead.repo) return fail(`${lead.name} works outside a Git repository: nothing to merge`);
    const charter = charterOfTeam(db, lead.team);
    // The Lead merges once its workstream is accepted (03 §3.7); the owner may merge at any time.
    if (actor.kind !== "owner" && charter?.state !== "accepted") return fail(`merge-main waits for the owner to accept workstream ${lead.team} (verdict ${lead.name} accept); its charter is ${charter?.state ?? "missing"}`);
    const evidence = [options.evidence ?? []].flat().filter(Boolean);
    const b = branchesOf(lead.team);
    const [int, main] = await Promise.all([commitOf(lead.repo, `refs/heads/${b.int}`), commitOf(lead.repo, "refs/heads/main")]);
    const result = await runNow(db, { kind: "merge", subject: `${lead.member}:main`, epoch: `${int}:${main}:${evidence.join(",")}`, payload: { op: "main", lead: lead.member, evidence } }, { state: ctx.state, holder: `cli:${process.pid}` });
    if (!result.ok) return fail(`merge-main refused: ${result.reason}${result.detail ? ` — ${result.detail}` : ""}${result.reasons?.length ? `\n  ${result.reasons.join("\n  ")}` : ""}`, { result });
    return { ...result, output: result.merged ? `${b.int} is in main (${result.kind}${result.commit ? ` ${result.commit.slice(0, 12)}` : ""})` : `merged commit ${result.commit?.slice(0, 12)} waits for the owner: ${result.production?.why ?? "main is checked out"}` };
  }
  if (command === "supervisor") {
    const [verb, ref] = positionals;
    if (verb === "ledger" || verb === "digest") {
      // The Supervisor reads its own; the owner any (by name, or the only live one).
      const sup = actor.kind === "supervisor" ? getMember(db, actor.id)
        : actor.kind === "owner" ? (ref ? resolveTarget(db, actor, ref) : membersOf(db, { role: "supervisor" }).filter(m => m.state === "active").at(-1)) : null;
      if (actor.kind !== "supervisor" && actor.kind !== "owner") return fail("Refused: the S ledger is the Supervisor's and the owner's");
      if (!sup || sup === OWNER || sup.role !== "supervisor") return fail(`No Supervisor ${ref ?? ""}`.trim());
      const made = verb === "ledger" ? supervisorLedger(db, sup.member, { config, now }) : supervisorDigest(db, sup.member, { config, now });
      return { ok: true, [verb]: made, output: made.text };
    }
    if (!ctx.control) return fail("supervisor needs a Herdr session");
    const name = options.name;
    const quota = options.quota === undefined ? null : Number(options.quota);
    if (quota !== null && !(Number.isInteger(quota) && quota >= 1 && quota <= 64)) return fail("--quota is a whole number of Leads from 1 to 64");
    const goal = positionals.length ? positionals.join(" ").trim() : null;
    try {
      const result = await ctx.control.team.supervisor(name, goal, { kind: options.kind, model: options.model, thinking: options.thinking, quota });
      return { ...result, output: result.already ? `Supervisor ${name} is already running` : result.ok ? `Supervisor ${name} started (${(result.workers ?? []).map(w => w.id.slice(0, 8)).join(" ")})${result.reattached ? `; ${result.reattached.leads} Lead(s) taken back` : ""}` : `Supervisor ${name} did not start${launchWhy(result) ? `: ${launchWhy(result)}` : ""}` };
    } catch (error) { return fail(error.message); }
  }
  if (command === "lead") {
    if (!ctx.control) return fail("lead needs a Herdr session");
    const name = options.name;
    const brief = positionals.length ? positionals.join(" ") : options.brief ?? null;
    // A Supervisor's Lead answers to it; so does one the owner approved for it past its quota (`under`, set by code when queued).
    const under = actor.kind === "supervisor" ? actor.id : actor.kind === "owner" && options.under ? options.under : null;
    if (under && getMember(db, under)?.role !== "supervisor") return fail(`No Supervisor ${under}`);
    const result = await ctx.control.team.lead(name, brief, { kind: options.kind, model: options.model, thinking: options.thinking, charter: options.charter, ...(under ? { owner: under } : {}), chooser: ctx.actor.kind === "supervisor" ? "supervisor" : OWNER });
    if (under && result.ok && !result.already && result.workers?.[0]) reportLead(db, { supervisor: under, lead: result.workers[0].id, config, now });
    return { ...result, output: result.ok ? `Lead ${name} started (${(result.workers ?? []).map(w => w.id.slice(0, 8)).join(" ")})` : `Lead ${name} did not start${launchWhy(result) ? `: ${launchWhy(result)}` : ""}` };
  }
  if (command === "messages") {
    const me = actor.kind === "owner" ? OWNER : actor.id;
    if (!me) return fail("Messages are for team members and the owner");
    const rows = messagesOf(db, me, { all: Boolean(options.all || options.a) });
    // Shown to the owner in its own shell: that is the delivery, and its proof.
    if (actor.kind === "owner") {
      const fresh = rows.filter(message => message.state === "queued").map(message => message.msgId);
      for (const id of claim(db, fresh, { now, config })) prove(db, id, now);
    }
    return { ok: true, messages: rows, output: rows.length ? rows.map(message => `${line(message)}\n  ${String(message.body ?? "").split("\n").join("\n  ")}`).join("\n") : "No messages" };
  }
  if (command === "answer") {
    const [id, ...words] = positionals;
    const text = words.join(" ").trim();
    if (!MSG_ID.test(id ?? "") || !text) return fail('Use answer <msg-id> "<text>"');
    const question = getMessage(db, id);
    if (!question || question.kind !== "question") return fail("No such question");
    const me = actor.kind === "owner" ? OWNER : actor.id;
    // The recipient answers; the owner may answer any question, an expired one too (03 §3.3).
    if (actor.kind !== "owner" && question.to !== me) return fail("Refused: only the recipient of a question (or the owner) answers it");
    if (["rejected", "cancelled", "superseded"].includes(question.state)) return fail(`Question ${id} is ${question.state}`);
    const answer = answerQuestion(db, { question, from: actor, body: text, config, now });
    return answer ? { ok: true, answer, output: `answered ${id}: ${answer.msgId} ${answer.state}` } : fail("The asker no longer exists");
  }
  if (command === "handoff-fill") {
    // 04 §5.3: the agent's only field of its handoff package; everything else is code's.
    if (actor.kind !== "lead" && actor.kind !== "peer" && actor.kind !== "supervisor") return fail("Refused: only a team member being handed off fills its next_steps");
    try {
      const filled = fillNextSteps(db, { member: actor.id, text: positionals.join(" "), now });
      return { ok: true, handoff: filled.id, generation: filled.generation, output: `next_steps taken for generation ${filled.generation} (${filled.nextSteps.length} characters); stop here, the handoff goes on` };
    } catch (error) { return fail(error.message); }
  }
  if (command === "resolve") {
    const [turnId, ...words] = positionals;
    const turn = turnId && getTurn(db, turnId);
    if (!turn) return fail("No such turn");
    const member = getMember(db, turn.member);
    if (!member) return fail("Not a team member's turn");
    if (actor.kind !== "owner" && member.owner !== actor.id) return fail("Refused: only the member's own Lead (or the owner) resolves its turn");
    if (!turn.gate?.frozen) return fail(`Turn ${turnId} is not frozen`);
    const text = words.join(" ").trim();
    if (!text) return fail(`Give the decision: resolve ${turnId} "<what holds now>" (03 §3.3: a REOPEN_REQUEST is answered by a decision)`);
    db.prepare("UPDATE turns SET gate = ? WHERE id = ?").run(JSON.stringify({ ...turn.gate, frozen: false, resolvedBy: actor.id ?? OWNER, resolvedAt: now, decision: text }), turnId);
    const steer = send(db, { from: actor, to: member, kind: "decision", body: text, config, now, meta: { resolves: turnId } });
    if (steer.state !== "rejected") teamDecision(db, { team: member.team, text, by: actor.id ?? OWNER, source: steer.msgId, now });
    return { ok: true, resolved: turnId, ...(steer ? { message: steer } : {}), output: `resolved ${turnId}${steer ? `; ${line(steer)}` : ""}` };
  }
  // The Bus verbs: a recipient, and a direction the matrix allows.
  const [ref, ...rest] = positionals;
  const to = resolveTarget(db, actor, ref ?? "");
  if (!to) return fail(`No team member ${ref ?? "(none)"}`);
  const kind = command === "ask" ? "question" : command;
  const permitted = canSend(actor, to, kind, { ownerOf: id => getMember(db, id)?.owner ?? null });
  if (!permitted.ok) return fail(`Refused: ${permitted.reason}`);
  if (command === "control") {
    const [action, ...words] = rest;
    if (!CONTROL_ACTIONS.has(action)) return fail("Use control <to> pause|resume|interrupt|stop [\"<steer>\"]");
    if (to === OWNER) return fail("The owner is not controlled");
    // Recorded as a message and executed at once: control never waits in a queue (03 §3.4).
    const message = send(db, { from: actor, to, kind: "control", body: action, config, now });
    claim(db, [message.msgId], { now, config });
    prove(db, message.msgId, now);
    let effect = {};
    if (action === "pause" || action === "resume") db.prepare("UPDATE team_members SET paused = ? WHERE member = ?").run(action === "pause" ? 1 : 0, to.member);
    else if (!ctx.control) return fail(`${action} needs a Herdr session`);
    else if (action === "interrupt") effect = await ctx.control.team.interrupt(to.member);
    else effect = await ctx.control.team.stop(to.member);
    const text = words.join(" ").trim();
    const steer = text && action !== "stop" ? send(db, { from: actor, to, kind: "steer", body: text, config, now, causeMsgs: [] }) : null;
    return { ok: true, action, member: to.member, ...effect, ...(steer ? { steer } : {}), output: `${action} ${to.name ?? to.member}${steer ? `; steer ${steer.msgId} ${steer.state}` : ""}` };
  }
  const body = rest.join(" ").trim();
  if (!body) return fail(`Use ${command} <to> "<text>"`);
  if (command === "ask") {
    const waitMs = options["no-wait"] ? 0 : ctx.waitMs ?? piDriver.safeWaitMs;
    const question = send(db, { from: actor, to, kind: "question", body, blockingMs: waitMs, config, now });
    if (question.state === "rejected") return fail(`Refused: ${question.meta.reason} (${question.msgId})`, { message: question });
    if (!waitMs) return { ok: true, pending: question.msgId, message: question, output: `pending ${question.msgId} — the answer comes later as its own turn` };
    const target = to === OWNER ? null : to.member;
    const waited = await waitAnswer(db, question.msgId, { waitMs, pollMs: ctx.pollMs ?? 1_000, clock: ctx.clock, sleep: ctx.sleep,
      tick: async () => { if (target && ctx.control) await ctx.control.team.pump({ only: target }); } });
    if (waited.answered) return { ok: true, answered: true, question: question.msgId, answer: waited.answer, output: `answer ${waited.answer.msgId} to ${question.msgId}:\n${waited.answer.body}` };
    return { ok: true, pending: question.msgId, message: question, output: `pending ${question.msgId} — no answer within ${Math.round(waitMs / 1000)} s; it comes later as its own turn` };
  }
  // A decision is team knowledge (T): scanned before it is sent, and written by code from the message.
  if (command === "decision") { try { clean(body, "decision"); } catch (error) { return fail(error.message); } }
  const message = send(db, { from: actor, to, kind, body, config, now });
  if (command === "decision" && message.state !== "rejected") {
    teamDecision(db, { team: to === OWNER ? actor.team : to.team, text: body, by: actor.id ?? OWNER, source: message.msgId, now });
  }
  if (message.state === "rejected") return fail(`Refused: ${message.meta.reason} (${message.msgId})`, { message });
  return { ok: true, message, output: line(message) };
}

export { agentPane };

/** The Lead a command is about: the caller itself, or (the owner) the one named. */
function leadOf(db, actor, ref, { supervisor = false } = {}) {
  if (actor.kind === "lead" && (!ref || resolveTarget(db, actor, ref)?.member === actor.id)) return getMember(db, actor.id);
  if (actor.kind === "supervisor" && supervisor) {
    const lead = ref ? resolveTarget(db, actor, ref) : null;
    return lead && lead !== OWNER && lead.role === "lead" && lead.owner === actor.id ? lead : { error: `No Lead of yours ${ref ?? "(name one)"}` };
  }
  if (actor.kind !== "owner") return { error: "Refused: only a Lead (for itself) or the owner does this" };
  const lead = ref ? resolveTarget(db, actor, ref) : null;
  if (!lead || lead === OWNER || lead.role !== "lead") return { error: `No Lead ${ref ?? "(name one)"}` };
  return lead;
}

/**
 * `verdict <member> accept|reject` (03 §3.6, §4.3–§4.4), by the member's owner (its Lead for a Peer; the
 * owner for a Lead, while no Supervisor exists). A Peer's accept merges its task into int as a system
 * job (lock, compare-and-set), then retires it and starts the tasks waiting on it; `--override` skips a
 * failed or missing gate, logged and reported up. A Lead's accept runs the workstream gate.
 */
async function verdict([ref, decision], options, ctx) {
  const { db, actor, config, now } = ctx;
  const to = resolveTarget(db, actor, ref ?? "");
  if (!to || to === OWNER) return fail(`No team member ${ref ?? "(none)"}`);
  if (actor.kind !== "owner" && to.owner !== actor.id) return fail("Refused: only the member's own Lead (or the owner) gives its verdict");
  if (to.state === "retired") return fail(`${to.name ?? to.member} is already retired`);
  const reason = String(options.reason ?? "").trim();
  const override = typeof options.override === "string" && options.override.trim() ? options.override.trim() : null;
  const name = to.name ?? to.member.slice(0, 8);
  if (decision === "reject" && !reason) return fail(`Give the reason: verdict ${ref} reject --reason "<why>"`);
  if (to.role === "lead") {
    const charter = charterOfTeam(db, to.team);
    if (!charter) return fail(`${name} has no charter`);
    if (decision === "reject") {
      const steer = send(db, { from: actor, to, kind: "steer", body: `The workstream is not accepted: ${reason}`, config, now });
      return { ok: true, rejected: to.member, message: steer, output: `rejected workstream ${to.team}; ${name} was told why` };
    }
    const evidence = [options.evidence ?? []].flat().filter(Boolean);
    const gate = to.repo ? await workstreamGate(db, ctx.state, { lead: to.member, evidence }) : { ok: true, reasons: [] };
    if (!gate.ok && !override) return fail(`The workstream gate refused ${to.team}:\n  ${gate.reasons.join("\n  ")}`, { gate });
    setCharterState(db, charter.id, "accepted", { note: override ? `override: ${override}` : null, now });
    if (override) alert(db, { to: OWNER, about: `override:${charter.id}`, epoch: String(now), body: `Workstream ${to.team} accepted over its gate: ${override}. Gate: ${gate.reasons.join("; ")}` });
    send(db, { from: actor, to, kind: "inform", body: `Workstream ${to.team} accepted: merge it with merge-main --evidence <file|commit> when its order allows.`, config, now });
    return { ok: true, accepted: to.member, charter: charter.id, gate, output: `accepted workstream ${to.team} (${charter.id})${override ? " over its gate" : ""}` };
  }
  const task = taskOfMember(db, to.member);
  if (decision === "reject") {
    if (task) updateTask(db, task.lead, task.task, { state: "rejected", note: `rejected: ${reason}` }, { now });
    // A rejected result's lessons go with it (04 §6).
    dropLessonsOf(db, to.member, now);
    const retired = ctx.control ? await ctx.control.team.retire(to.member, { reason: `rejected: ${reason}` }) : null;
    return { ok: true, rejected: to.member, task: task?.task ?? null, retired, output: `rejected ${name}${task ? ` (task ${task.task})` : ""}: retired, its work kept in a snapshot${retired?.snapshot ? ` #${retired.snapshot}` : ""}` };
  }
  let merged = null;
  if (task?.branch) {
    const lead = getMember(db, task.lead);
    const b = branchesOf(lead.team);
    const [head, int] = await Promise.all([commitOf(lead.repo, `refs/heads/${task.branch}`), commitOf(lead.repo, `refs/heads/${b.int}`)]);
    merged = await runNow(db, { kind: "merge", subject: `${task.lead}:${task.task}`, epoch: `${head}:${int}${override ? ":override" : ""}`, payload: { op: "task", lead: task.lead, task: task.task, override } },
      { state: ctx.state, holder: `cli:${process.pid}` });
    if (!merged.ok) {
      // A gate not passed may be overridden, by the Lead's own judgment. A branch that moved after it passed may not
      // be asked for as if the gate had failed: the Peer was told to deliver again, and the gate runs there.
      const why = merged.reason === "gate" ? `task ${task.task} has not passed the gate${task.gate?.reasons?.length ? `: ${task.gate.reasons.join("; ")}` : ""} (accept --override "<why>" to merge anyway)`
        : merged.reason === "moved" ? merged.detail
        : `${merged.reason}${merged.conflicts?.length ? ` in ${merged.conflicts.join(", ")}` : ""}${merged.detail ? ` (${merged.detail})` : ""}`;
      return fail(`accept refused: ${why}`, { merged });
    }
    if (override) alert(db, { to: levelAbove(db, task.lead), about: `override:${task.lead}:${task.task}`, epoch: String(now), body: `${getMember(db, task.lead)?.name ?? "A Lead"} accepted task ${task.task} over its gate: ${override}` });
  } else if (task) {
    updateTask(db, task.lead, task.task, { state: "accepted", note: override ? `override: ${override}` : null }, { now });
  }
  const retired = ctx.control ? await ctx.control.team.retire(to.member, { reason: "accepted" }) : null;
  const released = task && ctx.control ? await ctx.control.team.release(task.lead) : [];
  return { ok: true, accepted: to.member, task: task?.task ?? null, merged, retired, released,
    output: `accepted ${name}${task ? ` (task ${task.task}${merged ? `, ${merged.kind} into int` : ""})` : ""}; retired${released.length ? `; started ${released.map(r => r.task).join(", ")}` : ""}` };
}

// ---- part (c): the board, memory and search (03 §5, 04) ----

const lessonLine = lesson => `${lesson.id.slice(0, 8)} ${lesson.state} ${lesson.kind}${lesson.confidence !== null ? ` (${lesson.confidence})` : ""} ${lesson.scope} · ${lesson.text.replace(/\s+/g, " ").slice(0, 120)} · evidence ${lesson.evidence}`;

/** The repository and commit a member's evidence is read at: a Peer's branch, a Lead's work branch. */
function evidenceAt(db, member) {
  if (!member?.repo) return { repo: null, commit: null };
  const lead = member.role === "lead" ? member : getMember(db, member.owner);
  const branch = member.role === "peer" ? member.branch : lead ? branchesOf(lead.team).work : null;
  return { repo: member.repo, commit: branch ? `refs/heads/${branch}` : "HEAD" };
}

/** Whether `ref` (a worker id prefix or a member name) names a team member `actor` may not read; the refusal, or null. */
export function recallRefusal(db, actor, ref) {
  if (actor.kind !== "lead" && actor.kind !== "peer") return null;
  const target = resolveTarget(db, actor, ref ?? "");
  if (!target || target === OWNER) return null;
  return canRead(db, actor, target.member) ? null : `Refused: ${target.name ?? target.member.slice(0, 8)} is in team ${target.team}; you read your own team only (04 §2)`;
}

async function memoryCommand(command, positionals, options, ctx) {
  const { db, actor, config, now } = ctx;
  const me = actor.kind === "owner" ? OWNER : actor.id;
  if (command === "team") {
    const workers = ctx.control?.team?.statuses ? ctx.control.team.statuses() : new Map();
    const name = positionals[0];
    if (name && actor.kind === "supervisor" && !(actor.teams ?? []).includes(name)) return fail(`Refused: ${name} is not a team of your Leads`);
    if (name && actor.kind !== "owner" && actor.kind !== "supervisor" && name !== actor.team) return fail(`Refused: you read your own team (${actor.team ?? "none"}) only`);
    const board = await withGit(db, boardOf(db, { actor, team: name ?? null, workers, config, now }), { now });
    if (name && !board.teams.length) return fail(`No team ${name}`);
    return { ok: true, board, output: boardText(board) };
  }
  if (command === "search") {
    try {
      const hits = search(db, actor, positionals.join(" "));
      return { ok: true, hits, output: hits.length ? hits.map(h => `${h.kind} ${String(h.id).slice(0, 12)}${h.team ? ` [${h.team}]` : ""}: ${String(h.text).replace(/\s+/g, " ").slice(0, 160)}`).join("\n") : "Nothing found" };
    } catch (error) { return fail(error.message); }
  }
  if (command === "note") {
    if (actor.kind !== "lead") return fail("Refused: notes are a Lead's own working memory (04 L); only a Lead writes its notes");
    try {
      if (options.drop) { const id = dropNote(db, { lead: actor.id, ref: options.drop, now }); return { ok: true, dropped: id, output: `dropped note ${id.slice(0, 8)}` }; }
      const text = positionals.join(" ").trim();
      if (!text) {
        const notes = notesOf(db, actor.id, now);
        return { ok: true, notes, output: notes.length ? notes.map(n => `${n.id.slice(0, 8)} ${n.text}`).join("\n") : "No notes" };
      }
      const added = addNote(db, { lead: actor.id, text, max: config.memory.note_max, now });
      return { ok: true, ...added, output: `note ${added.id.slice(0, 8)} (${added.used}/${added.max} characters)` };
    } catch (error) { return fail(error.message); }
  }
  if (command === "lesson") {
    if (actor.kind !== "lead" && actor.kind !== "peer") return fail("Refused: lessons come from team members, with a turn's result");
    const [kind, ...words] = positionals;
    const scope = [options.scope ?? []].flat()[0] ?? "task";
    if (!["task", "team", "project"].includes(scope)) return fail("A lesson's --scope is task, team or project");
    const confidence = options.confidence === undefined ? null : Number(options.confidence);
    try {
      const made = await proposeTurnLesson(db, { member: getMember(db, actor.id), kind: String(kind ?? "").toUpperCase(), text: words.join(" "), evidence: [options.evidence ?? []].flat()[0],
        scope, confidence, ...evidenceAt(db, getMember(db, actor.id)), now });
      return { ok: true, ...made, output: `lesson ${made.id.slice(0, 8)} goes with turn ${made.turn}'s result; your Lead triages it` };
    } catch (error) { return fail(error.message); }
  }
  if (command === "contradicts") {
    const lesson = findLesson(db, positionals[0]);
    if (!lesson) return fail(`No lesson ${positionals[0] ?? ""}`);
    if (!(lesson.state === "promoted" || mayRead(actor, { team: lesson.team }))) return fail("Refused: not a lesson you may read");
    const at = actor.kind === "owner" ? evidenceAt(db, lesson.sourceMember ? getMember(db, lesson.sourceMember) : null) : evidenceAt(db, getMember(db, actor.id));
    try {
      const done = await contradictLesson(db, { lesson, by: me, evidence: [options.evidence ?? []].flat()[0], ...at, now });
      return { ok: true, lesson: lesson.id, ...done, output: `lesson ${lesson.id.slice(0, 8)} contradicted: back to ${done.to}; the owner was told` };
    } catch (error) { return fail(error.message); }
  }
  // lessons
  const [verb = "list", ref, pinned] = positionals;
  const visible = lesson => lesson.state === "promoted" || mayRead(actor, { team: lesson.team });
  if (verb === "merge") {
    // 04 §6–§7: the Supervisor (or the owner) merges and dedupes proposed lessons; approving stays the owner's.
    if (actor.kind !== "supervisor" && actor.kind !== "owner") return fail("Refused: the Supervisor (or the owner) merges proposed lessons");
    const teams = actor.kind === "supervisor" ? actor.teams ?? [] : null;
    const ids = positionals.slice(1);
    try {
      const found = ids.map(id => { const l = findLesson(db, id); if (!l || !visible(l)) throw new Error(`No lesson ${id}`); return l; });
      const merged = mergeLessons(db, { by: me, teams, keep: found[0] ?? null, drop: found.slice(1), now });
      return { ok: true, merged, output: merged.length ? merged.map(m => `lesson ${m.id.slice(0, 8)} merged into ${m.into.slice(0, 8)}`).join("\n") : "No duplicate among the proposed lessons" };
    } catch (error) { return fail(error.message); }
  }
  if (verb === "list") {
    const rows = lessons(db).filter(visible).filter(l => options.all || l.state !== "retired");
    return { ok: true, lessons: rows, output: rows.length ? rows.map(lessonLine).join("\n") : "No lessons" };
  }
  const lesson = findLesson(db, ref);
  if (!lesson || !visible(lesson)) return fail(`No lesson ${ref ?? "(name one)"}`);
  if (verb === "show") {
    return { ok: true, lesson, output: `${lessonLine(lesson)}\nfrom ${lesson.sourceMember ?? "?"} turn ${lesson.sourceTurn ?? "?"}${lesson.note ? `\nnote: ${lesson.note}` : ""}${lesson.contradicted.length ? `\ncontradicted: ${lesson.contradicted.map(c => c.evidence).join(", ")}` : ""}` };
  }
  try {
    if (["keep", "propose", "drop"].includes(verb)) {
      if (actor.kind !== "owner" && triager(db, lesson) !== actor.id) return fail("Refused: the source Peer's own Lead (or the owner) triages its lessons");
      const to = triageLesson(db, { lesson, decision: verb, by: me, now });
      return { ok: true, lesson: lesson.id, state: to, output: `lesson ${lesson.id.slice(0, 8)} → ${to}` };
    }
    if (verb === "approve") {
      if (actor.kind !== "owner") return fail("Refused: only the owner approves a lesson into the project");
      promoteLesson(db, { lesson, pinned, by: OWNER, now });
      return { ok: true, lesson: lesson.id, state: "promoted", output: `lesson ${lesson.id.slice(0, 8)} is in the project lessons (P1)` };
    }
    if (verb === "retire") {
      if (actor.kind !== "owner") return fail("Refused: only the owner retires a lesson");
      teamRetireLesson(db, lesson, now);
      return { ok: true, lesson: lesson.id, state: "retired", output: `lesson ${lesson.id.slice(0, 8)} retired` };
    }
  } catch (error) { return fail(error.message); }
  return fail("Use lessons [list|show|keep|propose|drop|approve|retire] <id>");
}

function teamRetireLesson(db, lesson, now) {
  moveLesson(db, lesson.id, "retired", { now });
  sealStore(db, "P1", now);
  if (lesson.team) sealStore(db, `T:${lesson.team}`, now);
}
