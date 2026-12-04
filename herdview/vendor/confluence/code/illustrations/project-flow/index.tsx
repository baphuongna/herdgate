/* Adapted from Affect UI (illustrations/project-flow), Pro. DOM/CSS captured from the live preview. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef } from "react";
import { html } from "./content";

export type ProjectFlowProps = {
  className?: string;
  label?: string;
  theme?: "light" | "dark";
};

/** Animated scene of a client task branching into subtasks, notes and assigned roles. */
export function ProjectFlow({
  className,
  label = "A client task branching into subtasks and assigned roles",
  theme = "dark",
}: ProjectFlowProps) {
  const ref = useRef<HTMLDivElement>(null);

  // The 2312 x 1644 artboard is scaled to the width of its container.
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => node.style.setProperty("--ui-pf-scale", String(node.clientWidth / 2312));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const markup = html
    .replace(/data-theme="(?:light|dark)"/, `data-theme="${theme}"`)
    .replace(/aria-label="[^"]*"/, `aria-label="${label}"`);

  return (
    <div
      ref={ref}
      className={["project-flow-demo", className].filter(Boolean).join(" ")}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
