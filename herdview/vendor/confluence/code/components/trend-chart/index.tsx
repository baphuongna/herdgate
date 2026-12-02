"use client";
import { useState } from "react";

const data = [24, 31, 28, 42, 38, 55, 49, 67, 61, 78, 72, 89];
export function TrendChart() {
  const [mode, setMode] = useState<"Line" | "Area" | "Bars" | "Spark">("Line");
  const points = data.map((value, i) => (i * 26 + 4) + "," + (100 - value)).join(" ");
  return (
    <div className="w-[24rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="text-muted">Requests</p><p className="text-xl font-medium">12.8k</p></div><div className="flex gap-0.5 rounded-full bg-raised p-0.5">{(["Line", "Area", "Bars", "Spark"] as const).map((item) => <button key={item} type="button" onClick={() => setMode(item)} className={"rounded-full px-1.5 py-0.5 text-[9px] " + (mode === item ? "bg-line text-ink" : "text-muted")}>{item}</button>)}</div></div>
      <svg viewBox="0 0 290 110" className="mt-3 w-full">
        {mode === "Bars" ? data.map((value, i) => <rect key={i} x={i * 24 + 2} y={100 - value} width="16" height={value} rx="2" className="fill-primary" opacity={0.4 + i / 20} />) : <>
          {mode === "Area" && <polygon points={"4,105 " + points + " 290,105"} className="fill-primary/15" />}
          <polyline points={points} fill="none" className="stroke-primary" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="290" cy={100 - data[data.length - 1]} r="3.5" className="fill-primary" />
        </>}
      </svg>
      <p className="mt-2 text-[10px] text-muted">This period vs last · +18.4%</p>
    </div>
  );
}
