/*
 * Explorer: what one row's action dialog offers and does. Pure of React: `useExplorerActions.ts` wires it to state.
 */
import { toast, type ParsedTreeId, type TreeNaming } from "@/components/kit";
import { parseTreeId, treeId } from "@/components/kit/model";
import type { MachineNode } from "@/lib/client/explorer-model";
import { notifyError } from "@/lib/client/notify";
import type { useT } from "@/lib/i18n";
import type { LiveSource } from "@/ui/explorer/useMachineSources";
import { type Arranged, type MoveTarget, movedInOrder, spaceKey, toggled } from "./explorer-arrange";
import { ACTION_TESTID, type RowAction } from "./RowActions";
import type { ExplorerPrefs } from "./useExplorerPrefs";

type Translate = ReturnType<typeof useT>["t"];
type SpaceOfMachine = MachineNode["spaces"][number];

/** What the dialog's row points at, derived once from the row id. */
export interface ResolvedTarget {
  readonly parsed: ParsedTreeId | null;
  readonly machine: MachineNode | null;
  readonly space: SpaceOfMachine | null;
  readonly pane: string | null;
  /** The pin / hide / order key, only for a space row. */
  readonly spaceKey: string | null;
}

export function resolveTarget(rowId: string | null, nodeOf: (machineId: string) => MachineNode | null): ResolvedTarget {
  const parsed = rowId ? parseTreeId(rowId) : null;
  const machine = parsed ? nodeOf(parsed.keys[0]!) : null;
  const space = parsed?.kind === "space" ? machine?.spaces.find((item) => item.id === parsed.keys[1]) ?? null : null;
  const pane = parsed?.kind === "pane" ? parsed.keys[1]! : null;
  return { parsed, machine, space, pane, spaceKey: space && machine ? spaceKey(machine.id, space.id) : null };
}

/** The space keys of a machine as drawn now (hidden ones excluded), the frame `movedInOrder` reorders within. */
export function visibleKeysOf(arranged: Arranged, machineId: string): string[] {
  return (arranged.machines.find((machine) => machine.id === machineId)?.spaces ?? []).map((space) => spaceKey(machineId, space.id));
}

/** Rebuilds a row id from its parsed parts (the inverse of `parseTreeId`). */
export function idOf({ kind, keys }: ParsedTreeId): string {
  const [machine = "", space = "", tab = ""] = keys;
  if (kind === "machine") return treeId.machine(machine);
  if (kind === "space") return treeId.space(machine, space);
  if (kind === "tab") return treeId.tab(machine, space, tab);
  return treeId.pane(machine, space);
}

export function paneTitle(machine: MachineNode | null, paneKey: string, naming: TreeNaming): string {
  const leaf = machine ? [...machine.terminals, ...machine.spaces.flatMap((space) => space.panes), ...machine.spaces.flatMap((space) => space.tabs.flatMap((tab) => tab.panes))].find((pane) => pane.key === paneKey) : undefined;
  return leaf ? naming.paneLabel(leaf) : paneKey;
}

export interface ActionDeps {
  readonly t: Translate;
  readonly target: ResolvedTarget;
  /** The live source of the pane's host (null when the row is not a pane or the host is not connected). */
  readonly live: LiveSource | null;
  readonly prefs: ExplorerPrefs;
  readonly arranged: Arranged;
  readonly openPane: (machineId: string, paneKey: string) => void;
  readonly close: () => void;
}

type AddAction = (id: RowAction["id"], label: string, run: () => void) => void;

function addPaneActions(add: AddAction, deps: ActionDeps, machineId: string, pane: string): void {
  add("open", deps.t("explorer.openInPrimary"), () => { deps.close(); deps.openPane(machineId, pane); });
  // "Move" only opens the second screen of the dialog (the targets); nothing runs here.
  if (deps.live && pane.startsWith("tui:")) add("move", deps.t("explorer.movePaneMenu"), () => {});
}

function addSpaceActions(add: AddAction, deps: ActionDeps, machineId: string, key: string): void {
  const { t, prefs } = deps;
  const visible = visibleKeysOf(deps.arranged, machineId);
  add("pin", prefs.pinned.includes(key) ? t("explorer.unpinDevice") : t("explorer.pinDevice"), () => { prefs.setPinned(toggled(prefs.pinned, key)); deps.close(); });
  add("hide", prefs.hidden.includes(key) ? t("explorer.showInList") : t("shell.explorer.hide"), () => { prefs.setHidden(toggled(prefs.hidden, key)); deps.close(); });
  add("up", t("explorer.moveWsUp"), () => prefs.setOrder(movedInOrder(prefs.order, visible, key, -1)));
  add("down", t("explorer.moveWsDown"), () => prefs.setOrder(movedInOrder(prefs.order, visible, key, 1)));
}

export function buildActions(deps: ActionDeps): RowAction[] {
  const { target } = deps;
  const actions: RowAction[] = [];
  const add: AddAction = (id, label, run) => { actions.push({ id, label, testid: ACTION_TESTID[id], run }); };
  if (target.parsed && target.pane) addPaneActions(add, deps, target.parsed.keys[0]!, target.pane);
  if (target.spaceKey && target.machine) addSpaceActions(add, deps, target.machine.id, target.spaceKey);
  return actions;
}

export const moveTargetLabel = (t: Translate, to: MoveTarget): string =>
  to.kind === "tab" ? `${to.spaceLabel} / ${to.tabLabel}` : `${to.spaceLabel} · ${t("explorer.moveNewTab")}`;

function refusalMessage(reason: string, t: Translate): string {
  if (/zoom/i.test(reason)) return t("explorer.moveRefusedZoomed");
  if (/same|already/i.test(reason)) return t("explorer.moveRefusedSameTab");
  return t("explorer.moveRefusedOther", { reason });
}

/** Moves the pane to the picked tab (or a new one); a refusal or a failure is shown, never swallowed. */
export function movePane(live: LiveSource | null, paneKey: string | null, to: MoveTarget, t: Translate): void {
  const terminal = live?.state.terminals.find((item) => item.key === paneKey);
  if (!live || !terminal) { toast({ tone: "warning", message: t("explorer.paneGone", { pane: paneKey ?? "" }) }); return; }
  const destination = to.kind === "tab" ? { tabId: to.tabId } : { newTab: true as const };
  const workspaceId = to.kind === "newTab" ? to.workspaceId : (live.state.tabs.find((tab) => tab.id === to.tabId)?.workspaceId ?? null);
  live.host.moveTuiPaneToTab(terminal.id, destination, workspaceId)
    .then((outcome) => {
      if (outcome.changed) return;
      toast({ tone: "warning", message: refusalMessage(outcome.reason ?? "", t) });
    })
    .catch((failure: unknown) => { notifyError(failure); });
}
