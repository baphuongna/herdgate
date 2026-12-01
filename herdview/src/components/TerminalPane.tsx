import "@confluence/components/badge/index.css";
import "@confluence/components/breadcrumb/index.css";
import "@confluence/components/button/index.css";
import "@confluence/components/dialog/index.css";
import "@confluence/components/dropdown-menu/index.css";
import "@confluence/components/empty-state/index.css";
import "@confluence/components/hover-card/index.css";
import "@confluence/components/icon-button/index.css";
import "@confluence/components/kbd/index.css";
import "@confluence/components/resizable/index.css";
import "@confluence/components/segmented-control/index.css";
import "@confluence/components/text-area/index.css";
import "@confluence/components/thinking-loader/index.css";
import "@confluence/components/tooltip/index.css";
import "@confluence/components/text-field/index.css";
import type { Drafts } from "./terminal/shared";

import { XtermView } from "./terminal/XtermView";
import { TuiTerminalView } from "./terminal/TuiTerminalView";
import { DecisionInputContext, ViewportDecisionCard, type DecisionInput } from "./chat/DecisionCard";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight, Columns2, Terminal as TerminalIcon, X } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import { Dialog } from "@confluence/components/dialog/index";
import { DropdownMenu, type DropdownMenuItem } from "@confluence/components/dropdown-menu/index";
import { EmptyState } from "@confluence/components/empty-state/index";
import { IconButton } from "@confluence/components/icon-button/index";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@confluence/components/resizable/index";
import { Tooltip } from "@confluence/components/tooltip/index";
import { displayTitle, type TabLayoutView, type Terminal, type TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";

import { restoredPane } from "@/components/workbench/s5";
import { rememberPane, rememberedPane, windowNameOf } from "@/components/workbench/s5Prefs";
import { TabLayout } from "@/components/workbench-ops/TabLayout";
import { TabStrip } from "@/components/workbench-ops/TabStrip";
import "@/styles/s5.css";
import { TextField } from "@confluence/components/text-field/index";
import type { Hello } from "@/lib/protocol";
import { errorText } from "./terminal/shared";

/** Proportional clickable mini-map when a Herdr TUI tab contains multiple split panes. */
function TabLayoutMinimap({ layout, activePaneId }: { layout: TabLayoutView; activePaneId: string }) {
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
function frameKeyOf(terminal: Terminal, layouts: readonly TabLayoutView[], hasSplit: boolean, compact: boolean): string {
  const tab = drawnTabOf(terminal, layouts, hasSplit, compact);
  return tab ? `tab:${tab.tabId}` : terminal.key;
}

function SingleTerminalFrame({
  terminal,
  slot,
  canAct,
  allTerminals,
  metaByKey,
  layouts,
  hasSplit,
  drafts,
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
  drafts: Drafts;
  onDrop(message: string): void;
}) {
  const meta = metaByKey[terminal.key];
  const title = displayTitle(terminal, meta);
  const closeLabel = terminal.backend === "hc" ? "Kill terminal" : "Close pane";
  const [confirmClose, setConfirmClose] = useState(false);
  const [rename, setRename] = useState<string | null>(null);
  // S1b: the old 37 px pane header (a second breadcrumb, a details chip, the backend badge and the
  // "Terminal actions" menu) is gone; the band above the pane is `PaneToolbar`. What the header
  // alone offered for a compared pane stays, as a strip that only exists while a split is open.
  const [frameMenu, setFrameMenu] = useState(false);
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
  const splitChoices: DropdownMenuItem[] = allTerminals
    .filter((t) => t.key !== terminal.key)
    .map((t) => ({
      label: displayTitle(t, metaByKey[t.key]),
      description: `${t.backend} · ${t.id}`,
      icon: <Columns2 className="size-3.5" aria-hidden="true" />,
      onSelect: () => session.setSplit(t.key),
    }));

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {slot === "split" && (
        <div className="flex items-center gap-2 border-b border-(--aui-border) bg-(--hv-rail)/60 px-2 py-1 text-[12px] text-(--aui-muted)">
          <Tooltip content="Promote to primary pane">
            <IconButton
              size="sm"
              label="Swap with primary pane"
              icon={<ArrowLeftRight className="size-3.5" aria-hidden="true" />}
              onClick={() => {
                const prevPrimary = session.state.selected;
                session.select(terminal.key);
                if (prevPrimary) session.setSplit(prevPrimary);
              }}
            />
          </Tooltip>
          <Tooltip content="Close split view">
            <IconButton
              size="sm"
              label="Close split view"
              icon={<X className="size-3.5" aria-hidden="true" />}
              onClick={() => session.setSplit(null)}
            />
          </Tooltip>
        </div>
      )}
      {slot === "primary" && !hasSplit && splitChoices.length > 0 && (
        <DropdownMenu
          align="end"
          title="Compare side-by-side"
          open={frameMenu}
          onOpenChange={setFrameMenu}
          items={splitChoices}
          trigger={({ triggerProps, toggle }) => (
            <IconButton
              {...triggerProps}
              size="sm"
              className="sr-only"
              label="Open second terminal side-by-side"
              icon={<Columns2 className="size-3.5" aria-hidden="true" />}
              onClick={() => toggle()}
            />
          )}
        />
      )}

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
      <div className="relative min-h-0 flex-1" ref={body}>
        <DecisionInputContext.Provider value={slot === "primary" ? decisionContext : null}>
          {showTab && tabLayout ? (
            <TabLayout layout={tabLayout} focused={terminal} canAct={canAct} hello={hello} drafts={drafts} metaByKey={metaByKey} onDrop={onDrop} />
          ) : (terminal.backend === "hc" && terminal.attachable) || (terminal.backend === "tui" && hello?.scope === "act" && hello.backends.some((b) => b.backend === "tui" && b.online && b.nativeTerminal)) ? (
            <XtermView terminal={terminal} meta={meta} canAct={canAct} autoFocus={slot === "primary" && !compact} hello={hello} drafts={drafts} compact={compact} />
          ) : (
            <TuiTerminalView terminal={terminal} meta={meta} canAct={canAct} drafts={drafts} autoFocus={slot === "primary"} compact={compact} grid={grid} onDrop={onDrop} />
          )}
        </DecisionInputContext.Provider>
      </div>
    </div>
  );
}

export function TerminalPane({ onOpenNew, compact = false, drafts }: { onOpenNew?: () => void; compact?: boolean; drafts: Drafts }): ReactNode {
  const { selected, splitKey, terminals, status, syncStatus, hello, metaByKey, layouts } = useSession();
  const primary = session.terminal(selected) ?? terminals[0] ?? null;
  const compared = compact ? null : session.terminal(splitKey);
  const secondary = compared?.key !== primary?.key ? compared : null;
  const canAct = session.canAct;
  const [dropError, setDropError] = useState<string | null>(null);
  const dropNotice = dropError && (
    <div role="alert" className="border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-danger)">
      {dropError}
      <Button size="sm" variant="ghost" className="ml-2" onClick={() => setDropError(null)}>Dismiss</Button>
    </div>
  );

  if (!primary) {
    const syncing = syncStatus === "syncing";
    const ready = syncStatus === "ready";
    const stale = status === "online" && syncStatus === "stale";
    return (
      <section className="flex min-h-0 flex-1 flex-col" aria-label="Terminal">
        {dropNotice}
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

  const frameProps = { canAct, hello, compact, drafts, allTerminals: terminals, metaByKey, layouts, hasSplit: !!secondary, onDrop: setDropError };
  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label={secondary ? "Split Terminals" : "Terminal"}>
      {dropNotice}
      {syncStatus !== "ready" && (
        <div role="status" className="border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-muted)">
          {syncStatus === "syncing" ? "Synchronizing terminal inventory…" : "Terminal inventory is stale. Input is paused."}
        </div>
      )}
      <RestorePane terminal={primary} />
      <TabStrip />
      <ResizablePanelGroup direction="horizontal" className="min-h-0 flex-1">
        <ResizablePanel key={frameKeyOf(primary, layouts, !!secondary, compact)} defaultSize={50} minSize={25} className="flex min-h-0 flex-col">
          <SingleTerminalFrame terminal={primary} slot="primary" {...frameProps} />
        </ResizablePanel>
        {/* A hairline with a grab strip and a grip over it: the handle takes no width from either terminal. */}
        {secondary && <ResizableHandle key="separator" className="hv-rsz-handle" withHandle aria-label="Resize split terminals" />}
        {secondary && (
          <ResizablePanel key={secondary.key} defaultSize={50} minSize={25} className="flex min-h-0 flex-col">
            <SingleTerminalFrame terminal={secondary} slot="split" {...frameProps} />
          </ResizablePanel>
        )}
      </ResizablePanelGroup>
    </section>
  );
}

/**
 * C22: after a reload a window reopens the pane it last showed — but only when the inventory is
 * `current` and the pane still exists (`restoredPane`). A window named with `?w=` has its own key,
 * so two windows never fight over one remembered pane.
 */
function RestorePane({ terminal }: { terminal: Terminal }): ReactNode {
  const state = useSession();
  const tried = useRef<string | null>(null);
  useEffect(() => {
    const name = windowNameOf();
    const saved = rememberedPane(name);
    const valid = state.terminals.map((item) => item.key);
    const target = restoredPane(saved, valid, state.inventory[state.terminals.find((item) => item.key === saved)?.backend ?? "tui"]);
    if (!target || tried.current === target) return;
    tried.current = target;
    if (state.selected !== target) session.select(target);
  }, [state.selected, state.terminals, state.inventory]);
  // The window's own key follows the pane the user actually looks at.
  useEffect(() => { rememberPane(windowNameOf(), terminal.key); }, [terminal.key]);
  return null;
}
