/* Adapted from Affect UI (motion/gradient-text.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/*
 * Gradient Text – letters cut from a liquid, ever-flowing gradient. The color sweeps across
 * the word the first time it's seen. The text stays real, selectable text; the gradient copy
 * on top is hidden from screen readers. Font, size and weight come from the parent.
 * The styles live in ./index.css.
 */
export type GradientTextProps = {
  /** The text to fill with the gradient */
  children: ReactNode;
  /** Gradient start, end and up to two blob colors; replaces the dark-mode colors too */
  colors?: string[];
  /** Seconds per flow cycle; defaults to 8 */
  speed?: number;
  /** Sweep the color in from left to right when the text scrolls into view; defaults to true */
  sweep?: boolean;
  /** Element to render; defaults to "span" */
  as?: "span" | "h1" | "h2" | "p";
  /** Extra class on the root */
  className?: string;
};

export function GradientText({ children, colors, speed = 8, sweep = true, as: Tag = "span", className }: GradientTextProps) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<string>(sweep ? "idle" : "in");

  // Sweep once, the first time the text is 60% visible.
  useEffect(() => {
    if (!sweep) {
      setState("in");
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setState("in");
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState("in");
          observer.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [sweep]);

  const style: Record<string, string> = { "--ui-gt-speed": `${speed}s` };
  if (colors?.length) {
    const [c1, c2 = c1, c3 = c1, c4 = c2] = colors;
    Object.assign(style, {
      "--ui-gt-c1": c1,
      "--ui-gt-c2": c2,
      "--ui-gt-c3": c3,
      "--ui-gt-c4": c4,
    });
  }

  return (
    <Tag
      ref={ref as never}
      className={["ui-gt", className].filter(Boolean).join(" ")}
      data-state={state}
      data-sweep={sweep ? "" : undefined}
      style={style as CSSProperties}
    >
      <span className="ui-gt__base">{children}</span>
      <span className="ui-gt__fill" aria-hidden="true">{children}</span>
    </Tag>
  );
}
