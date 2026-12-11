"use client";

/*
 * The Workbench (ticket 07, jobs 1 and 5-6): Herdr's tabs, the pane area (one terminal, or a split drawn from
 * Herdr's own layout rectangles), the frozen phone key row and the chat row. Mounted by `/` and `/w`, both static.
 *
 * Layout: base `dropdown-menu` for the pane menu; kit `TabStrip` (Herdr tabs, a status dot and the waiting count),
 * kit `ConfirmGate` (close pane), `RenameDialog` (base `dialog` + `text-field`: rename the pane from the pane menu). The old terminal frame is rebuilt, not restyled: `TerminalView` over the frozen
 * `lib/client/attach.ts`, `FrameKeyRow` with the frame's metrics (see their headers). Not used: base `combobox`,
 * `icon-button` (D-rules, 04-base-ui).
 *
 * Split: Herdr reports each pane's rectangle in cells and the splits' addresses (`layout.splits`). Panes are boxes
 * in percent of the tab's cell grid, keyed by pane key so a layout change never remounts a terminal. A divider is a
 * `separator` strip on each split's boundary (`SplitDivider`): dragged by pointer or moved by arrow keys, clamped by
 * `splitBounds` (a pane keeps at least `FOLD_MIN_COLS` columns / 3 rows) and sent as `layout.set_split_ratio` on release.
 * The tab's tool slot (`data-testid=workbench-tool-slot`) is where ticket 09's Git and Files tabs plug in: it renders
 * a tool's body over the pane through `host-pane-tabs.ts` state, the terminal staying mounted underneath.
 * A legacy `#pane=<key|id>` / `#host=<fp>&pane=<key>` link is followed with `back-layers.ts` `followDeepLink`.
 * No pane open: a plain list of this host's panes (Explorer, ticket 11, replaces it).
 * This file only wires the pieces: `WorkbenchTabs`, `PaneArea`, `use-workbench-effects`, `use-pane-tool-tabs`, `pane-menu`.
 */
import { useCallback, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast, type TabItem } from "@/components/kit";
import { type HostSession, useHost, useSession } from "@/lib/client/hosts";
import type { SessionState } from "@/lib/client/session";
import { DEFAULT_KEY_BAR, KEY_BAR_PREF, readKeyBar } from "@/lib/client/keys";
import { getPref } from "@/lib/client/prefs";
import { setTelex, useTelex } from "@/lib/client/telex";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import type { LayoutDivider } from "@/ui/workbench/s5";
import { ChatSheet } from "./ChatSheet.tsx";
import { FrameKeyRow } from "./FrameKeyRow.tsx";
import { PaneArea } from "./PaneArea.tsx";
import { ReadingTools } from "./ReadingTools.tsx";
import { RenameDialog, type RenameRequest } from "./RenameDialog.tsx";
import { WorkbenchTabs } from "./WorkbenchTabs.tsx";
import { paneMenuItems } from "./pane-menu.ts";
import type { TerminalHandle } from "./use-terminal-mount";
import { usePaneToolTabs } from "./use-pane-tool-tabs.ts";
import { useDeepLinkFollow, useOpenFirstPane, usePanePrefixKeys } from "./use-workbench-effects.ts";
import { useWorkbenchView } from "./use-workbench-view.ts";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Reports an action's failure as a toast instead of letting it reject into the void. */
async function guard(action: () => Promise<unknown>): Promise<void> {
  try { await action(); } catch (error) { toast({ tone: "danger", message: errorText(error) }); }
}

/** The next handle map: a pane that unmounts removes its handle, one that mounts adds it (never mutating the old map). */
function withHandle(current: Record<string, TerminalHandle>, key: string, handle: TerminalHandle | null): Record<string, TerminalHandle> {
  if (handle !== null) return { ...current, [key]: handle };
  if (!(key in current)) return current;
  const { [key]: _gone, ...rest } = current;
  return rest;
}

/** The phone key row and the chat row under the pane. A key goes to the pane, then the focus returns to its terminal. */
function WorkbenchFooter({ terminal, meta, live, canAct, focusTerminal }: {
  terminal: Terminal; meta: TerminalMeta | undefined; live: boolean; canAct: boolean; focusTerminal(): void;
}) {
  const { t } = useT();
  const session = useHost();
  return (
    <>
      <FrameKeyRow
        keys={readKeyBar(getPref<string[]>(KEY_BAR_PREF, [...DEFAULT_KEY_BAR]))}
        label={t("keybar.keys")}
        disabled={!canAct || !live}
        onKeys={(keys) => { void guard(() => session.sendKeys(terminal, keys)); focusTerminal(); }}
      />
      <ChatSheet terminal={terminal} meta={meta} live={live} />
    </>
  );
}

/** Closing a pane asks first; the gate is open exactly while a pane is waiting to be closed. */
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

type PaneTools = ReturnType<typeof usePaneToolTabs>;
type WorkbenchView = ReturnType<typeof useWorkbenchView>;

/** Which panes report a live attach, and the terminal handles (to return the focus after a key). */
function usePaneRegistry() {
  const [live, setLive] = useState<Record<string, boolean>>({});
  const [handles, setHandles] = useState<Record<string, TerminalHandle>>({});
  const onLive = (key: string, value: boolean): void => setLive((current) => (current[key] === value ? current : { ...current, [key]: value }));
  const onHandle = (key: string, handle: TerminalHandle | null): void => setHandles((current) => withHandle(current, key, handle));
  return { live, handles, onLive, onHandle };
}

/** Herdr's tabs plus the open tool tabs; choosing a tool tab shows it, choosing a Herdr tab selects its first pane. */
function useTabNavigation(session: HostSession, state: SessionState, tools: PaneTools, tabs: WorkbenchView["tabs"]) {
  const tabItems: TabItem[] = [
    ...tabs.map((tab) => ({ id: tab.id, label: tab.label, lane: tab.lane, count: tab.waiting, closable: true })),
    ...tools.toolItems,
  ];
  const selectTab = (id: string): void => {
    if (tools.isToolId(id)) { tools.showTool(id); return; }
    tools.hideTools();
    const first = state.terminals.find((terminal) => terminal.tabId === id);
    if (first) session.select(first.key);
  };
  return { tabItems, selectTab };
}

interface PaneMenuDeps {
  session: HostSession;
  tools: PaneTools;
  selected: Terminal | null;
  zoomed: boolean;
  telexOn: boolean;
  canAct: boolean;
  openReading(): void;
  requestRename(terminal: Terminal): void;
  requestClose(terminal: Terminal): void;
}

function usePaneMenuItems({ session, tools, selected, zoomed, telexOn, canAct, openReading, requestRename, requestClose }: PaneMenuDeps) {
  const { t } = useT();
  if (!selected) return null;
  return paneMenuItems({
    t, terminal: selected, canAct, zoomed, telexOn,
    split: (direction) => void guard(() => session.splitTuiPane(selected, direction)),
    zoom: () => void guard(() => session.zoomTuiPane(selected.id)),
    openTool: (tool) => tools.openTool(selected, tool),
    openReading,
    toggleTelex: () => setTelex(!telexOn),
    copyId: () => void guard(() => navigator.clipboard.writeText(selected.id)),
    requestRename: () => requestRename(selected),
    requestClose: () => requestClose(selected),
  });
}

/** The screen-level overlays (close gate, rename, reading tools), the Telex flag, and the keyboard / deep-link effects. */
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

export function WorkbenchScreen() {
  const session = useHost();
  const state = useSession();
  const { live, handles, onLive, onHandle } = usePaneRegistry();
  const { closing, setClosing, renaming, setRenaming, readingOpen, setReadingOpen, telexOn, armed } = useWorkbenchChrome(session, state);
  const { selected, workspaceId, tabs, activeTabId, layout, spaceLabel } = useWorkbenchView(state);
  const paneTitle = (terminal: Terminal): string => state.metaByKey[terminal.key]?.name ?? terminal.label;
  const tools = usePaneToolTabs({ hostKey: String(session.id), workspaceId, selected, paneTitle });
  const canAct = session.canAct;

  const { tabItems, selectTab } = useTabNavigation(session, state, tools, tabs);
  const menuItems = usePaneMenuItems({
    session, tools, selected, zoomed: Boolean(layout?.zoomed), telexOn, canAct,
    openReading: () => setReadingOpen(true), requestClose: setClosing,
    requestRename: (terminal) => setRenaming({ kind: "pane", current: paneTitle(terminal), submit: (label) => session.renameLevel({ kind: "pane", terminal }, label) }),
  });

  return (
    <main data-testid={TESTID.workbench.screen} data-view="workbench" data-prefix-armed={armed || undefined} className="flex h-dvh min-h-0 flex-col bg-(--aui-page) text-(--aui-text)">
      <WorkbenchTabs
        tabItems={tabItems}
        activeId={tools.activeToolId ?? activeTabId}
        spaceLabel={spaceLabel}
        canCreate={canAct && workspaceId !== null}
        menuItems={menuItems}
        onSelect={selectTab}
        onClose={(id) => { if (tools.isToolId(id)) tools.closeTool(id); else void guard(() => session.closeTuiTab(id)); }}
        onCreate={() => { if (workspaceId) void guard(() => session.createTuiTab(workspaceId, "shell")); }}
      />
      <PaneArea
        session={session}
        state={state}
        layout={layout}
        selected={selected}
        workspaceId={workspaceId}
        toolOpen={tools.toolOpen}
        onLive={onLive}
        onHandle={onHandle}
        onCommitRatio={(divider: LayoutDivider, ratio) => { if (activeTabId) void guard(() => session.setSplitRatio(activeTabId, divider.path, ratio)); }}
      />
      {selected && (
        <WorkbenchFooter
          terminal={selected} meta={state.metaByKey[selected.key]} live={live[selected.key] === true}
          canAct={canAct} focusTerminal={() => handles[selected.key]?.focus()}
        />
      )}
      <ReadingTools open={readingOpen} onOpenChange={setReadingOpen} />
      <ClosePaneGate terminal={closing} title={closing ? paneTitle(closing) : ""} onDismiss={() => setClosing(null)} />
      <RenameDialog request={renaming} onClose={() => setRenaming(null)} />
    </main>
  );
}
