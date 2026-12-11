"use client";

/*
 * The Workbench (ticket 07, jobs 1 and 5-6): Herdr's tabs, the pane area (one terminal, or a split drawn from
 * Herdr's own layout rectangles), the frozen phone key row and the chat row. Mounted by `/` and `/w`, both static.
 *
 * Layout: base `dropdown-menu` for the pane menu; kit `TabStrip` (Herdr tabs, a status dot and the waiting count),
 * kit `ConfirmGate` (close pane). The old terminal frame is rebuilt, not restyled: `TerminalView` over the frozen
 * `lib/client/attach.ts`, `FrameKeyRow` with the frame's metrics (see their headers). Not used: base `combobox`,
 * `icon-button` (D-rules, 04-base-ui).
 *
 * Split: Herdr reports each pane's rectangle in cells and the splits' addresses (`layout.splits`). Panes are boxes
 * in percent of the tab's cell grid, keyed by pane key so a layout change never remounts a terminal. A divider is a
 * `separator` strip on each split's boundary: dragged by pointer or moved by arrow keys, clamped by `splitBounds`
 * (a pane keeps at least `FOLD_MIN_COLS` columns / 3 rows) and sent as `layout.set_split_ratio` on release.
 * The tab's tool slot (`data-testid=workbench-tool-slot`) is where ticket 09's Git and Files tabs plug in: it renders
 * a tool's body over the pane through `host-pane-tabs.ts` state, the terminal staying mounted underneath.
 * A legacy `#pane=<key|id>` / `#host=<fp>&pane=<key>` link is followed with `back-layers.ts` `followDeepLink`.
 * No pane open: a plain list of this host's panes (Explorer, ticket 11, replaces it).
 */
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu";
import { EmptyState } from "@tavrix/components/empty-state";
import { Button } from "@tavrix/components/button";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, TabStrip, toast, type TabItem } from "@/components/kit";
import { followDeepLink, parseDeepLink } from "@/lib/client/back-layers";
import { useHost, useSession } from "@/lib/client/hosts";
import { DEFAULT_KEY_BAR, KEY_BAR_PREF, readKeyBar } from "@/lib/client/keys";
import { getPref } from "@/lib/client/prefs";
import { loadBindings, stepPrefix, terminalHasFocus } from "@/lib/client/key-bindings";
import { setTelex, useTelex } from "@/lib/client/telex";
import { useT } from "@/lib/i18n";
import type { TabLayoutView, Terminal } from "@/lib/model";
import { dragRatio, layoutDividers, previewSplitRect, type LayoutDivider, type SplitPreview } from "@/ui/workbench/s5";
import { closePaneTab, hidePaneTab, NO_PANE_TABS, openPaneTab, openPaneTools, paneTabShown, showPaneTab, type PaneTabs, type PaneTool } from "@/lib/client/pane-tabs";
import { PaneToolHost } from "@/components/pane-tools/PaneToolHost";
import { ChatSheet } from "./ChatSheet.tsx";
import { ReadingTools } from "./ReadingTools.tsx";
import { FrameKeyRow } from "./FrameKeyRow.tsx";
import { TerminalView } from "./TerminalView.tsx";
import { DIVIDER_STEP, DIVIDER_STEP_LARGE, clampRatio, firstAttachable, layoutOfTab, paneBox, splitBounds, workbenchTabs } from "./workbench-model.ts";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const PERCENT = (value: number): string => `${Math.round(value * 10_000) / 100}%`;

interface Rect { x: number; y: number; width: number; height: number }

/** One split's divider: a separator the pointer drags and the arrow keys nudge. */
function Divider({ divider, layout, area, onPreview, onCommit, label }: {
  divider: LayoutDivider;
  layout: TabLayoutView;
  area: React.RefObject<HTMLDivElement | null>;
  onPreview: (preview: SplitPreview | null) => void;
  onCommit: (divider: LayoutDivider, ratio: number) => void;
  label: string;
}) {
  const bounds = splitBounds(divider);
  const vertical = divider.direction === "right";
  const dragging = useRef(false);
  const ratioAt = (event: ReactPointerEvent): number | null => {
    const box = area.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return null;
    const pointer = { x: ((event.clientX - box.left) / box.width) * layout.width, y: ((event.clientY - box.top) / box.height) * layout.height };
    return clampRatio(dragRatio(divider.area, divider.direction, pointer), bounds);
  };
  const start = vertical ? divider.area.x + divider.area.width * divider.ratio : divider.area.y + divider.area.height * divider.ratio;
  const style = vertical
    ? { left: PERCENT(start / layout.width), top: PERCENT(divider.area.y / layout.height), height: PERCENT(divider.area.height / layout.height), width: "10px", transform: "translateX(-5px)" }
    : { top: PERCENT(start / layout.height), left: PERCENT(divider.area.x / layout.width), width: PERCENT(divider.area.width / layout.width), height: "10px", transform: "translateY(-5px)" };
  const onKeyDown = (event: ReactKeyboardEvent): void => {
    const forward = vertical ? "ArrowRight" : "ArrowDown";
    const back = vertical ? "ArrowLeft" : "ArrowUp";
    if (event.key !== forward && event.key !== back) return;
    event.preventDefault();
    const step = event.shiftKey ? DIVIDER_STEP_LARGE : DIVIDER_STEP;
    onCommit(divider, clampRatio(divider.ratio + (event.key === forward ? step : -step), bounds));
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={label}
      aria-valuemin={Math.round(bounds.min * 100)}
      aria-valuemax={Math.round(bounds.max * 100)}
      aria-valuenow={Math.round(divider.ratio * 100)}
      data-testid={TESTID.workbench.divider}
      data-direction={divider.direction}
      className={`absolute z-10 touch-none bg-(--aui-border) hover:bg-(--aui-border-strong) focus-visible:bg-(--aui-focus) ${vertical ? "cursor-col-resize" : "cursor-row-resize"}`}
      style={{ ...style, backgroundClip: "content-box", padding: vertical ? "0 4px" : "4px 0" }}
      onPointerDown={(event) => { dragging.current = true; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={(event) => {
        if (!dragging.current) return;
        const ratio = ratioAt(event);
        if (ratio !== null) onPreview({ divider, ratio });
      }}
      onPointerUp={(event) => {
        if (!dragging.current) return;
        dragging.current = false;
        const ratio = ratioAt(event);
        onPreview(null);
        if (ratio !== null && Math.abs(ratio - divider.ratio) >= 0.005) onCommit(divider, ratio);
      }}
      onPointerCancel={() => { dragging.current = false; onPreview(null); }}
      onKeyDown={onKeyDown}
    />
  );
}

export function WorkbenchScreen() {
  const { t } = useT();
  const session = useHost();
  const state = useSession();
  const area = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<SplitPreview | null>(null);
  const [live, setLive] = useState<Record<string, boolean>>({});
  const [handles, setHandles] = useState<Record<string, { focus: () => void }>>({});
  const [closing, setClosing] = useState<Terminal | null>(null);
  // Ticket 09: Git and Files tabs, kept per host so a host switch never shows another host's tool.
  const [paneTabs, setPaneTabs] = useState<Record<string, PaneTabs>>({});
  const hostKey = String(session.id);
  const tabsOfHost = paneTabs[hostKey] ?? NO_PANE_TABS;
  const updatePaneTabs = (next: (tabs: PaneTabs) => PaneTabs): void => setPaneTabs((all) => ({ ...all, [hostKey]: next(all[hostKey] ?? NO_PANE_TABS) }));
  const [readingOpen, setReadingOpen] = useState(false);
  const telexOn = useTelex();

  const selected = state.terminals.find((terminal) => terminal.key === state.selected) ?? null;
  const workspaceId = selected?.workspaceId ?? state.workspaces.find((workspace) => workspace.focused)?.id ?? state.workspaces[0]?.id ?? null;
  const tabs = useMemo(() => workbenchTabs(state.tabs, state.terminals, workspaceId), [state.tabs, state.terminals, workspaceId]);
  const activeTabId = selected?.tabId ?? tabs.find((tab) => state.tabs.find((item) => item.id === tab.id)?.focused)?.id ?? tabs[0]?.id ?? null;
  const layout = layoutOfTab(state.layouts, activeTabId ?? undefined, workspaceId ?? undefined);
  const dividers = useMemo(() => (layout ? layoutDividers(layout) : []), [layout]);
  const canAct = session.canAct;
  const keyBar = readKeyBar(getPref<string[]>(KEY_BAR_PREF, [...DEFAULT_KEY_BAR]));

  // B16/B17: Herdr's two-press prefix (Ctrl+B, then N/P) moves between panes, only while a terminal has the focus; a
  // field or a dialog keeps its own keys. The press the prefix owns never also reaches the terminal as typing.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!canAct) return;
    const bindings = loadBindings();
    let prefix = { armed: false };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.repeat || !terminalHasFocus(document.activeElement)) return;
      const step = stepPrefix(prefix, event, bindings);
      prefix = { armed: step.armed };
      setArmed(step.armed);
      if (!step.consumed) return;
      event.preventDefault();
      event.stopPropagation();
      if (step.action === "input.settings") { setReadingOpen(true); return; }
      if (step.action !== "pane.next" && step.action !== "pane.previous") return;
      const order = state.terminals;
      const index = order.findIndex((item) => item.key === state.selected);
      if (index < 0 || order.length < 2) return;
      session.select(order[(index + (step.action === "pane.next" ? 1 : order.length - 1)) % order.length]!.key);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [canAct, state.terminals, state.selected, session]);

  // A legacy pane link opens its pane once the inventory confirms it (D01 trust rules live in `followDeepLink`).
  useEffect(() => {
    const follow = (): (() => void) => {
      const link = parseDeepLink(location.hash);
      return link && (link.kind === "pane" || link.kind === "host-pane") ? followDeepLink(link) : () => {};
    };
    let stop = follow();
    const onHash = (): void => { stop(); stop = follow(); };
    window.addEventListener("hashchange", onHash);
    return () => { window.removeEventListener("hashchange", onHash); stop(); };
  }, []);

  // A fresh page with no pane chosen opens the first attachable one, so the Workbench is never blank (user story 3).
  useEffect(() => {
    if (state.selected || state.status !== "online" || state.syncStatus !== "ready" || /^#(host=|pane=)/.test(location.hash)) return;
    const first = firstAttachable(state.terminals);
    if (first) session.select(first);
  }, [state.selected, state.status, state.syncStatus, state.terminals, session]);

  const toolOpen = selected ? paneTabShown(tabsOfHost, workspaceId ?? undefined, selected.key) : null;
  const toolTabs = workspaceId ? openPaneTools(tabsOfHost, workspaceId) : [];
  const TOOL_PREFIX = "tool:";
  const tabItems: TabItem[] = [
    ...tabs.map((tab) => ({ id: tab.id, label: tab.label, lane: tab.lane, count: tab.waiting, closable: true })),
    ...toolTabs.map(({ tool }) => ({ id: `${TOOL_PREFIX}${tool}`, label: t(tool === "git" ? "git.title" : "files.title"), closable: true })),
  ];
  const openTool = (terminal: Terminal, tool: PaneTool): void => {
    const space = terminal.workspaceId;
    if (!space || !terminal.cwd) return;
    updatePaneTabs((tabs) => openPaneTab(tabs, space, tool, terminal.key, { cwd: terminal.cwd ?? "", title: state.metaByKey[terminal.key]?.name ?? terminal.label }));
  };
  const guard = async (action: () => Promise<unknown>): Promise<void> => {
    try { await action(); } catch (error) { toast({ tone: "danger", message: errorText(error) }); }
  };

  const commitRatio = (divider: LayoutDivider, ratio: number): void => {
    if (!activeTabId) return;
    void guard(() => session.setSplitRatio(activeTabId, divider.path, ratio));
  };

  const paneRect = (rect: Rect, paneKey: string): Rect => {
    if (!preview) return rect;
    void paneKey;
    return previewSplitRect(rect, preview);
  };

  const menuItems = (terminal: Terminal): DropdownMenuItem[] => {
    const tui = terminal.backend === "tui";
    return [
      { label: t("pane.splitRight"), disabled: !tui || !canAct, onSelect: () => void guard(() => session.splitTuiPane(terminal, "right")) },
      { label: t("pane.splitDown"), disabled: !tui || !canAct, onSelect: () => void guard(() => session.splitTuiPane(terminal, "down")) },
      { label: layout?.zoomed ? t("pane.unzoom") : t("pane.zoom"), disabled: !tui || !canAct, onSelect: () => void guard(() => session.zoomTuiPane(terminal.id)) },
      { label: t("git.open"), disabled: !terminal.cwd, onSelect: () => openTool(terminal, "git") },
      { label: t("files.open"), disabled: !terminal.cwd, onSelect: () => openTool(terminal, "files") },
      { label: "Reading tools", onSelect: () => setReadingOpen(true) },
      { label: telexOn ? t("pane.telex.on") : t("pane.telex.off"), onSelect: () => setTelex(!telexOn) },
      { label: t("pane.copyId"), onSelect: () => void guard(() => navigator.clipboard.writeText(terminal.id)) },
      { label: t("pane.close"), danger: true, divider: true, disabled: !canAct, onSelect: () => setClosing(terminal) },
    ];
  };

  const renderPane = (terminal: Terminal, box: Record<string, string> | undefined) => {
    const isSelected = terminal.key === state.selected;
    return (
      <div
        key={terminal.key}
        data-testid={TESTID.workbench.pane}
        data-key={terminal.key}
        data-backend={terminal.backend}
        data-selected={isSelected || undefined}
        className={`${box ? "absolute" : "relative h-full"} min-h-0 min-w-0 overflow-hidden ${isSelected && box ? "outline outline-1 -outline-offset-1 outline-(--aui-focus)" : ""}`}
        style={box}
        onPointerDownCapture={() => { if (!isSelected) session.select(terminal.key); }}
      >
        <TerminalView
          terminal={terminal}
          meta={state.metaByKey[terminal.key]}
          autoFocus={isSelected}
          onFocused={() => { if (!isSelected) session.select(terminal.key); }}
          onLive={(value) => setLive((current) => (current[terminal.key] === value ? current : { ...current, [terminal.key]: value }))}
          onHandle={(handle) => setHandles((current) => {
            if (handle === null) {
              if (!(terminal.key in current)) return current;
              const { [terminal.key]: _gone, ...rest } = current;
              return rest;
            }
            return { ...current, [terminal.key]: handle };
          })}
        />
      </div>
    );
  };

  const panesOfLayout = layout
    ? layout.panes.flatMap((rect) => {
      const terminal = state.terminals.find((item) => item.backend === "tui" && item.id === rect.paneId);
      return terminal ? [{ terminal, rect }] : [];
    })
    : [];

  return (
    <main data-testid={TESTID.workbench.screen} data-view="workbench" data-prefix-armed={armed || undefined} className="flex h-dvh min-h-0 flex-col bg-(--aui-page) text-(--aui-text)">
      <div className="flex items-center gap-1 border-b border-(--aui-border) px-2" data-testid={TESTID.workbench.tabs}>
        <div className="min-w-0 flex-1 overflow-x-auto">
          {tabItems.length > 0 && (
            <TabStrip
              tabs={tabItems}
              activeId={toolOpen ? `${TOOL_PREFIX}${toolOpen.tool}` : activeTabId}
              label={t("tab.list", { space: state.workspaces.find((space) => space.id === workspaceId)?.label ?? "" })}
              closeLabel={(tab) => `${t("tab.close")}: ${tab.label}`}
              onSelect={(id) => {
                if (id.startsWith(TOOL_PREFIX)) {
                  if (workspaceId && selected) updatePaneTabs((tabs) => showPaneTab(tabs, workspaceId, id.slice(TOOL_PREFIX.length) as PaneTool, selected.key));
                  return;
                }
                if (workspaceId) updatePaneTabs((tabs) => hidePaneTab(tabs, workspaceId));
                const first = state.terminals.find((terminal) => terminal.tabId === id);
                if (first) session.select(first.key);
              }}
              onClose={(id) => {
                if (id.startsWith(TOOL_PREFIX)) { if (workspaceId) updatePaneTabs((tabs) => closePaneTab(tabs, workspaceId, id.slice(TOOL_PREFIX.length) as PaneTool)); return; }
                void guard(() => session.closeTuiTab(id));
              }}
            />
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="pointer-coarse:min-h-11"
          data-testid={TESTID.workbench.tabNew}
          disabled={!canAct || !workspaceId}
          onClick={() => { if (workspaceId) void guard(() => session.createTuiTab(workspaceId, "shell")); }}
        >
          {t("session.new")}
        </Button>
        {selected && (
          <DropdownMenu
            align="end"
            aria-label={t("pane.menu")}
            items={menuItems(selected)}
            trigger={({ toggle, triggerProps }) => (
              <Button type="button" size="sm" variant="secondary" className="pointer-coarse:min-h-11 pointer-coarse:min-w-11!" data-testid={TESTID.workbench.paneMenu} aria-label={t("pane.menu")} {...triggerProps} onClick={() => toggle()}>
                ⋯
              </Button>
            )}
          />
        )}
      </div>

      <div ref={area} data-testid={TESTID.workbench.area} className="relative min-h-0 flex-1">
        {toolOpen && workspaceId && <PaneToolHost tool={toolOpen.tool} workspaceId={workspaceId} cwd={toolOpen.target.cwd} />}
        {layout && panesOfLayout.length > 1 ? (
          <>
            {panesOfLayout.map(({ terminal, rect }) => renderPane(terminal, paneBox(paneRect(rect, terminal.key), layout)))}
            {dividers.map((divider) => (
              <Divider
                key={divider.path.join(".") || "root"}
                divider={divider}
                layout={layout}
                area={area}
                label={t("pane.layout")}
                onPreview={setPreview}
                onCommit={commitRatio}
              />
            ))}
          </>
        ) : selected ? (
          renderPane(selected, undefined)
        ) : state.terminals.length > 0 ? (
          <ul data-testid={TESTID.workbench.paneList} className="m-0 grid list-none gap-1 p-3">
            {state.terminals.map((terminal) => (
              <li key={terminal.key}>
                <Button type="button" variant="secondary" size="sm" data-testid={TESTID.workbench.paneListItem} data-key={terminal.key} onClick={() => session.select(terminal.key)}>
                  {state.metaByKey[terminal.key]?.name ?? terminal.label}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t("status.noPane")} text={state.status === "online" ? t("pane.lane.unknown") : t(`status.${state.status === "connecting" || state.status === "reconnecting" ? state.status : "offline"}` as "status.offline")} />
        )}
      </div>

      {selected && (
        <>
          <FrameKeyRow
            keys={keyBar}
            label={t("keybar.keys")}
            disabled={!canAct || !live[selected.key]}
            onKeys={(keys) => { void guard(() => session.sendKeys(selected, keys)); handles[selected.key]?.focus(); }}
          />
          <ChatSheet terminal={selected} meta={state.metaByKey[selected.key]} live={live[selected.key] === true} />
        </>
      )}

      <ReadingTools open={readingOpen} onOpenChange={setReadingOpen} />

      <ConfirmGate
        open={closing !== null}
        onOpenChange={(next) => { if (!next) setClosing(null); }}
        title={t("pane.close")}
        description={closing ? t("pane.closeConfirm", { pane: state.metaByKey[closing.key]?.name ?? closing.label }) : undefined}
        confirmLabel={t("pane.close")}
        danger
        onConfirm={() => (closing ? session.closeTerminal(closing) : undefined)}
      />
    </main>
  );
}
