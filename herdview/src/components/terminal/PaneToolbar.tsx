/* The reading toolbar of a tui pane, and the band a drawn tab layout shares between its panes.
 * S1b: one 40 px row (36 in compact or short frames) — breadcrumb `space › tab › pane`, the
 * Viewport/History segmented (Live names a native stream), the pane's grid, then Aa ⌕ ⧉ ⋯. The
 * band never wraps: on a phone the segmented, the grid and ⧉ fold into the ⋯ menu, which carries
 * the pane's actions (blueprint §9.3 copy: Copy pane ID, Copy path, Refresh, Rename…, Zoom, Mute
 * this pane here, Lock | Split right, Split down | Close pane). */
import { useSyncExternalStore, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BellOff, Check, Columns2, Copy, Keyboard, Lock, Maximize2, MoreHorizontal, Pencil, RefreshCw, Search, SquarePen, Unlock } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import { Breadcrumb, type BreadcrumbItem } from "@confluence/components/breadcrumb/index";
import "@confluence/components/breadcrumb/index.css";
import { HoverCard } from "@confluence/components/hover-card/index";
import "@confluence/components/hover-card/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { DropdownMenu, type DropdownMenuItem } from "@confluence/components/dropdown-menu/index";
import "@confluence/components/dropdown-menu/index.css";
import { IconButton } from "@confluence/components/icon-button/index";
import { SegmentedControl } from "@confluence/components/segmented-control/index";
import { ThinkingLoader } from "@confluence/components/thinking-loader/index";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { Tooltip } from "@confluence/components/tooltip/index";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import { notifyError, notifyOk } from "@/lib/client/notify";
import { opAvailable } from "@/components/workbench/availability";
import { PREFS, readList, toggleIn } from "@/components/workbench/s5Prefs";
import { writeFold } from "@/lib/client/read-options";
import { subscribePrefs } from "@/lib/client/prefs";
import { displayTitle } from "@/lib/model";
import { useT, type Translator } from "@/lib/i18n";
import { ReadingTools, useReadingOptions } from "./ReadingTools";

/**
 * A15: the History label names the count in force, so a phone that asked for 2000 lines reads
 * "History (2000)" — the count itself is chosen in the reading tools. The English strings match
 * the ones the reading tests click, so translation only adds the Vietnamese pair.
 */
const viewOptions = (t: Translator["t"], historyLines: number): { value: "viewport" | "history"; label: string }[] => [
  { value: "viewport", label: t("pane.viewPort") },
  { value: "history", label: `${t("pane.viewHistory")} (${historyLines})` },
];

/** Keep the toolbar's rendered controls in step with its CSS band. */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = (): void => setMatches(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

export type PaneToolbarState = {
  key: string;
  paneId: string;
  terminal: Terminal;
  meta?: TerminalMeta;
  grid: { cols: number; rows: number };
  mode: "viewport" | "history";
  native?: boolean;
  at: number | null;
  error: string | null;
  folded: boolean;
  mounted: boolean;
  selection: "none" | "selected" | "changed";
  copied: boolean;
  copyError: string | null;
  showComposer: boolean;
  canAct: boolean;
};

export type PaneToolbarActions = {
  setMode(mode: "viewport" | "history"): void;
  openFind(): void;
  copyOutput(): Promise<void>;
  toggleComposer(): void;
  openKeyboard(): void;
  /** Read the pane again now; the History view re-reads its lines. */
  reread(): void;
  /** Choose the History count: stored, then read now when the pane is in that view. */
  historyLines(lines: number): void;
};

export type PaneToolbarEntry = { s: PaneToolbarState; a: PaneToolbarActions };

/**
 * What a tab's band shows: the toolbar of the pane it serves, out of what each pane last published.
 * The band's toolbar is one component for the whole tab, so moving the focus inside the tab only
 * changes its props; a toolbar mounted afresh for each pane would blur in again on every focus
 * change, like a page reloading.
 */
export class PaneToolbarBand {
  #serving = "";
  #entries = new Map<string, PaneToolbarEntry>();
  #current: PaneToolbarEntry | null = null;
  #listeners = new Set<() => void>();

  /** A pane's latest state and actions; shown at once when that pane is the one served. */
  publish(entry: PaneToolbarEntry): void {
    this.#entries.set(entry.s.key, entry);
    if (entry.s.key === this.#serving && entry !== this.#current) {
      this.#current = entry;
      this.#emit();
    }
  }

  /** The pane the band serves from now on: its last published entry, if it published one. */
  serve(key: string): void {
    if (key === this.#serving) return;
    this.#serving = key;
    const next = this.#entries.get(key) ?? null;
    if (next !== this.#current) {
      this.#current = next;
      this.#emit();
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  getSnapshot = (): PaneToolbarEntry | null => this.#current;

  #emit(): void {
    for (const listener of this.#listeners) listener();
  }
}

/**
 * The reading toolbar. Its state belongs to the pane it reads (mode, find, copy, prompt bar) and
 * arrives as one entry, so the same component serves it inline above a pane on its own or in the
 * shared band of a drawn tab layout.
 */
export function PaneToolbar({ s, a }: PaneToolbarEntry) {
  const reading = useReadingOptions();
  const state = useSession();
  const { status, hello, syncStatus, layouts } = state;
  const { t } = useT();
  const canRead = status === "online" && !!hello?.backends.some((b) => b.backend === "tui" && b.online) && syncStatus !== "syncing";
  const narrow = useMediaQuery("(width < 768px), (height < 500px)");
  const landscape = useMediaQuery("(height < 500px)");
  const copyLabel = !s.native && s.selection === "none" ? t("pane.copyVisible") : t("pane.copySelection");

  // Keep local marks in sync with the Explorer, including preference changes from another view.
  const muted = useSyncExternalStore(subscribePrefs, () => readList(PREFS.muted).includes(s.key));
  const locked = useSyncExternalStore(subscribePrefs, () => readList(PREFS.locked).includes(s.key));
  const zoomed = s.terminal.backend === "tui" && layouts.find((l) => l.tabId === s.terminal.tabId)?.zoomed === true;
  const [rename, setRename] = useState<{ terminal: Terminal; label: string; hello: typeof hello } | null>(null);
  const [confirmClose, setConfirmClose] = useState<{ terminal: Terminal; title: string; hello: typeof hello } | null>(null);
  const canWrite = (target: { terminal: Terminal; hello: typeof hello } | null) => !!target &&
    target.hello === session.state.hello && session.canAct && !!session.terminal(target.terminal.key);
  const [actionError, setActionError] = useState<string | null>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const cancelClose = useRef<HTMLButtonElement>(null);

  const crumbs = useMemo((): BreadcrumbItem[] => {
    if (s.terminal.backend === "tui") {
      return [
        { label: s.meta?.workspaceLabel ?? state.workspaces.find((space) => space.id === s.terminal.workspaceId)?.label ?? "Herdr" },
        ...(s.meta?.tabLabel ? [{ label: t("pane.tabCrumb", { tab: s.meta.tabLabel }) }] : []),
        { label: displayTitle(s.terminal, s.meta) },
      ];
    }
    return [
      { label: "herdr-core" },
      { label: displayTitle(s.terminal, s.meta) },
    ];
  }, [s.terminal, s.meta, state.workspaces, t]);

  // The details card the legacy header (removed by S1b) showed on hover: pane id, title, cwd, machine, agent, grid.
  const crumbTitle = displayTitle(s.terminal, s.meta);
  const detailsCard = (
    <div className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between gap-2 font-medium text-(--aui-ink)">
        <span>{crumbTitle}</span>
        <code>{s.terminal.id}</code>
      </div>
      {s.meta?.terminalTitle && s.meta.terminalTitle !== crumbTitle && (
        <div className="text-(--aui-muted)">Title: {s.meta.terminalTitle}</div>
      )}
      {s.terminal.cwd && (
        <div className="text-(--aui-muted)">
          CWD: <code className="break-all text-(--aui-ink)">{s.meta?.foregroundCwd ?? s.terminal.cwd}</code>
        </div>
      )}
      {s.terminal.machine && <div className="text-(--aui-muted)">Machine: {s.terminal.machine}</div>}
      {s.meta?.agentName && (
        <div className="text-(--aui-muted)">
          Agent: <Badge size="sm" tone="info">{s.meta.agentName}</Badge> {s.meta.agentSessionSource ? `(${s.meta.agentSessionSource})` : ""}
        </div>
      )}
      {s.meta?.cols && s.meta.rows && (
        <div className="text-(--aui-muted)">Grid: {s.meta.cols} × {s.meta.rows}</div>
      )}
    </div>
  );

  const canSplit = s.terminal.backend === "tui" && s.canAct && opAvailable(state, "pane.split", session.canAct, "tui") === "ok";
  const canZoom = s.terminal.backend === "tui" && opAvailable(state, "pane.zoom", session.canAct, "tui") === "ok";

  const run = (write: () => Promise<unknown>, ok?: string): void => {
    setActionError(null);
    // S3c: the inline line stays (the detail); the toast is the sentence + Retry (§8.8).
    void write().then(
      () => { if (ok !== undefined) notifyOk(ok); },
      (err: unknown) => {
        setActionError(err instanceof Error ? err.message : String(err));
        notifyError(err, { action: { label: t("error.retry"), onSelect: () => run(write, ok) } });
      },
    );
  };

  // Seven top-level rows. Related actions share a submenu so all named actions are retained.
  const path = s.meta?.foregroundCwd ?? s.terminal.cwd;
  const canCopy = s.native ? s.selection === "selected" : !!s.at;
  const canType = s.mounted && s.mode === "viewport" && s.canAct;
  const title = displayTitle(s.terminal, s.meta);
  const viewLabel = t("pane.view");
  const readingMenu: DropdownMenuItem[] = [
    ...(narrow ? (s.native ? [{ label: t("pane.viewLive"), checked: true }] : viewOptions(t, reading.historyLines).map(({ label, value }) => ({ label, checked: s.mode === value, onSelect: () => a.setMode(value) }))) : []),
    ...(narrow && !s.native && s.mode === "viewport" ? [{ label: t("pane.fold"), type: "checkbox" as const, checked: s.folded, onSelect: () => writeFold(s.folded ? "off" : "on") }] : []),
    { label: t("pane.keyboard"), icon: <Keyboard aria-hidden="true" />, disabled: !canType, onSelect: a.openKeyboard },
    { label: t(s.showComposer ? "pane.hideBar" : "pane.promptBar"), icon: <SquarePen aria-hidden="true" />, onSelect: a.toggleComposer },
  ];
  const paneMenu: DropdownMenuItem[] = [
    {
      label: t("pane.copy"),
      icon: <Copy aria-hidden="true" />,
      submenu: [
        { label: t("pane.copyId"), onSelect: () => run(() => navigator.clipboard.writeText(s.terminal.id), t("notify.copied")) },
        { label: t("pane.copyPath"), disabled: !path, onSelect: () => { if (path) run(() => navigator.clipboard.writeText(path), t("notify.copied")); } },
        ...(narrow ? [{ label: copyLabel, disabled: !canCopy, onSelect: () => void a.copyOutput() }] : []),
      ],
    },
    { label: t("pane.refresh"), icon: <RefreshCw className="size-3.5" aria-hidden="true" />, disabled: !canRead, onSelect: s.native ? () => run(() => session.refresh(), t("notify.refreshed")) : a.reread },
    { label: t("pane.rename"), icon: <Pencil className="size-3.5" aria-hidden="true" />, disabled: !s.canAct, onSelect: () => { menuTrigger.current?.focus({ preventScroll: true }); setActionError(null); setRename({ terminal: s.terminal, label: title, hello }); } },
    { label: t("pane.readingInput"), submenu: readingMenu },
    {
      label: t("pane.localOptions"),
      submenu: [
        { label: t(muted ? "pane.unmuteHere" : "pane.muteHere"), icon: <BellOff aria-hidden="true" />, onSelect: () => toggleIn(PREFS.muted, s.key) },
        { label: t(locked ? "pane.unlock" : "pane.lock"), icon: locked ? <Unlock aria-hidden="true" /> : <Lock aria-hidden="true" />, onSelect: () => toggleIn(PREFS.locked, s.key) },
      ],
    },
    {
      label: t("pane.layout"),
      divider: true,
      icon: <Columns2 aria-hidden="true" />,
      disabled: !canSplit && !canZoom,
      submenu: [
        { label: t(zoomed ? "pane.unzoom" : "pane.zoom"), icon: <Maximize2 aria-hidden="true" />, disabled: !canZoom, onSelect: () => run(() => session.zoomTuiPane(s.terminal.id, zoomed ? "off" : "on")) },
        { label: t("pane.splitRight"), disabled: !canSplit, onSelect: () => run(() => session.splitTuiPane(s.terminal, "right")) },
        { label: t("pane.splitDown"), disabled: !canSplit, onSelect: () => run(() => session.splitTuiPane(s.terminal, "down")) },
      ],
    },
    { label: t(s.terminal.backend === "hc" ? "pane.kill" : "pane.close"), divider: true, danger: true, disabled: !s.canAct, onSelect: () => { menuTrigger.current?.focus({ preventScroll: true }); setActionError(null); setConfirmClose({ terminal: s.terminal, title, hello }); } },
  ];

  const paneActions = (
    <DropdownMenu
      align="end"
      aria-label={t("pane.menu")}
      items={paneMenu}
      menuClassName="hv-shell-menu"
      header={narrow ? <code className="hv-pane-menu-grid">{s.grid.cols}×{s.grid.rows}</code> : undefined}
      trigger={({ triggerProps, toggle }) => (
        <IconButton {...triggerProps} ref={menuTrigger} data-testid="pane-actions" onClick={() => toggle()}
          size="sm" label={t("pane.menu")} icon={<MoreHorizontal className="size-3.5" aria-hidden="true" />} />
      )}
    />
  );
  const headerTarget = landscape ? document.getElementById("hv-landscape-pane-actions") : null;

  return (
    <div data-pane-id={s.terminal.id} data-grid-cols={s.grid.cols} data-grid-rows={s.grid.rows} className="hv-pane-toolbar flex items-center gap-2 border-b border-(--aui-border) bg-(--hv-rail)/60 px-3 text-[12px] text-(--aui-muted)">
      <div className="hv-pane-toolbar-crumb min-w-0 flex-1">
        <HoverCard content={detailsCard} align="end" width={290}>
          <span className="block min-w-0"><Breadcrumb items={crumbs} /></span>
        </HoverCard>
      </div>

      {/* Native xterm pages its own scrollback (Page Up/Down), so it gets a plain Live badge, not a view toggle. */}
      {!narrow && (s.native ? (
        <span className="hv-s2-badge">{t("pane.viewLive")}</span>
      ) : (
        <SegmentedControl aria-label={viewLabel} size="sm" options={viewOptions(t, reading.historyLines)} value={s.mode} onChange={a.setMode} />
      ))}

      {!narrow && !s.native && (
        <span className="hv-pane-toolbar-state text-[11px]" title={s.at ? t("pane.lastUpdate", { time: new Date(s.at).toLocaleTimeString() }) : undefined}>
          {t(s.error ? "pane.readFailed" : !canRead ? "pane.readPaused" : s.mode === "history" ? (s.at ? "pane.onDemand" : "pane.reading") : s.at ? "pane.viewLive" : "pane.opening")}
        </span>
      )}
      {!narrow && s.folded && s.mode === "viewport" && <span className="hv-s2-badge" title={t("pane.foldedColumns", { cols: s.grid.cols })}>{t("pane.fold")}</span>}
      {!narrow && s.terminal.status?.state === "working" && (
        <ThinkingLoader variant="plain" size="sm" phases={[t("pane.agentWorking", { agent: s.meta?.agentName ?? t("pane.agent") })]} />
      )}
      {!narrow && <code className="hv-pane-toolbar-grid font-(--aui-font-mono)" title={t("pane.grid")}>{s.grid.cols}×{s.grid.rows}</code>}
      <span className="hv-pane-toolbar-tools ml-auto flex items-center gap-1">
        <ReadingTools
          showHistory={!s.native}
          fold={s.native ? undefined : s.folded}
          onFold={s.native ? undefined : () => writeFold(s.folded ? "off" : "on")}
          historyLines={reading.historyLines}
          onHistoryLines={a.historyLines}
        />
        <Tooltip content={t("pane.find")}>
          <IconButton size="sm" label={t("pane.find")} icon={<Search className="size-3.5" aria-hidden="true" />} disabled={!s.mounted} onClick={a.openFind} />
        </Tooltip>
        {!narrow && <Tooltip content={copyLabel}>
          <IconButton
            size="sm"
            label={copyLabel}
            icon={s.copied ? <Check className="size-3.5 text-(--aui-success)" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            onClick={() => void a.copyOutput()}
            disabled={!canCopy}
          />
        </Tooltip>}
        {landscape ? (headerTarget && state.selected === s.key ? createPortal(paneActions, headerTarget) : null) : paneActions}
      </span>

      <Dialog open={rename !== null} onOpenChange={(open) => { if (!open) setRename(null); }} title={t("pane.rename")} size="sm">
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!rename?.label.trim() || !canWrite(rename)) return;
              const { terminal, label } = rename;
              setRename(null);
              run(() => session.renameTerminal(terminal, label));
            }}
          >
            <TextField label={t("pane.label")} value={rename?.label ?? ""} maxLength={120} onChange={(event) => setRename((value) => value && { ...value, label: event.target.value })} />
            <Button type="submit" variant="primary" disabled={!canWrite(rename) || !rename?.label.trim()}>{t("shell.save")}</Button>
          </form>
      </Dialog>
      {rename === null && actionError && <p role="alert" className="hv-pane-toolbar-error m-0 px-3 py-1 text-xs text-(--aui-danger)">{actionError}</p>}
      <Dialog
        role="alertdialog"
        open={confirmClose !== null}
        onOpenChange={(open) => { if (!open) setConfirmClose(null); }}
        title={t(confirmClose?.terminal.backend === "hc" ? "pane.kill" : "pane.close")}
        description={t("pane.closeConfirm", { pane: confirmClose?.title ?? "" })}
        size="sm"
        initialFocus={cancelClose}
        closeOnBackdrop={false}
        closeButton={false}
        footer={(
          <>
            <Button ref={cancelClose} variant="secondary" onClick={() => setConfirmClose(null)}>{t("shell.cancel")}</Button>
            <Button variant="destructive" disabled={!canWrite(confirmClose)} onClick={() => {
              if (!confirmClose || !canWrite(confirmClose)) return;
              const { terminal } = confirmClose;
              setConfirmClose(null);
              run(() => session.closeTerminal(terminal));
            }}>
              {t(confirmClose?.terminal.backend === "hc" ? "pane.kill" : "pane.close")}
            </Button>
          </>
        )}
      />
    </div>
  );
}

/** The band of a drawn tab layout: the toolbar of whichever pane the layout serves. */
export function BandToolbar({ band }: { band: PaneToolbarBand }) {
  const entry = useSyncExternalStore(band.subscribe, band.getSnapshot, band.getSnapshot);
  return entry ? <PaneToolbar {...entry} /> : null;
}
