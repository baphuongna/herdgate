/*
 * Kit model: the pure half of the kit, plain TypeScript with no React, so `node --test` runs it.
 *
 * Base: none. The base has no concept of a pane lane, a tab strip's keyboard, a Herdr split ratio, a host -> space ->
 * pane tree row or a "type the word" gate; this file is where those herdview conventions are written down once, and
 * the components in this folder only draw them. Everything below binds a herdview type (`PaneLane`, `MachineNode`,
 * `MachineNodeState`) to what a base component takes (`BadgeTone`, `SelectOption`, `TreeNode`).
 */
import type { BadgeTone } from "@tavrix/components/badge";
import type { MachineNode, MachineNodeState, PaneLeaf, SpaceNode, TabNode } from "../../lib/client/explorer-model.ts";
import type { PaneLane } from "../../lib/client/pane-lane.ts";

// ---- Lane -> badge --------------------------------------------------------------------------------------------

/** The five pane lanes of D05 plus `off`, the one state a row can have that a pane cannot (its host is gone). */
export type RowState = PaneLane | "off";

export const ROW_STATES: readonly RowState[] = ["waiting", "running", "done", "idle", "unknown", "off"];

export interface PillLook {
  tone: BadgeTone;
  /** The dot pulses: only a running pane is live. */
  live: boolean;
}

/** One lane, one look. Needs-you is warning (the one colour that asks for a person); running is info and live. */
export const PILL_LOOK: Readonly<Record<RowState, PillLook>> = {
  waiting: { tone: "warning", live: false },
  running: { tone: "info", live: true },
  done: { tone: "success", live: false },
  idle: { tone: "neutral", live: false },
  unknown: { tone: "neutral", live: false },
  off: { tone: "neutral", live: false },
};

/** A machine's connection state, drawn with the same badge so a host and a pane read alike. */
export const MACHINE_LOOK: Readonly<Record<MachineNodeState, PillLook>> = {
  online: { tone: "success", live: false },
  connecting: { tone: "info", live: true },
  offline: { tone: "neutral", live: false },
  saved: { tone: "neutral", live: false },
};

// ---- Tab strip keyboard ---------------------------------------------------------------------------------------

export interface TabItem {
  id: string;
  label: string;
  /** The pane lane the tab's content is in; the strip draws a dot for it. Omit for a tab with no live state. */
  lane?: RowState;
  /** A count badge (panes waiting in this tab, unread). 0 or omitted draws none. */
  count?: number;
  /** Draws a close button beside the tab. */
  closable?: boolean;
}

/** WAI-ARIA tabs, horizontal: the keys the strip answers to. */
export const TAB_KEYS = ["ArrowLeft", "ArrowRight", "Home", "End"] as const;

/**
 * The tab a key moves to, or null when the key is not the strip's or there is nothing to move to. Arrow keys wrap
 * (the pattern's own rule); with no current tab, Right and Home land on the first and Left and End on the last.
 */
export function nextTabId(items: readonly { id: string }[], currentId: string | null, key: string): string | null {
  if (items.length === 0) return null;
  const last = items.length - 1;
  const at = items.findIndex((item) => item.id === currentId);
  switch (key) {
    case "Home":
      return items[0]!.id;
    case "End":
      return items[last]!.id;
    case "ArrowRight":
      return items[at < 0 || at === last ? 0 : at + 1]!.id;
    case "ArrowLeft":
      return items[at <= 0 ? last : at - 1]!.id;
    default:
      return null;
  }
}

/** The tab to show once `closedId` is gone: the same one when something else was closed, else its right, else left. */
export function tabAfterClose(items: readonly { id: string }[], closedId: string, activeId: string | null): string | null {
  if (activeId !== closedId) return activeId;
  const at = items.findIndex((item) => item.id === closedId);
  if (at < 0) return activeId;
  return (items[at + 1] ?? items[at - 1])?.id ?? null;
}

// ---- Split ratio ----------------------------------------------------------------------------------------------

/** Herdr's `direction`: "right" puts the second pane to the right (side by side), "down" below it (stacked). */
export type SplitDirection = "right" | "down";

/** Neither half is ever smaller than this fraction: a pane a drag cannot bring back is a bug, not a layout. */
export const MIN_SPLIT_RATIO = 0.1;
export const MAX_SPLIT_RATIO = 1 - MIN_SPLIT_RATIO;
export const DEFAULT_SPLIT_RATIO = 0.5;

/** Clamp to what a split may hold; a non-number (NaN from a missing size) falls back to the middle. */
export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return DEFAULT_SPLIT_RATIO;
  return Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio));
}

/** The base's `onLayout` gives every panel's size in percent, in order; Herdr stores the first half's share, 0..1. */
export function ratioOfSizes(sizes: readonly number[]): number | null {
  const [first, second] = sizes;
  if (typeof first !== "number" || typeof second !== "number") return null;
  const total = first + second;
  return total > 0 ? clampSplitRatio(first / total) : null;
}

/** The two percentages a ratio becomes for the base's `defaultSize`; they add up to 100. */
export function sizesOfRatio(ratio: number): [number, number] {
  const first = Math.round(clampSplitRatio(ratio) * 1000) / 10;
  return [first, Math.round((100 - first) * 10) / 10];
}

// ---- Workspace tree rows --------------------------------------------------------------------------------------

export type TreeKind = "machine" | "space" | "tab" | "pane";

/** What the tree draws before the component adds glyphs: a herdview tree, shaped like the base's `TreeNode`. */
export interface TreeRow {
  id: string;
  kind: TreeKind;
  label: string;
  /** Quiet text at the row's end (a detail, a count). */
  meta?: string;
  /** Panes: the lane glyph. Machines carry `machine` instead. */
  lane?: RowState;
  machine?: MachineNodeState;
  /** Panes waiting below this row; 0 draws no badge. */
  waiting: number;
  children?: TreeRow[];
}

/** How the caller names things: the tree owns the shape, never the words (copy lives in `lib/i18n`). */
export interface TreeNaming {
  machineLabel: (machine: MachineNode) => string;
  spaceLabel: (space: SpaceNode) => string;
  tabLabel: (tab: TabNode) => string;
  paneLabel: (leaf: PaneLeaf) => string;
  /** The lane of a pane (`ui/explorer/labels.ts` `paneRowState`); undefined draws a plain shell with no glyph. */
  laneOf: (leaf: PaneLeaf) => RowState | undefined;
}

const SEP = "\u001f";
const join = (...parts: string[]): string => parts.map(encodeURIComponent).join(SEP);

/** Ids are unique across the whole tree (the base's rule) and carry what a click needs: `kind` + the keys on the way. */
export const treeId = {
  machine: (machineId: string): string => `m:${join(machineId)}`,
  space: (machineId: string, spaceId: string): string => `s:${join(machineId, spaceId)}`,
  tab: (machineId: string, spaceId: string, tabId: string): string => `t:${join(machineId, spaceId, tabId)}`,
  pane: (machineId: string, paneKey: string): string => `p:${join(machineId, paneKey)}`,
};

export interface ParsedTreeId {
  kind: TreeKind;
  /** machine id, then the keys below it, in the order the id was built. */
  keys: string[];
}

const KIND_OF_PREFIX: Readonly<Record<string, TreeKind>> = { m: "machine", s: "space", t: "tab", p: "pane" };

/** The inverse of `treeId`; null for an id this module did not make. */
export function parseTreeId(id: string): ParsedTreeId | null {
  const kind = KIND_OF_PREFIX[id.slice(0, 2).replace(":", "")];
  if (!kind || id[1] !== ":") return null;
  try {
    return { kind, keys: id.slice(2).split(SEP).map(decodeURIComponent) };
  } catch {
    return null;
  }
}

function paneRows(machineId: string, panes: readonly PaneLeaf[], naming: TreeNaming): TreeRow[] {
  return panes.map((leaf) => {
    const lane = naming.laneOf(leaf);
    return {
      id: treeId.pane(machineId, leaf.key),
      kind: "pane" as const,
      label: naming.paneLabel(leaf),
      ...(leaf.detail ? { meta: leaf.detail } : {}),
      ...(lane ? { lane } : {}),
      waiting: 0,
    };
  });
}

function spaceRow(machineId: string, space: SpaceNode, naming: TreeNaming): TreeRow {
  // A space with one tab shows its panes directly: the tab level is a layer the reader does not need (explorer-model).
  const children: TreeRow[] =
    space.tabs.length > 0
      ? space.tabs.map((tab) => ({
          id: treeId.tab(machineId, space.id, tab.id),
          kind: "tab" as const,
          label: naming.tabLabel(tab),
          waiting: tab.waiting,
          children: paneRows(machineId, tab.panes, naming),
        }))
      : paneRows(machineId, space.panes, naming);
  return { id: treeId.space(machineId, space.id), kind: "space", label: naming.spaceLabel(space), waiting: space.waiting, children };
}

/** host -> space -> (tab) -> pane, from the explorer model. Terminals that belong to no space hang off the machine. */
export function rowsOfMachines(machines: readonly MachineNode[], naming: TreeNaming): TreeRow[] {
  return machines.map((machine) => ({
    id: treeId.machine(machine.id),
    kind: "machine" as const,
    label: naming.machineLabel(machine),
    machine: machine.state,
    waiting: machine.waiting,
    children: [...machine.spaces.map((space) => spaceRow(machine.id, space, naming)), ...paneRows(machine.id, machine.terminals, naming)],
  }));
}

/** Every id in the rows, depth first: a test of "ids are unique" and the controlled `expanded` default read it. */
export function rowIds(rows: readonly TreeRow[]): string[] {
  return rows.flatMap((row) => [row.id, ...rowIds(row.children ?? [])]);
}

// ---- Host options ---------------------------------------------------------------------------------------------

export interface HostChoice {
  id: string;
  name: string;
  state: MachineNodeState;
  /** Shown beside the state; never holds a token (`MachineNode.address`). */
  address?: string | null;
}

/** The shape the base `select` takes, plus the state the component draws as a dot. */
export interface HostOption {
  value: string;
  label: string;
  description: string;
  state: MachineNodeState;
}

/** A host as an option: its name, then "<state word> · <address>". `words` is the caller's translated state names. */
export function hostOptions(hosts: readonly HostChoice[], words: Readonly<Record<MachineNodeState, string>>): HostOption[] {
  return hosts.map((host) => ({
    value: host.id,
    label: host.name,
    description: host.address ? `${words[host.state]} · ${host.address}` : words[host.state],
    state: host.state,
  }));
}

// ---- Typed-intent gate ----------------------------------------------------------------------------------------

/** The confirm button of a gated dialog is live only when what was typed is the word, exactly (trimmed, same case). */
export function intentMatches(typed: string, intent: string): boolean {
  return intent.length > 0 && typed.trim() === intent;
}

// ---- Page frame bands -----------------------------------------------------------------------------------------

/** The bands of a page frame, top to bottom. Only `header` and `body` always render. */
export type PageFrameBand = "header" | "toolbar" | "notice" | "body";

export const PAGE_FRAME_BANDS: readonly PageFrameBand[] = ["header", "toolbar", "notice", "body"];

/**
 * Which bands a frame renders, in order: a page with no toolbar (or no notice) has no such band at all, rather than
 * an empty row keeping its height. `PageFrame` draws exactly this list, so the rule is testable without a DOM.
 */
export function pageFrameBands(has: { toolbar: boolean; notice: boolean }): PageFrameBand[] {
  return PAGE_FRAME_BANDS.filter((band) => (band === "toolbar" ? has.toolbar : band === "notice" ? has.notice : true));
}
