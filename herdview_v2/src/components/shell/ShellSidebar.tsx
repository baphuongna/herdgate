"use client";

/*
 * Sketch-A left sidebar body and footer (ticket 01):
 *   1. "Needs you · N" — agents waiting on any connected host, with the expected-answer hint.
 *   2. "Machines" — collapsible Machine -> Space -> Pane tree with 3x3 agent pixel marks, status
 *      dots, waiting age pill, and dimmed offline machines ("offline · 14m" when lastSeenAt exists).
 *   3. Footer — Activity (/insights) and Settings (opens SettingsLayer); the user/preferences menu
 *      (Language + Theme) sits right underneath via AppShell.
 * All data comes from herdview's existing stores (`useBoardRows`, `useMachineSources`, `hosts`).
 */
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { updateNow, useUpdateState } from "@/app/providers/UpdateProvider";
import { useBoardRows, type BoardEntry } from "@/components/agents/useBoardRows";
import { finishedCount, isMuted, paneIdOf, reasonFor, type AttentionSnapshot } from "@/lib/client/attention-store";
import type { AttentionReason } from "@/lib/client/attention";
import { AttentionRail } from "@/ui/attention/AttentionRail";
import { FinishedHeader } from "@/ui/attention/FinishedHeader";
import { useAttention } from "@/ui/attention/useAttention";
import { treeCounts, type TreeCounts } from "@/ui/attention/tree-counts";
import { RowActions } from "@/components/explorer/RowActions";
import { useOpenPane, useRowActions, useRowFocus } from "@/components/explorer/useExplorerActions";
import { useExplorerPrefs } from "@/components/explorer/useExplorerPrefs";
import { useExplorerTree } from "@/components/explorer/useExplorerTree";
import { ConfirmGate } from "@/components/kit";
import { treeId } from "@/components/kit/model";
import { MachineDialog } from "@/components/machines/MachineDialog";
import { RenameDialog } from "@/components/workbench/RenameDialog";
import { agentEntryOf } from "@/lib/client/agent-roster";
import { paneLink } from "@/lib/client/back-layers";
import type { MachineNode, PaneLeaf } from "@/lib/client/explorer-model";
import { hostLabelOf, hosts, useHosts, useSession, type HostSession } from "@/lib/client/hosts";
import { notifyError } from "@/lib/client/notify";
import { usePhone } from "@/lib/client/use-phone";
import { useT, type Translator } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import {
  Activity01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ComputerIcon,
  Folder01Icon,
  Icon,
  MoreHorizontalIcon,
  PlusSignIcon,
  Search01Icon,
  SettingsIcon,
} from "@/screens/app-shell";
import { useMachineSources } from "@/ui/explorer/useMachineSources";
import { membersByPane, orderByRole } from "@/lib/client/teams-model";
import type { TeamMember } from "@/lib/protocol/teams";
import { useTeamBoard } from "@/ui/teams/useTeams";
import { LabelChip, RoleChip } from "./TeamChips";
import { branchOf, branchesVersion, subscribeBranches } from "./branch-cache";
import { AgentMark, StatusDot, answerHintKeyOf, compactAge, paneToneOf, type MarkTone } from "./AgentMark";
import { paneLinesOf, paneStateOf } from "./shell-format";
import { afterLayerClosed } from "./after-layer";
import { viewPathOf } from "./shell-model";

const TICK_MS = 30_000;

/** Re-renders every 30s so relative ages ("2m", "14m") stay fresh without polling any backend. */
function useMinuteTick(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const TONE_TEXT: Readonly<Record<MarkTone, string>> = {
  waiting: "text-(--aui-warning)",
  running: "text-(--aui-info)",
  done: "text-(--aui-success)",
  idle: "text-(--aui-muted)",
};

/** Ticket 16: the branch of each pane's folder (branch-cache.ts), re-read at most once a minute. */
function useBranchOf(host: HostSession, now: number): (cwd: string | null) => string | null {
  const subscribe = useCallback((listener: () => void) => subscribeBranches(host, listener), [host]);
  const read = useCallback(() => branchesVersion(host), [host]);
  const version = useSyncExternalStore(subscribe, read, read);
  // `version` (a branch arrived) and `now` (the minute tick) make a new reader, so rows re-read.
  return useCallback((cwd: string | null) => (cwd ? branchOf(host, cwd) : null), [host, version, now]);
}

function StateWord({ tone, sinceMs, now }: { tone: MarkTone; sinceMs: number | undefined; now: number }) {
  const { t } = useT();
  const state = paneStateOf(tone, sinceMs, now);
  const word = t(state.key);
  return (
    <span className={`shrink-0 text-(length:--aui-text-11) font-medium tabular-nums ${TONE_TEXT[tone]}`}>
      {state.age ? t("shell.stateAge", { state: word, age: state.age }) : word}
    </span>
  );
}

interface NeedsYouProps {
  readonly waiting: readonly BoardEntry[];
  readonly now: number;
  readonly showing: boolean;
  readonly onOpenPane: (host: HostSession, paneKey: string) => void;
  readonly onOpenAgents: () => void;
}

/** Ticket 16: only drawn while an agent waits; the footer's Needs-you button reaches the view otherwise. */
function NeedsYouSection({ waiting, now, showing, onOpenPane, onOpenAgents }: NeedsYouProps) {
  const { t } = useT();
  const phone = usePhone();
  if (waiting.length === 0) return null;
  return (
    <section
      data-testid={TESTID.shell.needsYouBlock}
      className="mb-1 flex flex-col gap-0.5 rounded-(--aui-radius-md) bg-(--aui-warning-soft) p-1"
      aria-label={t("pane.lane.waiting")}
    >
      <button
        type="button"
        onClick={onOpenAgents}
        className="flex items-center gap-1.5 rounded-(--aui-radius-sm) px-2 py-1 text-left text-(length:--aui-text-11) font-semibold text-(--aui-warning) hover:bg-(--aui-subtle)"
      >
        <span>{t("pane.lane.waiting")}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{waiting.length}</span>
      </button>
      {waiting.map((entry) => {
        const hostName = hostLabelOf(entry.host, t("explorer4.localHost"));
        const age = compactAge(entry.row.since, now);
        return (
          <button
            key={`${entry.hostId}:${entry.terminal.key}`}
            type="button"
            data-testid={TESTID.shell.needsYouRow}
            data-key={entry.terminal.key}
            onClick={() => onOpenPane(entry.host, entry.terminal.key)}
            className={`flex ${phone ? "min-h-13" : "min-h-9"} w-full flex-col justify-center gap-0.5 rounded-(--aui-radius-sm) px-2 py-1 text-left transition-colors hover:bg-(--aui-subtle)`}
          >
            <span className="flex w-full items-center gap-2 text-(length:--aui-text-13)">
              <AgentMark tone="waiting" seed={entry.row.agent ?? entry.row.title} showing={showing} />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium text-(--aui-ink)">{entry.row.title}</span>
                <span className="text-(--aui-muted)">{` · ${hostName}`}</span>
              </span>
              <span className="shrink-0 text-(length:--aui-text-11) font-semibold tabular-nums text-(--aui-warning)">
                {age ? `${t(answerHintKeyOf(entry.row.msg))} · ${age}` : t(answerHintKeyOf(entry.row.msg))}
              </span>
            </span>
            {entry.row.msg ? (
              <span className="w-full truncate pl-5 text-(length:--aui-text-11) text-(--aui-text)">{entry.row.msg}</span>
            ) : null}
          </button>
        );
      })}
    </section>
  );
}

interface PaneRowProps {
  readonly leaf: PaneLeaf;
  readonly host: HostSession;
  readonly space: string | null;
  /** The only pane of its space: one row stands for both (ticket 16). */
  readonly lone: boolean;
  /** 1-based place in its space, to tell apart shells that would read the same. */
  readonly paneIndex: number;
  /** The tree id the row answers to: a lone pane's row is its space's (Shift+F10 opens the space's actions). */
  readonly rowId: string;
  readonly active: boolean;
  readonly sinceMs: number | undefined;
  readonly now: number;
  readonly phone: boolean;
  readonly indent: "space" | "host";
  readonly branchOf: (cwd: string | null) => string | null;
  readonly onOpenPane: (host: HostSession, paneKey: string) => void;
  readonly onRowMenu: (rowId: string) => void;
  /** Ticket 07: the team member this pane runs, if any — its role nests the row and its last label is a chip. */
  readonly member?: TeamMember | null;
  /** learn-07: the pane's attention reason and whether its machine or space is muted. */
  readonly reason: AttentionReason | null;
  readonly muted: boolean;
  /** learn-04: false for a phone drawer that is closed (the mark holds instead of twinkling unseen). */
  readonly showing: boolean;
}

/** A team member's second line: its last turn's label as code parsed it, then its task and what it waits on. */
function MemberSub({ member }: { readonly member: TeamMember }) {
  const waiting = member.waiting[0];
  const words = [member.task, waiting ? `q ${waiting.msgId.slice(0, 4)} → ${waiting.on}` : null, member.paused ? "paused" : member.state !== "active" ? member.state : null].filter(Boolean).join(" · ");
  return (
    <span data-part="sub" data-testid={TESTID.teams.treeMember} className="flex min-w-0 items-center gap-1.5 font-mono text-(length:--aui-text-11) text-(--aui-muted)">
      {member.lastLabel ? <LabelChip label={member.lastLabel} short /> : null}
      <span className="min-w-0 truncate">{words}</span>
    </span>
  );
}

function PaneTreeRow({ rowId, leaf, host, space, lone, paneIndex, active, sinceMs, now, phone, indent, branchOf, onOpenPane, onRowMenu, reason, muted, showing, member = null }: PaneRowProps) {
  const { t } = useT();
  const state = host.getState();
  const terminal = state.terminals.find((item) => item.key === leaf.key);
  const meta = state.metaByKey[leaf.key];
  const entry = terminal ? agentEntryOf(terminal, meta) : null;
  const tone = paneToneOf(leaf.state, leaf.waiting);
  const cwd = meta?.foregroundCwd?.trim() || terminal?.cwd?.trim() || null;
  const branch = terminal?.backend === "tui" ? branchOf(cwd) : null;
  const lines = paneLinesOf({ label: leaf.label, program: entry?.program ?? null, space, cwd, branch, lone, untitled: leaf.untitled, index: paneIndex });
  // A Peer sits one step under its Lead, with a guide line (host › space › Lead › Peer).
  const pad = member?.role === "peer" && !lone ? "ml-8 border-l border-(--aui-border) pl-3 pr-1" : indent === "space" ? "pl-7 pr-1" : "pl-2 pr-1";
  const height = phone ? "min-h-13" : "min-h-9";

  return (
    <div
      role="treeitem"
      tabIndex={-1}
      aria-selected={active}
      data-id={rowId}
      data-key={leaf.key}
      onContextMenu={(event) => { event.preventDefault(); onRowMenu(rowId); }}
      className={`group flex ${height} w-full items-center rounded-(--aui-radius-sm) transition-colors ${
        active ? "bg-(--aui-subtle)" : "hover:bg-(--aui-subtle)"
      }`}
    >
      <button
        type="button"
        data-testid={TESTID.shell.paneRow}
        data-key={leaf.key}
        data-lone={lone || undefined}
        data-active={active || undefined}
        data-team-role={member?.role}
        onClick={() => onOpenPane(host, leaf.key)}
        className={`flex min-w-0 flex-1 items-center gap-2 ${pad} py-1 text-left`}
      >
        <AgentMark tone={tone} seed={entry?.program ?? (leaf.state ? leaf.label : null)} showing={showing} />
        <AttentionRail finished={reason === "finished"} muted={muted} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span
              data-part="title"
              className={`min-w-0 flex-1 truncate text-(length:--aui-text-13) ${active ? "font-medium text-(--aui-ink)" : "text-(--aui-text)"}`}
            >
              {member ? member.name : lines.numbered !== null ? t("explorer.untitledPane", { n: lines.numbered }) : lines.title}
            </span>
            {member && member.role !== "peer" ? <RoleChip role={member.role} /> : null}
            <StateWord tone={tone} sinceMs={sinceMs} now={now} />
          </span>
          {member ? <MemberSub member={member} /> : lines.sub ? (
            <span data-part="sub" className="truncate font-mono text-(length:--aui-text-11) text-(--aui-muted)">{lines.sub}</span>
          ) : null}
        </span>
      </button>
      <button
        type="button"
        data-testid={TESTID.explorer.rowMenu}
        aria-label={t("pane.menu")}
        onClick={(event) => { event.stopPropagation(); onRowMenu(rowId); }}
        className={`grid shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-opacity hover:bg-(--aui-surface) hover:text-(--aui-ink) ${
          phone ? "size-9 opacity-85" : "mr-1 size-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        }`}
      >
        <Icon icon={MoreHorizontalIcon} size={14} />
      </button>
    </div>
  );
}

interface MachineBranchProps {
  readonly node: MachineNode;
  readonly moreCount: number;
  readonly hostMap: ReadonlyMap<string, HostSession>;
  readonly activeHostId: string;
  readonly selectedPaneKey: string | null;
  readonly sinceByHostPane: ReadonlyMap<string, number>;
  readonly now: number;
  readonly phone: boolean;
  readonly collapsed: ReadonlySet<string>;
  readonly onToggle: (id: string) => void;
  readonly onExpandMore: (id: string) => void;
  readonly onOpenPane: (host: HostSession, paneKey: string) => void;
  readonly onOpenMachines: () => void;
  readonly onRowMenu: (rowId: string) => void;
  readonly filterQuery: string;
  readonly attention: AttentionSnapshot;
  readonly showing: boolean;
}

/** "1 working · 2 waiting" from the store's count of waits and the panes' own runs; null when neither. */
function countsOf(t: Translator["t"], n: TreeCounts): { text: string; tone: MarkTone } | null {
  const parts = [
    ...(n.running > 0 ? [t("shell.countRunning", { n: n.running })] : []),
    ...(n.waiting > 0 ? [t("shell.countWaiting", { n: n.waiting })] : []),
  ];
  if (parts.length === 0) return null;
  return { text: parts.join(" · "), tone: n.waiting > 0 ? "waiting" : "running" };
}

function MachineBranch(props: MachineBranchProps) {
  const { t } = useT();
  const { node, hostMap, now, phone, collapsed, onOpenMachines } = props;
  const offline = node.state === "offline" || node.state === "saved";
  const host = node.hostId ? hostMap.get(node.hostId) : undefined;
  const label = node.name || t("explorer4.localHost");
  const isOpen = !offline && !collapsed.has(node.id);
  const offlineAge = offline ? compactAge(node.lastSeenAt, now) : null;
  const height = phone ? "min-h-11" : "min-h-7";
  const allPanes = useMemo(() => [...node.spaces.flatMap((space) => space.panes), ...node.terminals], [node]);
  const counts = host ? countsOf(t, treeCounts(props.attention, host.id, allPanes)) : null;

  if (offline || !host) {
    return (
      <div role="treeitem" tabIndex={-1} aria-expanded={false} data-id={treeId.machine(node.id)} className="mt-1">
        <button
          type="button"
          data-testid={TESTID.shell.machineRow}
          data-kind={node.kind}
          data-state={node.state}
          onClick={onOpenMachines}
          className={`flex ${height} w-full items-center gap-1.5 rounded-(--aui-radius-sm) px-2 text-left text-(length:--aui-text-13) text-(--aui-muted) opacity-65 transition-colors hover:bg-(--aui-subtle) hover:opacity-100`}
        >
          <Icon icon={ArrowRight01Icon} size={12} />
          <Icon icon={ComputerIcon} size={14} />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <span className="shrink-0 text-(length:--aui-text-11) tabular-nums">
            {offlineAge ? t("shell.offlineAgo", { age: offlineAge }) : t("status.offline")}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div role="treeitem" tabIndex={-1} aria-expanded={isOpen} data-id={treeId.machine(node.id)} className="mt-0.5 first:mt-0">
      <button
        type="button"
        data-testid={TESTID.shell.machineRow}
        data-kind={node.kind}
        data-state={node.state}
        onClick={() => props.onToggle(node.id)}
        className={`flex ${phone ? "min-h-13" : "min-h-9"} w-full items-center gap-1.5 rounded-(--aui-radius-sm) px-2 py-1 text-left transition-colors hover:bg-(--aui-subtle)`}
      >
        <Icon icon={isOpen ? ArrowDown01Icon : ArrowRight01Icon} size={12} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-(length:--aui-text-13) font-semibold text-(--aui-ink)">{label}</span>
            {node.transport === "local" ? <span className="shrink-0 text-(length:--aui-text-11) text-(--aui-muted)">{t("shell.local")}</span> : null}
          </span>
          <span data-part="summary" className="truncate text-(length:--aui-text-11) text-(--aui-muted)">
            {t("shell.machineSummary", { spaces: node.spaces.length, panes: allPanes.length })}
            {counts ? <span className={TONE_TEXT[counts.tone]}>{` · ${counts.text}`}</span> : null}
          </span>
        </span>
      </button>
      {isOpen && <MachineChildren {...props} host={host} />}
    </div>
  );
}

/** Spaces (a lone pane is one row: ticket 16), the "more spaces" button, then the host's loose terminals. */
function MachineChildren(props: MachineBranchProps & { host: HostSession }) {
  const { t } = useT();
  const { node, host, moreCount, activeHostId, selectedPaneKey, sinceByHostPane, now, phone, collapsed, onToggle, onExpandMore, onOpenPane, onRowMenu, filterQuery } = props;
  const branchOf = useBranchOf(host, now);
  const teamBoard = useTeamBoard(host);
  const members = useMemo(() => membersByPane(teamBoard), [teamBoard]);
  const needle = filterQuery.trim().toLowerCase();
  const leafMatches = (leaf: PaneLeaf, spaceLabel: string | null): boolean => {
    if (!needle) return true;
    const state = host.getState();
    const term = state.terminals.find((item) => item.key === leaf.key);
    const meta = state.metaByKey[leaf.key];
    const teamMember = members.get(leaf.key);
    const hay = [leaf.label, spaceLabel, term?.cwd, meta?.foregroundCwd, meta?.agentName, node.name, teamMember?.name, teamMember?.team, teamMember?.lastLabel].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(needle);
  };
  const rowOf = (leaf: PaneLeaf, space: string | null, lone: boolean, paneIndex: number, rowId = treeId.pane(node.id, leaf.key)) => {
    const pane = props.attention.panes.get(paneIdOf(host.id, leaf.key));
    return (
      <PaneTreeRow
        key={leaf.key}
        rowId={rowId}
        leaf={leaf}
        host={host}
        space={space}
        lone={lone}
        paneIndex={paneIndex}
        active={host.id === activeHostId && leaf.key === selectedPaneKey}
        sinceMs={sinceByHostPane.get(`${host.id}:${leaf.key}`)}
        now={now}
        phone={phone}
        indent={lone || space === null ? "host" : "space"}
        branchOf={branchOf}
        onOpenPane={onOpenPane}
        onRowMenu={onRowMenu}
        reason={reasonFor(props.attention, host.id, leaf.key)}
        muted={pane ? isMuted(props.attention, pane) : false}
        showing={props.showing}
        member={members.get(leaf.key) ?? null}
      />
    );
  };
  const spaces = needle
    ? node.spaces.map((space) => ({ ...space, panes: space.panes.filter((leaf) => leafMatches(leaf, space.label)) })).filter((space) => space.panes.length > 0 || space.label.toLowerCase().includes(needle))
    : node.spaces;
  const looseTerminals = needle ? node.terminals.filter((leaf) => leafMatches(leaf, null)) : node.terminals;
  return (
    <div role="group" className="flex flex-col gap-0.5">
      {spaces.map((space) => {
        if (space.panes.length === 1) {
          return rowOf(space.panes[0]!, space.label, true, 1, treeId.space(node.id, space.id));
        }
        const spaceId = `${node.id}:${space.id}`;
        const spaceRowId = treeId.space(node.id, space.id);
        const spaceOpen = needle ? true : !collapsed.has(spaceId);
        return (
          <div key={space.id} role="treeitem" tabIndex={-1} aria-expanded={spaceOpen} data-id={spaceRowId}>
            <SpaceHeader
              label={space.label}
              panes={space.panes}
              hostId={host.id}
              attention={props.attention}
              open={spaceOpen}
              phone={phone}
              onToggle={() => onToggle(spaceId)}
              onRowMenu={() => onRowMenu(spaceRowId)}
            />
            {spaceOpen && (
              <div role="group" className="flex flex-col gap-0.5">
                {orderByRole(space.panes, members).map(({ leaf }) => rowOf(leaf, space.label, false, space.panes.indexOf(leaf) + 1))}
              </div>
            )}
          </div>
        );
      })}
      {!needle && moreCount > 0 && (
        <button
          type="button"
          data-testid={TESTID.explorer.more}
          aria-label={t("explorer.moreSpacesAria", { n: moreCount })}
          onClick={() => onExpandMore(node.id)}
          className={`${phone ? "min-h-11" : "min-h-7"} w-full rounded-(--aui-radius-sm) pl-7 pr-2 text-left text-(length:--aui-text-12) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)`}
        >
          {t("explorer.moreSpaces", { n: moreCount })}
        </button>
      )}
      {looseTerminals.map((leaf, index) => rowOf(leaf, null, false, index + 1))}
    </div>
  );
}

function SpaceHeader({ label, panes, hostId, attention, open, phone, onToggle, onRowMenu }: {
  label: string;
  panes: readonly PaneLeaf[];
  hostId: string;
  attention: AttentionSnapshot;
  open: boolean;
  phone: boolean;
  onToggle: () => void;
  onRowMenu: () => void;
}) {
  const { t } = useT();
  const counts = countsOf(t, treeCounts(attention, hostId, panes));
  return (
    <div
      onContextMenu={(event) => { event.preventDefault(); onRowMenu(); }}
      className={`group flex ${phone ? "min-h-11" : "min-h-7"} w-full items-center rounded-(--aui-radius-sm) transition-colors hover:bg-(--aui-subtle)`}
    >
      <button
        type="button"
        data-testid={TESTID.shell.spaceRow}
        onClick={onToggle}
        className="flex min-w-0 flex-1 items-center gap-1.5 pl-2 pr-1 text-left text-(length:--aui-text-13) font-medium text-(--aui-ink)"
      >
        <Icon icon={open ? ArrowDown01Icon : ArrowRight01Icon} size={12} />
        <Icon icon={Folder01Icon} size={14} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {counts ? (
          <span className={`shrink-0 text-(length:--aui-text-11) font-medium ${TONE_TEXT[counts.tone]}`}>{counts.text}</span>
        ) : null}
        <span className="shrink-0 text-(length:--aui-text-11) font-normal tabular-nums text-(--aui-muted)">{panes.length}</span>
      </button>
      <button
        type="button"
        data-testid={TESTID.explorer.rowMenu}
        aria-label={t("pane.menu")}
        onClick={(event) => { event.stopPropagation(); onRowMenu(); }}
        className={`grid shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-opacity hover:bg-(--aui-surface) hover:text-(--aui-ink) ${
          phone ? "size-9 opacity-85" : "mr-1 size-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        }`}
      >
        <Icon icon={MoreHorizontalIcon} size={14} />
      </button>
    </div>
  );
}

export function ShellSidebarContent({ onNavigate, showing = true }: { readonly onNavigate?: () => void; readonly showing?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const phone = usePhone();
  const fleet = useHosts();
  const board = useBoardRows();
  const attention = useAttention();
  const sources = useMachineSources();
  const prefs = useExplorerPrefs();
  const tree = useExplorerTree(sources, prefs);
  const openPaneById = useOpenPane(sources, onNavigate);
  const rows = useRowActions({ sources, prefs, arranged: tree.arranged, naming: tree.naming, openPane: openPaneById });
  const focus = useRowFocus(rows.openFor);
  const now = useMinuteTick();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [adding, setAdding] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");

  const waiting = useMemo(() => board.entries.filter((entry) => entry.waiting && entry.openable), [board.entries]);
  const hostMap = useMemo(() => new Map(fleet.hosts.map((host) => [host.id, host] as const)), [fleet.hosts]);
  const sinceByHostPane = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of board.entries) {
      if (entry.row.since !== undefined) map.set(`${entry.hostId}:${entry.terminal.key}`, entry.row.since);
    }
    return map;
  }, [board.entries]);

  const toggle = (id: string): void => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const openPane = (host: HostSession, paneKey: string): void => {
    if (hosts.active.id !== host.id) hosts.setActive(host.id);
    host.select(paneKey);
    afterLayerClosed(() => router.push(`/w${paneLink({ host: host.id, key: paneKey })}`));
    onNavigate?.();
  };

  const openAgents = (): void => { afterLayerClosed(() => router.push("/needs-you")); onNavigate?.(); };
  const openMachines = (): void => { afterLayerClosed(() => router.push("/machines")); onNavigate?.(); };
  const addHost = sources.hosts.find((item) => item.host.active)?.host ?? sources.hosts[0]?.host ?? null;

  const emptyFleet = sources.nodes.length === 0 && sources.saved.length === 0 && sources.cached.length === 0;

  return (
    <div data-testid={TESTID.explorer.panel} className="flex flex-col gap-1">
      <div data-testid={TESTID.shell.sidebar} className="flex flex-col gap-1">
        {!emptyFleet ? <NeedsYouSection waiting={waiting} now={now} showing={showing} onOpenPane={openPane} onOpenAgents={openAgents} /> : null}
        {!emptyFleet ? <FinishedHeader count={finishedCount(attention)} onOpenAgents={openAgents} /> : null}
        <section className="flex flex-col gap-0.5" aria-label={t("view.machines")}>
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              data-testid={TESTID.shell.machinesList}
              onClick={openMachines}
              className="flex min-w-0 flex-1 items-center justify-between rounded-(--aui-radius-sm) px-2 py-1 text-left text-(length:--aui-text-11) font-medium tracking-[0.02em] text-(--aui-text) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
            >
              <span>{t("view.machines")}</span>
            </button>
            {!emptyFleet && (
              <button
                type="button"
                data-testid={TESTID.explorer.addMachine}
                aria-label={t("explorer4.addMachine")}
                title={t("explorer4.addMachine")}
                disabled={!addHost}
                onClick={() => setAdding(true)}
                className="grid size-6 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink) disabled:opacity-40"
              >
                <Icon icon={PlusSignIcon} size={13} />
              </button>
            )}
          </div>
          {emptyFleet ? (
            <p data-testid={TESTID.firstRun.sidebarEmpty} className="px-2 py-1 text-(length:--aui-text-12) text-(--aui-text)">
              {t("firstRun.noMachineYet")}
            </p>
          ) : (
            <>
              <div className="px-1.5 pb-1">
                <input
                  type="search"
                  value={filterQuery}
                  onChange={(event) => setFilterQuery(event.target.value)}
                  data-testid={TESTID.explorer.filter}
                  aria-label={t("explorer.filterPlaceholder")}
                  placeholder={t("explorer.filterPlaceholder")}
                  className="h-7 w-full rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-page) px-2 text-(length:--aui-text-12) text-(--aui-ink) placeholder:text-(--aui-placeholder) focus:border-(--aui-border-strong) focus:outline-none"
                />
              </div>
              <div
                role="tree"
                aria-label={t("view.machines")}
                data-testid={TESTID.explorer.tree}
                onFocusCapture={focus.onFocusCapture}
                onKeyDownCapture={focus.onKeyDownCapture}
                className="flex flex-col gap-0.5"
              >
                {tree.arranged.machines.map((node) => (
                  <MachineBranch
                    key={node.id}
                    node={node}
                    moreCount={tree.arranged.more.get(node.id) ?? 0}
                    hostMap={hostMap}
                    activeHostId={fleet.active.id}
                    selectedPaneKey={sources.state.selected}
                    sinceByHostPane={sinceByHostPane}
                    now={now}
                    phone={phone}
                    collapsed={collapsed}
                    onToggle={toggle}
                    onExpandMore={tree.revealMore}
                    onOpenPane={openPane}
                    onOpenMachines={openMachines}
                    onRowMenu={rows.openFor}
                    filterQuery={filterQuery}
                    attention={attention}
                    showing={showing}
                  />
                ))}
              </div>
              {(tree.arranged.hidden > 0 || tree.showHidden) && (
                <button
                  type="button"
                  data-testid={TESTID.explorer.hiddenToggle}
                  aria-pressed={tree.showHidden}
                  onClick={tree.toggleHidden}
                  className={`${phone ? "min-h-11" : "min-h-7"} rounded-(--aui-radius-sm) px-2 text-left text-(length:--aui-text-12) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)`}
                >
                  {tree.showHidden ? t("shell.explorer.hideHidden") : t("shell.explorer.showHidden", { n: tree.arranged.hidden })}
                </button>
              )}
            </>
          )}
        </section>
      </div>
      <RowActions
        title={rows.title}
        actions={rows.actions}
        targets={rows.targets}
        targetLabel={rows.targetLabel}
        onMove={rows.onMove}
        onClose={rows.close}
      />
      <RenameDialog request={rows.renaming} onClose={rows.closeRename} />
      <ConfirmGate
        open={rows.closing !== null}
        onOpenChange={(next) => { if (!next) rows.closeClosing(); }}
        title={rows.closing?.kind === "space" ? t("space.close") : t("pane.close")}
        description={rows.closing ? t(rows.closing.kind === "space" ? "space.closeConfirm" : "pane.closeConfirm", rows.closing.kind === "space" ? { space: rows.closing.label } : { pane: rows.closing.label }) : undefined}
        confirmLabel={rows.closing?.kind === "space" ? t("space.close") : t("pane.close")}
        danger
        onConfirm={() => rows.closing?.submit()}
      />
      {addHost ? (
        <MachineDialog
          host={addHost}
          request={adding ? { mode: "add" } : null}
          onClose={() => setAdding(false)}
          onDone={() => { void addHost.refresh().catch((failure: unknown) => notifyError(failure)); }}
        />
      ) : null}
    </div>
  );
}

/** Sidebar footer matching sketch A: Activity (/activity) on the left, Settings icon on the right. */
export function ShellSidebarFooter({ onNavigate, showing = true }: { readonly onNavigate?: () => void; readonly showing?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const current = viewPathOf(usePathname());
  const update = useUpdateState();
  const phone = usePhone();
  const board = useBoardRows();
  const state = useSession();
  const waiting = board.entries.filter((entry) => entry.waiting && entry.openable).length;
  const statusTone: MarkTone = state.status === "online" ? "done" : state.status === "reconnecting" || state.status === "connecting" ? "waiting" : "idle";
  const statusWord = state.status === "online"
    ? t("set4.machines.connected")
    : t(`status.${state.status === "connecting" || state.status === "reconnecting" ? state.status : "offline"}` as "status.offline");

  return (
    <div data-testid={TESTID.shell.footer} className="hv-side-footer flex min-w-0 flex-1 flex-col gap-1.5">
      <div
        className="flex items-center gap-1.5 px-2 py-0.5 text-(length:--aui-text-11) text-(--aui-muted)"
      >
        <StatusDot tone={statusTone} />
        <span className="min-w-0 truncate">{statusWord}</span>
        {state.hello?.scope && (
          <span className="shrink-0 rounded-(--aui-radius-sm) bg-(--aui-subtle) px-1 py-0.5 font-mono leading-none text-(--aui-text)">
            {state.hello.scope === "act" ? t("shell.status.scopeAct") : t("shell.status.scopeRead")}
          </span>
        )}
        <span className="ml-auto shrink-0 tabular-nums">{t("shell.status.panes", { n: state.terminals.length })}</span>
      </div>
      {update.ready && (
        <div
          data-testid={TESTID.shell.updateRow}
          className="flex items-center justify-between gap-2 rounded-(--aui-radius-sm) bg-(--aui-subtle) px-2 py-1 text-(length:--aui-text-12) text-(--aui-ink)"
        >
          <span className="truncate">{t("shell.updateReady")}</span>
          <button
            type="button"
            data-testid={TESTID.shell.updateNow}
            onClick={updateNow}
            className="shrink-0 rounded-(--aui-radius-sm) bg-(--aui-primary) px-2 py-0.5 text-(length:--aui-text-11) font-medium text-(--aui-on-primary) transition-opacity hover:opacity-90"
          >
            {t("shell.reload")}
          </button>
        </div>
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          data-testid={TESTID.shell.activityLink}
          aria-current={current === "/activity" ? "page" : undefined}
          onClick={() => { afterLayerClosed(() => router.push("/activity")); onNavigate?.(); }}
          className={`flex ${phone ? "h-11" : "h-8"} min-w-0 flex-1 items-center gap-2 rounded-(--aui-radius-sm) px-2 text-(length:--aui-text-13) transition-colors ${
            current === "/activity"
              ? "bg-(--aui-subtle) font-medium text-(--aui-ink)"
              : "text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
          }`}
        >
          <Icon icon={Activity01Icon} size={15} />
          <span className="truncate">{t("shell.activity")}</span>
        </button>
        <button
          type="button"
          data-testid={TESTID.shell.searchLink}
          aria-current={current === "/search" ? "page" : undefined}
          onClick={() => { afterLayerClosed(() => router.push("/search")); onNavigate?.(); }}
          className={`hv-side-search ${phone ? "h-11" : "h-8"} ${current === "/search" ? "is-current" : ""}`}
          aria-label={t("shell.search")}
          title={t("shell.search")}
        >
          <Icon icon={Search01Icon} size={15} />
        </button>
        <button
          type="button"
          data-testid={TESTID.shell.needsYou}
          aria-label={`${t("pane.lane.waiting")} · ${waiting}`}
          title={t("pane.lane.waiting")}
          aria-current={current === "/needs-you" ? "page" : undefined}
          onClick={() => { afterLayerClosed(() => router.push("/needs-you")); onNavigate?.(); }}
          className={`flex ${phone ? "h-11 min-w-11" : "h-8 min-w-8"} shrink-0 items-center justify-center gap-1 rounded-(--aui-radius-sm) px-1.5 transition-colors ${
            current === "/needs-you" ? "bg-(--aui-subtle)" : "hover:bg-(--aui-subtle)"
          }`}
        >
          <AgentMark tone={waiting > 0 ? "waiting" : "idle"} showing={showing} />
          <span className={`text-(length:--aui-text-11) font-semibold tabular-nums ${waiting > 0 ? "text-(--aui-warning)" : "text-(--aui-muted)"}`}>{waiting}</span>
        </button>
        <button
          type="button"
          data-testid={TESTID.shell.settingsOpen}
          aria-label={t("settings.title")}
          title={t("settings.title")}
          aria-current={current === "/settings" ? "page" : undefined}
          onClick={() => { afterLayerClosed(() => router.push("/settings")); onNavigate?.(); }}
          className={`grid ${phone ? "size-11" : "size-8"} shrink-0 place-items-center rounded-(--aui-radius-sm) transition-colors ${
            current === "/settings"
              ? "bg-(--aui-subtle) text-(--aui-ink)"
              : "text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
          }`}
        >
          <Icon icon={SettingsIcon} size={15} />
        </button>
      </div>
    </div>
  );
}
