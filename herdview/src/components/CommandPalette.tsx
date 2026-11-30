import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Activity, BookOpen, Bot, Columns2, FolderTree, Globe, Plug, Plus, RefreshCw, Search, Server, Terminal as TerminalIcon } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { backendOnline } from "@/components/workbench/availability";
import { displayTitle } from "@/lib/model";
import { normalizeText } from "@/lib/text";
import { session, useSession } from "@/lib/client/session";
import { browserCredentialStorage } from "@/lib/client/cloudCredentials";
import { savedDevice, savedHosts } from "@/lib/client/cloudHosts";
import {
  HOST_CACHE_KEY, RECENT_HOSTS_KEY, cachedSource, decodeCaches, hostRows, recentHosts, rememberHost,
  rememberOpenedHost, resolveActive, searchPanes,
} from "@/lib/client/machines";
import { getPref, setPref } from "@/lib/client/prefs";
import { cloudOpener } from "@/lib/client/cloudTransport";

export type AppView = "workspaces" | "agents" | "machines" | "catalog";
export type PaletteMode = "commands" | "panes";

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: ReactNode;
  badge?: ReactNode;
  current?: boolean;
  /** E03: the host a row belongs to, remembered on selection. */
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

export function CommandPalette(props: Props) {
  const { waitingKeys, mode, compact, onClose, onOpenPane, onSwitchView, onOpenConnection, showCatalog = true, onOpenNewTerminal, onOpenDiagnostics, onToggleExplorer, onOpenHost } = props;
  const state = useSession();
  const { terminals, metaByKey, status, selected, splitKey } = state;
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lastMode, setLastMode] = useState<PaletteMode | null>(null);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const followUp = useRef<(() => void) | null>(null);

  // Keep the leaving dialog stable until its native layer closes; start fresh on every open.
  if (mode && mode !== lastMode) {
    setLastMode(mode);
  }

  // E03/B18: the hosts this browser knows — the active one and every saved one, with the inventory
  // each last reported — most recently used first. The palette searches them, and the roster order
  // comes from the same functions (lib/client/machines.ts).
  const hosts = useMemo(() => {
    const saved = savedHosts(browserCredentialStorage());
    const active = resolveActive(state, saved);
    const rows = hostRows({ active, state, saved, cached: decodeCaches(getPref<string[]>(HOST_CACHE_KEY, [])) });
    return recentHosts(rows, getPref<string[]>(RECENT_HOSTS_KEY, []));
  }, [state, mode]);
  const activeLabel = hosts.find((row) => row.kind === "active")?.label ?? "";
  const primary = terminals.find((t) => t.key === selected) ?? terminals[0];
  const sorted = primary ? [primary, ...terminals.filter((t) => t.key !== primary.key && waitingKeys.has(t.key)), ...terminals.filter((t) => t.key !== primary.key && !waitingKeys.has(t.key))] : [];
  const paneItems: PaletteItem[] = sorted.map((t) => {
    const meta = metaByKey[t.key];
    const current = t.key === primary?.key;
    const waiting = waitingKeys.has(t.key);
    return {
      id: t.key,
      group: current ? "Current pane" : waiting ? "Needs you" : "Panes",
      label: displayTitle(t, meta),
      subtitle: [activeLabel, meta?.workspaceLabel ?? t.workspaceId ?? t.machine, meta?.tabLabel, t.id, t.cwd].filter(Boolean).join(" · "),
      icon: waiting ? <Bot size={16} className="text-(--aui-warning)" /> : <TerminalIcon size={16} className="text-(--aui-muted)" />,
      badge: <Badge size="sm" tone={waiting ? "warning" : "neutral"}>{waiting && current ? "Needs you" : t.backend}</Badge>,
      current,
      run: () => onOpenPane(t.key),
    };
  });

  // E03: a header with no handler still opens the host: the saved device is read by exact Gate +
  // device at click time, and the same opener the host dialog uses keeps the reconnection behaviour.
  const openHost = (gate: string, deviceId: string) => {
    if (onOpenHost) return onOpenHost(gate, deviceId);
    const device = savedDevice(gate, deviceId, browserCredentialStorage());
    if (!device) return;
    rememberOpenedHost({ gate: device.gate, deviceId: device.id, roomId: device.roomId, deviceName: device.name });
    session.connect(device.gate, null, cloudOpener(device, { onInvalidated: () => device.forget(browserCredentialStorage()) }));
    onSwitchView("machines");
  };

  // One row per saved host (open it), plus its last-reported panes: E03's cross-host selection. The
  // panes of each saved host are ranked by the same search the roster's model uses (host, workspace,
  // tab, title, agent kind, id), so a query on any of those puts the best match first.
  const hostItems: PaletteItem[] = useMemo(() => hosts.flatMap((row): PaletteItem[] => {
    if (row.kind === "active") {
      return [{
        id: `host:${row.key}`,
        group: "Hosts",
        label: row.label,
        subtitle: row.detail,
        icon: <Server size={16} className="text-(--aui-primary)" />,
        badge: <Badge size="sm" tone="success">Connected</Badge>,
        hostKey: row.key,
        run: () => onSwitchView("machines"),
      }];
    }
    const cached = row.cache;
    const ranked = cached ? searchPanes(query, [cachedSource(cached)]).map((hit) => hit.paneKey) : [];
    const panes = cached ? [...cached.panes].sort((a, b) => ranked.indexOf(a.key) - ranked.indexOf(b.key)) : [];
    return [
      {
        id: `host:${row.key}`,
        group: "Saved hosts",
        label: row.label,
        subtitle: `${row.detail}${cached ? ` · last read ${new Date(cached.at).toLocaleString()}` : " · no inventory read yet"}`,
        icon: <Globe size={16} className="text-(--aui-muted)" />,
        badge: <Badge size="sm" tone={cached ? "neutral" : "warning"}>{cached ? "Cached" : "Not read"}</Badge>,
        hostKey: row.key,
        run: () => openHost(row.saved.gate, row.saved.deviceId),
      },
      ...(cached ? panes.map((pane): PaletteItem => ({
        id: `hostpane:${row.key}:${pane.key}`,
        group: `Last reported · ${row.label}`,
        label: pane.label,
        subtitle: [row.label, pane.workspace, pane.tab, pane.agent, pane.backend, pane.id].filter(Boolean).join(" · "),
        icon: <TerminalIcon size={16} className="text-(--aui-muted)" />,
        badge: <Badge size="sm" tone="neutral">Open host</Badge>,
        hostKey: row.key,
        run: () => openHost(row.saved.gate, row.saved.deviceId),
      })) : []),
    ];
  }), [hosts, openHost, onSwitchView, query]);

  const splitItems: PaletteItem[] = compact ? [] : [
    ...(splitKey ? [{ id: "split:close", group: "Side by side", label: "Close side-by-side view", icon: <Columns2 size={16} />, run: () => session.setSplit(null) }] : []),
    ...terminals.filter((t) => t.key !== primary?.key && t.key !== splitKey).map((t) => ({
      id: `split:${t.key}`,
      group: "Side by side",
      label: `Split with ${displayTitle(t, metaByKey[t.key])}`,
      subtitle: `${t.backend} · ${t.id}`,
      icon: <Columns2 size={16} />,
      run: () => {
        if (!session.terminal(t.key)) return;
        session.setSplit(t.key);
        onSwitchView("workspaces");
      },
    })),
  ];

  const canCreate = session.canAct && (backendOnline(state, "hc") || backendOnline(state, "tui"));
  const navItems: PaletteItem[] = [
    { id: "view:workspaces", group: "Navigation", label: "Go to Workbench", icon: <TerminalIcon size={16} />, run: () => onSwitchView("workspaces") },
    { id: "view:agents", group: "Navigation", label: "Go to Agents · Needs you", icon: <Bot size={16} />, run: () => onSwitchView("agents") },
    { id: "view:machines", group: "Navigation", label: "Go to Machines · hosts and connection", icon: <Server size={16} />, run: () => onSwitchView("machines") },
    ...(showCatalog ? [{ id: "view:catalog", group: "Navigation", label: "Go to Catalog", icon: <BookOpen size={16} />, run: () => onSwitchView("catalog") }] : []),
    { id: "ui:explorer", group: "Navigation", label: compact ? "Open workspace explorer…" : "Toggle Explorer sidebar", icon: <FolderTree size={16} />, run: onToggleExplorer, opensDialog: compact },
  ];
  const actions: PaletteItem[] = [
    ...(canCreate ? [{ id: "act:new", group: "Actions", label: "New terminal or workspace…", icon: <Plus size={16} />, run: onOpenNewTerminal, opensDialog: true }] : []),
    ...(status === "online" ? [{ id: "act:refresh", group: "Actions", label: "Refresh backends", icon: <RefreshCw size={16} />, run: () => void session.refresh() }] : []),
    { id: "act:diag", group: "Actions", label: "Open diagnostics…", icon: <Activity size={16} />, run: onOpenDiagnostics, opensDialog: true },
    ...(onOpenConnection ? [{ id: "act:conn", group: "Actions", label: "Configure host connection…", icon: <Plug size={16} />, run: onOpenConnection, opensDialog: true }] : []),
  ];
  const panesOnly = (mode ?? lastMode) === "panes";
  const needle = normalizeText(query.trim());
  const all = panesOnly ? paneItems : [...paneItems, ...hostItems, ...navItems, ...actions, ...splitItems];
  const filtered = all.filter((item) =>
    normalizeText(`${item.group} ${item.label} ${item.subtitle ?? ""}`).includes(needle),
  );
  const activeIndex = Math.max(0, filtered.findIndex((item) => item.id === activeId));
  const active = filtered[activeIndex];
  const rowId = (index: number) => `${listId}-option-${index}`;

  useEffect(() => {
    if (!mode) return;
    setQuery("");
    setActiveId(null);
  }, [mode]);

  useEffect(() => {
    if (!mode) return;
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active?.id, mode, query]);

  const run = (item: PaletteItem) => {
    if (!mode || followUp.current) return;
    // E03: the palette remembers the host a pane came from, so the Machines roster and the next
    // palette open both put it first. Preference only; it carries no credential.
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
      setActiveId(filtered[(activeIndex + step + filtered.length) % filtered.length]?.id ?? null);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) run(active);
    }
  };

  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={panesOnly ? "Switch pane" : "Command palette"}
      width={560}
      className="hv-workbench-dialog"
      initialFocus={inputRef}
    >
      <TextField
        ref={inputRef}
        role="combobox"
        aria-label={panesOnly ? "Find a pane or workspace" : "Search commands and panes"}
        aria-expanded={mode !== null}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-activedescendant={active ? rowId(activeIndex) : undefined}
        placeholder={panesOnly ? "Find a pane or workspace…" : "Jump to a pane or run a command…"}
        prefix={<Search size={16} aria-hidden="true" />}
        value={query}
        onChange={(event) => { setQuery(event.target.value); setActiveId(null); }}
        onKeyDown={handleSearchKey}
      />
      <div ref={listRef} id={listId} role="listbox" aria-label={panesOnly ? "Panes" : "Commands"} className="mt-2 max-h-[50dvh] overflow-y-auto overscroll-contain">
        {filtered.map((item, index) => (
          <div key={item.id} role="presentation">
            {item.group !== filtered[index - 1]?.group && (
              <div aria-hidden="true" className="px-2.5 pt-2 pb-1 text-[11px] font-medium tracking-wider uppercase text-(--aui-muted)">{item.group}</div>
            )}
            <button
              id={rowId(index)}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={index === activeIndex}
              aria-current={item.current || undefined}
              onClick={() => run(item)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-(--aui-radius) px-2.5 py-1.5 text-left text-[13px] hover:bg-(--aui-subtle) aria-selected:bg-(--aui-subtle) aria-current:text-(--aui-primary)"
            >
              <span className="shrink-0" aria-hidden="true">{item.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{item.label}</span>
                {item.subtitle && <span className="block truncate text-[11.5px] text-(--aui-muted)">{item.subtitle}</span>}
              </span>
              {item.badge}
            </button>
          </div>
        ))}
      </div>
      {filtered.length === 0 && <p role="status" className="px-2.5 py-3 text-sm text-(--aui-muted)">{!query && panesOnly ? "No panes available yet." : "No matches."}</p>}
      {!compact && <p className="mt-2 border-t border-(--aui-border) pt-2 text-[11px] text-(--aui-muted)">↑ ↓ navigate · Enter select · Esc close</p>}
    </Dialog>
  );
}
