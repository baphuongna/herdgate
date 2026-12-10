/*
 * The pure half of the Workbench (ticket 07): no React, no socket, so `node --test` runs it.
 *
 * Base: none. These are herdview rules the base has no concept of: how far a divider may travel before a pane
 * is narrower than the fold floor, which tab is "live", what one tab's status dot says, and how first-byte
 * latency is summarised. Behaviour that already lives in `lib/` (input order, Telex, IME, find) is NOT here.
 */
import { FOLD_MIN_COLS } from "../../lib/client/read-options.ts";
import { laneOfState, type PaneLane } from "../../lib/client/pane-lane.ts";
import type { TabLayoutView, TabSummary, Terminal } from "../../lib/model.ts";
import type { LayoutDivider } from "../../ui/workbench/s5.ts";

/** Herdr will not take a ratio outside this range (`dragRatio` in `ui/workbench/s5.ts` clamps to the same). */
export const HERDR_MIN_RATIO = 0.1;
export const HERDR_MAX_RATIO = 0.9;
/** A pane keeps at least this many rows; three is a prompt, one output line and a status line. */
export const MIN_PANE_ROWS = 3;

export interface RatioBounds { min: number; max: number }

/**
 * How far a divider may be dragged. The floor is `FOLD_MIN_COLS` columns (the width below which a folded grid is
 * unreadable, `client/read-options.ts`) for a side-by-side split and `MIN_PANE_ROWS` rows for a stacked one, each
 * side, never looser than Herdr's own 0.1..0.9. A split too small for two floors keeps the Herdr range: the drag is
 * then a matter for Herdr, which refuses what it cannot do.
 */
export function splitBounds(divider: Pick<LayoutDivider, "direction" | "area">): RatioBounds {
  const extent = divider.direction === "right" ? divider.area.width : divider.area.height;
  const floor = divider.direction === "right" ? FOLD_MIN_COLS : MIN_PANE_ROWS;
  if (!(extent > 0) || extent < floor * 2) return { min: HERDR_MIN_RATIO, max: HERDR_MAX_RATIO };
  const share = floor / extent;
  return { min: Math.max(HERDR_MIN_RATIO, share), max: Math.min(HERDR_MAX_RATIO, 1 - share) };
}

export const clampRatio = (ratio: number, bounds: RatioBounds): number =>
  Number.isFinite(ratio) ? Math.min(bounds.max, Math.max(bounds.min, ratio)) : (bounds.min + bounds.max) / 2;

/** The step a divider's arrow key moves, as a share of the split; Shift takes a larger one. */
export const DIVIDER_STEP = 0.02;
export const DIVIDER_STEP_LARGE = 0.1;

/** A tab as the strip draws it: Herdr's own tab, its lane and the panes in it that wait for a person. */
export interface WorkbenchTab {
  id: string;
  label: string;
  lane: PaneLane;
  waiting: number;
  paneCount: number;
}

/** The tabs of one workspace, in Herdr's order, each with the worst lane among its panes (waiting beats running). */
export function workbenchTabs(tabs: readonly TabSummary[], terminals: readonly Terminal[], workspaceId: string | null): WorkbenchTab[] {
  return tabs
    .filter((tab) => workspaceId === null || tab.workspaceId === workspaceId)
    .map((tab) => {
      const panes = terminals.filter((terminal) => terminal.tabId === tab.id);
      const lanes = panes.map((pane) => laneOfState(pane.status?.state));
      const lane: PaneLane = lanes.includes("waiting") ? "waiting"
        : lanes.includes("running") ? "running"
        : tab.agentStatus ? laneOfState(tab.agentStatus)
        : lanes.includes("done") ? "done"
        : lanes.includes("idle") ? "idle" : "unknown";
      return { id: tab.id, label: tab.label, lane, waiting: lanes.filter((item) => item === "waiting").length, paneCount: tab.paneCount };
    });
}

/** The layout of one tab, when Herdr reported one with at least two panes (one pane needs no split drawing). */
export function layoutOfTab(layouts: readonly TabLayoutView[], tabId: string | undefined, workspaceId: string | undefined): TabLayoutView | null {
  if (!tabId) return null;
  const found = layouts.find((layout) => layout.tabId === tabId && (workspaceId === undefined || layout.workspaceId === workspaceId));
  return found && found.panes.length > 1 && !found.zoomed ? found : null;
}

/** A pane's box inside the tab as CSS percentages (Herdr reports cells; the tab is `width x height` cells). */
export function paneBox(rect: { x: number; y: number; width: number; height: number }, layout: Pick<TabLayoutView, "width" | "height">): { left: string; top: string; width: string; height: string } {
  const pct = (value: number, total: number): string => `${total > 0 ? Math.round((value / total) * 10_000) / 100 : 0}%`;
  return { left: pct(rect.x, layout.width), top: pct(rect.y, layout.height), width: pct(rect.width, layout.width), height: pct(rect.height, layout.height) };
}

/** The median of a list of latencies in ms; null for none. Even counts average the two middle values. */
export function median(values: readonly number[]): number | null {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** `state.selected` for a window that has none: the first attachable pane, so a fresh page is never blank. */
export function firstAttachable(terminals: readonly Terminal[]): string | null {
  return terminals.find((terminal) => terminal.attachable)?.key ?? terminals[0]?.key ?? null;
}
