// The team commands of `herdgate agents` (herdgate-teams 03 §3, 02 §3, §10): config, approvals,
// lead, and the Bus verbs. Every decision is taken here from the actor (`team.actorOf`, from process
// ancestry) and the registry; nothing in a message, a brief or the environment grants anything.
// The caller (delegate.mjs) supplies the actor and the controller, so every rule is testable in-process.
import { answerQuestion, claim, messagesOf, prove, send, waitAnswer } from "./bus.mjs";
import { piDriver } from "./driver.mjs";
import { decideApproval, getApproval, getMember, getMessage, getTurn, markExecuted, recordDecision, requestApproval } from "./tables.mjs";
import { agentPane, authorize, canCreatePeer, canSend, resolveTarget } from "./team.mjs";
import { getKey, loadTeams, OWNER, saveTeams, setKey } from "./teams-config.mjs";

export const TEAM_COMMANDS = new Set(["lead", "ask", "answer", "inform", "alert", "steer", "control", "decision", "resolve", "config", "approvals", "approve", "reject", "messages"]);
/** Commands that work with teams off: the switch itself, and the owner's confirmations. */
const ALWAYS = new Set(["config", "approvals", "approve", "reject"]);
const CONTROL_ACTIONS = new Set(["pause", "resume", "interrupt", "stop"]);
const MSG_ID = /^[0-9a-f]{12}$/;

export const TEAM_USAGE = `Teams (herdgate-teams; off unless teams.json enabled is true):
  lead --name <n> [--kind pi] [brief | @file | -]   Start a team Lead (owner only): a long-lived Pi in its own pane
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
export function teamStart(actor, config, { scope = [], contracts = [] } = {}) {
  if (!config.enabled) return null;
  if (actor.kind !== "lead" && actor.kind !== "peer") return null;
  const allowed = canCreatePeer(actor);
  if (!allowed.ok) throw new Error(allowed.reason);
  return { lead: actor, config, scope, contracts };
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
  const sub = command === "config" ? `config_${positionals[0]}` : command;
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
const pickOptions = options => Object.fromEntries(["no-wait", "all", "kind", "name"].filter(key => options?.[key] !== undefined).map(key => [key, options[key]]));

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
  if (command === "lead") {
    if (!ctx.control) return fail("lead needs a Herdr session");
    const name = options.name;
    const brief = positionals.length ? positionals.join(" ") : options.brief ?? null;
    const result = await ctx.control.team.lead(name, brief, { kind: options.kind, model: options.model, thinking: options.thinking });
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
    db.prepare("UPDATE turns SET gate = ? WHERE id = ?").run(JSON.stringify({ ...turn.gate, frozen: false, resolvedBy: actor.id ?? OWNER, resolvedAt: now }), turnId);
    const text = words.join(" ").trim();
    const steer = text ? send(db, { from: actor, to: member, kind: "decision", body: text, config, now, meta: { resolves: turnId } }) : null;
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
