/* The reading toolbar of a tui pane, and the band a drawn tab layout shares between its panes. */
import { useSyncExternalStore } from "react";
import { Check, Copy, Keyboard, RefreshCw, Search } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import { IconButton } from "@confluence/components/icon-button/index";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import { ThinkingLoader } from "@confluence/components/thinking-loader/index";
import { Tooltip } from "@confluence/components/tooltip/index";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { useSession } from "@/lib/client/session";
import { writeFold } from "@/lib/client/read-options";
import { ReadingTools, useReadingOptions } from "./ReadingTools";

/**
 * A15: the History label names the count in force, so a phone that asked for 2000 lines reads
 * "History (2000)" — the count itself is chosen in the reading tools.
 */
const viewOptions = (historyLines: number): SegmentOption<"viewport" | "history">[] => [
  { value: "viewport", label: "Viewport" },
  { value: "history", label: `History (${historyLines})` },
];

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
export function PaneToolbar({ s, a }: PaneToolbarEntry) {
  const reading = useReadingOptions();
  const { status, hello, syncStatus } = useSession();
  const canRead = status === "online" && !!hello?.backends.some((b) => b.backend === "tui" && b.online) && syncStatus !== "syncing";
  const copyLabel = !s.native && s.selection === "none" ? "Copy visible output" : "Copy selection";
  return (
    <div className="hv-pane-toolbar flex flex-wrap items-center gap-2 border-b border-(--aui-border) bg-(--hv-rail)/60 px-3 py-1.5 text-[12px] text-(--aui-muted)">
      {!s.native && <SegmentedControl aria-label="Pane view" size="sm" options={viewOptions(reading.historyLines)} value={s.mode} onChange={a.setMode} />}
      <span className="text-[11px]" title={s.at ? `Last update ${new Date(s.at).toLocaleTimeString()}` : undefined}>
        {s.error ? "update failed" : !canRead ? "paused" : s.mode === "history" ? (s.at ? "on demand" : "reading…") : s.at ? (s.lease === "control" ? "Live · size from web" : s.lease === "observe" ? "Live · size from Herdr" : "Live") : "opening…"}
      </span>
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
            disabled={s.native ? s.selection !== "selected" : !s.at}
          />
        </Tooltip>
        {!s.native && <Tooltip content="Read the pane again now">
          <IconButton size="sm" label="Re-read pane" icon={<RefreshCw className="size-3.5" aria-hidden="true" />} disabled={!canRead} onClick={a.reread} />
        </Tooltip>}
        <IconButton label="Keyboard" size="sm" icon={<Keyboard className="size-3.5" aria-hidden="true" />} disabled={!s.mounted || s.mode !== "viewport" || !s.canAct} onClick={a.openKeyboard} />
        <Button size="sm" variant="ghost" onClick={a.toggleComposer}>
          {s.showComposer ? "Hide bar" : "Prompt bar"}
        </Button>
      </span>
    </div>
  );
}

/** The band of a drawn tab layout: the toolbar of whichever pane the layout serves. */
export function BandToolbar({ band }: { band: PaneToolbarBand }) {
  const entry = useSyncExternalStore(band.subscribe, band.getSnapshot, band.getSnapshot);
  return entry ? <PaneToolbar {...entry} /> : null;
}
