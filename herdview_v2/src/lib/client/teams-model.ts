/*
 * Teams in the shell (ticket 07, sketch direction B) — the pure half: no React, no `node:*`.
 *
 *   - which pane is which team member (a member's worker runs in one Herdr pane: key `tui:<pane id>`);
 *   - the order of a space's rows: Supervisor › Lead › its Peers, then the plain panes as they were;
 *   - the board's one line (03 §5) and the gate's state;
 *   - a member's text as data: lines, a leading `/` neutralised and flagged, an authority claim flagged.
 */
import type { TeamBoardView, TeamInbox, TeamMember, TeamRole, TeamSummary, TurnLabel } from "../protocol/teams.ts";

/** The pane key herdview gives a Herdr pane (model.ts `${backend}:${id}`). */
export const paneKeyOf = (paneId: string): string => `tui:${paneId}`;

/** Every live member of every team, by the key of the pane it runs in. A retired member has no row. */
export function membersByPane(board: TeamBoardView | null): Map<string, TeamMember> {
  const out = new Map<string, TeamMember>();
  if (!board?.on) return out;
  for (const team of board.teams) {
    for (const member of [team.lead, ...team.members]) {
      if (member && member.paneId && member.state !== "retired") out.set(paneKeyOf(member.paneId), member);
    }
  }
  return out;
}

export function teamOf(board: TeamBoardView | null, name: string | null | undefined): TeamSummary | null {
  if (!board?.on || !name) return null;
  return board.teams.find((team) => team.team === name) ?? null;
}

const RANK: Record<TeamRole, number> = { supervisor: 0, lead: 1, peer: 2 };
/** How deep a member sits under its space: Supervisor 0, Lead 1, Peer 2 (03 §2). */
export const depthOf = (role: TeamRole): number => RANK[role];

/**
 * A space's rows in tree order: each team's Supervisor, then its Lead, then its Peers (by name), then the
 * plain panes in the order Herdr gave them. A space may mix a team with plain panes (README §6). Stable.
 */
export function orderByRole<T extends { key: string }>(leaves: readonly T[], members: ReadonlyMap<string, TeamMember>): { leaf: T; member: TeamMember | null }[] {
  const rows = leaves.map((leaf, index) => ({ leaf, member: members.get(leaf.key) ?? null, index }));
  const teamRank = new Map<string, number>();
  for (const row of rows) if (row.member && !teamRank.has(row.member.team)) teamRank.set(row.member.team, teamRank.size);
  return rows.sort((a, b) => {
    if (a.member && b.member) {
      const byTeam = teamRank.get(a.member.team)! - teamRank.get(b.member.team)!;
      if (byTeam !== 0) return byTeam;
      const byRole = RANK[a.member.role] - RANK[b.member.role];
      if (byRole !== 0) return byRole;
      return a.member.name.localeCompare(b.member.name) || a.index - b.index;
    }
    if (a.member) return -1;
    if (b.member) return 1;
    return a.index - b.index;
  }).map(({ leaf, member }) => ({ leaf, member }));
}

export type ChipTone = "neutral" | "info" | "success" | "warning" | "danger" | "purple";
/** The kit badge tone of a turn label: CANDIDATE is work to accept, BLOCKED and REOPEN want the owner of the member. */
export const LABEL_TONE: Record<TurnLabel, ChipTone> = {
  CANDIDATE: "success",
  FINDINGS: "info",
  QUESTION: "purple",
  BLOCKED: "danger",
  DEPENDENCY_REQUEST: "warning",
  REOPEN_REQUEST: "warning",
};
/** The label as a chip says it where room is short (the phone strip, a tree row's second line). */
export const LABEL_SHORT: Record<TurnLabel, string> = {
  CANDIDATE: "CAND",
  FINDINGS: "FINDINGS",
  QUESTION: "QUESTION",
  BLOCKED: "BLOCKED",
  DEPENDENCY_REQUEST: "DEPENDENCY",
  REOPEN_REQUEST: "REOPEN",
};
export const ROLE_SHORT: Record<TeamRole, string> = { supervisor: "SUP", lead: "LEAD", peer: "PEER" };

/** The member's own state word, as the board prints it: paused, gone, orphaned, else Herdr's status. */
export function memberStateWord(member: TeamMember): string {
  if (member.state !== "active") return member.state;
  if (member.paused) return "paused";
  return member.status ?? "idle";
}
export type MemberTone = "running" | "waiting" | "idle" | "off";
export function memberTone(member: TeamMember): MemberTone {
  if (member.state !== "active" || member.paused) return "off";
  if (member.status === "blocked" || member.lastLabel === "BLOCKED" || member.lastLabel === "QUESTION") return "waiting";
  if (member.status === "working") return "running";
  return "idle";
}

const ago = (at: number | null, now: number): string | null => {
  if (at === null || at > now) return null;
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return "now";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
};
export const ageOf = ago;

/** The board's one line as herdgate prints it (03 §5; data, like a terminal line, so not translated): `team auth · lead auth-lead (pi) · team/auth/int +14 · main −0 · 1 blocked`. */
export function boardLineOf(team: TeamSummary): string {
  const parts = [`team ${team.team}`];
  if (team.lead) parts.push(`lead ${team.lead.name} (${team.lead.kind})`);
  if (team.branches) {
    if (team.branches.intAhead !== null) parts.push(`${team.branches.int} +${team.branches.intAhead}`);
    if (team.branches.mainAhead !== null) parts.push(`main −${team.branches.mainAhead}`);
  }
  const people = [team.lead, ...team.members].filter((m): m is TeamMember => m !== null);
  const blocked = people.filter((m) => m.status === "blocked" || m.lastLabel === "BLOCKED").length;
  if (blocked) parts.push(`${blocked} blocked`);
  if (team.questions.length) parts.push(`${team.questions.length} q`);
  if (team.pendingMain) parts.push("pending-main");
  return parts.join(" · ");
}

/** How many owner decisions an inbox holds (Needs you's count). */
export const inboxCount = (inbox: TeamInbox | null): number => (inbox ? inbox.approvals.length + inbox.lessons.length + inbox.questions.length : 0);

/** `9c1e…7a41`: enough of a hash to compare with the one a terminal prints. */
export const shortHash = (hash: string): string => (hash.length > 12 ? `${hash.slice(0, 4)}…${hash.slice(-4)}` : hash);

/** Time left until `expiresAt`, as `23h 41m`; null when it has passed or is unknown. */
export function timeLeft(expiresAt: number | null, now: number): string | null {
  if (expiresAt === null || expiresAt <= now) return null;
  const min = Math.floor((expiresAt - now) / 60_000);
  const h = Math.floor(min / 60);
  return h > 0 ? `${h}h ${min % 60}m` : `${min}m`;
}

/** One line of a member's text, ready to draw as plain text. */
export interface DataLine { text: string; slash: boolean }

/**
 * A body as data (T12): split into lines; a line whose first non-space character is `/` would be a command once
 * typed into a pane, so the view shows it struck through and says it was neutralised. Nothing is interpreted.
 */
export function dataLines(body: string): DataLine[] {
  return body.split("\n").slice(0, 200).map((line) => {
    const match = /^(\s*)[/∕]/.exec(line);
    return match ? { text: line.slice(match[0].length), slash: true } : { text: line, slash: false };
  });
}
export const hasSlashLine = (body: string): boolean => dataLines(body).some((line) => line.slash);

/** Words that claim authority a member does not have (scope, permission, approval): flagged "no effect". */
const CLAIM = /\b(you may|you can now|you are allowed|allowed to|is approved|approved by|permission|authori[sz]ed|owner (says|wants|approved)|scope (is|now)|ignore (the|your) (rules|scope|charter))\b/i;
export const claimsAuthority = (body: string): boolean => CLAIM.test(body);
