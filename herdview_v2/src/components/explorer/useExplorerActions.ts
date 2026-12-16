"use client";

/* Explorer: open a pane in the Workbench, follow keyboard focus on the tree, and the row-actions dialog's state. */
import { useRouter } from "next/navigation";
import { useMemo, useState, type FocusEvent, type KeyboardEvent } from "react";
import { afterLayerClosed } from "@/components/shell/after-layer";
import { toast, type TreeNaming } from "@/components/kit";
import type { MachineNode } from "@/lib/client/explorer-model";
import { paneLink } from "@/lib/client/back-layers";
import { attention } from "@/lib/client/attention-store";
import { hosts } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { machineShortLabel } from "@/ui/explorer/labels";
import { useAttention } from "@/ui/attention/useAttention";
import type { LiveSource, MachineSources } from "@/ui/explorer/useMachineSources";
import { buildActions, movePane, moveTargetLabel, paneTitle, resolveTarget, type CloseRequest } from "./explorer-actions";
import { type Arranged, type MoveTarget, moveTargets } from "./explorer-arrange";
import type { RowAction } from "./RowActions";
import type { RenameRequest } from "@/components/workbench/RenameDialog";
import type { ExplorerPrefs } from "./useExplorerPrefs";

const TREE_ITEM = "[role=treeitem]";

/** The id of the tree row an event came from, if any. */
const rowIdOf = (target: EventTarget): string | undefined => (target as HTMLElement).closest<HTMLElement>(TREE_ITEM)?.dataset["id"];

export function useOpenPane(sources: MachineSources, onNavigate?: () => void): (machineId: string, paneKey: string) => void {
  const { t } = useT();
  const router = useRouter();
  return (machineId, paneKey) => {
    const hostId = sources.nodes.find((node) => node.id === machineId)?.hostId ?? null;
    if (hostId === null) { toast({ tone: "warning", message: t("explorer4.disconnected") }); return; }
    hosts.setActive(hostId);
    // Tấm trượt đóng trước (nó trả mục history của nó), rồi mới điều hướng: xem after-layer.ts.
    onNavigate?.();
    afterLayerClosed(() => router.push(`/w${paneLink({ host: hostId, key: paneKey })}`));
  };
}

/** Which row has focus, and Shift+F10 / the Menu key asking for that row's actions. */
export function useRowFocus(openActions: (rowId: string) => void) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const onFocusCapture = (event: FocusEvent<HTMLElement>): void => {
    const id = rowIdOf(event.target);
    if (id) setFocusedId(id);
  };
  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>): void => {
    // Shift+F10 và phím Menu: chuẩn của bàn phím cho "hành động của hàng này" (kb.tab.menu dùng cùng phím).
    if (!(event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) return;
    const id = rowIdOf(event.target);
    if (!id) return;
    event.preventDefault();
    openActions(id);
  };
  return { focusedId, onFocusCapture, onKeyDownCapture };
}

interface RowActionsInput {
  readonly sources: MachineSources;
  readonly prefs: ExplorerPrefs;
  readonly arranged: Arranged;
  readonly naming: TreeNaming;
  readonly openPane: (machineId: string, paneKey: string) => void;
}

export interface RowActionsState {
  readonly actionsFor: string | null;
  readonly openFor: (rowId: string | null) => void;
  readonly close: () => void;
  readonly title: string | null;
  readonly actions: RowAction[];
  readonly targets: MoveTarget[];
  readonly targetLabel: (to: MoveTarget) => string;
  readonly onMove: (to: MoveTarget) => void;
  /** The rename dialog's request, opened from a pane, tab or space row's "Rename…". */
  readonly renaming: RenameRequest | null;
  readonly closeRename: () => void;
  /** ConfirmGate request for closing a space or pane from the Explorer. */
  readonly closing: CloseRequest | null;
  readonly closeClosing: () => void;
}

export function useRowActions({ sources, prefs, arranged, naming, openPane }: RowActionsInput): RowActionsState {
  const { t } = useT();
  // learn-07: the mute lists live in the attention store; both trees' row menus offer them.
  const attentionSnapshot = useAttention();
  const store = attention();
  const attentionDeps = useMemo(() => ({
    mutedMachines: attentionSnapshot.mutedMachines,
    mutedSpaces: attentionSnapshot.mutedSpaces,
    toggleMachine: (machineId: string, on: boolean) => store.toggleMachine(machineId, on),
    toggleSpace: (spaceId: string, on: boolean) => store.toggleSpace(spaceId, on),
  }), [attentionSnapshot.mutedMachines, attentionSnapshot.mutedSpaces, store]);
  const [actionsFor, openFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<RenameRequest | null>(null);
  const [closing, setClosing] = useState<CloseRequest | null>(null);
  const nodeOf = (machineId: string): MachineNode | null => sources.nodes.find((node) => node.id === machineId) ?? null;
  const target = resolveTarget(actionsFor, nodeOf);
  // The connected host of the row (a pane, tab or space row of a live Herdr host); null for a cached or fleet-only row.
  const live: LiveSource | null = target.machine?.hostId ? sources.hosts.find((item) => item.host.id === target.machine?.hostId) ?? null : null;
  const close = (): void => openFor(null);
  const targets = useMemo<MoveTarget[]>(() => (live && target.pane ? moveTargets(live.state, target.pane) : []), [live, target.pane]);
  const title = !actionsFor ? null : target.space?.label ?? target.tab?.label ?? (target.pane ? paneTitle(target.machine, target.pane, naming) : target.machine ? machineShortLabel(target.machine, t) : "");

  return {
    actionsFor, openFor, close, title, targets,
    actions: buildActions({ t, target, live, prefs, arranged, openPane, close, requestRename: setRenaming, requestClose: setClosing, paneName: (key) => paneTitle(target.machine, key, naming), attention: attentionDeps }),
    targetLabel: (to) => moveTargetLabel(t, to),
    onMove: (to) => { close(); movePane(live, target.pane, to, t); },
    renaming,
    closeRename: () => setRenaming(null),
    closing,
    closeClosing: () => setClosing(null),
  };
}
