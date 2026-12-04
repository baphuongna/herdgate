/* Adapted from Affect UI (motion/gradient-floor.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/*
 * Gradient Floor – a blurred colour gradient that glows up from the bottom edge, with two
 * layers whose peaks and valleys rise and fall against each other. The path morph runs in one
 * requestAnimationFrame loop and pauses as soon as the floor leaves the screen. The styles
 * live in ./index.css.
 */

/** One ridge of the floor: the x positions are fixed, only the y values are waved. */
type Ridge = {
  k: number;
  v1: [number, number];
  c: [number, number];
  l: [number, number];
  bottom: number;
  r: [number, number];
  v4: [number, number];
  v3: [number, number];
  m2: [number, number];
  m1: [number, number];
  v2: [number, number];
};

const colorRidge: Ridge = {
  k: 1,
  v1: [926.8, 565.8],
  c: [302.1, 297.3],
  l: [291.3, 291.3],
  bottom: 1222.8,
  r: [3155.8, 361.3],
  v4: [2493.8, 565.8],
  v3: [2189.3, 565.8],
  m2: [1898.8, 428.8],
  m1: [1510.8, 428.8],
  v2: [1230.8, 565.8],
};

const lightRidge: Ridge = {
  k: 0.8427,
  v1: [781.039, 476.815],
  c: [254.588, 250.543],
  l: [245.486, 245.486],
  bottom: 1030.49,
  r: [2659.48, 304.477],
  v4: [2101.59, 476.815],
  v3: [1844.98, 476.815],
  m2: [1600.17, 361.361],
  m1: [1273.19, 361.361],
  v2: [1037.23, 476.815],
};

const waveLeft = 110;
const waveRight = 80;

function path(ridge: Ridge, t: number) {
  const wave = {
    l: waveLeft * Math.sin(t),
    m: -110 * Math.sin(t + 0.5),
    r: waveLeft * Math.sin(t + 1),
    vL: waveRight * Math.sin(t + Math.PI / 2 + 0.25),
    vR: waveRight * Math.sin(t - Math.PI / 2 + 0.75),
  };
  const y = (point: [number, number], offset: number) => (point[1] + offset * ridge.k).toFixed(1);
  return `M${ridge.v1[0]} ${y(ridge.v1, wave.vL)}C${ridge.v1[0]} ${y(ridge.v1, wave.vL)} ${ridge.c[0]} ${y(ridge.c, wave.l)} ${ridge.l[0]} ${y(ridge.l, wave.l)}V${ridge.bottom}H${ridge.r[0]}V${y(ridge.r, wave.r)}L${ridge.v4[0]} ${y(ridge.v4, wave.vR)}H${ridge.v3[0]}V${y(ridge.v3, wave.vR)}L${ridge.m2[0]} ${y(ridge.m2, wave.m)}H${ridge.m1[0]}V${y(ridge.m1, wave.m)}L${ridge.v2[0]} ${y(ridge.v2, wave.vL)}H${ridge.v1[0]}V${y(ridge.v1, wave.vL)}Z`;
}

export type GradientFloorProps = {
  /** Content rendered above the floor */
  children?: ReactNode;
  /** Gradient from the crest down; defaults to orange, pink and blue */
  colors?: [string, string, string];
  /** Seconds per morph loop; 0 keeps the shape still; defaults to 3 */
  speed?: number;
  /** Extra class on the root, e.g. for height or rounded corners */
  className?: string;
};

export function GradientFloor({ children, colors = ["#FF7700", "#FF0055", "#0073FF"], speed = 3, className }: GradientFloorProps) {
  const id = `ui-gf${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const root = useRef<HTMLDivElement>(null);
  const colorPath = useRef<SVGPathElement>(null);
  const lightPath = useRef<SVGPathElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const animate = speed > 0 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < 32) return;
      last = now;
      const t = (now / (speed * 1000)) * Math.PI * 2;
      colorPath.current?.setAttribute("d", path(colorRidge, t));
      lightPath.current?.setAttribute("d", path(lightRidge, t));
    };
    if (typeof IntersectionObserver === "undefined") {
      if (animate) frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      el.toggleAttribute("data-paused", !entry.isIntersecting);
      if (entry.isIntersecting && animate) frame = requestAnimationFrame(tick);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [speed]);

  return (
    <div ref={root} className={["ui-gf", className].filter(Boolean).join(" ")}>
      <div className="ui-gf-layer ui-gf-layer--color" aria-hidden="true">
        <div className="ui-gf-bleed">
          <svg viewBox="0 0 3447.1 1514.1" preserveAspectRatio="none">
            <defs>
              <linearGradient id={`${id}-fill`} x1="1723.8" y1="423.3" x2="1723.8" y2="894.3" gradientUnits="userSpaceOnUse">
                <stop stopColor={colors[0]} />
                <stop offset="0.302885" stopColor={colors[1]} />
                <stop offset="0.673077" stopColor={colors[2]} />
              </linearGradient>
            </defs>
            <path ref={colorPath} d={path(colorRidge, 0)} fill={`url(#${id}-fill)`} />
          </svg>
        </div>
      </div>
      <div className="ui-gf-layer ui-gf-layer--light" aria-hidden="true">
        <div className="ui-gf-bleed">
          <svg viewBox="0 0 2904.96 1275.97" preserveAspectRatio="none">
            <path ref={lightPath} d={path(lightRidge, 0)} fill="#fff" fillOpacity="0.8" />
          </svg>
        </div>
      </div>
      {children != null && <div className="ui-gf-content">{children}</div>}
    </div>
  );
}
