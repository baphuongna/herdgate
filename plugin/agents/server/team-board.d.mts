// The team board's JSON (`herdgate agents team [<name>] --json`, herdgate-teams 03 §5): the stable shape
// herdview reads (ticket 07). `version` changes only when a field is renamed or removed; new fields may
// be added within a version. Times are epoch milliseconds; names are member names (or `owner`/`system`).
import type { DatabaseSync } from "node:sqlite";
import type { Actor } from "./team.mjs";
import type { TeamsConfig } from "./teams-config.mjs";
import type { PendingMain } from "./team-watch.mjs";

export interface TeamBoard {
  version: 1;
  /** When the board was read. */
  at: number;
  /** One entry per team the caller may read: every team for the owner, its own for a Lead or Peer. */
  teams: BoardTeam[];
}

export interface BoardTeam {
  team: string;
  charter: { id: string; state: "active" | "accepted" | "merged" | "closed"; goal: string; test: string; after: string[]; budget: unknown | null } | null;
  /** The live Lead, else the newest one (gone or retired). */
  lead: BoardMember | null;
  /** The team's Peers that are not retired. */
  members: BoardMember[];
  /** Open questions (queued, sent, proven or expired) with a party in this team, both ways. */
  questions: BoardQuestion[];
  gate: { workstream: string | null; tasks: BoardTask[] };
  /** Live locks the team works under: merge:<repo>, handoff:<member>, shared:<repo>:<path>. */
  locks: { name: string; holder: string; expires: number }[];
  /** Pending confirmations requested by a member of this team. */
  approvals: { id: string; requestedBy: string; action: unknown }[];
  budget: { charter: unknown | null; peers: { live: number; max: number | null }; turns: number; messages: number };
  /** What the team holds while its Lead is gone (02 §6). */
  held: { messages: number; tasks: string[]; orphans: string[] };
  /** Null when the Lead works outside a git repository. */
  branches: { work: string; int: string; intAhead: number | null; mainAhead: number | null; workAhead: number | null } | null;
  /** A merge into main waiting for the owner under refs/herdgate/pending-main/<team>. */
  pendingMain: PendingMain | null;
}

export interface BoardMember {
  member: string;
  name: string;
  role: "lead" | "peer";
  kind: "pi" | "claude" | "codex";
  /** The team state: active, gone (pane closed), orphaned (Lead gone), retired. */
  state: "active" | "gone" | "orphaned" | "retired";
  /** The worker status Herdr last showed (idle, working, blocked, gone…), or null when unknown. */
  status: string | null;
  /** Start of the open turn, if one is open. */
  since: number | null;
  paused: boolean;
  scope: string[];
  task: { task: string; state: string; branch: string | null; gate: BoardGate | null } | null;
  /** The last finished turn: its label (null when unlabelled), its state, when it ended. */
  lastTurn: { id: string; label: string | null; state: string; at: number | null } | null;
  /** Questions this member asked that are still open. */
  waiting: { msgId: string; on: string; state: string; minutesLeft: number | null }[];
}

export interface BoardQuestion { msgId: string; from: string; to: string; state: string; minutesLeft: number | null; ageMinutes: number }
export interface BoardGate { ok: boolean; at: number | null; reasons: string[] }
export interface BoardTask { task: string; state: string; member: string | null; branch: string | null; after: string[]; held: boolean; gate: BoardGate | null }

export declare const BOARD_VERSION: 1;
export declare function visibleTeams(db: DatabaseSync, actor: Actor): string[];
export declare function boardOf(db: DatabaseSync, options: { actor: Actor | { kind: "owner" }; team?: string | null; workers?: Map<string, { status: string; kind?: string }>; config?: TeamsConfig | null; now?: number }): TeamBoard;
export declare function withGit(db: DatabaseSync, board: TeamBoard, options?: { now?: number }): Promise<TeamBoard>;
export declare function boardLine(entry: BoardTeam | undefined, now?: number): string;
export declare function boardText(board: TeamBoard): string;
