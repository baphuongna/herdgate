/* Adapted from Affect UI (components/latency-range demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useState } from "react";
import { LatencyRange, type LatencyPoint } from "./index";
import "./demo.css";

const noise = (seed: number) => {
  const value = Math.sin(seed * 9301 + 49297) * 233280;
  return value - Math.floor(value);
};

const hour = (seed: number): LatencyPoint => {
  const hourOfDay = seed % 24;
  const curve = Math.exp(-((hourOfDay - 13) ** 2) / 14);
  const p50 = 620 + curve * 420 + noise(seed) * 180;
  const spike = hourOfDay === 15 ? 1400 : 0;
  const p95 = p50 + 900 + curve * 900 + noise(seed + 40) * 500 + spike;
  return {
    label: String(hourOfDay).padStart(2, "0"),
    p50: Math.round(p50),
    p95: Math.round(p95),
    runs: Math.round(180 + curve * 640 + noise(seed + 80) * 90),
  };
};

const WINDOW = 16;
const START = 3;

export default function LatencyRangeDemo() {
  const [offset, setOffset] = useState(START);

  useEffect(() => {
    const timer = setInterval(() => setOffset((current) => (current + 1 >= 27 ? START : current + 1)), 2600);
    return () => clearInterval(timer);
  }, []);

  const points = Array.from({ length: WINDOW }, (_, i) => hour(offset + i));

  return (
    <div className="ltr-demo">
      <LatencyRange title="Support agent latency" points={points} target={2500} onAction={() => {}} />
    </div>
  );
}
