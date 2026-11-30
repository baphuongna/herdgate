import { useEffect, useMemo, useSyncExternalStore } from "react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { displayTitle } from "@/lib/model";
import { useSession } from "@/lib/client/session";
import { backendOnline } from "@/components/workbench/availability";
import { branchesOn } from "@/components/workbench/s5Prefs";
import { forgetWorktrees, subscribeWorktrees, worktreesFor, worktreesSnapshot } from "@/components/workbench/worktreeCache";
import type { WorktreeRef } from "@/components/workbench/s5";
import "@/styles/s5.css";

/**
 * D14: the desktop status line under the workbench — where the pane is (PC › workspace › branch),
 * how the host is reached, what is waiting, and what the inventory last heard. It only reports
 * what the snapshot and the hello say; it never infers a machine from a display name.
 */
export function StatusBar({
  worktrees = [],
  waiting = 0,
}: {
  worktrees?: readonly WorktreeRef[];
  waiting?: number;
}): React.ReactNode {
  const { status, hello, terminals, selected, metaByKey, inventory, syncStatus, lastEvent, detail, snapshotAt } = useSession();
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
      meta?.tabLabel ? `tab ${meta.tabLabel}` : null,
      displayTitle(terminal, meta),
    ].filter((part): part is string => !!part);
  }, [terminal, meta, trees]);

  const reach = status === "online" ? (hello?.scope === "act" ? "interactive" : "read only") : status;
  const inventoryNote = inventory.hc === "current" && inventory.tui === "current" ? "current"
    : inventory.tui !== "current" ? `tui ${inventory.tui}`
      : `hc ${inventory.hc}`;

  return (
    <div className="hv-s5-statusbar" role="status" aria-label="Workbench status" data-testid="s5-statusbar">
      <span className="hv-s5-statusbar-path" title={detail ?? undefined}>
        {where ? where.join(" › ") : "No pane selected"}
      </span>
      <span className="hv-s5-statusbar-sep" aria-hidden="true">·</span>
      <span>{reach}</span>
      <span className="hv-s5-statusbar-sep" aria-hidden="true">·</span>
      <span title={`Inventory: hc ${inventory.hc}, tui ${inventory.tui}`}>{syncStatus === "ready" ? inventoryNote : syncStatus}</span>
      {waiting > 0 && (
        <>
          <span className="hv-s5-statusbar-sep" aria-hidden="true">·</span>
          <Badge size="sm" tone="warning">{waiting} waiting</Badge>
        </>
      )}
      {lastEvent && (
        <span className="hv-s5-statusbar-event">
          <span className="hv-s5-statusbar-sep" aria-hidden="true">·</span>
          {lastEvent.backend}: {lastEvent.type}
        </span>
      )}
    </div>
  );
}
