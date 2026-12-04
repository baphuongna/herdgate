/* Adapted from Affect UI (motion/blur-crossfade.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from "react";

/*
 * Blur Crossfade – swaps one piece of content for the next: the old layer blurs out while the
 * new one blurs in, and the box morphs between their sizes. The styles live in ./index.css.
 */

type Swap = { id: string; node: ReactNode; n: number; w: number; h: number };

const prefersReduced = () => typeof window !== "undefined" && !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches;

export type BlurCrossfadeProps<T extends ElementType = "div"> = {
  /** Change this to crossfade to the new children */
  id: string;
  /** The content to show */
  children: ReactNode;
  /** Length of the swap in ms; 0 switches instantly; defaults to 420 */
  duration?: number;
  /** Blur radius in px at the ends of the swap; defaults to 10 */
  blur?: number;
  /** Morph the box height, both width and height, or nothing; defaults to "height" */
  morph?: "height" | "both" | "none";
  /** Element to render; defaults to "div" */
  as?: T;
  /** Extra class on the root */
  className?: string;
  /** Extra inline styles on the root */
  style?: CSSProperties;
};

export function BlurCrossfade<T extends ElementType = "div">({
  id,
  children,
  duration = 420,
  blur = 10,
  morph = "height",
  as,
  className,
  style,
}: BlurCrossfadeProps<T>) {
  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLElement>(null);
  const [swap, setSwap] = useState<Swap | null>(null);
  const lastId = useRef(id);
  const lastChildren = useRef(children);
  const size = useRef({ w: 0, h: 0 });
  const busy = useRef(false);
  const timer = useRef(0);
  const count = useRef(0);
  const Tag = (as ?? "div") as ElementType;

  useLayoutEffect(() => {
    const box = root.current;
    const content = layer.current;
    // Same id: keep the latest children ready for the next swap.
    if (id === lastId.current || !box || !content) {
      lastChildren.current = children;
      return;
    }
    lastId.current = id;
    const outgoing = lastChildren.current;
    lastChildren.current = children;
    window.clearTimeout(timer.current);

    const next = { w: content.offsetWidth, h: content.offsetHeight };
    if (prefersReduced() || duration <= 0) {
      setSwap(null);
      box.style.height = box.style.width = box.style.transition = "";
      box.removeAttribute("data-busy");
      busy.current = false;
      size.current = next;
      return;
    }

    const rect = box.getBoundingClientRect();
    const from = busy.current ? { w: rect.width, h: rect.height } : size.current;
    setSwap({ id: lastId.current, node: outgoing, n: ++count.current, w: size.current.w, h: size.current.h });
    size.current = next;
    busy.current = true;
    box.setAttribute("data-busy", "");
    if (morph !== "none") {
      box.style.transition = "none";
      box.style.height = `${from.h}px`;
      if (morph === "both") box.style.width = `${from.w}px`;
      void box.offsetHeight;
      const transition = `${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      box.style.transition = morph === "both" ? `height ${transition}, width ${transition}` : `height ${transition}`;
      box.style.height = `${next.h}px`;
      if (morph === "both") box.style.width = `${next.w}px`;
    }
    timer.current = window.setTimeout(() => {
      box.style.height = box.style.width = box.style.transition = "";
      box.removeAttribute("data-busy");
      busy.current = false;
      setSwap(null);
    }, duration + 30);
  });

  useEffect(() => {
    const content = layer.current;
    if (!content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (!busy.current) size.current = { w: content.offsetWidth, h: content.offsetHeight };
    });
    observer.observe(content);
    size.current = { w: content.offsetWidth, h: content.offsetHeight };
    return () => observer.disconnect();
  }, [id]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const vars = {
    "--ui-bx-duration": `${duration}ms`,
    "--ui-bx-blur": `${blur}px`,
    ...style,
  } as CSSProperties;

  return (
    <>
      <Tag
        ref={root as never}
        className={["ui-bx", `ui-bx--${morph}`, className].filter(Boolean).join(" ")}
        style={vars}
      >
        <Tag ref={layer as never} className={`ui-bx__layer${swap ? " ui-bx__layer--in" : ""}`} key={`c-${id}`}>
          {children}
        </Tag>
        {swap && (
          <Tag
            className="ui-bx__layer ui-bx__layer--out"
            aria-hidden="true"
            inert
            style={{ width: swap.w || undefined }}
            key={`x-${swap.id}-${swap.n}`}
          >
            {swap.node}
          </Tag>
        )}
      </Tag>
    </>
  );
}
