// The team commands of `herdgate agents` (herdgate-teams 03 §3, 02 §3, §10): config, approvals,
// lead, and the Bus verbs. Every decision is taken here from the actor (`team.actorOf`, from process
// ancestry) and the registry; nothing in a message, a brief or the environment grants anything.
// The caller (delegate.mjs) supplies the actor and the controller, so every rule is testable in-process.
import { alert, answerQuestion, claim, messagesOf, prove, send, waitAnswer } from "./bus.mjs";
import { createCharter } from "./charter.mjs";
import { piDriver } from "./driver.mjs";
import { runNow } from "./runner.mjs";
import { charterOfTeam, decideApproval, getApproval, getMember, getMessage, getTurn, markExecuted, recordDecision, requestApproval, setCharterState, taskOfMember, tasksOf, updateTask } from "./tables.mjs";
import { agentPane, authorize, canCreatePeer, canSend, levelAbove, resolveTarget } from "./team.mjs";
import { workstreamGate } from "./team-flow.mjs";
import { branchesOf, commitOf } from "./team-git.mjs";
import { getKey, loadTeams, OWNER, saveTeams, setKey } from "./teams-config.mjs";

export const TEAM_COMMANDS = new Set(["charter", "tasks", "integrate", "merge-main", "lead", "ask", "answer", "inform", "alert", "steer", "control", "decision", "resolve", "config", "approvals", "approve", "reject", "messages"]);
/** Commands that work with teams off: the switch itself, and the owner's confirmations. */
const ALWAYS = new Set(["config", "approvals", "approve", "reject"]);
const CONTROL_ACTIONS = new Set(["pause", "resume", "interrupt", "stop"]);
const MSG_ID = /^[0-9a-f]{12}$/;

export const TEAM_USAGE = `Teams (herdgate-teams; off unless teams.json enabled is true):
  charter --name <team> <text | @file | ->   Store a workstream's charter (owner only): frontmatter goal, scope, out_of_scope, done_when, test [, shared, after, critical, budget, base]
  lead --name <n> [--charter <id>] [--kind pi] [brief | @file | -]   Start the team's Lead from its charter (owner only): a long-lived Pi on team/<n>/work
  handoff --task <t> --scope <glob> [--contracts <path>] [--after <t>] [--test <name>] "<brief>"   (a Lead) a Peer's task, its branch from team/<lead>/int
  verdict <member> accept|reject [--reason "<why>"] [--override "<why>"]   (its owner) accept merges a Peer's task into int and retires it; a Lead's runs the workstream gate
  tasks [<lead>]                      A Lead's tasks: state, branch, gate
  integrate [<lead>]                  Merge the Lead's work branch into its int (code merges; nothing checked out)
  merge-main [<lead>] --evidence <file|commit> …   After the charter's order and the workstream gate, int into main; a checked-out main is never moved but by policy ff-if-clean
  ask <to> "<question>" [--no-wait]   Ask owner|lead|<member>; waits briefly for the answer, else prints pending <msg-id>
  answer <msg-id> "<text>"            Answer a question addressed to you (the owner may answer any)
  inform|alert|steer|decision <to> "<text>"   Message a member of your team, in the direction 03 §3.2 allows
  control <to> pause|resume|interrupt|stop ["<steer>"]   Control your own Peer (owner: any member)
  resolve <turn-id> ["<text>"]        Unfreeze a REOPEN_REQUEST turn of your own Peer
  messages [-a]                       Messages to you (the owner's are marked read when shown)
  config get [key] | config set <key> <value>   <state>/teams.json; set needs approve from your own shell
  approvals | approve <id> | reject <id>        Pending confirmations; only the owner decides, from a shell`;

const fail = (message, extra = {}) => ({ ok: false, error: message, output: message, ...extra });
const line = message => `${message.msgId} ${message.state} ${message.kind}${message.meta?.label ? ` ${message.meta.label}` : ""} from ${message.from} to ${message.to} hop ${message.hop}${message.meta?.reason ? ` (${message.meta.reason})` : ""}`;

/** The team options of a `start` (advisor/committee/handoff) by `actor`, or `null` for the unchanged legacy path. Throws on depth. */
export function teamStart(actor, config, { scope = [], contracts = [], task = undefined, after = undefined, test = undefined } = {}) {
  if (!config.enabled) return null;
  if (actor.kind !== "lead" && actor.kind !== "peer") return null;
  const allowed = canCreatePeer(actor);
  if (!allowed.ok) throw new Error(allowed.reason);
  return { lead: actor, config, scope, contracts, ...(task ? { task } : {}), ...(after?.length ? { after } : {}), ...(test ? { test } : {}) };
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
  if (!ALWAYS.has(command) && !config.enabled) return fail("Teams are off: config set enabled true, then approve it from your own shell");
  const sub = command === "config" ? `config_${positionals[0]}` : command.replace("-", "_");
  const allowed = authorize(actor, sub);
  if (allowed.decision === "refuse") return fail(`Refused: ${allowed.reason}`);
  if (allowed.decision === "confirm") return pend(db, actor, command, positionals, options, sub === "config_set" ? () => validateSet(config, positionals) : null);
  return execute(command, positionals, options, { ...ctx, config, loaded });
}

function validateSet(config, [, key, value]) {
  if (!key || value === undefined) throw new Error("Use config set <key> <value>");
  setKey(config, key, value);
}

/** A command that needs the owner's confirmation: an `approvals` row, pinned to the exact action. */
function pend(db, actor, command, positionals, options, check) {
  check?.();
  const action = { command, args: positionals, options: pickOptions(options) };
  const id = requestApproval(db, { action, requestedBy: actor.id ?? `${actor.kind}:${actor.reason ?? "?"}` });
  const why = actor.kind === "owner" ? "a privileged change" : "typed from an agent pane";
  return { ok: true, pending: true, approval: id, action,
    output: `Needs the owner's confirmation (${why}): herdgate agents approve ${id} — from your own shell. Nothing ran yet.` };
}
const pickOptions = options => Object.fromEntries(["no-wait", "all", "kind", "name", "charter", "reason", "override", "evidence"].filter(key => options?.[key] !== undefined).map(key => [key, options[key]]));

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
  if (command === "approvals") {
    const rows = db.prepare("SELECT id FROM approvals WHERE state = 'pending' AND expires_at > ? ORDER BY created_at").all(now).map(row => getApproval(db, row.id));
    return { ok: true, approvals: rows, output: rows.length ? rows.map(row => `${row.id} ${row.requestedBy}: ${JSON.stringify(row.action)}`).join("\n") : "No approval is waiting" };
  }
  if (command === "approve" || command === "reject") {
    const [id] = positionals;
    const row = id && getApproval(db, id);
    if (!row) return fail("Unknown approval; list them with approvals");
    if (row.state !== "pending") return fail(`${id} is already ${row.state}`);
    const decided = decideApproval(db, id, { approve: command === "approve", action: row.action, by: OWNER, via: "cli", now });
    if (command === "reject" || decided !== "approved") return { ok: decided === "rejected" || decided === "approved", state: decided, output: `${id} ${decided}` };
    // The owner's confirmation: the pinned action runs now, as the owner.
    const action = row.action;
    const result = await execute(action.command, action.args, action.options ?? {}, { ...ctx, actor: { kind: "owner", id: OWNER } });
    if (result.ok !== false) markExecuted(db, id, now);
    return { ...result, approval: id, output: `${id} approved: ${result.output}` };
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
    const lead = leadOf(db, actor, positionals[0]);
    if (lead.error) return fail(lead.error);
    const rows = tasksOf(db, lead.member);
    return { ok: true, tasks: rows, output: rows.length ? rows.map(task => `${task.task} ${task.state}${task.member ? ` ${getMember(db, task.member)?.name ?? task.member.slice(0, 8)}` : ""}${task.branch ? ` ${task.branch}` : ""} scope ${task.scope.join(", ")}${task.after.length ? ` after ${task.after.join(", ")}` : ""}${task.gate && !task.gate.ok ? `\n  gate: ${task.gate.reasons.join("; ")}` : ""}${task.note ? `\n  ${task.note}` : ""}`).join("\n") : `${lead.name} has no task` };
  }
  if (command === "verdict") return verdict(positionals, options, { ...ctx, now });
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
  if (command === "lead") {
    if (!ctx.control) return fail("lead needs a Herdr session");
    const name = options.name;
    const brief = positionals.length ? positionals.join(" ") : options.brief ?? null;
    const result = await ctx.control.team.lead(name, brief, { kind: options.kind, model: options.model, thinking: options.thinking, charter: options.charter });
    return { ...result, output: result.ok ? `Lead ${name} started (${(result.workers ?? []).map(w => w.id.slice(0, 8)).join(" ")})` : `Lead ${name} did not start` };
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
    if (steer.state !== "rejected") recordDecision(db, { team: member.team, text, by: actor.id ?? OWNER, source: steer.msgId, now });
    return { ok: true, resolved: turnId, ...(steer ? { message: steer } : {}), output: `resolved ${turnId}${steer ? `; ${line(steer)}` : ""}` };
  }
  // The Bus verbs: a recipient, and a direction the matrix allows.
  const [ref, ...rest] = positionals;
  const to = resolveTarget(db, actor, ref ?? "");
  if (!to) return fail(`No team member ${ref ?? "(none)"}`);
  const kind = command === "ask" ? "question" : command;
  const permitted = canSend(actor, to, kind);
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
  const message = send(db, { from: actor, to, kind, body, config, now });
  if (command === "decision" && message.state !== "rejected") {
    recordDecision(db, { team: to === OWNER ? actor.team : to.team, text: body, by: actor.id ?? OWNER, source: message.msgId, now });
  }
  if (message.state === "rejected") return fail(`Refused: ${message.meta.reason} (${message.msgId})`, { message });
  return { ok: true, message, output: line(message) };
}

export { agentPane };

/** The Lead a command is about: the caller itself, or (the owner) the one named. */
function leadOf(db, actor, ref) {
  if (actor.kind === "lead" && (!ref || resolveTarget(db, actor, ref)?.member === actor.id)) return getMember(db, actor.id);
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
      const why = merged.reason === "gate" ? `task ${task.task} has not passed the gate${task.gate?.reasons?.length ? `: ${task.gate.reasons.join("; ")}` : ""} (accept --override "<why>" to merge anyway)` : `${merged.reason}${merged.conflicts?.length ? ` in ${merged.conflicts.join(", ")}` : ""}${merged.detail ? ` (${merged.detail})` : ""}`;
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
