"use client";
import { useState } from "react";

const colors = ["bg-primary", "bg-sky-400", "bg-accent", "bg-emerald-400"];
export function ProjectCard() {
  const [status, setStatus] = useState("Active");
  return (
    <div className="group w-[22rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px] transition-all hover:border-muted">
      <div className="flex items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-full" style={{ background: "conic-gradient(var(--color-primary) 0 62%, var(--color-line) 62% 100%)" }}><span className="grid size-8 place-items-center rounded-full bg-surface text-[10px]">62%</span></div>
        <div className="min-w-0 flex-1"><p className="truncate font-medium">Confluence catalog</p><p className="text-muted">8 of 13 subtasks done</p></div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="rounded-full border border-line bg-raised px-2 py-1 text-[10px] text-muted outline-none"><option>Active</option><option>Paused</option><option>Done</option></select>
      </div>
      <div className="mt-4 flex gap-1">{colors.map((color, i) => <span key={color} className={"h-1.5 flex-1 rounded-full " + (i < 3 ? color : "bg-raised")} />)}</div>
      <div className="grid max-h-0 grid-rows-[0fr] overflow-hidden text-muted transition-all group-hover:mt-3 group-hover:grid-rows-[1fr]"><div className="min-h-0"><p>Design review at 15:00 · 2 people assigned</p><p>Agent: writing release notes</p></div></div>
    </div>
  );
}
