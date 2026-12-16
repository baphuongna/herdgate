/*
 * herdgate teams in the adapter (ticket 07): the board, the owner's inbox, a thread, and the owner's actions,
 * answered by the installed `dev.herdgate.agents` plugin's own code — the same bundle `herdgate agents` runs,
 * loaded the way `agents.*` is (adapter/subagents.ts), never a copy of its rules.
 *
 * Who the caller is decides everything (herdgate-teams 02 §3), and the plugin decides it: `callerOf` walks
 * this server's process ancestry and `actorOf` turns that into an actor. A herdview server started from the
 * owner's session has no agent among its ancestors and is the owner; one started inside an agent pane is not,
 * and the plugin then refuses or queues exactly as it would for `/herd` typed in that pane. Nothing here
 * names the owner by itself.
 *
 *   team.board   `teamCommand("team", [], {json})` → board v1 (team-board.d.mts), joined with each member's pane
 *   team.inbox   `approvals`, proposed lessons (`lessons list`), open questions addressed to the owner
 *   team.thread  the messages and turns of one member, or of one team (registry reads, no state moves)
 *   team.act     approve|reject <id> · lessons approve (request + confirm, pinned) | retire · inform|steer · answer
 *                · kinds [..] (config set kinds, confirmed by this click like lessons approve)
 *   team.settings  the kinds herdgate agents may launch (each with its driver and whether its CLI is here) and
 *                the owner's model limits, from the approved teams.json (ticket 08 C)
 *
 * Example: device rpc tui `team.act {action:"approve", id, hash}` → parseTeamCall → load the plugin → open the
 * registry → the approval's pinned hash equals the one the owner was shown → teamCommand("approve", [id]) as the
 * actor the plugin resolved → `{ ok, output }`.
 */
import { accessSync, constants, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  AGENT_KINDS, parseTeamCall, TeamParamError, toTeamActResult, toTeamBoard, toTeamCode, toTeamInbox, toTeamSettings, toTeamThread,
  type TeamCall,
} from "../src/lib/protocol/teams.ts";
import { pluginEnv, pluginRoot } from "./subagents.ts";
import { AdapterError } from "./types.ts";

const MESSAGE_MAX = 300;
const OWNER = "owner";
const OPEN = ["queued", "sent", "proven", "expired"];
/** A confirmation still running after this is answered as running; the browser's RPC deadline is 15 s. */
const APPROVE_ANSWER_MS = 10_000;
/** Needs you shows what came of the approvals confirmed in the last day. */
const RECENT_MS = 24 * 3_600_000;

type Db = { prepare(sql: string): { all(...args: unknown[]): unknown[]; get(...args: unknown[]): unknown } };
type Actor = { kind: string; id?: string; team?: string };
type TeamResult = { ok?: boolean; output?: string; error?: string; board?: unknown; approvals?: unknown[]; lessons?: unknown[]; approval?: string; pending?: boolean; state?: string; value?: unknown; source?: string };

/** The plugin's modules this adapter uses (plugin/agents/server/*.mjs). Minimal types: the plugin is JS. */
export interface TeamModules {
  client(env: NodeJS.ProcessEnv): unknown;
  paths(herdr: unknown, env: NodeJS.ProcessEnv): Promise<{ config: string; state: string }>;
  Store: new (file: string) => { db: Db; close(): void };
  databasePath(state: string): string;
  controller(herdr: unknown, store: unknown, dirs: { config: string; state: string }, selection: Record<string, unknown>): unknown;
  teamCommand(command: string, positionals: string[], options: Record<string, unknown>, ctx: Record<string, unknown>): Promise<TeamResult>;
  actorOf(db: Db, caller: unknown): Actor;
  callerOf(db: Db, options: { env: NodeJS.ProcessEnv }): unknown;
  getApproval(db: Db, id: string): { id: string; action: { command?: string; args?: unknown[] }; actionHash: string; requestedBy: string; state: string; createdAt: number; expiresAt: number; code?: unknown } | undefined;
  getMember(db: Db, id: string): { member: string; name: string | null; team: string; role: string } | undefined;
  membersOf(db: Db, options: { team?: string }): { member: string; name: string | null; team: string }[];
  decodeMessage(row: unknown): { msgId: string; from: string; to: string; kind: string; state: string; hop: number; body: string | null; createdAt: number; meta: Record<string, unknown>; answerTo: string | null } | undefined;
  turnsOf(db: Db, member: string): { id: string; member: string; seq: number; label: string | null; state: string; startedAt: number | null; endedAt: number | null }[];
  findLesson(db: Db, ref: string): { id: string; kind: string; text: string; evidence: string; scope: string; state: string; team: string | null; sourceMember: string | null; confidence: number | null; note: string | null } | undefined;
  lessonHash(lesson: unknown): string;
  /** The owner channel's entry (team-context.mjs): `approvals code <id> --json` → `{ok, approval, code, expiresAt}`. */
  /** The kinds the installed bundle can launch (teams-config DRIVEN). */
  driven: string[];
  ownerCommand(command: string, argv: string[], options: { state: string; env?: NodeJS.ProcessEnv; pid?: number; via?: "herdview" | "cli" }): Promise<{ ok?: boolean; code?: string | null; [key: string]: unknown }>;
}
export type LoadTeams = (env: NodeJS.ProcessEnv) => Promise<TeamModules>;

const loaded = new Map<string, Promise<TeamModules>>();
/** The installed bundle's team modules; a bundle from before teams has no `team-cli.mjs` and says so. */
export const loadInstalledTeams: LoadTeams = async (env) => {
  const root = await pluginRoot(env);
  if (!isAbsolute(root)) throw new AdapterError("teams_unavailable", "Herdgate Agents has no plugin root");
  let modules = loaded.get(root);
  if (!modules) {
    const file = (name: string) => pathToFileURL(join(root, "server", name)).href;
    modules = Promise.all(["herdr.mjs", "state.mjs", "control.mjs", "team-cli.mjs", "team.mjs", "identity.mjs", "tables.mjs", "memory.mjs", "team-context.mjs", "teams-config.mjs"].map((name) => import(file(name))))
      .then(([herdr, state, control, cli, team, identity, tables, memory, context, teamsConfig]) => ({
        driven: Array.isArray(teamsConfig.DRIVEN) ? teamsConfig.DRIVEN : ["pi", "claude"],
        client: herdr.client, paths: herdr.paths, Store: state.Store, databasePath: state.databasePath, controller: control.controller,
        teamCommand: cli.teamCommand, actorOf: team.actorOf, callerOf: identity.callerOf,
        getApproval: tables.getApproval, getMember: tables.getMember, membersOf: tables.membersOf, decodeMessage: tables.decodeMessage, turnsOf: tables.turnsOf, findLesson: tables.findLesson,
        lessonHash: memory.lessonHash, ownerCommand: context.ownerCommand,
      }) as TeamModules);
    modules.catch(() => loaded.delete(root));
    loaded.set(root, modules);
  }
  try {
    return await modules;
  } catch {
    throw new AdapterError("teams_unavailable", "The installed Herdgate Agents plugin has no teams yet: install the new bundle (herdgate agents install)");
  }
};

export interface TeamsOptions {
  socketPath: string | null;
  herdrBin?: string;
  env?: NodeJS.ProcessEnv;
  load?: LoadTeams;
  log?: (line: string) => void;
  /** How long a confirmation may run before it is answered as running (the browser's RPC deadline is 15 s). */
  answerWithin?: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error)).replace(/[\x00-\x1F\x7F]/g, " ").slice(0, MESSAGE_MAX);

/** One open registry: the plugin's modules, its database, the actor the plugin resolved, and a controller. */
interface Ctx { m: TeamModules; db: Db; state: string; env: NodeJS.ProcessEnv; actor: Actor; control: unknown }

const nameOf = (ctx: Ctx, id: string): string => (id === OWNER || id === "system" ? id : ctx.m.getMember(ctx.db, id)?.name ?? id.slice(0, 8));

/** Member → Herdr pane, from the workers' own rows (a member id is its worker id). */
function panesOf(db: Db): Map<string, string> {
  const rows = db.prepare("SELECT id, json_extract(body, '$.paneId') AS pane FROM workers").all() as { id: string; pane: unknown }[];
  return new Map(rows.filter((row) => typeof row.pane === "string").map((row) => [row.id, row.pane as string]));
}

async function board(ctx: Ctx): Promise<unknown> {
  const result = await ctx.m.teamCommand("team", [], { json: true }, { db: ctx.db, state: ctx.state, actor: ctx.actor, control: ctx.control });
  if (result.ok === false) return { on: false, reason: String(result.error ?? result.output ?? "refused").slice(0, 200) };
  return toTeamBoard(result.board, panesOf(ctx.db));
}

/** The team an approval belongs to: its requester's. */
function teamOfRequester(ctx: Ctx, requestedBy: string): string | null {
  return requestedBy === OWNER ? null : ctx.m.getMember(ctx.db, requestedBy)?.team ?? null;
}

async function inbox(ctx: Ctx): Promise<unknown> {
  const owner = ctx.actor.kind === "owner";
  // Not the owner: an agent pane's server shows nothing it could not decide anyway.
  if (!owner) return toTeamInbox({ owner: false });
  const run = (command: string, positionals: string[] = []) => ctx.m.teamCommand(command, positionals, {}, { db: ctx.db, state: ctx.state, actor: ctx.actor, control: ctx.control });
  const approvals = await run("approvals");
  const rows = Array.isArray(approvals.approvals) ? approvals.approvals.filter(isRecord) : [];
  const listed = await run("lessons", ["list"]);
  const proposed = (Array.isArray(listed.lessons) ? listed.lessons.filter(isRecord) : []).filter((lesson) => lesson["state"] === "proposed");
  // Read straight from the outbox, without moving any state: showing a question here is not its delivery
  // (`messages` in the owner's shell marks them read; Needs you polls, so it must not).
  // What came of the approvals confirmed in the last day: a long one (a workstream gate) is still `approved` with no
  // result while it runs; its result row says how it ended (`recordApprovalResult`).
  const since = Date.now() - RECENT_MS;
  const decided = await ctx.m.teamCommand("approvals", [], { all: true }, { db: ctx.db, state: ctx.state, actor: ctx.actor, control: ctx.control });
  const recent = (Array.isArray(decided.approvals) ? decided.approvals.filter(isRecord) : [])
    .filter((row) => (row["state"] === "approved" || row["state"] === "executed") && typeof row["decidedAt"] === "number" && row["decidedAt"] >= since)
    .map((row) => {
      const action = isRecord(row["action"]) ? row["action"] : {};
      const result = isRecord(row["result"]) ? row["result"] : null;
      return {
        id: row["id"], command: action["command"], args: action["args"], at: row["decidedAt"], team: teamOfRequester(ctx, String(row["requestedBy"] ?? "")),
        state: row["state"] === "executed" ? "done" : result ? (result["ok"] === false ? "failed" : "done") : "running",
        output: result?.["output"] ?? "",
      };
    });
  const questions = (ctx.db.prepare(`SELECT * FROM messages WHERE to_member = ? AND kind = 'question' AND state IN (${OPEN.map(() => "?").join(",")}) ORDER BY created_at DESC LIMIT 50`)
    .all(OWNER, ...OPEN)).map((row) => ctx.m.decodeMessage(row)).filter((m): m is NonNullable<typeof m> => Boolean(m));
  return toTeamInbox({
    owner: true,
    approvals: rows.map((row) => {
      const requestedBy = String(row["requestedBy"] ?? "");
      const action = isRecord(row["action"]) ? row["action"] : {};
      return {
        id: row["id"], actionHash: row["actionHash"], createdAt: row["createdAt"], expiresAt: row["expiresAt"], action,
        requestedBy: requestedBy === OWNER ? OWNER : /^(unknown|legacy|refused):/.test(requestedBy) ? requestedBy.split(":")[0] : nameOf(ctx, requestedBy),
        team: teamOfRequester(ctx, requestedBy),
        // The owner's own privileged change, as opposed to a request typed in an agent pane (02 §3).
        privileged: requestedBy === OWNER,
        // The code is not in the inbox: it is issued only when the owner opens this card (team.code).
        code: null,
      };
    }),
    lessons: proposed.map((lesson) => ({
      ...lesson,
      source: typeof lesson["sourceMember"] === "string" ? nameOf(ctx, lesson["sourceMember"]) : null,
      hash: ctx.m.lessonHash(lesson),
    })),
    recent,
    questions: questions.map((message) => ({
      msgId: message.msgId, from: nameOf(ctx, message.from), team: ctx.m.getMember(ctx.db, message.from)?.team ?? null, body: message.body ?? "",
      state: message.state, createdAt: message.createdAt, escalated: isRecord(message.meta) && isRecord(message.meta["redirected"]),
    })),
  });
}

/**
 * The one-time code of one pending approval, for `/herd confirm <code>` in an agent pane. Only the owner gets it, and
 * only through the plugin's own `approvals code` (it issues the code and records it). A refusal gives null, and the
 * card keeps its fallback text.
 */
async function code(ctx: Ctx, call: Extract<TeamCall, { method: "team.code" }>): Promise<unknown> {
  if (ctx.actor.kind !== "owner") throw new AdapterError("teams_refused", "Only the owner asks for a confirmation code");
  const row = ctx.m.getApproval(ctx.db, call.id);
  if (!row || row.state !== "pending") return toTeamCode({ code: null });
  const result = await ctx.m.ownerCommand("approvals", ["code", call.id, "--json"], { state: ctx.state, env: ctx.env });
  return toTeamCode({ code: result.ok === false ? null : result.code ?? null });
}

function thread(ctx: Ctx, call: Extract<TeamCall, { method: "team.thread" }>): unknown {
  if (ctx.actor.kind !== "owner") throw new AdapterError("teams_refused", "Only the owner reads a team's thread from herdview");
  const ids = call.member
    ? [ctx.m.getMember(ctx.db, call.member)?.member].filter((x): x is string => Boolean(x))
    : ctx.m.membersOf(ctx.db, { team: call.team! }).map((member) => member.member);
  if (!ids.length) return toTeamThread({ entries: [] });
  const marks = ids.map(() => "?").join(",");
  const rows = ctx.db.prepare(`SELECT * FROM messages WHERE from_member IN (${marks}) OR to_member IN (${marks}) ORDER BY created_at DESC LIMIT ?`).all(...ids, ...ids, call.limit);
  const messages = rows.map((row) => ctx.m.decodeMessage(row)).filter((m): m is NonNullable<typeof m> => Boolean(m)).map((message) => ({
    kind: "msg", msgId: message.msgId, from: nameOf(ctx, message.from), to: nameOf(ctx, message.to), msgKind: message.kind, state: message.state,
    hop: message.hop, body: message.body ?? "", at: message.createdAt, answerTo: message.answerTo,
    label: isRecord(message.meta) ? message.meta["label"] ?? null : null,
  }));
  // A turn shows its label only once it ended; an open turn is the member at work, not an entry.
  const turns = ids.flatMap((member) => ctx.m.turnsOf(ctx.db, member).slice(-call.limit)).filter((turn) => turn.state !== "open").map((turn) => ({
    kind: "turn", id: turn.id, member: nameOf(ctx, turn.member), seq: turn.seq, label: turn.label, state: turn.state, at: turn.endedAt ?? turn.startedAt,
  }));
  const entries = [...messages, ...turns].sort((a, b) => (Number(a.at ?? 0) - Number(b.at ?? 0))).slice(-call.limit);
  return toTeamThread({ entries });
}

/** Whether an agent's CLI is on this host: PATH, then ~/.local/bin (systemd's PATH leaves it out). */
function installed(name: string, env: NodeJS.ProcessEnv): boolean {
  const dirs = [...(env["PATH"] ?? "").split(delimiter).filter(Boolean), join(homedir(), ".local", "bin")];
  return dirs.some((dir) => {
    try { const file = join(dir, name); accessSync(file, constants.X_OK); return statSync(file).isFile(); } catch { return false; }
  });
}

async function settings(ctx: Ctx): Promise<unknown> {
  const owner = ctx.actor.kind === "owner";
  if (!owner) return toTeamSettings({ owner: false });
  const got = await ctx.m.teamCommand("config", ["get"], {}, { db: ctx.db, state: ctx.state, actor: ctx.actor, control: ctx.control });
  const config = isRecord(got.value) ? got.value : {};
  const enabled = Array.isArray(config["kinds"]) ? config["kinds"] : ["pi", "claude"];
  const models = isRecord(config["models"]) ? config["models"] : {};
  return toTeamSettings({
    owner: true,
    source: got.source ?? null,
    kinds: AGENT_KINDS.map((kind) => ({ kind, driver: ctx.m.driven.includes(kind), installed: installed(kind, ctx.env), enabled: enabled.includes(kind) })),
    models: { allowed: models["allowed"] ?? [], maxThinking: models["max_thinking"] ?? null },
  });
}

async function act(ctx: Ctx, call: Extract<TeamCall, { method: "team.act" }>): Promise<unknown> {
  const run = (command: string, positionals: string[]) => ctx.m.teamCommand(command, positionals, {}, { db: ctx.db, state: ctx.state, actor: ctx.actor, control: ctx.control });
  const answer = (result: TeamResult) => toTeamActResult({ ok: result.ok !== false, output: result.output ?? result.error ?? "", state: result.state ?? null });
  switch (call.action) {
    case "approve":
    case "reject": {
      // The owner confirms what they were shown: the action pinned when it was requested (02 §3).
      const row = ctx.m.getApproval(ctx.db, call.id);
      if (!row) return toTeamActResult({ ok: false, output: "Unknown approval" });
      if (call.action === "approve" && row.actionHash !== call.hash) return toTeamActResult({ ok: false, output: "Refused: this is not the action you were shown; reload Needs you" });
      return answer(await run(call.action, [call.id]));
    }
    case "lesson-approve": {
      // Approving a lesson is privileged: the plugin queues it pinned to the lesson's hash, and this click is
      // the owner's confirmation, from a channel no agent reaches. It holds only for the text the owner saw.
      const lesson = ctx.m.findLesson(ctx.db, call.id);
      if (!lesson) return toTeamActResult({ ok: false, output: "No such lesson" });
      if (ctx.m.lessonHash(lesson) !== call.hash) return toTeamActResult({ ok: false, output: "Refused: the lesson's text changed since you read it; reload Needs you" });
      const queued = await run("lessons", ["approve", call.id]);
      if (queued.ok === false || !queued.approval) return answer(queued);
      return answer(await run("approve", [queued.approval]));
    }
    case "lesson-reject":
      // The owner's no to a proposed lesson: retired, so it never enters P1 (04 §6).
      return answer(await run("lessons", ["retire", call.id]));
    case "inform":
    case "steer":
      return answer(await run(call.action, [call.to, call.text]));
    case "answer":
      return answer(await run("answer", [call.id, call.text]));
    case "kinds": {
      // A privileged change: the plugin queues it pinned (config_set), and this click is the owner's confirmation,
      // as for lessons approve. An agent-side server is not the owner and only ever queues.
      const queued = await run("config", ["set", "kinds", JSON.stringify(call.kinds)]);
      if (queued.ok === false || !queued.approval) return answer(queued);
      if (ctx.actor.kind !== "owner") return answer(queued);
      return answer(await run("approve", [queued.approval]));
    }
  }
}

export function createTeams({ socketPath, herdrBin, env = process.env, load = loadInstalledTeams, log = () => {}, answerWithin = APPROVE_ANSWER_MS }: TeamsOptions) {
  // Two lines, not one: a confirmation can run for minutes (a workstream gate runs the charter's tests), and the
  // board and Needs you must keep answering meanwhile. Writes stay in order among themselves.
  let reads: Promise<unknown> = Promise.resolve();
  let writes: Promise<unknown> = Promise.resolve();
  async function withCtx<T>(use: (ctx: Ctx) => T | Promise<T>): Promise<T> {
    if (!socketPath) throw new AdapterError("teams_unavailable", "No Herdr TUI socket");
    const scoped = pluginEnv(env, socketPath, herdrBin);
    const m = await load(scoped);
    const herdr = m.client(scoped);
    let dirs: { config: string; state: string };
    try {
      dirs = await m.paths(herdr, scoped);
    } catch (error) {
      log(`teams paths: ${messageOf(error)}`);
      throw new AdapterError("teams_unavailable", "Herdgate Agents has no state for this Herdr session yet");
    }
    const store = new m.Store(m.databasePath(dirs.state));
    try {
      // The identity is the plugin's: this server's own ancestry, read the way the CLI reads its caller's.
      const actor = m.actorOf(store.db, m.callerOf(store.db, { env: scoped }));
      return await use({ m, db: store.db, state: dirs.state, env: scoped, actor, control: m.controller(herdr, store, dirs, {}) });
    } finally {
      store.close();
    }
  }
  return {
    /** Answers one `team.*` call. Errors are AdapterErrors with a code: invalid_params, teams_unavailable, teams_refused. */
    async call(method: string, params: unknown): Promise<unknown> {
      let call: TeamCall;
      try {
        call = parseTeamCall(method, params);
      } catch (error) {
        if (error instanceof TeamParamError) throw new AdapterError(error.code, error.message);
        throw error;
      }
      const write = call.method === "team.act";
      const next = (write ? writes : reads).then(() => withCtx((ctx) => {
        switch (call.method) {
          case "team.board": return board(ctx);
          case "team.inbox": return inbox(ctx);
          case "team.settings": return settings(ctx);
          case "team.thread": return thread(ctx, call);
          case "team.act": return act(ctx, call);
          case "team.code": return code(ctx, call);
        }
      }));
      const settled = next.catch(() => undefined);
      if (write) writes = settled; else reads = settled;
      try {
        const approving = call.method === "team.act" && call.action === "approve" ? call.id : null;
        if (approving) {
          // The browser gives up on an RPC after 15 s; a confirmation still running then is answered as running, and
          // carries on here — its outcome comes to Needs you (`recent`), from the plugin's own result row.
          let timer: ReturnType<typeof setTimeout> | undefined;
          const running = new Promise<unknown>((resolve) => {
            timer = setTimeout(() => {
              void next.then((done) => log(`teams approve ${approving}: ${messageOf((done as { output?: unknown })?.output ?? "done")}`), (error) => log(`teams approve ${approving}: ${messageOf(error)}`));
              resolve(toTeamActResult({ ok: true, state: "running", output: `${approving.slice(0, 8)} confirmed and running (a workstream gate runs the tests for minutes); its result comes to Needs you` }));
            }, answerWithin);
          });
          try { return await Promise.race([next, running]); } finally { clearTimeout(timer); }
        }
        return await next;
      } catch (error) {
        if (error instanceof AdapterError) throw error;
        log(`teams ${method}: ${messageOf(error)}`);
        throw new AdapterError("teams_refused", messageOf(error));
      }
    },
  };
}
