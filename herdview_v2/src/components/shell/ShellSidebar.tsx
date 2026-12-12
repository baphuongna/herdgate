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
import { useEffect, useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { updateNow, useUpdateState } from "@/app/providers/UpdateProvider";
import { useBoardRows, type BoardEntry } from "@/components/agents/useBoardRows";
import { RowActions } from "@/components/explorer/RowActions";
import { useOpenPane, useRowActions, useRowFocus } from "@/components/explorer/useExplorerActions";
import { useExplorerPrefs } from "@/components/explorer/useExplorerPrefs";
import { useExplorerTree } from "@/components/explorer/useExplorerTree";
import { treeId } from "@/components/kit/model";
import { MachineDialog } from "@/components/machines/MachineDialog";
import { RenameDialog } from "@/components/workbench/RenameDialog";
import { agentEntryOf } from "@/lib/client/agent-roster";
import { paneLink } from "@/lib/client/back-layers";
import type { MachineNode, PaneLeaf } from "@/lib/client/explorer-model";
import { hostLabelOf, hosts, useHosts, type HostSession } from "@/lib/client/hosts";
import { notifyError } from "@/lib/client/notify";
import { usePhone } from "@/lib/client/use-phone";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import {
  Activity01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ComputerIcon,
  Folder01Icon,
  Icon,
  PlusSignIcon,
  SettingsIcon,
} from "@/screens/app-shell";
import { useMachineSources } from "@/ui/explorer/useMachineSources";
import { AgentMark, StatusDot, answerHintKeyOf, compactAge, paneToneOf } from "./AgentMark";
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

function paneDisplayName(leaf: PaneLeaf, terminal: Terminal | undefined, meta: TerminalMeta | undefined): string {
  const entry = terminal ? agentEntryOf(terminal, meta) : null;
  if (entry?.program) {
    const lower = leaf.label.toLowerCase();
    if (!lower.includes(entry.program.toLowerCase())) return `${entry.program} · ${leaf.label}`;
  }
  return leaf.label;
}

interface NeedsYouProps {
  readonly waiting: readonly BoardEntry[];
  readonly active: boolean;
  readonly onOpenPane: (host: HostSession, paneKey: string) => void;
  readonly onOpenAgents: () => void;
}

function NeedsYouSection({ waiting, active, onOpenPane, onOpenAgents }: NeedsYouProps) {
  const { t } = useT();
  return (
    <section className="flex flex-col gap-0.5 pb-2" aria-label={t("pane.lane.waiting")}>
      <button
        type="button"
        data-testid={TESTID.shell.needsYou}
        aria-current={active ? "page" : undefined}
        onClick={onOpenAgents}
        className={`flex items-center gap-1.5 rounded-(--aui-radius-sm) px-2 py-1 text-left text-(length:--aui-text-11) font-medium tracking-[0.02em] transition-colors ${
          active
            ? "bg-(--aui-subtle) text-(--aui-ink)"
            : "text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
        }`}
      >
        <span>{t("pane.lane.waiting")}</span>
        <span aria-hidden="true">·</span>
        <span className={`tabular-nums ${waiting.length > 0 ? "text-(--aui-warning)" : "text-(--aui-muted)"}`}>
          {waiting.length}
        </span>
      </button>
      {waiting.map((entry) => {
        const hostName = hostLabelOf(entry.host, t("explorer4.localHost"));
        return (
          <button
            key={`${entry.hostId}:${entry.terminal.key}`}
            type="button"
            data-testid={TESTID.shell.needsYouRow}
            data-key={entry.terminal.key}
            onClick={() => onOpenPane(entry.host, entry.terminal.key)}
            className="flex min-h-8 w-full items-center gap-2 rounded-(--aui-radius-sm) px-2 text-left text-(length:--aui-text-13) text-(--aui-ink) transition-colors hover:bg-(--aui-subtle)"
          >
            <AgentMark tone="waiting" seed={entry.row.agent ?? entry.row.title} />
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium">{entry.row.title}</span>
              <span className="text-(--aui-muted)">{` · ${hostName}`}</span>
            </span>
            <span className="shrink-0 text-(length:--aui-text-11) font-medium text-(--aui-warning)">
              {t(answerHintKeyOf(entry.row.msg))}
            </span>
          </button>
        );
      })}
    </section>
  );
}

interface PaneRowProps {
  readonly machineId: string;
  readonly leaf: PaneLeaf;
  readonly host: HostSession;
  readonly active: boolean;
  readonly sinceMs: number | undefined;
  readonly now: number;
  readonly phone: boolean;
  readonly indent: "space" | "host";
  readonly onOpenPane: (host: HostSession, paneKey: string) => void;
}

function PaneTreeRow({ machineId, leaf, host, active, sinceMs, now, phone, indent, onOpenPane }: PaneRowProps) {
  const state = host.getState();
  const terminal = state.terminals.find((item) => item.key === leaf.key);
  const meta = state.metaByKey[leaf.key];
  const entry = terminal ? agentEntryOf(terminal, meta) : null;
  const tone = paneToneOf(leaf.state, leaf.waiting);
  const label = paneDisplayName(leaf, terminal, meta);
  const waitAge = leaf.waiting ? compactAge(sinceMs, now) : null;
  const pad = indent === "space" ? "pl-9 pr-2" : "pl-6 pr-2";
  const height = phone ? "min-h-11" : "min-h-7";

  return (
    <div role="treeitem" tabIndex={-1} aria-selected={active} data-id={treeId.pane(machineId, leaf.key)} data-key={leaf.key}>
      <button
        type="button"
        data-testid={TESTID.shell.paneRow}
        data-key={leaf.key}
        data-active={active || undefined}
        onClick={() => onOpenPane(host, leaf.key)}
        className={`flex ${height} w-full items-center gap-2 rounded-(--aui-radius-sm) ${pad} text-left text-(length:--aui-text-13) transition-colors ${
          active
            ? "bg-(--aui-subtle) font-medium text-(--aui-ink)"
            : "text-(--aui-text) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
        }`}
      >
        <AgentMark tone={tone} seed={entry?.program ?? (leaf.state ? leaf.label : null)} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {waitAge && (
          <span className="shrink-0 rounded-full bg-(--aui-warning-soft) px-1.5 py-0.5 text-(length:--aui-text-11) leading-none font-medium tabular-nums text-(--aui-warning)">
            {waitAge}
          </span>
        )}
        <StatusDot tone={tone} />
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
}

function MachineBranch(props: MachineBranchProps) {
  const { t } = useT();
  const { node, moreCount, hostMap, activeHostId, selectedPaneKey, sinceByHostPane, now, phone, collapsed, onToggle, onExpandMore, onOpenPane, onOpenMachines } = props;
  const offline = node.state === "offline" || node.state === "saved";
  const host = node.hostId ? hostMap.get(node.hostId) : undefined;
  const label = node.name || t("explorer4.localHost");
  const isOpen = !offline && !collapsed.has(node.id);
  const offlineAge = offline ? compactAge(node.lastSeenAt, now) : null;
  const height = phone ? "min-h-11" : "min-h-7";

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
        onClick={() => onToggle(node.id)}
        className={`flex ${height} w-full items-center gap-1.5 rounded-(--aui-radius-sm) px-2 text-left text-(length:--aui-text-13) font-medium text-(--aui-ink) transition-colors hover:bg-(--aui-subtle)`}
      >
        <Icon icon={isOpen ? ArrowDown01Icon : ArrowRight01Icon} size={12} />
        <Icon icon={ComputerIcon} size={14} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {node.transport === "local" ? (
          <span className="shrink-0 text-(length:--aui-text-11) font-normal text-(--aui-muted)">{t("shell.local")}</span>
        ) : (
          <StatusDot tone={node.state === "online" ? "done" : "idle"} />
        )}
      </button>
      {isOpen && (
        <div role="group" className="flex flex-col gap-0.5">
          {node.spaces.map((space) => {
            const spaceId = `${node.id}:${space.id}`;
            const spaceOpen = !collapsed.has(spaceId);
            return (
              <div key={space.id} role="treeitem" tabIndex={-1} aria-expanded={spaceOpen} data-id={treeId.space(node.id, space.id)}>
                <button
                  type="button"
                  data-testid={TESTID.shell.spaceRow}
                  onClick={() => onToggle(spaceId)}
                  className={`flex ${height} w-full items-center gap-1.5 rounded-(--aui-radius-sm) pl-5 pr-2 text-left text-(length:--aui-text-13) text-(--aui-text) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)`}
                >
                  <Icon icon={spaceOpen ? ArrowDown01Icon : ArrowRight01Icon} size={12} />
                  <Icon icon={Folder01Icon} size={14} />
                  <span className="min-w-0 flex-1 truncate">{space.label}</span>
                  <span className="shrink-0 text-(length:--aui-text-11) tabular-nums text-(--aui-muted)">{space.panes.length}</span>
                </button>
                {spaceOpen && (
                  <div role="group" className="flex flex-col gap-0.5">
                    {space.panes.map((leaf) => (
                      <PaneTreeRow
                        key={leaf.key}
                        machineId={node.id}
                        leaf={leaf}
                        host={host}
                        active={host.id === activeHostId && leaf.key === selectedPaneKey}
                        sinceMs={sinceByHostPane.get(`${host.id}:${leaf.key}`)}
                        now={now}
                        phone={phone}
                        indent="space"
                        onOpenPane={onOpenPane}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {moreCount > 0 && (
            <button
              type="button"
              data-testid={TESTID.explorer.more}
              aria-label={t("explorer.moreSpacesAria", { n: moreCount })}
              onClick={() => onExpandMore(node.id)}
              className={`${height} rounded-(--aui-radius-sm) pl-9 pr-2 text-left text-(length:--aui-text-12) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)`}
            >
              {t("explorer.moreSpaces", { n: moreCount })}
            </button>
          )}
          {node.terminals.map((leaf) => (
            <PaneTreeRow
              key={leaf.key}
              machineId={node.id}
              leaf={leaf}
              host={host}
              active={host.id === activeHostId && leaf.key === selectedPaneKey}
              sinceMs={sinceByHostPane.get(`${host.id}:${leaf.key}`)}
              now={now}
              phone={phone}
              indent="host"
              onOpenPane={onOpenPane}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ShellSidebarContent({ onNavigate }: { readonly onNavigate?: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const phone = usePhone();
  const fleet = useHosts();
  const board = useBoardRows();
  const sources = useMachineSources();
  const prefs = useExplorerPrefs();
  const tree = useExplorerTree(sources, prefs);
  const openPaneById = useOpenPane(sources, onNavigate);
  const rows = useRowActions({ sources, prefs, arranged: tree.arranged, naming: tree.naming, openPane: openPaneById });
  const focus = useRowFocus(rows.openFor);
  const now = useMinuteTick();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [adding, setAdding] = useState(false);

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

  const current = viewPathOf(usePathname());
  const openAgents = (): void => { afterLayerClosed(() => router.push("/needs-you")); onNavigate?.(); };
  const openMachines = (): void => { afterLayerClosed(() => router.push("/machines")); onNavigate?.(); };
  const addHost = sources.hosts.find((item) => item.host.active)?.host ?? sources.hosts[0]?.host ?? null;

  const emptyFleet = sources.nodes.length === 0 && sources.saved.length === 0 && sources.cached.length === 0;

  return (
    <div data-testid={TESTID.explorer.panel} className="flex flex-col gap-1">
      <div data-testid={TESTID.shell.sidebar} className="flex flex-col gap-1">
        {!emptyFleet ? (
          <NeedsYouSection waiting={waiting} active={current === "/needs-you"} onOpenPane={openPane} onOpenAgents={openAgents} />
        ) : null}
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
export function ShellSidebarFooter({ onNavigate }: { readonly onNavigate?: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const current = viewPathOf(usePathname());
  const update = useUpdateState();

  return (
    <div className="flex flex-col gap-1.5 border-t border-(--aui-border) pt-2">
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
          className={`flex h-8 min-w-0 flex-1 items-center gap-2 rounded-(--aui-radius-sm) px-2 text-(length:--aui-text-13) transition-colors ${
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
          data-testid={TESTID.shell.settingsOpen}
          aria-label={t("settings.title")}
          title={t("settings.title")}
          aria-current={current === "/settings" ? "page" : undefined}
          onClick={() => { afterLayerClosed(() => router.push("/settings")); onNavigate?.(); }}
          className={`grid size-8 shrink-0 place-items-center rounded-(--aui-radius-sm) transition-colors ${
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
