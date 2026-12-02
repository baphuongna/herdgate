"use client";
import { useState } from "react";

const models = [
  { id: "sonnet", name: "Sonnet 4.5", note: "Balanced · 18 tok/s", speed: 70, quality: 86, cost: 55, price: "$3 / $15" },
  { id: "opus", name: "Opus 4.1", note: "Deep reasoning · 9 tok/s", speed: 35, quality: 98, cost: 90, price: "$15 / $75" },
  { id: "haiku", name: "Haiku 4.5", note: "Fast · 62 tok/s", speed: 95, quality: 68, cost: 20, price: "$1 / $5" },
];
export function ModelPicker() {
  const [selected, setSelected] = useState(models[0].id);
  const [extended, setExtended] = useState(false);
  const [effort, setEffort] = useState("Medium");
  const model = models.find((m) => m.id === selected) ?? models[0];
  return (
    <div className="w-[22rem] max-w-full rounded-xl border border-line bg-surface p-2 text-left text-[12px]">
      <div className="flex items-center gap-2 rounded-lg bg-raised px-2.5 py-2"><span className="size-1.5 rounded-full bg-primary" /><span className="font-medium">{model.name}</span><span className="ml-auto text-[10px] text-muted">Change ▾</span></div>
      <div className="mt-2 space-y-0.5">{models.map((item) => (
        <button key={item.id} type="button" onClick={() => setSelected(item.id)} className={"grid w-full grid-cols-[1fr_auto] gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-raised " + (selected === item.id ? "bg-raised" : "")}>
          <span><span className="block font-medium">{item.name}</span><span className="text-[10px] text-muted">{item.note}</span></span>
          <span className="w-20 space-y-1 pt-1">{[[item.speed, "bg-sky-400"], [item.quality, "bg-primary"], [item.cost, "bg-amber-400"]].map(([value, color], i) => <span key={i} className="block h-1 rounded-full bg-line"><span className={"block h-1 rounded-full " + color} style={{ width: value + "%" }} /></span>)}</span>
        </button>
      ))}</div>
      <div className="mt-2 flex items-center justify-between border-t border-line px-2 pt-2 text-[11px]"><label className="flex items-center gap-2 text-muted"><input type="checkbox" checked={extended} onChange={(e) => setExtended(e.target.checked)} className="accent-violet-400" /> Extended thinking</label><span className="text-muted">First token 0.4s</span></div>
      {extended && <div className="mt-2 flex gap-1 px-2 pb-1">{["Low", "Medium", "High"].map((level) => <button key={level} type="button" onClick={() => setEffort(level)} className={"rounded-full px-2 py-0.5 text-[10px] " + (effort === level ? "bg-primary text-shell" : "bg-raised text-muted")}>{level}</button>)}</div>}
      <div className="border-t border-line px-2 pt-2 text-[10px] text-muted">Input / output {model.price}</div>
    </div>
  );
}
