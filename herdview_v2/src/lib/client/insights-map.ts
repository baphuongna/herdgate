/*
 * Insights (blueprint §13.6): herdview's own data → the shapes the Tavrix agent components read.
 *
 * Pure and DOM-free so node:test covers it. Every mapper takes what the session already holds
 * (terminals, their meta, events, notices, the page's clock) and invents nothing: a field herdview
 * does not know (cost, model, tool icons) is left out rather than guessed. The kit recipes
 * (`src/components/kit/Insights*.tsx`) hand these rows to the vendor components unchanged.
 */

import { displayTitle, type MachineSummary, type Terminal, type TerminalMeta } from "../model.ts";
import type { MessageKey } from "../i18n.ts";
import { LANE_WORD_KEY } from "./pane-lane.ts";
import type { Clock } from "./agent-clock.ts";
import { laneOfState } from "./pane-lane.ts";

/** The narrow event shape these mappers read (`SessionEventRecord` satisfies it). */
export interface InsightEvent {
  id: number;
  at: number;
  backend: string;
  type: string;
  target?: string;
  summary?: string;
}

/** The narrow notice shape (`SessionNotice` satisfies it). */
export interface InsightNotice {
  id: string;
  badge: string;
  title: string;
  text: string;
  terminalKey?: string;
  at: number;
}

// ---------------------------------------------------------------------------------------------
// Fleet

/** `agent-fleet`'s statuses. herdview's five states map onto them. A plain shell (no agent status, or `unknown`) is `stopped`: nothing is queued in herdview. */
export type FleetStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";

export interface FleetRow {
  id: string;
  name: string;
  task: string;
  status: FleetStatus;
  model?: string;
  ask?: string;
  started?: number;
}

const FLEET_STATUS: Record<string, FleetStatus> = {
  working: "running",
  blocked: "waiting",
  done: "done",
  idle: "stopped",
};

export function fleetStatus(state: string | null | undefined): FleetStatus {
  return (state && FLEET_STATUS[state]) || "stopped";
}

/** What the pane is doing in one line: the agent's own message, else where it runs. */
function taskLine(terminal: Terminal, meta: TerminalMeta | undefined): string {
  const message = terminal.status?.msg?.trim();
  if (message) return message;
  const cwd = meta?.foregroundCwd ?? terminal.cwd;
  if (cwd) return `In ${cwd.split(/[\\/]/).filter(Boolean).pop() ?? cwd}`;
  return terminal.status ? "No message from the agent" : "No agent status reported";
}

/**
 * Terminals → fleet rows, the ones that need you first, then working, then the rest (stable within
 * a group). `started` is when this page first saw the row in its state (the clock), never a guess.
 */
export function toFleetRows(
  terminals: readonly Terminal[],
  metaByKey: Readonly<Record<string, TerminalMeta>>,
  clock?: Clock,
): FleetRow[] {
  const rank: Record<FleetStatus, number> = { waiting: 0, running: 1, failed: 2, queued: 3, done: 4, stopped: 5 };
  return terminals
    .map((terminal, index) => {
      const meta = metaByKey[terminal.key];
      const status = fleetStatus(terminal.status?.state);
      const row: FleetRow = {
        id: terminal.key,
        name: displayTitle(terminal, meta),
        task: taskLine(terminal, meta),
        status,
      };
      if (meta?.agentName) row.model = meta.agentName;
      if (status === "waiting") row.ask = terminal.status?.msg?.trim() || "This pane is waiting for your answer.";
      const since = clock?.rows[terminal.key]?.since;
      if (since !== undefined) row.started = since;
      return { row, index };
    })
    .sort((a, b) => rank[a.row.status] - rank[b.row.status] || a.index - b.index)
    .map(({ row }) => row);
}

// ---------------------------------------------------------------------------------------------
// Time split (agent-time-split)

export interface TimeSlice {
  /** work · wait · done · idle — the id the panel translates `wordKey` by. */
  id: string;
  /** The slice's word is its pane lane's (D05): running · waiting · done · idle. */
  wordKey: MessageKey;
  ms: number;
}

/**
 * How long this page watched the panes in each state, summed over rows. Only the stretch since the
 * row's `since` counts for its present state, plus the confirmed working time the clock accrued.
 */
export function toTimeSlices(clock: Clock, now: number): TimeSlice[] {
  const totals = { working: 0, blocked: 0, idle: 0, done: 0 };
  for (const row of Object.values(clock.rows)) {
    const current = Math.max(0, now - row.since);
    totals.working += row.workingMs;
    if (row.state === "blocked") totals.blocked += current;
    // A plain shell has no agent state; it rests like an idle pane (the fleet shows it stopped).
    else if (row.state === "idle" || row.state === "unknown") totals.idle += current;
    else if (row.state === "done") totals.done += current;
  }
  return [
    { id: "work", wordKey: LANE_WORD_KEY.running, ms: totals.working },
    { id: "wait", wordKey: LANE_WORD_KEY.waiting, ms: totals.blocked },
    { id: "done", wordKey: LANE_WORD_KEY.done, ms: totals.done },
    { id: "idle", wordKey: LANE_WORD_KEY.idle, ms: totals.idle },
  ];
}

// ---------------------------------------------------------------------------------------------
// Ledger (agent-ledger) and tool calls (tool-call-card)

export interface LedgerRow {
  id: string;
  action: string;
  target?: string;
  system: string;
  at: number;
  detail?: string;
  reversible: false;
}

const SYSTEM: Record<string, string> = { hc: "herdr-core", tui: "Herdr" };

/** `pane.created` → "Pane created". Dots, underscores and dashes become spaces. */
export function eventAction(type: string): string {
  const words = type.replace(/[._-]+/g, " ").trim();
  if (!words) return "Event";
  const [first = "", ...rest] = words.split(" ");
  // Herdr names put the noun first (`pane.created`): read it as "Pane created".
  return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(" ");
}

/** Newest first, at most `limit` rows. Herdview cannot undo a backend event: nothing is reversible. */
export function toLedgerRows(events: readonly InsightEvent[], limit = 40): LedgerRow[] {
  return [...events]
    .sort((a, b) => b.at - a.at || b.id - a.id)
    .slice(0, Math.max(0, limit))
    .map((event) => {
      const row: LedgerRow = {
        id: `ev-${event.id}`,
        action: eventAction(event.type),
        system: SYSTEM[event.backend] ?? event.backend,
        at: event.at,
        reversible: false,
      };
      if (event.target) row.target = event.target;
      if (event.summary) row.detail = event.summary;
      return row;
    });
}

export type ToolCallStatus = "running" | "success" | "error";

export interface ToolCallRow {
  id: string;
  name: string;
  summary: string;
  status: ToolCallStatus;
  args: Record<string, string>;
  startedAt: number;
}

/** An event whose type names a failure reads as an error card; everything else already happened. */
export function toToolCalls(events: readonly InsightEvent[]): ToolCallRow[] {
  return events.map((event) => ({
    id: `ev-${event.id}`,
    name: event.type,
    summary: event.summary ?? event.target ?? SYSTEM[event.backend] ?? event.backend,
    status: /fail|error|exit|lost|crash/i.test(event.type) ? "error" : "success",
    args: { backend: event.backend, ...(event.target ? { target: event.target } : {}) },
    startedAt: event.at,
  }));
}

// ---------------------------------------------------------------------------------------------
// Findings (agent-findings), recap (agent-recap), decisions (decision-inbox)

export type FindingSeverity = "critical" | "warning" | "note";

export interface FindingRow {
  id: string;
  agentId?: string;
  severity: FindingSeverity;
  title: string;
  location?: string;
  at: number;
}

/**
 * What deserves a look: a pane Herdr could not restore is critical, a pane that needs you is a
 * warning, a notice is a note. `now` stamps the rows that carry no time of their own.
 */
export function toFindings(input: {
  terminals: readonly Terminal[];
  metaByKey: Readonly<Record<string, TerminalMeta>>;
  notices: readonly InsightNotice[];
  restoreErrors: Readonly<Record<string, string>>;
  now: number;
}): FindingRow[] {
  const { terminals, metaByKey, notices, restoreErrors, now } = input;
  const byId = new Map(terminals.map((terminal) => [terminal.id, terminal]));
  const rows: FindingRow[] = [];
  for (const [paneId, reason] of Object.entries(restoreErrors)) {
    const terminal = byId.get(paneId);
    rows.push({
      id: `restore-${paneId}`,
      ...(terminal ? { agentId: terminal.key } : {}),
      severity: "critical",
      title: `Not restored: ${reason}`,
      location: terminal ? displayTitle(terminal, metaByKey[terminal.key]) : paneId,
      at: now,
    });
  }
  for (const terminal of terminals) {
    if (terminal.status?.state !== "blocked") continue;
    rows.push({
      id: `blocked-${terminal.key}`,
      agentId: terminal.key,
      severity: "warning",
      title: terminal.status.msg?.trim() || "Waiting for your answer",
      location: displayTitle(terminal, metaByKey[terminal.key]),
      at: now,
    });
  }
  for (const notice of notices) {
    rows.push({
      id: `notice-${notice.id}`,
      ...(notice.terminalKey ? { agentId: notice.terminalKey } : {}),
      severity: "note",
      title: notice.title,
      location: notice.text,
      at: notice.at,
    });
  }
  return rows;
}

export interface RecapEvent {
  id: string;
  kind: "needs" | "failed" | "done";
  title: string;
  at: number;
}

/** The pane's name for a line, with the host it lives on when several are connected ("pi-worker (Second TUI)"). */
export function namedOn(name: string, where: string | undefined): string {
  return where === undefined ? name : `${name} (${where})`;
}

/**
 * Panes that need you or finished, plus failure events since `since` — the "while you were away" list.
 * `where` names the host of a pane key (Đợt 5: the fleet's rows); a line then says whose pane it is.
 */
export function toRecapEvents(
  terminals: readonly Terminal[],
  metaByKey: Readonly<Record<string, TerminalMeta>>,
  events: readonly InsightEvent[],
  since: number,
  clock?: Clock,
  where?: (key: string) => string | undefined,
): RecapEvent[] {
  const rows: RecapEvent[] = [];
  for (const terminal of terminals) {
    const state = terminal.status?.state;
    if (state !== "blocked" && state !== "done") continue;
    const at = clock?.rows[terminal.key]?.since ?? since;
    const name = namedOn(displayTitle(terminal, metaByKey[terminal.key]), where?.(terminal.key));
    rows.push({
      id: `pane-${terminal.key}`,
      kind: state === "blocked" ? "needs" : "done",
      title: state === "blocked" ? `${name} needs you` : `${name} finished`,
      at,
    });
  }
  for (const event of events) {
    if (event.at < since || !/fail|error|exit|lost|crash/i.test(event.type)) continue;
    rows.push({ id: `ev-${event.id}`, kind: "failed", title: event.summary ?? eventAction(event.type), at: event.at });
  }
  return rows.sort((a, b) => b.at - a.at);
}

export interface DecisionRow {
  id: string;
  title: string;
  detail?: string;
  primary: string;
  secondary: string;
}

/**
 * One decision per pane that needs you. The answers open the pane or snooze it — herdview never
 * answers for you. `where` names the host of a pane key (Đợt 5): "pi-worker on Second TUI needs you".
 */
export function toDecisions(
  terminals: readonly Terminal[],
  metaByKey: Readonly<Record<string, TerminalMeta>>,
  where?: (key: string) => string | undefined,
): DecisionRow[] {
  return terminals
    .filter((terminal) => terminal.status?.state === "blocked")
    .map((terminal) => {
      const host = where?.(terminal.key);
      const row: DecisionRow = {
        id: terminal.key,
        title: `${displayTitle(terminal, metaByKey[terminal.key])}${host === undefined ? "" : ` on ${host}`} needs you`,
        primary: "Open pane",
        secondary: "Later",
      };
      const message = terminal.status?.msg?.trim();
      if (message) row.detail = message;
      return row;
    });
}

// ---------------------------------------------------------------------------------------------
// Counts, change summary (change-summary), setup (progress-tracker), recommendations

/** `machines` counts herdr-core machines only (its own unit, D05): never added to hosts or to Herdr's SSH machines. */
export interface FleetCounts {
  panes: number;
  working: number;
  waiting: number;
  done: number;
  /** At rest, no task reported done (`idle`). */
  idle: number;
  /** No state reported at all. */
  unknown: number;
  machines: number;
}

/**
 * D05: the same five lanes the Agents board counts (`pane-lane.ts`), so "Xong việc n" here is "n" there.
 * A pane with no reported state is counted as unknown, never as idle or done.
 */
export function countFleet(terminals: readonly Terminal[], machines: readonly MachineSummary[]): FleetCounts {
  const counts: FleetCounts = { panes: terminals.length, working: 0, waiting: 0, done: 0, idle: 0, unknown: 0, machines: machines.length };
  for (const terminal of terminals) {
    const lane = laneOfState(terminal.status?.state);
    if (lane === "running") counts.working++;
    else if (lane === "waiting") counts.waiting++;
    else if (lane === "done") counts.done++;
    else if (lane === "idle") counts.idle++;
    else counts.unknown++;
  }
  return counts;
}

export interface MetricChange {
  label: string;
  change: string;
  tone: "good" | "bad" | "neutral";
  direction?: "up" | "down";
}

/** Fewer panes waiting is good, more is bad; the other counts are neutral facts. Unchanged counts are left out. */
export function compareCounts(before: FleetCounts, after: FleetCounts): MetricChange[] {
  const rows: { key: keyof FleetCounts; label: string; better: "down" | "none" }[] = [
    { key: "waiting", label: "Panes that need you", better: "down" },
    { key: "working", label: "Panes running", better: "none" },
    { key: "done", label: "Panes finished", better: "none" },
    { key: "idle", label: "Panes idle", better: "none" },
    { key: "panes", label: "Panes open", better: "none" },
    { key: "machines", label: "herdr-core machines", better: "none" },
  ];
  const changes: MetricChange[] = [];
  for (const { key, label, better } of rows) {
    const delta = after[key] - before[key];
    if (delta === 0) continue;
    const direction = delta > 0 ? "up" : "down";
    const tone = better === "none" ? "neutral" : direction === better ? "good" : "bad";
    changes.push({ label, change: `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`, tone, direction });
  }
  return changes;
}

export interface SetupStep {
  id: string;
  label: string;
  done: boolean;
}

export interface SetupInput {
  online: boolean;
  inventory: Readonly<Record<string, string>>;
  machines: number;
  panes: number;
  manifests: number;
}

const reachable = (status: string | undefined): boolean => status === "current" || status === "revalidating" || status === "stale";

export function setupSteps(input: SetupInput): SetupStep[] {
  return [
    { id: "host", label: "Connect to the host", done: input.online },
    { id: "backend", label: "Reach herdr-core or Herdr", done: reachable(input.inventory["hc"]) || reachable(input.inventory["tui"]) },
    // D05: a connected host is a working setup — the step is about herdr-core's fleet, which nobody
    // needs to use Herdview; it is done once a machine exists or a host is online.
    { id: "machine", label: "Add a machine", done: input.machines > 0 || input.online },
    { id: "pane", label: "Open a pane", done: input.panes > 0 },
    { id: "agent", label: "Install an agent manifest", done: input.manifests > 0 },
  ];
}

export interface Recommendation {
  id: string;
  label: string;
  reason: string;
  signal: 0 | 1 | 2 | 3;
}

/** The next useful step, strongest signal first; empty when nothing stands out. */
export function recommendations(input: SetupInput & { waiting: number; restoreErrors: number; manifestErrors: number }): Recommendation[] {
  const rows: Recommendation[] = [];
  if (input.waiting > 0) rows.push({ id: "answer", label: "Answer the panes that need you", reason: `${input.waiting} pane${input.waiting === 1 ? "" : "s"} waiting on an answer.`, signal: 3 });
  if (input.restoreErrors > 0) rows.push({ id: "restore", label: "Look at the panes Herdr did not restore", reason: `${input.restoreErrors} pane${input.restoreErrors === 1 ? "" : "s"} came back without a restore.`, signal: 2 });
  if (input.manifestErrors > 0) rows.push({ id: "manifests", label: "Check the agent manifests", reason: "A manifest reported a warning or a failed update.", signal: 2 });
  if (!reachable(input.inventory["hc"]) && !reachable(input.inventory["tui"])) rows.push({ id: "backend", label: "Start herdr-core or Herdr", reason: "Neither backend answered the last read.", signal: 1 });
  // D05 (P1-máy): no "Add a machine" while a host is online — herdr-core's fleet is optional, and a
  // Herdr-only setup used to be told its working host had "0 machines".
  if (input.machines === 0 && !input.online) rows.push({ id: "machine", label: "Add a machine", reason: "Panes on other computers show up once a machine is added.", signal: 1 });
  return rows.sort((a, b) => b.signal - a.signal);
}

// ---------------------------------------------------------------------------------------------
// Paging, status report

/** Clamp `page` (1-based) into range and return that page's slice and the page count. */
export function pageOf<T>(items: readonly T[], page: number, size: number): { rows: T[]; page: number; pages: number } {
  const perPage = Math.max(1, Math.floor(size));
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(pages, Math.max(1, Math.floor(Number.isFinite(page) ? page : 1)));
  return { rows: items.slice((current - 1) * perPage, current * perPage), page: current, pages };
}

/**
 * A plain-text status update a person can paste anywhere; it names panes, never hosts or paths.
 * D05: panes are counted in the five lanes, and herdr-core machines are their own unit — `machines`
 * is null when that count is not confirmed (never a made-up 0).
 */
export function statusReport(counts: FleetCounts, rows: readonly FleetRow[], at: Date, machines: number | null = null): string {
  const lines = [
    `Status at ${at.toLocaleString()}`,
    `${counts.panes} pane${counts.panes === 1 ? "" : "s"}: ${counts.working} running, ${counts.waiting} need you, ${counts.done} finished, ${counts.idle} idle` +
      (counts.unknown > 0 ? `, ${counts.unknown} with no reported state` : "") + ".",
    `herdr-core machines: ${machines === null ? "unconfirmed" : machines}`,
  ];
  const waiting = rows.filter((row) => row.status === "waiting");
  if (waiting.length > 0) {
    lines.push("", "Needs an answer:");
    for (const row of waiting) lines.push(`- ${row.name}: ${row.ask ?? row.task}`);
  }
  return lines.join("\n");
}
