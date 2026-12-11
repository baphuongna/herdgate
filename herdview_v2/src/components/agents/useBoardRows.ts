"use client";

/*
 * Các hàng của bảng Agents, gộp MỌI host đang nối (một host thì như cũ, nhiều host thì mỗi hàng mang tên host của nó).
 * Mỗi hàng là một pane của một host: khoá là `${n}:${key}` để pane trùng khoá ở host khác không bị coi là cùng một pane.
 *
 * Ví dụ: hai host "Local" và "Second", mỗi host một pane `tui:p1` -> hai hàng "0:tui:p1" và "1:tui:p1".
 * D14: chưa có snapshot đầu thì `confirmed` là false, không bao giờ suy "online" từ cache.
 */
import { useEffect, useReducer, useRef } from "react";
import type { Terminal, TerminalMeta } from "../../lib/model.ts";
import { hostLabelOf, useHosts, type HostSession } from "../../lib/client/hosts.ts";
import type { SessionState } from "../../lib/client/session.ts";
import { buildRoster } from "../../lib/client/roster.ts";
import { advanceClock, emptyClock, type Clock } from "../../lib/client/agent-clock.ts";
import { isAgentRow, type AgentRowInput } from "../../lib/client/agents-board.ts";
import { agentEntryOf, agentTitle } from "../../lib/client/agent-roster.ts";
import { paneLabel } from "../../lib/client/pane-label.ts";
import { paneName } from "../../ui/explorer/labels.ts";
import { useT } from "../../lib/i18n.ts";
import { dismissalKey, heldWhileRechecking } from "./agents-model.ts";

export const DISMISSED_PREF = "s4.dismissed";

type Roster = ReturnType<typeof buildRoster>;
type Translate = ReturnType<typeof useT>["t"];

/** Một hàng của bảng cùng nguồn gốc của nó: host nào, terminal nào. */
export interface BoardEntry {
  hostId: string;
  host: HostSession;
  terminal: Terminal;
  row: AgentRowInput;
  /** Pane đang chờ người (blocked) và snapshot xác nhận được. */
  waiting: boolean;
  /** Mở được trong Workbench (đã xác nhận bởi snapshot hiện tại). */
  openable: boolean;
}

export interface BoardHost {
  id: string;
  label: string;
  online: boolean;
}

export interface BoardRows {
  entries: BoardEntry[];
  hosts: BoardHost[];
  /** Ít nhất một host đã có snapshot đầu. */
  confirmed: boolean;
  /** Mọi host đang nối đều mất kết nối. */
  offline: boolean;
}

function rowOf(terminal: Terminal, meta: TerminalMeta | undefined, groups: ReadonlyMap<string, Roster["groups"][number]>, clock: Clock, rechecking: boolean, t: Translate): AgentRowInput {
  const group = groups.get(terminal.key);
  const entry = agentEntryOf(terminal, meta);
  return {
    key: terminal.key,
    title: entry !== null ? agentTitle(entry) : paneName(paneLabel(terminal, meta), t),
    agent: entry?.program ?? null,
    path: entry?.path ?? null,
    activity: entry?.activity ?? null,
    state: terminal.status?.state,
    msg: terminal.status?.msg,
    machineId: group?.key ?? terminal.backend,
    machineLabel: group?.label ?? terminal.machine ?? terminal.backend,
    space: meta?.workspaceLabel ?? terminal.workspaceId ?? "",
    since: clock.rows[terminal.key]?.since,
    rechecking,
    knownState: clock.rows[terminal.key]?.confirmedState ?? null,
  };
}

/** Subscribe to every host once; any host change re-renders the board. */
function useFleetTick(hostList: readonly HostSession[]): void {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const stops = hostList.map((host) => host.listen(bump));
    return () => stops.forEach((stop) => stop());
  }, [hostList]);
}

/** Gives the host a clock that advances only when its session state object changed. */
function keptClockOf(clocks: Map<string, { state: SessionState; clock: Clock }>, host: HostSession, state: SessionState, snapshotAt: number): Clock {
  let kept = clocks.get(host.id);
  if (kept?.state !== state) {
    kept = {
      state,
      clock: advanceClock(kept?.clock ?? emptyClock(), {
        at: snapshotAt,
        inventory: state.inventory,
        terminals: state.terminals.map((terminal) => ({ key: terminal.key, backend: terminal.backend, status: terminal.status })),
      }, Date.now()),
    };
    clocks.set(host.id, kept);
  }
  return kept.clock;
}

/** With several hosts each row carries its host number and name, so equal pane keys never collide. */
function qualifiedRow(base: AgentRowInput, n: number, host: HostSession, label: string): AgentRowInput {
  return { ...base, key: `${n}:${base.key}`, machineId: `${host.id}::${base.machineId}`, machineLabel: [label, base.machineLabel].filter((part) => part !== "").join(" › ") };
}

interface HostRowsInput { host: HostSession; n: number; label: string; several: boolean; clock: Clock; t: Translate }

/** The entries of one host that has a first snapshot. */
function entriesOfHost({ host, n, label, several, clock, t }: HostRowsInput): BoardEntry[] {
  const state = host.getState();
  const roster = buildRoster(state);
  const handled = new Set(host.prefs.getPref<string[]>(DISMISSED_PREF, []));
  const groups = new Map(roster.groups.flatMap((group) => group.terminals.map((terminal) => [terminal.key, group] as const)));
  const entries: BoardEntry[] = [];
  for (const terminal of state.terminals) {
    const openable = roster.openableKeys.has(terminal.key);
    // The roster only re-checks blocked rows of a `revalidating` source; the inbox keeps every row of the last
    // confirmed snapshot through a re-read (hc `events_lost` makes the source `stale`), so it never flashes empty.
    const held = !openable && !roster.recheckingKeys.has(terminal.key)
      && heldWhileRechecking(state.inventory[terminal.backend], state.status, groups.get(terminal.key)?.reachability);
    const rechecking = roster.recheckingKeys.has(terminal.key) || held;
    if (!openable && !rechecking) continue;
    const waiting = roster.waitingKeys.has(terminal.key);
    // A handled wait stays hidden while its source is re-read too (the key carries the state and its question).
    if (handled.has(dismissalKey(terminal))) continue;
    const base = rowOf(terminal, state.metaByKey[terminal.key], groups, clock, rechecking, t);
    // A held row is on the board only if it was an agent row before the re-read (a shell does not pop in).
    if (!isAgentRow(held ? { ...base, rechecking: false } : base)) continue;
    entries.push({ hostId: host.id, host, terminal, row: several ? qualifiedRow(base, n, host, label) : base, waiting, openable });
  }
  return entries;
}

/** D14: offline only when no host is connected, or every host is down or reconnecting. */
function isFleetOffline(hosts: readonly HostSession[]): boolean {
  const connected = hosts.filter((host) => host.getState().status !== "offline" || host.getState().snapshotAt !== null);
  return connected.length === 0 || hosts.every((host) => { const s = host.getState().status; return s === "offline" || s === "reconnecting"; });
}

export function useBoardRows(): BoardRows {
  const { t } = useT();
  const fleet = useHosts();
  useFleetTick(fleet.hosts);
  const clocks = useRef(new Map<string, { state: SessionState; clock: Clock }>()).current;

  const several = fleet.hosts.length > 1;
  const hostList: BoardHost[] = fleet.hosts.map((host) => ({
    id: host.id,
    label: hostLabelOf(host, t("explorer4.localHost")),
    online: host.getState().status === "online",
  }));
  const entries = fleet.hosts.flatMap((host, n) => {
    const state = host.getState();
    if (state.snapshotAt === null) return [];
    const clock = keptClockOf(clocks, host, state, state.snapshotAt);
    return entriesOfHost({ host, n, label: hostList[n]!.label, several, clock, t });
  });
  return {
    entries,
    hosts: hostList,
    confirmed: fleet.hosts.some((host) => host.getState().snapshotAt !== null),
    offline: isFleetOffline(fleet.hosts),
  };
}
