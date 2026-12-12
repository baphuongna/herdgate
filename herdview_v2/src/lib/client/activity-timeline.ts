/*
 * Pure Activity timeline model (kit-first ticket 03, sketches/a-act.jpg).
 *
 * Merges real herdview sources into a single day-grouped timeline without inventing anything:
 *   - Agent panes that need an answer ("blocked") or finished ("done") with confirmed clock timestamps
 *   - Session events (backend notifications, pane / machine transitions, failures, disconnects)
 *   - Offline machines (with `lastSeenAt` / `now` when confirmed offline)
 *   - Milestone index entries when `milestone.list` is loaded (requests, verdicts, verifies, releases)
 *   - Git commits when read (optional, empty when no repo is queried)
 *
 * Today's single summary line computes only counts grounded in the real items for the local calendar day
 * (answered / finished / failed / commits — omitted when herdview has no source for them; median wait is
 * never invented).
 */

import type { Clock } from "./agent-clock.ts";
import type { MilestoneLine } from "./insights-milestones.ts";
import { eventAction, namedOn, type InsightEvent } from "./insights-map.ts";
import type { MarkTone } from "../../components/shell/shell-format.ts";
import { displayTitle, type MachineSummary, type Terminal, type TerminalMeta } from "../model.ts";

export const ACTIVITY_FILTERS = ["all", "agents", "commits", "machines"] as const;
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];

export type ActivityCategory = "agents" | "commits" | "machines";

export type ActivityStatusTone = "waiting" | "done" | "failed" | "neutral";

export type ActivityRowKind =
  | "agent-asked"
  | "agent-answered"
  | "agent-finished"
  | "agent-failed"
  | "commit"
  | "release"
  | "machine-offline"
  | "machine-event"
  | "milestone";

export interface ActivityRow {
  readonly id: string;
  readonly at: number;
  readonly category: ActivityCategory;
  readonly kind: ActivityRowKind;
  /** Who caused the event (pane / agent name, machine name, or milestone subject). */
  readonly who: string;
  /** Optional host / workspace / source suffix. */
  readonly where?: string;
  /** One-line description of what happened. */
  readonly what: string;
  /** Short status word shown in the right-hand pill. */
  readonly statusLabel: string;
  readonly statusTone: ActivityStatusTone;
  /** Visual marker on the left of the row: 3x3 agent mark or status dot. */
  readonly mark: "agent" | "dot";
  readonly markTone: MarkTone;
  readonly markSeed?: string;
  /** Click target when opening a pane in Workbench. */
  readonly paneKey?: string;
}

export interface ActivityDayGroup {
  /** Local YYYY-MM-DD key, newest first. */
  readonly dayKey: string;
  readonly labelKind: "today" | "yesterday" | "date";
  readonly sampleAt: number;
  readonly rows: readonly ActivityRow[];
}

export interface ActivityTodayCounts {
  /** Real count of answered/verdict events today (from milestones or events), null if no source. */
  readonly answered: number | null;
  readonly finished: number;
  readonly failed: number;
  /** Real count of commit rows today, null if commits were not queried/available. */
  readonly commits: number | null;
}

export interface ActivityBuildInput {
  readonly terminals: readonly Terminal[];
  readonly metaByKey: Readonly<Record<string, TerminalMeta>>;
  readonly events: readonly InsightEvent[];
  readonly machines: readonly MachineSummary[];
  readonly milestones?: readonly MilestoneLine[];
  readonly clock?: Clock;
  readonly openedAt: number;
  readonly now: number;
  readonly where?: (key: string) => string | undefined;
  readonly words: {
    readonly asked: string;
    readonly answered: string;
    readonly finished: string;
    readonly failed: string;
    readonly waiting: string;
    readonly done: string;
    readonly offline: string;
    readonly release: string;
    readonly verified: string;
    readonly event: string;
    readonly askFallback: string;
    readonly doneFallback: string;
    readonly offlineDetail: string;
  };
}

const FAIL_RE = /fail|error|crash|lost|disconnected|refused|reject/i;
const MACHINE_RE = /machine|host|ssh|disconnect|reconnect|offline|online|bridge|socket|subscribe|events_lost/i;

/** Local calendar day key `YYYY-MM-DD` for grouping rows in the reader's own time zone. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Local 24h HH:MM clock string ("14:22"). */
export function formatClockTime(ms: number): string {
  const d = new Date(ms);
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function isOfflineMachine(machine: MachineSummary): boolean {
  const state = (machine.state ?? "").toLowerCase();
  if (state === "" || state === "online" || state === "connected" || state === "reachable") return false;
  return state === "offline" || state === "disconnected" || state === "unreachable" || state === "error" || state === "failed";
}

function milestoneCategory(line: MilestoneLine): ActivityCategory {
  if (line.group === "release") return "commits";
  return "agents";
}

function milestoneToRow(line: MilestoneLine, words: ActivityBuildInput["words"]): ActivityRow {
  const failed = line.status !== null && /fail|reject|error/i.test(line.status);
  const isRelease = line.group === "release";
  const isVerdict = line.kind === "verdict";
  const kind: ActivityRowKind = isRelease
    ? "release"
    : failed
      ? "agent-failed"
      : isVerdict
        ? "agent-answered"
        : line.kind === "verify"
          ? "agent-finished"
          : "milestone";
  const statusTone: ActivityStatusTone = failed
    ? "failed"
    : isRelease || line.kind === "verify" || isVerdict
      ? "done"
      : "neutral";
  const statusLabel = failed
    ? words.failed
    : isRelease
      ? words.release
      : isVerdict
        ? words.answered
        : line.kind === "verify"
          ? words.verified
          : (line.status ?? line.kind);
  const who = line.label ?? line.shortId;
  const what = line.environment
    ? `${line.kind} · ${line.environment}${line.status ? ` (${line.status})` : ""}`
    : line.status
      ? `${line.kind} · ${line.status}`
      : line.kind;
  return {
    id: `ms:${line.hostId}:${line.id}`,
    at: Number.isFinite(line.atMs) ? line.atMs : 0,
    category: milestoneCategory(line),
    kind,
    who,
    what,
    statusLabel,
    statusTone,
    mark: isRelease ? "dot" : "agent",
    markTone: failed ? "waiting" : statusTone === "done" ? "done" : "idle",
    markSeed: line.workerId ?? line.shortId,
  };
}

/**
 * Builds the merged Activity timeline rows, newest first, from real confirmed sources.
 */
export function buildActivityRows(input: ActivityBuildInput): ActivityRow[] {
  const { terminals, metaByKey, events, machines, milestones = [], clock, openedAt, now, where, words } = input;
  const rows: ActivityRow[] = [];

  // 1. Agent panes currently waiting or finished (stamped with the clock's real observation time).
  for (const terminal of terminals) {
    const state = terminal.status?.state;
    if (state !== "blocked" && state !== "done") continue;
    const meta = metaByKey[terminal.key];
    const name = displayTitle(terminal, meta);
    const hostWhere = where?.(terminal.key);
    const at = clock?.rows[terminal.key]?.since ?? openedAt;
    if (state === "blocked") {
      rows.push({
        id: `pane-ask:${terminal.key}`,
        at,
        category: "agents",
        kind: "agent-asked",
        who: namedOn(name, hostWhere),
        ...(meta?.workspaceLabel ? { where: meta.workspaceLabel } : {}),
        what: terminal.status?.msg?.trim() || words.askFallback,
        statusLabel: words.waiting,
        statusTone: "waiting",
        mark: "agent",
        markTone: "waiting",
        markSeed: terminal.status?.app ?? name,
        paneKey: terminal.key,
      });
    } else {
      rows.push({
        id: `pane-done:${terminal.key}`,
        at,
        category: "agents",
        kind: "agent-finished",
        who: namedOn(name, hostWhere),
        ...(meta?.workspaceLabel ? { where: meta.workspaceLabel } : {}),
        what: terminal.status?.msg?.trim() || words.doneFallback,
        statusLabel: words.done,
        statusTone: "done",
        mark: "agent",
        markTone: "done",
        markSeed: terminal.status?.app ?? name,
        paneKey: terminal.key,
      });
    }
  }

  // 2. Backend / session events observed during this visit.
  for (const event of events) {
    const isFail = FAIL_RE.test(event.type);
    const isMachine = MACHINE_RE.test(event.type);
    const category: ActivityCategory = isMachine ? "machines" : "agents";
    const action = eventAction(event.type);
    const who = event.target ?? (event.backend === "hc" ? "herdr-core" : event.backend === "tui" ? "Herdr" : event.backend);
    rows.push({
      id: `ev:${event.id}`,
      at: event.at,
      category,
      kind: isFail ? "agent-failed" : isMachine ? "machine-event" : "agent-finished",
      who,
      what: event.summary ?? action,
      statusLabel: isFail ? words.failed : words.event,
      statusTone: isFail ? "failed" : "neutral",
      mark: isMachine ? "dot" : "agent",
      markTone: isFail ? "waiting" : "idle",
      markSeed: who,
    });
  }

  // 3. Machines currently reported offline/unreachable.
  for (const machine of machines) {
    if (!isOfflineMachine(machine)) continue;
    rows.push({
      id: `machine-off:${machine.id}`,
      at: now,
      category: "machines",
      kind: "machine-offline",
      who: machine.name || machine.id,
      what: machine.state ? `${words.offlineDetail} (${machine.state})` : words.offlineDetail,
      statusLabel: words.offline,
      statusTone: "failed",
      mark: "dot",
      markTone: "idle",
    });
  }

  // 4. Milestones loaded from the host (requests, verdicts, verifies, releases).
  for (const line of milestones) {
    if (!Number.isFinite(line.atMs)) continue;
    rows.push(milestoneToRow(line, words));
  }

  return rows.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}

/** Filters rows by the Sketch-A segmented filter (`all` | `agents` | `commits` | `machines`). */
export function filterActivityRows(rows: readonly ActivityRow[], filter: ActivityFilter): ActivityRow[] {
  if (filter === "all") return [...rows];
  return rows.filter((row) => row.category === filter);
}

/** Groups already-sorted rows by local calendar day (newest day first). */
export function groupActivityByDay(rows: readonly ActivityRow[], now: number): ActivityDayGroup[] {
  const todayKey = localDayKey(now);
  const yesterdayKey = localDayKey(now - 86_400_000);
  const byDay = new Map<string, ActivityRow[]>();
  for (const row of rows) {
    const key = localDayKey(row.at);
    const bucket = byDay.get(key);
    if (bucket) bucket.push(row);
    else byDay.set(key, [row]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dayKey, items]) => ({
      dayKey,
      labelKind: dayKey === todayKey ? "today" : dayKey === yesterdayKey ? "yesterday" : "date",
      sampleAt: items[0]!.at,
      rows: items,
    }));
}

/** Counts today's real rows for the single-line summary strip (no guessed metrics). */
export function countActivityToday(rows: readonly ActivityRow[], now: number): ActivityTodayCounts {
  const todayKey = localDayKey(now);
  let answered = 0;
  let finished = 0;
  let failed = 0;
  let commits = 0;
  let hasAnsweredSource = false;
  let hasCommitsSource = false;
  for (const row of rows) {
    if (localDayKey(row.at) !== todayKey) continue;
    if (row.kind === "agent-answered") { answered += 1; hasAnsweredSource = true; }
    else if (row.kind === "agent-finished") finished += 1;
    else if (row.kind === "agent-failed") failed += 1;
    else if (row.kind === "commit" || row.kind === "release") { commits += 1; hasCommitsSource = true; }
  }
  return {
    answered: hasAnsweredSource ? answered : null,
    finished,
    failed,
    commits: hasCommitsSource ? commits : null,
  };
}
