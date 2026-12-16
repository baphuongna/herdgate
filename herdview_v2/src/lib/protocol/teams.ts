/*
 * herdgate teams on the hv protocol (ticket 07, herdgate-teams 03 §5, 02 §3, 04 §6): the shared, pure half.
 *
 * The host adapter (adapter/teams.ts) runs the installed plugin's own team commands — the code path of
 * `herdgate agents team --json`, `approvals`, `approve`, `reject`, `lessons approve|retire`, `inform`, `steer`,
 * `answer` — with the identity the plugin itself decides from the server's process ancestry (02 §3). The
 * server is the owner channel only because no agent is among its ancestors; herdview never claims it.
 *
 * This file holds the method names, the parameter checks at the server edge, and the whitelists every
 * answer goes through twice (`to*` on the host, `read*` on the device): no path, no token, no raw action
 * object travels, and every free text is cut and stripped of control characters. Message bodies are data:
 * nothing here, nor in the views, renders them as markdown or HTML.
 */

/** The board is a read (`team` is a read command, 02 §3). */
export const TEAM_READ_METHODS = ["team.board"] as const;
/**
 * The inbox and the thread carry message bodies and lesson texts, which may hold anything a member typed:
 * like a transcript (protocol/transcript.ts) they need scope `act`. `team.act` changes the registry.
 * `team.code` asks the plugin for the one-time confirmation code of one pending approval, when the owner opens
 * its card: it issues a code, so it is never part of the inbox and never answered to an agent.
 */
export const TEAM_WRITE_METHODS = ["team.inbox", "team.thread", "team.act", "team.code", "team.settings"] as const;
export type TeamMethod = (typeof TEAM_READ_METHODS)[number] | (typeof TEAM_WRITE_METHODS)[number];
const METHODS: ReadonlySet<string> = new Set([...TEAM_READ_METHODS, ...TEAM_WRITE_METHODS]);
export const isTeamMethod = (method: string): method is TeamMethod => METHODS.has(method);

/** The turn labels code parses from a reply's first line (03 §3.1). Anything else is no label. */
export const TURN_LABELS = ["CANDIDATE", "FINDINGS", "QUESTION", "BLOCKED", "DEPENDENCY_REQUEST", "REOPEN_REQUEST"] as const;
export type TurnLabel = (typeof TURN_LABELS)[number];
const LABEL_SET: ReadonlySet<string> = new Set(TURN_LABELS);
export const isTurnLabel = (value: unknown): value is TurnLabel => typeof value === "string" && LABEL_SET.has(value);

/** What the owner may do from herdview. Each maps to one plugin command (adapter/teams.ts). */
export const TEAM_ACTIONS = ["approve", "reject", "lesson-approve", "lesson-reject", "inform", "steer", "answer", "kinds"] as const;
/** Every agent kind the owner may switch (ticket 08 C); the plugin says which have a driver. */
export const AGENT_KINDS = ["pi", "claude", "codex", "opencode", "agy"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];
const KIND_SET: ReadonlySet<string> = new Set(AGENT_KINDS);
export type TeamAction = (typeof TEAM_ACTIONS)[number];

/** The Bus's own cap on a body (plugin bus.mjs `MAX_BODY`). */
export const MAX_TEAM_TEXT = 4_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HASH = /^[0-9a-f]{64}$/;
const MSG_ID = /^[0-9a-f]{12}$/;
/** A member id is its worker id: a UUID, or a unique hex prefix of one. */
const MEMBER_ID = /^[0-9a-f][0-9a-f-]{3,63}$/;
const TEAM_NAME = /^[a-z0-9][a-z0-9-]{0,30}$/;
/** The 6-character confirmation code (02 §3): letters and digits, shown only here. */
const CODE = /^[A-Z0-9]{6}$/;
const CONTROL = /[\x00-\x08\x0B-\x1F\x7F-\x9F‪-‮⁦-⁩]/g;

export class TeamParamError extends Error {
  readonly code = "invalid_params";
}

export type TeamCall =
  | { method: "team.board" }
  | { method: "team.inbox" }
  | { method: "team.code"; id: string }
  | { method: "team.thread"; member?: string; team?: string; limit: number }
  | { method: "team.act"; action: "approve" | "reject"; id: string; hash: string }
  | { method: "team.act"; action: "lesson-approve"; id: string; hash: string }
  | { method: "team.act"; action: "lesson-reject"; id: string }
  | { method: "team.act"; action: "inform" | "steer"; to: string; text: string }
  | { method: "team.act"; action: "answer"; id: string; text: string }
  | { method: "team.act"; action: "kinds"; kinds: AgentKind[] }
  | { method: "team.settings" };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function bodyText(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new TeamParamError("text must be a nonempty string");
  if (value.length > MAX_TEAM_TEXT) throw new TeamParamError(`text is at most ${MAX_TEAM_TEXT} characters`);
  // A newline and a tab are text; every other control character is refused rather than silently dropped.
  if (/[\x00-\x08\x0B-\x1F\x7F]/.test(value.replace(/\r\n|\n|\t/g, ""))) throw new TeamParamError("text has a control character");
  return value.trim();
}
const need = (value: unknown, re: RegExp, what: string): string => {
  if (typeof value !== "string" || !re.test(value)) throw new TeamParamError(`${what}`);
  return value;
};

/** Checks a call at the server edge, before the plugin is touched. Throws `TeamParamError`. */
export function parseTeamCall(method: string, raw: unknown): TeamCall {
  if (!isTeamMethod(method)) throw new TeamParamError(`unknown method ${method}`);
  const params = isRecord(raw) ? raw : {};
  switch (method) {
    case "team.board":
    case "team.inbox":
    case "team.settings":
      return { method };
    case "team.code":
      return { method, id: need(params["id"], UUID, "id must be an approval id") };
    case "team.thread": {
      const member = params["member"];
      const team = params["team"];
      if ((member === undefined) === (team === undefined)) throw new TeamParamError("give one of member or team");
      const limit = params["limit"] ?? 60;
      if (!(typeof limit === "number" && Number.isInteger(limit) && limit >= 1 && limit <= 200)) throw new TeamParamError("limit must be a whole number from 1 to 200");
      return member !== undefined
        ? { method, member: need(member, MEMBER_ID, "member must be a member id"), limit }
        : { method, team: need(team, TEAM_NAME, "team must be a team name"), limit };
    }
    case "team.act": {
      const action = params["action"];
      if (action === "approve" || action === "reject") {
        return { method, action, id: need(params["id"], UUID, "id must be an approval id"), hash: need(params["hash"], HASH, "hash must be the action hash you were shown") };
      }
      if (action === "lesson-approve") {
        return { method, action, id: need(params["id"], UUID, "id must be a lesson id"), hash: need(params["hash"], HASH, "hash must be the lesson hash you were shown") };
      }
      if (action === "lesson-reject") return { method, action, id: need(params["id"], UUID, "id must be a lesson id") };
      if (action === "inform" || action === "steer") return { method, action, to: need(params["to"], MEMBER_ID, "to must be a member id"), text: bodyText(params["text"]) };
      if (action === "kinds") {
        const kinds = params["kinds"];
        if (!Array.isArray(kinds) || kinds.length > AGENT_KINDS.length || kinds.some((k) => typeof k !== "string" || !KIND_SET.has(k))) throw new TeamParamError(`kinds must be a list of ${AGENT_KINDS.join(", ")}`);
        return { method, action, kinds: [...new Set(kinds as AgentKind[])] };
      }
      if (action === "answer") return { method, action, id: need(params["id"], MSG_ID, "id must be a message id"), text: bodyText(params["text"]) };
      throw new TeamParamError(`action must be one of ${TEAM_ACTIONS.join(", ")}`);
    }
  }
}

// ---- the records, whitelisted ----

const clean = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const out = value.replace(CONTROL, "").trim();
  return out ? out.slice(0, max) : null;
};
/** A body: newlines kept (a thread shows lines), other control characters dropped, cut to the Bus cap. */
const cleanBody = (value: unknown): string => (typeof value === "string" ? value.replace(/\r\n/g, "\n").replace(/[\x00-\x08\x0B-\x1F\x7F-\x9F‪-‮⁦-⁩]/g, "").slice(0, MAX_TEAM_TEXT) : "");
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const id = (value: unknown, re: RegExp): string | null => (typeof value === "string" && re.test(value) ? value : null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export type TeamRole = "supervisor" | "lead" | "peer";
export type MemberState = "active" | "gone" | "orphaned" | "retired";

export interface TeamMember {
  member: string;
  name: string;
  team: string;
  role: TeamRole;
  kind: string;
  state: MemberState;
  /** Herdr's last worker status (idle, working, blocked…), or null. */
  status: string | null;
  since: number | null;
  paused: boolean;
  task: string | null;
  taskState: string | null;
  lastLabel: TurnLabel | null;
  lastState: string | null;
  lastAt: number | null;
  /** Open questions this member asked: the first one's recipient and id. */
  waiting: { msgId: string; on: string; minutesLeft: number | null }[];
  /** The Herdr pane the member runs in (from its worker row), or null when it has none. */
  paneId: string | null;
  /** The Supervisor the member's team answers to (its Lead's, for a Lead or Peer), or null. */
  supervisor: string | null;
}

/** A Supervisor (step 5): the owner's delegate over the Leads it created. Its quota and goal come from the board. */
export interface TeamSupervisor {
  member: string;
  name: string;
  kind: string;
  state: MemberState;
  status: string | null;
  paused: boolean;
  paneId: string | null;
  /** How many Leads it creates before each further one needs the owner's approval; null when unknown. */
  quota: number | null;
  goal: string | null;
  leads: { name: string; team: string; state: string }[];
}

/** A team's token spend against its budget; `paused` when a member is paused by the budget or by control. */
export interface TeamBudget {
  used: number | null;
  limit: number | null;
  estimated: boolean;
  over: boolean;
  paused: boolean;
}

export interface TeamQuestionRef { msgId: string; from: string; to: string; state: string; minutesLeft: number | null; ageMinutes: number | null }

export interface TeamSummary {
  team: string;
  charterState: string | null;
  goal: string | null;
  lead: TeamMember | null;
  members: TeamMember[];
  questions: TeamQuestionRef[];
  gate: { passed: number; failed: number; total: number; held: number };
  approvals: number;
  branches: { work: string; int: string; intAhead: number | null; mainAhead: number | null } | null;
  pendingMain: boolean;
  held: number;
  locks: number;
  /** The Supervisor the team's Lead answers to (its name), or null when the owner is its Lead's superior. */
  supervisor: string | null;
  budget: TeamBudget;
}

export interface TeamBoardView {
  /** Teams are on in this host's teams.json. */
  on: boolean;
  /** Why the board is empty when it is not on (a short sentence), else null. */
  reason: string | null;
  at: number | null;
  teams: TeamSummary[];
  /** The Supervisors the caller may see (step 5); empty when there are none or the board is off. */
  supervisors: TeamSupervisor[];
}

const ROLES: ReadonlySet<string> = new Set(["supervisor", "lead", "peer"]);
const STATES: ReadonlySet<string> = new Set(["active", "gone", "orphaned", "retired"]);

function toMember(raw: unknown, team: string, panes: ReadonlyMap<string, string>, supervisor: string | null = null): TeamMember | null {
  if (!isRecord(raw)) return null;
  const member = id(raw["member"], /^[0-9a-f][0-9a-f-]{3,63}$/);
  if (!member) return null;
  const role = typeof raw["role"] === "string" && ROLES.has(raw["role"]) ? (raw["role"] as TeamRole) : "peer";
  const state = typeof raw["state"] === "string" && STATES.has(raw["state"]) ? (raw["state"] as MemberState) : "active";
  const task = isRecord(raw["task"]) ? raw["task"] : null;
  const last = isRecord(raw["lastTurn"]) ? raw["lastTurn"] : null;
  const paneRaw = raw["paneId"] ?? panes.get(member);
  return {
    member,
    name: clean(raw["name"], 60) ?? member.slice(0, 8),
    team,
    role,
    kind: clean(raw["kind"], 20) ?? "pi",
    state,
    status: clean(raw["status"], 30),
    since: num(raw["since"]),
    paused: raw["paused"] === true,
    // Both shapes are read: the plugin's (`task: {task, state}`, `lastTurn: {…}`) and the view's own, flat.
    task: clean(task ? task["task"] : raw["task"], 60),
    taskState: clean(task ? task["state"] : raw["taskState"], 30),
    lastLabel: isTurnLabel(last ? last["label"] : raw["lastLabel"]) ? ((last ? last["label"] : raw["lastLabel"]) as TurnLabel) : null,
    lastState: clean(last ? last["state"] : raw["lastState"], 30),
    lastAt: num(last ? last["at"] : raw["lastAt"]),
    waiting: list(raw["waiting"]).filter(isRecord).slice(0, 8).map((w) => ({
      msgId: id(w["msgId"], MSG_ID) ?? "",
      on: clean(w["on"], 60) ?? "?",
      minutesLeft: num(w["minutesLeft"]),
    })).filter((w) => w.msgId !== ""),
    paneId: clean(paneRaw, 64),
    supervisor,
  };
}

function toSupervisor(raw: unknown, panes: ReadonlyMap<string, string>): TeamSupervisor | null {
  if (!isRecord(raw)) return null;
  const member = id(raw["member"], /^[0-9a-f][0-9a-f-]{3,63}$/);
  if (!member) return null;
  const state = typeof raw["state"] === "string" && STATES.has(raw["state"]) ? (raw["state"] as MemberState) : "active";
  return {
    member,
    name: clean(raw["name"], 60) ?? member.slice(0, 8),
    kind: clean(raw["kind"], 20) ?? "pi",
    state,
    status: clean(raw["status"], 30),
    paused: raw["paused"] === true,
    paneId: clean(raw["paneId"] ?? panes.get(member), 64),
    quota: num(raw["quota"]),
    goal: clean(raw["goal"], 200),
    leads: list(raw["leads"]).filter(isRecord).slice(0, 32).map((lead) => ({
      name: clean(lead["name"], 60) ?? "?",
      team: id(lead["team"], TEAM_NAME) ?? "?",
      state: clean(lead["state"], 20) ?? "active",
    })),
  };
}

/** The plugin's budget (`tokens` inside it) or the view's own flat one: both read, so the device's second read agrees. */
function toBudget(raw: unknown, paused: unknown): TeamBudget {
  const budget = isRecord(raw) ? raw : {};
  const tokens = isRecord(budget["tokens"]) ? budget["tokens"] : budget;
  return {
    used: num(tokens["used"]),
    limit: num(tokens["limit"]),
    estimated: tokens["estimated"] === true,
    over: tokens["over"] === true,
    paused: paused === true,
  };
}

function toTeam(raw: unknown, panes: ReadonlyMap<string, string>): TeamSummary | null {
  if (!isRecord(raw)) return null;
  const team = id(raw["team"], TEAM_NAME);
  if (!team) return null;
  const charter = isRecord(raw["charter"]) ? raw["charter"] : null;
  const gate = isRecord(raw["gate"]) ? raw["gate"] : null;
  const tasks = list(gate?.["tasks"]).filter(isRecord);
  const branches = isRecord(raw["branches"]) ? raw["branches"] : null;
  const held = isRecord(raw["held"]) ? raw["held"] : null;
  const supervisor = clean(raw["supervisor"], 60);
  const budgetRaw = isRecord(raw["budget"]) ? raw["budget"] : null;
  return {
    team,
    supervisor,
    budget: toBudget(budgetRaw, budgetRaw?.["paused"]),
    charterState: clean(charter ? charter["state"] : raw["charterState"], 20),
    goal: clean(charter ? charter["goal"] : raw["goal"], 200),
    lead: toMember(raw["lead"], team, panes, supervisor),
    members: list(raw["members"]).map((m) => toMember(m, team, panes, supervisor)).filter((m): m is TeamMember => m !== null).slice(0, 64),
    questions: list(raw["questions"]).filter(isRecord).slice(0, 32).map((q) => ({
      msgId: id(q["msgId"], MSG_ID) ?? "",
      from: clean(q["from"], 60) ?? "?",
      to: clean(q["to"], 60) ?? "?",
      state: clean(q["state"], 20) ?? "queued",
      minutesLeft: num(q["minutesLeft"]),
      ageMinutes: num(q["ageMinutes"]),
    })).filter((q) => q.msgId !== ""),
    gate: gate && typeof gate["total"] === "number" ? {
      total: num(gate["total"]) ?? 0, passed: num(gate["passed"]) ?? 0, failed: num(gate["failed"]) ?? 0, held: num(gate["held"]) ?? 0,
    } : {
      total: tasks.length,
      passed: tasks.filter((t) => isRecord(t["gate"]) && (t["gate"] as Record<string, unknown>)["ok"] === true).length,
      failed: tasks.filter((t) => isRecord(t["gate"]) && (t["gate"] as Record<string, unknown>)["ok"] === false).length,
      held: tasks.filter((t) => t["held"] === true).length,
    },
    approvals: typeof raw["approvals"] === "number" ? Math.max(0, Math.floor(raw["approvals"])) : list(raw["approvals"]).length,
    branches: branches && typeof branches["work"] === "string" && typeof branches["int"] === "string"
      ? { work: clean(branches["work"], 120) ?? "", int: clean(branches["int"], 120) ?? "", intAhead: num(branches["intAhead"]), mainAhead: num(branches["mainAhead"]) }
      : null,
    pendingMain: raw["pendingMain"] !== null && raw["pendingMain"] !== undefined && raw["pendingMain"] !== false,
    held: (held ? num(held["messages"]) : num(raw["held"])) ?? 0,
    locks: typeof raw["locks"] === "number" ? Math.max(0, Math.floor(raw["locks"])) : list(raw["locks"]).length,
  };
}

/** The board (`team --json`, version 1) cut to what the views draw; `panes` maps member → Herdr pane. */
export function toTeamBoard(raw: unknown, panes: ReadonlyMap<string, string> = new Map()): TeamBoardView {
  if (!isRecord(raw)) return { on: false, reason: "no board", at: null, teams: [], supervisors: [] };
  if (raw["on"] === false) return { on: false, reason: clean(raw["reason"], 200) ?? "teams are off", at: null, teams: [], supervisors: [] };
  if (raw["version"] !== 1) return { on: false, reason: "this plugin's board is not version 1", at: null, teams: [], supervisors: [] };
  return {
    on: true,
    reason: null,
    at: num(raw["at"]),
    teams: list(raw["teams"]).map((t) => toTeam(t, panes)).filter((t): t is TeamSummary => t !== null).slice(0, 32),
    supervisors: list(raw["supervisors"]).map((s) => toSupervisor(s, panes)).filter((s): s is TeamSupervisor => s !== null).slice(0, 16),
  };
}
/** The device reads the board through the same whitelist (a member's `paneId` is already on it). */
export const readTeamBoard = (raw: unknown): TeamBoardView => {
  if (isRecord(raw) && raw["on"] === true) return toTeamBoard({ ...raw, version: 1 });
  return toTeamBoard(raw);
};

// ---- the owner's inbox: approvals, lessons, questions to the owner ----

export interface TeamApproval {
  id: string;
  /** Who asked: a member name, `owner`, or the kind of caller (`unknown`, `legacy`). */
  requestedBy: string;
  team: string | null;
  /** The command and its arguments, as the plugin pinned them (each argument cut to 200). */
  command: string;
  args: string[];
  actionHash: string;
  createdAt: number | null;
  expiresAt: number | null;
  /** The 6-character confirmation code, when this plugin hands it to herdview (ticket 04); else null. */
  code: string | null;
  /** The owner's own privileged change (02 §3), as opposed to a request typed in an agent pane. */
  privileged: boolean;
}

export interface TeamLesson {
  id: string;
  kind: "W" | "B" | "O";
  text: string;
  evidence: string;
  scope: string;
  team: string | null;
  source: string | null;
  confidence: number | null;
  note: string | null;
  /** The hash an approval pins (plugin memory.mjs `lessonHash`): the text the owner was shown. */
  hash: string;
}

export interface TeamQuestion {
  msgId: string;
  from: string;
  team: string | null;
  body: string;
  state: string;
  createdAt: number | null;
  /** Escalated to the owner: the chain reached its cap or its asker's level timed out (03 §3.3). */
  escalated: boolean;
}

export interface TeamInbox {
  /** False when this server is not the owner by the plugin's own rule: nothing here can be confirmed. */
  owner: boolean;
  approvals: TeamApproval[];
  lessons: TeamLesson[];
  questions: TeamQuestion[];
  /** Approvals the owner confirmed in the last day and what came of each: `running` (confirmed, still executing — a
   *  workstream gate runs the tests for minutes), `done`, or `failed` with the plugin's own words. */
  recent: TeamApprovalOutcome[];
}

export interface TeamApprovalOutcome { id: string; command: string; args: string[]; state: "running" | "done" | "failed"; output: string; at: number | null; team: string | null }

function toOutcome(raw: unknown): TeamApprovalOutcome | null {
  if (!isRecord(raw)) return null;
  const approvalId = id(raw["id"], UUID);
  const state = raw["state"];
  if (!approvalId || (state !== "running" && state !== "done" && state !== "failed")) return null;
  return {
    id: approvalId, command: clean(raw["command"], 40) ?? "?", args: list(raw["args"]).map((arg) => clean(arg, 200) ?? "").slice(0, 12), state,
    output: cleanBody(raw["output"]).trim().slice(0, 600), at: num(raw["at"]), team: clean(raw["team"], 60),
  };
}

function toApproval(raw: unknown): TeamApproval | null {
  if (!isRecord(raw)) return null;
  const approvalId = id(raw["id"], UUID);
  const actionHash = id(raw["actionHash"], HASH);
  if (!approvalId || !actionHash) return null;
  const action = isRecord(raw["action"]) ? raw["action"] : null;
  const command = clean(action?.["command"] ?? raw["command"], 40) ?? "?";
  const args = list(action?.["args"] ?? raw["args"]).slice(0, 8).map((a) => clean(typeof a === "string" ? a : JSON.stringify(a), 200) ?? "").filter(Boolean);
  const code = typeof raw["code"] === "string" && CODE.test(raw["code"]) ? raw["code"] : null;
  return {
    id: approvalId,
    requestedBy: clean(raw["requestedBy"], 60) ?? "?",
    team: id(raw["team"], TEAM_NAME),
    command,
    args,
    actionHash,
    createdAt: num(raw["createdAt"]),
    expiresAt: num(raw["expiresAt"]),
    code,
    privileged: raw["privileged"] === true,
  };
}

function toLesson(raw: unknown): TeamLesson | null {
  if (!isRecord(raw)) return null;
  const lessonId = id(raw["id"], UUID);
  const hash = id(raw["hash"], HASH);
  const kind = raw["kind"];
  if (!lessonId || !hash || (kind !== "W" && kind !== "B" && kind !== "O")) return null;
  return {
    id: lessonId, kind, hash,
    text: cleanBody(raw["text"]).slice(0, 400),
    evidence: clean(raw["evidence"], 200) ?? "",
    scope: clean(raw["scope"], 20) ?? "project",
    team: id(raw["team"], TEAM_NAME),
    source: clean(raw["source"], 60),
    confidence: num(raw["confidence"]),
    note: clean(raw["note"], 200),
  };
}

function toQuestion(raw: unknown): TeamQuestion | null {
  if (!isRecord(raw)) return null;
  const msgId = id(raw["msgId"], MSG_ID);
  if (!msgId) return null;
  return {
    msgId,
    from: clean(raw["from"], 60) ?? "?",
    team: id(raw["team"], TEAM_NAME),
    body: cleanBody(raw["body"]),
    state: clean(raw["state"], 20) ?? "queued",
    createdAt: num(raw["createdAt"]),
    escalated: raw["escalated"] === true,
  };
}

export function toTeamInbox(raw: unknown): TeamInbox {
  const rec = isRecord(raw) ? raw : {};
  return {
    owner: rec["owner"] === true,
    approvals: list(rec["approvals"]).map(toApproval).filter((a): a is TeamApproval => a !== null).slice(0, 100),
    lessons: list(rec["lessons"]).map(toLesson).filter((l): l is TeamLesson => l !== null).slice(0, 100),
    questions: list(rec["questions"]).map(toQuestion).filter((q): q is TeamQuestion => q !== null).slice(0, 100),
    recent: list(rec["recent"]).map(toOutcome).filter((o): o is TeamApprovalOutcome => o !== null).slice(0, 20),
  };
}
export const readTeamInbox = toTeamInbox;

// ---- a thread: the messages and turns of one member, or of one team ----

export type ThreadEntry =
  | { kind: "msg"; msgId: string; from: string; to: string; msgKind: string; state: string; hop: number; body: string; at: number | null; label: TurnLabel | null; answerTo: string | null }
  | { kind: "turn"; id: string; member: string; seq: number | null; label: TurnLabel | null; state: string; at: number | null };

export interface TeamThread { entries: ThreadEntry[] }

function toEntry(raw: unknown): ThreadEntry | null {
  if (!isRecord(raw)) return null;
  if (raw["kind"] === "turn") {
    const turnId = clean(raw["id"], 80);
    if (!turnId) return null;
    return { kind: "turn", id: turnId, member: clean(raw["member"], 60) ?? "?", seq: num(raw["seq"]), label: isTurnLabel(raw["label"]) ? raw["label"] as TurnLabel : null, state: clean(raw["state"], 30) ?? "?", at: num(raw["at"]) };
  }
  const msgId = id(raw["msgId"], MSG_ID);
  if (!msgId) return null;
  return {
    kind: "msg", msgId,
    from: clean(raw["from"], 60) ?? "?",
    to: clean(raw["to"], 60) ?? "?",
    msgKind: clean(raw["msgKind"], 20) ?? "inform",
    state: clean(raw["state"], 30) ?? "queued",
    hop: num(raw["hop"]) ?? 0,
    body: cleanBody(raw["body"]),
    at: num(raw["at"]),
    label: isTurnLabel(raw["label"]) ? raw["label"] as TurnLabel : null,
    answerTo: id(raw["answerTo"], MSG_ID),
  };
}

export function toTeamThread(raw: unknown): TeamThread {
  const rec = isRecord(raw) ? raw : {};
  return { entries: list(rec["entries"]).map(toEntry).filter((e): e is ThreadEntry => e !== null).slice(0, 200) };
}
export const readTeamThread = toTeamThread;

/** What `team.act` answers: whether it ran, the plugin's one-line output (cut), and a new state if any. */
export interface TeamActResult { ok: boolean; output: string; state: string | null }
export function toTeamActResult(raw: unknown): TeamActResult {
  const rec = isRecord(raw) ? raw : {};
  return { ok: rec["ok"] !== false, output: clean(rec["output"] ?? rec["error"], 300) ?? "", state: clean(rec["state"], 30) };
}
export const readTeamActResult = toTeamActResult;

// ---- the confirmation code of one pending approval, for the owner's card only ----

/** What `team.code` answers: the 6-character code (`/herd confirm <code>` in an agent pane), or null when refused. */
export interface TeamCode { code: string | null }
export function toTeamCode(raw: unknown): TeamCode {
  const rec = isRecord(raw) ? raw : {};
  return { code: typeof rec["code"] === "string" && CODE.test(rec["code"]) ? rec["code"] : null };
}
export const readTeamCode = toTeamCode;

// ---- settings (ticket 08 C): which agent kinds herdgate agents may launch, and the owner's model limits ----

export interface TeamKindSetting { kind: AgentKind; driver: boolean; installed: boolean; enabled: boolean }
export interface TeamSettings {
  owner: boolean;
  /** teams.json is the approved copy, or the last approved copy is in force over a hand edit ("kept"). */
  source: string | null;
  kinds: TeamKindSetting[];
  models: { allowed: string[]; maxThinking: string | null };
}

export function toTeamSettings(raw: unknown): TeamSettings {
  const rec = isRecord(raw) ? raw : {};
  const byKind = new Map(list(rec["kinds"]).filter(isRecord).map((k) => [k["kind"], k] as const));
  const models = isRecord(rec["models"]) ? rec["models"] : {};
  return {
    owner: rec["owner"] === true,
    source: clean(rec["source"], 20),
    kinds: AGENT_KINDS.map((kind) => {
      const k = byKind.get(kind) ?? {};
      return { kind, driver: k["driver"] === true, installed: k["installed"] === true, enabled: k["enabled"] === true && k["driver"] === true };
    }),
    models: {
      allowed: list(models["allowed"]).map((m) => clean(m, 200)).filter((m): m is string => m !== null).slice(0, 50),
      maxThinking: clean(models["maxThinking"], 20),
    },
  };
}
export const readTeamSettings = toTeamSettings;
