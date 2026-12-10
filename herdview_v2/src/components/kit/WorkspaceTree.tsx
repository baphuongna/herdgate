/*
 * Kit WorkspaceTree: adapts the base `tree-view` (`@tavrix/components/tree-view`: WAI-ARIA tree, one tab stop,
 * arrows, type-ahead, controlled expansion). The base draws any hierarchy; it does not know herdview's: host ->
 * space -> (tab) -> pane, built from the explorer model (`rowsOfMachines`). This file adds what a row means here: a
 * lane dot on a pane, a connection dot on a host, a waiting count (base `badge`), and ids a click can be read back
 * from (`parseTreeId`). Words come from the caller (`TreeNaming`), never from this file.
 */
"use client";

import { Badge } from "@tavrix/components/badge";
import { TreeView, type TreeNode } from "@tavrix/components/tree-view";
import { useMemo } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import type { MachineNode, MachineNodeState } from "../../lib/client/explorer-model.ts";
import { StatusPill } from "./StatusPill.tsx";
import { MACHINE_LOOK, parseTreeId, rowsOfMachines, type ParsedTreeId, type TreeNaming, type TreeRow } from "./model.ts";

export interface WorkspaceTreeProps {
  machines: readonly MachineNode[];
  naming: TreeNaming;
  /** The accessible name of a host's connection dot ("Connected"); the caller translates. */
  stateWord: (state: MachineNodeState) => string;
  /** A tree id from `treeId.*`. */
  selectedId?: string | null;
  /** A row was picked: what kind and which keys (machine id, then space/tab/pane keys). */
  onPick?: (picked: ParsedTreeId) => void;
  expanded?: string[];
  defaultExpanded?: string[];
  onExpandedChange?: (expanded: string[]) => void;
  emptyText: string;
  "aria-label": string;
}

export function WorkspaceTree({ machines, naming, stateWord, selectedId, onPick, expanded, defaultExpanded, onExpandedChange, emptyText, "aria-label": ariaLabel }: WorkspaceTreeProps) {
  const items = useMemo(() => rowsOfMachines(machines, naming).map((row) => toNode(row, stateWord)), [machines, naming, stateWord]);
  return (
    <div data-testid={TESTID.kit.tree} className="min-w-0">
      <TreeView
        items={items}
        aria-label={ariaLabel}
        emptyText={emptyText}
        {...(selectedId !== undefined ? { selected: selectedId } : {})}
        {...(expanded ? { expanded } : {})}
        {...(defaultExpanded ? { defaultExpanded } : {})}
        {...(onExpandedChange ? { onExpandedChange } : {})}
        onSelect={(id) => {
          const parsed = parseTreeId(id);
          if (parsed) onPick?.(parsed);
        }}
      />
    </div>
  );
}

function toNode(row: TreeRow, stateWord: (state: MachineNodeState) => string): TreeNode {
  return {
    id: row.id,
    label: row.label,
    icon: glyphOf(row, stateWord),
    meta: row.waiting > 0 && row.kind !== "pane" ? <Badge count={row.waiting} tone="warning" /> : row.meta,
    ...(row.children ? { children: row.children.map((child) => toNode(child, stateWord)) } : {}),
  };
}

function glyphOf(row: TreeRow, stateWord: (state: MachineNodeState) => string) {
  if (row.lane) return <StatusPill state={row.lane} dot />;
  if (row.machine) {
    const look = MACHINE_LOOK[row.machine];
    return <Badge tone={look.tone} dot live={look.live} role="img" aria-label={stateWord(row.machine)} />;
  }
  return undefined;
}
