"use client";

/*
 * The Workbench (ticket 01 sketch A + ticket 07):
 *   - Top bar (`WorkbenchHeader`): host › space › pane breadcrumb + status pill, Terminal | Chat
 *     switch (K11), right agent panel toggle, Git/Files tools, and pane ⋯ menu.
 *   - Pane tabs (`WorkbenchTabs`, 34px `--aui-side` bar; hidden on phone when single tab).
 *   - Live pane stage (`PaneArea` over Q6-frozen `TerminalView` / `attach.ts` / `session.ts`) with
 *     `WorkbenchChatView` mounted over it in Chat mode so the terminal NEVER remounts on toggle.
 *   - Bottom dock (`WorkbenchComposer`): Q6-frozen `FrameKeyRow`, quick 1–3 keys, Shell / Text /
 *     Key mode switch, inline input, and Mod+J session tools dialog.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useBoardRows } from "@/components/agents/useBoardRows";
import { RowActions, type RowAction } from "@/components/explorer/RowActions";
import { ConfirmGate, toast, type TabItem } from "@/components/kit";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { useBackLayer } from "@/lib/client/back-layers";
import { isAgentPane } from "./AgentSidePanel.tsx";
import { isFirstRun } from "@/lib/client/first-run";
import { hostLabelOf, type HostSession, useHost, useHosts, useSession } from "@/lib/client/hosts";
import type { SessionState } from "@/lib/client/session";
import { SETTINGS_KEYS } from "@/lib/client/settings-data";
import { setTelex, useTelex } from "@/lib/client/telex";
import {
  centerTabLabel,
  isCenterTabId,
  useWorkbenchDock,
  workbenchDock,
  type CenterTab,
} from "@/lib/client/workbench-dock";
import { useT, type MessageKey } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { useMachineSources } from "@/ui/explorer/useMachineSources";
import { fileBuffers, useFileBuffersVersion } from "@/ui/files/filesMemory";
import { usePrefState } from "@/ui/settings/shared";
import type { LayoutDivider } from "@/ui/workbench/s5";
import { FirstRunScreen } from "./FirstRunScreen.tsx";
import { PaneArea } from "./PaneArea.tsx";
import { ReadingTools } from "./ReadingTools.tsx";
import { RenameDialog, type RenameRequest } from "./RenameDialog.tsx";
import { WorkbenchChatView, type SentMessage } from "./WorkbenchChatView.tsx";
import { WorkbenchComposer } from "./WorkbenchComposer.tsx";
import { WorkbenchHeader, type PaneViewMode } from "./WorkbenchHeader.tsx";
import { WorkbenchTabs } from "./WorkbenchTabs.tsx";
import { SecondaryBeside, TwoHostPicker } from "./TwoHostSplit.tsx";
import { paneMenuItems } from "./pane-menu.ts";
import { useChatState } from "./use-chat-state.ts";
import type { TerminalHandle } from "./use-terminal-mount";
import { useDeepLinkFollow, useOpenFirstPane, usePanePrefixKeys } from "./use-workbench-effects.ts";
import { clearRevealEntry, useRevealRequest } from "@/ui/chat/reveal-request.ts";
import { useWorkbenchView } from "./use-workbench-view.ts";
import { membersByPane, teamOf } from "@/lib/client/teams-model";
import { useTeamBoard } from "@/ui/teams/useTeams";
import { TeamBoardStrip } from "./TeamBoardStrip.tsx";
import { TeamThreadView } from "./TeamThreadView.tsx";
import { usePaneViewer } from "@/ui/attention/useAttention";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function guard(action: () => Promise<unknown>): Promise<void> {
  try { await action(); } catch (error) { toast({ tone: "danger", message: errorText(error) }); }
}

function withHandle(current: Record<string, TerminalHandle>, key: string, handle: TerminalHandle | null): Record<string, TerminalHandle> {
  if (handle !== null) return { ...current, [key]: handle };
  if (!(key in current)) return current;
  const { [key]: _gone, ...rest } = current;
  return rest;
}

function ClosePaneGate({ terminal, title, onDismiss }: { terminal: Terminal | null; title: string; onDismiss(): void }) {
  const { t } = useT();
  const session = useHost();
  return (
    <ConfirmGate
      open={terminal !== null}
      onOpenChange={(next) => { if (!next) onDismiss(); }}
      title={t("pane.close")}
      description={terminal ? t("pane.closeConfirm", { pane: title }) : undefined}
      confirmLabel={t("pane.close")}
      danger
      onConfirm={() => (terminal ? session.closeTerminal(terminal) : undefined)}
    />
  );
}

type WorkbenchView = ReturnType<typeof useWorkbenchView>;

function usePaneRegistry() {
  const [live, setLive] = useState<Record<string, boolean>>({});
  const [handles, setHandles] = useState<Record<string, TerminalHandle>>({});
  const onLive = (key: string, value: boolean): void => setLive((current) => (current[key] === value ? current : { ...current, [key]: value }));
  const onHandle = (key: string, handle: TerminalHandle | null): void => setHandles((current) => withHandle(current, key, handle));
  return { live, handles, onLive, onHandle };
}

interface PaneMenuDeps {
  session: HostSession;
  openTool(tool: "git" | "files"): void;
  selected: Terminal | null;
  zoomed: boolean;
  nextSwapId: string | null;
  openFind(): void;
  openTwoHosts(): void;
  telexOn: boolean;
  canAct: boolean;
  openReading(): void;
  requestRename(terminal: Terminal): void;
  requestClose(terminal: Terminal): void;
}

function usePaneMenuItems({ session, openTool, selected, zoomed, nextSwapId, openFind, findLabel, openTwoHosts, telexOn, canAct, openReading, requestRename, requestClose }: PaneMenuDeps & { findLabel?: MessageKey }) {
  const { t } = useT();
  if (!selected) return null;
  return paneMenuItems({
    t, terminal: selected, canAct, zoomed, canSwap: nextSwapId !== null, telexOn,
    split: (direction) => void guard(() => session.splitTuiPane(selected, direction)),
    zoom: () => void guard(() => session.zoomTuiPane(selected.id)),
    swapNext: () => { if (nextSwapId) void guard(() => session.swapTuiPanes(selected.id, nextSwapId)); },
    openFind,
    findLabel,
    openTwoHosts,
    openTool,
    openReading,
    toggleTelex: () => setTelex(!telexOn),
    copyId: () => void guard(() => navigator.clipboard.writeText(selected.id)),
    requestRename: () => requestRename(selected),
    requestClose: () => requestClose(selected),
  });
}

function useWorkbenchChrome(session: HostSession, state: SessionState) {
  const [closing, setClosing] = useState<Terminal | null>(null);
  const [renaming, setRenaming] = useState<RenameRequest | null>(null);
  const [readingOpen, setReadingOpen] = useState(false);
  const telexOn = useTelex();
  const armed = usePanePrefixKeys(session, state, useCallback(() => setReadingOpen(true), []));
  useDeepLinkFollow();
  useOpenFirstPane(session, state);
  return { closing, setClosing, renaming, setRenaming, readingOpen, setReadingOpen, telexOn, armed };
}

/** Mounted only when a pane is selected, keeping `useChatState` cleanly bound to that pane. */
function SelectedPaneChatAndComposer({
  terminal,
  meta,
  paneTitle,
  sinceMs,
  live,
  canAct,
  viewMode,
  sentMessages,
  onRecordSent,
  onSwitchToTerminal,
  onSendKeys,
  onFocusTerminal,
  findSignal,
}: {
  terminal: Terminal;
  meta: TerminalMeta | undefined;
  paneTitle: string;
  sinceMs: number | undefined;
  live: boolean;
  canAct: boolean;
  viewMode: PaneViewMode;
  /** learn-05: each increment opens the chat's find bar (the pane menu's "Find in chat"). */
  findSignal: number;
  sentMessages: readonly SentMessage[];
  onRecordSent: (text: string) => void;
  onSwitchToTerminal: () => void;
  onSendKeys: (keys: string[]) => void;
  onFocusTerminal: () => void;
}) {
  // learn-01: the view's composer is this one state (draft per pane, mode, secret); a sent line is recorded for panes without a transcript.
  const chat = useChatState(terminal, { onSent: onRecordSent });
  return (
    <>
      {viewMode === "chat" && (
        <WorkbenchChatView
          terminal={terminal}
          meta={meta}
          paneTitle={paneTitle}
          sinceMs={sinceMs}
          chat={chat}
          sentMessages={sentMessages}
          onRecordSent={onRecordSent}
          onSwitchToTerminal={onSwitchToTerminal}
          findSignal={findSignal}
        />
      )}
      {viewMode === "terminal" && (
        <WorkbenchComposer
          terminal={terminal}
          meta={meta}
          paneTitle={paneTitle}
          live={live}
          canAct={canAct}
          chat={chat}
          onSendKeys={onSendKeys}
          onFocusTerminal={onFocusTerminal}
        />
      )}
    </>
  );
}

export function WorkbenchScreen() {
  const fleet = useHosts();
  const sources = useMachineSources();
  if (isFirstRun({
    started: fleet.started,
    nodeCount: sources.nodes.length,
    savedCount: sources.saved.length,
    cachedCount: sources.cached.length,
  })) {
    return <FirstRunScreen />;
  }
  return <WorkbenchLive />;
}

function WorkbenchLive() {
  const { t } = useT();
  const chrome = useShellChrome();
  const session = useHost();
  const state = useSession();
  const board = useBoardRows();
  const { live, handles, onLive, onHandle } = usePaneRegistry();
  const { closing, setClosing, renaming, setRenaming, readingOpen, setReadingOpen, telexOn, armed } = useWorkbenchChrome(session, state);
  const { selected, workspaceId, tabs, activeTabId, layout, spaceLabel } = useWorkbenchView(state);
  const [viewMode, setViewMode] = useState<PaneViewMode>("terminal");
  const revealRequest = useRevealRequest(); // learn-3 ticket 03: a deep link / clicked push opens the chat for it
  const revealSeq = revealRequest?.seq ?? 0;
  useEffect(() => { if (revealSeq) setViewMode("chat"); }, [revealSeq]);
  const selectedKey = selected?.key ?? null;
  useEffect(() => { if (revealRequest?.pane && selectedKey && revealRequest.pane !== selectedKey) clearRevealEntry(revealRequest.seq); }, [selectedKey, revealSeq]);
  // learn-07: the selected pane is being seen (after a stay, at once in Chat view) — what clears a finished mark.
  usePaneViewer(session.id, selected?.key ?? null, viewMode === "chat");
  const [chatFindSignal, setChatFindSignal] = useState(0);
  const [twoHostsOpen, setTwoHostsOpen] = useState(false);
  useBackLayer(readingOpen, () => setReadingOpen(false), "reading"); // learn-4 ticket 03: the one layer stack
  useBackLayer(twoHostsOpen, () => setTwoHostsOpen(false), "two-hosts");
  const [tabMenuId, setTabMenuId] = useState<string | null>(null);
  const [chatDefaultForAgents] = usePrefState<boolean>(SETTINGS_KEYS.chatDefaultForAgents, false);
  const lastPaneKey = useRef<string | null>(null);
  const [sentByPane, setSentByPane] = useState<Record<string, SentMessage[]>>({});

  // When selecting a different pane, return to its terminal (keeping open file/diff tabs on the strip),
  // and honor "Open chat view by default for agent panes".
  useEffect(() => {
    const key = selected?.key ?? null;
    if (key === lastPaneKey.current) return;
    const switchedPane = lastPaneKey.current !== null;
    lastPaneKey.current = key;
    if (!selected) return;
    if (switchedPane && selected.workspaceId) {
      workbenchDock.showTerminal(String(session.id), selected.workspaceId);
    }
    const meta = state.metaByKey[selected.key];
    // a pending reveal request (ticket 03) opens the chat too: it must not be overridden by the default
    setViewMode(revealSeq > 0 || (chatDefaultForAgents && isAgentPane(selected, meta, [])) ? "chat" : "terminal");
  }, [selected, state.metaByKey, chatDefaultForAgents, session.id, revealSeq]);

  const paneTitle = (terminal: Terminal): string => state.metaByKey[terminal.key]?.name ?? terminal.label;
  const hostKey = String(session.id);
  const dock = useWorkbenchDock();
  useFileBuffersVersion();
  void dock;
  const wsDock = workbenchDock.workspaceOf(hostKey, workspaceId);
  const activeCenterTab: CenterTab | null = wsDock.activeId
    ? wsDock.tabs.find((tab) => tab.id === wsDock.activeId) ?? null
    : null;
  const [discardingTab, setDiscardingTab] = useState<Extract<CenterTab, { kind: "file" }> | null>(null);
  const canAct = session.canAct;
  // Ticket 07: a herdgate team member's pane carries the team strip and offers Thread.
  const teamBoard = useTeamBoard(session);
  const teamMember = selected ? membersByPane(teamBoard).get(selected.key) ?? null : null;
  const memberTeam = teamMember ? teamOf(teamBoard, teamMember.team) : null;
  const hostName = hostLabelOf(session, t("explorer4.localHost"));

  const selectedSince = useMemo(() => {
    if (!selected) return undefined;
    return board.entries.find((entry) => entry.hostId === session.id && entry.terminal.key === selected.key)?.row.since;
  }, [board.entries, session.id, selected]);

  const nextSwapId = useMemo(() => {
    if (!selected || !layout || layout.panes.length < 2) return null;
    const at = layout.panes.findIndex((pane) => pane.paneId === selected.id);
    if (at < 0) return null;
    return layout.panes[(at + 1) % layout.panes.length]?.paneId ?? null;
  }, [selected, layout]);

  const tabItems: TabItem[] = [
    ...tabs.map((tab) => ({ id: tab.id, label: tab.label, lane: tab.lane, count: tab.waiting, closable: true })),
    ...wsDock.tabs.map((tab) => ({
      id: tab.id,
      label: centerTabLabel(tab, tab.kind === "file" && workspaceId !== null && fileBuffers.isDirty(hostKey, workspaceId, tab.root, tab.file)),
      closable: true,
    })),
  ];

  const selectTab = (id: string): void => {
    if (isCenterTabId(id)) {
      if (workspaceId) workbenchDock.selectCenterTab(hostKey, workspaceId, id);
      return;
    }
    if (workspaceId) workbenchDock.showTerminal(hostKey, workspaceId);
    const first = state.terminals.find((terminal) => terminal.tabId === id);
    if (first) session.select(first.key);
  };

  const closeTab = (id: string): void => {
    if (!isCenterTabId(id)) {
      void guard(() => session.closeTuiTab(id));
      return;
    }
    if (!workspaceId) return;
    const found = wsDock.tabs.find((tab) => tab.id === id);
    if (found?.kind === "file" && fileBuffers.isDirty(hostKey, workspaceId, found.root, found.file)) {
      setDiscardingTab(found);
      return;
    }
    if (found?.kind === "file") fileBuffers.delete(hostKey, workspaceId, found.root, found.file);
    workbenchDock.closeCenterTab(hostKey, workspaceId, id);
  };

  const menuItems = usePaneMenuItems({
    session,
    openTool: (tool) => chrome.openRightTab(tool),
    selected, zoomed: Boolean(layout?.zoomed), nextSwapId, telexOn, canAct,
    // learn-05: in Chat view the item finds in the chat (the only way on a phone); otherwise the pane's own find
    findLabel: viewMode === "chat" ? "chat.find" : "pane.find",
    openFind: () => {
      if (!selected) return;
      if (viewMode === "chat") { setChatFindSignal((n) => n + 1); return; }
      if (workspaceId) workbenchDock.showTerminal(hostKey, workspaceId);
      setViewMode("terminal");
      handles[selected.key]?.openFind?.();
    },
    openTwoHosts: () => setTwoHostsOpen(true),
    openReading: () => setReadingOpen(true), requestClose: setClosing,
    requestRename: (terminal) => setRenaming({ kind: "pane", current: paneTitle(terminal), submit: (label) => session.renameLevel({ kind: "pane", terminal }, label) }),
  });

  const recordSent = useCallback((paneKey: string, text: string) => {
    setSentByPane((prev) => ({
      ...prev,
      [paneKey]: [...(prev[paneKey] ?? []), { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text, at: Date.now() }],
    }));
  }, []);

  const menuTab = useMemo(
    () => (tabMenuId ? state.tabs.find((tab) => tab.id === tabMenuId) ?? null : null),
    [tabMenuId, state.tabs],
  );
  const tabMenuActions = useMemo<RowAction[]>(() => {
    if (!menuTab || !canAct) return [];
    const currentLabel = menuTab.label ?? "";
    const spaceTabs = tabs;
    const at = spaceTabs.findIndex((tab) => tab.id === menuTab.id);
    const out: RowAction[] = [{
      id: "rename",
      label: t("tab.rename"),
      testid: TESTID.rename.explorerAction,
      run: () => {
        setTabMenuId(null);
        setRenaming({
          kind: "tab",
          current: currentLabel,
          submit: (label) => session.renameLevel({ kind: "tab", id: menuTab.id }, label),
        });
      },
    }];
    if (at > 0) {
      out.push({
        id: "up",
        label: t("tab.moveLeft"),
        testid: TESTID.explorer.actionUp,
        run: () => { setTabMenuId(null); void guard(() => session.moveTuiTab(menuTab.id, at - 1)); },
      });
    }
    if (at >= 0 && at < spaceTabs.length - 1) {
      out.push({
        id: "down",
        label: t("tab.moveRight"),
        testid: TESTID.explorer.actionDown,
        run: () => { setTabMenuId(null); void guard(() => session.moveTuiTab(menuTab.id, at + 1)); },
      });
    }
    return out;
  }, [menuTab, canAct, t, session, setRenaming, tabs]);

  const showTabBar = !chrome.phone || wsDock.tabs.length > 0;

  return (
    <div
      data-testid={TESTID.workbench.screen}
      data-view="workbench"
      data-prefix-armed={armed || undefined}
      className="flex h-full min-h-0 flex-1 flex-col bg-(--aui-page) text-(--aui-text)"
    >
      <WorkbenchHeader
        hostName={hostName}
        spaceLabel={spaceLabel || null}
        terminal={selected}
        meta={selected ? state.metaByKey[selected.key] : undefined}
        paneTitle={teamMember ? teamMember.name : selected ? paneTitle(selected) : ""}
        sinceMs={selectedSince}
        viewMode={viewMode === "thread" && !teamMember ? "terminal" : viewMode}
        threadAvailable={teamMember !== null}
        onViewMode={(next) => {
          if (workspaceId && activeCenterTab) workbenchDock.showTerminal(hostKey, workspaceId);
          setViewMode(next);
        }}
        canTools={Boolean(selected && workspaceId)}
        onOpenGit={() => chrome.toggleRightTab("git")}
        onOpenFiles={() => chrome.toggleRightTab("files")}
        menuItems={menuItems}
      />

      {showTabBar && (
        <WorkbenchTabs
          tabItems={tabItems}
          activeId={activeCenterTab?.id ?? activeTabId}
          spaceLabel={spaceLabel}
          canCreate={canAct && workspaceId !== null}
          onSelect={(id) => { setViewMode("terminal"); selectTab(id); }}
          onClose={closeTab}
          onCreate={() => {
            if (workspaceId) {
              workbenchDock.showTerminal(hostKey, workspaceId);
              void guard(() => session.createTuiTab(workspaceId, "shell"));
            }
          }}
          onTabMenu={(id) => { if (!isCenterTabId(id) && canAct && state.tabs.some((tab) => tab.id === id)) setTabMenuId(id); }}
        />
      )}

      {teamMember && memberTeam && activeCenterTab === null && <TeamBoardStrip team={memberTeam} member={teamMember} phone={chrome.phone} />}

      <SecondaryBeside phone={chrome.phone}>
        <PaneArea
          session={session}
          state={state}
          // A phone keeps one pane per screen, as v1 and Herdr's own mobile UI do: a split tab drawn whole
          // at 390 px cut every pane to a sliver. The drawer and the tabs reach the other panes.
          layout={chrome.phone ? null : layout}
          selected={selected}
          workspaceId={workspaceId}
          centerTab={activeCenterTab}
          onOpenFilesSidebar={() => chrome.openRightTab("files")}
          onLive={onLive}
          onHandle={onHandle}
          onCommitRatio={(divider: LayoutDivider, ratio) => { if (activeTabId) void guard(() => session.setSplitRatio(activeTabId, divider.path, ratio)); }}
        />
        {selected && activeCenterTab === null && (
          <SelectedPaneChatAndComposer
            terminal={selected}
            meta={state.metaByKey[selected.key]}
            paneTitle={paneTitle(selected)}
            sinceMs={selectedSince}
            live={live[selected.key] === true}
            canAct={canAct}
            viewMode={viewMode}
            findSignal={chatFindSignal}
            sentMessages={sentByPane[selected.key] ?? []}
            onRecordSent={(text) => recordSent(selected.key, text)}
            onSwitchToTerminal={() => setViewMode("terminal")}
            onSendKeys={(keys) => { void guard(() => session.sendKeys(selected, keys)); }}
            onFocusTerminal={() => handles[selected.key]?.focus()}
          />
        )}
        {selected && activeCenterTab === null && viewMode === "thread" && teamMember && (
          <TeamThreadView key={teamMember.member} host={session} member={teamMember} canAct={canAct} />
        )}
      </SecondaryBeside>

      <ReadingTools open={readingOpen} onOpenChange={setReadingOpen} />
      <TwoHostPicker activeId={session.id} open={twoHostsOpen} onOpenChange={setTwoHostsOpen} />
      <ClosePaneGate terminal={closing} title={closing ? paneTitle(closing) : ""} onDismiss={() => setClosing(null)} />
      <ConfirmGate
        open={discardingTab !== null}
        onOpenChange={(open) => { if (!open) setDiscardingTab(null); }}
        title={t("files.discardTitle")}
        description={discardingTab ? t("files.discardBody", { file: discardingTab.file }) : undefined}
        confirmLabel={t("files.discard")}
        danger
        onConfirm={() => {
          if (discardingTab && workspaceId) {
            fileBuffers.delete(hostKey, workspaceId, discardingTab.root, discardingTab.file);
            workbenchDock.closeCenterTab(hostKey, workspaceId, discardingTab.id);
          }
          setDiscardingTab(null);
        }}
      />
      <RowActions
        title={menuTab ? (menuTab.label ?? menuTab.id) : null}
        actions={tabMenuActions}
        targets={[]}
        targetLabel={() => ""}
        onMove={() => {}}
        onClose={() => setTabMenuId(null)}
      />
      <RenameDialog request={renaming} onClose={() => setRenaming(null)} />
    </div>
  );
}
