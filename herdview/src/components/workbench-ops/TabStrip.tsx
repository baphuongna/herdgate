import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Dialog } from "@tavrix/components/dialog/index";
import "@tavrix/components/dialog/index.css";
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu/index";
import "@tavrix/components/dropdown-menu/index.css";
import { IconButton } from "@tavrix/components/icon-button/index";
import "@tavrix/components/icon-button/index.css";
import { TextField } from "@tavrix/components/text-field/index";
import "@tavrix/components/text-field/index.css";
import { displayTitle, type Terminal } from "@/lib/model";
import { useHost, useSession } from "@/lib/client/hosts";
import { backendOnline, opAvailable } from "@/components/workbench/availability";
import { NewTerminalDialog } from "@/components/NewTerminalDialog";
import { ConfirmDialog } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { LANE_WORD_KEY } from "@/lib/client/pane-lane";
import { PaneToolTabs, paneTools, usePaneTabs } from "@/components/pane-tools/paneTools";
import { paneTabShown } from "@/lib/client/pane-tabs";
import "@/styles/s5.css";

/**
 * C12/C21, S1b: one 28 px row of the selected workspace's tabs (Herdr's own tab order,
 * `tab.move`). A tab reads "● 1 main" — the state glyph (◉ a pane waits, ● one runs, ○ idle),
 * the tab number and the focused pane's name — and the waiting mark sits on the tab that has a
 * waiting pane. The always-on ◁ ▷ ✕ moved into the tab menu (the strip-end ⋯, or right-click on
 * a tab): Rename, Close, Split right, Split down, Move…. A pane or a tab dragged here still
 * highlights the drop target before anything is written (C13/C21 preview).
 */

/** Herdr's row glyphs (ui/status.rs): one shape per state, so colour is never the only signal. */
const GLYPH = { warning: "◉", info: "●", idle: "○", muted: "–" };

export function TabStrip(): React.ReactNode {
  const session = useHost();
  const state = useSession();
  const { terminals, tabs, workspaces, selected, layouts, metaByKey } = state;
  const { t } = useT();
  const terminal = selected ? terminals.find((item) => item.key === selected) ?? null : null;
  const workspaceId = terminal?.backend === "tui" ? terminal.workspaceId : undefined;
  const workspace = workspaceId ? workspaces.find((ws) => ws.id === workspaceId) : undefined;
  const rows = useMemo(
    () => (workspaceId ? tabs.filter((tab) => tab.workspaceId === workspaceId).sort((a, b) => (a.number ?? 0) - (b.number ?? 0)) : []),
    [tabs, workspaceId],
  );
  // Đợt 6–7: tab công cụ của workspace (Git, Files — mở từ menu ⋯ của pane) nằm cuối hàng; khi
  // một tab công cụ đang hiện, không tab Herdr nào được chọn.
  const paneTabs = usePaneTabs();
  const toolShown = terminal !== null && paneTabShown(paneTabs, workspaceId, terminal.key) !== null;
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The tab the ⋯ menu acts on: the selected one by default, the right-clicked one otherwise.
  const [menuTab, setMenuTab] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const contextOrigin = useRef<HTMLElement | null>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const openContext = (id: string, origin: HTMLElement) => {
    contextOrigin.current = origin;
    setMenuTab(id);
    setMenuOpen(true);
  };
  const [renaming, setRenaming] = useState<{ id: string; label: string; hello: typeof state.hello } | null>(null);
  // S2e: the strip's "+" opens the one New… dialog on Tab in this Space — it never creates blind.
  const [creating, setCreating] = useState(false);
  // Kit ConfirmDialog replaces window.confirm (§13.6): same question, focus on the safe button.
  const [closing, setClosing] = useState<{ id: string; label: string } | null>(null);
  const move = opAvailable(state, "tab.move", session.canAct, "tui");
  const close = opAvailable(state, "tab.close", session.canAct, "tui");

  const currentTab = terminal?.tabId;
  const zoomed = layouts.find((layout) => layout.tabId === currentTab)?.zoomed === true;

  const panesOf = useCallback(
    (tabId: string): Terminal[] =>
      terminals.filter((item) => item.backend === "tui" && item.tabId === tabId),
    [terminals],
  );
  /** The pane whose name a tab carries: Herdr's focused pane there, else its first pane. */
  const focusPaneOf = useCallback(
    (tabId: string): Terminal | undefined => {
      const panes = panesOf(tabId);
      return panes.find((item) => item.focused) ?? panes[0];
    },
    [panesOf],
  );

  const focusTab = useCallback((tabId: string) => {
    const pane = focusPaneOf(tabId);
    if (pane) session.select(pane.key);
    // Bấm một tab Herdr luôn đưa terminal về, kể cả khi đó là tab đang có công cụ đè lên.
    if (workspaceId) paneTools.hide(session.id, workspaceId);
  }, [focusPaneOf, session, workspaceId]);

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
    // The dialog hands the focus back to whoever held it when it opened. The menu row that picked
    // Close is gone by then, so park it on the ⋯ first: Cancel/Esc returns there, not to the page.
    menuTrigger.current?.focus({ preventScroll: true });
    if (close !== "ok") {
      setError(typeof close === "object" ? close.reason : "Closing is unavailable.");
      return;
    }
    if (rows.length <= 1) {
      setError("This is the workspace's only tab. Close the workspace instead.");
      return;
    }
    setClosing({ id: tabId, label });
  };

  const split = opAvailable(state, "pane.split", session.canAct, "tui");
  const splitTab = (tabId: string, direction: "right" | "down") => {
    const pane = focusPaneOf(tabId);
    if (!pane) return;
    void session.splitTuiPane(pane, direction).catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  };

  /** The tab menu: the strip-end ⋯ (on the selected tab) and a tab's right-click share it. */
  const menuTabId = menuTab ?? currentTab ?? rows[0]?.id ?? null;
  const menuIndex = menuTabId ? rows.findIndex((tab) => tab.id === menuTabId) : -1;
  const menuTabRow = menuIndex >= 0 ? rows[menuIndex] : null;
  const tabItems: DropdownMenuItem[] = menuTabRow ? [
    {
      label: t("tab.rename"),
      disabled: opAvailable(state, "tab.rename", session.canAct, "tui") !== "ok",
      onSelect: () => {
        (contextOrigin.current ?? menuTrigger.current)?.focus({ preventScroll: true });
        setRenaming({ id: menuTabRow.id, label: menuTabRow.label, hello: state.hello });
      },
    },
    { label: t("pane.splitRight"), divider: true, disabled: split !== "ok" || !focusPaneOf(menuTabRow.id), onSelect: () => splitTab(menuTabRow.id, "right") },
    { label: t("pane.splitDown"), disabled: split !== "ok" || !focusPaneOf(menuTabRow.id), onSelect: () => splitTab(menuTabRow.id, "down") },
    {
      label: t("tab.move"),
      disabled: move !== "ok" || rows.length < 2,
      submenu: [
        { label: t("tab.moveLeft"), disabled: move !== "ok" || menuIndex <= 0, onSelect: () => void reorder(menuTabRow.id, -1) },
        { label: t("tab.moveRight"), disabled: move !== "ok" || menuIndex >= rows.length - 1, onSelect: () => void reorder(menuTabRow.id, 1) },
      ],
    },
    {
      label: t("tab.close"),
      divider: true,
      danger: true,
      disabled: close !== "ok" || rows.length <= 1,
      onSelect: () => confirmClose(menuTabRow.id, menuTabRow.label),
    },
  ] : [];

  return (
    <div className="flex flex-col">
      {error && (
        <p role="alert" className="hv-s5-tabstrip-error m-0 px-2 py-1 text-[11px] text-(--aui-danger)">
          {error}
          <Button size="sm" variant="ghost" className="ml-1" onClick={() => setError(null)}>{t("shell.dismiss")}</Button>
        </p>
      )}
      <div className="hv-s5-tabstrip" data-testid="s5-tabstrip">
        <div className="hv-s5-tabs" role="tablist" aria-label={t("tab.list", { space: workspace?.label ?? "Herdr" })}>
        {rows.map((tab, index) => {
          const selectedTab = tab.id === currentTab && !toolShown;
          const isDrop = dropTarget === tab.id;
          const panes = panesOf(tab.id);
          const waits = panes.some((item) => item.status?.state === "blocked");
          const runs = panes.some((item) => item.status?.state === "working");
          const tone = waits ? "warning" : runs ? "info" : "idle";
          const pane = selectedTab ? terminal : focusPaneOf(tab.id);
          const name = pane ? displayTitle(pane, metaByKey[pane.key]) : tab.label;
          return (
            <div
              key={tab.id}
              role="tab"
              tabIndex={selectedTab ? 0 : -1}
              aria-selected={selectedTab}
              aria-label={`${tab.number ?? index + 1} ${name}${waits ? `, ${t(LANE_WORD_KEY.waiting)}` : runs ? `, ${t(LANE_WORD_KEY.running)}` : ""}`}
              className="hv-s5-tabstrip-tab"
              data-dragging={dragging === tab.id || undefined}
              data-droptarget={isDrop || undefined}
              draggable={move === "ok"}
              title={tab.label}
              onClick={() => focusTab(tab.id)}
              onContextMenu={(event) => {
                event.preventDefault();
                openContext(tab.id, event.currentTarget);
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                  event.preventDefault();
                  openContext(tab.id, event.currentTarget);
                } else if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                  event.preventDefault();
                  const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 :
                    (index + (event.key === "ArrowLeft" ? -1 : 1) + rows.length) % rows.length;
                  focusTab(rows[next]!.id);
                  event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
                } else if (event.key === "Enter" || event.key === " ") {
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
              <span className="hv-s5-tabstrip-glyph" data-tone={waits || runs ? tone : selectedTab ? "idle" : "muted"} aria-hidden="true">
                {GLYPH[waits || runs ? tone : selectedTab ? "idle" : "muted"]}
              </span>
              <span className="hv-s5-tabstrip-num">{tab.number ?? index + 1}</span>
              <span className="hv-s5-tabstrip-name truncate">{name}</span>
            </div>
          );
        })}
        {workspaceId && terminal && <PaneToolTabs workspaceId={workspaceId} paneKey={terminal.key} />}
        </div>
        <IconButton
          size="sm"
          className="hv-s5-tabstrip-plus"
          label={t("explorer.newTab")}
          disabled={!session.canAct || !workspaceId || !backendOnline(state, "tui")}
          icon={<Plus className="size-3.5" aria-hidden="true" />}
          onClick={() => { if (workspaceId) setCreating(true); }}
        />
        <span className="hv-s5-tabstrip-spacer" aria-hidden="true" />
        <DropdownMenu
          align="end"
          aria-label={t("tab.menu")}
          className="hv-s5-tabstrip-menu"
          menuClassName="hv-shell-menu"
          open={menuOpen}
          onOpenChange={(open) => {
            setMenuOpen(open);
            if (open) return;
            setMenuTab(null);
            const origin = contextOrigin.current;
            contextOrigin.current = null;
            // Escape returns to the shared trigger first; a context invocation returns to its tab.
            if (origin && document.activeElement === menuTrigger.current) origin.focus({ preventScroll: true });
          }}
          items={tabItems}
          trigger={({ triggerProps, toggle }) => (
            <IconButton
              {...triggerProps}
              ref={menuTrigger}
              onClick={() => toggle()}
              size="sm"
              label={t("tab.menu")}
              icon={<MoreHorizontal className="size-3.5" aria-hidden="true" />}
            />
          )}
        />
        {zoomed && <Badge size="sm" tone="info">{t("tab.zoomed")}</Badge>}
      </div>
      <Dialog
        open={renaming !== null}
        onOpenChange={(open) => { if (!open) setRenaming(null); }}
        title={t("tab.rename")}
        size="sm"
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!renaming?.label.trim() || renaming.hello !== session.state.hello || !session.canAct || !session.state.tabs.some((tab) => tab.id === renaming.id)) return;
            const target = renaming;
            setRenaming(null);
            void session.renameLevel({ kind: "tab", id: target.id }, target.label)
              .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
          }}
        >
          <TextField
            label={t("tab.label")}
            value={renaming?.label ?? ""}
            maxLength={120}
            onChange={(event) => setRenaming((current) => (current ? { ...current, label: event.target.value } : current))}
          />
          <Button type="submit" variant="primary" disabled={!renaming?.label.trim() || renaming.hello !== state.hello || !session.canAct}>{t("shell.save")}</Button>
        </form>
      </Dialog>
      <ConfirmDialog
        open={closing !== null}
        onOpenChange={(open) => { if (!open) setClosing(null); }}
        title={t("tab.close")}
        description={closing ? t("tab.closeConfirm", { tab: closing.label }) : undefined}
        confirmLabel={t("tab.close")}
        danger
        testId="s5-tab-close-confirm"
        onConfirm={async () => {
          if (!closing) return;
          try {
            await session.closeTuiTab(closing.id);
          } catch (err: unknown) {
            setError(err instanceof Error ? err.message : String(err));
          }
        }}
      />
      <NewTerminalDialog open={creating} kind="tab" spaceId={workspaceId} onOpenChange={(open) => { if (!open) setCreating(false); }} />
    </div>
  );
}
