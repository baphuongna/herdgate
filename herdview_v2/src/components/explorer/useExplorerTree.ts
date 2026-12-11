"use client";

/* Explorer: the arranged tree (pinned / hidden / order / "more"), its labels, and which rows are open. */
import { useCallback, useMemo, useState } from "react";
import type { TreeNaming } from "@/components/kit";
import { rowIds, rowsOfMachines } from "@/components/kit/model";
import { useT } from "@/lib/i18n";
import { machineShortLabel, paneName, paneRowState, STATE_WORD } from "@/ui/explorer/labels";
import type { MachineSources } from "@/ui/explorer/useMachineSources";
import { arrange, type Arranged } from "./explorer-arrange";
import type { ExplorerPrefs } from "./useExplorerPrefs";

const NO_ACTIVITY: ReadonlyMap<string, { key: number; active: boolean }> = new Map();

export interface ExplorerTree {
  readonly activityOf: ReturnType<typeof useActivityOf>;
  readonly arranged: Arranged;
  readonly naming: TreeNaming;
  readonly stateWord: (state: keyof typeof STATE_WORD) => string;
  readonly expanded: string[];
  readonly setExpanded: (next: readonly string[]) => void;
  readonly showHidden: boolean;
  readonly toggleHidden: () => void;
  readonly revealMore: (machineId: string) => void;
}

function useActivityOf(sources: MachineSources) {
  return useCallback(
    (hostId: string | null) => sources.hosts.find((item) => item.host.id === hostId)?.state.spaceActivity ?? NO_ACTIVITY,
    [sources.hosts],
  );
}

export function useExplorerTree(sources: MachineSources, prefs: ExplorerPrefs): ExplorerTree {
  const { t } = useT();
  const [showMore, setShowMore] = useState<ReadonlySet<string>>(new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const activityOf = useActivityOf(sources);
  const arrangement = useMemo(
    () => ({ pinned: prefs.pinned, hidden: prefs.hidden, order: prefs.order, activity: activityOf, expanded: showMore, showHidden }),
    [prefs.pinned, prefs.hidden, prefs.order, activityOf, showMore, showHidden],
  );
  const arranged = useMemo(() => arrange(sources.nodes, arrangement), [sources.nodes, arrangement]);
  const naming = useMemo<TreeNaming>(() => ({
    machineLabel: (machine) => machineShortLabel(machine, t),
    spaceLabel: (space) => space.label,
    tabLabel: (tab) => tab.label,
    paneLabel: (leaf) => paneName({ primary: leaf.label, untitled: leaf.untitled }, t),
    laneOf: paneRowState,
  }), [t]);
  const stateWord = useCallback((state: keyof typeof STATE_WORD) => t(STATE_WORD[state]), [t]);

  // Mọi hàng mở sẵn trừ hàng người dùng đã đóng: cây không bao giờ phải được bấm mở trước lần đầu dùng (28ed3b02).
  const everyId = useMemo(() => rowIds(rowsOfMachines(arranged.machines, naming)), [arranged.machines, naming]);
  const expanded = useMemo(() => everyId.filter((id) => !collapsed.has(id)), [everyId, collapsed]);

  return {
    activityOf, arranged, naming, stateWord, expanded, showHidden,
    setExpanded: (next) => setCollapsed(new Set(everyId.filter((id) => !next.includes(id)))),
    toggleHidden: () => setShowHidden(!showHidden),
    revealMore: (machineId) => setShowMore(new Set([...showMore, machineId])),
  };
}
