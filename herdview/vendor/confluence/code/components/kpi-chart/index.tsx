"use client";
import { useState } from "react";

const series = [[18, 24, 21, 32, 28, 41, 38, 52], [10, 14, 13, 18, 22, 19, 26, 31]];
export function KpiChart() {
  const [hover, setHover] = useState<number | null>(null);
  const point = (value: number, i: number) => (i * 40 + 6) + "," + (80 - value);
  return (
    <div className="w-[22rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-start justify-between"><div><p className="text-muted">Tokens this week</p><p className="mt-1 text-2xl font-medium tracking-tight">248.2k</p></div><span className="rounded-full bg-emerald-400/10 px-2 py-1 text-[11px] text-emerald-300">+12.4%</span></div>
      <div className="relative mt-4" onPointerLeave={() => setHover(null)}>
        <svg viewBox="0 0 286 90" className="w-full" onPointerMove={(e) => setHover(Math.max(0, Math.min(7, Math.round((e.nativeEvent.offsetX / e.currentTarget.clientWidth) * 286 / 40 - 0.15))))}>
          {[24, 48, 72].map((y) => <line key={y} x1="0" y1={y} x2="286" y2={y} stroke="currentColor" className="text-line" strokeWidth="1" />)}
          {series.map((line, i) => <polyline key={i} points={line.map(point).join(" ")} fill="none" stroke={i === 0 ? "var(--color-primary, #c9affd)" : "#38bdf8"} strokeWidth="2.5" strokeLinejoin="round" />)}
          {hover !== null && <line x1={hover * 40 + 6} y1="0" x2={hover * 40 + 6} y2="90" stroke="currentColor" className="text-muted" strokeDasharray="3 3" />}
        </svg>
        {hover !== null && <span className="pointer-events-none absolute top-0 rounded bg-raised px-1.5 py-0.5 text-[10px]" style={{ left: "calc(" + (hover * 40 / 286 * 100) + "% - 14px)" }}>{Math.round(series[0][hover] * 4.7)}k</span>}
      </div>
      <div className="mt-2 flex gap-4 text-[11px] text-muted"><span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-primary" />This week</span><span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-sky-400" />Last week</span></div>
    </div>
  );
}
