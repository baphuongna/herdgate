"use client";

/*
 * The Explorer (ticket 11, 05-screens §2, nine jobs): hosts, their spaces and panes as one keyboard tree that sits
 * beside every view. Base: `tree-view` through the kit's WorkspaceTree. The panel adds what the tree does not know:
 *  - every host open, a host's first 10 spaces then a "more" row, spaces ordered pinned / active / saved / original;
 *  - hide and pin a space, and an order the user sets, all remembered across reloads (prefs, `useExplorerPrefs`);
 *  - the tree is OPEN before the first click (28ed3b02): `expanded` is "every row except the ones the user closed";
 *  - a row's actions (Shift+F10 / Menu key / the Actions button), incl. moving a pane to another space's tab;
 *  - recent activity, reorderable; add a machine; Herdr's saved SSH machines in their own section;
 *  - a pane opens in the Workbench through the `#host=…&pane=…` deep link (the Workbench follows it on mount).
 * Pure arrangement lives in explorer-arrange.ts (unit tested); this file is the wiring.
 */
import { Button } from "@tavrix/components/button";
import { afterLayerClosed } from "@/components/shell/after-layer";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FocusEvent, type KeyboardEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { MachineDialog } from "@/components/machines/MachineDialog";
import { toast, WorkspaceTree, type ParsedTreeId, type TreeNaming } from "@/components/kit";
import { parseTreeId, rowIds, rowsOfMachines, treeId } from "@/components/kit/model";
import { paneLink } from "@/lib/client/back-layers";
import { hosts } from "@/lib/client/hosts";
import { notifyError } from "@/lib/client/notify";
import { machineShortLabel, paneName, paneRowState, STATE_WORD } from "@/ui/explorer/labels";
import { useMachineSources, type LiveSource } from "@/ui/explorer/useMachineSources";
import { useT } from "@/lib/i18n";
import { arrange, moveTargets, movedInOrder, recentSpaces, spaceKey, toggled, type MoveTarget } from "./explorer-arrange";
import { HerdrSaved } from "./HerdrSaved";
import { ACTION_TESTID, RowActions, type RowAction } from "./RowActions";
import { useExplorerPrefs } from "./useExplorerPrefs";

const NO_ACTIVITY: ReadonlyMap<string, { key: number; active: boolean }> = new Map();

export function ExplorerPanel({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const sources = useMachineSources();
  const prefs = useExplorerPrefs();
  const [showMore, setShowMore] = useState<ReadonlySet<string>>(new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const activityOf = useCallback(
    (hostId: string | null) => sources.hosts.find((item) => item.host.id === hostId)?.state.spaceActivity ?? NO_ACTIVITY,
    [sources.hosts],
  );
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

  const nodeOf = (machineId: string) => sources.nodes.find((node) => node.id === machineId) ?? null;
  const liveOf = (hostId: string | null): LiveSource | null => sources.hosts.find((item) => item.host.id === hostId) ?? null;

  const openPane = (machineId: string, paneKey: string): void => {
    const hostId = nodeOf(machineId)?.hostId ?? null;
    if (hostId === null) { toast({ tone: "warning", message: t("explorer4.disconnected") }); return; }
    hosts.setActive(hostId);
    // Tấm trượt đóng trước (nó trả mục history của nó), rồi mới điều hướng: xem after-layer.ts.
    onNavigate?.();
    afterLayerClosed(() => router.push(`/w${paneLink({ host: hostId, key: paneKey })}`));
  };

  const onPick = (picked: ParsedTreeId): void => {
    if (picked.kind === "pane") openPane(picked.keys[0]!, picked.keys[1]!);
    else setSelected(idOf(picked));
  };

  const onFocusCapture = (event: FocusEvent<HTMLElement>): void => {
    const id = (event.target as HTMLElement).closest<HTMLElement>("[role=treeitem]")?.dataset["id"];
    if (id) setFocusedId(id);
  };
  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>): void => {
    // Shift+F10 và phím Menu: chuẩn của bàn phím cho "hành động của hàng này" (kb.tab.menu dùng cùng phím).
    if (!(event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) return;
    const id = (event.target as HTMLElement).closest<HTMLElement>("[role=treeitem]")?.dataset["id"];
    if (!id) return;
    event.preventDefault();
    setActionsFor(id);
  };

  // ---- row actions ---------------------------------------------------------------------------------------------
  const target = actionsFor ? parseTreeId(actionsFor) : null;
  const targetMachine = target ? nodeOf(target.keys[0]!) : null;
  const targetSpace = target?.kind === "space" ? targetMachine?.spaces.find((space) => space.id === target.keys[1]) ?? null : null;
  const targetPane = target?.kind === "pane" ? target.keys[1]! : null;
  const targetKey = targetSpace && targetMachine ? spaceKey(targetMachine.id, targetSpace.id) : null;
  const visibleKeys = (machineId: string): string[] => (arranged.machines.find((m) => m.id === machineId)?.spaces ?? []).map((space) => spaceKey(machineId, space.id));

  const closeActions = (): void => setActionsFor(null);
  const actions: RowAction[] = [];
  const add = (id: RowAction["id"], label: string, run: () => void): void => { actions.push({ id, label, testid: ACTION_TESTID[id], run }); };
  if (target && targetPane) {
    add("open", t("explorer.openInPrimary"), () => { closeActions(); openPane(target.keys[0]!, targetPane); });
    if (liveOf(targetMachine?.hostId ?? null) && targetPane.startsWith("tui:")) add("move", t("explorer.movePaneMenu"), () => {});
  }
  if (targetKey && targetMachine) {
    add("pin", prefs.pinned.includes(targetKey) ? t("explorer.unpinDevice") : t("explorer.pinDevice"), () => { prefs.setPinned(toggled(prefs.pinned, targetKey)); closeActions(); });
    add("hide", prefs.hidden.includes(targetKey) ? t("explorer.showInList") : t("shell.explorer.hide"), () => { prefs.setHidden(toggled(prefs.hidden, targetKey)); closeActions(); });
    add("up", t("explorer.moveWsUp"), () => prefs.setOrder(movedInOrder(prefs.order, visibleKeys(targetMachine.id), targetKey, -1)));
    add("down", t("explorer.moveWsDown"), () => prefs.setOrder(movedInOrder(prefs.order, visibleKeys(targetMachine.id), targetKey, 1)));
  }

  const moveSource = targetPane ? liveOf(targetMachine?.hostId ?? null) : null;
  const targets = useMemo<MoveTarget[]>(
    () => (moveSource && targetPane ? moveTargets(moveSource.state, targetPane) : []),
    [moveSource, targetPane],
  );
  const targetLabel = (to: MoveTarget): string => to.kind === "tab" ? `${to.spaceLabel} / ${to.tabLabel}` : `${to.spaceLabel} · ${t("explorer.moveNewTab")}`;
  const onMove = (to: MoveTarget): void => {
    const live = moveSource;
    const terminal = live?.state.terminals.find((item) => item.key === targetPane);
    closeActions();
    if (!live || !terminal) { toast({ tone: "warning", message: t("explorer.paneGone", { pane: targetPane ?? "" }) }); return; }
    const destination = to.kind === "tab" ? { tabId: to.tabId } : { newTab: true as const };
    live.host.moveTuiPaneToTab(terminal.id, destination, to.kind === "newTab" ? to.workspaceId : (live.state.tabs.find((tab) => tab.id === to.tabId)?.workspaceId ?? null))
      .then((outcome) => {
        if (outcome.changed) return;
        const reason = outcome.reason ?? "";
        const message = /zoom/i.test(reason) ? t("explorer.moveRefusedZoomed") : /same|already/i.test(reason) ? t("explorer.moveRefusedSameTab") : t("explorer.moveRefusedOther", { reason });
        toast({ tone: "warning", message });
      })
      .catch((failure: unknown) => { notifyError(failure); });
  };

  const recent = useMemo(() => recentSpaces(arranged.machines, activityOf), [arranged.machines, activityOf]);
  const addHost = sources.hosts.find((item) => item.host.active)?.host ?? sources.hosts[0]?.host ?? null;

  return (
    <aside data-testid={TESTID.explorer.panel} aria-label={t("shell5.explorerTitle")} className="flex h-full min-h-0 flex-col overflow-y-auto">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <h2 className={onNavigate ? "sr-only" : "text-sm font-semibold"}>{t("shell5.explorerTitle")}</h2>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="pointer-coarse:min-h-11" data-testid={TESTID.explorer.actionsOpen} disabled={!focusedId && !selected} onClick={() => setActionsFor(focusedId ?? selected)}>
            {t("shell.explorer.actions")}
          </Button>
          <Button variant="secondary" size="sm" className="pointer-coarse:min-h-11" data-testid={TESTID.explorer.addMachine} disabled={!addHost} onClick={() => setAdding(true)}>
            {t("explorer4.addMachine")}
          </Button>
        </div>
      </div>

      <div data-testid={TESTID.explorer.tree} className="min-w-0 px-1" onFocusCapture={onFocusCapture} onKeyDownCapture={onKeyDownCapture}>
        <WorkspaceTree
          machines={arranged.machines}
          naming={naming}
          stateWord={stateWord}
          selectedId={selected}
          onPick={onPick}
          expanded={expanded}
          onExpandedChange={(next) => setCollapsed(new Set(everyId.filter((id) => !next.includes(id))))}
          emptyText={t("explorer.emptyNothingTitle")}
          aria-label={t("explorer.spacesAndPanesAria")}
        />
      </div>

      <div className="flex flex-wrap gap-2 px-3 py-1">
        {[...arranged.more].map(([machineId, count]) => (
          <Button key={machineId} variant="ghost" size="sm" className="pointer-coarse:min-h-11" data-testid={TESTID.explorer.more} aria-label={t("explorer.moreSpacesAria", { n: count })} onClick={() => setShowMore(new Set([...showMore, machineId]))}>
            {t("explorer.moreSpaces", { n: count })}
          </Button>
        ))}
        {arranged.hidden > 0 || showHidden ? (
          <Button variant="ghost" size="sm" className="pointer-coarse:min-h-11" data-testid={TESTID.explorer.hiddenToggle} aria-pressed={showHidden} onClick={() => setShowHidden(!showHidden)}>
            {showHidden ? t("shell.explorer.hideHidden") : t("shell.explorer.showHidden", { n: arranged.hidden })}
          </Button>
        ) : null}
      </div>

      <section data-testid={TESTID.explorer.recent} aria-label={t("shell.explorer.recent")} className="border-t border-(--aui-border) px-3 py-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-(--aui-muted)">{t("shell.explorer.recent")}</h3>
        {recent.length === 0 ? <p className="mt-1 text-xs text-(--aui-muted)">{t("shell.explorer.recentNone")}</p> : null}
        <ul className="mt-1 flex flex-col gap-1">
          {recent.map((row) => (
            <li key={row.key} data-testid={TESTID.explorer.recentRow} className="flex min-h-8 items-center justify-between gap-2 text-sm pointer-coarse:min-h-11">
              <span className="min-w-0 truncate">{row.space.label}</span>
              <span className="flex shrink-0">
                <Button variant="ghost" size="sm" aria-label={t("explorer.moveWsUp")} data-testid={TESTID.explorer.recentUp} className="pointer-coarse:min-h-11 pointer-coarse:min-w-11!" onClick={() => prefs.setOrder(movedInOrder(prefs.order, visibleKeys(row.machineId), row.key, -1))}>↑</Button>
                <Button variant="ghost" size="sm" aria-label={t("explorer.moveWsDown")} data-testid={TESTID.explorer.recentDown} className="pointer-coarse:min-h-11 pointer-coarse:min-w-11!" onClick={() => prefs.setOrder(movedInOrder(prefs.order, visibleKeys(row.machineId), row.key, 1))}>↓</Button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <HerdrSaved />

      <RowActions
        title={actionsFor ? (targetSpace?.label ?? (targetPane ? paneTitle(targetMachine, targetPane, naming) : targetMachine ? machineShortLabel(targetMachine, t) : "")) : null}
        actions={actions}
        targets={targets}
        targetLabel={targetLabel}
        onMove={onMove}
        onClose={closeActions}
      />
      {addHost ? <MachineDialog host={addHost} request={adding ? { mode: "add" } : null} onClose={() => setAdding(false)} onDone={() => { void addHost.refresh().catch((failure: unknown) => notifyError(failure)); }} /> : null}
    </aside>
  );
}

/** Dựng lại id của hàng từ phần đã parse (đường ngược của `parseTreeId`). */
function idOf({ kind, keys }: ParsedTreeId): string {
  const [machine = "", space = "", tab = ""] = keys;
  if (kind === "machine") return treeId.machine(machine);
  if (kind === "space") return treeId.space(machine, space);
  if (kind === "tab") return treeId.tab(machine, space, tab);
  return treeId.pane(machine, space);
}

function paneTitle(machine: ReturnType<typeof useMachineSources>["nodes"][number] | null, paneKey: string, naming: TreeNaming): string {
  const leaf = machine ? [...machine.terminals, ...machine.spaces.flatMap((space) => space.panes), ...machine.spaces.flatMap((space) => space.tabs.flatMap((tab) => tab.panes))].find((pane) => pane.key === paneKey) : undefined;
  return leaf ? naming.paneLabel(leaf) : paneKey;
}
