/*
 * Kit SplitPane: adapts the base `resizable` (`@tavrix/components/resizable`, panel group + panels + a real
 * separator with keyboard steps). The base speaks percentages and "horizontal | vertical"; Herdr speaks a first-half
 * ratio and "right | down" (`LayoutDivider`). This file is that translation and one rule: neither half may go below
 * `MIN_SPLIT_RATIO`. One split holds two children; a tree of splits nests SplitPanes (ticket 07 builds it from
 * `layoutDividers`). The base keeps sizes itself after mount, so an outside ratio change remounts the group.
 */
"use client";

import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@tavrix/components/resizable";
import { useRef, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { MAX_SPLIT_RATIO, MIN_SPLIT_RATIO, ratioOfSizes, sizesOfRatio, type SplitDirection } from "./model.ts";

export interface SplitPaneProps {
  direction: SplitDirection;
  /** The first half's share, 0..1 (Herdr's `ratio`). */
  ratio: number;
  /** After the user resizes (drag release, arrow key, double-click reset). */
  onRatioChange?: (ratio: number) => void;
  first: ReactNode;
  second: ReactNode;
  /** The divider's accessible name, translated by the caller. */
  dividerLabel: string;
}

export function SplitPane({ direction, ratio, onRatioChange, first, second, dividerLabel }: SplitPaneProps) {
  const emitted = useRef(ratio);
  const [generation, setGeneration] = useState(0);
  // A ratio the user did not just produce came from outside (a layout reload): the base must start over from it.
  if (Math.abs(emitted.current - ratio) > Number.EPSILON) {
    emitted.current = ratio;
    setGeneration((value) => value + 1);
  }
  const [firstSize, secondSize] = sizesOfRatio(ratio);

  return (
    <ResizablePanelGroup
      key={generation}
      direction={direction === "right" ? "horizontal" : "vertical"}
      data-testid={TESTID.kit.split}
      data-direction={direction}
      className="h-full min-h-0 w-full"
      onLayout={(sizes) => {
        const next = ratioOfSizes(sizes);
        if (next === null) return;
        emitted.current = next;
        onRatioChange?.(next);
      }}
    >
      <ResizablePanel defaultSize={firstSize} minSize={MIN_SPLIT_RATIO * 100} maxSize={MAX_SPLIT_RATIO * 100}>
        {first}
      </ResizablePanel>
      <ResizableHandle withHandle aria-label={dividerLabel} />
      <ResizablePanel defaultSize={secondSize} minSize={MIN_SPLIT_RATIO * 100} maxSize={MAX_SPLIT_RATIO * 100}>
        {second}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
