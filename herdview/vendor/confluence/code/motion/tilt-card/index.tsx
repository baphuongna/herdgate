/* Adapted from Affect UI (motion/tilt-card.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";

/*
 * Tilt Card – a card that tilts in 3D towards the pointer, with a soft glare that follows it
 * and a smooth spring back. Pointer moves are batched with requestAnimationFrame and written
 * to CSS variables; only transform and opacity animate. The styles live in ./index.css.
 */
export type TiltCardProps = {
  /** The card's content – it fills the tilting surface */
  children: ReactNode;
  /** Maximum tilt in degrees; defaults to 10 */
  maxTilt?: number;
  /** Show a soft glare that follows the pointer; defaults to true */
  glare?: boolean;
  /** Scale while the pointer is over the card; defaults to 1.02 */
  scale?: number;
  /** Perspective distance in px – smaller is more dramatic; defaults to 900 */
  perspective?: number;
  /** Extra class on the wrapper; set --ui-tc-radius to match your card's corners */
  className?: string;
};

export function TiltCard({ children, maxTilt = 10, glare = true, scale = 1.02, perspective = 900, className }: TiltCardProps) {
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const reduced = useRef(false);

  // Follow the system setting, including changes while the page is open.
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { reduced.current = query.matches; };
    sync();
    query.addEventListener("change", sync);
    return () => {
      query.removeEventListener("change", sync);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  const place = () => {
    frame.current = 0;
    const outer = root.current;
    const inner = card.current;
    const point = pointer.current;
    if (!outer || !inner || !point) return;
    const rect = outer.getBoundingClientRect();
    const x = Math.min(Math.max((point.x - rect.left) / rect.width, 0), 1);
    const y = Math.min(Math.max((point.y - rect.top) / rect.height, 0), 1);
    inner.style.setProperty("--rx", `${((0.5 - y) * 2 * maxTilt).toFixed(2)}deg`);
    inner.style.setProperty("--ry", `${((x - 0.5) * 2 * maxTilt).toFixed(2)}deg`);
    inner.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
    inner.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
  };

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const inner = card.current;
    if (inner && !inner.hasAttribute("data-active")) inner.setAttribute("data-active", "");
    if (reduced.current) return;
    pointer.current = { x: event.clientX, y: event.clientY };
    if (!frame.current) frame.current = requestAnimationFrame(place);
  };

  const onLeave = () => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    pointer.current = null;
    const inner = card.current;
    if (inner) {
      inner.removeAttribute("data-active");
      inner.style.setProperty("--rx", "0deg");
      inner.style.setProperty("--ry", "0deg");
    }
  };

  const style = {
    "--ui-tc-perspective": `${perspective}px`,
    "--ui-tc-scale": scale,
  } as CSSProperties;

  return (
    <div
      ref={root}
      className={["ui-tc", className].filter(Boolean).join(" ")}
      style={style}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onPointerCancel={onLeave}
    >
      <div ref={card} className="ui-tc-card">
        {children}
        {glare && <span className="ui-tc-glare" aria-hidden="true" />}
      </div>
    </div>
  );
}
