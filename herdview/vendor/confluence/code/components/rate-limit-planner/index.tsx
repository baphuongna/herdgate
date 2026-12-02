"use client";
import { useState } from "react";

const load = [32, 48, 41, 66, 58, 82, 74, 91, 68, 85, 72, 94];
const runs = ["Sync invoices", "Weekly report", "Competitor scan", "Nightly recap"];
export function RateLimitPlanner() {
  const [spread, setSpread] = useState(false);
  const values = spread ? load.map((value, i) => Math.round(value * 0.75 + (i % 3) * 4)) : load;
  return (
    <div className="w-[28rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="font-medium">Rate limit planner</p><p className="text-muted">Peak 94 req/min · limit 80</p></div><button type="button" onClick={() => setSpread(!spread)} className={"rounded-full px-2.5 py-1 text-[10px] " + (spread ? "bg-primary text-shell" : "bg-raised text-muted")}>Spread out</button></div>
      <div className="relative mt-4 flex h-24 items-end gap-1">{values.map((value, i) => <span key={i} className={"flex-1 rounded-t " + (value > 80 ? "bg-[repeating-linear-gradient(45deg,var(--color-accent)_0_4px,transparent_4px_8px)]" : "bg-primary/60")} style={{ height: value + "%" }} />)}<span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-accent/70" style={{ bottom: "80%" }} /></div>
      <div className="mt-4 space-y-1.5 border-t border-line pt-3">{runs.map((run, i) => <div key={run} className="flex items-center gap-2 rounded-md bg-canvas px-2 py-1.5 text-[11px]"><span className="cursor-grab text-muted">⠿</span><span className="flex-1">{run}</span><span className="text-muted">{spread ? 90 + i * 30 : 60 + i * 15} min</span></div>)}</div>
    </div>
  );
}
