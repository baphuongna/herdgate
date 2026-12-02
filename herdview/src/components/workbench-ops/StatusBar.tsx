import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { HEADER_SLOT_QUERY } from "@/lib/client/use-phone";
import { createPortal } from "react-dom";
import { PanelBottomClose, PanelBottomOpen } from "lucide-react";
import { displayTitle } from "@/lib/model";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { useSession } from "@/lib/client/session";
import { useT } from "@/lib/i18n";
import { backendOnline } from "@/components/workbench/availability";
import { branchesOn } from "@/components/workbench/s5Prefs";
import { forgetWorktrees, subscribeWorktrees, worktreesFor, worktreesSnapshot } from "@/components/workbench/worktreeCache";
import type { WorktreeRef } from "@/components/workbench/s5";
import "@/styles/s5.css";

/**
 * `s5.statusBar`: `"show" | "hide"`. Fold by default on compact and short screens without
 * persisting a choice on load or on resize.
 */
export const STATUS_BAR_KEY = "s5.statusBar";
export type StatusBarPref = "show" | "hide";

export const COMPACT_QUERY = "(width < 768px), (height < 500px)";

function subscribeStatusBar(listener: () => void): () => void {
  const unsubscribe = subscribePrefs(listener);
  const media = window.matchMedia(COMPACT_QUERY);
  media.addEventListener("change", listener);
  return () => { unsubscribe(); media.removeEventListener("change", listener); };
}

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
  const value = useSyncExternalStore(subscribeStatusBar, statusBarPref, statusBarPref);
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
  const { t } = useT();
  const { shown, toggle } = useStatusBar();
  const [short, setShort] = useState(() => typeof window !== "undefined" && window.matchMedia(HEADER_SLOT_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(HEADER_SLOT_QUERY);
    const update = (): void => setShort(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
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
      return ["herdr-core", displayTitle(terminal, meta)];
    }
    const workspaceId = terminal.workspaceId;
    const tree = workspaceId ? trees.find((item) => item.workspaceId === workspaceId) : undefined;
    return [
      t("status.session"),
      meta?.workspaceLabel ?? workspaces.find((space) => space.id === workspaceId)?.label ?? "Herdr",
      ...(tree?.branch ? [tree.branch] : []),
      displayTitle(terminal, meta),
    ];
  }, [terminal, meta, trees, workspaces, t]);

  const reach = status === "online" ? t(hello?.scope === "act" ? "status.interactive" : "status.readOnly") : t(`status.${status}`);
  const onlineBackends = hello?.backends.filter((backend) => backend.online) ?? [];
  const unsettled = onlineBackends.find(({ backend }) => inventory[backend] !== "current");
  const inventoryNote = syncStatus !== "ready" ? t(`status.${syncStatus}`)
    : unsettled ? t(`status.${inventory[unsettled.backend]}`)
    : t(onlineBackends.length ? "status.current" : "status.unavailable");
  const foldLabel = t(shown ? "status.hide" : "status.show");
  const fold = (
    <button
      type="button"
      className="hv-s5-statusbar-fold"
      aria-label={foldLabel}
      title={foldLabel}
      aria-pressed={shown}
      onClick={toggle}
      data-testid="s5-statusbar-toggle"
      /* A 22 px line cannot hold a 44 px thumb target; the coarse audit reports this one as band-limited. */
      data-hit={shown ? "line" : undefined}
    >
      {shown
        ? <PanelBottomClose size={13} aria-hidden="true" />
        : <PanelBottomOpen size={13} aria-hidden="true" />}
    </button>
  );

  if (!shown) {
    const chip = (
      <div className="hv-s5-statusbar-min" data-testid="s5-statusbar-min" role="status" aria-label={t("status.workbench")}>
        {fold}
      </div>
    );
    // Folded: landscape folds the chip into the header slot; a coarse compact frame docks it in
    // the chat row's own slot (the screen corner has no free 44 px box); anything else keeps the
    // floating corner chip.
    const compact = typeof window !== "undefined" && window.matchMedia(COMPACT_QUERY).matches;
    const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    const slot = short
      ? document.getElementById("hv-landscape-status")
      : compact && coarse ? document.getElementById("hv-dock-status") : null;
    return slot ? createPortal(chip, slot) : chip;
  }

  // Everything the columns don't say — the tab, the counts, the inventory detail and the last
  // event — stays readable in one tooltip on the same single line.
  const title = [
    detail ?? (where ? where.join(" › ") : t("status.noPane")),
    ...(meta?.tabLabel ? [`Tab: ${meta.tabLabel}`] : []),
    `${terminals.length} panes, ${workspaces.length} spaces`,
    `Host: ${hello?.scope === "act" ? "interactive" : "read only"}`,
    `Inventory: hc ${inventory.hc}, tui ${inventory.tui}${syncStatus === "ready" ? "" : ` (${syncStatus})`}`,
    ...(waiting > 0 ? [`${waiting} waiting`] : []),
    ...(lastEvent ? [`Last event: ${lastEvent.backend} ${lastEvent.type}`] : []),
  ].join("\n");

  return (
    <div className="hv-s5-statusbar" role="status" aria-label={t("status.workbench")} data-testid="s5-statusbar" title={title}>
      <span className="hv-s5-statusbar-col hv-s5-statusbar-path">
        {where ? where.join(" › ") : t("status.noPane")}
      </span>
      <span className="hv-s5-statusbar-col" title={`Host: ${hello?.scope === "act" ? "interactive" : "read only"}`}>{reach}</span>
      <span className="hv-s5-statusbar-col" title={`Inventory: hc ${inventory.hc}, tui ${inventory.tui}${syncStatus === "ready" ? "" : ` (${syncStatus})`}`}>
        {inventoryNote}
      </span>
      {waiting > 0 && (
        <span className="hv-s5-statusbar-col hv-s5-statusbar-waiting" title={`${waiting} pane(s) waiting for you`}>
          {t("nav.needsYou", { n: waiting })}
        </span>
      )}
      {fold}
    </div>
  );
}
