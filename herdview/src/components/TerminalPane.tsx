import "@tavrix/components/badge/index.css";
import "@tavrix/components/breadcrumb/index.css";
import "@tavrix/components/button/index.css";
import "@tavrix/components/dialog/index.css";
import "@tavrix/components/dropdown-menu/index.css";
import "@tavrix/components/empty-state/index.css";
import "@tavrix/components/hover-card/index.css";
import "@tavrix/components/icon-button/index.css";
import "@tavrix/components/kbd/index.css";
import "@tavrix/components/resizable/index.css";
import "@tavrix/components/segmented-control/index.css";
import "@tavrix/components/text-area/index.css";
import "@tavrix/components/thinking-loader/index.css";
import "@tavrix/components/tooltip/index.css";
import "@tavrix/components/text-field/index.css";
import type { Drafts } from "./terminal/shared";

import { XtermView } from "./terminal/XtermView";
import { TuiTerminalView } from "./terminal/TuiTerminalView";
import { PaneHeaderSlot } from "./terminal/PaneToolbar";
import { DecisionInputContext, ViewportDecisionCard, type DecisionInput } from "./chat/DecisionCard";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight, BellOff, Columns2, Copy, Folder, Info, Lock, Maximize2, MoreHorizontal, RefreshCw, Pencil, Pin, Terminal as TerminalIcon, Unlock, X } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import { Breadcrumb, type BreadcrumbItem } from "@tavrix/components/breadcrumb/index";
import { Button } from "@tavrix/components/button/index";
import { Dialog } from "@tavrix/components/dialog/index";
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu/index";
import { EmptyState } from "@tavrix/components/empty-state/index";
import { HoverCard } from "@tavrix/components/hover-card/index";
import { IconButton } from "@tavrix/components/icon-button/index";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@tavrix/components/resizable/index";
import { Tooltip } from "@tavrix/components/tooltip/index";
import { displayTitle, type TabLayoutView, type Terminal, type TerminalMeta } from "@/lib/model";
import { HostProvider, hosts, useHost, useHosts, useSession, hostLabelOf } from "@/lib/client/hosts";
import { notifyError, notifyOk } from "@/lib/client/notify";
import { useT } from "@/lib/i18n";
import { opAvailable } from "@/components/workbench/availability";
import { PREFS, windowNameOf } from "@/components/workbench/s5Prefs";
import { restoredPane } from "@/components/workbench/s5";
import { TabLayout } from "@/components/workbench-ops/TabLayout";
import { TabStrip } from "@/components/workbench-ops/TabStrip";
import "@/styles/s5.css";
import { TextField } from "@tavrix/components/text-field/index";
import type { Hello } from "@/lib/protocol";
import { errorText } from "./terminal/shared";
import { PaneToolBody, paneToolItems, usePaneToolShown } from "@/components/pane-tools/paneTools";

/** Proportional clickable mini-map when a Herdr TUI tab contains multiple split panes. */
function TabLayoutMinimap({ layout, activePaneId }: { layout: TabLayoutView; activePaneId: string }) {
  const session = useHost();
  if (layout.panes.length <= 1) return null;
  return (
    <Tooltip content="Tab split layout — click a pane to inspect">
      <div
        className="relative h-5 w-11 shrink-0 overflow-hidden rounded-[4px] border border-(--aui-border-strong) bg-(--hv-page)"
        aria-label="Tab pane layout"
      >
        {layout.panes.map((p) => {
          const isCurrent = p.paneId === activePaneId;
          return (
            <button
              key={p.paneId}
              type="button"
              onClick={() => session.select(`tui:${p.paneId}`)}
              title={p.paneId}
              style={{
                left: `${(p.x / layout.width) * 100}%`,
                top: `${(p.y / layout.height) * 100}%`,
                width: `${(p.width / layout.width) * 100}%`,
                height: `${(p.height / layout.height) * 100}%`,
              }}
              className={
                "absolute border border-(--hv-page) transition-colors " +
                (isCurrent ? "bg-(--aui-primary)/75" : "bg-(--aui-subtle) hover:bg-(--aui-primary)/30")
              }
            />
          );
        })}
      </div>
    </Tooltip>
  );
}
/**
 * The tab a pane is shown as: a tab with several panes is drawn whole, at Herdr's rectangles – unless
 * Herdr zoomed one pane, the operator compares two panes side by side, or this is a phone (one pane
 * per screen). `null` means the pane is shown on its own.
 */
function drawnTabOf(terminal: Terminal, layouts: readonly TabLayoutView[], hasSplit: boolean, compact: boolean): TabLayoutView | null {
  if (compact || hasSplit || terminal.backend !== "tui" || !terminal.tabId) return null;
  const layout = layouts.find((l) => l.tabId === terminal.tabId);
  return layout && layout.panes.length > 1 && !layout.zoomed ? layout : null;
}

/**
 * The React key of a pane's frame. A tab drawn whole is one frame for all of its panes: moving the
 * focus inside the tab re-renders that frame (header, band) and leaves every mirror mounted. Keyed
 * by the pane instead, each focus change would remount the frame and rebuild all of the tab's
 * mirrors from nothing – the whole tab blinking as if the page had been reloaded.
 */

function SingleTerminalFrame({
  terminal,
  slot,
  canAct,
  allTerminals,
  metaByKey,
  layouts,
  hasSplit,
  compact,
  hello,
  onDrop,
}: {
  terminal: Terminal;
  slot: "primary" | "split";
  canAct: boolean;
  hello: Hello | null;
  compact: boolean;
  allTerminals: readonly Terminal[];
  metaByKey: Record<string, TerminalMeta>;
  layouts: readonly TabLayoutView[];
  hasSplit: boolean;
  onDrop(message: string): void;
}) {
  const { t } = useT();
  // Đợt 5: the frame follows the host its pane belongs to (a second host's pane can sit in the split).
  const session = useHost();
  const fleet = useHosts();
  const drafts = session.drafts;
  const meta = metaByKey[terminal.key];
  const title = displayTitle(terminal, meta);
  // Đợt 6–7: tab công cụ (Git, Files) của workspace đang chọn trên pane này thì nó phủ lên thân pane (terminal vẫn chạy bên dưới).
  const toolShown = usePaneToolShown(terminal);
  const closeLabel = terminal.backend === "hc" ? "Kill terminal" : "Close pane";
  const [confirmClose, setConfirmClose] = useState(false);
  const [rename, setRename] = useState<string | null>(null);
  // Device-local marks (C15/D02): no backend call, so they are read straight from the store.
  const [marks, setMarks] = useState(0);
  /** Desktop: where the reading toolbar draws inside this header (PaneToolbar → HeaderTools). */
  const [toolSlot, setToolSlot] = useState<HTMLElement | null>(null);
  void marks;
  const muted = session.prefs.readList(PREFS.muted).includes(terminal.key);
  const locked = session.prefs.readList(PREFS.locked).includes(terminal.key);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);
  const busy = useRef(false);
  // C07: the SplitDividers layer measures its drags against this element's box.
  const body = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const runAction = async (action: () => Promise<void>, close = false): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    const setError = close ? setCloseError : setActionError;
    setError(null);
    try {
      await action();
      if (close) { drafts.values.delete(terminal.key); setConfirmClose(false); }
    } catch (error) {
      setError(errorText(error));
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const splitPane = (direction: "right" | "down"): void => {
    void runAction(async () => {
      try { await session.splitTuiPane(terminal, direction); }
      catch (error) {
        notifyError(error, { action: { label: t("error.retry"), onSelect: () => splitPane(direction) } });
        throw error;
      }
    });
  };
  const tabLayout = useMemo(
    () => (terminal.backend === "tui" && terminal.tabId ? layouts.find((l) => l.tabId === terminal.tabId) ?? null : null),
    [terminal.backend, terminal.tabId, layouts],
  );
  // The pane's real grid (Herdr reports cell sizes); a headless or unknown layout falls back to 120×40.
  const grid = useMemo(() => {
    const rect = tabLayout?.panes.find((p) => p.paneId === terminal.id);
    return rect && rect.width > 1 && rect.height > 1 ? { cols: rect.width, rows: rect.height } : { cols: 120, rows: 40 };
  }, [tabLayout, terminal.id]);
  // A tab with several panes is drawn whole, at Herdr's rectangles – unless Herdr zoomed one pane,
  // the operator compares two panes side by side, or this is a phone (one pane per screen).
  const showTab = drawnTabOf(terminal, layouts, hasSplit, compact) !== null;
  const [decisionInput, setInput] = useState<DecisionInput | null>(null);
  const decisionContext = useMemo(() => ({ pane: terminal.key, setInput }), [terminal.key]);

  const crumbs = useMemo((): BreadcrumbItem[] => {
    if (terminal.backend === "tui") {
      return [
        {
          label: meta?.workspaceLabel ?? terminal.workspaceId ?? "Herdr",
          icon: <Folder className="size-3.5" aria-hidden="true" />,
        },
        ...(meta?.tabLabel ? [{ label: `Tab ${meta.tabLabel}` }] : []),
        { label: title },
      ];
    }
    return [
      {
        label: terminal.machine ?? "herdr-core",
        icon: <TerminalIcon className="size-3.5" aria-hidden="true" />,
      },
      { label: title },
    ];
  }, [terminal, meta, title]);

  // The pane beside this one: any pane of this host, then each other connected host as a submenu.
  const splitChoices: DropdownMenuItem[] = allTerminals
    .filter((t) => t.key !== terminal.key)
    .map((t) => ({
      label: displayTitle(t, metaByKey[t.key]),
      description: `${t.backend} · ${t.id}`,
      icon: <Columns2 className="size-3.5" aria-hidden="true" />,
      onSelect: () => session.sideBySide(t.key),
    }));
  for (const other of fleet.hosts) {
    if (other === session || other.state.status !== "online") continue;
    const panes = other.state.terminals;
    if (panes.length === 0) continue;
    splitChoices.push({
      label: t("pane.beside.onHost", { host: hostLabelOf(other, t("explorer4.localHost")) }),
      description: panes.length === 1 ? "1 pane" : `${panes.length} panes`,
      icon: <Columns2 className="size-3.5" aria-hidden="true" />,
      submenu: panes.map((pane) => ({
        label: displayTitle(pane, other.state.metaByKey[pane.key]),
        description: `${pane.backend} · ${pane.id}`,
        onSelect: () => other.sideBySide(pane.key),
      })),
    });
  }

  const actionItems: DropdownMenuItem[] = [
    {
      label: "Copy terminal ID",
      description: terminal.id,
      icon: <Copy className="size-3.5" aria-hidden="true" />,
      onSelect: () => void runAction(async () => { await navigator.clipboard.writeText(terminal.id); notifyOk(t("notify.copied")); }),
    },
    ...(terminal.cwd
      ? [
          {
            label: "Copy working directory",
            description: terminal.cwd,
            icon: <Folder className="size-3.5" aria-hidden="true" />,
            onSelect: () => void runAction(() => navigator.clipboard.writeText(terminal.cwd!)),
          },
        ]
      : []),
    // Đợt 6–7: Git và Files của worktree chứa thư mục pane (chỉ pane TUI có cwd, chỉ bản thiết bị).
    ...paneToolItems(terminal, title, session.id),
    {
      label: "Refresh snapshot",
      divider: true,
      icon: <RefreshCw className="size-3.5" aria-hidden="true" />,
      onSelect: () => void runAction(() => session.refresh()),
    },
    ...(canAct ? [{ label: "Rename terminal…", icon: <Pencil size={14} aria-hidden="true" />, onSelect: () => { setActionError(null); setRename(title); } }] : []),
    // S5: S5 marks are this device's own; the Herdr calls appear only when the method is answerable.
    ...(terminal.backend === "tui" && opAvailable(session.state, "pane.zoom", canAct, "tui") === "ok"
      ? [{
          label: tabLayout?.zoomed ? "Restore split sizes" : "Zoom this pane",
          icon: <Maximize2 className="size-3.5" aria-hidden="true" />,
          onSelect: () => void runAction(() => session.zoomTuiPane(terminal.id, tabLayout?.zoomed ? "off" : "on")),
        }]
      : []),
    {
      label: muted ? "Unmute alerts on this device" : "Mute alerts on this device",
      icon: <BellOff className="size-3.5" aria-hidden="true" />,
      onSelect: () => { session.prefs.toggleIn(PREFS.muted, terminal.key); setMarks((version) => version + 1); },
    },
    {
      label: locked ? "Unlock this pane" : "Lock this pane",
      icon: locked ? <Unlock className="size-3.5" aria-hidden="true" /> : <Lock className="size-3.5" aria-hidden="true" />,
      onSelect: () => { session.prefs.toggleIn(PREFS.locked, terminal.key); setMarks((version) => version + 1); },
    },
    ...(canAct && terminal.backend === "tui"
      ? [
          {
            label: "Split Herdr pane right",
            divider: true,
            icon: <Columns2 className="size-3.5" aria-hidden="true" />,
            onSelect: () => splitPane("right"),
          },
          { label: "Split Herdr pane down", icon: <Columns2 size={14} aria-hidden="true" />, onSelect: () => splitPane("down") },
        ]
      : []),
    ...(canAct
      ? [
          {
            label: closeLabel,
            divider: true,
            danger: true,
            icon: <X className="size-3.5" aria-hidden="true" />,
            onSelect: () => { setCloseError(null); setConfirmClose(true); },
          },
        ]
      : []),
  ];

  const detailsCard = (
    <div className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between gap-2 font-medium text-(--aui-ink)">
        <span>{title}</span>
        <code>{terminal.id}</code>
      </div>
      <div className="text-(--aui-muted)">Backend: {terminal.backend === "hc" ? "herdr-core" : "Herdr TUI"}</div>
      {meta?.terminalTitle && meta.terminalTitle !== title && (
        <div className="text-(--aui-muted)">Title: {meta.terminalTitle}</div>
      )}
      {terminal.cwd && (
        <div className="text-(--aui-muted)">
          CWD: <code className="break-all text-(--aui-ink)">{meta?.foregroundCwd ?? terminal.cwd}</code>
        </div>
      )}
      {terminal.machine && <div className="text-(--aui-muted)">Machine: {terminal.machine}</div>}
      {meta?.agentName && (
        <div className="text-(--aui-muted)">
          Agent: <Badge size="sm" tone="info">{meta.agentName}</Badge> {meta.agentSessionSource ? `(${meta.agentSessionSource})` : ""}
        </div>
      )}
      {meta?.cols && meta.rows && (
        <div className="text-(--aui-muted)">Grid: {meta.cols} × {meta.rows}</div>
      )}
    </div>
  );

  return (
    <div className="hv-pane flex h-full min-h-0 flex-1 flex-col">
      <header className="hv-pane-header flex items-center gap-2 border-b border-(--aui-border) bg-(--hv-rail) px-3 py-1.5 text-[13px]">
        <div className="min-w-0 flex-1">
          <Breadcrumb items={crumbs} />
        </div>

        {tabLayout && !showTab && <TabLayoutMinimap layout={tabLayout} activePaneId={terminal.id} />}

        <HoverCard content={detailsCard} align="end" width={290}>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-(--aui-radius-sm) px-1.5 py-0.5 text-xs text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
            aria-label={`Details: ${terminal.id}`}
          >
            <Info className="size-3.5" aria-hidden="true" />
          </button>
        </HoverCard>

        {/* The reading toolbar's set draws here on desktop; when it does, its ⋯ carries the pane's
            actions and the header's own ⋯ below steps aside (s5.css). */}
        <span ref={setToolSlot} className="hv-pane-header-tools" />

        {!compact && slot === "primary" && !hasSplit && splitChoices.length > 0 && (
          <DropdownMenu
            align="end"
            title="Compare side-by-side"
            items={splitChoices}
            trigger={({ triggerProps }) => (
              <IconButton
                {...triggerProps}
                size="sm"
                label="Open second terminal side-by-side"
                icon={<Columns2 className="size-3.5" aria-hidden="true" />}
              />
            )}
          />
        )}

        {slot === "split" && (
          <>
            <Tooltip content="Promote to primary pane">
              <IconButton
                size="sm"
                label="Swap with primary pane"
                icon={<ArrowLeftRight className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  // This pane's host takes the stage; the pane that was there moves to the split.
                  const shown = fleet.active;
                  const prevPrimary = shown.state.selected;
                  session.show(terminal.key);
                  if (prevPrimary) shown.sideBySide(prevPrimary);
                }}
              />
            </Tooltip>
            <Tooltip content="Close split view">
              <IconButton
                size="sm"
                label="Close split view"
                icon={<X className="size-3.5" aria-hidden="true" />}
                onClick={() => session.sideBySide(null)}
              />
            </Tooltip>
          </>
        )}

        <DropdownMenu
          align="end"
          className="hv-pane-header-more"
          items={actionItems}
          trigger={({ triggerProps }) => (
            <IconButton
              {...triggerProps}
              size="sm"
              label="Terminal actions"
              disabled={pending}
              icon={<MoreHorizontal className="size-3.5" aria-hidden="true" />}
            />
          )}
        />
      </header>

      <Dialog open={rename !== null} onOpenChange={(open) => { if (!open && !busy.current) setRename(null); }} title="Rename terminal" size="sm" closeOnBackdrop={!pending} closeButton={!pending}>
        <form className="flex flex-col gap-3" onSubmit={(event) => {
          event.preventDefault();
          if (pending || !canAct || !rename?.trim()) return;
          void runAction(async () => { await session.renameTerminal(terminal, rename); setRename(null); });
        }}>
          <TextField label="Terminal label" value={rename ?? ""} maxLength={120} disabled={pending} onChange={(event) => setRename(event.target.value)} />
          {actionError && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{actionError}</p>}
          <Button type="submit" variant="primary" loading={pending} disabled={!canAct || pending || !rename?.trim()}>Save label</Button>
        </form>
      </Dialog>
      {rename === null && actionError && <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">{actionError}</p>}
      <Dialog
        role="alertdialog"
        open={confirmClose}
        onOpenChange={(open) => { if (!busy.current) setConfirmClose(open); }}
        title={`${closeLabel}?`}
        description={`${title} (${terminal.id}) will stop, including any processes running there.`}
        size="sm"
        initialFocus={cancel}
        closeOnBackdrop={false}
        closeButton={false}
        footer={(
          <>
            <Button ref={cancel} variant="secondary" disabled={pending} onClick={() => setConfirmClose(false)}>Cancel</Button>
            <Button variant="destructive" loading={pending} disabled={!canAct || pending} onClick={() => void runAction(() => session.closeTerminal(terminal), true)}>
              {pending ? "Closing…" : closeLabel}
            </Button>
          </>
        )}
      >
        {closeError && <p role="alert" className="m-0 text-(--aui-danger)">{closeError}</p>}
        {!canAct && <p className="m-0 text-(--aui-muted)">Closing is disabled until the session is synchronized and has write access.</p>}
      </Dialog>
      {slot === "primary" && decisionInput?.key === terminal.key && decisionInput.mode === "viewport" && (
        <ViewportDecisionCard terminal={terminal} meta={meta}
          canAct={canAct && decisionInput.ready && !drafts.pending.has(terminal.key)} send={decisionInput.send} />
      )}
      <PaneHeaderSlot.Provider value={showTab && tabLayout ? null : toolSlot}>
      <DecisionInputContext.Provider value={slot === "primary" ? decisionContext : null}>
      <div className="relative min-h-0 flex-1" ref={body}>
        {showTab && tabLayout ? (
          <TabLayout layout={tabLayout} focused={terminal} canAct={canAct} hello={hello} drafts={drafts} metaByKey={metaByKey} onDrop={onDrop} />
        ) : (terminal.backend === "hc" && terminal.attachable) || (terminal.backend === "tui" && hello?.scope === "act" && hello.backends.some((b) => b.backend === "tui" && b.online && b.nativeTerminal)) ? (
          <XtermView terminal={terminal} meta={meta} canAct={canAct} autoFocus={slot === "primary" && !compact} hello={hello} drafts={drafts} compact={compact} paneActions={actionItems} />
        ) : (
          <TuiTerminalView terminal={terminal} meta={meta} canAct={canAct} drafts={drafts} autoFocus={slot === "primary"} compact={compact} grid={grid} onDrop={onDrop} paneActions={actionItems} />
        )}
        {toolShown && terminal.workspaceId && <PaneToolBody tool={toolShown.tool} target={toolShown.target} workspaceId={terminal.workspaceId} />}
      </div>
      </DecisionInputContext.Provider>
      </PaneHeaderSlot.Provider>
    </div>
  );
}

function frameKeyOf(terminal: Terminal, layouts: readonly TabLayoutView[], hasSplit: boolean, compact: boolean): string {
  const tab = drawnTabOf(terminal, layouts, hasSplit, compact);
  return tab ? `tab:${tab.tabId}` : terminal.key || "none";
}

/**
 * The Workbench's pane area: the host on screen (its tab strip, its selected pane) and, when the
 * operator opened one, a pane beside it — which may belong to any host in the fleet. Each frame is
 * bound to its own host, so a second host's pane reads, resizes and types over its own connection.
 */
export function TerminalPane({ onOpenNew, compact = false }: { onOpenNew?: () => void; compact?: boolean }): ReactNode {
  const fleet = useHosts();
  const compared = compact ? null : hosts.resolve(fleet.secondary);
  const [dropError, setDropError] = useState<string | null>(null);
  const dropNotice = dropError && (
    <div role="alert" className="border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-danger)">
      {dropError}
      <Button size="sm" variant="ghost" className="ml-2" onClick={() => setDropError(null)}>Dismiss</Button>
    </div>
  );
  const shown = fleet.active;
  const primary = shown.terminal(shown.state.selected) ?? shown.state.terminals[0] ?? null;
  const primaryKey = `${shown.id}|${primary ? frameKeyOf(primary, shown.state.layouts, compared !== null, compact) : "none"}`;
  return (
    <HostProvider host={shown}>
      <section className="flex min-h-0 flex-1 flex-col" aria-label={compared ? "Split Terminals" : "Terminal"}>
        {dropNotice}
        <HostSyncLine />
        <RestorePane />
        <TabStrip />
        <ResizablePanelGroup direction="horizontal" className="min-h-0 flex-1">
          <ResizablePanel key={primaryKey} defaultSize={50} minSize={25} className="flex min-h-0 flex-col">
            <PrimaryFrame compact={compact} hasSplit={compared !== null} onOpenNew={onOpenNew} />
          </ResizablePanel>
          {/* A hairline with a grab strip and a grip over it: the handle takes no width from either terminal. */}
          {compared && <ResizableHandle key="separator" className="hv-rsz-handle" withHandle aria-label="Resize split terminals" />}
          {compared && (
            <ResizablePanel key={`${compared.host.id}|${compared.terminal.key}`} defaultSize={50} minSize={25} className="flex min-h-0 flex-col">
              <HostProvider host={compared.host}>
                <SplitFrame terminal={compared.terminal} compact={compact} />
              </HostProvider>
            </ResizablePanel>
          )}
        </ResizablePanelGroup>
      </section>
    </HostProvider>
  );
}

/** The inventory line, for the host on screen. */
function HostSyncLine(): ReactNode {
  const { syncStatus } = useSession();
  if (syncStatus === "ready") return null;
  return (
    <div role="status" className="border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-muted)">
      {syncStatus === "syncing" ? "Synchronizing terminal inventory…" : "Terminal inventory is stale. Input is paused."}
    </div>
  );
}

/** The frame on the left: the pane this host selected, or the empty state while it has none. */
function PrimaryFrame({ compact, hasSplit, onOpenNew }: { compact: boolean; hasSplit: boolean; onOpenNew?: () => void }): ReactNode {
  const session = useHost();
  const { selected, terminals, status, syncStatus, hello, metaByKey, layouts } = useSession();
  const primary = session.terminal(selected) ?? terminals[0] ?? null;
  const canAct = session.canAct;
  const [dropError, setDropError] = useState<string | null>(null);
  if (!primary) {
    const syncing = syncStatus === "syncing";
    const ready = syncStatus === "ready";
    const stale = status === "online" && syncStatus === "stale";
    return (
      <section className="flex min-h-0 flex-1 flex-col" aria-label="Terminal">
        <EmptyState
          tall
          icon={<TerminalIcon className="size-5" aria-hidden="true" />}
          title={syncing ? "Synchronizing terminals" : ready ? "No active terminals" : stale ? "Inventory unavailable" : "Not connected"}
          text={ready ? "Neither herdr-core nor the Herdr TUI session reported any terminals yet."
            : syncing ? "Waiting for the adapter and its terminal inventory."
            : stale ? "Refresh the backend inventory to try again."
            : "Connect to the local Herdview bridge or a Herdgate Cloud gateway to inspect terminals."}
          action={canAct && onOpenNew ? (
            <Button variant="primary" size="sm" onClick={onOpenNew}>Create terminal</Button>
          ) : undefined}
        />
      </section>
    );
  }
  return (
    <>
      {dropError && (
        <div role="alert" className="border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-danger)">
          {dropError}
          <Button size="sm" variant="ghost" className="ml-2" onClick={() => setDropError(null)}>Dismiss</Button>
        </div>
      )}
      <SingleTerminalFrame terminal={primary} slot="primary" canAct={canAct} hello={hello} compact={compact} allTerminals={terminals}
        metaByKey={metaByKey} layouts={layouts} hasSplit={hasSplit} onDrop={setDropError} />
    </>
  );
}

/** The frame on the right: one pane of another (or the same) host, beside the primary one. */
function SplitFrame({ terminal, compact }: { terminal: Terminal; compact: boolean }): ReactNode {
  const session = useHost();
  const { syncStatus, hello, metaByKey, layouts, terminals } = useSession();
  const [dropError, setDropError] = useState<string | null>(null);
  return (
    <>
      {syncStatus !== "ready" && (
        <div role="status" className="border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-muted)">
          {syncStatus === "syncing" ? "Synchronizing terminal inventory…" : "Terminal inventory is stale. Input is paused."}
        </div>
      )}
      {dropError && (
        <div role="alert" className="border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-danger)">
          {dropError}
          <Button size="sm" variant="ghost" className="ml-2" onClick={() => setDropError(null)}>Dismiss</Button>
        </div>
      )}
      <SingleTerminalFrame terminal={terminal} slot="split" canAct={session.canAct} hello={hello} compact={compact} allTerminals={terminals}
        metaByKey={metaByKey} layouts={layouts} hasSplit onDrop={setDropError} />
    </>
  );
}

/**
 * C22: after a reload a window reopens the pane it last showed — but only when the inventory is
 * `current` and the pane still exists (`restoredPane`). A window named with `?w=` has its own key,
 * so two windows never fight over one remembered pane. Each host remembers its own.
 */
function RestorePane(): ReactNode {
  const session = useHost();
  const state = useSession();
  const tried = useRef<string | null>(null);
  useEffect(() => {
    const name = windowNameOf();
    const saved = session.prefs.rememberedPane(name);
    const valid = state.terminals.map((item) => item.key);
    const target = restoredPane(saved, valid, state.inventory[state.terminals.find((item) => item.key === saved)?.backend ?? "tui"]);
    if (!target || tried.current === target) return;
    tried.current = target;
    if (state.selected !== target) session.select(target);
  }, [state.selected, state.terminals, state.inventory]);
  // The window's own key follows the pane the user actually looks at.
  const selected = state.selected;
  useEffect(() => { if (selected) session.prefs.rememberPane(windowNameOf(), selected); }, [selected]);
  return null;
}
