import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Activity, Bell, BookOpen, Bot, ChevronDown, DoorOpen, FolderTree, GitFork, Lightbulb, MoreHorizontal, PanelBottomClose, PanelBottomOpen, Plug, Plus, RefreshCw, Search, Settings as SettingsIcon, Sparkles, Terminal as TerminalIcon, Server } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Dialog } from "@tavrix/components/dialog/index";
import "@tavrix/components/dialog/index.css";
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu/index";
import "@tavrix/components/dropdown-menu/index.css";
import { Kbd } from "@tavrix/components/kbd/index";
import "@tavrix/components/kbd/index.css";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@tavrix/components/resizable/index";
import "@tavrix/components/resizable/index.css";
import { SegmentedControl } from "@tavrix/components/segmented-control/index";
import "@tavrix/components/segmented-control/index.css";
import { useNotifier } from "@/components/useNotifier";
import { CommandPalette, type AppView, type PaletteMode } from "@/components/CommandPalette";
import { defaultUrl } from "@/components/ConnectionDialog";
import { DialogHostProvider, useDialogHost } from "@/components/DialogHost";
import { SetupGuideDialog, guidePending } from "@/components/SetupGuide";
import { TerminalPane } from "@/components/TerminalPane";
import { TipsPanel } from "@/components/TipsPanel";
import { MachineExplorer } from "@/components/explorer/MachineExplorer";
import { useFleetStates } from "@/components/explorer/useMachineSources";
import { StatusBar, statusBarPref, toggleStatusBar } from "@/components/workbench-ops/StatusBar";
import { backendOnline, opAvailable } from "@/components/workbench/availability";
import "@/components/workbench/workbench.css";
import { displayTitle } from "@/lib/model";
import { HostProvider, hosts, useHost, useHosts, useHostState, useSession, type HostId, hostLabelOf } from "@/lib/client/hosts";
import { bootFleet, syncFleet } from "@/lib/client/fleet-boot";
import { adoptMachineCredentials } from "@/lib/client/credential-sync";
import { HostMenu, Notices, Sheet, toast, Toaster, ViewSkeleton, type HostMenuItem } from "@/components/kit";
import { formatRoute, parseRoute, sameRoute } from "@/lib/client/route";
import { AwaySummary } from "@/components/feedback/AwaySummary";
import { ExpiryBanner } from "@/components/feedback/ExpiryBanner";
import { notifyError, setToastSink } from "./lib/client/notify.ts";
import { useAwaySummary } from "./lib/client/use-away-summary.ts";
import { expiryView, publishShareWindow, readShareExpiry, shareExpired, SESSION_POLL_MS, type ShareExpiry } from "./lib/client/session-expiry.ts";
import "@/styles/kit.css";
import "@/styles/s3c.css";
import { defaultKind, type NewKind } from "@/lib/client/new-defaults";
import { buildRoster } from "@/lib/client/roster";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { TIPS_KEY, settingsLink, type LegacySettingsSection, type SettingsSection } from "@/lib/client/back-layers";
import { useT } from "./lib/i18n.ts";
import { COMPACT_QUERY } from "@/lib/client/breakpoints";
import { BackLayers, explorerSize, type SettingsRouteApi } from "@/components/BackLayers";
import { ChatDock } from "@/components/chat/ChatDock";
import { usePhone } from "@/lib/client/use-phone";
import { AGENTS_VIEW_PREF, readAgentsView } from "@/lib/client/s7-prefs";

const AgentsView = lazy(() => import("@/components/AgentsView").then((m) => ({ default: m.AgentsView })));
const InsightsView = lazy(() => import("@/components/insights/InsightsView").then((m) => ({ default: m.InsightsView })));
const CatalogView = lazy(() => import("@/components/CatalogView").then((m) => ({ default: m.CatalogView })));
// O8-3c: a route, not the first screen — its own chunk, under the same Suspense as the other views.
const MachinesView = lazy(() => import("@/components/MachinesView").then((m) => ({ default: m.MachinesView })));
const PHONE = COMPACT_QUERY;

/** "wss://gate-01.lan:7480/hv" → "gate-01.lan"; anything unparsable is shown as given. */
function hostLabel(url: string | null | undefined): string {
  if (!url) return "Herdview";
  try {
    return new URL(url).hostname || url;
  } catch {
    return url;
  }
}

/** Below this share of the keyboard-less height, a focused field means a soft keyboard is up. */
const KEYBOARD_SHARE = 0.8;

function isTextEntry(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable || element instanceof HTMLTextAreaElement) return true;
  return element instanceof HTMLInputElement && !["button", "checkbox", "radio", "range", "submit", "reset", "file", "color"].includes(element.type);
}

export function App() {
  // Đợt 5: one session per host; `session` follows the host on screen, `fleet` is every host.
  const session = useHost();
  const fleet = useHosts();
  const state = useSession();
  const fleetStates = useFleetStates();
  const { t } = useT();
  // §13.3: the hash is the route — Back, refresh and a shared link land on the same view.
  const [view, setView] = useState<AppView>(() => {
    const route = parseRoute(location.hash);
    return route?.view ?? "workspaces";
  });
  const [machineId, setMachineId] = useState<string | undefined>(() => parseRoute(location.hash)?.machineId);
  // Đợt 5: each host keeps its own drafts; the dock and the frame on screen read the active host's.
  const drafts = fleet.active.drafts;
  const activeName = hostLabelOf(fleet.active, t("explorer4.localHost"));
  const logout = useRef<HTMLFormElement>(null);
  const expiredRef = useRef(false);
  const switchView = (next: AppView) => {
    // A view tab opens the view's top: Machines is the list, not the last machine page.
    setMachineId(undefined);
    setView(next);
  };
  const [compact, setCompact] = useState(() => window.matchMedia(PHONE).matches);
  // D04 (05/12/2026): the phone frame (≤ 560 px) is where the header draws its 44 px band and the ⋯ menu
  // carries what the band has no room for; `compact` (< 768 px) is where views live in that menu.
  const phone = usePhone();
  const agentsViewPref = useSyncExternalStore(subscribePrefs, readAgentsView, readAgentsView);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [explorerOpen, setExplorerOpen] = useState(false);
  // Blueprint §14 A1: Diagnostics, Connection and New terminal live in one host — one open at a time.
  const dialogs = useDialogHost();
  // Settings opens through its route (one history entry: the layer's own), never by writing `#settings`
  // into the address bar, which would leave a second entry for Back to land on and reopen the page.
  const settingsRoute = useRef<SettingsRouteApi | null>(null);
  const handSettingsRoute = useCallback((api: SettingsRouteApi) => { settingsRoute.current = api; }, []);
  const openSettings = (section: SettingsSection | LegacySettingsSection | null = null) => {
    if (settingsRoute.current) settingsRoute.current.openSettings(section);
    else location.hash = settingsLink(section);
  };
  // S3e (§8.10): the guide opens itself once per device after the first hello; ⋯ reopens it, and
  // Done (not Skip) hands over to the Tips panel the first time too.
  const [guideOpen, setGuideOpen] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [palette, setPalette] = useState<PaletteMode | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLButtonElement>(null);
  const workbench = useRef<HTMLElement>(null);
  const focusView = useRef(false);

  useEffect(() => {
    // Đợt 5: the local bridge and every saved host, all connected at once; the saved list is kept in
    // step with this tab's writes and other tabs' storage events (a pairing, a Forget).
    const offline = new URLSearchParams(location.search).has("offline");
    bootFleet({ offline });
    const sync = (): void => syncFleet();
    const unsubscribe = subscribePrefs(sync);
    window.addEventListener("storage", sync);
    sync();
    // §14.O.3: a page served with a device store takes over the machine's remembered pairings; the
    // fleet then follows the saved list again (hosts.syncSaved adds what this browser did not have).
    if (!offline) void adoptMachineCredentials().then((adopted) => { if (adopted) sync(); });
    return () => {
      unsubscribe();
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia(PHONE);
    const onChange = () => {
      setCompact(media.matches);
      if (!media.matches) setExplorerOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // S3c: the compact toast must clear the actual composer/key row, whose height changes with
  // input controls and errors. The toaster is a sibling of the pane, so publish on the shell.
  useEffect(() => {
    const shell = root.current;
    if (!shell) return;
    let targets: Element[] = [];
    const measure = () => {
      const tops = targets.filter((el) => el.getClientRects().length > 0)
        .map((el) => el.getBoundingClientRect().top);
      const clearance = tops.length ? Math.max(0, window.innerHeight - Math.min(...tops)) : 0;
      shell.style.setProperty("--hv-bottom-stack", `${Math.ceil(clearance)}px`);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(shell);
    const bind = () => {
      const next = [...shell.querySelectorAll(".hv-terminal-composer, .hv-keybar")];
      if (next.length !== targets.length || next.some((el, i) => el !== targets[i])) {
        targets.forEach((el) => resize.unobserve(el));
        targets = next;
        targets.forEach((el) => resize.observe(el));
      }
      measure();
    };
    const mutations = new MutationObserver((records) => {
      const containsInput = (node: Node) => node instanceof Element &&
        (node.matches(".hv-terminal-composer, .hv-keybar") || !!node.querySelector(".hv-terminal-composer, .hv-keybar"));
      if (records.some((record) => [...record.addedNodes, ...record.removedNodes].some(containsInput))) bind();
    });
    mutations.observe(shell, { childList: true, subtree: true });
    window.addEventListener("resize", measure);
    bind();
    return () => {
      mutations.disconnect();
      resize.disconnect();
      window.removeEventListener("resize", measure);
      shell.style.removeProperty("--hv-bottom-stack");
    };
  }, []);

  // S3c: one toast sink for the whole app — every reporter pushes through notify.ts.
  useEffect(() => {
    setToastSink((next) => { toast(next); });
    return () => setToastSink(null);
  }, []);

  // S3c: a drop or a re-dial is the one connection change every surface hears out loud; the
  // 10 s dedupe in notify.ts keeps a flapping line from becoming a toast each way.
  const lastStatus = useRef(state.status);
  useEffect(() => {
    const prev = lastStatus.current;
    lastStatus.current = state.status;
    if (state.status === prev) return;
    if (state.status === "reconnecting") notifyError(null, { what: "notify.reconnecting" });
    else if (state.status === "offline") notifyError(null, { what: "notify.offline" });
  }, [state.status]);

  // S3e (§8.10): the first hello on a device that has not seen the guide opens it — once per load,
  // never again on a reconnect. Only Done/Skip write the pref, so closing it any other way brings
  // it back on the next load (a closed guide is not a seen guide).
  const helloSeen = useRef(false);
  useEffect(() => {
    if (state.hello === null || helloSeen.current) return;
    helloSeen.current = true;
    if (guidePending()) setGuideOpen(true);
  }, [state.hello]);

  useEffect(() => {
    const el = root.current;
    const viewport = window.visualViewport;
    if (!compact || !el || !viewport) return;
    // A soft keyboard may shrink only the visual viewport. Don't relayout for pinch zoom.
    // The tallest height seen at this width is the keyboard-less frame; a field holding the focus
    // while the viewport is well below it means a keyboard is up, and the shell gives its own rows
    // (app header, tab strip) back to the pane so the composer and its Send stay on screen.
    let tallest = { width: viewport.width, height: viewport.height };
    const fit = () => {
      if (viewport.width !== tallest.width) tallest = { width: viewport.width, height: viewport.height };
      else if (viewport.height > tallest.height) tallest = { ...tallest, height: viewport.height };
      // Published on the shell and on <body>: the New… sheet is rendered by the dialog host beside the shell,
      // not under it, and both must see the same edge. <html> is not used: the palette's token reset
      // (back-layers.ts) clears `--hv-*` names there.
      for (const host of [el, document.body]) {
        if (viewport.scale === 1) host.style.setProperty("--hv-usable-height", `${viewport.height}px`);
        else host.style.removeProperty("--hv-usable-height");
      }
      const keyboard = viewport.scale === 1 && isTextEntry(document.activeElement)
        && viewport.height < tallest.height * KEYBOARD_SHARE;
      if (keyboard) el.dataset.keyboard = "1";
      else delete el.dataset.keyboard;
    };
    fit();
    viewport.addEventListener("resize", fit);
    // Focus moving out of the field (keyboard dismissed by Done, or a tap elsewhere) restores the rows.
    document.addEventListener("focusin", fit);
    document.addEventListener("focusout", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      document.removeEventListener("focusin", fit);
      document.removeEventListener("focusout", fit);
      el.style.removeProperty("--hv-usable-height");
      document.body.style.removeProperty("--hv-usable-height");
      delete el.dataset.keyboard;
    };
  }, [compact]);

  // Route ← hash: Back/Forward and a pasted link. Legacy `#pane=` / `#settings/` links are not
  // routes (parseRoute → null), so the view under a Settings layer stays as it was.
  useEffect(() => {
    const onHash = () => {
      const route = parseRoute(location.hash);
      if (route === null) return;
      setView(route.view);
      setMachineId(route.machineId);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Route → hash: one history entry per real move. pushState fires no hashchange, so no loop;
  // the first render never writes, so an incoming `#pane=` link is left for BackLayers to read.
  const routed = useRef(false);
  useEffect(() => {
    if (!routed.current) { routed.current = true; return; }
    if (location.hash.startsWith("#settings")) return;
    const next = { view, machineId: view === "machines" ? machineId : undefined };
    if (sameRoute(parseRoute(location.hash), next)) return;
    history.pushState(history.state, "", formatRoute(next));
  }, [view, machineId]);

  useEffect(() => {
    const openExplorer = (event: Event): void => {
      const id = (event as CustomEvent<unknown>).detail;
      if (typeof id !== "string" || !hosts.get(id)) return;
      hosts.setActive(id);
      setView("workspaces");
      if (compact) setExplorerOpen(true);
      else setSidebarOpen(true);
    };
    window.addEventListener("herdview:open-explorer", openExplorer);
    return () => window.removeEventListener("herdview:open-explorer", openExplorer);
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
      if (expiredRef.current) return;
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
      } else if (!event.shiftKey && (key === "1" || key === "2" || key === "3" || key === "4")) {
        event.preventDefault();
        setView(key === "1" ? "workspaces" : key === "2" ? "agents" : key === "3" ? "machines" : "insights");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [palette, toggleExplorer]);

  const { hello, status, terminals, selected, metaByKey } = state;
  const primary = terminals.find((t) => t.key === selected) ?? terminals[0];
  const backendName = primary?.backend === "hc" ? "herdr-core" : "Herdr TUI";
  const primaryTitle = primary ? displayTitle(primary, metaByKey[primary.key]) : t("nav.choosePane");
  const primaryContext = primary && (metaByKey[primary.key]?.workspaceLabel ?? backendName);
  const { machines, inventory } = state;
  // Đợt 5: the Agents view draws the whole fleet on one board until the user picks a host in its
  // toolbar; a card of the fleet's board opens on its own host. "Needs you" counts the whole fleet.
  const [agentsPick, setAgentsPick] = useState<HostId | "all">("all");
  // A picked host that left the fleet (forgotten, its record gone) is not a choice any more.
  const agentsValue = agentsPick === "all" || fleet.hosts.some((item) => item.id === agentsPick) ? agentsPick : fleet.active.id;
  const agentsHost = useMemo(() => fleet.hosts.find((item) => item.id === agentsValue) ?? fleet.active, [fleet, agentsValue]);
  const agentsState = useHostState(agentsHost);
  const roster = useMemo(() => buildRoster(agentsState), [agentsState]);
  const needsYou = useMemo(() => fleetStates.reduce((sum, item) => sum + buildRoster(item.state).waitingKeys.size, 0), [fleetStates]);
  // D04 (05/12/2026): the Explorer sheet's first section — every pane waiting for you, each opened on its own host.
  const needsRows = useMemo(() => fleetStates.flatMap(({ host, state: own }) => [...buildRoster(own).waitingKeys].flatMap((key) => {
    const terminal = own.terminals.find((item) => item.key === key);
    return terminal ? [{ host: host.id, key, title: displayTitle(terminal, own.metaByKey[key]), hostLabel: fleetStates.length > 1 ? hostLabelOf(host, t("explorer4.localHost")) : undefined }] : [];
  })), [fleetStates, t]);
  const agentsHosts = useMemo(() => fleetStates.length > 1 ? {
    value: agentsValue,
    onChange: setAgentsPick,
    hostId: agentsHost.id,
    options: [
      { value: "all", label: t("agents4.host.all"), count: needsYou || undefined },
      ...fleetStates.map(({ host, state }) => ({
        value: host.id,
        label: hostLabelOf(host, t("explorer4.localHost")),
        icon: <span className="hv-host-menu__dot" data-tone={state.status === "online" ? "online" : state.status === "idle" ? "offline" : "connecting"} aria-hidden="true" />,
        count: buildRoster(state).waitingKeys.size || undefined,
      })),
    ],
  } : undefined, [fleetStates, agentsValue, agentsHost.id, needsYou, t]);

  // S3c: the away summary — edges collected while the tab was hidden (use-away-summary.ts owns
  // the wiring; the lines come from away-summary.ts). Shown only when returning after > 5 min.
  // Đợt 5: one watch per host; a line names its host while several are connected.
  const awaySources = useMemo(() => fleetStates.map(({ host, state: own }) => ({
    id: host.id,
    label: fleetStates.length > 1 ? hostLabelOf(host, t("explorer4.localHost")) : undefined,
    snapshotAt: own.snapshotAt,
    inventory: own.inventory,
    terminals: own.terminals,
    metaByKey: own.metaByKey,
    notices: own.notices,
  })), [fleetStates, t]);
  const away = useAwaySummary(awaySources);

  // An authenticated share adds session controls, not a different app. The expiry belongs to
  // the current web origin, not to whichever terminal host the user connects to in the app.
  const [share, setShare] = useState<ShareExpiry>({ kind: "none" });
  const [sessionPoll, setSessionPoll] = useState<{ at: number; expiresAt: number } | null>(null);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    let stopped = false;
    let generation = 0;
    const poll = () => { const sequence = ++generation; void readShareExpiry().then((result) => {
      if (stopped || sequence !== generation || expiredRef.current) return;
      const at = Date.now();
      if (shareExpired(result, at)) { expiredRef.current = true; setLocked(true); }
      setShare(result);
      publishShareWindow(result);
      setSessionPoll((prior) => result.kind === "at" ? { at, expiresAt: result.at } : prior && { ...prior, at });
    }); };
    poll();
    const every = window.setInterval(poll, SESSION_POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => { stopped = true; window.clearInterval(every); document.removeEventListener("visibilitychange", poll); };
  }, []);
  useEffect(() => {
    if (!sessionPoll || locked) return;
    const remaining = sessionPoll.expiresAt - Date.now();
    if (remaining <= 0) { expiredRef.current = true; setLocked(true); return; }
    const timer = window.setTimeout(() => { expiredRef.current = true; setLocked(true); }, remaining);
    return () => window.clearTimeout(timer);
  }, [sessionPoll, locked]);
  const expiry = sessionPoll ? expiryView(sessionPoll.at, sessionPoll.expiresAt) : { phase: "off" as const, minutes: 0 };
  // Waiting panes are driven by the current snapshot in Agents, not retained as historical toasts.
  const notices = state.notices.filter((n) => !n.terminalKey);
  const canCreate = session.canAct && (backendOnline(state, "hc") || backendOnline(state, "tui"));
  const viewItems = [
    { value: "workspaces", label: "Workbench", icon: <TerminalIcon size={14} aria-hidden="true" /> },
    { value: "agents", label: "Agents", icon: <Bot size={14} aria-hidden="true" /> },
    // §5.3: Machines sits with the other views (key 3 already went there); on phones that puts it one ⋯ tap away.
    { value: "machines", label: t("machinesTitle"), icon: <Server size={14} aria-hidden="true" /> },
    { value: "insights", label: "Insights", icon: <Sparkles size={14} aria-hidden="true" /> },
    { value: "catalog", label: "Catalog", icon: <BookOpen size={14} aria-hidden="true" /> },
  ] satisfies { value: AppView; label: string; icon: ReactNode }[];
  // Focus the persistent trigger before a menu item opens another dialog.
  const fromMenu = (fn: () => void) => () => {
    more.current?.focus({ preventScroll: true });
    fn();
  };
  // S2e: every door opens the one "New…" dialog on the kind its context asks for (defaultKind).
  const openNew = () => {
    const focused = terminals.find((item) => item.key === selected && item.backend === "tui");
    dialogs.open({ kind: "newTerminal", terminalKind: defaultKind({
      view: view === "workspaces" ? "workbench" : view,
      spaces: state.workspaces.length,
      canSplit: !!focused && session.canAct && state.inventory.tui === "current"
        && opAvailable(state, "pane.split", session.canAct, "tui") === "ok",
      hcOnline: backendOnline(state, "hc"),
    }) });
  };
  // D04 (05/12/2026): below 768 px the Agents toolbar hides its Board/List/Subagents switch, so the ⋯
  // menu opens the view straight in one mode or the other by writing the view's own stored preference.
  const openAgents = (mode: "subagents" | "board"): void => {
    setPref(AGENTS_VIEW_PREF, mode);
    setView("agents");
  };
  const statusBarShown = useSyncExternalStore(subscribePrefs, () => statusBarPref() === "show", () => false);
  const menu: DropdownMenuItem[] = [
    ...(compact ? viewItems.flatMap(({ value, ...item }) => {
      const rows: DropdownMenuItem[] = value !== view ? [{ ...item, onSelect: () => setView(value) }] : [];
      // Subagents has its own fixed place after Agents: the switch that reached it on a desk is hidden here.
      if (value === "agents") {
        const back = view === "agents" && agentsViewPref === "subagents";
        rows.push(back
          ? { label: item.label, icon: item.icon, onSelect: () => openAgents("board") }
          : { label: t("agents5.view.subagents"), icon: <GitFork size={15} />, onSelect: () => openAgents("subagents") });
      }
      return rows;
    }) : []),
    {
      label: compact ? t("nav.openExplorer") : sidebarOpen && view === "workspaces" ? t("nav.hideExplorer") : t("nav.showExplorer"),
      icon: <FolderTree size={15} />,
      onSelect: fromMenu(toggleExplorer),
    },
    ...(canCreate ? [{ label: "New terminal or workspace…", icon: <Plus size={15} />, onSelect: fromMenu(openNew) }] : []),
    ...(compact ? [{ label: "Command palette…", icon: <Search size={15} />, onSelect: fromMenu(() => setPalette("commands")) }] : []),
    // Phone: Settings lives here instead of its own header button (BackLayers follows the hash).
    ...(compact ? [{ label: t("nav.settings"), icon: <SettingsIcon size={15} />, onSelect: () => openSettings() }] : []),
    // Phone (D04): the status bar's fold button left the header for this menu; the pill there already
    // names the scope, which was the one thing the folded chip could not say.
    ...(phone ? [{ label: t(statusBarShown ? "status.hide" : "status.show"), icon: statusBarShown ? <PanelBottomClose size={15} /> : <PanelBottomOpen size={15} />, checked: statusBarShown, type: "checkbox" as const, onSelect: toggleStatusBar }] : []),
    { label: "Refresh backends", icon: <RefreshCw size={15} />, disabled: status !== "online", onSelect: () => void session.refresh() },
    { label: t("setup.guide"), icon: <DoorOpen size={15} />, onSelect: fromMenu(() => setGuideOpen(true)) },
    { label: t("tips.title"), icon: <Lightbulb size={15} />, onSelect: fromMenu(() => setTipsOpen(true)) },
    { label: "Diagnostics…", icon: <Activity size={15} />, onSelect: fromMenu(() => dialogs.open({ kind: "diagnostics" })) },
    { label: status === "online" ? "Host connection…" : t("machines.pairHost"), icon: <Plug size={15} />, onSelect: fromMenu(() => dialogs.open({ kind: "connection" })) },
    ...(sessionPoll ? [
      { label: "Reload / sign in again", onSelect: () => location.reload() },
      { label: "Sign out", onSelect: () => logout.current?.requestSubmit() },
    ] : []),
  ];

  // The header's connection card (§13.3): the account-ish actions, one tap from anywhere. Đợt 5: the
  // connected hosts lead it — one tap moves the Workbench to another host without any reconnect.
  const otherHosts = fleetStates.filter((item) => item.host !== fleet.active);
  const hostItems: HostMenuItem[] = [
    ...(fleetStates.length > 1 ? [
      { id: "host:current", label: activeName, icon: <span className="hv-host-menu__dot" data-tone="online" aria-hidden="true" />, badge: t("shell4.host.onScreen"), onSelect: () => switchView("workspaces") },
      ...otherHosts.map((item): HostMenuItem => {
        const waiting = buildRoster(item.state).waitingKeys.size;
        const name = hostLabelOf(item.host, t("explorer4.localHost"));
        return {
          id: `host:${item.host.id}`, label: name,
          icon: <span className="hv-host-menu__dot" data-tone={item.state.status === "online" ? "online" : item.state.status === "idle" ? "offline" : "connecting"} aria-hidden="true" />,
          ...(waiting > 0 ? { badge: t("nav.needsYou", { n: waiting }) } : {}),
          onSelect: () => { item.host.show(item.state.selected); switchView("workspaces"); },
        };
      }),
    ] : []),
    { id: "connection", label: t("shell4.host.connection"), icon: <Plug size={15} />, onSelect: () => dialogs.open({ kind: "connection" }) },
    { id: "machines", label: t("machinesTitle"), icon: <Server size={15} />, onSelect: () => switchView("machines") },
    { id: "settings", label: t("nav.settings"), icon: <SettingsIcon size={15} />, onSelect: () => openSettings() },
    { id: "diagnostics", label: t("shell4.host.diagnostics"), icon: <Activity size={15} />, onSelect: () => dialogs.open({ kind: "diagnostics" }) },
    { id: "guide", label: t("setup.guide"), icon: <DoorOpen size={15} />, onSelect: () => setGuideOpen(true) },
    ...(sessionPoll ? [{ id: "signout", label: t("shell4.host.signOut"), icon: <DoorOpen size={15} />, onSelect: () => logout.current?.requestSubmit() }] : []),
  ];

  // D04 (ii): on a compact frame the host card's trigger is a short pill naming the scope of the
  // connection in use — the protocol's own word. An unknown scope is never read as `read` or `act`:
  // the pill then names the connection's state, and its description says the scope is not confirmed.
  // The title block under the pane's name says the same host by its name alone: the local host's
  // address would push the pane's own name off a phone line (the tooltip keeps the whole destination).
  const titleHost = fleet.active.name || (fleet.active.kind === "local" ? t("explorer4.localHost") : fleet.active.address);
  const scopeWord = hello?.scope === "act" || hello?.scope === "read" ? hello.scope : status === "online" ? "…" : t(`status.${status}`);
  const scopeLabel = hello?.scope === "act" ? t("shell5.scope.act") : hello?.scope === "read" ? t("shell5.scope.read") : t("shell5.scope.unknown");
  const hostMenu = (
    <HostMenu
      testId="hv-host-menu"
      compact={compact}
      word={compact ? scopeWord : undefined}
      wordLabel={scopeLabel}
      name={activeName}
      detail={fleetStates.length > 1
        ? t("shell4.host.fleet", { n: fleetStates.length, online: fleetStates.filter((item) => item.state.status === "online").length })
        : t(status === "online" ? "shell4.host.online" : status === "offline" || status === "idle" ? "shell4.host.offline" : "shell4.host.connecting", { url: hostLabel(state.url) })}
      tone={status === "online" ? "online" : status === "offline" || status === "idle" ? "offline" : "connecting"}
      label={t("shell4.host.menu")}
      items={hostItems}
    />
  );

  // The Explorer's door on a small frame: the kit's bottom Sheet on a phone, the centered dialog elsewhere.
  const ExplorerSurface = phone ? Sheet : Dialog;

  // Explorer → machine detail page (#/machines/<id>); "+ Add machine" is the connection dialog.
  const openMachine = (id: string) => {
    setMachineId(id);
    setView("machines");
  };
  const addMachine = () => dialogs.open({ kind: "connection" });

  const landOnPane = (): void => {
    if (view !== "workspaces" && !palette) focusView.current = true;
    setView("workspaces");
  };
  const openPane = (key: string) => {
    if (!session.terminal(key)) return;
    session.show(key);
    landOnPane();
  };
  // Đợt 5: a pane of any host in the fleet — that host comes on screen with it.
  const openPaneAt = (host: HostId, key: string) => {
    const target = hosts.get(host);
    if (!target?.terminal(key)) return;
    target.show(key);
    landOnPane();
  };
  // Đợt 5: the Agents view's fleet board — every host's rows; a card's action opens the pane on its own
  // host, with the same "unconfirmed" word the one-host board gives when the snapshot moved under it.
  const agentsFleet = fleetStates.length > 1 && agentsValue === "all" ? {
    hosts: fleetStates,
    onOpenAt: (hostId: string, key: string) => {
      const target = hosts.get(hostId);
      if (!target) return;
      const live = target.state;
      if (live.status === "online" && buildRoster(live).openableKeys.has(key)) openPaneAt(hostId, key);
      else target.notify({ badge: t("nav.needsYouLabel"), title: t("agents4.open.unconfirmed"),
        text: live.status !== "online" ? t("agents4.open.connectionChanged") : t("agents4.open.noLongerWaiting") });
    },
  } : undefined;
  // App-wide OS notifications and chime (Settings → Notifications); the Agents view chimes itself.
  useNotifier({ chimeHere: view !== "agents", onOpenPane: openPane, onOpenPaneAt: openPaneAt });

  if (locked) return <div role="alert" data-testid="session-expired" style={{ position: "fixed", inset: 0, zIndex: 2147483647, display: "grid", placeItems: "center", background: "var(--aui-bg, #111)", color: "var(--aui-fg, #fff)", padding: "2rem", textAlign: "center" }}>{t("session.expired")}</div>;

  return (
    <DialogHostProvider host={dialogs} onSwitchView={switchView} onCreated={() => setView("workspaces")}>
    <div ref={root} className="hv-workbench-shell" data-compact={compact || undefined} data-frame={getPref("ux.frame", "44")}>
      <header className="hv-workbench-header">
        <div className="flex min-w-0 items-center gap-2">
          {/* S9: with the Explorer sidebar hidden on a wide frame the phone's picker takes the brand's
              place — the same button, the same pane list — so a pane stays one press away. */}
          {view === "workspaces" && (compact || !sidebarOpen) ? (
            <button
              ref={picker}
              type="button"
              className="hv-pane-picker"
              aria-haspopup="dialog"
              aria-label={t("nav.switchPane", { pane: primaryTitle })}
              // D04: the block reads host · pane (the scope sits in the pill beside it); the whole destination, untruncated, is its tooltip.
              title={[primaryTitle, titleHost, primaryContext].filter(Boolean).join(" · ")}
              data-testid="hv-pane-picker"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setPalette("panes");
              }}
            >
              <TerminalIcon size={16} className="shrink-0 text-(--aui-primary)" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate leading-tight font-semibold">{primaryTitle}</span>
                {primaryContext && <span className="block truncate text-[11px] leading-tight text-(--aui-muted)" data-testid="hv-pane-picker-host">{compact ? [titleHost, primaryContext].filter(Boolean).join(" · ") : primaryContext}</span>}
              </span>
              <ChevronDown size={14} className="shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <span className="flex min-w-0 items-center gap-2 whitespace-nowrap text-sm font-semibold tracking-tight">
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-(--aui-radius-sm) bg-(--aui-primary)/18 text-(--aui-primary)">
                <TerminalIcon size={14} aria-hidden="true" />
              </span>
              <span className="truncate">{compact ? viewItems.find((item) => item.value === view)?.label ?? "Herdview" : "Herdview"}</span>
            </span>
          )}
          {!compact && (
            <SegmentedControl<AppView>
              aria-label="Primary view"
              size="sm"
              variant="tray"
              options={viewItems}
              value={view}
              onChange={switchView}
            />
          )}
          {/* D04 (ii): on a compact frame the scope pill stands right after the title block it qualifies. */}
          {compact && hostMenu}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {needsYou > 0 && (
            <button
              type="button"
              className="hv-header-pill"
              aria-label={t("nav.needsYou", { n: needsYou })}
              title={t("nav.needsYou", { n: needsYou })}
              onClick={() => {
                if (view === "agents") workbench.current?.focus({ preventScroll: true });
                else { focusView.current = true; setView("agents"); }
              }}
            >
              <span className="hv-header-pill__dot" aria-hidden="true" />
              <span className="hv-header-pill__text">{t("nav.needsYouLabel")} </span>
              <span className="hv-header-pill__count">{needsYou}</span>
            </button>
          )}
          {notices.length > 0 && (
            <button
              type="button"
              className="hv-header-action"
              aria-label={t("notices.open", { n: notices.length })}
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
          {(status === "offline" || status === "idle") && !compact && (
            <Button variant="primary" size="sm" icon={<Plug size={14} />} onClick={() => dialogs.open({ kind: "connection" })}>Connect</Button>
          )}
          {!compact && hostMenu}
          <BackLayers onRoute={handSettingsRoute} />
          <span id="hv-landscape-pane-actions" />
          <span id="hv-landscape-session" />
          {/* D04: a phone header has no room for the status fold; its toggle is a ⋯ menu item there. */}
          {!phone && <span id="hv-landscape-status" />}
          <DropdownMenu
            align="end"
            aria-label="Herdview menu"
            items={menu}
            menuClassName="hv-menu"
            trigger={({ triggerProps }) => (
              <button {...triggerProps} ref={more} type="button" className="hv-header-action" aria-label="Herdview menu">
                <MoreHorizontal size={19} aria-hidden="true" />
              </button>
            )}
          />
        </div>
      </header>

      <main ref={workbench} tabIndex={-1} className="flex min-h-0 min-w-0 flex-col overflow-hidden outline-none">
        {/* 10/12 W1: the fallback carries the shape of the view that is loading, named for screen readers. */}
        <Suspense fallback={<ViewSkeleton view={view} label={viewItems.find((item) => item.value === view)?.label ?? "Herdview"} />}>
          {view === "workspaces" ? (
            <ResizablePanelGroup direction="horizontal" className="min-h-0 flex-1" data-explorer-hidden={compact || !sidebarOpen || undefined}>
              <ResizablePanel id="hv-explorer" defaultSize={explorerSize()} minSize={19} maxSize={42} className="flex min-h-0 flex-col">
                <MachineExplorer compact={compact} visible={!compact && sidebarOpen} onOpenMachine={openMachine} onAddMachine={addMachine} />
              </ResizablePanel>
              <ResizableHandle withHandle className="hv-explorer-handle" aria-label="Resize explorer sidebar" />
              {/* Keep this panel and its primary terminal in place when the Explorer or viewport changes. */}
              <ResizablePanel id="hv-terminal" defaultSize={76} minSize={40} className="flex min-h-0 min-w-0 flex-col">
                <TerminalPane compact={compact} onOpenNew={canCreate ? openNew : undefined} />
                {primary && <ChatDock terminal={primary} meta={metaByKey[primary.key]} drafts={drafts} />}
              </ResizablePanel>
            </ResizablePanelGroup>
          ) : view === "agents" ? <HostProvider host={agentsHost}><AgentsView roster={roster} hosts={agentsHosts} fleet={agentsFleet} onSwitchView={switchView} onOpenTerminal={(key) => {
            const live = agentsHost.state;
            if (live.hello === agentsState.hello && live.status === "online" && buildRoster(live).openableKeys.has(key)) openPaneAt(agentsHost.id, key);
            else agentsHost.notify({ badge: t("nav.needsYouLabel"), title: t("agents4.open.unconfirmed"),
              text: live.hello !== agentsState.hello || live.status !== "online" ? t("agents4.open.connectionChanged")
                : t("agents4.open.noLongerWaiting") });
          }} onOpenWorkbench={() => { agentsHost.show(agentsHost.state.selected); setView("workspaces"); }} /></HostProvider> : view === "machines" ? <MachinesView view={view} onSwitchView={switchView} onOpenPane={openPane} onOpenPaneAt={openPaneAt} machineId={machineId} onOpenMachine={openMachine} onBack={() => setMachineId(undefined)} /> : view === "insights" ? <InsightsView openPane={openPane} openPaneAt={openPaneAt} onSwitchView={switchView} onOpenDiagnostics={() => dialogs.open({ kind: "diagnostics" })} /> : <CatalogView />}
        </Suspense>
        {/* S3c: the operator session's last ten minutes, one thin line above the status bar. */}
        {(expiry.phase !== "off" || share.kind === "unreadable") && (
          <ExpiryBanner
            view={expiry}
            unreadable={share.kind === "unreadable"}
            onLogout={() => { logout.current?.requestSubmit(); }}
          />
        )}
      </main>
      <footer className="hv-s5-footer"><StatusBar waiting={needsYou} /></footer>

      {/* D04 (05/12/2026): on a phone the Explorer is a kit Sheet, and "Needs you" is its first
          section — one tap to the sheet, one to the waiting pane (opened on its own host). A wider frame
          keeps the centered dialog it had (the kit's Sheet is the ≤ 560 px variant). */}
      <ExplorerSurface open={explorerOpen} onOpenChange={setExplorerOpen} title={t("shell5.explorerTitle")} size="sm" className={`hv-workbench-dialog${phone ? " hv-explorer-sheet" : ""}`} testId="hv-explorer-sheet">
        <NeedsYouRows rows={needsRows} onOpen={(host, key) => { setExplorerOpen(false); openPaneAt(host, key); }} />
        <div className={phone ? "hv-explorer-sheet__tree" : "h-[min(78dvh,34rem)] overflow-hidden rounded-(--aui-radius) border border-(--aui-border)"}>
          <MachineExplorer compact onPicked={() => setExplorerOpen(false)} onOpenMachine={(id) => { setExplorerOpen(false); openMachine(id); }} onAddMachine={() => { setExplorerOpen(false); addMachine(); }} />
        </div>
      </ExplorerSurface>
      <Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen} title={t("notices.title")} size="sm" className="hv-workbench-dialog">
        {notices.length === 0 ? <p className="text-sm text-(--aui-muted)">{t("notices.empty")}</p> : (
          // Kit Notices (notification-stack): lasting notices wait here until dismissed.
          <Notices
            testId="hv-notices"
            notices={notices.map(({ id, badge, title, text }) => ({ id, badge, title, text }))}
            onDismiss={(id) => session.dismissNotice(id)}
          />
        )}
      </Dialog>
      <CommandPalette
        waitingKeys={buildRoster(session.state).waitingKeys}
        mode={palette}
        compact={compact}
        onClose={() => setPalette(null)}
        onOpenPane={openPane}
        onOpenPaneAt={openPaneAt}
        onSwitchView={switchView}
        onOpenNewTerminal={openNew}
        onOpenSettings={openSettings}
        onToggleExplorer={toggleExplorer}
      />
      {sessionPoll && <form ref={logout} method="post" action="/__operator/logout" hidden />}
      {/* S3e (§8.10): the guide dialog (first hello, ⋯) and the Tips panel (offered by a toast on guide Done, ⋯). */}
      <SetupGuideDialog
        open={guideOpen}
        onOpenChange={setGuideOpen}
        onPairDevice={() => dialogs.open({ kind: "connection" })}
        onView={(next) => setView(next)}
        onOpenSettings={openSettings}
        onFinished={() => {
          // One modal after another read as being stopped twice: the tips are offered, not pushed.
          if (getPref(TIPS_KEY, false)) return;
          setPref(TIPS_KEY, true);
          toast({ tone: "info", message: t("tips.offer"), action: { label: t("tips.show"), onSelect: () => setTipsOpen(true) } });
        }}
      />
      <TipsPanel
        open={tipsOpen}
        onOpenChange={setTipsOpen}
        onOpenPalette={(mode) => setPalette(mode)}
        onView={(next) => setView(next)}
        onOpenSettings={openSettings}
      />
      {/* S3c: the away summary — one card on return, Escape/×/12 s all close it, "Open Agents" acts. */}
      {away.summary !== null && (
        <AwaySummary
          summary={away.summary}
          onClose={away.dismiss}
          onHold={away.hold}
          onOpenAgents={() => {
            away.dismiss();
            if (view === "agents") workbench.current?.focus({ preventScroll: true });
            else { focusView.current = true; setView("agents"); }
          }}
        />
      )}
      {/* S3c: the one toast stack for the whole app (kit recipe 11, §8.8). */}
      <Toaster testId="s3c-toaster" />
    </div>
    </DialogHostProvider>
  );
}

/**
 * D04 (05/12/2026): the Explorer sheet's first section — the panes waiting for you, ahead of the pins
 * and the tree. Each row is a 44 px door to its pane, opened on its own host (`onOpen`); a fleet with
 * several hosts names the host on the row. Nothing here reads or writes a backend.
 */
function NeedsYouRows({ rows, onOpen }: {
  rows: readonly { host: HostId; key: string; title: string; hostLabel?: string }[];
  onOpen(host: HostId, key: string): void;
}) {
  const { t } = useT();
  const head = useId();
  return (
    <section className="hv-needs" aria-labelledby={head} data-testid="hv-needs-you">
      <h3 id={head} className="hv-needs__head">
        {t("nav.needsYouLabel")}
        {rows.length > 0 && <span className="hv-needs__count">{rows.length}</span>}
      </h3>
      {rows.length === 0 ? (
        <p className="hv-needs__empty">{t("shell5.needsYou.none")}</p>
      ) : (
        <ul className="hv-needs__list">
          {rows.map((row) => (
            <li key={`${row.host}|${row.key}`}>
              <button
                type="button"
                className="hv-needs__row"
                data-testid="hv-needs-row"
                data-host={row.host}
                data-pane={row.key}
                onClick={() => onOpen(row.host, row.key)}
              >
                <span className="hv-needs__dot" aria-hidden="true" />
                <span className="hv-needs__title">{row.title}</span>
                {row.hostLabel && <span className="hv-needs__host">{row.hostLabel}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
