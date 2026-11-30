import { useCallback, useMemo, useRef, useState } from "react";
import { session, useSession } from "@/lib/client/session";
import { dragRatio, layoutDividers, type LayoutDivider } from "@/components/workbench/s5";
import { opAvailable } from "@/components/workbench/availability";
import "@/styles/s5.css";

/**
 * C07: draggable dividers over a Herdr tab's real split layout. The pane header's minimap already
 * draws the cell rectangles; this layer turns the boundaries between them into handles that write
 * `layout.set_split_ratio { path, ratio }`. The path is reconstructed from the pane rectangles
 * (`workbench/s5.ts` `layoutDividers`), so a layout that does not read back as guillotine splits
 * yields no handle instead of a guessed path.
 */
export function SplitDividers({
  tabId,
  paneId,
  grid,
  holder,
}: {
  tabId: string;
  paneId: string;
  /** Herdr's cell-size hint for the pane; only used to keep the drag ratio in the pane's units. */
  grid: { cols: number; rows: number };
  holder: React.RefObject<HTMLElement | null>;
}): React.ReactNode {
  const state = useSession();
  const layout = state.layouts.find((item) => item.tabId === tabId);
  const enabled = opAvailable(state, "layout.split_ratio", session.canAct, "tui") === "ok";
  const active = useRef<LayoutDivider | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const dividers = useMemo(
    () => (layout && layout.panes.length > 1 ? layoutDividers({ width: layout.width, height: layout.height, panes: layout.panes }) : []),
    [layout],
  );

  /** A pointer position in the layout's own cells (0..width, 0..height). */
  const toCell = useCallback((clientX: number, clientY: number) => {
    const element = holder.current;
    const rect = element?.getBoundingClientRect();
    if (!layout || !rect || rect.width <= 0 || rect.height <= 0) return null;
    return { x: ((clientX - rect.left) / rect.width) * layout.width, y: ((clientY - rect.top) / rect.height) * layout.height };
  }, [holder, layout]);

  const write = useCallback(async (divider: LayoutDivider, ratio: number) => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    try {
      await session.setSplitRatio(tabId, divider.path, ratio);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      busy.current = false;
    }
  }, [tabId]);

  const begin = (event: React.PointerEvent<HTMLDivElement>, divider: LayoutDivider) => {
    if (!enabled) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    active.current = divider;
    setHint(`${Math.round(divider.ratio * 100)}%`);
    const move = (moveEvent: PointerEvent) => {
      const cell = toCell(moveEvent.clientX, moveEvent.clientY);
      if (!cell || !active.current) return;
      setHint(`${Math.round(dragRatio(active.current.area, active.current.direction, cell) * 100)}%`);
    };
    const end = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      const dividerNow = active.current;
      active.current = null;
      setHint(null);
      const cell = toCell(upEvent.clientX, upEvent.clientY);
      if (!dividerNow || !cell) return;
      const ratio = dragRatio(dividerNow.area, dividerNow.direction, cell);
      if (Math.abs(ratio - dividerNow.ratio) < 0.01) return; // a click, not a drag
      void write(dividerNow, ratio);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  if (!layout || dividers.length === 0) return null;
  void (grid.cols + grid.rows); // the grid names the pane, not the tab; the layout's own space drives the drag

  return (
    <div className="pointer-events-none absolute inset-0 z-10" data-testid="s5-dividers">
      {error && (
        <p role="alert" className="pointer-events-auto absolute bottom-1 left-1 m-0 rounded bg-(--aui-surface) px-2 py-1 text-[11px] text-(--aui-danger)">{error}</p>
      )}
      {dividers.map((divider) => {
        const area = divider.area;
        const style = divider.direction === "right"
          ? { left: `${((area.x + area.width * divider.ratio) / layout.width) * 100}%`, top: `${(area.y / layout.height) * 100}%`, height: `${(area.height / layout.height) * 100}%` }
          : { top: `${((area.y + area.height * divider.ratio) / layout.height) * 100}%`, left: `${(area.x / layout.width) * 100}%`, width: `${(area.width / layout.width) * 100}%` };
        return (
          <div
            key={divider.path.map((side) => (side ? "1" : "0")).join("") || "root"}
            className="hv-s5-divider pointer-events-auto"
            data-direction={divider.direction}
            data-path={divider.path.map((side) => (side ? "1" : "0")).join("") || "root"}
            data-testid={`s5-divider-${divider.path.map((side) => (side ? "1" : "0")).join("") || "root"}`}
            style={style}
            role="separator"
            tabIndex={enabled ? 0 : -1}
            aria-orientation={divider.direction === "right" ? "vertical" : "horizontal"}
            aria-label={`Split ratio ${Math.round(divider.ratio * 100)} percent`}
            aria-disabled={!enabled || undefined}
            title={enabled ? "Drag, or use the arrow keys, to change the split ratio" : "Split ratios need an interactive Herdr session"}
            onPointerDown={(event) => begin(event, divider)}
            onKeyDown={(event) => {
              if (!enabled || busy.current) return;
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
              event.preventDefault();
              event.stopPropagation();
              const back = event.key === "ArrowLeft" || event.key === "ArrowUp";
              const next = Math.round(Math.max(0.1, Math.min(0.9, divider.ratio + (back ? -0.05 : 0.05))) * 100) / 100;
              if (next !== divider.ratio) void write(divider, next);
            }}
          />
        );
      })}
      {hint && active.current && (
        <span
          className="hv-s5-divider-hint"
          style={active.current.direction === "right"
            ? { left: `calc(${((active.current.area.x + active.current.area.width * (Number.parseInt(hint, 10) / 100)) / layout.width) * 100}% + 6px)`, top: "2px" }
            : { top: `calc(${((active.current.area.y + active.current.area.height * (Number.parseInt(hint, 10) / 100)) / layout.height) * 100}% + 6px)`, left: "2px" }}
        >
          {hint}
        </span>
      )}
    </div>
  );
}
