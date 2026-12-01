/*
 * Kit recipe 10 — Peek: the one context preview that never leaves the context (blueprint §6.1
 * #10, §5.4 popover ladder). Free bases: `hover-card` (point at a row) and `popover` (pinned by
 * a press). It keeps the current peek's overlay behaviour — the card floats above the page and
 * never pushes layout — behind a deliberately slim API: content + trigger + where.
 */
import { cloneElement, useId, useState, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { HoverCard } from "@confluence/components/hover-card/index";
import "@confluence/components/hover-card/index.css";
import { Popover } from "@confluence/components/popover/index";
import "@confluence/components/popover/index.css";

export type PeekSide = "bottom" | "top" | "right" | "left";
export type PeekAlign = "start" | "center" | "end";

type Shared = {
  content: ReactNode;
  /** Exactly one focusable element that opens the peek */
  children: ReactElement<{ onClick?: (event: MouseEvent<HTMLElement>) => void }>;
  side?: PeekSide;
  align?: PeekAlign;
  onOpenChange?: (open: boolean) => void;
};

type PeekProps = Shared & ({ mode?: "hover" } | { mode: "click"; label: string });

export function Peek(props: PeekProps) {
  const { content, children, side = "bottom", align = "start", onOpenChange } = props;
  if (props.mode !== "click") {
    return (
      <HoverCard content={content} side={side} align={align} className="hv-peek" onOpenChange={onOpenChange}>
        {children}
      </HoverCard>
    );
  }
  return <PeekClick content={content} label={props.label} side={side} align={align} onOpenChange={onOpenChange}>{children}</PeekClick>;
}

function PeekClick({ content, children, label, side, align, onOpenChange }: Shared & { label: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const change = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  const trigger = cloneElement(children as ReactElement<Record<string, unknown>>, {
    onClick: (event: MouseEvent<HTMLElement>) => {
      children.props.onClick?.(event);
      if (!event.defaultPrevented) change(!open);
    },
    "aria-haspopup": "dialog",
    "aria-expanded": open,
    "aria-controls": open ? id : undefined,
  });
  return (
    <span className="hv-peek__anchor">
      {trigger}
      <Popover id={id} role="dialog" aria-label={label} open={open} onClose={() => change(false)} side={side} align={align} className="hv-peek">
        {content}
      </Popover>
    </span>
  );
}
