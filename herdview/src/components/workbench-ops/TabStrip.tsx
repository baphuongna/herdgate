import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { IconButton } from "@confluence/components/icon-button/index";
import "@confluence/components/icon-button/index.css";
import { session, useSession } from "@/lib/client/session";
import { opAvailable } from "@/components/workbench/availability";
import "@/styles/s5.css";

/**
 * C12/C21: the tabs of the selected pane's workspace as a strip that scrolls sideways instead of
 * shrinking (Herdr's own tab order, `tab.move`). C13/C21 preview: a pane or a tab dragged here
 * highlights the drop target before anything is written.
 */
export function TabStrip(): React.ReactNode {
  const state = useSession();
  const { terminals, tabs, workspaces, selected, layouts } = state;
  const terminal = selected ? terminals.find((item) => item.key === selected) ?? null : null;
  const workspaceId = terminal?.backend === "tui" ? terminal.workspaceId : undefined;
  const workspace = workspaceId ? workspaces.find((ws) => ws.id === workspaceId) : undefined;
  const rows = useMemo(
    () => (workspaceId ? tabs.filter((tab) => tab.workspaceId === workspaceId).sort((a, b) => (a.number ?? 0) - (b.number ?? 0)) : []),
    [tabs, workspaceId],
  );
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const move = opAvailable(state, "tab.move", session.canAct, "tui");
  const close = opAvailable(state, "tab.close", session.canAct, "tui");

  const currentTab = terminal?.tabId;
  const zoomed = layouts.find((layout) => layout.tabId === currentTab)?.zoomed === true;

  const focusTab = useCallback((tabId: string) => {
    const pane = session.state.terminals.find((item) => item.backend === "tui" && item.tabId === tabId && item.focused)
      ?? session.state.terminals.find((item) => item.backend === "tui" && item.tabId === tabId);
    if (pane) session.select(pane.key);
  }, []);

  const reorder = useCallback(async (tabId: string, delta: number) => {
    if (move !== "ok") {
      setError(typeof move === "object" ? move.reason : "Reordering is unavailable.");
      return;
    }
    const index = rows.findIndex((tab) => tab.id === tabId);
    const next = index + delta;
    if (index < 0 || next < 0 || next >= rows.length) return;
    setError(null);
    try {
      await session.moveTuiTab(tabId, next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [rows, move]);

  // Ctrl+Alt+Arrow / move keys on a focused tab: the keyboard half of reordering.
  useEffect(() => {
    if (!currentTab) return;
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || !(event.ctrlKey || event.metaKey)) return;
      const delta = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (delta === 0) return;
      event.preventDefault();
      event.stopPropagation();
      void reorder(currentTab, delta);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [currentTab, reorder]);

  if (!terminal || terminal.backend !== "tui" || rows.length === 0) return null;

  const confirmClose = (tabId: string, label: string) => {
    if (close !== "ok") {
      setError(typeof close === "object" ? close.reason : "Closing is unavailable.");
      return;
    }
    if (rows.length <= 1) {
      setError("This is the workspace's only tab. Close the workspace instead.");
      return;
    }
    if (!window.confirm(`Close tab “${label}”? Its panes will stop.`)) return;
    void session.closeTuiTab(tabId).catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  };

  return (
    <div className="flex flex-col">
      {error && (
        <p role="alert" className="hv-s5-tabstrip-error m-0 px-2 py-1 text-[11px] text-(--aui-danger)">
          {error}
          <Button size="sm" variant="ghost" className="ml-1" onClick={() => setError(null)}>Dismiss</Button>
        </p>
      )}
      <div className="hv-s5-tabstrip" role="tablist" aria-label={`Tabs of ${workspace?.label ?? "workspace"}`} data-testid="s5-tabstrip">
        {rows.map((tab) => {
          const selectedTab = tab.id === currentTab;
          const isDrop = dropTarget === tab.id;
          return (
            <div
              key={tab.id}
              role="tab"
              tabIndex={selectedTab ? 0 : -1}
              aria-selected={selectedTab}
              className="hv-s5-tabstrip-tab"
              data-dragging={dragging === tab.id || undefined}
              data-droptarget={isDrop || undefined}
              draggable={move === "ok"}
              title={`${tab.label} · ${tab.paneCount} pane${tab.paneCount === 1 ? "" : "s"}`}
              onClick={() => focusTab(tab.id)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  focusTab(tab.id);
                }
              }}
              onDragStart={(event) => {
                setDragging(tab.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/x-herdview-tab", tab.id);
              }}
              onDragEnd={() => { setDragging(null); setDropTarget(null); }}
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes("text/x-herdview-tab") || dragging === tab.id) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDropTarget(tab.id);
              }}
              onDragLeave={() => setDropTarget((current) => (current === tab.id ? null : current))}
              onDrop={(event) => {
                event.preventDefault();
                setDropTarget(null);
                const from = event.dataTransfer.getData("text/x-herdview-tab") || dragging;
                setDragging(null);
                const index = rows.findIndex((item) => item.id === from);
                const to = rows.findIndex((item) => item.id === tab.id);
                if (!from || index < 0 || to < 0 || index === to) return;
                if (move !== "ok") return;
                void session.moveTuiTab(from, to).catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
              }}
            >
              {tab.focused && <span aria-hidden="true">●</span>}
              <span className="truncate">{tab.label}</span>
              <Badge size="sm">{tab.paneCount}</Badge>
              <IconButton
                size="sm"
                label={`Move tab ${tab.label} left`}
                disabled={move !== "ok" || rows[0]?.id === tab.id}
                icon={<ArrowLeft className="size-3" aria-hidden="true" />}
                onClick={(event) => { event.stopPropagation(); void reorder(tab.id, -1); }}
              />
              <IconButton
                size="sm"
                label={`Move tab ${tab.label} right`}
                disabled={move !== "ok" || rows.at(-1)?.id === tab.id}
                icon={<ArrowRight className="size-3" aria-hidden="true" />}
                onClick={(event) => { event.stopPropagation(); void reorder(tab.id, 1); }}
              />
              <IconButton
                size="sm"
                label={`Close tab ${tab.label}`}
                disabled={close !== "ok"}
                icon={<X className="size-3" aria-hidden="true" />}
                onClick={(event) => { event.stopPropagation(); confirmClose(tab.id, tab.label); }}
              />
            </div>
          );
        })}
        <IconButton
          size="sm"
          label="New tab in this workspace"
          disabled={opAvailable(state, "tab.close", false, "tui") !== "ok" || !session.canAct || !workspaceId}
          icon={<Plus className="size-3.5" aria-hidden="true" />}
          onClick={() => {
            if (!workspaceId) return;
            void session.createTuiTab(workspaceId, "shell").catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
          }}
        />
        {zoomed && <Badge size="sm" tone="info">zoomed</Badge>}
      </div>
    </div>
  );
}
