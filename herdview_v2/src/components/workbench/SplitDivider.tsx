"use client";

/*
 * One split's divider (split out of `WorkbenchScreen.tsx`, behaviour unchanged): a `separator` strip on the split's
 * boundary that the pointer drags and the arrow keys nudge, clamped by `splitBounds`. A drag previews while it moves and
 * commits (`layout.set_split_ratio`) on release; an arrow key commits one step (Shift: a larger one).
 */
import { useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import type { TabLayoutView } from "@/lib/model";
import { dragRatio, type LayoutDivider, type SplitPreview } from "@/ui/workbench/s5";
import { DIVIDER_STEP, DIVIDER_STEP_LARGE, clampRatio, splitBounds } from "./workbench-model.ts";

const PERCENT = (value: number): string => `${Math.round(value * 10_000) / 100}%`;
/** The strip is 10 px thick (a 2 px line with 4 px of hit area each side) and centred on the boundary. */
const STRIP_PX = 10;
const STRIP_OFFSET_PX = STRIP_PX / 2;
const MIN_DRAG_DELTA = 0.005;

type Style = Record<string, string>;

/** Where the strip sits, in percent of the tab's cell grid. */
function stripStyle(divider: LayoutDivider, layout: TabLayoutView, vertical: boolean): Style {
  const { area, ratio } = divider;
  if (vertical) {
    const start = area.x + area.width * ratio;
    return { left: PERCENT(start / layout.width), top: PERCENT(area.y / layout.height), height: PERCENT(area.height / layout.height), width: `${STRIP_PX}px`, transform: `translateX(-${STRIP_OFFSET_PX}px)` };
  }
  const start = area.y + area.height * ratio;
  return { top: PERCENT(start / layout.height), left: PERCENT(area.x / layout.width), width: PERCENT(area.width / layout.width), height: `${STRIP_PX}px`, transform: `translateY(-${STRIP_OFFSET_PX}px)` };
}

interface DividerProps {
  divider: LayoutDivider;
  layout: TabLayoutView;
  area: RefObject<HTMLDivElement | null>;
  onPreview: (preview: SplitPreview | null) => void;
  onCommit: (divider: LayoutDivider, ratio: number) => void;
  label: string;
}

/** Pointer drag (preview while moving, commit on release) and arrow-key steps for one divider. */
function useDividerGestures({ divider, layout, area, onPreview, onCommit }: Omit<DividerProps, "label">) {
  const bounds = splitBounds(divider);
  const vertical = divider.direction === "right";
  const dragging = useRef(false);
  const ratioAt = (event: ReactPointerEvent): number | null => {
    const box = area.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return null;
    const pointer = { x: ((event.clientX - box.left) / box.width) * layout.width, y: ((event.clientY - box.top) / box.height) * layout.height };
    return clampRatio(dragRatio(divider.area, divider.direction, pointer), bounds);
  };
  const onKeyDown = (event: ReactKeyboardEvent): void => {
    const forward = vertical ? "ArrowRight" : "ArrowDown";
    const back = vertical ? "ArrowLeft" : "ArrowUp";
    if (event.key !== forward && event.key !== back) return;
    event.preventDefault();
    const step = event.shiftKey ? DIVIDER_STEP_LARGE : DIVIDER_STEP;
    onCommit(divider, clampRatio(divider.ratio + (event.key === forward ? step : -step), bounds));
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent): void => {
    if (!dragging.current) return;
    const ratio = ratioAt(event);
    if (ratio !== null) onPreview({ divider, ratio });
  };
  const onPointerUp = (event: ReactPointerEvent): void => {
    if (!dragging.current) return;
    dragging.current = false;
    const ratio = ratioAt(event);
    onPreview(null);
    if (ratio !== null && Math.abs(ratio - divider.ratio) >= MIN_DRAG_DELTA) onCommit(divider, ratio);
  };
  const onPointerCancel = (): void => { dragging.current = false; onPreview(null); };
  return { bounds, vertical, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onKeyDown } };
}

export function SplitDivider({ label, ...props }: DividerProps) {
  const { divider, layout } = props;
  const { bounds, vertical, handlers } = useDividerGestures(props);
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={label}
      aria-valuemin={Math.round(bounds.min * 100)}
      aria-valuemax={Math.round(bounds.max * 100)}
      aria-valuenow={Math.round(divider.ratio * 100)}
      data-testid={TESTID.workbench.divider}
      data-direction={divider.direction}
      className={`absolute z-10 touch-none bg-(--aui-border) hover:bg-(--aui-border-strong) focus-visible:bg-(--aui-focus) ${vertical ? "cursor-col-resize" : "cursor-row-resize"}`}
      style={{ ...stripStyle(divider, layout, vertical), backgroundClip: "content-box", padding: vertical ? "0 4px" : "4px 0" }}
      {...handlers}
    />
  );
}
