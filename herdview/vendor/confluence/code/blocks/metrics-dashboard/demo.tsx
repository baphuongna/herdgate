/* Adapted from Affect UI (blocks/metrics-dashboard-clean.tsx demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./demo.css";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { MetricsDashboard } from "./index";

/*
 * The demo shows the dashboard with its own shop data and scales it to the catalog stage.
 */

const FRAME = 880;

export default function MetricsDashboardDemo({ thumbnail }: { thumbnail?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; card: boolean } | null>(null);

  useLayoutEffect(() => {
    const element = root.current;
    const host = element?.closest("[data-catalog-stage]") as HTMLElement | null;
    if (!element || !host) return;
    const measure = () => {
      const width = host.clientWidth;
      if (thumbnail || width < 760) return setFit({ scale: (width - 48) / FRAME, card: true });
      setFit({ scale: Math.min(0.82, (width - 140) / FRAME), card: false });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [thumbnail]);

  const frameStyle: CSSProperties | undefined = fit
    ? fit.card
      ? { width: FRAME, transform: `scale(${fit.scale})` }
      : { width: FRAME, zoom: fit.scale }
    : undefined;

  return (
    <div ref={root} className="mdc-demo" data-fit={fit ? (fit.card ? "card" : "stage") : undefined}>
      <div className="mdc-demo__frame" style={frameStyle}>
        <MetricsDashboard />
      </div>
    </div>
  );
}
