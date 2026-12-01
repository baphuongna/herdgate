import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Activity, BookOpen, Bot, Columns2, FolderTree, Globe, Plug, Plus, RefreshCw, Search, Server, Terminal as PaneIcon } from "lucide-react";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { DropdownMenu, type DropdownMenuItem } from "@confluence/components/dropdown-menu/index";
import "@confluence/components/dropdown-menu/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { backendOnline } from "@/components/workbench/availability";
import { displayTitle } from "@/lib/model";
import { normalizeText } from "@/lib/text";
import { useT } from "@/lib/i18n";
import { session, useSession } from "@/lib/client/session";
import { browserCredentialStorage } from "@/lib/client/cloudCredentials";
import { savedDevice, savedHosts } from "@/lib/client/cloudHosts";
import {
  HOST_CACHE_KEY, RECENT_HOSTS_KEY, activeSource, cachedSource, decodeCaches, hostRows, recentHosts,
  rememberHost, rememberOpenedHost, resolveActive, searchPanes,
} from "@/lib/client/machines";
import { getPref, setPref } from "@/lib/client/prefs";
import { cloudOpener } from "@/lib/client/cloudTransport";

export type AppView = "workspaces" | "agents" | "machines" | "catalog";
export type PaletteMode = "commands" | "panes";

interface PaletteItem {
  id: string;
  label: string;
  context?: string;
  title?: string;
  accessibleLabel?: string;
  icon: ReactNode;
  badge?: string;
  current?: boolean;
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
  onOpenConnection?: () => void;
  showCatalog?: boolean;
  onOpenNewTerminal: () => void;
  onOpenDiagnostics: () => void;
  onToggleExplorer: () => void;
  /** E03: open a host; default is to connect from here with the saved device. */
  onOpenHost?: (gate: string, deviceId: string) => void;
};

// Reserve space for three headings, the dialog title, expansion, and up to eight actions.
const PREVIEW_PANES = 6;
const PREVIEW_WAITING = 3;
const PREVIEW_ACTIONS = 8;
const SEARCH_ICON = <Search size={16} aria-hidden="true" />;
const PANE_NUMBER = /^(?:.+:)?p(\d+)$/;
const HC_PLACEHOLDER = /^(?:hc )?target$/i;

// Names from inventories can fall back to wire IDs, endpoints or working directories. Keep those
// searchable, but never use them for a visible breadcrumb segment (or the option's name).
function shortLabel(value: string | undefined, fallback = ""): string {
  const label = value?.trim();
  return !label || /\b[\w-]+:[pt]\d+\b|:\d+\b|[/\\]/i.test(label) ? fallback : label.replace(/\s*·\s*/g, " ");
}

function SideBySideMenu({ label, empty, items, onDismiss }: {
  label: string; empty: string; items: DropdownMenuItem[]; onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  // Open after mount so the Free dropdown moves focus into its first enabled item.
  useEffect(() => setOpen(true), []);
  return <DropdownMenu className="hv-palette-menu" menuClassName="hv-palette-menu-panel"
    open={open} onOpenChange={(next) => { if (!next) onDismiss(); }}
    items={items} aria-label={label} empty={empty}
    trigger={({ triggerProps }) => <button {...triggerProps} type="button" className="hv-palette-menu-trigger">{label}</button>}
  />;
}

export function CommandPalette(props: Props) {
  const { waitingKeys, mode, compact, onClose, onOpenPane, onSwitchView, onOpenConnection, showCatalog = true, onOpenNewTerminal, onOpenDiagnostics, onToggleExplorer, onOpenHost } = props;
  const { t } = useT();
  const state = useSession();
  const { terminals, metaByKey, status, selected, splitKey, focusedKey, url } = state;
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [choosingSplit, setChoosingSplit] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lastMode, setLastMode] = useState<PaletteMode | null>(null);
  const [recent, setRecent] = useState<{ url: typeof url; keys: string[] }>({ url, keys: [] });
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const followUp = useRef<(() => void) | null>(null);
  const returnToSearch = useRef(false);

  // Keep the leaving dialog stable through its animation; reset when opened again.
  if (mode && mode !== lastMode) setLastMode(mode);
  useEffect(() => {
    if (!mode) return;
    setQuery("");
    setExpanded(false);
    setActiveId(null);
    setChoosingSplit(false);
  }, [mode]);
  useEffect(() => {
    setRecent((prev) => ({ url, keys: selected ? [selected, ...(prev.url === url ? prev.keys.filter((key) => key !== selected).slice(0, PREVIEW_PANES - 1) : [])] : [] }));
  }, [url, selected]);

  const paneMode = (mode ?? lastMode) === "panes";
  const text = query.trim();
  const prefix = text.startsWith(">") ? ">" : text.startsWith("#") ? "#" : "";
  const needle = (prefix ? text.slice(1) : text).trim();
  const wantsPanes = prefix !== ">";
  const wantsActions = prefix === ">" || (!prefix && !paneMode);
  const wantsHosts = !!needle && !prefix && !paneMode;
  const hosts = useMemo(() => {
    const saved = savedHosts(browserCredentialStorage());
    const rows = hostRows({ active: resolveActive(state, saved), state, saved, cached: decodeCaches(getPref<string[]>(HOST_CACHE_KEY, [])) });
    return recentHosts(rows, getPref<string[]>(RECENT_HOSTS_KEY, []));
  }, [state, mode]);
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
      id: pane.key, label, context, title: meta?.foregroundCwd ?? pane.cwd,
      icon: waiting ? <Bot size={16} className="hv-palette-waiting" /> : <PaneIcon size={16} />,
      badge: t(pane.backend === "tui" ? "palette.herdr" : "palette.hc"),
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
  const words = normalizeText(needle).split(/\s+/);
  const matches = (value: string) => {
    const haystack = normalizeText(value);
    return words.every((word) => haystack.includes(word));
  };
  let live = wantsPanes ? [...paneItems.values()] : [];
  if (wantsPanes && needle) {
    const source = activeSource({ hostKey: activeHost?.key ?? "", hostLabel: activeHost?.label ?? "", terminals: orderedPanes, meta: metaByKey, openable: true });
    for (const pane of source.panes) pane.label = paneItems.get(pane.key)!.label;
    live = searchPanes(needle, [source]).map(({ paneKey }) => paneItems.get(paneKey)!);
  }
  const waiting = live.filter((item) => waitingKeys.has(item.id)).slice(0, text || expanded ? undefined : PREVIEW_WAITING);
  const waitingIds = new Set(waiting.map((item) => item.id));
  const other = live.filter((item) => !waitingIds.has(item.id));
  const previewPanes = PREVIEW_PANES - waiting.length;
  const visiblePanes = text || expanded ? other : other.slice(0, previewPanes);
  if (!text && !expanded && other.length > visiblePanes.length) {
    visiblePanes.push({
      id: "show:panes", label: t("palette.showAll", { count: live.length }), icon: <Plus size={16} />,
      run: () => {
        setExpanded(true);
        setActiveId(other[previewPanes]?.id ?? null);
        inputRef.current?.focus({ preventScroll: true });
      },
    });
  }

  const hostItems: PaletteItem[] = wantsHosts ? hosts.flatMap((row): PaletteItem[] => {
    const label = shortLabel(row.label, t(row.kind === "saved" ? "palette.savedHost" : "palette.connectedHost"));
    if (!matches(`${label} ${row.label} ${row.detail}`)) return [];
    const kind = t(row.kind === "active" ? "palette.connectedHost" : "palette.savedHost");
    return [{ id: `host:${row.key}`, label, icon: row.kind === "active" ? <Server size={16} /> : <Globe size={16} />,
      badge: label === kind ? undefined : kind, hostKey: row.key,
      run: () => row.kind === "active" ? onSwitchView("machines") : openHost(row.saved.gate, row.saved.deviceId),
    }];
  }) : [];
  const cachedItems: PaletteItem[] = wantsPanes && needle && (wantsHosts || prefix === "#") ? hosts.flatMap((row) => {
    if (row.kind !== "saved" || !row.cache) return [];
    const source = cachedSource(row.cache);
    const panes = new Map(source.panes.map((pane, index) => [pane.key, { pane, number: index + 1 }]));
    return searchPanes(needle, [source]).map(({ paneKey }): PaletteItem => {
      const { pane, number } = panes.get(paneKey)!;
      const label = shortLabel(pane.label, t("palette.paneNumber", { number }));
      const context = [shortLabel(pane.workspace), shortLabel(pane.tab)].filter(Boolean).join(" › ");
      const host = shortLabel(row.label, t("palette.savedHost"));
      return { id: `hostpane:${row.key}:${paneKey}`, label, context: [host, context].filter(Boolean).join(" › "), icon: <PaneIcon size={16} />,
        badge: t("palette.openHost"), hostKey: row.key,
        accessibleLabel: t("palette.cachedPane", { pane: [context, label].filter(Boolean).join(" › "), host }),
        run: () => openHost(row.saved.gate, row.saved.deviceId),
      };
    });
  }) : [];

  const chooseSideBySide = (key: string | null) => {
    if (key !== null && (!session.terminal(key) || session.state.selected === key)) return;
    session.setSplit(key);
    if (key !== null) onSwitchView("workspaces");
    onClose();
  };
  const splitItems: DropdownMenuItem[] = compact ? [] : [
    ...(splitKey ? [{ label: t("palette.singlePane"), onSelect: () => chooseSideBySide(null) }] : []),
    ...orderedPanes.filter((pane) => pane.key !== primaryKey && pane.key !== splitKey).map((pane) => {
      const item = paneItems.get(pane.key)!;
      return { label: [item.context, item.label].filter(Boolean).join(" › "), onSelect: () => chooseSideBySide(pane.key) };
    }),
  ];
  const canCreate = session.canAct && (backendOnline(state, "hc") || backendOnline(state, "tui"));
  const actions: PaletteItem[] = [
    ...(canCreate ? [{ id: "act:new", label: t("palette.new"), icon: <Plus size={16} />, run: onOpenNewTerminal, opensDialog: true }] : []),
    ...(status === "online" ? [{ id: "act:refresh", label: t("palette.refresh"), icon: <RefreshCw size={16} />, run: () => void session.refresh() }] : []),
    { id: "act:diag", label: t("palette.diagnostics"), icon: <Activity size={16} />, run: onOpenDiagnostics, opensDialog: true },
    { id: "ui:explorer", label: t(compact ? "palette.openExplorer" : "palette.toggleExplorer"), icon: <FolderTree size={16} />, run: onToggleExplorer, opensDialog: compact },
    { id: "view:workspaces", label: t("palette.workbench"), icon: <PaneIcon size={16} />, run: () => onSwitchView("workspaces") },
    { id: "view:agents", label: t("palette.agents"), icon: <Bot size={16} />, run: () => onSwitchView("agents") },
    { id: "view:machines", label: t("palette.machines"), icon: <Server size={16} />, run: () => onSwitchView("machines") },
    ...(splitItems.length ? [{ id: "act:split", label: t("palette.sideBySide"), icon: <Columns2 size={16} />, run: () => setChoosingSplit(true) }] : []),
    ...(showCatalog ? [{ id: "view:catalog", label: t("palette.catalog"), icon: <BookOpen size={16} />, run: () => onSwitchView("catalog") }] : []),
    ...(onOpenConnection ? [{ id: "act:conn", label: t("palette.connection"), icon: <Plug size={16} />, run: onOpenConnection, opensDialog: true }] : []),
  ];
  const groups = [
    { id: "waiting", label: t("palette.needsYou"), items: wantsPanes ? waiting : [] },
    { id: "panes", label: t("palette.panes"), items: wantsPanes ? visiblePanes : [] },
    { id: "actions", label: t("palette.actions"), items: wantsActions ? text ? actions.filter((item) => matches(item.label)) : actions.slice(0, PREVIEW_ACTIONS) : [] },
    { id: "hosts", label: t("palette.hosts"), items: hostItems },
    { id: "cached", label: t("palette.lastReported"), items: cachedItems },
  ].filter((group) => group.items.length > 0);
  const filtered = groups.flatMap((group) => group.items);
  const activeIndex = Math.max(0, filtered.findIndex((item) => item.id === activeId));
  const active = filtered[activeIndex];
  const rowId = (id: string) => `${listId}-${encodeURIComponent(id)}`;
  const dismissSplit = () => { returnToSearch.current = true; setChoosingSplit(false); };
  useLayoutEffect(() => {
    if (!choosingSplit && returnToSearch.current) {
      returnToSearch.current = false;
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [choosingSplit]);
  useEffect(() => {
    if (mode && !choosingSplit) listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active?.id, mode, query, choosingSplit]);

  const run = (item: PaletteItem) => {
    if (!mode || followUp.current) return;
    if (item.id === "show:panes" || item.id === "act:split") return item.run();
    if (item.hostKey) setPref<string[]>(RECENT_HOSTS_KEY, rememberHost(getPref<string[]>(RECENT_HOSTS_KEY, []), item.hostKey));
    if (item.opensDialog) {
      const layer = inputRef.current?.closest("dialog");
      if (layer?.open) {
        followUp.current = item.run;
        layer.addEventListener("close", () => {
          const action = followUp.current;
          followUp.current = null;
          action?.();
        }, { once: true });
        onClose();
        return;
      }
    }
    onClose();
    item.run();
  };

  const handleSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.metaKey || event.ctrlKey || event.altKey || !active) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveId(filtered[(activeIndex + step + filtered.length) % filtered.length].id);
    } else if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      const row = listRef.current?.querySelector('[aria-selected="true"]');
      const page = Math.max(1, Math.floor((listRef.current?.clientHeight ?? 0) / (row?.getBoundingClientRect().height || 1)));
      const next = Math.min(filtered.length - 1, Math.max(0, activeIndex + (event.key === "PageDown" ? page : -page)));
      setActiveId(filtered[next].id);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) run(active);
    }
  };

  const title = t(paneMode ? "palette.switchPane" : "palette.commands");
  return (
    <Dialog open={mode !== null} onOpenChange={(open) => { if (!open) onClose(); }}
      title={title} role="dialog" aria-label={title} closeLabel={t("palette.close")}
      width={560} className="hv-workbench-dialog hv-palette" data-compact={compact || undefined} initialFocus={inputRef}
      onKeyDownCapture={(event) => {
        if (choosingSplit && (event.key === "Escape" || event.key === "Tab")) {
          event.preventDefault();
          event.stopPropagation();
          dismissSplit();
        } else if (event.key === "Tab" && !choosingSplit) {
          // Keep Tab in the modal even in browsers that otherwise cycle through browser chrome.
          event.preventDefault();
          const close = event.currentTarget.querySelector<HTMLElement>(".ui-dlgc__close");
          (event.target === inputRef.current ? close : inputRef.current)?.focus();
        }
      }}>
      {choosingSplit ? <SideBySideMenu label={t("palette.chooseSplit")} empty={t("palette.noPanes")} items={splitItems} onDismiss={dismissSplit} /> : <>
        <TextField ref={inputRef} className="hv-palette-field" role="combobox" aria-label={t(paneMode ? "palette.findPane" : "palette.search")} autoComplete="off"
          aria-expanded={mode !== null} aria-autocomplete="list" aria-controls={listId}
          aria-activedescendant={active ? rowId(active.id) : undefined}
          placeholder={t(paneMode ? "palette.findPane" : "palette.searchHint")} prefix={SEARCH_ICON}
          value={query} onChange={(event) => { setQuery(event.target.value); setExpanded(false); setActiveId(null); }}
          onKeyDown={handleSearchKey}
        />
        <div ref={listRef} id={listId} role="listbox" aria-label={t(paneMode ? "palette.panes" : "palette.results")} className="hv-palette-list">
          {groups.map((group) => (
            <div key={group.id} role="group" aria-label={group.label}>
              <div aria-hidden="true" className="hv-palette-group-label">{group.label}</div>
              {group.items.map((item) => (
                <button key={item.id} id={rowId(item.id)} type="button" role="option" tabIndex={-1}
                  aria-selected={item.id === active?.id} aria-current={item.current || undefined}
                  aria-label={item.accessibleLabel} title={item.title} className="hv-palette-option" onClick={() => run(item)}>
                  <span className="hv-palette-row">
                    <span className="hv-palette-icon" aria-hidden="true">{item.icon}</span>
                    <span className="hv-palette-copy">{item.context && <span className="hv-palette-context">{item.context} › </span>}{item.label}{item.badge && <> <span className="hv-palette-badge">{item.badge}</span></>}</span>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
        {!filtered.length && <p role="status" className="hv-palette-empty">{t(!text && paneMode ? "palette.noPanes" : "palette.noMatches")}</p>}
      </>}
    </Dialog>
  );
}
