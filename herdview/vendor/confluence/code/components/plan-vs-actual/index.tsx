"use client";
import { useState } from "react";

const steps = [
  { name: "Plan", from: 0, to: 18, planned: 16 },
  { name: "Research", from: 18, to: 52, planned: 30 },
  { name: "Build", from: 52, to: 88, planned: 28 },
  { name: "Review", from: 88, to: 100, planned: 12 },
];
export function PlanVsActual() {
  const [drift, setDrift] = useState(true);
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="font-medium">Plan vs actual</p><p className="text-muted">Run #2841 · 4 steps</p></div><button type="button" onClick={() => setDrift(!drift)} className="rounded-full border border-line px-2 py-1 text-[10px] text-muted">{drift ? "Show plan" : "Show drift"}</button></div>
      <div className="mt-5 space-y-3">{steps.map((step) => {
        const over = step.to - step.from > step.planned;
        const width = drift ? step.to - step.from : step.planned;
        return (
          <div key={step.name}><div className="mb-1 flex justify-between text-[11px]"><span className="text-muted">{step.name}</span><span className={over && drift ? "text-amber-300" : "text-muted"}>{step.to - step.from}m {over && drift ? "· over" : ""}</span></div>
            <div className="relative h-2 rounded-full bg-raised"><span className="absolute inset-y-0 left-0 rounded-full border border-dashed border-muted/60" style={{ width: step.planned + "%" }} /><span className={"absolute inset-y-0 left-0 rounded-full transition-all " + (over && drift ? "bg-amber-400/70" : "bg-primary")} style={{ width: width + "%" }} /></div>
          </div>
        );
      })}</div>
      <div className="mt-4 flex justify-between border-t border-line pt-3 text-[11px]"><span className="text-muted">Expected finish</span><span className={drift ? "text-amber-300" : "text-ink"}>{drift ? "14:52 · +12m" : "14:40"}</span></div>
    </div>
  );
}
