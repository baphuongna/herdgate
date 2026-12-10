import { PANE_LANES, type PaneLane } from "./pane-lane.ts";

/*
 * Agents board (blueprint §13.6): the pure half of the Agents view — roster rows become board
 * items, the filter menu's groups are derived from the rows themselves (state, machine, space),
 * and a filter plus a search query narrows the rows. No React, no session: unit-tested by
 * test/agents-board.test.ts.
 */

/** The board's own states (the kit `AgentBoardState`, repeated so this file stays pure). `rechecking`
 *  is a wait a re-checking source reports that no current snapshot confirmed yet (blueprint §14 A5):
 *  the card keeps the lane of its last confirmed state and is never counted as a fresh wait.
 *  D05: `done` (Herdr báo done) and `idle` are two states; a row with no reported state is `unknown`. */
export type BoardState = "waiting" | "working" | "done" | "idle" | "unknown" | "error" | "rechecking";

/** Structurally the kit `AgentBoardItem`: the view passes these straight to `AgentBoard`. */
export interface BoardItem {
  id: string;
  title: string;
  detail?: string;
  where?: string;
  state: BoardState;
  /** The last state a current snapshot confirmed (agent-clock), for a re-checking row */
  knownState?: string | null;
  since?: number;
  history?: { label: string; time?: string }[];
}

/** One roster row, already flattened by the view (title, machine and space resolved). */
export interface AgentRowInput {
  /** The terminal key — also the board item id and the `onOpenTerminal` argument. */
  key: string;
  title: string;
  /** The terminal's own status word (`blocked` | `working` | `done` | `idle` | …), if reported. */
  state: string | null | undefined;
  /** The status message — for a waiting pane, its question. */
  msg?: string;
  machineId: string;
  machineLabel: string;
  space: string;
  /** ms epoch this page first saw the row in its current state. */
  since?: number;
  /** Waiting in the last confirmed snapshot while its source is re-checked: shown, never opened. */
  rechecking?: boolean;
  /** The last state a current snapshot confirmed for this row (agent-clock `confirmedState`); null before any. */
  knownState?: string | null;
  /** The agent program (`pi`, `claude`, …): agent-roster `agentProgramOf`. */
  agent?: string | null;
  /** Where the agent runs (shortened cwd). */
  path?: string | null;
  /** What the agent is doing, when its terminal title says so. */
  activity?: string | null;
}

/** One lane of the board, which is also the "state" filter's option id: the five pane lanes of D05 (`pane-lane.ts`). */
export type LaneId = PaneLane;
export const LANES: readonly LaneId[] = PANE_LANES;

export const FILTER_GROUPS = ["state", "machine", "space"] as const;
export type FilterGroupId = (typeof FILTER_GROUPS)[number];

/** Picked option ids per group id (the kit `FilterValue`). */
export type AgentsFilter = Record<string, string[]>;

/** Structurally the kit `FilterGroup`. */
export interface BoardFilterGroup {
  id: string;
  label: string;
  options: { id: string; label: string }[];
}

export interface FilterLabels {
  groups: Record<FilterGroupId, string>;
  lanes: Record<LaneId, string>;
  /** The state filter's fourth option: rows whose source is being re-checked, whatever lane they keep. */
  rechecking: string;
}

/** The state filter's option ids: the five lanes, plus `rechecking`. */
export const STATE_OPTIONS = [...LANES, "rechecking"] as const;

/** Option ids a device stored before D05 (three lanes); read back as the lane they named. */
const LEGACY_LANE: Readonly<Record<string, LaneId>> = { needs: "waiting" };

/** Separates a group id from an option id when the filter is stored as a flat string list. */
const PREF_SEPARATOR = "\u0000";

export function boardStateOf(state: string | null | undefined, rechecking = false): BoardState {
  if (rechecking) return "rechecking";
  return boardStateOfConfirmed(state);
}

/** The state of a row a current snapshot confirmed (D05: no reported state is `unknown`, never `idle`). */
export function boardStateOfConfirmed(state: string | null | undefined): BoardState {
  if (state === "blocked") return "waiting";
  if (state === "working") return "working";
  if (state === "done") return "done";
  if (state === "idle") return "idle";
  return "unknown";
}

/** The lane of a board state. A re-checking row keeps the lane of the last state a current snapshot
 *  confirmed for it; one this page never saw confirmed is "chưa biết" (D05: no data is not guessed —
 *  it used to be placed among the running rows). */
export function laneOf(state: BoardState, knownState?: string | null): LaneId {
  if (state === "rechecking") return knownState == null ? "unknown" : laneOf(boardStateOfConfirmed(knownState));
  if (state === "waiting" || state === "error") return "waiting";
  if (state === "working") return "running";
  if (state === "done") return "done";
  if (state === "idle") return "idle";
  return "unknown";
}

const laneOfRow = (row: Pick<AgentRowInput, "state" | "rechecking" | "knownState">): LaneId =>
  laneOf(boardStateOf(row.state, row.rechecking), row.knownState);

/** The state filter's option ids a row matches: its lane, and `rechecking` while its source is re-checked. */
const stateIdsOf = (row: Pick<AgentRowInput, "state" | "rechecking" | "knownState">): string[] =>
  [laneOfRow(row), ...(row.rechecking ? ["rechecking"] : [])];

/**
 * How many rows each lane holds, plus the rows whose source is being re-checked — the numbers the lane
 * filter carries beside its words (blocks/mission-control): a count is read from the same rows the board
 * draws, so the two can never disagree. A row counts once in its lane and, while re-checked, once more in
 * `rechecking` (it is a second question, not a sixth lane).
 */
export function laneCounts(rows: readonly AgentRowInput[]): Record<LaneId, number> & { rechecking: number; total: number } {
  const counts = Object.fromEntries([...LANES, "rechecking"].map((lane) => [lane, 0])) as Record<LaneId, number> & { rechecking: number };
  for (const row of rows) {
    counts[laneOfRow(row)] += 1;
    if (row.rechecking) counts.rechecking += 1;
  }
  return { ...counts, total: rows.length };
}

/**
 * The one lane a filter names, or null for "every lane". The lane filter is a radiogroup — one lane at a
 * time (mission-control's model) — so a preference stored by an older build with several lanes keeps its
 * first; the view writes that back, and the control never claims "all" while the board hides rows.
 */
export function singleLane(filter: AgentsFilter): LaneId | null {
  const picked = filter.state ?? [];
  const first = picked.find((id) => (LANES as readonly string[]).includes(id));
  return first === undefined ? null : (first as LaneId);
}

/** The filter with at most one lane picked. Same object when it already is (no needless write). */
export function oneLane(filter: AgentsFilter): AgentsFilter {
  const lane = singleLane(filter);
  const picked = filter.state ?? [];
  return lane === null || (picked.length === 1 && picked[0] === lane) ? filter : { ...filter, state: [lane] };
}

/** States only an agent reports; a plain shell sits at `idle`/`unknown` or reports nothing. */
const AGENT_STATES: ReadonlySet<string> = new Set(["blocked", "working", "done"]);

/**
 * Whether a row belongs on the Agents board: a known agent program, or a terminal reporting a state
 * only an agent reports. A re-checking row always stays: its last wait must remain visible.
 * Shells, Spaces and idle terminals are not agents and never reach the board.
 */
export function isAgentRow(row: Pick<AgentRowInput, "state" | "agent" | "rechecking">): boolean {
  if (row.rechecking) return true;
  if (row.agent != null && row.agent.trim() !== "") return true;
  return row.state != null && AGENT_STATES.has(row.state);
}

/** "Machine › Space", skipping an empty part and a space that only repeats the machine. */
export function whereOf(row: Pick<AgentRowInput, "machineLabel" | "space">): string {
  const parts = [row.machineLabel.trim(), row.space.trim()].filter((part) => part !== "");
  if (parts.length === 2 && parts[0] === parts[1]) return parts[0]!;
  return parts.join(" › ");
}

/** The card's one line: the pane's own message, or the fallback a waiting pane gets without one. */
export function detailOf(row: Pick<AgentRowInput, "msg" | "state" | "rechecking" | "knownState">, waitingFallback?: string): string | undefined {
  const msg = row.msg?.trim();
  if (msg) return msg;
  // A re-checking row that last waited keeps the lane and the fallback; one this page never saw confirmed runs.
  return laneOfRow(row) === "waiting" ? waitingFallback : undefined;
}

/** Lane first (cần bạn → đang chạy → xong việc → rảnh → chưa biết), then the longest-held state first; ties keep the title order. */
export function sortRows(rows: readonly AgentRowInput[]): AgentRowInput[] {
  const rank = (row: AgentRowInput): number => LANES.indexOf(laneOfRow(row));
  return [...rows].sort((a, b) =>
    rank(a) - rank(b) ||
    (a.since ?? Number.MAX_SAFE_INTEGER) - (b.since ?? Number.MAX_SAFE_INTEGER) ||
    a.title.localeCompare(b.title));
}

/** "Machine › Space · path": where the agent runs, every part optional. */
export function placeOf(row: Pick<AgentRowInput, "machineLabel" | "space" | "path">): string {
  return [whereOf(row), row.path?.trim() ?? ""].filter((part) => part !== "").join(" · ");
}

/**
 * The card's description, which the board clamps to two lines: what the agent is doing (its
 * message, the waiting fallback, or its live title), then where it runs. The kit shows `where` only
 * in the expanded fold, so the place is said here too.
 */
export function cardLineOf(row: AgentRowInput, waitingFallback?: string): string | undefined {
  const what = detailOf(row, waitingFallback) ?? (row.activity?.trim() || undefined);
  const text = [what ?? "", placeOf(row)].filter((part) => part !== "").join(" — ");
  return text === "" ? undefined : text;
}

export function toBoardItem(row: AgentRowInput, options: { waitingFallback?: string; history?: BoardItem["history"] } = {}): BoardItem {
  const detail = cardLineOf(row, options.waitingFallback);
  const where = whereOf(row);
  return {
    id: row.key,
    title: row.title,
    state: boardStateOf(row.state, row.rechecking),
    ...(row.rechecking ? { knownState: row.knownState ?? null } : {}),
    ...(detail !== undefined ? { detail } : {}),
    ...(where !== "" ? { where } : {}),
    ...(row.since !== undefined ? { since: row.since } : {}),
    ...(options.history !== undefined && options.history.length > 0 ? { history: options.history } : {}),
  };
}

function uniqueOptions(pairs: readonly { id: string; label: string }[]): { id: string; label: string }[] {
  const byId = new Map<string, string>();
  for (const pair of pairs) if (pair.id !== "" && !byId.has(pair.id)) byId.set(pair.id, pair.label);
  return [...byId].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label));
}

/** The menu's groups, derived from the rows: a machine or space nobody runs on is never offered. */
export function filterGroups(rows: readonly AgentRowInput[], labels: FilterLabels): BoardFilterGroup[] {
  const groups: BoardFilterGroup[] = [
    { id: "state", label: labels.groups.state,
      options: [...LANES.map((lane) => ({ id: lane, label: labels.lanes[lane] })), { id: "rechecking", label: labels.rechecking }] },
  ];
  const machines = uniqueOptions(rows.map((row) => ({ id: row.machineId, label: row.machineLabel || row.machineId })));
  if (machines.length > 0) groups.push({ id: "machine", label: labels.groups.machine, options: machines });
  const spaces = uniqueOptions(rows.map((row) => ({ id: row.space, label: row.space })));
  if (spaces.length > 0) groups.push({ id: "space", label: labels.groups.space, options: spaces });
  return groups;
}

export function isFilterActive(filter: AgentsFilter): boolean {
  return Object.values(filter).some((ids) => ids.length > 0);
}

function matchesGroup(filter: AgentsFilter, group: FilterGroupId, value: string): boolean {
  const picked = filter[group] ?? [];
  return picked.length === 0 || picked.includes(value);
}

function matchesQuery(row: AgentRowInput, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === "") return true;
  return [row.title, row.msg ?? "", row.machineLabel, row.space, row.key, row.agent ?? "", row.path ?? "", row.activity ?? ""]
    .some((text) => text.toLocaleLowerCase().includes(needle));
}

/** Within a group the options are OR'd; across groups (and with the query) they are AND'd. */
export function applyFilter(rows: readonly AgentRowInput[], filter: AgentsFilter, query = ""): AgentRowInput[] {
  return rows.filter((row) => {
    const picked = filter.state ?? [];
    const byState = picked.length === 0 || picked.some((id) => stateIdsOf(row).includes(id));
    return byState &&
    matchesGroup(filter, "machine", row.machineId) &&
      matchesGroup(filter, "space", row.space) &&
      matchesQuery(row, query);
  });
}

/** Preferences hold flat string lists, so a filter is stored as `group\0option` pairs. */
export function encodeFilter(filter: AgentsFilter): string[] {
  return FILTER_GROUPS.flatMap((group) => (filter[group] ?? []).map((id) => `${group}${PREF_SEPARATOR}${id}`));
}

/** Reads a stored filter back; unknown groups and malformed entries are dropped, never guessed. */
export function decodeFilter(stored: readonly unknown[]): AgentsFilter {
  const filter: AgentsFilter = {};
  for (const entry of stored) {
    if (typeof entry !== "string") continue;
    const at = entry.indexOf(PREF_SEPARATOR);
    if (at <= 0) continue;
    const group = entry.slice(0, at);
    let id = entry.slice(at + 1);
    if (group === "state" && LEGACY_LANE[id]) id = LEGACY_LANE[id]!;
    if (!(FILTER_GROUPS as readonly string[]).includes(group) || id === "") continue;
    const ids = filter[group] ?? [];
    if (!ids.includes(id)) filter[group] = [...ids, id];
  }
  return filter;
}

/** What this page saw happen to one pane (the alert log), oldest first, at most `limit` entries. */
export interface HistoryEvent {
  kind: string;
  at: number;
}

export function historyOf(key: string, events: readonly (HistoryEvent & { terminalKey: string })[], limit = 4): HistoryEvent[] {
  return events
    .filter((event) => event.terminalKey === key)
    .map(({ kind, at }) => ({ kind, at }))
    .sort((a, b) => a.at - b.at)
    .slice(-limit);
}
