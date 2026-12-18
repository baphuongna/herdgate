"use client";

/*
 * The Sketch-A application shell (ticket 01, K10–K12): one forked `screens/app-shell` frame around
 * every view. Owns the left sidebar (`Needs you · N`, Machine → Space → Pane tree, Activity /
 * Settings footer, and real Language + Theme preferences menu), ⌘K command menu populated from
 * herdview's panes/machines/actions, the collapsible right Agent panel on Workbench (hidden for
 * plain shells), the phone bottom bar, global keys, New… dialog, deep-link chooser, away notice,
 * and the view-level error boundary.
 */
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useBoardRows } from "@/components/agents/useBoardRows";
import { toast } from "@/components/kit";
import { isAgentPane } from "@/components/workbench/AgentSidePanel";
import { RightSidePanel } from "@/components/workbench/RightSidePanel";
import { useLayerHistory, useBackLayer, THEME_KEY, themeOf, paneLink } from "@/lib/client/back-layers";
import { hosts, useHost, useSecondary, useSession, type HostId } from "@/lib/client/hosts";
import { WAKE_LOCK_PREF } from "@/lib/client/input-mode";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import type { NewView } from "@/lib/client/new-dialog-model";
import { usePhone } from "@/lib/client/use-phone";
import { useSessionGuard } from "@/lib/client/use-session-guard";
import { useUsableHeight } from "@/lib/client/use-usable-height";
import { holdWakeLock, interactionClock, wakeWanted } from "@/lib/client/wake-lock";
import { useWorkbenchDock, workbenchDock, type RightSidebarTab } from "@/lib/client/workbench-dock";
import { useLang, useT } from "@/lib/i18n";
import {
  AppShell,
  ComputerIcon,
  Icon,
  Moon02Icon,
  PaintBoardIcon,
  PlusSignIcon,
  SettingsIcon,
  Sun03Icon,
  TranslateIcon,
} from "@/screens/app-shell";
import { useSubagents } from "@/ui/agents/useSubagents";
import { useNotifier } from "@/ui/useNotifier";
import { usePush } from "@/ui/usePush";
import { usePresence } from "@/ui/usePresence";
import { langSettled, langSettledOnServer, subscribeLangReady } from "@/ui/route/lang-ready";
import { switchLang } from "@/ui/settings/lang-switch";
import { paintChrome, usePrefState } from "@/ui/settings/shared";
import { AwayNotice } from "./AwayNotice";
import { afterLayerClosed } from "./after-layer";
import { DeepLinkChooser } from "./DeepLinkChooser";
import { ExpiryBanner } from "./ExpiryBanner";
import { NewDialog } from "./NewDialog";
import { ShellChromeContext, type ShellChromeValue } from "./shell-chrome";
import { ShellSidebarContent, ShellSidebarFooter } from "./ShellSidebar";
import { EXPLORER_OPEN_KEY, useShellKeys, useShellPaletteSources } from "./shell-state";
import { viewPathOf } from "./shell-model";
import { useShellCommands } from "./useShellCommands";
import { ViewErrorBoundary } from "./ViewErrorBoundary";

export { EXPLORER_OPEN_KEY };

const PANEL_OPEN_KEY = "s1.agentPanelOpen";

/** Thrown only when the ⌘K test action asks to exercise the error boundary. */
function Bomb(): never {
  throw new Error("Test error thrown by the palette");
}

const NEW_VIEW: Readonly<Record<string, NewView>> = {
  "/w": "workbench",
  "/needs-you": "agents",
  "/agents": "agents",
  "/machines": "machines",
  "/activity": "insights",
  "/insights": "insights",
  "/catalog": "catalog",
};

export function ShellFrame({ children }: { children: ReactNode }) {
  const { t } = useT();
  const lang = useLang();
  const ready = useSyncExternalStore(subscribeLangReady, langSettled, langSettledOnServer);
  const pathname = usePathname();
  const router = useRouter();
  const phone = usePhone();
  const current = viewPathOf(pathname);
  const session = useHost();
  const state = useSession();
  const board = useBoardRows();
  const [themePref, setThemePref] = usePrefState<string>(THEME_KEY, "dark");

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const dock = useWorkbenchDock();
  const secondary = useSecondary();
  const prevSecondary = useRef(secondary);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [boom, setBoom] = useState(false);

  // Restore saved sidebar & right panel states after mount (static HTML cannot read localStorage).
  useEffect(() => {
    setSidebarCollapsed(!getPref(EXPLORER_OPEN_KEY, true));
    workbenchDock.setRightOpen(phone ? false : getPref(PANEL_OPEN_KEY, true));
  }, [phone]);

  // Auto-collapse right sidebar when two-host split opens on narrow desktops (< 1600 px) to keep both terminals wide.
  useEffect(() => {
    const openedSplit = prevSecondary.current === null && secondary !== null;
    prevSecondary.current = secondary;
    if (openedSplit && typeof window !== "undefined" && window.innerWidth < 1600) {
      workbenchDock.setRightOpen(false);
    }
  }, [secondary]);

  const onCollapsedChange = useCallback((next: boolean) => {
    setSidebarCollapsed(next);
    if (window.innerWidth > 900) setPref(EXPLORER_OPEN_KEY, !next);
  }, []);

  const setPanelOpen = useCallback((next: boolean) => {
    workbenchDock.setRightOpen(next);
    if (!phone && window.innerWidth > 900 && workbenchDock.getSnapshot().rightTab === "agent") {
      setPref(PANEL_OPEN_KEY, next);
    }
  }, [phone]);

  const closePanelByUser = useCallback(() => {
    setPanelOpen(false);
  }, [setPanelOpen]);

  const toggleSidebar = useCallback(() => {
    if (phone) {
      setDrawerOpen((open) => !open);
      return;
    }
    setSidebarCollapsed((was) => {
      const next = !was;
      setPref(EXPLORER_OPEN_KEY, !next);
      return next;
    });
  }, [phone]);

  const togglePanel = useCallback(() => {
    const snap = workbenchDock.getSnapshot();
    if (snap.rightOpen && snap.rightTab === "agent") {
      setPanelOpen(false);
    } else {
      workbenchDock.openRight("agent");
      if (!phone && window.innerWidth > 900) setPref(PANEL_OPEN_KEY, true);
    }
  }, [phone, setPanelOpen]);
  /** usage-quota 04: on a pane with neither an agent nor a workspace the toggle opens the Usage tab (the only one). */
  const toggleUsageOnly = useCallback(() => {
    const snap = workbenchDock.getSnapshot();
    if (snap.rightOpen && snap.rightTab === "usage") setPanelOpen(false);
    else workbenchDock.openRight("usage");
  }, [setPanelOpen]);

  const openRightTab = useCallback((tab: RightSidebarTab) => {
    workbenchDock.openRight(tab);
  }, []);

  const toggleRightTab = useCallback((tab: RightSidebarTab) => {
    workbenchDock.toggleRight(tab);
  }, []);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const openNew = useCallback(() => setNewOpen(true), []);
  const throwTest = useCallback(() => setBoom(true), []);

  useShellPaletteSources(toggleSidebar, throwTest);
  useShellKeys(openPalette, toggleSidebar);
  useBackLayer(paletteOpen, closePalette, "palette");
  useBackLayer(drawerOpen, closeDrawer, "drawer");
  // learn-orca-paseo-4 ticket 03: one layer at a time — New over the drawer closes the drawer; Back closes
  // exactly one layer before it leaves the page
  useBackLayer(newOpen, () => setNewOpen(false), "new");
  useLayerHistory();

  const commands = useShellCommands(paletteOpen);

  // Right Agent panel is available for agent panes; Files & Git side panels work for any pane with a workspace.
  const selected = useMemo(
    () => (current === "/w" && state.selected ? state.terminals.find((item) => item.key === state.selected) ?? null : null),
    [current, state.selected, state.terminals],
  );
  const selectedMeta = selected ? state.metaByKey[selected.key] : undefined;
  const subagents = useSubagents(current === "/w" && state.status === "online" && selected?.backend === "tui");
  const workers = subagents.load.phase === "ready" ? subagents.load.list.workers : [];
  const agentAvailable = ready && current === "/w" && isAgentPane(selected, selectedMeta, workers);
  const toolsAvailable = ready && current === "/w" && Boolean(selected && selected.workspaceId);
  // usage-quota 04: the Usage tab needs a pane and nothing else — a person on a terminal pane still wants to know
  // what the agents on this machine have left. The panel is offered for every pane; on a pane with neither an agent
  // nor a workspace it stays closed until the header's toggle opens it on Usage (no 280 px taken unasked).
  const usageOnly = Boolean(selected) && !agentAvailable && !toolsAvailable;
  const rightPanelEligible = Boolean(selected);
  const panelAvailable = Boolean(selected);
  const panelOpen = dock.rightOpen && (agentAvailable || toolsAvailable || dock.rightTab === "usage");
  const selectedSince = useMemo(() => {
    if (!selected) return undefined;
    return board.entries.find((entry) => entry.hostId === session.id && entry.terminal.key === selected.key)?.row.since;
  }, [board.entries, session.id, selected]);

  const activeTheme = themeOf(themePref);
  const pickTheme = useCallback((next: "system" | "light" | "dark") => {
    setThemePref(next);
    paintChrome();
  }, [setThemePref]);

  const userMenu = useMemo(
    () => [
      {
        label: t("shell.language"),
        icon: TranslateIcon,
        submenu: [
          { label: t("shell.langEn"), checked: lang === "en", onSelect: () => { void switchLang("en", t, (message) => toast({ tone: "danger", message })); } },
          { label: t("shell.langVi"), checked: lang === "vi", onSelect: () => { void switchLang("vi", t, (message) => toast({ tone: "danger", message })); } },
        ],
      },
      {
        label: t("shell.appearance"),
        icon: PaintBoardIcon,
        submenu: [
          { label: t("theme.system"), icon: ComputerIcon, checked: activeTheme === "system", onSelect: () => pickTheme("system") },
          { label: t("theme.light"), icon: Sun03Icon, checked: activeTheme === "light", onSelect: () => pickTheme("light") },
          { label: t("theme.dark"), icon: Moon02Icon, checked: activeTheme === "dark", onSelect: () => pickTheme("dark") },
        ],
      },
      {
        label: t("settings.title"),
        icon: SettingsIcon,
        divider: true,
        onSelect: () => {
          afterLayerClosed(() => router.push("/settings"));
          closeDrawer();
        },
      },
    ],
    [t, lang, activeTheme, pickTheme, router, closeDrawer],
  );

  const chromeValue = useMemo<ShellChromeValue>(
    () => ({
      phone,
      sidebarCollapsed,
      toggleSidebar,
      openDrawer,
      panelAvailable,
      panelOpen: rightPanelEligible && panelOpen,
      rightTab: dock.rightTab,
      togglePanel: usageOnly ? toggleUsageOnly : togglePanel,
      usageOnly,
      openRightTab,
      toggleRightTab,
      closeRightPanel: closePanelByUser,
      openPalette,
      openNew,
    }),
    [
      phone,
      sidebarCollapsed,
      toggleSidebar,
      openDrawer,
      panelAvailable,
      rightPanelEligible,
      panelOpen,
      dock.rightTab,
      togglePanel,
      toggleUsageOnly,
      usageOnly,
      openRightTab,
      toggleRightTab,
      closePanelByUser,
      openPalette,
      openNew,
    ],
  );

  const rightPanel = rightPanelEligible && selected ? (
    <RightSidePanel
      tab={dock.rightTab}
      agentAvailable={agentAvailable}
      toolsAvailable={toolsAvailable}
      phone={phone}
      terminal={selected}
      meta={selectedMeta}
      sinceMs={selectedSince}
      onSelectTab={(nextTab) => workbenchDock.setRightTab(nextTab)}
      onClose={closePanelByUser}
    />
  ) : undefined;
  // Ticket 12: on a phone the frame follows the visual viewport, so the soft keyboard lifts the composer.
  const frameRef = useRef<HTMLDivElement>(null);
  useUsableHeight(frameRef, phone);
  // Ticket 14: an expired operator session sends the tab to the sign-in page.
  useSessionGuard();
  // Ticket 19: deliver fleet alerts (OS notifications + chime respecting quiet hours and mute prefs).
  const openNotifiedPane = useCallback((key: string) => {
    session.select(key);
    router.push(`/w${paneLink({ host: session.id, key })}`);
  }, [router, session]);
  const openNotifiedPaneAt = useCallback((hostId: HostId, key: string) => {
    const target = hosts.get(hostId);
    if (!target) return;
    if (hosts.active.id !== hostId) hosts.setActive(hostId);
    target.select(key);
    router.push(`/w${paneLink({ host: hostId, key })}`);
  }, [router]);
  useNotifier({ chimeHere: current !== "/needs-you", onOpenPane: openNotifiedPane, onOpenPaneAt: openNotifiedPaneAt });
  // learn-orca-paseo-3 ticket 02: the same door for a clicked push; the device is subscribed on the host in view.
  usePush({ session, onOpenPaneAt: openNotifiedPaneAt });
  // learn-orca-paseo-3 ticket 03: the page says it is here, so the server can decide who is told
  usePresence(session);
  // Ticket 19: hold a screen wake lock while actively using a Workbench terminal (releases after 5 min idle).
  useEffect(() => {
    if (current !== "/w") return;
    const clock = interactionClock();
    const note = (): void => clock.note();
    note();
    window.addEventListener("pointerdown", note, { passive: true });
    window.addEventListener("keydown", note, { passive: true });
    const onVisibleChange = (listener: () => void): (() => void) => {
      document.addEventListener("visibilitychange", listener);
      return () => document.removeEventListener("visibilitychange", listener);
    };
    const onWantedChange = (listener: () => void): (() => void) => {
      const offClock = clock.subscribe(listener);
      const offPrefs = subscribePrefs(listener);
      return () => { offClock(); offPrefs(); };
    };
    const release = holdWakeLock(
      onVisibleChange,
      () => document.visibilityState === "visible" && wakeWanted(clock.last(), Date.now(), getPref<boolean>(WAKE_LOCK_PREF, true)),
      globalThis.navigator?.wakeLock,
      onWantedChange,
    );
    return () => {
      window.removeEventListener("pointerdown", note);
      window.removeEventListener("keydown", note);
      release();
    };
  }, [current]);
  const waitingCount = useMemo(
    () => board.entries.filter((entry) => entry.waiting && entry.openable).length,
    [board.entries],
  );

  return (
    <ShellChromeContext.Provider value={chromeValue}>
      <div
        ref={frameRef}
        data-testid={TESTID.shell.frame}
        data-frame="app-shell"
        data-waiting={waitingCount}
        className="flex h-[var(--hv-usable-height,100dvh)] min-h-0 flex-col bg-(--aui-page) text-(--aui-text)"
      >
        {ready && <ExpiryBanner />}
        <div className="min-h-0 flex-1">
          <AppShell
            layout="flat"
            workspace="herdgate"
            workspaceMenu={false}
            workspaceAction={
              ready ? (
                <button
                  type="button"
                  data-testid={TESTID.shell.newOpen}
                  aria-label={t("palette.new")}
                  title={t("palette.new")}
                  onClick={openNew}
                  className="ui-as-icon-btn"
                >
                  <Icon icon={PlusSignIcon} size={15} />
                </button>
              ) : null
            }
            user={{ name: ready ? t("shell.preferences") : "" }}
            userMenu={ready ? userMenu : false}
            sideCards={false}
            header={false}
            sidebarWidth={{ default: 264, min: 220, max: 360 }}
            panelWidth={{ default: 340, min: 280, max: 460 }}
            collapsed={sidebarCollapsed}
            onCollapsedChange={onCollapsedChange}
            drawerOpen={drawerOpen}
            onDrawerOpenChange={setDrawerOpen}
            searchPlaceholder={ready ? t("shell.jumpPlaceholder") : ""}
            searchTestId={TESTID.shell.paletteOpen}
            commands={commands.groups}
            onRunCommand={commands.run}
            commandPlaceholder={ready ? t("shell.palettePlaceholder") : ""}
            commandOpen={paletteOpen}
            onCommandOpenChange={setPaletteOpen}
            commandTestId={TESTID.shell.palette}
            sidebarContent={ready ? <ShellSidebarContent onNavigate={closeDrawer} showing={!phone || drawerOpen} /> : null}
            sidebarFooter={ready ? <ShellSidebarFooter onNavigate={closeDrawer} showing={!phone || drawerOpen} /> : null}
            panel={rightPanel}
            panelTitle={ready ? t("workbench.agentPanel") : ""}
            panelHeader={false}
            panelOpen={panelOpen}
            onPanelOpenChange={setPanelOpen}
            defaultPanelOpen={!phone}
            hideFloatingButtons={phone || current === "/w"}
          >
            <div data-testid={TESTID.shell.content} className="shell-content flex min-h-0 flex-1 flex-col">
              <ViewErrorBoundary view={current} onReset={() => setBoom(false)}>
                {boom ? <Bomb /> : children}
              </ViewErrorBoundary>
            </div>
          </AppShell>
        </div>

        {ready && (
          <>
            {/* Ticket 12: mounted only while open and keyed by host + view, so one open's form state cannot outlive it. */}
            {newOpen ? (
              <NewDialog
                key={`${session.id}:${NEW_VIEW[current] ?? "workbench"}`}
                view={NEW_VIEW[current] ?? "workbench"}
                onClose={() => setNewOpen(false)}
              />
            ) : null}
            <DeepLinkChooser />
            <AwayNotice />
          </>
        )}
      </div>
    </ShellChromeContext.Provider>
  );
}
