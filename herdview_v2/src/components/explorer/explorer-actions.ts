/*
 * Explorer: what one row's action dialog offers and does. Pure of React: `useExplorerActions.ts` wires it to state.
 */
import { toast, type ParsedTreeId, type TreeNaming } from "@/components/kit";
import { machineSettingsLink } from "@/lib/client/back-layers";
import { parseTreeId, treeId } from "@/components/kit/model";
import type { MachineNode } from "@/lib/client/explorer-model";
import { notifyError } from "@/lib/client/notify";
import { spaceIdOf } from "@/lib/client/attention-store";
import type { useT } from "@/lib/i18n";
import type { LiveSource } from "@/ui/explorer/useMachineSources";
import { type Arranged, type MoveTarget, movedInOrder, spaceKey, toggled } from "./explorer-arrange";
import { ACTION_TESTID, type RowAction } from "./RowActions";
import type { ExplorerPrefs } from "./useExplorerPrefs";
import type { RenameRequest } from "@/components/workbench/RenameDialog";

type Translate = ReturnType<typeof useT>["t"];
type SpaceOfMachine = MachineNode["spaces"][number];
type TabOfSpace = SpaceOfMachine["tabs"][number];

/** What the dialog's row points at, derived once from the row id. */
export interface ResolvedTarget {
  readonly parsed: ParsedTreeId | null;
  readonly machine: MachineNode | null;
  readonly space: SpaceOfMachine | null;
  /** A tab row's tab (a space with more than one tab lists them). */
  readonly tab: TabOfSpace | null;
  readonly pane: string | null;
  /** The pin / hide / order key, only for a space row. */
  readonly spaceKey: string | null;
}

export function resolveTarget(rowId: string | null, nodeOf: (machineId: string) => MachineNode | null): ResolvedTarget {
  const parsed = rowId ? parseTreeId(rowId) : null;
  const machine = parsed ? nodeOf(parsed.keys[0]!) : null;
  const space = parsed?.kind === "space" ? machine?.spaces.find((item) => item.id === parsed.keys[1]) ?? null : null;
  const tab = parsed?.kind === "tab" ? machine?.spaces.find((item) => item.id === parsed.keys[1])?.tabs.find((item) => item.id === parsed.keys[2]) ?? null : null;
  const pane = parsed?.kind === "pane" ? parsed.keys[1]! : null;
  return { parsed, machine, space, tab, pane, spaceKey: space && machine ? spaceKey(machine.id, space.id) : null };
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

export interface CloseRequest {
  readonly kind: "space" | "pane";
  readonly label: string;
  submit(): Promise<void>;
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
  /** Opens the rename dialog (the row-actions dialog is closed first by the caller's `close`). */
  readonly requestRename: (request: RenameRequest) => void;
  /** Opens a ConfirmGate for closing a space or pane. */
  readonly requestClose?: (request: CloseRequest) => void;
  /** The drawn name of a pane row, the rename dialog's starting value. */
  readonly paneName: (paneKey: string) => string;
  /** learn-07: the mute lists and how to change them; absent, the row menu offers no mute. */
  readonly attention?: AttentionMuteDeps;
}

export interface AttentionMuteDeps {
  readonly mutedMachines: readonly string[];
  readonly mutedSpaces: readonly string[];
  readonly toggleMachine: (machineId: string, on: boolean) => void;
  readonly toggleSpace: (spaceId: string, on: boolean) => void;
}

/** "Mute {machine}" and "Mute {space}" (or Unmute) on a pane or space row of a connected host: a mute hides finished turns there. */
function addMuteActions(add: AddAction, deps: ActionDeps, machineId: string, pane: string | null, space: { id: string; label: string } | null): void {
  const { t, target, live, attention } = deps;
  if (!attention || !target.machine || !target.machine.hostId) return;
  const hostId = target.machine.hostId;
  const machineName = target.machine.name || t("explorer4.localHost");
  const machineMuted = attention.mutedMachines.includes(machineId);
  add("muteMachine", machineMuted ? t("attention.unmuteMachine", { name: machineName }) : t("attention.muteMachine", { name: machineName }), () => {
    attention.toggleMachine(machineId, !machineMuted);
    deps.close();
  });
  // A pane inside a space knows its space by its terminal; a space row (or a lone pane's) by the target.
  const terminal = pane ? live?.state.terminals.find((item) => item.key === pane) : undefined;
  const workspaceId = space?.id ?? terminal?.workspaceId ?? null;
  if (!workspaceId) return;
  const label = space?.label ?? live?.state.metaByKey[pane ?? ""]?.workspaceLabel ?? terminal?.workspaceId ?? workspaceId;
  const spaceKey = spaceIdOf(hostId, workspaceId);
  const spaceMuted = attention.mutedSpaces.includes(spaceKey);
  add("muteSpace", spaceMuted ? t("attention.unmuteSpace", { space: label }) : t("attention.muteSpace", { space: label }), () => {
    attention.toggleSpace(spaceKey, !spaceMuted);
    deps.close();
  });
}

type AddAction = (id: RowAction["id"], label: string, run: () => void, danger?: boolean) => void;

/** "Rename…" closes this dialog and opens the rename dialog; the write is the rename dialog's, its refusal shown there. */
function addRename(add: AddAction, deps: ActionDeps, label: string, request: RenameRequest): void {
  add("rename", label, () => { deps.close(); deps.requestRename(request); });
}

function addPaneActions(add: AddAction, deps: ActionDeps, machineId: string, pane: string): void {
  add("open", deps.t("explorer.openInPrimary"), () => { deps.close(); deps.openPane(machineId, pane); });
  // "Move" only opens the second screen of the dialog (the targets); nothing runs here.
  if (deps.live && pane.startsWith("tui:")) add("move", deps.t("explorer.movePaneMenu"), () => {});
  const host = deps.live?.host;
  const terminal = deps.live?.state.terminals.find((item) => item.key === pane);
  if (host && terminal) {
    addRename(add, deps, deps.t("pane.rename"), { kind: "pane", current: deps.paneName(pane), submit: (label) => host.renameLevel({ kind: "pane", terminal }, label) });
    if (host.canAct && deps.requestClose) {
      add("close", deps.t("pane.close"), () => {
        deps.close();
        deps.requestClose!({ kind: "pane", label: deps.paneName(pane), submit: () => host.closeTerminal(terminal) });
      }, true);
    }
  }
}

/** A Herdr space or tab is renamed only on a connected host whose live session lists it (never from the cache). */
function addLevelRename(add: AddAction, deps: ActionDeps, kind: "space" | "tab", id: string, current: string): void {
  const live = deps.live;
  if (!live) return;
  const listed = kind === "space" ? live.state.workspaces.some((item) => item.id === id) : live.state.tabs.some((item) => item.id === id);
  if (!listed) return;
  addRename(add, deps, deps.t(kind === "space" ? "space.rename" : "tab.rename"), {
    kind, current, submit: (label) => live.host.renameLevel({ kind: kind === "space" ? "workspace" : "tab", id }, label),
  });
  if (kind === "space" && live.host.canAct && deps.requestClose) {
    add("close", deps.t("space.close"), () => {
      deps.close();
      deps.requestClose!({ kind: "space", label: current, submit: () => live.host.closeTuiWorkspace(id) });
    }, true);
  }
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
  const { t, target } = deps;
  const actions: RowAction[] = [];
  const add: AddAction = (id, label, run, danger) => { actions.push({ id, label, testid: ACTION_TESTID[id], ...(danger ? { danger } : {}), run }); };
  if (target.parsed && target.pane) addPaneActions(add, deps, target.parsed.keys[0]!, target.pane);
  if (target.spaceKey && target.machine) addSpaceActions(add, deps, target.machine.id, target.spaceKey);
  if (target.machine && (target.pane || target.space)) addMuteActions(add, deps, target.machine.id, target.pane, target.space);
  if (target.space) addLevelRename(add, deps, "space", target.space.id, target.space.label);
  if (target.tab) addLevelRename(add, deps, "tab", target.tab.id, target.tab.label);
  // learn-10: every row of a machine reaches that machine's page; the id is the tree's own node id, the page's key.
  if (target.machine) {
    const machineId = target.machine.id;
    add("machineSettings", t("settings.machine.open"), () => { deps.close(); location.hash = machineSettingsLink(machineId); });
  }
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
