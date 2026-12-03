/* The reading toolbar of a tui pane, and the band a drawn tab layout shares between its panes. */
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, History, Keyboard, MessageSquare, Monitor, MoreHorizontal, PanelBottom, RefreshCw, Search } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import { IconButton } from "@confluence/components/icon-button/index";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import { ThinkingLoader } from "@confluence/components/thinking-loader/index";
import { Tooltip } from "@confluence/components/tooltip/index";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { useSession } from "@/lib/client/session";
import { usePhone } from "@/lib/client/use-phone";
import { Menu, type MenuGroup, type MenuItem } from "@/components/kit/Menu";
import type { DropdownMenuItem } from "@confluence/components/dropdown-menu/index";
import { writeFold } from "@/lib/client/read-options";
import { ReadingTools, useReadingOptions } from "./ReadingTools";
import { OPEN_SESSION_EVENT, type OpenPaneSession } from "@/components/chat/DecisionCard";

/**
 * A15: the History label names the count in force, so a phone that asked for 2000 lines reads
 * "History (2000)" — the count itself is chosen in the reading tools.
 */
const viewOptions = (historyLines: number): SegmentOption<"viewport" | "history">[] => [
  { value: "viewport", label: "Viewport" },
  { value: "history", label: `History (${historyLines})` },
];

/**
 * Desktop: the pane header's tool slot (TerminalPane). When a pane provides one, the reading toolbar
 * is not a row of its own: a status dot, the reading tools, find, copy and one ⋯ join the header row.
 */
export const PaneHeaderSlot = createContext<HTMLElement | null>(null);

export type PaneToolbarState = {
  key: string;
  paneId: string;
  terminal: Terminal;
  meta?: TerminalMeta;
  grid: { cols: number; rows: number };
  mode: "viewport" | "history";
  native?: boolean;
  /** A Herdr TUI pane: who owns its PTY size — `control` this device while it is focused, `observe` the Herdr TUI. */
  lease?: "observe" | "control" | "denied";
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
export function PaneToolbar({ s, a, paneActions }: PaneToolbarEntry & {
  /** Phone: the pane header's own actions (rename, lock, mute …), shown in the same menu so the pane has one ⋯. */
  paneActions?: readonly DropdownMenuItem[];
}) {
  const reading = useReadingOptions();
  const { status, hello, syncStatus } = useSession();
  // The pane's own backend decides: an hc stream reads on while the Herdr TUI is down.
  const canRead = status === "online" && !!hello?.backends.some((b) => b.backend === s.terminal.backend && b.online) && syncStatus !== "syncing";
  const copyLabel = !s.native && s.selection === "none" ? "Copy visible output" : "Copy selection";
  const phone = usePhone();
  const copyDisabled = s.native ? s.selection !== "selected" : !s.at;
  const keyboardDisabled = !s.mounted || s.mode !== "viewport" || !s.canAct;
  const statusText = s.error ? "update failed" : !canRead ? "paused" : s.mode === "history" ? (s.at ? "on demand" : "reading…") : s.at ? (s.lease === "control" ? "Live · size from web" : s.lease === "observe" ? "Live · size from Herdr" : "Live") : "opening…";
  const updatedAt = s.at ? `Last update ${new Date(s.at).toLocaleTimeString()}` : undefined;
  const headerSlot = useContext(PaneHeaderSlot);
  if (!phone && headerSlot) {
    return createPortal(
      <HeaderTools
        s={s}
        a={a}
        paneActions={paneActions}
        canRead={canRead}
        statusText={statusText}
        updatedAt={updatedAt}
        copyLabel={copyLabel}
        copyDisabled={copyDisabled}
        keyboardDisabled={keyboardDisabled}
      />,
      headerSlot,
    );
  }
  if (phone) {
    return (
      <PhoneToolbar
        s={s}
        a={a}
        paneActions={paneActions}
        canRead={canRead}
        statusText={statusText}
        updatedAt={updatedAt}
        copyLabel={copyLabel}
        copyDisabled={copyDisabled}
        keyboardDisabled={keyboardDisabled}
      />
    );
  }
  return (
    <div className="hv-pane-toolbar flex flex-wrap items-center gap-2 border-b border-(--aui-border) bg-(--hv-rail)/60 px-3 py-1.5 text-[12px] text-(--aui-muted)">
      {!s.native && <SegmentedControl aria-label="Pane view" size="sm" options={viewOptions(reading.historyLines)} value={s.mode} onChange={a.setMode} />}
      <span className="text-[11px]" title={updatedAt}>{statusText}</span>
      {s.folded && s.mode === "viewport" && <span className="hv-s2-badge" title={`Wrapped to the screen (${s.grid.cols} columns folded)`}>Fold</span>}
      {s.terminal.status?.state === "working" && (
        <ThinkingLoader variant="plain" size="sm" phases={[s.terminal.status.msg ?? `${s.meta?.agentName ?? "Agent"} working…`]} />
      )}
      <span className="ml-auto flex items-center gap-2">
        <code className="hidden font-(--aui-font-mono) text-[11px] sm:inline">{s.grid.cols}×{s.grid.rows}</code>
        <ReadingTools
          showHistory={!s.native}
          fold={s.native ? undefined : s.folded}
          onFold={s.native ? undefined : () => writeFold(s.folded ? "off" : "on")}
          historyLines={reading.historyLines}
          onHistoryLines={a.historyLines}
        />
        <Tooltip content="Find in pane (Mod+F)">
          <IconButton size="sm" label="Find in pane" icon={<Search className="size-3.5" aria-hidden="true" />} disabled={!s.mounted} onClick={a.openFind} />
        </Tooltip>
        <Tooltip content={copyLabel}>
          <IconButton
            size="sm"
            label={copyLabel}
            icon={s.copied ? <Check className="size-3.5 text-(--aui-success)" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            onClick={() => void a.copyOutput()}
            disabled={copyDisabled}
          />
        </Tooltip>
        {!s.native && <Tooltip content="Read the pane again now">
          <IconButton size="sm" label="Re-read pane" icon={<RefreshCw className="size-3.5" aria-hidden="true" />} disabled={!canRead} onClick={a.reread} />
        </Tooltip>}
        <IconButton label="Keyboard" size="sm" icon={<Keyboard className="size-3.5" aria-hidden="true" />} disabled={keyboardDisabled} onClick={a.openKeyboard} />
        <Button size="sm" variant="ghost" onClick={a.toggleComposer}>
          {s.showComposer ? "Hide bar" : "Prompt bar"}
        </Button>
      </span>
    </div>
  );
}

/** The header slot a phone's pane tools move into (App.tsx), found once it is in the document. */
const PHONE_SLOT_ID = "hv-landscape-pane-actions";

function usePhoneSlot(): HTMLElement | null {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(document.getElementById(PHONE_SLOT_ID));
  }, []);
  return slot;
}

/**
 * Phone (03/12/2026, owner's direction: "header has two rows, make it one"): the reading toolbar is
 * not a row of its own. Its tools move into the app header's pane slot, beside the pane picker:
 * a status dot (the words are its tooltip), the reading tools and one ⋯ holding the view switch,
 * find, copy, re-read, keyboard, prompt bar and the pane header's actions. Where the header has no
 * slot (a view without the workbench header) the same cluster draws as a thin row in place.
 */
function PhoneToolbar({ s, a, paneActions, canRead, statusText, updatedAt, copyLabel, copyDisabled, keyboardDisabled }: PaneToolbarEntry & {
  paneActions?: readonly DropdownMenuItem[];
  canRead: boolean;
  statusText: string;
  updatedAt?: string;
  copyLabel: string;
  copyDisabled: boolean;
  keyboardDisabled: boolean;
}) {
  const reading = useReadingOptions();
  const slot = usePhoneSlot();
  const tone = s.error ? "error" : !canRead ? "paused" : s.terminal.status?.state === "working" ? "working" : s.at ? "live" : "opening";
  const tools: ReactNode = (
    <span className="hv-phone-tools" data-pane={s.key}>
      <span className="hv-phone-status" data-tone={tone} role="status" aria-label={statusText} title={updatedAt ? `${statusText} · ${updatedAt}` : statusText} />
      <ReadingTools
        showHistory={!s.native}
        fold={s.native ? undefined : s.folded}
        onFold={s.native ? undefined : () => writeFold(s.folded ? "off" : "on")}
        historyLines={reading.historyLines}
        onHistoryLines={a.historyLines}
      />
      <Menu
        label="Pane tools"
        groups={toolGroups({ s, a, paneActions, canRead, copyLabel, copyDisabled, keyboardDisabled, historyLines: reading.historyLines, withFindCopy: true })}
        trigger={({ triggerProps }) => (
          <IconButton {...triggerProps} size="sm" label="Pane tools" icon={s.copied ? <Check className="size-3.5 text-(--aui-success)" aria-hidden="true" /> : <MoreHorizontal className="size-3.5" aria-hidden="true" />} />
        )}
      />
    </span>
  );
  // The marker stays in the pane, so the pane's CSS still knows its header actions moved (phone-compact.css).
  return (
    <div className="hv-pane-toolbar" data-phone="" data-in-header={slot ? "" : undefined} data-pane-actions={paneActions ? "" : undefined}>
      {slot ? createPortal(tools, slot) : tools}
    </div>
  );
}

type ToolProps = PaneToolbarEntry & {
  paneActions?: readonly DropdownMenuItem[];
  canRead: boolean;
  copyLabel: string;
  copyDisabled: boolean;
  keyboardDisabled: boolean;
};

/** How the dock's Mod+J reads on this platform. */
const MOD_J = typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform) ? "⌘J" : "Ctrl+J";

/** The ⋯ of a pane: the view, reading again, keyboard and prompt bar, then the pane's own actions. */
function toolGroups({ s, a, paneActions, canRead, copyLabel, copyDisabled, keyboardDisabled, historyLines, withFindCopy, openSession }: Omit<ToolProps, "a" | "s"> & Pick<PaneToolbarEntry, "s" | "a"> & {
  historyLines: number;
  /** Desktop: the chat dock's own row is gone, so its sheet opens from here (and Mod+J). */
  openSession?: () => void;
  /** Phone: find and copy live in the menu; the desktop header shows them as buttons. */
  withFindCopy: boolean;
}): MenuGroup[] {
  return [
    ...(!s.native ? [{ entries: [
      { label: "Viewport", icon: <Monitor className="size-3.5" aria-hidden="true" />, checked: s.mode === "viewport", onSelect: () => a.setMode("viewport") },
      { label: `History (${historyLines})`, icon: <History className="size-3.5" aria-hidden="true" />, checked: s.mode === "history", onSelect: () => a.setMode("history") },
    ] }] : []),
    { entries: [
      withFindCopy && { label: "Find in pane", icon: <Search className="size-3.5" aria-hidden="true" />, disabled: !s.mounted, onSelect: a.openFind },
      withFindCopy && { label: copyLabel, icon: <Copy className="size-3.5" aria-hidden="true" />, disabled: copyDisabled, onSelect: () => void a.copyOutput() },
      !s.native && { label: "Re-read pane", icon: <RefreshCw className="size-3.5" aria-hidden="true" />, disabled: !canRead, onSelect: a.reread },
    ] },
    { entries: [
      { label: "Keyboard", icon: <Keyboard className="size-3.5" aria-hidden="true" />, disabled: keyboardDisabled, onSelect: a.openKeyboard },
      { label: s.showComposer ? "Hide prompt bar" : "Show prompt bar", icon: <PanelBottom className="size-3.5" aria-hidden="true" />, checked: s.showComposer, onSelect: a.toggleComposer },
      openSession && { label: "Open session", icon: <MessageSquare className="size-3.5" aria-hidden="true" />, shortcut: MOD_J, onSelect: openSession },
    ] },
    ...(paneActions?.length ? [{ entries: paneActions.map(toMenuItem) }] : []),
  ];
}

/**
 * Desktop (03/12/2026, owner: "History tab is not needed, fold the rest into ⋯"): the toolbar joins
 * the pane header row. What stays in sight: the status dot (its words, the grid and the last update
 * are its tooltip), a working agent's loader, the reading tools, find and copy. Everything else —
 * the Viewport/History switch, re-read, keyboard, the prompt bar and the pane's own actions — is
 * one ⋯ menu.
 */
function HeaderTools({ s, a, paneActions, canRead, statusText, updatedAt, copyLabel, copyDisabled, keyboardDisabled }: ToolProps & { statusText: string; updatedAt?: string }) {
  const reading = useReadingOptions();
  const set = useRef<HTMLSpanElement>(null);
  // The dock serves the selected pane only; a split's other pane offers no item that would do nothing.
  const { selected } = useSession();
  // The dock listens on the terminal panel; the header sits inside that panel, so the event bubbles
  // there from here (the menu itself renders in a portal, outside it). Focus returns to the ⋯.
  const openSession = (): void => {
    const host = set.current;
    const opener = host?.querySelector<HTMLButtonElement>('button[aria-label="Pane tools"]');
    if (!host || !opener) return;
    host.dispatchEvent(new CustomEvent<OpenPaneSession>(OPEN_SESSION_EVENT, { bubbles: true, detail: { key: s.key, opener } }));
  };
  const tone = s.error ? "error" : !canRead ? "paused" : s.terminal.status?.state === "working" ? "working" : s.at ? "live" : "opening";
  const history = s.mode === "history" ? ` · History (${reading.historyLines})` : "";
  const tip = [`${statusText}${history}`, `${s.grid.cols}×${s.grid.rows}`, ...(s.folded && s.mode === "viewport" ? ["Folded to the screen"] : []), ...(updatedAt ? [updatedAt] : [])].join(" · ");
  return (
    <span ref={set} className="hv-pane-header-tools__set" data-pane={s.key} data-testid="pane-header-tools">
      {s.terminal.status?.state === "working" && (
        <ThinkingLoader variant="plain" size="sm" phases={[s.terminal.status.msg ?? `${s.meta?.agentName ?? "Agent"} working…`]} />
      )}
      {s.mode === "history" && !s.native && (
        <button type="button" className="hv-pane-header-tools__mode" title="Back to the live viewport" onClick={() => a.setMode("viewport")}>
          History
        </button>
      )}
      <Tooltip content={tip}>
        <span className="hv-pane-status" data-tone={tone} role="status" aria-label={tip} tabIndex={0} />
      </Tooltip>
      <ReadingTools
        showHistory={!s.native}
        fold={s.native ? undefined : s.folded}
        onFold={s.native ? undefined : () => writeFold(s.folded ? "off" : "on")}
        historyLines={reading.historyLines}
        onHistoryLines={a.historyLines}
      />
      <Tooltip content="Find in pane (Mod+F)">
        <IconButton size="sm" label="Find in pane" icon={<Search className="size-3.5" aria-hidden="true" />} disabled={!s.mounted} onClick={a.openFind} />
      </Tooltip>
      <Tooltip content={copyLabel}>
        <IconButton
          size="sm"
          label={copyLabel}
          icon={s.copied ? <Check className="size-3.5 text-(--aui-success)" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          onClick={() => void a.copyOutput()}
          disabled={copyDisabled}
        />
      </Tooltip>
      <Menu
        label="Pane tools"
        align="end"
        groups={toolGroups({ s, a, paneActions, canRead, copyLabel, copyDisabled, keyboardDisabled, historyLines: reading.historyLines, withFindCopy: false, openSession: selected === s.key ? openSession : undefined })}
        trigger={({ triggerProps }) => (
          <IconButton {...triggerProps} size="sm" label="Pane tools" icon={<MoreHorizontal className="size-3.5" aria-hidden="true" />} />
        )}
      />
    </span>
  );
}

/** A pane-header item as a kit menu entry (the kit menu draws its own dividers between groups). */
function toMenuItem(item: DropdownMenuItem): MenuItem {
  return { label: item.label, onSelect: item.onSelect, danger: item.danger, disabled: item.disabled, checked: item.checked, icon: item.icon };
}

/** The band of a drawn tab layout: the toolbar of whichever pane the layout serves. */
export function BandToolbar({ band }: { band: PaneToolbarBand }) {
  const entry = useSyncExternalStore(band.subscribe, band.getSnapshot, band.getSnapshot);
  return entry ? <PaneToolbar {...entry} /> : null;
}
