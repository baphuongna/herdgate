import { useEffect, useMemo, useSyncExternalStore } from "react";
import { PanelBottomClose, PanelBottomOpen } from "lucide-react";
import { displayTitle } from "@/lib/model";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { useSession } from "@/lib/client/session";
import { backendOnline } from "@/components/workbench/availability";
import { branchesOn } from "@/components/workbench/s5Prefs";
import { forgetWorktrees, subscribeWorktrees, worktreesFor, worktreesSnapshot } from "@/components/workbench/worktreeCache";
import type { WorktreeRef } from "@/components/workbench/s5";
import "@/styles/s5.css";

/**
 * `s5.statusBar`: `"show" | "hide"`. Read with a function default so the *runtime* rule can differ
 * by width (desktop shows it, `compact` hides it) without rewriting the stored choice on load.
 */
export const STATUS_BAR_KEY = "s5.statusBar";
export type StatusBarPref = "show" | "hide";

/** The width the workbench itself calls `compact` (`App.tsx`, `PHONE`). */
export const COMPACT_QUERY = "(width < 768px)";

export function statusBarPref(): StatusBarPref {
  const stored = getPref<string>(STATUS_BAR_KEY, "");
  if (stored === "show" || stored === "hide") return stored;
  const compact = typeof window !== "undefined" && window.matchMedia(COMPACT_QUERY).matches;
  return compact ? "hide" : "show";
}

export function setStatusBarPref(value: StatusBarPref): void {
  setPref(STATUS_BAR_KEY, value);
}

/** Toggles the bar for this device and returns the new value. */
export function toggleStatusBar(): StatusBarPref {
  const next: StatusBarPref = statusBarPref() === "show" ? "hide" : "show";
  setStatusBarPref(next);
  return next;
}

/** The bottom-bar preference, re-read on every pref write (one store, no per-call state). */
export function useStatusBar(): { shown: boolean; toggle: () => void } {
  const value = useSyncExternalStore(subscribePrefs, statusBarPref, statusBarPref);
  return { shown: value === "show", toggle: () => setStatusBarPref(value === "show" ? "hide" : "show") };
}

/**
 * D14, made small: one 22 px line — where the pane is (PC › workspace › branch), the host's reach and
 * the inventory state, with everything secondary folded into `title`. A short icon button folds the
 * bar away; folded, it leaves a 20 px button in the corner instead of a row.
 */
export function StatusBar({
  worktrees = [],
  waiting = 0,
}: {
  worktrees?: readonly WorktreeRef[];
  waiting?: number;
}): React.ReactNode {
  const { status, hello, terminals, workspaces, selected, metaByKey, inventory, syncStatus, lastEvent, detail, snapshotAt } = useSession();
  const { shown, toggle } = useStatusBar();
  // D13/D14: the branch on the status line comes from `worktree.list` only — never from a path
  // guess — through the same cache and the same opt-in the Explorer uses.
  const listed = useSyncExternalStore(subscribeWorktrees, worktreesSnapshot);
  const online = backendOnline({ status, hello }, "tui");
  useEffect(() => {
    if (!online || !branchesOn()) { forgetWorktrees(); return; }
    worktreesFor(snapshotAt);
  }, [online, snapshotAt, listed]);
  const trees: readonly WorktreeRef[] = worktrees.length > 0 ? worktrees : listed;
  const terminal = selected ? terminals.find((item) => item.key === selected) ?? null : null;
  const meta = terminal ? metaByKey[terminal.key] : undefined;

  const where = useMemo(() => {
    if (!terminal) return null;
    if (terminal.backend === "hc") {
      return [terminal.machine ?? "herdr-core", displayTitle(terminal, meta)];
    }
    const workspaceId = terminal.workspaceId;
    const tree = workspaceId ? trees.find((item) => item.workspaceId === workspaceId) : undefined;
    return [
      "Herdr session",
      meta?.workspaceLabel ?? workspaceId ?? "workspace",
      ...(tree?.branch ? [tree.branch] : []),
      displayTitle(terminal, meta),
    ];
  }, [terminal, meta, trees]);

  const reach = status === "online" ? (hello?.scope === "act" ? "interactive" : "read only") : status;
  const inventoryNote = inventory.hc === "current" && inventory.tui === "current" ? "current"
    : inventory.tui !== "current" ? `tui ${inventory.tui}`
      : `hc ${inventory.hc}`;

  const foldLabel = shown ? "Hide the status bar" : "Show the status bar";
  const fold = (
    <button
      type="button"
      className="hv-s5-statusbar-fold"
      aria-label={foldLabel}
      title={foldLabel}
      aria-pressed={shown}
      onClick={toggle}
      data-testid="s5-statusbar-toggle"
    >
      {shown
        ? <PanelBottomClose size={13} aria-hidden="true" />
        : <PanelBottomOpen size={13} aria-hidden="true" />}
    </button>
  );

  if (!shown) {
    return (
      <div className="hv-s5-statusbar-min" data-testid="s5-statusbar-min" role="status" aria-label="Workbench status">
        {fold}
      </div>
    );
  }

  // Everything the old double row said, folded into one tooltip on the same single line: the tab, the
  // counts, the inventory detail and the last event are still readable, they just are not a second row.
  const title = [
    detail ?? (where ? where.join(" › ") : "No pane selected"),
    ...(meta?.tabLabel ? [`Tab: ${meta.tabLabel}`] : []),
    `${terminals.length} panes · ${workspaces.length} workspaces`,
    `Host: ${reach}`,
    `Inventory: hc ${inventory.hc}, tui ${inventory.tui}${syncStatus === "ready" ? "" : ` (${syncStatus})`}`,
    ...(waiting > 0 ? [`${waiting} waiting`] : []),
    ...(lastEvent ? [`Last event: ${lastEvent.backend} ${lastEvent.type}`] : []),
  ].join("\n");

  return (
    <div className="hv-s5-statusbar" role="status" aria-label="Workbench status" data-testid="s5-statusbar" title={title}>
      <span className="hv-s5-statusbar-path">
        {where ? where.join(" › ") : "No pane selected"}
      </span>
      <span className="hv-s5-statusbar-sep" aria-hidden="true">·</span>
      <span>{reach}</span>
      <span className="hv-s5-statusbar-sep" aria-hidden="true">·</span>
      <span title={`Inventory: hc ${inventory.hc}, tui ${inventory.tui}`}>{syncStatus === "ready" ? inventoryNote : syncStatus}</span>
      {waiting > 0 && (
        <>
          <span className="hv-s5-statusbar-sep" aria-hidden="true">·</span>
          <span className="hv-s5-statusbar-waiting" title={`${waiting} pane(s) waiting for you`}>{waiting} waiting</span>
        </>
      )}
      {lastEvent && (
        <span className="hv-s5-statusbar-event">{lastEvent.backend}: {lastEvent.type}</span>
      )}
      {fold}
    </div>
  );
}
