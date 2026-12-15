#!/usr/bin/env node
// herdgate's MCP server (stdio, JSON-RPC 2.0, no dependency): the team commands as `herdgate_*` tools
// for a Claude member (herdgate-teams 02 §4.1, step 3), wired with `--strict-mcp-config --mcp-config`
// so it is the member's only MCP server. Each tool maps 1:1 onto `teamCommand`; the caller is this
// server's process ancestry (herdgate-mcp → claude, a recorded member process), never an argument —
// no tool takes a "from", "as" or "member" field, and an unknown field is refused.
// The same table serves Pi's `registerTool` entries (pi-inbox.mjs).
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { isTeamVerdict, teamCommand } from "./team-cli.mjs";
import { loadTeams } from "./teams-config.mjs";

const str = description => ({ type: "string", description });
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const TO = str("owner, lead, or a member of your team (its name or ID)");

/**
 * `name` → `{ description, inputSchema, read, run(args) → [command, positionals, options] }`. `read`: the
 * tool changes nothing (a read-only role gets only these). Every argument is data for the command; who
 * runs it is decided by ancestry.
 */
export const TOOLS = {
  herdgate_team: { read: true, description: "The team board: members, states, last reports, tasks, questions, gate, locks, approvals, budget.",
    inputSchema: obj({ name: str("A workstream name; default your own") }), run: a => ["team", a.name ? [a.name] : [], {}] },
  herdgate_messages: { read: true, description: "Messages addressed to you.", inputSchema: obj({ all: { type: "boolean", description: "Include answered and read ones" } }),
    run: a => ["messages", [], a.all ? { all: true } : {}] },
  herdgate_tasks: { read: true, description: "A Lead's tasks: state, branch, gate.", inputSchema: obj({ lead: str("The Lead; default yours or you") }), run: a => ["tasks", a.lead ? [a.lead] : [], {}] },
  herdgate_search: { read: true, description: "Search decisions, lessons, notes and messages you may read.", inputSchema: obj({ words: str("What to look for") }, ["words"]),
    run: a => ["search", String(a.words).split(/\s+/).filter(Boolean), {}] },
  herdgate_lessons: { read: true, description: "List the lessons you may read, or show one.", inputSchema: obj({ show: str("A lesson ID (prefix) to show in full") }),
    run: a => ["lessons", a.show ? ["show", a.show] : ["list"], {}] },
  herdgate_ask: { description: "Ask a question (owner, lead or a member). Waits briefly for the answer; else returns the pending message ID.",
    inputSchema: obj({ to: TO, question: str("The question"), no_wait: { type: "boolean", description: "Return at once with the message ID" } }, ["to", "question"]),
    run: a => ["ask", [a.to, a.question], a.no_wait ? { "no-wait": true } : {}] },
  herdgate_answer: { description: "Answer a question addressed to you.", inputSchema: obj({ msg_id: str("The 12-hex message ID"), text: str("Your answer") }, ["msg_id", "text"]),
    run: a => ["answer", [a.msg_id, a.text], {}] },
  herdgate_inform: { description: "Inform a member of your team (in the direction the team allows).", inputSchema: obj({ to: TO, text: str("The information") }, ["to", "text"]), run: a => ["inform", [a.to, a.text], {}] },
  herdgate_alert: { description: "Alert a member of your team or the owner.", inputSchema: obj({ to: TO, text: str("The alert") }, ["to", "text"]), run: a => ["alert", [a.to, a.text], {}] },
  herdgate_steer: { description: "Steer your own Peer.", inputSchema: obj({ to: TO, text: str("The steer") }, ["to", "text"]), run: a => ["steer", [a.to, a.text], {}] },
  herdgate_decision: { description: "Record a decision for your own Peer.", inputSchema: obj({ to: TO, text: str("The decision") }, ["to", "text"]), run: a => ["decision", [a.to, a.text], {}] },
  herdgate_control: { description: "Pause, resume, interrupt or stop your own Peer.",
    inputSchema: obj({ to: TO, action: { type: "string", enum: ["pause", "resume", "interrupt", "stop"] }, steer: str("A steer sent with resume") }, ["to", "action"]),
    run: a => ["control", [a.to, a.action, ...(a.steer ? [a.steer] : [])], {}] },
  herdgate_resolve: { description: "Unfreeze a REOPEN_REQUEST turn of your own Peer.", inputSchema: obj({ turn_id: str("The turn ID"), text: str("What to tell it") }, ["turn_id"]),
    run: a => ["resolve", [a.turn_id, ...(a.text ? [a.text] : [])], {}] },
  herdgate_verdict: { description: "Your verdict on your own Peer's CANDIDATE: accept merges it into int and retires it; reject sends it back.",
    inputSchema: obj({ member: str("The Peer"), decision: { type: "string", enum: ["accept", "reject"] }, reason: str("Why (needed to reject)"), override: str("Why the gate is overridden") }, ["member", "decision"]),
    run: a => ["verdict", [a.member, a.decision], { ...(a.reason ? { reason: a.reason } : {}), ...(a.override ? { override: a.override } : {}) }] },
  herdgate_integrate: { description: "Merge your work branch into your int branch.", inputSchema: obj({}), run: () => ["integrate", [], {}] },
  herdgate_merge_main: { description: "After the owner accepts the workstream, merge int into main.",
    inputSchema: obj({ evidence: { type: "array", items: { type: "string" }, description: "Files or commits proving done_when" } }, ["evidence"]),
    run: a => ["merge-main", [], { evidence: [a.evidence].flat().map(String) }] },
  herdgate_note: { description: "(a Lead) Add a note to your own notes (3k characters in all), or drop one.",
    inputSchema: obj({ text: str("The note"), drop: str("A note ID to drop") }), run: a => ["note", a.text ? [a.text] : [], a.drop ? { drop: a.drop } : {}] },
  herdgate_lesson: { description: "Propose a lesson with this turn's result (at most 3 a turn).",
    inputSchema: obj({ kind: { type: "string", enum: ["W", "B", "O"], description: "W what worked, B what broke, O an observation" }, text: str("At most 400 characters"),
      evidence: str("file:line, a commit, or turn:<id>"), scope: { type: "string", enum: ["task", "team", "project"] }, confidence: { type: "number", minimum: 0, maximum: 1 } }, ["kind", "text", "evidence"]),
    run: a => ["lesson", [a.kind, a.text], { evidence: [String(a.evidence)], ...(a.scope ? { scope: [a.scope] } : {}), ...(a.confidence !== undefined ? { confidence: String(a.confidence) } : {}) }] },
  herdgate_triage: { description: "(a Lead) Triage a lesson: keep, propose for the project, drop, or retire.",
    inputSchema: obj({ action: { type: "string", enum: ["keep", "propose", "drop", "retire"] }, id: str("The lesson ID (prefix)") }, ["action", "id"]),
    run: a => ["lessons", [a.action, a.id], {}] },
  herdgate_contradicts: { description: "The repository disagrees with a lesson (3 a day): it is demoted.",
    inputSchema: obj({ lesson: str("The lesson ID (prefix)"), evidence: str("file:line or a commit") }, ["lesson", "evidence"]),
    run: a => ["contradicts", [a.lesson], { evidence: [String(a.evidence)] }] },
  // step 5: the Supervisor's own tools (code refuses them to anyone else: depth, quota, critical charters).
  herdgate_charter: { description: "(the Supervisor) Submit a workstream's charter: frontmatter goal, scope, out_of_scope, done_when, test [, shared, after, critical, budget, base] between --- lines. A critical one, or one touching the owner's critical paths, waits for the owner.",
    inputSchema: obj({ name: str("The workstream (team) name: lowercase letters, digits and dashes"), text: str("The charter text") }, ["name", "text"]),
    run: a => ["charter", [a.text], { name: a.name }] },
  herdgate_lead: { description: "(the Supervisor) Start the Lead of a chartered workstream. Reported to the owner; past your quota it waits for the owner's approval and is not created meanwhile.",
    inputSchema: obj({ name: str("The workstream name (its charter's)"), charter: str("The charter ID, to make the request idempotent"), brief: str("Its first brief (optional)"), kind: { type: "string", enum: ["pi", "claude"] } }, ["name"]),
    run: a => ["lead", a.brief ? [a.brief] : [], { name: a.name, ...(a.charter ? { charter: a.charter } : {}), ...(a.kind ? { kind: a.kind } : {}) }] },
  herdgate_lessons_merge: { description: "(the Supervisor) Merge proposed lessons into one (keep, then those to drop); with no IDs, drop exact duplicates. Approving a lesson stays the owner's.",
    inputSchema: obj({ keep: str("The lesson kept (ID prefix)"), drop: { type: "array", items: { type: "string" }, description: "Lessons merged into it" } }),
    run: a => ["lessons", ["merge", ...(a.keep ? [a.keep, ...[a.drop ?? []].flat().map(String)] : [])], {}] },
  herdgate_ledger: { read: true, description: "(the Supervisor) Your S ledger, as herdgate builds it from the registry.", inputSchema: obj({}), run: () => ["supervisor", ["ledger"], {}] },
  herdgate_handoff_fill: { description: "When herdgate hands you off to a new session: what your next session should do first (at most 600 characters). The only field you write; the rest is herdgate's.",
    inputSchema: obj({ next_steps: str("At most 600 characters") }, ["next_steps"]), run: a => ["handoff-fill", [a.next_steps], {}] },
};
export const READ_TOOLS = Object.keys(TOOLS).filter(name => TOOLS[name].read);

/** Check arguments against a tool's schema (required, no unknown field, types, enums); the reason, or null. */
export function invalid(tool, args) {
  const schema = tool.inputSchema;
  if (!args || typeof args !== "object" || Array.isArray(args)) return "arguments must be an object";
  for (const key of Object.keys(args)) if (!Object.hasOwn(schema.properties, key)) return `unknown argument ${key}`;
  for (const key of schema.required) if (args[key] === undefined || args[key] === "") return `missing ${key}`;
  for (const [key, value] of Object.entries(args)) {
    const want = schema.properties[key];
    if (want.type === "array" ? !Array.isArray(value) : want.type === "number" ? typeof value !== "number" : typeof value !== want.type) return `${key} must be ${want.type === "array" ? "an array" : `a ${want.type}`}`;
    if (want.enum && !want.enum.includes(value)) return `${key} must be one of ${want.enum.join(", ")}`;
  }
  return null;
}

/** Run one tool for the caller in `ctx` (`{ db, state, actor, control }`): `{ ok, text, result }`. */
export async function callTool(name, args = {}, ctx) {
  const tool = Object.hasOwn(TOOLS, name) ? TOOLS[name] : null;
  if (!tool) return { ok: false, text: `Unknown tool ${name}` };
  const why = invalid(tool, args ?? {});
  if (why) return { ok: false, text: `${name}: ${why}` };
  const [command, positionals, options] = tool.run(args ?? {});
  if (command === "verdict" && !isTeamVerdict(ctx.db, ctx.actor, loadTeams(ctx.db, ctx.state).config, positionals)) return { ok: false, text: "verdict: not a member of your team, or teams are off" };
  const result = await teamCommand(command, positionals, options, ctx);
  const text = command === "team" && result.board ? `${result.output ?? ""}` : String(result.output ?? "");
  return { ok: result.ok !== false, text, result };
}

const PROTOCOL = "2025-06-18";

/**
 * Serve MCP over `input`/`output` (newline-delimited JSON-RPC). `open()` gives a fresh context per
 * call (the registry is opened and closed around each command). Resolves when `input` ends.
 */
export async function serve({ input = process.stdin, output = process.stdout, open }) {
  const send = message => output.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const lines = createInterface({ input, crlfDelay: Infinity });
  const pending = new Set();
  for await (const line of lines) {
    if (!line.trim()) continue;
    let message;
    try { message = JSON.parse(line); } catch { send({ id: null, error: { code: -32700, message: "Parse error" } }); continue; }
    const job = handle(message, { send, open }).catch(error => {
      if (message?.id !== undefined) send({ id: message.id, error: { code: -32603, message: String(error?.message ?? error).slice(0, 500) } });
    });
    pending.add(job);
    job.finally(() => pending.delete(job));
  }
  await Promise.all(pending);
}

async function handle(message, { send, open }) {
  const { id, method, params } = message ?? {};
  const reply = result => id !== undefined && send({ id, result });
  if (method === "initialize") {
    return reply({ protocolVersion: typeof params?.protocolVersion === "string" ? params.protocolVersion : PROTOCOL, capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "herdgate", version: "1" },
      instructions: "herdgate team tools: you act as the member your process is; ask, answer, inform, the board, lessons and notes." });
  }
  if (method === "ping") return reply({});
  if (typeof method === "string" && method.startsWith("notifications/")) return;
  if (method === "tools/list") {
    return reply({ tools: Object.entries(TOOLS).map(([name, tool]) => ({ name, description: tool.description, inputSchema: tool.inputSchema,
      annotations: { readOnlyHint: Boolean(tool.read) } })) });
  }
  if (method === "tools/call") {
    const ctx = await open();
    try {
      const { ok, text } = await callTool(params?.name, params?.arguments ?? {}, ctx);
      return reply({ content: [{ type: "text", text: text || (ok ? "ok" : "failed") }], isError: !ok });
    } finally { ctx.close?.(); }
  }
  if (id !== undefined) send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
}

async function main(argv) {
  const at = argv.indexOf("--state");
  const state = at >= 0 ? argv[at + 1] : null;
  if (!state) { console.error("usage: herdgate-mcp.mjs --state <dir>"); process.exitCode = 2; return; }
  const { openTeamContext } = await import("./team-context.mjs");
  await serve({ open: () => openTeamContext({ state, control: true }) });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main(process.argv.slice(2));
