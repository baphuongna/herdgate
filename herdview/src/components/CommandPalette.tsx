import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Activity, BookOpen, Bot, Columns2, FolderTree, Globe, Plug, Plus, RefreshCw, Server, Settings as SettingsIcon, Sparkles, Terminal as PaneIcon } from "lucide-react";
import { Picker, type PickerGroup, type PickerItem } from "@/components/kit/index";
import { useDialogs } from "@/components/DialogHost";
import { backendOnline } from "@/components/workbench/availability";
import { gateRosterStore } from "@/components/machines/useGateRoster";
import { displayTitle } from "@/lib/model";
import { useT } from "@/lib/i18n";
import { session, useSession } from "@/lib/client/session";
import { browserCredentialStorage } from "@/lib/client/cloudCredentials";
import { savedDevice, savedHosts } from "@/lib/client/cloudHosts";
import {
  HOST_CACHE_KEY, RECENT_HOSTS_KEY, cachedSource, decodeCaches, hostRows, recentHosts,
  rememberHost, rememberOpenedHost, resolveActive,
} from "@/lib/client/machines";
import { applyPrefix } from "@/lib/client/picker-search.ts";
import { getPref, setPref } from "@/lib/client/prefs";
import { cloudOpener } from "@/lib/client/cloudTransport";
import { SECTION_META, settingsLink, type SettingsSection } from "@/lib/client/back-layers";

export type AppView = "workspaces" | "agents" | "machines" | "insights" | "catalog";
export type PaletteMode = "commands" | "panes";

interface PaletteItem extends PickerItem {
  hostKey?: string;
  run: () => void;
  opensDialog?: boolean;
}

type Props = {
  waitingKeys: ReadonlySet<string>;
  mode: PaletteMode | null;
  compact: boolean;
  onClose: () => void;
  onOpenPane: (key: string) => void;
  onSwitchView: (view: AppView) => void;
  /** Offer "Host connection…"; the operator build has no such action (its door is the Machines view). */
  showConnection?: boolean;
  showCatalog?: boolean;
  /** App computes the new terminal's default kind, then hands it to the dialog host. */
  onOpenNewTerminal: () => void;
  /** Opens Settings through its route (one history entry, the layer's own); a deep link is the fallback. */
  onOpenSettings?: (section: SettingsSection) => void;
  onToggleExplorer: () => void;
  /** E03: open a host; default is to connect from here with the saved device. */
  onOpenHost?: (gate: string, deviceId: string) => void;
};

// Reserve space for three headings, the dialog title, expansion, and up to eight actions.
const PREVIEW_PANES = 6;
const PREVIEW_WAITING = 3;
const PREVIEW_ACTIONS = 8;
const PANE_NUMBER = /^(?:.+:)?p(\d+)$/;
const HC_PLACEHOLDER = /^(?:hc )?target$/i;

// Names from inventories can fall back to wire IDs, endpoints or working directories. Keep those
// searchable, but never use them for a visible breadcrumb segment (or the option's name).
function shortLabel(value: string | undefined, fallback = ""): string {
  const label = value?.trim();
  return !label || /\b[\w-]+:[pt]\d+\b|:\d+\b|[/\\]/i.test(label) ? fallback : label.replace(/\s*·\s*/g, " ");
}

/**
 * The palette (blueprint §8.6): a thin layer over the kit Picker. It turns the session into
 * groups — Needs you → Panes → Actions → Views → Hosts → Last reported — and decides what a
 * selection does; the search, the fuzzy ranking and the keyboard live in the recipe. The view
 * rows ride at the tail of the capped Actions preview while the query is empty (the opening
 * budget of §8.6) and become their own Views group, after Actions, once anything is typed.
 */
export function CommandPalette(props: Props) {
  const { waitingKeys, mode, compact, onClose, onOpenPane, onSwitchView, showConnection = false, showCatalog = true, onOpenNewTerminal, onOpenSettings, onToggleExplorer, onOpenHost } = props;
  // Blueprint §14 A1: the palette asks the one dialog host; the operator build turns "connection" into Machines.
  const dialogs = useDialogs();
  const { t } = useT();
  const state = useSession();
  const { terminals, metaByKey, status, selected, splitKey, focusedKey, url } = state;
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [choosingSplit, setChoosingSplit] = useState(false);
  const [lastMode, setLastMode] = useState<PaletteMode | null>(null);
  const [recent, setRecent] = useState<{ url: typeof url; keys: string[] }>({ url, keys: [] });
  // A selection that opens another dialog waits for this one to leave before it runs: the
  // Picker's onExited fires after the exit animation, so the next dialog replaces, not stacks.
  const followUp = useRef<(() => void) | null>(null);

  // Keep the leaving dialog stable through its animation; reset when opened again.
  if (mode && mode !== lastMode) setLastMode(mode);
  useEffect(() => {
    if (!mode) return;
    setQuery("");
    setExpanded(false);
    setChoosingSplit(false);
  }, [mode]);
  useEffect(() => {
    setRecent((prev) => ({ url, keys: selected ? [selected, ...(prev.url === url ? prev.keys.filter((key) => key !== selected).slice(0, PREVIEW_PANES - 1) : [])] : [] }));
  }, [url, selected]);

  const paneMode = (mode ?? lastMode) === "panes";
  const { prefix, text: needle } = applyPrefix(query);
  const wantsPanes = prefix !== ">";
  const wantsActions = prefix === ">" || (!prefix && !paneMode);
  const wantsHosts = !!needle && !prefix && !paneMode;
  const typed = query.trim() !== "";
  const showViews = wantsActions && typed;
  const saved = useMemo(() => savedHosts(browserCredentialStorage()), [state, mode]);
  // Đợt 4c: the connected host is named the way the Machines table names it — from the Gate roster the
  // Machines view / sidebar probe. The palette probes nothing itself: it reads the last results.
  const gateProbes = useSyncExternalStore(gateRosterStore.subscribe, gateRosterStore.get);
  const hosts = useMemo(() => {
    const input = { active: resolveActive(state, saved), state, saved, cached: decodeCaches(getPref<string[]>(HOST_CACHE_KEY, [])) };
    const rows = hostRows(input);
    // Only the connected host's name changes: keep saved-device search and its actions intact.
    const active = hostRows({ ...input, gate: gateProbes }).find((row) => row.kind === "active");
    return recentHosts(rows.map((row) => row.kind === "active" && active ? active : row), getPref<string[]>(RECENT_HOSTS_KEY, []));
  }, [state, mode, saved, gateProbes]);
  const activeHost = hosts.find((row) => row.kind === "active");
  const primaryKey = selected ?? terminals[0]?.key;
  const openOrder = new Set([primaryKey, splitKey, focusedKey, ...(recent.url === url ? recent.keys : []), ...terminals.map((pane) => pane.key)]);
  const byKey = new Map(terminals.map((pane, index) => [pane.key, { pane, index }]));
  const orderedPanes = [...openOrder].flatMap((key) => key ? byKey.get(key)?.pane ?? [] : []);
  const paneItems = new Map(orderedPanes.map((pane): [string, PaletteItem] => {
    const meta = metaByKey[pane.key];
    const number = PANE_NUMBER.exec(pane.id)?.[1] ?? (byKey.get(pane.key)!.index + 1);
    const rawLabel = displayTitle(pane, meta);
    const hasName = rawLabel !== pane.id && !(pane.backend === "hc" && HC_PLACEHOLDER.test(rawLabel));
    const label = shortLabel(hasName ? rawLabel : undefined, t("palette.paneNumber", { number }));
    const waiting = waitingKeys.has(pane.key);
    const space = shortLabel(meta?.workspaceLabel);
    const tab = shortLabel(meta?.tabLabel);
    const context = [space, tab].filter(Boolean).join(" › ");
    return [pane.key, {
      id: pane.key, label, meta: context || undefined, title: meta?.foregroundCwd ?? pane.cwd,
      icon: waiting ? <Bot size={16} className="hv-palette-waiting" /> : <PaneIcon size={16} />,
      badge: t(pane.backend === "tui" ? "palette.herdr" : "palette.hc"),
      keywords: [space, tab, meta?.agentName, pane.id, pane.backend].filter(Boolean).join(" "),
      accessibleLabel: [context, label, waiting ? t("palette.needsYou") : ""].filter(Boolean).join(" › "),
      current: pane.key === primaryKey,
      hostKey: activeHost?.key,
      run: () => onOpenPane(pane.key),
    }];
  }));

  // A cached row is not a live pane; selecting it still reconnects to the saved device (E03).
  const openHost = (gate: string, deviceId: string) => {
    if (onOpenHost) return onOpenHost(gate, deviceId);
    const device = savedDevice(gate, deviceId, browserCredentialStorage());
    if (!device) return;
    rememberOpenedHost({ gate: device.gate, deviceId: device.id, roomId: device.roomId, deviceName: device.name });
    session.connect(device.gate, null, cloudOpener(device, { onInvalidated: () => device.forget(browserCredentialStorage()) }));
    onSwitchView("machines");
  };

  const live = wantsPanes ? [...paneItems.values()] : [];
  const waiting = live.filter((item) => waitingKeys.has(item.id)).slice(0, query.trim() || expanded ? undefined : PREVIEW_WAITING);
  const waitingIds = new Set(waiting.map((item) => item.id));
  const other = live.filter((item) => !waitingIds.has(item.id));
  const previewPanes = PREVIEW_PANES - waiting.length;
  const visiblePanes = (query.trim() || expanded) ? other : other.slice(0, previewPanes);
  if (!query.trim() && !expanded && other.length > visiblePanes.length) {
    visiblePanes.push({
      id: "show:panes", label: t("palette.showAll", { count: live.length }), icon: <Plus size={16} />,
      run: () => setExpanded(true),
    });
  }

  const hostItems: PaletteItem[] = wantsHosts ? hosts.flatMap((row): PaletteItem[] => {
    const label = shortLabel(row.label, t(row.kind === "active" ? "palette.connectedHost" : "palette.savedHost"));
    const kind = t(row.kind === "active" ? "palette.connectedHost" : "palette.savedHost");
    return [{ id: `host:${row.key}`, label, icon: row.kind === "active" ? <Server size={16} /> : <Globe size={16} />,
      badge: label === kind ? undefined : kind, hostKey: row.key, keywords: `${row.label} ${row.detail}`,
      run: () => row.kind === "saved" ? openHost(row.saved.gate, row.saved.deviceId) : onSwitchView("machines"),
    }];
  }) : [];
  const cachedItems: PaletteItem[] = wantsPanes && needle && (wantsHosts || prefix === "#") ? hosts.flatMap((row) => {
    if (row.kind !== "saved" || !row.cache) return [];
    return cachedSource(row.cache).panes.map((pane, index): PaletteItem => {
      const label = shortLabel(pane.label, t("palette.paneNumber", { number: index + 1 }));
      const context = [shortLabel(pane.workspace), shortLabel(pane.tab)].filter(Boolean).join(" › ");
      const host = shortLabel(row.label, t("palette.savedHost"));
      return { id: `hostpane:${row.key}:${pane.key}`, label, meta: [host, context].filter(Boolean).join(" › ") || undefined,
        icon: <PaneIcon size={16} />, badge: t("palette.openHost"), hostKey: row.key, keywords: `${pane.id} ${pane.agent ?? ""}`,
        accessibleLabel: t("palette.cachedPane", { pane: [context, label].filter(Boolean).join(" › "), host }),
        run: () => openHost(row.saved.gate, row.saved.deviceId),
      };
    });
  }) : [];

  const chooseSideBySide = (key: string | null) => {
    if (key !== null && (!session.terminal(key) || session.state.selected === key)) return;
    session.setSplit(key);
    setChoosingSplit(false);
    if (key !== null) onSwitchView("workspaces");
    onClose();
  };
  const canSplit = !compact && orderedPanes.some((pane) => pane.key !== primaryKey && pane.key !== splitKey);
  const canCreate = session.canAct && (backendOnline(state, "hc") || backendOnline(state, "tui"));
  const actions: PaletteItem[] = [
    ...(canCreate ? [{ id: "act:new", label: t("palette.new"), icon: <Plus size={16} />, run: onOpenNewTerminal, opensDialog: true }] : []),
    ...(status === "online" ? [{ id: "act:refresh", label: t("palette.refresh"), icon: <RefreshCw size={16} />, run: () => void session.refresh() }] : []),
    { id: "act:diag", label: t("palette.diagnostics"), icon: <Activity size={16} />, run: () => dialogs.open({ kind: "diagnostics" }), opensDialog: true },
    { id: "ui:explorer", label: t(compact ? "palette.openExplorer" : "palette.toggleExplorer"), icon: <FolderTree size={16} />, run: onToggleExplorer, opensDialog: compact },
    ...(canSplit ? [{ id: "act:split", label: t("palette.sideBySide"), icon: <Columns2 size={16} />, run: () => setChoosingSplit(true) }] : []),
    ...(showConnection ? [{ id: "act:conn", label: t("palette.connection"), icon: <Plug size={16} />, run: () => dialogs.open({ kind: "connection" }), opensDialog: true }] : []),
  ];
  const views: PaletteItem[] = [
    { id: "view:workspaces", label: t("palette.goToView", { view: t("view.workbench") }), icon: <PaneIcon size={16} />, keywords: t("view.workbench"), run: () => onSwitchView("workspaces") },
    { id: "view:agents", label: t("palette.goToView", { view: t("view.agents") }), icon: <Bot size={16} />, keywords: t("view.agents"), run: () => onSwitchView("agents") },
    { id: "view:machines", label: t("palette.goToView", { view: t("view.machines") }), icon: <Server size={16} />, keywords: t("view.machines"), run: () => onSwitchView("machines") },
    { id: "view:insights", label: t("palette.goToView", { view: t("view.insights") }), icon: <Sparkles size={16} />, keywords: `${t("view.insights")} overview activity notes lab`, run: () => onSwitchView("insights") },
    ...(showCatalog ? [{ id: "view:catalog", label: t("palette.goToView", { view: t("view.catalog") }), icon: <BookOpen size={16} />, keywords: t("view.catalog"), run: () => onSwitchView("catalog") }] : []),
  ];
  // One row per Settings page (blueprint §13.5). Typed-only, like Views, so the opening preview
  // keeps its budget; the keywords carry both languages, so "phím" finds Keyboard in English too.
  const settingsItems: PaletteItem[] = SECTION_META.map((section) => ({
    id: `settings:${section.id}`,
    label: t("palette.openSettings", { section: t(section.label) }),
    icon: <SettingsIcon size={16} />,
    keywords: [t(section.desc), ...section.keywords].join(" "),
    run: () => { if (onOpenSettings) onOpenSettings(section.id); else location.hash = settingsLink(section.id); },
  }));
  const groups: PickerGroup[] = [
    { id: "waiting", label: t("palette.needsYou"), items: wantsPanes ? waiting : [] },
    { id: "panes", label: t("palette.panes"), items: wantsPanes ? visiblePanes : [] },
    // The opening preview keeps its ≤ 20-line budget by folding the view rows into the tail of
    // the capped Actions group; once anything is typed they become their own Views group after
    // Actions (blueprint §8.6), so "go" surfaces exactly the views.
    { id: "actions", label: t("palette.actions"), items: wantsActions ? (needle ? actions : typed ? actions : [...actions, ...views].slice(0, PREVIEW_ACTIONS)) : [] },
    { id: "views", label: t("palette.views"), items: showViews ? views : [] },
    { id: "settings", label: t("palette.settings"), items: showViews ? settingsItems : [] },
    { id: "hosts", label: t("palette.hosts"), items: hostItems },
    { id: "cached", label: t("palette.lastReported"), items: cachedItems },
  ].filter((group) => group.items.length > 0);

  const run = (item: PickerItem) => {
    const chosen = item as PaletteItem;
    if (chosen.id === "show:panes" || chosen.id === "act:split") return chosen.run();
    if (chosen.hostKey) setPref<string[]>(RECENT_HOSTS_KEY, rememberHost(getPref<string[]>(RECENT_HOSTS_KEY, []), chosen.hostKey));
    if (chosen.opensDialog) {
      followUp.current = chosen.run;
      onClose();
      return;
    }
    onClose();
    chosen.run();
  };

  const title = t(paneMode ? "palette.switchPane" : "palette.commands");
  const splitGroups: PickerGroup[] = [
    { id: "split", label: t("palette.panes"), items: [
      ...(splitKey ? [{ id: "split:single", label: t("palette.singlePane"), icon: <Columns2 size={16} /> }] : []),
      ...orderedPanes.filter((pane) => pane.key !== primaryKey && pane.key !== splitKey).map((pane) => paneItems.get(pane.key)!),
    ] },
  ];
  return (
    <>
      <Picker
        open={mode !== null}
        onOpenChange={(next) => { if (!next) onClose(); }}
        title={title}
        ariaLabel={title}
        groups={groups}
        onSelect={run}
        prefix={{ ">": t("palette.prefixActions"), "#": t("palette.prefixPanes") }}
        placeholder={t(paneMode ? "palette.findPane" : "palette.searchAll")}
        query={query}
        onQueryChange={(next) => { setQuery(next); setExpanded(false); }}
        testId="command-palette"
        compact={compact}
        className="hv-workbench-dialog hv-palette"
        // The field names itself with the words it shows, so speech input can say what it sees (WCAG 2.5.3).
        fieldLabel={t(paneMode ? "palette.findPane" : "palette.searchAll")}
        listLabel={t(paneMode ? "palette.panes" : "palette.results")}
        empty={t(!query.trim() && paneMode ? "palette.noPanes" : "palette.noMatches")}
        closeLabel={t("palette.close")}
        onExited={() => {
          const action = followUp.current;
          followUp.current = null;
          action?.();
        }}
      />
      {/* Stacked over the palette while it stays open behind, so its query survives an Escape;
          mounted only while choosing, so Escape closes and returns the focus at once. */}
      {choosingSplit && canSplit && (
        <Picker
          open
          onOpenChange={(next) => { if (!next) setChoosingSplit(false); }}
          title={t("palette.chooseSplit")}
          groups={splitGroups}
          onSelect={(item) => chooseSideBySide(item.id === "split:single" ? null : item.id)}
          placeholder={t("palette.findPane")}
          initialQuery=""
          testId="split-chooser"
          className="hv-workbench-dialog hv-palette"
          fieldLabel={t("palette.findPane")}
          listLabel={t("palette.panes")}
          empty={t("palette.noPanes")}
          closeLabel={t("palette.close")}
        />
      )}
    </>
  );
}
