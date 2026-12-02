"use client";
import { useState } from "react";

const companies = [
  { name: "Anthropic", colors: ["bg-primary", "bg-primary/60", "bg-primary/30"], values: { Tokens: [58, 26, 16], Cost: [72, 20, 8], Requests: [44, 38, 18] } },
  { name: "OpenAI", colors: ["bg-sky-400", "bg-sky-400/60", "bg-sky-400/30"], values: { Tokens: [40, 35, 25], Cost: [55, 30, 15], Requests: [62, 24, 14] } },
];
export function ModelUsage() {
  const [metric, setMetric] = useState<"Tokens" | "Cost" | "Requests">("Tokens");
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><p className="font-medium">Model usage</p><div className="flex gap-0.5 rounded-full bg-raised p-0.5">{(["Tokens", "Cost", "Requests"] as const).map((item) => <button key={item} type="button" onClick={() => setMetric(item)} className={"rounded-full px-2 py-0.5 text-[10px] " + (metric === item ? "bg-line text-ink" : "text-muted")}>{item}</button>)}</div></div>
      <div className="mt-5 space-y-4">{companies.map((company) => (
        <div key={company.name}><div className="mb-1.5 flex justify-between text-[11px]"><span className="text-muted">{company.name}</span><span>{company.values[metric][0] + company.values[metric][1] + company.values[metric][2]}%</span></div>
          <div className="flex h-3 overflow-hidden rounded-full bg-raised">{company.values[metric].map((value, i) => <span key={i} className={company.colors[i]} style={{ width: value + "%" }} />)}</div>
          <div className="mt-1 flex gap-3 text-[10px] text-muted">{["Primary", "Secondary", "Fallback"].map((label, i) => <span key={label} className="flex items-center gap-1"><i className={"size-1.5 rounded-full " + company.colors[i]} />{label}</span>)}</div>
        </div>
      ))}</div>
      <p className="mt-4 border-t border-line pt-3 text-[11px] text-muted">Used across 3 projects and 18 agent runs</p>
    </div>
  );
}
