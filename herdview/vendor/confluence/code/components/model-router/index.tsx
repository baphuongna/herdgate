"use client";
import { useState } from "react";

const modes = { Cost: [76, 16, 8], Balanced: [45, 40, 15], Quality: [12, 30, 58] };
const names = ["Haiku 4.5", "Sonnet 4.5", "Opus 4.1"];
export function ModelRouter() {
  const [mode, setMode] = useState<keyof typeof modes>("Balanced");
  const widths = modes[mode];
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="font-medium">Gateway traffic</p><p className="text-muted">Split by model</p></div><div className="flex gap-0.5 rounded-full bg-raised p-0.5">{(Object.keys(modes) as (keyof typeof modes)[]).map((item) => <button key={item} type="button" onClick={() => setMode(item)} className={"rounded-full px-2 py-1 text-[10px] " + (mode === item ? "bg-line text-ink" : "text-muted")}>{item}</button>)}</div></div>
      <div className="mt-5 space-y-3">{names.map((name, i) => (
        <div key={name}><div className="flex justify-between text-[11px]"><span className="text-muted">{name}</span><span>{widths[i]}%</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-gradient-to-r from-primary/40 to-primary transition-all duration-500" style={{ width: widths[i] + "%" }} /></div>
          <div className="mt-1 flex gap-0.5">{Array.from({ length: 14 }, (_, j) => <span key={j} className={"h-0.5 flex-1 rounded-full " + (j < Math.round(widths[i] / 7) ? "bg-primary/70" : "bg-line")} />)}</div>
        </div>
      ))}</div>
      <div className="mt-4 flex justify-between border-t border-line pt-3 text-[11px] text-muted"><span>Est. $1.42 / 1k requests</span><span>{mode} routing</span></div>
    </div>
  );
}
