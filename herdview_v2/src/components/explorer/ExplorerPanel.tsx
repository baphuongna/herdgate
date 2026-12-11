"use client";

/*
 * The Explorer (ticket 11, 05-screens §2, nine jobs): hosts, their spaces and panes as one keyboard tree that sits
 * beside every view. Base: `tree-view` through the kit's WorkspaceTree. The panel adds what the tree does not know:
 *  - every host open, a host's first 10 spaces then a "more" row, spaces ordered pinned / active / saved / original;
 *  - hide and pin a space, and an order the user sets, all remembered across reloads (prefs, `useExplorerPrefs`);
 *  - the tree is OPEN before the first click (28ed3b02): `expanded` is "every row except the ones the user closed";
 *  - a row's actions (Shift+F10 / Menu key / the Actions button), incl. moving a pane to another space's tab and
 *    renaming a pane, tab or space of a connected Herdr host (`RenameDialog`, shared with the Workbench pane menu);
 *  - recent activity, reorderable; add a machine; Herdr's saved SSH machines in their own section;
 *  - a pane opens in the Workbench through the `#host=…&pane=…` deep link (the Workbench follows it on mount).
 * Pure arrangement lives in explorer-arrange.ts (unit tested); the tree state in useExplorerTree.ts, the row-actions
 * dialog's state in useExplorerActions.ts (+ explorer-actions.ts); this file is the wiring.
 */
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { MachineDialog } from "@/components/machines/MachineDialog";
import { WorkspaceTree, type ParsedTreeId } from "@/components/kit";
import { notifyError } from "@/lib/client/notify";
import { useT } from "@/lib/i18n";
import { useMachineSources } from "@/ui/explorer/useMachineSources";
import { idOf } from "./explorer-actions";
import { recentSpaces } from "./explorer-arrange";
import { MoreRow, PanelHeader, RecentSection } from "./ExplorerSections";
import { HerdrSaved } from "./HerdrSaved";
import { RowActions } from "./RowActions";
import { RenameDialog } from "@/components/workbench/RenameDialog";
import { useOpenPane, useRowActions, useRowFocus } from "./useExplorerActions";
import { useExplorerPrefs } from "./useExplorerPrefs";
import { useExplorerTree } from "./useExplorerTree";

export function ExplorerPanel({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useT();
  const sources = useMachineSources();
  const prefs = useExplorerPrefs();
  const tree = useExplorerTree(sources, prefs);
  const { arranged } = tree;
  const openPane = useOpenPane(sources, onNavigate);
  const rows = useRowActions({ sources, prefs, arranged, naming: tree.naming, openPane });
  const focus = useRowFocus(rows.openFor);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const recent = useMemo(() => recentSpaces(arranged.machines, tree.activityOf), [arranged.machines, tree.activityOf]);
  const addHost = sources.hosts.find((item) => item.host.active)?.host ?? sources.hosts[0]?.host ?? null;

  const onPick = (picked: ParsedTreeId): void => {
    if (picked.kind === "pane") openPane(picked.keys[0]!, picked.keys[1]!);
    else setSelected(idOf(picked));
  };

  return (
    <aside data-testid={TESTID.explorer.panel} aria-label={t("shell5.explorerTitle")} className="flex h-full min-h-0 flex-col overflow-y-auto">
      <PanelHeader compact={Boolean(onNavigate)} actionsDisabled={!focus.focusedId && !selected} onActions={() => rows.openFor(focus.focusedId ?? selected)} addDisabled={!addHost} onAdd={() => setAdding(true)} />
      <div data-testid={TESTID.explorer.tree} className="min-w-0 px-1" onFocusCapture={focus.onFocusCapture} onKeyDownCapture={focus.onKeyDownCapture}>
        <WorkspaceTree
          machines={arranged.machines}
          naming={tree.naming}
          stateWord={tree.stateWord}
          selectedId={selected}
          onPick={onPick}
          expanded={tree.expanded}
          onExpandedChange={tree.setExpanded}
          emptyText={t("explorer.emptyNothingTitle")}
          aria-label={t("explorer.spacesAndPanesAria")}
        />
      </div>
      <MoreRow arranged={arranged} showHidden={tree.showHidden} onReveal={tree.revealMore} onToggleHidden={tree.toggleHidden} />
      <RecentSection recent={recent} arranged={arranged} prefs={prefs} />
      <HerdrSaved />
      <RowActions title={rows.title} actions={rows.actions} targets={rows.targets} targetLabel={rows.targetLabel} onMove={rows.onMove} onClose={rows.close} />
      <RenameDialog request={rows.renaming} onClose={rows.closeRename} />
      {addHost ? <MachineDialog host={addHost} request={adding ? { mode: "add" } : null} onClose={() => setAdding(false)} onDone={() => { void addHost.refresh().catch((failure: unknown) => notifyError(failure)); }} /> : null}
    </aside>
  );
}
