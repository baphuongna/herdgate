import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Activity, Bell, BookOpen, Bot, ChevronDown, FolderTree, MoreHorizontal, Plug, Plus, RefreshCw, Search, Terminal as TerminalIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { DropdownMenu, type DropdownMenuItem } from "@confluence/components/dropdown-menu/index";
import "@confluence/components/dropdown-menu/index.css";
import { Kbd } from "@confluence/components/kbd/index";
import "@confluence/components/kbd/index.css";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@confluence/components/resizable/index";
import "@confluence/components/resizable/index.css";
import { SegmentedControl } from "@confluence/components/segmented-control/index";
import "@confluence/components/segmented-control/index.css";
import { CommandPalette, type AppView, type PaletteMode } from "@/components/CommandPalette";
import { SettingsView } from "@/components/SettingsView";
import { ConnectionDialog, defaultUrl } from "@/components/ConnectionDialog";
import { DiagnosticsDialog } from "@/components/DiagnosticsDialog";
import { NewTerminalDialog } from "@/components/NewTerminalDialog";
import { TerminalPane } from "@/components/TerminalPane";
import { ViewSkeleton } from "@/components/ViewSkeleton";
import { WorkspaceTree } from "@/components/WorkspaceTree";
import { backendOnline } from "@/components/workbench/availability";
import "@/components/workbench/workbench.css";
import { displayTitle } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import { buildRoster } from "@/lib/client/roster";
import { explorerWidthOf, parseDeepLink } from "@/lib/client/back-layers";
import { getPref } from "@/lib/client/prefs";
import { BackLayers } from "@/components/BackLayers";

const OPERATOR = import.meta.env.VITE_HERDVIEW_OPERATOR === "1";
const AgentsView = lazy(() => import("@/components/AgentsView").then((m) => ({ default: m.AgentsView })));
const CatalogView = OPERATOR ? null : lazy(() => import("@/components/CatalogView").then((m) => ({ default: m.CatalogView })));
const PHONE = "(width < 768px)";

/** Settings → About "Test the error page": throws once, so the boundary's Retry can prove recovery. */
function CrashProbe(): ReactNode {
  throw new Error("Herdview test error from Settings → About");
}

function transportTone(status: ReturnType<typeof useSession>["status"]): BadgeTone {
  if (status === "online") return "success";
  if (status === "connecting" || status === "reconnecting") return "info";
  return "neutral";
}

export function App() {
  const state = useSession();
  const [view, setView] = useState<AppView>("workspaces");
  const [, updateDrafts] = useState(0);
  // Separate maps on host change: a late reply from the previous host cannot clear this host's draft.
  const [draftHost, setDraftHost] = useState(state.url);
  const [drafts, setDrafts] = useState(() => ({ values: new Map<string, string>(), pending: new Map<string, "draft" | "keys">(), changed: () => updateDrafts((n) => n + 1) }));
  if (draftHost !== state.url) {
    setDraftHost(state.url);
    setDrafts({ values: new Map(), pending: new Map(), changed: drafts.changed });
  }
  const logout = useRef<HTMLFormElement>(null);
  const switchView = (next: AppView) => { if (!OPERATOR || next !== "catalog") setView(next); };
  const [compact, setCompact] = useState(() => window.matchMedia(PHONE).matches);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [newTermOpen, setNewTermOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [palette, setPalette] = useState<PaletteMode | null>(null);
  const [throwTest, setThrowTest] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLButtonElement>(null);
  const workbench = useRef<HTMLElement>(null);
  const focusView = useRef(false);

  useEffect(() => {
    if ((OPERATOR || !new URLSearchParams(location.search).has("offline")) && session.state.status === "idle") {
      session.connect(defaultUrl(), null);
    }
    const media = window.matchMedia(PHONE);
    const onChange = () => {
      setCompact(media.matches);
      if (!media.matches) setExplorerOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const el = root.current;
    const viewport = window.visualViewport;
    if (!compact || !el || !viewport) return;
    // A soft keyboard may shrink only the visual viewport. Don't relayout for pinch zoom.
    const fit = () => {
      if (viewport.scale === 1) el.style.setProperty("--hv-usable-height", `${viewport.height}px`);
      else el.style.removeProperty("--hv-usable-height");
    };
    fit();
    viewport.addEventListener("resize", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      el.style.removeProperty("--hv-usable-height");
    };
  }, [compact]);

  const toggleExplorer = useCallback(() => {
    setView("workspaces");
    if (compact) setExplorerOpen(true);
    else if (view !== "workspaces") setSidebarOpen(true);
    else setSidebarOpen((shown) => !shown);
  }, [compact, view]);

  useEffect(() => {
    if (!focusView.current) return;
    focusView.current = false;
    (picker.current ?? workbench.current)?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229) return;
      const key = event.key.toLowerCase();
      const target = event.target;
      // Don't steal chords from the PTY or trigger commands behind a modal.
      if (target instanceof Element && target.closest(".xterm")) return;
      if (document.querySelector("dialog[open]")) {
        if (key === "k" && palette) {
          event.preventDefault();
          setPalette(null);
        }
        return;
      }
      if (event.shiftKey && key === "r" && session.state.status === "online") {
        event.preventDefault();
        void session.refresh();
      } else if (!event.shiftKey && key === "k") {
        event.preventDefault();
        setPalette("commands");
      } else if (!event.shiftKey && key === "b") {
        event.preventDefault();
        toggleExplorer();
      } else if (!event.shiftKey && (key === "1" || key === "2" || key === "3")) {
        event.preventDefault();
        if (!OPERATOR || key !== "3") setView(key === "1" ? "workspaces" : key === "2" ? "agents" : "catalog");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [palette, toggleExplorer]);

  const { hello, status, terminals, selected, metaByKey } = state;
  const primary = terminals.find((t) => t.key === selected) ?? terminals[0];
  const backendName = primary?.backend === "hc" ? "herdr-core" : "Herdr TUI";
  const primaryTitle = primary ? displayTitle(primary, metaByKey[primary.key]) : "Choose pane";
  const primaryContext = primary && (metaByKey[primary.key]?.workspaceLabel ?? primary.workspaceId ?? backendName);
  const { machines, inventory } = state;
  const roster = useMemo(() => buildRoster({ terminals, machines, inventory }), [terminals, machines, inventory]);
  const needsYou = roster.waitingKeys.size;
  // Waiting panes are driven by the current snapshot in Agents, not retained as historical toasts.
  const notices = state.notices.filter((n) => !n.terminalKey);
  const canCreate = session.canAct && (backendOnline(state, "hc") || backendOnline(state, "tui"));
  const viewItems = [
    { value: "workspaces", label: "Workbench", icon: <TerminalIcon size={14} aria-hidden="true" /> },
    { value: "agents", label: "Agents", icon: <Bot size={14} aria-hidden="true" /> },
    { value: "catalog", label: "Catalog", icon: <BookOpen size={14} aria-hidden="true" /> },
  ] satisfies { value: AppView; label: string; icon: ReactNode }[];
  const availableViews = OPERATOR ? viewItems.filter((item) => item.value !== "catalog") : viewItems;
  // Focus the persistent trigger before a menu item opens another dialog.
  const fromMenu = (fn: () => void) => () => {
    more.current?.focus({ preventScroll: true });
    fn();
  };
  const openNew = () => setNewTermOpen(true);
  const menu: DropdownMenuItem[] = [
    ...(compact ? availableViews.filter((item) => item.value !== view).map(({ value, ...item }) => ({ ...item, onSelect: () => setView(value) })) : []),
    {
      label: compact ? "Open workspace explorer…" : sidebarOpen && view === "workspaces" ? "Hide Explorer sidebar" : "Show Explorer sidebar",
      icon: <FolderTree size={15} />,
      onSelect: fromMenu(toggleExplorer),
    },
    ...(canCreate ? [{ label: "New terminal or workspace…", icon: <Plus size={15} />, onSelect: fromMenu(openNew) }] : []),
    ...(compact ? [{ label: "Command palette…", icon: <Search size={15} />, onSelect: fromMenu(() => setPalette("commands")) }] : []),
    { label: "Refresh backends", icon: <RefreshCw size={15} />, disabled: status !== "online", onSelect: () => void session.refresh() },
    { label: "Diagnostics…", icon: <Activity size={15} />, onSelect: fromMenu(() => setDiagnosticsOpen(true)) },
    ...(OPERATOR ? [
      { label: "Reload / sign in again", onSelect: () => location.reload() },
      { label: "Sign out", onSelect: () => logout.current?.requestSubmit() },
    ] : [{ label: status === "online" ? "Host connection…" : "Connect to host…", icon: <Plug size={15} />, onSelect: fromMenu(() => setConnectionOpen(true)) }]),
  ];

  const openPane = (key: string) => {
    if (!session.terminal(key)) return;
    session.select(key);
    if (view !== "workspaces" && !palette) focusView.current = true;
    setView("workspaces");
  };

  return (
    <div ref={root} className="hv-workbench-shell" data-compact={compact || undefined}>
      <header className="hv-workbench-header">
        <div className="flex min-w-0 items-center gap-2">
          {compact && view === "workspaces" ? (
            <button
              ref={picker}
              type="button"
              className="hv-pane-picker"
              aria-haspopup="dialog"
              aria-label={`Switch pane · ${primaryTitle}`}
              title={primaryTitle}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setPalette("panes");
              }}
            >
              <TerminalIcon size={16} className="shrink-0 text-(--aui-primary)" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate leading-tight font-semibold">{primaryTitle}</span>
                {primaryContext && <span className="block truncate text-[11px] leading-tight text-(--aui-muted)">{primaryContext}</span>}
              </span>
              <ChevronDown size={14} className="shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <span className="flex min-w-0 items-center gap-2 whitespace-nowrap text-sm font-semibold tracking-tight">
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-(--aui-radius-sm) bg-(--aui-primary)/18 text-(--aui-primary)">
                <TerminalIcon size={14} aria-hidden="true" />
              </span>
              <span className="truncate">{compact ? view === "agents" ? "Agents" : "Catalog" : "Herdview"}</span>
            </span>
          )}
          {!compact && (
            <SegmentedControl<AppView>
              aria-label="Primary view"
              size="sm"
              variant="tray"
              options={availableViews}
              value={view}
              onChange={switchView}
            />
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {(!compact || status !== "online" || hello?.scope === "read") && (
            <Badge size="sm" tone={transportTone(status)} dot={status !== "online" || !compact}>
              {status === "online" && compact ? "Read only" : status}
            </Badge>
          )}
          {!compact && hello && (
            <span className="hidden items-center gap-1.5 lg:inline-flex">
              <Badge size="sm" tone={hello.scope === "act" ? "success" : "neutral"}>{hello.scope === "read" ? "Read only" : "Interactive"}</Badge>
              {hello.backends.map((backend) => (
                <Badge key={backend.backend} size="sm" tone={backend.online ? "success" : "neutral"} dot>
                  {backend.backend}{backend.online ? "" : " offline"}
                </Badge>
              ))}
            </span>
          )}
          {status === "online" && needsYou > 0 && view !== "agents" && (
            <button type="button" className="hv-header-action" onClick={() => { focusView.current = true; setView("agents"); }}>
              <Badge tone="warning">Needs you · {needsYou}</Badge>
            </button>
          )}
          {notices.length > 0 && (
            <button
              type="button"
              className="hv-header-action"
              aria-label={`Notifications (${notices.length})`}
              aria-haspopup="dialog"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setNotificationsOpen(true);
              }}
            >
              <Bell size={15} aria-hidden="true" />
              <span>{notices.length}</span>
            </button>
          )}
          {!compact && (
            <Button variant="secondary" size="sm" icon={<Search size={14} />} onClick={() => setPalette("commands")} aria-label="Open command palette">
              <span className="hidden xl:inline">Command</span><Kbd keys={["mod", "k"]} />
            </Button>
          )}
          {(status === "offline" || status === "idle") && (OPERATOR ? (
            <Button variant="secondary" size="sm" onClick={() => location.reload()}>Reload / sign in</Button>
          ) : !compact && (
            <Button variant="primary" size="sm" icon={<Plug size={14} />} onClick={() => setConnectionOpen(true)}>Connect</Button>
          ))}
          <BackLayers onThrow={() => setThrowTest(true)} />
          <DropdownMenu
            align="end"
            aria-label="Herdview menu"
            items={menu}
            trigger={({ triggerProps }) => (
              <button {...triggerProps} ref={more} type="button" className="hv-header-action" aria-label="Herdview menu">
                <MoreHorizontal size={19} aria-hidden="true" />
              </button>
            )}
          />
        </div>
      </header>

      {throwTest && <CrashProbe />}
      <main ref={workbench} tabIndex={-1} className="flex min-h-0 min-w-0 flex-col overflow-hidden outline-none">
        <Suspense fallback={<ViewSkeleton />}>
          {view === "workspaces" ? (
            <ResizablePanelGroup direction="horizontal" className="min-h-0 flex-1" data-explorer-hidden={compact || !sidebarOpen || undefined}>
              <ResizablePanel id="hv-explorer" defaultSize={explorerWidthOf(getPref<number>("s8.explorerWidth", 24))} minSize={19} maxSize={42} className="flex min-h-0 flex-col">
                <WorkspaceTree compact={compact} visible={!compact && sidebarOpen} waitingKeys={roster.waitingKeys} />
              </ResizablePanel>
              <ResizableHandle withHandle className="hv-explorer-handle" aria-label="Resize explorer sidebar" />
              {/* Keep this panel and its primary terminal in place when the Explorer or viewport changes. */}
              <ResizablePanel id="hv-terminal" defaultSize={76} minSize={40} className="flex min-h-0 min-w-0 flex-col">
                <TerminalPane compact={compact} onOpenNew={canCreate ? openNew : undefined} drafts={drafts} />
              </ResizablePanel>
            </ResizablePanelGroup>
          ) : view === "agents" ? <AgentsView roster={roster} onOpenTerminal={(key) => {
            const live = session.state;
            if (live.hello === hello && live.status === "online" && buildRoster(live).openableKeys.has(key)) openPane(key);
            else session.notify({ badge: "Needs you", title: "Pane not confirmed",
              text: live.hello !== hello || live.status !== "online" ? "The connection changed before the pane opened. Open it from the Workbench."
                : "The latest snapshot no longer confirms this pane as waiting. Refresh, or open it from the Workbench." });
          }} /> : CatalogView && <CatalogView />}
        </Suspense>
      </main>
      {!compact && (
        <footer className="flex min-w-0 items-center gap-2.5 border-t border-(--aui-border) bg-(--hv-rail) px-3.5 py-1.5 text-[11.5px] text-(--aui-muted)">
          {view === "workspaces" && (
            <button type="button" className="hv-header-action" aria-controls="hv-explorer" aria-expanded={sidebarOpen} onClick={toggleExplorer}>
              <FolderTree size={14} aria-hidden="true" /> Explorer
            </button>
          )}
          <span>{terminals.length} panes · {state.workspaces.length} workspaces</span>
          {state.lastEvent && <span className="truncate">· {state.lastEvent.backend}: {state.lastEvent.type}</span>}
          <span className="ml-auto hidden xl:inline">frame ≤ 256 KB · 60 msg/s</span>
        </footer>
      )}

      <Dialog open={explorerOpen} onOpenChange={setExplorerOpen} title="Workspace Explorer" size="sm" className="hv-workbench-dialog">
        <div className="h-[min(61dvh,28rem)] overflow-hidden rounded-(--aui-radius) border border-(--aui-border)">
          <WorkspaceTree compact waitingKeys={roster.waitingKeys} onPicked={() => setExplorerOpen(false)} />
        </div>
      </Dialog>
      <Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen} title="Notifications" size="sm" className="hv-workbench-dialog">
        {notices.length === 0 ? <p className="text-sm text-(--aui-muted)">No connection notices.</p> : (
          <ul className="flex flex-col gap-3">
            {notices.map((notice) => (
              <li key={notice.id} className="rounded-(--aui-radius) border border-(--aui-border) p-3 text-sm">
                <Badge size="sm">{notice.badge}</Badge>
                <h3 className="mt-1 font-medium">{notice.title}</h3>
                <p className="mb-2 wrap-anywhere text-(--aui-muted)">{notice.text}</p>
                <Button variant="secondary" size="sm" onClick={() => session.dismissNotice(notice.id)}>Dismiss</Button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
      <CommandPalette
        waitingKeys={roster.waitingKeys}
        mode={palette}
        compact={compact}
        onClose={() => setPalette(null)}
        onOpenPane={openPane}
        onSwitchView={switchView}
        onOpenConnection={OPERATOR ? undefined : () => setConnectionOpen(true)}
        showCatalog={!OPERATOR}
        onOpenNewTerminal={openNew}
        onOpenDiagnostics={() => setDiagnosticsOpen(true)}
        onToggleExplorer={toggleExplorer}
      />
      {OPERATOR ? <form ref={logout} method="post" action="/__operator/logout" hidden /> : <ConnectionDialog open={connectionOpen} onOpenChange={setConnectionOpen} />}
      <NewTerminalDialog open={newTermOpen} onOpenChange={setNewTermOpen} onCreated={() => setView("workspaces")} />
      <DiagnosticsDialog open={diagnosticsOpen} onOpenChange={setDiagnosticsOpen} />
    </div>
  );
}
